-- Accept the order-screen theme preference without changing published presentations.
CREATE OR REPLACE FUNCTION shop_internal.validate_presentation(p_config jsonb)
RETURNS void LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  setting_name text;
BEGIN
  IF jsonb_typeof(p_config) IS DISTINCT FROM 'object' OR pg_column_size(p_config) > 4096 THEN
    RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
  END IF;

  FOR setting_name IN SELECT jsonb_object_keys(p_config) LOOP
    IF NOT (setting_name = ANY (ARRAY[
      'layout', 'theme', 'mode', 'density', 'font', 'radius', 'accentLight', 'accentDark',
      'cover', 'coverTitle', 'coverSubtitle', 'coverCtaLabel',
      'showReferences', 'showStock', 'lowStockThreshold', 'readability', 'adaptProductPhoto', 'footerBlocks', 'openingHours',
      'productReassurance', 'reassuranceText', 'productQuantity', 'productThumbnails', 'catalogueColumns',
      'coverImage', 'coverHeight', 'coverFocusX', 'coverFocusY', 'themedOrderFlow'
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
    'cover', 'showReferences', 'showStock', 'readability', 'adaptProductPhoto', 'productReassurance', 'productQuantity', 'productThumbnails', 'coverImage', 'themedOrderFlow'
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
END;
$$;
