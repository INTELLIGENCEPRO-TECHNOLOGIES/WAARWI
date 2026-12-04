/*
  Serve the storefront through its public projection. Authenticated management
  uses the existing tenant policies when reading catalogue and stock tables.
*/
SET LOCAL lock_timeout = '3s';

DROP POLICY IF EXISTS "articles public read active shop" ON public.articles;
DROP POLICY IF EXISTS "stock_levels public read shop" ON public.stock_levels;
DROP POLICY IF EXISTS "article_compatibilities public read shop" ON public.article_compatibilities;
DROP POLICY IF EXISTS "shop_settings public read active" ON public.shop_settings;

REVOKE SELECT ON public.articles, public.stock_levels, public.article_compatibilities,
  public.shop_settings FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.get_public_shop_catalog(p_slug text)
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

  SELECT name INTO v_site_name FROM public.sites WHERE id = v_scope.scope_site_id;
  IF NOT v_preview THEN
    v_presentation := public.get_public_shop_presentation(p_slug);
  END IF;
  v_show_references := coalesce((v_presentation ->> 'showReferences')::boolean, v_ss.show_references, true);

  WITH arts AS (
    SELECT a.id, a.name,
           CASE WHEN v_show_references THEN a.internal_ref ELSE '' END AS internal_ref,
           CASE WHEN v_show_references THEN a.oem_ref ELSE '' END AS oem_ref,
           a.brand, a.category_id, a.sale_price,
           a.old_price, a.image_url, a.description, a.unit, a.condition
    FROM public.articles a
    WHERE a.tenant_id = v_tenant.id AND a.is_active = true
      AND public.shop_article_in_scope(a.site_id, v_scope.scope_site_id, v_scope.scope_shared, v_scope.scope_stock_site_ids)
  ),
  stk AS (
    SELECT sl.article_id, sum(sl.quantity) AS q
    FROM public.stock_levels sl
    WHERE sl.tenant_id = v_tenant.id
      AND sl.site_id = ANY (v_scope.scope_stock_site_ids)
      AND sl.article_id IN (SELECT id FROM arts)
    GROUP BY sl.article_id
  ),
  compat AS (
    SELECT c.article_id, c.brand_id, c.model_id, c.year_start, c.year_end
    FROM public.article_compatibilities c
    WHERE c.tenant_id = v_tenant.id AND c.article_id IN (SELECT id FROM arts)
  ),
  cats AS (
    WITH RECURSIVE tree AS (
      SELECT pc.id, pc.name, pc.parent_id FROM public.part_categories pc
      WHERE pc.tenant_id = v_tenant.id AND pc.is_active = true
        AND pc.id IN (SELECT category_id FROM arts WHERE category_id IS NOT NULL)
      UNION
      SELECT p.id, p.name, p.parent_id FROM public.part_categories p
      JOIN tree ON tree.parent_id = p.id
      WHERE p.tenant_id = v_tenant.id AND p.is_active = true
    )
    SELECT DISTINCT id, name, parent_id FROM tree
  ),
  brands AS (
    SELECT b.id, b.name FROM public.vehicle_brands b
    WHERE b.tenant_id = v_tenant.id AND b.is_active = true
      AND b.id IN (SELECT brand_id FROM compat WHERE brand_id IS NOT NULL)
  ),
  models AS (
    SELECT m.id, m.name, m.brand_id FROM public.vehicle_models m
    WHERE m.tenant_id = v_tenant.id
      AND m.id IN (SELECT model_id FROM compat WHERE model_id IS NOT NULL)
  ),
  sold AS (
    SELECT si.article_id, sum(si.quantity) AS q
    FROM public.sale_items si JOIN public.sales s ON s.id = si.sale_id
    WHERE si.tenant_id = v_tenant.id AND s.site_id = v_scope.scope_site_id AND s.deleted_at IS NULL
      AND si.article_id IN (SELECT id FROM arts)
    GROUP BY si.article_id
    UNION ALL
    SELECT oi.article_id, sum(oi.quantity)
    FROM public.online_order_items oi JOIN public.online_orders o ON o.id = oi.order_id
    WHERE oi.tenant_id = v_tenant.id AND o.site_id = v_scope.scope_site_id AND o.status <> 'annulee'
      AND oi.article_id IN (SELECT id FROM arts)
    GROUP BY oi.article_id
  ),
  featured AS (
    SELECT article_id FROM sold GROUP BY article_id ORDER BY sum(q) DESC LIMIT 8
  )
  SELECT jsonb_build_object(
    'tenant', jsonb_build_object(
      'id', v_tenant.id, 'name', v_tenant.name, 'legal_name', v_tenant.legal_name,
      'logo_url', v_tenant.logo_url, 'phone', v_tenant.phone, 'email', v_tenant.email,
      'address', v_tenant.address, 'website', v_tenant.website, 'currency', v_tenant.currency,
      'business_type', v_tenant.business_type),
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
        'tiktok', v_ss.social_links ->> 'tiktok'))
    ),
    'site', jsonb_build_object('id', v_scope.scope_site_id, 'name', v_site_name),
    'preview', v_preview,
    'presentation', v_presentation,
    'articles', coalesce((SELECT jsonb_agg(to_jsonb(a) || jsonb_build_object('stock_qty', greatest(coalesce(stk.q, 0), 0)) ORDER BY a.name, a.id)
                          FROM arts a LEFT JOIN stk ON stk.article_id = a.id), '[]'::jsonb),
    'categories', coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.name) FROM cats c), '[]'::jsonb),
    'brands', coalesce((SELECT jsonb_agg(to_jsonb(b) ORDER BY b.name) FROM brands b), '[]'::jsonb),
    'models', coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.name) FROM models m), '[]'::jsonb),
    'compatibilities', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM compat x), '[]'::jsonb),
    'featured_ids', coalesce((SELECT jsonb_agg(article_id) FROM featured), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END $$;
REVOKE EXECUTE ON FUNCTION public.get_public_shop_catalog(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_shop_catalog(text) TO anon, authenticated;

-- Social metadata uses the same publication, tenant and source-store checks.
CREATE OR REPLACE FUNCTION public.get_public_shop_metadata(p_slug text)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'title', identity.title,
    'description', coalesce(nullif(btrim(ss.tagline), ''), identity.title || ' sur WAARWI'),
    'image_url', coalesce(nullif(btrim(ss.logo_url), ''), nullif(btrim(t.logo_url), ''))
  )
  FROM public.tenants t
  JOIN public.shop_settings ss ON ss.tenant_id = t.id
  CROSS JOIN LATERAL public.shop_scope(t.id, true) scope
  CROSS JOIN LATERAL (
    SELECT coalesce(nullif(btrim(ss.shop_name), ''), nullif(btrim(t.name), ''), 'WAARWI') AS title
  ) identity
  WHERE p_slug IS NOT NULL
    AND length(p_slug) <= 120
    AND t.public_slug = p_slug
    AND scope.scope_site_id IS NOT NULL
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.get_public_shop_metadata(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_shop_metadata(text) TO anon, authenticated;

-- Preserve the authenticated ERP numbering callers and keep order numbering
-- internal. The public invoker wrapper binds the actual database role before
-- delegating the controlled increment to a routine outside public schemas.
CREATE SCHEMA IF NOT EXISTS shop_internal_numbers;
REVOKE ALL ON SCHEMA shop_internal_numbers FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION shop_internal_numbers.increment_doc_number(
  p_tenant_id uuid,
  p_kind text,
  p_prefix text,
  p_check_caller boolean
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_num bigint;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Entreprise requise pour la numérotation' USING ERRCODE = '22023';
  END IF;

  IF p_check_caller AND (
    NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.tenant_id = p_tenant_id
        AND coalesce(p.is_active, true)
    )
    OR NOT coalesce((p_kind, p_prefix) IN (
      ('acompte_client', 'ACO'),
      ('retrait_client', 'RET'),
      ('pret_client', 'PRT'),
      ('entree_caisse', 'ENC'),
      ('encaissement_direct', 'ENC'),
      ('supplier_order', 'CMD'),
      ('stock_entry', 'BE'),
      ('stock_exit', 'BS'),
      ('stock_transfer', 'BT'),
      ('stock_inventory', 'BI')
    ), false)
  ) THEN
    RAISE EXCEPTION 'Numérotation non autorisée' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.tenant_doc_counters AS counters (tenant_id, doc_kind, last_number)
  VALUES (p_tenant_id, p_kind, 1)
  ON CONFLICT (tenant_id, doc_kind)
  DO UPDATE SET last_number = counters.last_number + 1
  RETURNING last_number INTO v_num;

  RETURN p_prefix || '-' || lpad(v_num::text, 5, '0');
END;
$$;

REVOKE EXECUTE ON FUNCTION shop_internal_numbers.increment_doc_number(uuid, text, text, boolean)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION shop_internal_numbers.increment_doc_number(uuid, text, text, boolean)
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.next_doc_number(p_tenant_id uuid, p_kind text, p_prefix text)
RETURNS text
LANGUAGE sql SECURITY INVOKER
SET search_path = ''
BEGIN ATOMIC
  SELECT shop_internal_numbers.increment_doc_number(
    p_tenant_id, p_kind, p_prefix, CURRENT_USER = 'authenticated'
  );
END;

REVOKE EXECUTE ON FUNCTION public.next_doc_number(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_doc_number(uuid, text, text) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.next_online_order_number(uuid) FROM PUBLIC, anon, authenticated;
