BEGIN;

CREATE FUNCTION public.get_public_shop_product_metadata(p_slug text, p_article_id uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'title', identity.heading || ' | ' || identity.shop_name,
    'heading', identity.heading,
    'description', coalesce(
      left(nullif(btrim(regexp_replace(a.description, '[[:space:]]+', ' ', 'g')), ''), 320),
      identity.heading || ' | ' || identity.shop_name
    ),
    'image_url', coalesce(nullif(btrim(a.image_url), ''), nullif(btrim(ss.logo_url), ''), nullif(btrim(t.logo_url), '')),
    'indexable', ss.allow_search_indexing
  )
  FROM public.articles a
  JOIN public.tenants t ON t.id = a.tenant_id
  JOIN public.shop_settings ss ON ss.tenant_id = t.id
  CROSS JOIN LATERAL public.shop_scope(t.id, true) scope
  CROSS JOIN LATERAL (
    SELECT left(coalesce(nullif(btrim(a.name), ''), 'Article'), 160) AS heading,
           left(coalesce(nullif(btrim(ss.shop_name), ''), nullif(btrim(t.name), ''), 'WAARWI'), 80) AS shop_name
  ) identity
  WHERE p_slug ~ '^[A-Za-z0-9-]{1,120}$'
    AND t.public_slug = p_slug
    AND a.id = p_article_id
    AND a.is_active = true
    AND public.shop_article_in_scope(a.site_id, scope.scope_site_id, scope.scope_shared, scope.scope_stock_site_ids);
$$;

CREATE VIEW shop_internal.search_indexable_products WITH (security_invoker = true) AS
  SELECT t.public_slug AS slug, a.id AS article_id
  FROM public.shop_settings ss
  JOIN public.tenants t ON t.id = ss.tenant_id
  CROSS JOIN LATERAL public.shop_scope(t.id, true) scope
  JOIN public.articles a ON a.tenant_id = t.id AND a.is_active = true
    AND public.shop_article_in_scope(a.site_id, scope.scope_site_id, scope.scope_shared, scope.scope_stock_site_ids)
  WHERE ss.allow_search_indexing
    AND t.public_slug ~ '^[A-Za-z0-9-]{1,120}$';

REVOKE ALL ON shop_internal.search_indexable_products FROM PUBLIC, anon, authenticated, service_role;

-- Page zero describes the index. Each remaining page stays within the sitemap URL limit.
CREATE FUNCTION public.get_public_shop_product_sitemap(p_page integer DEFAULT 1)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_page_size constant integer := 5000;
  v_result jsonb;
BEGIN
  IF p_page IS NULL OR p_page < 0 OR p_page > 49999 THEN
    RAISE EXCEPTION 'SHOP_SITEMAP_PAGE_INVALID' USING ERRCODE = '22023';
  END IF;

  IF p_page = 0 THEN
    SELECT jsonb_build_object('page_count', (count(*) + v_page_size - 1) / v_page_size)
    INTO v_result FROM shop_internal.search_indexable_products;
  ELSE
    SELECT jsonb_build_object('products', coalesce(
      jsonb_agg(jsonb_build_object('slug', products.slug, 'article_id', products.article_id)
        ORDER BY products.slug, products.article_id), '[]'::jsonb
    )) INTO v_result
    FROM (
      SELECT p.slug, p.article_id
      FROM shop_internal.search_indexable_products p
      ORDER BY p.slug, p.article_id
      OFFSET (p_page::bigint - 1) * v_page_size
      LIMIT v_page_size
    ) products;
  END IF;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_shop_product_metadata(text, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_public_shop_product_sitemap(integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_public_shop_product_metadata(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_shop_product_sitemap(integer) TO anon, authenticated;

COMMIT;
