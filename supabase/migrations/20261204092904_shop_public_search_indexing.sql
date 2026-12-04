BEGIN;

ALTER TABLE public.shop_settings
  ADD COLUMN allow_search_indexing boolean NOT NULL DEFAULT false;

CREATE FUNCTION shop_internal.authorize_shop_search_indexing()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND (
    CASE TG_OP WHEN 'INSERT' THEN NEW.allow_search_indexing
      ELSE NEW.allow_search_indexing IS DISTINCT FROM OLD.allow_search_indexing
    END
  ) THEN
    PERFORM shop_internal.require_presentation_editor(NEW.tenant_id);
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION shop_internal.authorize_shop_search_indexing() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER authorize_shop_search_indexing
  BEFORE INSERT OR UPDATE OF allow_search_indexing ON public.shop_settings
  FOR EACH ROW EXECUTE FUNCTION shop_internal.authorize_shop_search_indexing();

CREATE OR REPLACE FUNCTION public.get_public_shop_metadata(p_slug text)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'title', identity.title,
    'description', coalesce(nullif(btrim(ss.tagline), ''), identity.title || ' sur WAARWI'),
    'image_url', coalesce(nullif(btrim(ss.logo_url), ''), nullif(btrim(t.logo_url), '')),
    'indexable', ss.allow_search_indexing
  )
  FROM public.tenants t
  JOIN public.shop_settings ss ON ss.tenant_id = t.id
  CROSS JOIN LATERAL public.shop_scope(t.id, true) scope
  CROSS JOIN LATERAL (
    SELECT coalesce(nullif(btrim(ss.shop_name), ''), nullif(btrim(t.name), ''), 'WAARWI') AS title
  ) identity
  WHERE length(p_slug) BETWEEN 1 AND 120
    AND t.public_slug = p_slug
    AND scope.scope_site_id IS NOT NULL
  LIMIT 1;
$$;

-- Return only the public slugs authorised for inclusion in the sitemap.
-- Aggregate in SQL to avoid the Data API's pagination limit on individual rows.
CREATE FUNCTION public.get_public_shop_sitemap(p_limit integer DEFAULT 50000)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce(jsonb_agg(shops.public_slug ORDER BY shops.public_slug), '[]'::jsonb)
  FROM (
    SELECT t.public_slug
    FROM public.tenants t
    JOIN public.shop_settings ss ON ss.tenant_id = t.id
    CROSS JOIN LATERAL public.shop_scope(t.id, true) scope
    WHERE ss.allow_search_indexing
      AND t.public_slug ~ '^[A-Za-z0-9-]{1,120}$'
      AND scope.scope_site_id IS NOT NULL
    ORDER BY t.public_slug
    LIMIT greatest(1, least(50000, coalesce(p_limit, 50000)))
  ) shops;
$$;

REVOKE ALL ON FUNCTION public.get_public_shop_metadata(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_public_shop_sitemap(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_shop_metadata(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_shop_sitemap(integer) TO anon, authenticated;

COMMIT;
