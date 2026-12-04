BEGIN;

-- Only additional photos live here. The original article image and catalogue
-- payloads are unchanged, including writes from older article editors.
CREATE TABLE shop_internal.article_gallery (
  article_id uuid PRIMARY KEY REFERENCES public.articles(id) ON DELETE CASCADE,
  urls text[] NOT NULL CHECK (cardinality(urls) BETWEEN 1 AND 5)
);

ALTER TABLE shop_internal.article_gallery ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE shop_internal.article_gallery FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION shop_internal.can_edit_article_gallery(p_tenant_id uuid, p_site_id uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.tenant_id = p_tenant_id
      AND COALESCE(p.is_active, true)
      AND (public.current_user_is_owner() OR public._cr_profile_has_permission(p.id, 'manage_articles'))
      AND (p_site_id IS NULL OR public.current_user_can_access_site(p_site_id))
  );
$$;
REVOKE ALL ON FUNCTION shop_internal.can_edit_article_gallery(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.get_shop_article_gallery(p_article_id uuid)
RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  gallery_urls text[];
BEGIN
  SELECT COALESCE(g.urls, '{}'::text[]) INTO gallery_urls
  FROM public.articles a
  LEFT JOIN shop_internal.article_gallery g ON g.article_id = a.id
  WHERE a.id = p_article_id AND shop_internal.can_edit_article_gallery(a.tenant_id, a.site_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SHOP_GALLERY_ACCESS_DENIED' USING ERRCODE = '42501';
  END IF;

  RETURN gallery_urls;
END;
$$;

CREATE FUNCTION public.save_shop_article_gallery(p_article_id uuid, p_urls text[], p_expected_urls text[])
RETURNS text[] LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
DECLARE
  current_urls text[];
BEGIN
  -- Serialise changes to the same gallery, even if no gallery row exists yet.
  PERFORM 1 FROM public.articles a
  WHERE a.id = p_article_id AND shop_internal.can_edit_article_gallery(a.tenant_id, a.site_id)
  FOR NO KEY UPDATE OF a;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SHOP_GALLERY_ACCESS_DENIED' USING ERRCODE = '42501';
  END IF;

  IF p_urls IS NULL OR cardinality(p_urls) > 5
    OR p_expected_urls IS NULL OR cardinality(p_expected_urls) > 5
    OR COALESCE(array_ndims(p_urls), 1) <> 1 OR COALESCE(array_lower(p_urls, 1), 1) <> 1
    OR EXISTS (
      SELECT 1 FROM unnest(p_urls) AS photos(url)
      WHERE url IS NULL OR length(url) > 2048
        OR url COLLATE "C" !~* $url$^https://([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?([/?][^[:space:][:cntrl:]<>\\#]*)?$$url$
    ) OR cardinality(p_urls) <> (SELECT count(DISTINCT url) FROM unnest(p_urls) AS photos(url)) THEN
    RAISE EXCEPTION 'SHOP_GALLERY_INVALID_URLS' USING ERRCODE = '22023';
  END IF;

  SELECT g.urls INTO current_urls FROM shop_internal.article_gallery g WHERE g.article_id = p_article_id;
  current_urls := COALESCE(current_urls, '{}'::text[]);

  IF current_urls = p_urls THEN
    RETURN current_urls;
  END IF;

  IF current_urls IS DISTINCT FROM p_expected_urls THEN
    RAISE EXCEPTION 'SHOP_GALLERY_VERSION_CONFLICT' USING ERRCODE = '40001';
  END IF;

  IF cardinality(p_urls) = 0 THEN
    DELETE FROM shop_internal.article_gallery WHERE article_id = p_article_id;
  ELSE
    INSERT INTO shop_internal.article_gallery (article_id, urls) VALUES (p_article_id, p_urls)
      ON CONFLICT (article_id) DO UPDATE SET urls = EXCLUDED.urls;
  END IF;

  RETURN p_urls;
END;
$body$;

CREATE FUNCTION public.get_public_shop_article_images(p_slug text, p_article_id uuid)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE((
    SELECT g.urls
    FROM shop_internal.article_gallery g
    JOIN public.articles a ON a.id = g.article_id
    JOIN public.tenants t ON t.id = a.tenant_id
    CROSS JOIN LATERAL public.shop_scope(t.id, true) scope
    WHERE p_slug ~ '^[A-Za-z0-9-]{1,120}$' AND t.public_slug = p_slug
      AND a.id = p_article_id AND a.is_active = true
      AND public.shop_article_in_scope(a.site_id, scope.scope_site_id, scope.scope_shared, scope.scope_stock_site_ids)
      AND public.get_public_shop_presentation(p_slug) -> 'productThumbnails' = 'true'::jsonb
  ), '{}'::text[]);
$$;

REVOKE ALL ON FUNCTION public.get_shop_article_gallery(uuid), public.save_shop_article_gallery(uuid, text[], text[]),
  public.get_public_shop_article_images(text, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_shop_article_gallery(uuid), public.save_shop_article_gallery(uuid, text[], text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_shop_article_images(text, uuid) TO anon, authenticated;

COMMIT;
