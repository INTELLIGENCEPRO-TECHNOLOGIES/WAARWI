-- Preserve the original public catalogue RPC for clients already deployed.
CREATE FUNCTION shop_internal.catalogue_search_key(p_value text)
RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT btrim(regexp_replace(
    lower(regexp_replace(
      normalize(coalesce(p_value, ''), NFD),
      U&'[\0300-\036F\1AB0-\1AFF\1DC0-\1DFF\20D0-\20FF\FE20-\FE2F]', '', 'g'
    )),
    '[^[:alnum:]]+', ' ', 'g'
  ));
$$;
REVOKE EXECUTE ON FUNCTION shop_internal.catalogue_search_key(text)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.get_shop_catalog_page(
  p_slug text,
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 20,
  p_search text DEFAULT '',
  p_category_id uuid DEFAULT NULL,
  p_brand_id uuid DEFAULT NULL,
  p_model_id uuid DEFAULT NULL,
  p_available_only boolean DEFAULT false,
  p_sort text DEFAULT 'default',
  p_article_ids uuid[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_tenant public.tenants%ROWTYPE;
  v_ss public.shop_settings%ROWTYPE;
  v_scope record;
  v_preview boolean := false;
  v_site_name text;
  v_presentation jsonb;
  v_show_references boolean;
  v_by_ids boolean := p_article_ids IS NOT NULL;
  v_page_size integer := greatest(1, least(coalesce(p_page_size, 20), 100));
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_search text := shop_internal.catalogue_search_key(left(p_search, 160));
  v_search_tokens text[] := string_to_array(v_search, ' ');
  v_compact_search text := replace(v_search, ' ', '');
  v_show_featured boolean;
  v_result jsonb;
BEGIN
  IF p_slug IS NULL OR length(p_slug) > 120 THEN RETURN NULL; END IF;

  SELECT * INTO v_tenant FROM public.tenants WHERE public_slug = p_slug LIMIT 1;
  IF v_tenant.id IS NULL OR NOT public.is_shop_active(v_tenant.id) THEN RETURN NULL; END IF;

  SELECT * INTO v_ss FROM public.shop_settings WHERE tenant_id = v_tenant.id;
  IF v_ss.id IS NULL THEN RETURN NULL; END IF;

  SELECT * INTO v_scope FROM public.shop_scope(v_tenant.id, false);
  IF v_scope.scope_site_id IS NULL THEN RETURN NULL; END IF;

  IF NOT v_scope.scope_shop_active THEN
    IF auth.uid() IS NOT NULL AND public.current_tenant_id() = v_tenant.id THEN
      v_preview := true;
    ELSE
      RETURN NULL;
    END IF;
  END IF;

  IF v_by_ids THEN
    IF cardinality(p_article_ids) > 200 THEN
      RAISE EXCEPTION 'SHOP_ARTICLE_LOOKUP_TOO_LARGE' USING ERRCODE = '22023';
    END IF;
    v_page := 1;
    v_page_size := greatest(1, cardinality(p_article_ids));
  END IF;

  v_show_featured := NOT v_by_ids AND v_page = 1
    AND v_search = '' AND p_category_id IS NULL AND p_brand_id IS NULL AND p_model_id IS NULL
    AND p_available_only IS NOT TRUE AND coalesce(p_sort, 'default') = 'default';

  SELECT name INTO v_site_name FROM public.sites
  WHERE id = v_scope.scope_site_id AND tenant_id = v_tenant.id;
  IF NOT v_preview THEN
    v_presentation := public.get_public_shop_presentation(p_slug);
  END IF;
  v_show_references := coalesce((v_presentation ->> 'showReferences')::boolean, v_ss.show_references, true);

  WITH RECURSIVE
  visible_articles AS MATERIALIZED (
    SELECT a.id, a.category_id
    FROM public.articles a
    WHERE a.tenant_id = v_tenant.id AND a.is_active = true
      AND public.shop_article_in_scope(a.site_id, v_scope.scope_site_id, v_scope.scope_shared, v_scope.scope_stock_site_ids)
      AND (NOT v_by_ids OR a.id = ANY (p_article_ids))
  ),
  selected_categories AS (
    SELECT c.id FROM public.part_categories c
    WHERE NOT v_by_ids AND c.id = p_category_id
      AND c.tenant_id = v_tenant.id AND c.is_active = true
    UNION
    SELECT child.id FROM public.part_categories child
    JOIN selected_categories parent ON parent.id = child.parent_id
    WHERE child.tenant_id = v_tenant.id AND child.is_active = true
  ),
  category_tree AS (
    SELECT c.id, c.name, c.parent_id FROM public.part_categories c
    WHERE NOT v_by_ids AND c.tenant_id = v_tenant.id AND c.is_active = true
      AND c.id IN (SELECT a.category_id FROM visible_articles a)
    UNION
    SELECT parent.id, parent.name, parent.parent_id FROM public.part_categories parent
    JOIN category_tree child ON child.parent_id = parent.id
    WHERE parent.tenant_id = v_tenant.id AND parent.is_active = true
  ),
  scoped_compatibilities AS MATERIALIZED (
    SELECT c.article_id, b.id AS brand_id, m.id AS model_id, c.year_start, c.year_end,
           b.name AS brand_name, m.name AS model_name, m.brand_id AS model_brand_id
    FROM public.article_compatibilities c
    JOIN visible_articles a ON c.article_id = a.id
    LEFT JOIN public.vehicle_brands b ON b.id = c.brand_id AND b.tenant_id = v_tenant.id AND b.is_active = true
    LEFT JOIN public.vehicle_models m ON m.id = c.model_id AND m.tenant_id = v_tenant.id
      AND EXISTS (
        SELECT 1 FROM public.vehicle_brands mb
        WHERE mb.id = m.brand_id AND mb.tenant_id = v_tenant.id
      )
    WHERE c.tenant_id = v_tenant.id AND (b.id IS NOT NULL OR m.id IS NOT NULL)
  ),
  vehicle_search AS (
    SELECT c.article_id, string_agg(concat_ws(' ', c.brand_name, c.model_name), ' ') AS terms
    FROM scoped_compatibilities c
    WHERE NOT v_by_ids AND v_search <> ''
    GROUP BY c.article_id
  ),
  candidates AS MATERIALIZED (
    SELECT a.id, a.name, a.sale_price,
           CASE WHEN NOT v_by_ids AND p_sort = 'name' THEN shop_internal.catalogue_search_key(a.name) END AS name_key
    FROM visible_articles va
    JOIN public.articles a ON a.id = va.id
    LEFT JOIN vehicle_search vs ON vs.article_id = a.id
    WHERE v_by_ids OR (
      (p_category_id IS NULL OR va.category_id IN (SELECT c.id FROM selected_categories c))
      AND (
        (p_brand_id IS NULL AND p_model_id IS NULL)
        OR EXISTS (
          SELECT 1 FROM scoped_compatibilities c
          WHERE c.article_id = a.id
            AND (p_brand_id IS NULL OR c.brand_id = p_brand_id)
            AND (p_model_id IS NULL OR c.model_id = p_model_id)
        )
      )
      AND (
        v_search = ''
        OR NOT EXISTS (
          SELECT 1 FROM unnest(v_search_tokens) AS token(term)
          WHERE strpos(shop_internal.catalogue_search_key(concat_ws(' ',
            a.name, a.brand, vs.terms,
            CASE WHEN v_show_references THEN a.internal_ref END,
            CASE WHEN v_show_references THEN a.oem_ref END
          )), token.term) = 0
        )
        OR (v_show_references AND (
          strpos(replace(shop_internal.catalogue_search_key(a.internal_ref), ' ', ''), v_compact_search) > 0
          OR strpos(replace(shop_internal.catalogue_search_key(a.oem_ref), ' ', ''), v_compact_search) > 0
        ))
      )
    )
  ),
  available_articles AS (
    SELECT sl.article_id FROM public.stock_levels sl
    JOIN candidates a ON a.id = sl.article_id
    WHERE NOT v_by_ids AND p_available_only IS TRUE
      AND sl.tenant_id = v_tenant.id AND sl.site_id = ANY (v_scope.scope_stock_site_ids)
    GROUP BY sl.article_id
    HAVING sum(sl.quantity) >= 1
  ),
  matches AS MATERIALIZED (
    SELECT a.id, a.name, a.name_key,
           CASE WHEN NOT v_by_ids AND p_sort = 'price-asc' THEN a.sale_price END AS price_asc,
           CASE WHEN NOT v_by_ids AND p_sort = 'price-desc' THEN a.sale_price END AS price_desc
    FROM candidates a
    WHERE v_by_ids OR p_available_only IS NOT TRUE
      OR a.id IN (SELECT s.article_id FROM available_articles s)
  ),
  page_info AS (
    SELECT result_count.total,
           least(v_page, greatest(1, (result_count.total + v_page_size - 1) / v_page_size)) AS page
    FROM (SELECT count(*) AS total FROM matches) result_count
  ),
  page_keys AS (
    SELECT a.* FROM matches a
    ORDER BY a.price_asc NULLS LAST, a.price_desc DESC NULLS LAST, a.name_key, a.name, a.id
    OFFSET (SELECT (page - 1) * v_page_size FROM page_info)
    LIMIT v_page_size
  ),
  selected_articles AS MATERIALIZED (
    SELECT a.id, row_number() OVER (
      ORDER BY a.price_asc NULLS LAST, a.price_desc DESC NULLS LAST, a.name_key, a.name, a.id
    ) AS ordinal
    FROM page_keys a
  ),
  selected_stock AS (
    SELECT sl.article_id, sum(sl.quantity) AS quantity
    FROM public.stock_levels sl
    JOIN selected_articles a ON a.id = sl.article_id
    WHERE sl.tenant_id = v_tenant.id AND sl.site_id = ANY (v_scope.scope_stock_site_ids)
    GROUP BY sl.article_id
  ),
  sold AS (
    SELECT si.article_id, sum(si.quantity) AS quantity
    FROM public.sale_items si
    JOIN public.sales s ON s.id = si.sale_id
    JOIN visible_articles a ON a.id = si.article_id
    WHERE v_show_featured AND si.tenant_id = v_tenant.id AND s.tenant_id = v_tenant.id
      AND s.site_id = v_scope.scope_site_id AND s.deleted_at IS NULL
    GROUP BY si.article_id
    UNION ALL
    SELECT oi.article_id, sum(oi.quantity)
    FROM public.online_order_items oi
    JOIN public.online_orders o ON o.id = oi.order_id
    JOIN visible_articles a ON a.id = oi.article_id
    WHERE v_show_featured AND oi.tenant_id = v_tenant.id AND o.tenant_id = v_tenant.id
      AND o.site_id = v_scope.scope_site_id AND o.status <> 'annulee'
    GROUP BY oi.article_id
  ),
  featured AS (
    SELECT article_id, sum(quantity) AS quantity FROM sold
    GROUP BY article_id ORDER BY quantity DESC NULLS LAST, article_id LIMIT 8
  ),
  brands AS (
    SELECT DISTINCT c.brand_id AS id, c.brand_name AS name
    FROM scoped_compatibilities c WHERE c.brand_id IS NOT NULL
  ),
  models AS (
    SELECT DISTINCT c.model_id AS id, c.model_name AS name, c.model_brand_id AS brand_id
    FROM scoped_compatibilities c WHERE c.model_id IS NOT NULL
  )
  SELECT jsonb_build_object(
    'tenant', jsonb_build_object(
      'id', v_tenant.id, 'name', v_tenant.name, 'legal_name', v_tenant.legal_name,
      'logo_url', v_tenant.logo_url, 'phone', v_tenant.phone, 'email', v_tenant.email,
      'address', v_tenant.address, 'website', v_tenant.website, 'currency', v_tenant.currency,
      'business_type', v_tenant.business_type
    ),
    'settings', jsonb_build_object(
      'shop_name', v_ss.shop_name, 'tagline', v_ss.tagline,
      'logo_url', v_ss.logo_url, 'phone', v_ss.phone,
      'whatsapp', v_ss.whatsapp, 'address', v_ss.address,
      'welcome_msg', v_ss.welcome_msg, 'footer_text', v_ss.footer_text,
      'delivery_modes', v_ss.delivery_modes, 'payment_modes', v_ss.payment_modes,
      'primary_color', v_ss.primary_color, 'theme', v_ss.theme,
      'secondary_color', v_ss.secondary_color, 'cover_image_url', v_ss.cover_image_url,
      'cover_image_alt', v_ss.cover_image_alt, 'cover_focal_x', v_ss.cover_focal_x,
      'cover_focal_y', v_ss.cover_focal_y, 'cover_overlay', v_ss.cover_overlay,
      'cover_overlay_intensity', v_ss.cover_overlay_intensity, 'show_references', v_ss.show_references,
      'show_stock', v_ss.show_stock, 'low_stock_threshold', v_ss.low_stock_threshold,
      'show_perks', v_ss.show_perks, 'card_density', v_ss.card_density,
      'section_order', v_ss.section_order, 'hero_title', v_ss.hero_title,
      'hero_subtitle', v_ss.hero_subtitle, 'hero_cta_label', v_ss.hero_cta_label,
      'promo_banner_text', v_ss.promo_banner_text, 'promo_banner_color', v_ss.promo_banner_color,
      'promo_banner_active', v_ss.promo_banner_active, 'show_waarwi_badge', v_ss.show_waarwi_badge,
      'appearance_config', '{}'::jsonb,
      'social_links', jsonb_strip_nulls(jsonb_build_object(
        'facebook', v_ss.social_links ->> 'facebook',
        'instagram', v_ss.social_links ->> 'instagram',
        'tiktok', v_ss.social_links ->> 'tiktok'
      ))
    ),
    'site', jsonb_build_object('id', v_scope.scope_site_id, 'name', v_site_name),
    'preview', v_preview,
    'presentation', v_presentation,
    'total', info.total,
    'page', info.page,
    'articles', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', a.id, 'name', a.name,
        'internal_ref', CASE WHEN v_show_references THEN a.internal_ref ELSE '' END,
        'oem_ref', CASE WHEN v_show_references THEN a.oem_ref ELSE '' END,
        'brand', a.brand, 'category_id', c.id, 'sale_price', a.sale_price, 'old_price', a.old_price,
        'image_url', a.image_url, 'description', a.description, 'unit', a.unit, 'condition', a.condition,
        'stock_qty', greatest(coalesce(s.quantity, 0), 0)
      ) ORDER BY ids.ordinal)
      FROM selected_articles ids
      JOIN public.articles a ON a.id = ids.id
      LEFT JOIN public.part_categories c ON c.id = a.category_id AND c.tenant_id = v_tenant.id AND c.is_active = true
      LEFT JOIN selected_stock s ON s.article_id = a.id
    ), '[]'::jsonb),
    'categories', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'parent_id', p.id) ORDER BY c.name, c.id)
      FROM category_tree c LEFT JOIN category_tree p ON p.id = c.parent_id
    ), '[]'::jsonb),
    'brands', coalesce((SELECT jsonb_agg(to_jsonb(b) ORDER BY b.name, b.id) FROM brands b), '[]'::jsonb),
    'models', coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.name, m.id) FROM models m), '[]'::jsonb),
    'compatibilities', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'article_id', c.article_id, 'brand_id', c.brand_id, 'model_id', c.model_id,
        'year_start', c.year_start, 'year_end', c.year_end
      ) ORDER BY a.ordinal, c.brand_id, c.model_id, c.year_start, c.year_end)
      FROM scoped_compatibilities c JOIN selected_articles a ON c.article_id = a.id
    ), '[]'::jsonb),
    'featured_ids', coalesce((
      SELECT jsonb_agg(article_id ORDER BY quantity DESC NULLS LAST, article_id) FROM featured
    ), '[]'::jsonb)
  ) INTO v_result
  FROM page_info info;

  RETURN v_result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_shop_catalog_page(text, integer, integer, text, uuid, uuid, uuid, boolean, text, uuid[])
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_shop_catalog_page(text, integer, integer, text, uuid, uuid, uuid, boolean, text, uuid[])
  TO anon, authenticated;
