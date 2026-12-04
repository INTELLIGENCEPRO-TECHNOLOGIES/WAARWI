-- Validate carousel preferences on the existing draft and publication path.
CREATE OR REPLACE FUNCTION shop_internal.validate_presentation(p_config jsonb)
RETURNS void LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  setting_name text;
  slide jsonb;
  image_url text;
BEGIN
  IF jsonb_typeof(p_config) IS DISTINCT FROM 'object' OR pg_column_size(p_config) > 12288 THEN
    RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
  END IF;

  FOR setting_name IN SELECT jsonb_object_keys(p_config) LOOP
    IF NOT (setting_name = ANY (ARRAY[
      'layout', 'theme', 'mode', 'density', 'font', 'radius', 'accentLight', 'accentDark',
      'cover', 'coverTitle', 'coverSubtitle', 'coverCtaLabel',
      'showReferences', 'showStock', 'lowStockThreshold', 'readability', 'adaptProductPhoto', 'footerBlocks', 'openingHours',
      'productReassurance', 'reassuranceText', 'productQuantity', 'productThumbnails', 'catalogueColumns',
      'coverImage', 'coverHeight', 'coverFocusX', 'coverFocusY', 'themedOrderFlow',
      'coverSlides', 'coverAutoplay', 'motion', 'recentlyViewed'
    ])) THEN
      RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  IF COALESCE(p_config ->> 'layout', '') NOT IN ('comptoir', 'vitrine')
     OR COALESCE(p_config ->> 'theme', '') NOT IN ('essentiel', 'reference', 'galerie', 'courses')
     OR COALESCE(p_config ->> 'mode', '') NOT IN ('light', 'dark', 'system')
     OR (p_config ? 'density' AND COALESCE(p_config ->> 'density', '') NOT IN ('compact', 'comfortable', 'spacious'))
     OR (p_config ? 'font' AND COALESCE(p_config ->> 'font', '') NOT IN ('inter', 'system'))
     OR (p_config ? 'radius' AND (p_config -> 'radius') NOT IN ('0'::jsonb, '6'::jsonb, '12'::jsonb))
     OR (p_config ? 'catalogueColumns' AND (p_config -> 'catalogueColumns') NOT IN ('3'::jsonb, '4'::jsonb, '5'::jsonb))
     OR (p_config ? 'coverHeight' AND COALESCE(p_config ->> 'coverHeight', '') NOT IN ('compact', 'standard', 'tall'))
     OR (p_config ? 'lowStockThreshold' AND (
       jsonb_typeof(p_config -> 'lowStockThreshold') <> 'number'
       OR (p_config ->> 'lowStockThreshold') !~ '^([1-9]|1[0-9]|20)$'
     )) THEN
    RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
  END IF;

  FOREACH setting_name IN ARRAY ARRAY['accentLight', 'accentDark'] LOOP
    IF p_config ? setting_name AND (
      jsonb_typeof(p_config -> setting_name) <> 'string'
      OR (p_config ->> setting_name) !~ '^#[0-9A-Fa-f]{6}$'
    ) THEN
      RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  FOREACH setting_name IN ARRAY ARRAY[
    'cover', 'showReferences', 'showStock', 'readability', 'adaptProductPhoto', 'productReassurance',
    'productQuantity', 'productThumbnails', 'coverImage', 'themedOrderFlow', 'coverAutoplay', 'motion', 'recentlyViewed'
  ] LOOP
    IF p_config ? setting_name AND jsonb_typeof(p_config -> setting_name) <> 'boolean' THEN
      RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  FOREACH setting_name IN ARRAY ARRAY['coverFocusX', 'coverFocusY'] LOOP
    IF p_config ? setting_name AND (
      jsonb_typeof(p_config -> setting_name) <> 'number'
      OR (p_config ->> setting_name) !~ '^(0|[1-9][0-9]?|100)$'
    ) THEN
      RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  IF p_config ? 'footerBlocks' THEN
    IF jsonb_typeof(p_config -> 'footerBlocks') <> 'array' THEN
      RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(p_config -> 'footerBlocks') > 7
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(p_config -> 'footerBlocks') AS block(name)
        WHERE name IS NULL OR name NOT IN ('identity', 'help', 'fulfilment', 'hours', 'whatsapp', 'address', 'social')
      )
      OR (SELECT count(DISTINCT name) FROM jsonb_array_elements_text(p_config -> 'footerBlocks') AS block(name))
        <> jsonb_array_length(p_config -> 'footerBlocks') THEN
      RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
    END IF;
  END IF;

  FOREACH setting_name IN ARRAY ARRAY['coverTitle', 'coverSubtitle', 'coverCtaLabel', 'openingHours', 'reassuranceText'] LOOP
    IF p_config ? setting_name AND (
      jsonb_typeof(p_config -> setting_name) <> 'string'
      OR length(p_config ->> setting_name) > CASE setting_name
        WHEN 'coverTitle' THEN 160
        WHEN 'coverSubtitle' THEN 400
        WHEN 'openingHours' THEN 360
        WHEN 'reassuranceText' THEN 180
        ELSE 80
      END
    ) THEN
      RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  IF p_config ? 'coverSlides' THEN
    IF jsonb_typeof(p_config -> 'coverSlides') <> 'array' THEN
      RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(p_config -> 'coverSlides') > 5 THEN
      RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
    END IF;

    FOR slide IN SELECT value FROM jsonb_array_elements(p_config -> 'coverSlides') LOOP
      IF jsonb_typeof(slide) <> 'object' THEN
        RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
      END IF;
      IF EXISTS (
        SELECT 1 FROM jsonb_object_keys(slide) AS field(name)
        WHERE field.name NOT IN ('imageUrl', 'alt', 'title', 'subtitle', 'ctaLabel', 'categoryId', 'focusX', 'focusY')
      ) THEN
        RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
      END IF;

      image_url := slide ->> 'imageUrl';
      IF jsonb_typeof(slide -> 'imageUrl') IS DISTINCT FROM 'string'
        OR length(image_url) > 800
        OR strpos(image_url, chr(92)) > 0
        OR image_url ~ '[[:space:][:cntrl:]]'
        OR (
          image_url !~ '^/[^/]'
          AND image_url !~* '^https://([a-z0-9.-]+|\[[a-f0-9:.]+\])(:[0-9]{1,5})?([/?#]|$)'
        ) THEN
        RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
      END IF;

      IF slide ? 'categoryId' AND (
        jsonb_typeof(slide -> 'categoryId') <> 'string'
        OR (slide ->> 'categoryId') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      ) THEN
        RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
      END IF;

      FOREACH setting_name IN ARRAY ARRAY['alt', 'title', 'subtitle', 'ctaLabel'] LOOP
        IF slide ? setting_name AND (
          jsonb_typeof(slide -> setting_name) <> 'string'
          OR length(slide ->> setting_name) > CASE setting_name
            WHEN 'alt' THEN 240
            WHEN 'title' THEN 160
            WHEN 'subtitle' THEN 280
            ELSE 80
          END
        ) THEN
          RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
        END IF;
      END LOOP;

      FOREACH setting_name IN ARRAY ARRAY['focusX', 'focusY'] LOOP
        IF slide ? setting_name AND (
          jsonb_typeof(slide -> setting_name) <> 'number'
          OR (slide ->> setting_name) !~ '^(0|[1-9][0-9]?|100)$'
        ) THEN
          RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
        END IF;
      END LOOP;
    END LOOP;
  END IF;
END;
$$;

-- Public URLs serve immutable shop images. The catalog still decides which images to display.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('shop-media', 'shop-media', true, 4194304, ARRAY['image/jpeg', 'image/png', 'image/webp']);

CREATE FUNCTION shop_internal.can_upload_shop_media(p_tenant_id uuid)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM shop_internal.require_presentation_editor(p_tenant_id);
  RETURN true;
EXCEPTION WHEN insufficient_privilege THEN
  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION shop_internal.can_upload_shop_media(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION shop_internal.can_upload_shop_media(uuid) TO authenticated;

CREATE POLICY "shop_media_tenant_editor_upload"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'shop-media'
    AND split_part(name, '/', 1) = (SELECT public.current_tenant_id()::text)
    AND name ~ '^[0-9a-f-]{36}/(covers/cover-[0-9a-f-]{36}\.webp|shop/logo-[0-9a-f-]{36}\.(jpg|png|webp))$'
    AND (SELECT shop_internal.can_upload_shop_media(public.current_tenant_id()))
  );
