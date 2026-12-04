-- Shop presentation revisions are independent from legacy settings and sales.
-- Only a published revision of a currently public shop is visible anonymously.
BEGIN;

CREATE SCHEMA shop_internal;
REVOKE ALL ON SCHEMA shop_internal FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE shop_internal.presentation_revisions (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  config jsonb NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  published_by uuid NOT NULL,
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE shop_internal.presentation_workspaces (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  version bigint NOT NULL CHECK (version > 0),
  draft jsonb NOT NULL,
  published_revision_id uuid,
  FOREIGN KEY (tenant_id, published_revision_id)
    REFERENCES shop_internal.presentation_revisions(tenant_id, id)
);

ALTER TABLE shop_internal.presentation_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_internal.presentation_workspaces ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA shop_internal FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION shop_internal.require_presentation_editor(p_tenant_id uuid)
RETURNS void LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE p.id = auth.uid()
      AND p.tenant_id = p_tenant_id
      AND COALESCE(p.is_active, true)
      AND (
        public.current_user_is_owner()
        OR public._cr_profile_has_permission(p.id, 'manage_settings')
      )
  ) THEN
    RAISE EXCEPTION 'SHOP_PRESENTATION_ACCESS_DENIED' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE FUNCTION shop_internal.validate_presentation(p_config jsonb)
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
      'showReferences', 'showStock', 'lowStockThreshold'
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

  FOREACH setting_name IN ARRAY ARRAY['cover', 'showReferences', 'showStock'] LOOP
    IF p_config ? setting_name AND jsonb_typeof(p_config -> setting_name) <> 'boolean' THEN
      RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  FOREACH setting_name IN ARRAY ARRAY['coverTitle', 'coverSubtitle', 'coverCtaLabel'] LOOP
    IF p_config ? setting_name AND (
      jsonb_typeof(p_config -> setting_name) <> 'string'
      OR length(p_config ->> setting_name) > CASE setting_name
        WHEN 'coverTitle' THEN 160
        WHEN 'coverSubtitle' THEN 400
        ELSE 80
      END
    ) THEN
      RAISE EXCEPTION 'SHOP_PRESENTATION_CONFIG_INVALID' USING ERRCODE = '22023';
    END IF;
  END LOOP;
END;
$$;

CREATE FUNCTION shop_internal.presentation_state(p_tenant_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT jsonb_build_object(
        'version', w.version,
        'config', w.draft,
        'publishedRevisionId', w.published_revision_id,
        'draftIsPublished', r.id IS NOT NULL AND r.config = w.draft
      )
      FROM shop_internal.presentation_workspaces AS w
      LEFT JOIN shop_internal.presentation_revisions AS r
        ON r.tenant_id = w.tenant_id AND r.id = w.published_revision_id
      WHERE w.tenant_id = p_tenant_id
    ),
    '{"version":0,"config":null,"publishedRevisionId":null,"draftIsPublished":false}'::jsonb
  );
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA shop_internal FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.get_shop_presentation_draft(p_tenant_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM shop_internal.require_presentation_editor(p_tenant_id);
  RETURN shop_internal.presentation_state(p_tenant_id);
END;
$$;

CREATE FUNCTION public.save_shop_presentation_draft(
  p_tenant_id uuid, p_config jsonb, p_expected_version bigint
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM shop_internal.require_presentation_editor(p_tenant_id);
  PERFORM shop_internal.validate_presentation(p_config);

  IF p_expected_version = 0 THEN
    INSERT INTO shop_internal.presentation_workspaces (tenant_id, version, draft)
    VALUES (p_tenant_id, 1, p_config)
    ON CONFLICT (tenant_id) DO NOTHING;
  ELSE
    UPDATE shop_internal.presentation_workspaces AS w
    SET draft = p_config, version = w.version + 1
    WHERE w.tenant_id = p_tenant_id AND w.version = p_expected_version;
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SHOP_PRESENTATION_VERSION_CONFLICT' USING ERRCODE = '40001';
  END IF;

  RETURN shop_internal.presentation_state(p_tenant_id);
END;
$$;

CREATE FUNCTION public.publish_shop_presentation(p_tenant_id uuid, p_expected_version bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  workspace shop_internal.presentation_workspaces%ROWTYPE;
  revision_id uuid;
BEGIN
  PERFORM shop_internal.require_presentation_editor(p_tenant_id);

  SELECT w.* INTO workspace
  FROM shop_internal.presentation_workspaces AS w
  WHERE w.tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SHOP_PRESENTATION_DRAFT_REQUIRED' USING ERRCODE = '22023';
  END IF;
  IF workspace.version IS DISTINCT FROM p_expected_version THEN
    RAISE EXCEPTION 'SHOP_PRESENTATION_VERSION_CONFLICT' USING ERRCODE = '40001';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.tenants AS t
    CROSS JOIN LATERAL public.shop_scope(t.id, false) AS scope
    WHERE t.id = p_tenant_id
      AND length(btrim(t.public_slug)) BETWEEN 1 AND 120
      AND scope.scope_site_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'SHOP_PRESENTATION_NOT_PUBLISHABLE' USING ERRCODE = '22023';
  END IF;

  PERFORM shop_internal.validate_presentation(workspace.draft);

  IF EXISTS (
    SELECT 1 FROM shop_internal.presentation_revisions AS r
    WHERE r.tenant_id = p_tenant_id
      AND r.id = workspace.published_revision_id
      AND r.config = workspace.draft
  ) THEN
    RETURN shop_internal.presentation_state(p_tenant_id);
  END IF;

  INSERT INTO shop_internal.presentation_revisions (tenant_id, config, published_by)
  VALUES (p_tenant_id, workspace.draft, auth.uid())
  RETURNING id INTO revision_id;

  UPDATE shop_internal.presentation_workspaces AS w
  SET published_revision_id = revision_id, version = w.version + 1
  WHERE w.tenant_id = p_tenant_id;

  RETURN shop_internal.presentation_state(p_tenant_id);
END;
$$;

CREATE FUNCTION public.get_public_shop_presentation(p_slug text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.config
  FROM public.tenants AS t
  JOIN shop_internal.presentation_workspaces AS w ON w.tenant_id = t.id
  JOIN shop_internal.presentation_revisions AS r ON r.tenant_id = t.id AND r.id = w.published_revision_id
  CROSS JOIN LATERAL public.shop_scope(t.id, true) AS scope
  WHERE length(p_slug) BETWEEN 1 AND 120
    AND t.public_slug = p_slug
    AND scope.scope_site_id IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.get_shop_presentation_draft(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_shop_presentation_draft(uuid, jsonb, bigint) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.publish_shop_presentation(uuid, bigint) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_public_shop_presentation(text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_shop_presentation_draft(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_shop_presentation_draft(uuid, jsonb, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.publish_shop_presentation(uuid, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_shop_presentation(text) TO anon, authenticated;

COMMIT;
