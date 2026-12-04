-- Tracking proofs validate a full phone number. Only the existing Senegalese
-- national format is expanded without an explicit international prefix.
CREATE FUNCTION shop_internal.tracking_phone(p_phone text)
RETURNS text
LANGUAGE plpgsql IMMUTABLE STRICT
SET search_path = ''
AS $$
DECLARE
  v_phone text;
  v_digits text;
BEGIN
  IF char_length(p_phone) > 40 THEN RETURN NULL; END IF;

  v_phone := btrim(translate(p_phone, chr(160) || chr(8239), '  '));
  IF v_phone !~ '^\+?[0-9 ().-]+$' THEN RETURN NULL; END IF;
  v_digits := regexp_replace(v_phone, '[^0-9]', '', 'g');

  IF left(v_phone, 1) = '+' OR left(v_digits, 2) = '00' THEN
    IF left(v_phone, 1) <> '+' THEN v_digits := substr(v_digits, 3); END IF;
    IF v_digits !~ '^[1-9][0-9]{7,14}$' THEN RETURN NULL; END IF;
  ELSIF v_digits ~ '^[1-9][0-9]{8}$' THEN
    v_digits := '221' || v_digits;
  END IF;

  IF v_digits !~ '^[0-9]{8,15}$'
    OR (left(v_digits, 3) = '221' AND v_digits !~ '^221[1-9][0-9]{8}$') THEN
    RETURN NULL;
  END IF;

  RETURN v_digits;
END;
$$;

CREATE FUNCTION shop_internal.track_order_receipt(
  p_tenant_id uuid,
  p_order_number text,
  p_phone text,
  p_legacy boolean
)
RETURNS jsonb
LANGUAGE plpgsql STABLE STRICT
SET search_path = ''
AS $$
DECLARE
  v_phone text;
  v_receipt jsonb;
  v_statuses constant text[] := ARRAY['nouvelle', 'confirmee', 'en_preparation', 'prete', 'livree', 'annulee'];
BEGIN
  IF char_length(p_order_number) > 120 OR btrim(p_order_number) = '' THEN RETURN NULL; END IF;
  v_phone := shop_internal.tracking_phone(p_phone);
  IF v_phone IS NULL THEN RETURN NULL; END IF;

  SELECT jsonb_build_object(
    'order_number', o.order_number,
    'status', CASE WHEN o.status = ANY (v_statuses) THEN o.status END,
    'payment_status', CASE WHEN o.payment_status IN ('non_paye', 'en_attente', 'paye', 'rembourse') THEN o.payment_status END,
    'payment_mode', CASE WHEN o.payment_mode IN ('livraison', 'retrait', 'wave', 'orange_money', 'free_money') THEN o.payment_mode END,
    'delivery_mode', CASE WHEN o.delivery_mode IN ('livraison', 'retrait') THEN o.delivery_mode END,
    'total', o.total,
    'created_at', o.created_at,
    'items', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'article_name', i.article_name,
        'quantity', i.quantity,
        'unit_price', i.unit_price,
        'line_total', i.line_total
      ) ORDER BY i.created_at, i.id)
      FROM public.online_order_items AS i
      WHERE i.tenant_id = o.tenant_id AND i.order_id = o.id
    ), '[]'::jsonb),
    'history', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'new_status', h.new_status,
        'created_at', h.created_at
      ) ORDER BY h.created_at, h.id)
      FROM public.online_order_status_history AS h
      WHERE h.tenant_id = o.tenant_id AND h.order_id = o.id
        AND h.new_status = ANY (v_statuses)
    ), '[]'::jsonb)
  ) || CASE WHEN p_legacy THEN jsonb_build_object('id', o.id) ELSE '{}'::jsonb END
  INTO v_receipt
  FROM public.online_orders AS o
  WHERE o.tenant_id = p_tenant_id
    AND o.order_number = btrim(p_order_number)
    AND v_phone IN (
      shop_internal.tracking_phone(o.customer_phone),
      shop_internal.tracking_phone(o.customer_whatsapp)
    );

  RETURN v_receipt;
END;
$$;

REVOKE EXECUTE ON FUNCTION shop_internal.tracking_phone(text),
  shop_internal.track_order_receipt(uuid, text, text, boolean)
  FROM PUBLIC, anon, authenticated, service_role;

-- Existing orders can be tracked after the shop stops accepting new orders.
-- The slug alone never returns any information about a shop or its orders.
CREATE FUNCTION public.track_online_order_by_slug(p_slug text, p_order_number text, p_phone text)
RETURNS jsonb
LANGUAGE sql STABLE STRICT SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT shop_internal.track_order_receipt(t.id, p_order_number, p_phone, false)
  FROM public.tenants AS t
  WHERE char_length(p_slug) BETWEEN 1 AND 120 AND t.public_slug = p_slug;
$$;

-- Cached clients still use the tenant ID entry point. Keep their update key,
-- applying exactly the same phone validation and receipt filters.
CREATE OR REPLACE FUNCTION public.track_online_order(p_tenant_id uuid, p_order_number text, p_phone text)
RETURNS jsonb
LANGUAGE sql STABLE STRICT SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT shop_internal.track_order_receipt(p_tenant_id, p_order_number, p_phone, true);
$$;

REVOKE EXECUTE ON FUNCTION public.track_online_order_by_slug(text, text, text),
  public.track_online_order(uuid, text, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.track_online_order_by_slug(text, text, text),
  public.track_online_order(uuid, text, text) TO anon, authenticated;
