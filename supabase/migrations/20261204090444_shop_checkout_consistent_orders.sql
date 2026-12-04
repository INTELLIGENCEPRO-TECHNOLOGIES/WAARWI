-- Preserve the existing RPC for installed clients. New checkouts send a
-- request key and confirm the displayed price before an order is recorded.
ALTER TABLE public.online_orders
  ADD COLUMN IF NOT EXISTS checkout_request_id uuid,
  ADD COLUMN IF NOT EXISTS checkout_request_fingerprint text;

CREATE UNIQUE INDEX IF NOT EXISTS online_orders_tenant_checkout_request_idx
  ON public.online_orders (tenant_id, checkout_request_id)
  WHERE checkout_request_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.create_online_order(p_tenant_id uuid, p_customer jsonb, p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_scope record;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric := 0;
  v_line record;
  v_article record;
  v_available numeric;
  v_lines jsonb := '[]'::jsonb;
  v_l jsonb;
  v_delivery_mode text;
  v_payment_mode text;
  v_payment_status text;
  v_checkout_settings record;
  v_request_id uuid;
  v_fingerprint text;
  v_previous record;
  v_receipt_lines jsonb;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Boutique indisponible' USING ERRCODE = '42501';
  END IF;

  SELECT ss.delivery_modes, ss.payment_modes
  INTO v_checkout_settings
  FROM public.shop_settings ss
  WHERE ss.tenant_id = p_tenant_id
  FOR SHARE;

  SELECT * INTO v_scope FROM public.shop_scope(p_tenant_id, true);
  IF v_scope.scope_site_id IS NULL THEN
    RAISE EXCEPTION 'Boutique indisponible' USING ERRCODE = '42501';
  END IF;

  IF jsonb_typeof(p_customer) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Coordonnées de commande obligatoires' USING ERRCODE = '22023';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Panier vide';
  END IF;
  IF jsonb_array_length(p_items) > 200 THEN
    RAISE EXCEPTION 'Panier trop volumineux';
  END IF;

  IF coalesce(trim(p_customer ->> 'customer_name'), '') = ''
     OR coalesce(trim(p_customer ->> 'customer_phone'), '') = '' THEN
    RAISE EXCEPTION 'Nom et téléphone obligatoires';
  END IF;

  -- Treat the seeded payment label and its canonical code as the same request.
  IF p_customer ->> 'payment_mode' = 'paiement_livraison' THEN
    p_customer := p_customer || '{"payment_mode":"livraison"}'::jsonb;
  END IF;

  IF p_customer ? 'request_id' THEN
    IF coalesce(p_customer ->> 'request_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'SHOP_ORDER_REQUEST_INVALID' USING ERRCODE = '22023';
    END IF;

    v_request_id := (p_customer ->> 'request_id')::uuid;
    v_fingerprint := encode(sha256(convert_to(jsonb_build_array(p_customer - 'request_id', p_items)::text, 'UTF8')), 'hex');

    -- Serialize retries of the same checkout without holding a shop-wide lock.
    PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant_id::text || ':' || v_request_id::text, 0));
    SELECT oo.id, oo.order_number, oo.total, oo.delivery_fee, oo.delivery_mode, oo.payment_mode, oo.checkout_request_fingerprint
    INTO v_previous
    FROM public.online_orders oo
    WHERE oo.tenant_id = p_tenant_id AND oo.checkout_request_id = v_request_id;

    IF FOUND THEN
      IF v_previous.checkout_request_fingerprint IS DISTINCT FROM v_fingerprint THEN
        RAISE EXCEPTION 'SHOP_ORDER_REQUEST_CHANGED' USING ERRCODE = '22023';
      END IF;

      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'article_id', item.article_id, 'name', item.article_name,
        'qty', item.quantity, 'price', item.unit_price
      ) ORDER BY item.article_id), '[]'::jsonb)
      INTO v_receipt_lines
      FROM public.online_order_items item
      WHERE item.tenant_id = p_tenant_id AND item.order_id = v_previous.id;

      RETURN jsonb_build_object(
        'id', v_previous.id, 'order_number', v_previous.order_number, 'total', v_previous.total,
        'delivery_fee', v_previous.delivery_fee, 'delivery_mode', v_previous.delivery_mode,
        'payment_mode', v_previous.payment_mode, 'lines', v_receipt_lines
      );
    END IF;
  END IF;

  v_delivery_mode := p_customer ->> 'delivery_mode';
  v_payment_mode := p_customer ->> 'payment_mode';

  IF v_delivery_mode IS NULL OR v_delivery_mode NOT IN ('retrait', 'livraison')
     OR (p_customer ? 'expected_site_id' AND (p_customer ->> 'expected_site_id') IS DISTINCT FROM v_scope.scope_site_id::text)
     OR jsonb_typeof(v_checkout_settings.delivery_modes) IS DISTINCT FROM 'array'
     OR NOT (v_checkout_settings.delivery_modes ? v_delivery_mode)
     OR v_payment_mode IS NULL
     OR v_payment_mode NOT IN ('wave', 'orange_money', 'free_money', 'livraison', 'retrait', 'especes', 'virement')
     OR jsonb_typeof(v_checkout_settings.payment_modes) IS DISTINCT FROM 'array'
     OR NOT (v_checkout_settings.payment_modes ? v_payment_mode
             OR (v_payment_mode = 'livraison' AND v_checkout_settings.payment_modes ? 'paiement_livraison'))
     OR (v_payment_mode IN ('livraison', 'retrait') AND v_payment_mode <> v_delivery_mode) THEN
    RAISE EXCEPTION 'SHOP_ORDER_OPTIONS_CHANGED' USING ERRCODE = '22023';
  END IF;

  IF v_delivery_mode = 'livraison' AND coalesce(trim(p_customer ->> 'delivery_address'), '') = '' THEN
    RAISE EXCEPTION 'Adresse de livraison obligatoire' USING ERRCODE = '22023';
  END IF;

  v_payment_status := CASE WHEN v_payment_mode IN ('wave', 'orange_money', 'free_money')
                           THEN 'en_attente' ELSE 'non_paye' END;

  FOR v_line IN
    SELECT x.aid, sum(x.qty) AS qty, count(*) AS line_count, count(x.expected_price) AS price_count,
           bool_or(x.has_expected_price) AS has_expected_price,
           min(x.expected_price) AS min_price, max(x.expected_price) AS max_price
    FROM (
      SELECT e ->> 'article_id' AS aid,
             CASE WHEN (e ->> 'quantity') ~ '^\s*[0-9]+(\.[0-9]+)?\s*$'
                  THEN floor((e ->> 'quantity')::numeric) ELSE 0 END AS qty,
             e ? 'expected_unit_price' AS has_expected_price,
             CASE WHEN jsonb_typeof(e -> 'expected_unit_price') = 'number'
                  THEN (e ->> 'expected_unit_price')::numeric END AS expected_price
      FROM jsonb_array_elements(p_items) e
    ) x
    GROUP BY x.aid
    ORDER BY x.aid
  LOOP
    IF v_line.qty IS NULL OR v_line.qty < 1 THEN
      RAISE EXCEPTION 'Quantite invalide';
    END IF;
    IF v_line.qty > 10000 THEN
      RAISE EXCEPTION 'Quantite trop elevee';
    END IF;
    IF v_line.aid IS NULL OR v_line.aid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'Article indisponible dans cette boutique';
    END IF;

    SELECT a.id, a.name, a.internal_ref, a.sale_price,
           coalesce(a.track_stock, true) AS track_stock
    INTO v_article
    FROM articles a
    WHERE a.id = v_line.aid::uuid
      AND a.tenant_id = p_tenant_id
      AND a.is_active = true
      AND public.shop_article_in_scope(a.site_id, v_scope.scope_site_id, v_scope.scope_shared, v_scope.scope_stock_site_ids)
    FOR SHARE OF a;

    IF v_article.id IS NULL THEN
      RAISE EXCEPTION 'Article indisponible dans cette boutique';
    END IF;

    IF v_article.sale_price IS NULL OR v_article.sale_price < 0 THEN
      RAISE EXCEPTION 'SHOP_ORDER_PRICE_UNAVAILABLE' USING ERRCODE = '22023';
    END IF;

    IF (v_request_id IS NOT NULL OR v_line.has_expected_price)
       AND (v_line.price_count <> v_line.line_count OR v_line.min_price IS DISTINCT FROM v_article.sale_price
            OR v_line.max_price IS DISTINCT FROM v_article.sale_price) THEN
      RAISE EXCEPTION 'SHOP_ORDER_PRICE_CHANGED' USING ERRCODE = '22023';
    END IF;

    IF v_article.track_stock THEN
      SELECT coalesce(sum(sl.quantity), 0) INTO v_available
      FROM stock_levels sl
      WHERE sl.tenant_id = p_tenant_id AND sl.article_id = v_article.id
        AND sl.site_id = ANY (v_scope.scope_stock_site_ids);
      IF v_available < v_line.qty THEN
        RAISE EXCEPTION 'Stock insuffisant pour « % » (disponible : %)', v_article.name, greatest(v_available, 0);
      END IF;
    END IF;

    v_lines := v_lines || jsonb_build_object(
      'article_id', v_article.id, 'name', v_article.name, 'internal_ref', v_article.internal_ref,
      'qty', v_line.qty, 'price', v_article.sale_price);
    v_subtotal := v_subtotal + v_article.sale_price * v_line.qty;
  END LOOP;

  v_order_number := public.next_online_order_number(p_tenant_id);
  IF v_order_number IS NULL THEN
    v_order_number := 'WEB-' || to_char(now(), 'YYYYMMDDHH24MISS');
  END IF;

  INSERT INTO online_orders (
    tenant_id, site_id, order_number, customer_name, customer_phone, customer_whatsapp,
    customer_email, customer_address, customer_note, delivery_mode, delivery_address,
    delivery_fee, payment_mode, payment_status, subtotal, total, status, internal_note, sale_id,
    checkout_request_id, checkout_request_fingerprint
  ) VALUES (
    p_tenant_id, v_scope.scope_site_id, v_order_number,
    left(coalesce(trim(p_customer ->> 'customer_name'), ''), 160),
    left(coalesce(trim(p_customer ->> 'customer_phone'), ''), 40),
    left(coalesce(trim(p_customer ->> 'customer_whatsapp'), ''), 40),
    left(coalesce(trim(p_customer ->> 'customer_email'), ''), 160),
    left(coalesce(trim(p_customer ->> 'customer_address'), ''), 400),
    left(coalesce(trim(p_customer ->> 'customer_note'), ''), 1000),
    v_delivery_mode,
    CASE WHEN v_delivery_mode = 'livraison'
         THEN left(coalesce(trim(p_customer ->> 'delivery_address'), ''), 400) ELSE '' END,
    0, v_payment_mode, v_payment_status, v_subtotal, v_subtotal, 'nouvelle', '', NULL,
    v_request_id, v_fingerprint
  ) RETURNING id INTO v_order_id;

  FOR v_l IN SELECT * FROM jsonb_array_elements(v_lines) LOOP
    INSERT INTO online_order_items (
      tenant_id, order_id, article_id, article_name, internal_ref, quantity, unit_price, line_total
    ) VALUES (
      p_tenant_id, v_order_id, (v_l ->> 'article_id')::uuid, v_l ->> 'name', v_l ->> 'internal_ref',
      (v_l ->> 'qty')::numeric, (v_l ->> 'price')::numeric,
      (v_l ->> 'price')::numeric * (v_l ->> 'qty')::numeric
    );
  END LOOP;

  SELECT coalesce(jsonb_agg(line - 'internal_ref'), '[]'::jsonb) INTO v_receipt_lines
  FROM jsonb_array_elements(v_lines) line;

  RETURN jsonb_build_object(
    'id', v_order_id, 'order_number', v_order_number, 'total', v_subtotal,
    'delivery_fee', 0, 'delivery_mode', v_delivery_mode, 'payment_mode', v_payment_mode, 'lines', v_receipt_lines
  );
END $$;
