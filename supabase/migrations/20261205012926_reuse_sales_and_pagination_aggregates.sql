CREATE OR REPLACE FUNCTION public.get_financial_summary(p_site_id uuid DEFAULT NULL::uuid, p_from date DEFAULT CURRENT_DATE, p_to date DEFAULT CURRENT_DATE, p_cash_session_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
v_tenant_id           uuid;
v_tz                  text;
v_ts_from             timestamptz;
v_ts_to               timestamptz;
v_ventes_validees     numeric := 0;
v_retours             numeric := 0;
v_cogs_ventes         numeric := 0;
v_cogs_retours        numeric := 0;
v_charges             numeric := 0;
v_nb_ventes           bigint  := 0;
v_nb_retours          bigint  := 0;
v_nb_ventes_retour    bigint  := 0;
v_nb_annulations      bigint  := 0;
v_montant_annule      numeric := 0;
v_nb_lignes_sans_cout bigint  := 0;
v_ca_net              numeric;
v_cogs_net            numeric;
v_marge_brute         numeric;
v_taux_marque         numeric;
v_taux_marge          numeric;
v_resultat            numeric;
BEGIN
v_tenant_id := current_tenant_id();
IF v_tenant_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

IF p_site_id IS NOT NULL THEN
IF NOT EXISTS (SELECT 1 FROM sites WHERE id = p_site_id AND tenant_id = v_tenant_id) THEN
RAISE EXCEPTION 'Site not authorized';
END IF;
END IF;

SELECT COALESCE(NULLIF(settings->>'timezone', ''), 'Africa/Dakar') INTO v_tz FROM tenants WHERE id = v_tenant_id;
v_tz := COALESCE(v_tz, 'Africa/Dakar');
v_ts_from := (p_from::timestamp AT TIME ZONE v_tz);
v_ts_to   := ((p_to + 1)::timestamp AT TIME ZONE v_tz);

-- Aggregate sale amounts separately from their lines so multi-line sales count once.
WITH scoped_sales AS MATERIALIZED (
  SELECT s.id, s.status, s.total, s.vat_amount
  FROM sales s
  WHERE s.tenant_id = v_tenant_id
    AND s.status IN ('paid', 'partial', 'validated', 'cancelled')
    AND s.created_at >= v_ts_from AND s.created_at < v_ts_to
    AND (p_site_id IS NULL OR s.site_id = p_site_id)
    AND (p_cash_session_ids IS NULL OR s.cash_session_id = ANY (p_cash_session_ids))
), sale_totals AS (
  SELECT coalesce(sum(total - coalesce(vat_amount, 0)) FILTER (WHERE status <> 'cancelled'), 0) AS net_sales,
         count(*) FILTER (WHERE status <> 'cancelled') AS sale_count,
         count(*) FILTER (WHERE status = 'cancelled') AS cancel_count,
         coalesce(sum(total) FILTER (WHERE status = 'cancelled'), 0) AS cancelled_total
  FROM scoped_sales
), line_totals AS (
  SELECT coalesce(sum(si.purchase_cost * si.quantity), 0) AS sales_cost,
         count(a.id) AS missing_cost
  FROM scoped_sales s
  JOIN sale_items si ON si.sale_id = s.id
  LEFT JOIN articles a ON a.id = si.article_id AND a.track_stock AND coalesce(si.purchase_cost, 0) = 0
  WHERE s.status <> 'cancelled'
)
SELECT s.net_sales, l.sales_cost, s.sale_count, l.missing_cost, s.cancel_count, s.cancelled_total
INTO v_ventes_validees, v_cogs_ventes, v_nb_ventes, v_nb_lignes_sans_cout, v_nb_annulations, v_montant_annule
FROM sale_totals s CROSS JOIN line_totals l;

SELECT COALESCE(SUM(COALESCE(sr.vat_net_amount, sr.total)), 0), COALESCE(SUM(ret_cost.cost), 0),
COUNT(*), COUNT(DISTINCT sr.sale_id)
INTO v_retours, v_cogs_retours, v_nb_retours, v_nb_ventes_retour
FROM sale_returns sr
LEFT JOIN LATERAL (
SELECT COALESCE(SUM(sri.purchase_cost * sri.quantity), 0) AS cost
FROM sale_return_items sri WHERE sri.return_id = sr.id
) ret_cost ON true
WHERE sr.tenant_id = v_tenant_id
AND sr.status = 'approved'
AND sr.created_at >= v_ts_from AND sr.created_at < v_ts_to
AND (p_site_id IS NULL OR sr.site_id = p_site_id)
AND (p_cash_session_ids IS NULL OR sr.cash_session_id = ANY (p_cash_session_ids));

SELECT COALESCE(SUM(cm.amount), 0) INTO v_charges
FROM cash_movements cm
WHERE cm.tenant_id = v_tenant_id AND cm.kind = 'expense'
AND cm.created_at >= v_ts_from AND cm.created_at < v_ts_to
AND (p_site_id IS NULL OR cm.site_id = p_site_id)
AND (p_cash_session_ids IS NULL OR cm.cash_session_id = ANY (p_cash_session_ids));

v_ca_net      := v_ventes_validees - v_retours;
v_cogs_net    := v_cogs_ventes - v_cogs_retours;
v_marge_brute := v_ca_net - v_cogs_net;
-- Taux de marque = marge / CA ; taux de marge = marge / CMV ; NULL si dénominateur nul.
v_taux_marque := CASE WHEN v_ca_net > 0 THEN ROUND((v_marge_brute / v_ca_net) * 100, 2) ELSE NULL END;
v_taux_marge  := CASE WHEN v_cogs_net > 0 THEN ROUND((v_marge_brute / v_cogs_net) * 100, 2) ELSE NULL END;
v_resultat    := v_marge_brute - v_charges;

RETURN jsonb_build_object(
'ventes_validees',       v_ventes_validees,
'retours',               v_retours,
'ca_net',                v_ca_net,
'cogs_ventes',           v_cogs_ventes,
'cogs_retours',          v_cogs_retours,
'cogs_net',              v_cogs_net,
'marge_brute',           v_marge_brute,
'taux_marque',           v_taux_marque,
'taux_marge',            v_taux_marge,
'charges_exploitation',  v_charges,
'resultat_exploitation', v_resultat,
'nb_ventes',             v_nb_ventes,
'nb_retours',            v_nb_retours,
'nb_ventes_avec_retour', v_nb_ventes_retour,
'nb_annulations',        v_nb_annulations,
'montant_annule',        v_montant_annule,
'nb_lignes_sans_cout',   v_nb_lignes_sans_cout
);
END;
$function$;

CREATE OR REPLACE FUNCTION public.rpc_paginated_stock(p_tenant_id uuid, p_site_id uuid, p_page_size integer DEFAULT 50, p_cursor_val text DEFAULT NULL::text, p_cursor_id uuid DEFAULT NULL::uuid, p_search text DEFAULT NULL::text, p_category_id uuid DEFAULT NULL::uuid, p_stock_filter text DEFAULT NULL::text, p_sort_col text DEFAULT 'name'::text, p_sort_dir text DEFAULT 'asc'::text, p_shared_articles boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
v_where text;
v_sql text;
v_rows jsonb;
v_totals jsonb;
v_safe_size int;
v_accessible_sites uuid[];
v_sort_column text;
v_sort_direction text;
v_cursor_cmp text;
BEGIN
IF p_tenant_id <> current_tenant_id() THEN
RAISE EXCEPTION 'Access denied';
END IF;
v_accessible_sites := current_user_accessible_site_ids();
IF NOT (p_site_id = ANY(v_accessible_sites)) THEN
RAISE EXCEPTION 'Access denied';
END IF;
v_safe_size := LEAST(GREATEST(COALESCE(p_page_size, 50), 1), 200);

v_sort_direction := CASE WHEN upper(COALESCE(p_sort_dir, 'asc')) = 'DESC' THEN 'DESC' ELSE 'ASC' END;
v_cursor_cmp := CASE WHEN v_sort_direction = 'ASC' THEN '>' ELSE '<' END;

v_sort_column := CASE COALESCE(p_sort_col, 'name')
WHEN 'name' THEN 'a.name'
WHEN 'stock' THEN 'COALESCE(sl.quantity, 0)'
WHEN 'min' THEN 'COALESCE(a.stock_min, 0)'
WHEN 'price' THEN 'a.sale_price'
ELSE 'a.name'
END;

v_where := 'WHERE a.tenant_id = ' || quote_literal(p_tenant_id)
|| ' AND a.is_active = true AND a.track_stock = true';

IF p_shared_articles THEN
v_where := v_where || ' AND (a.site_id IS NULL OR a.site_id = ' || quote_literal(p_site_id) || ')';
ELSE
v_where := v_where || ' AND a.site_id = ' || quote_literal(p_site_id);
END IF;

IF p_search IS NOT NULL AND p_search <> '' THEN
v_where := v_where || ' AND (a.name ILIKE ' || quote_literal('%' || p_search || '%')
|| ' OR a.internal_ref ILIKE ' || quote_literal('%' || p_search || '%')
|| ' OR a.oem_ref ILIKE ' || quote_literal('%' || p_search || '%')
|| ')';
END IF;
IF p_category_id IS NOT NULL THEN
v_where := v_where || ' AND a.category_id = ' || quote_literal(p_category_id);
END IF;
IF p_stock_filter IS NOT NULL AND p_stock_filter <> '' THEN
CASE p_stock_filter
WHEN 'out' THEN v_where := v_where || ' AND COALESCE(sl.quantity, 0) = 0';
WHEN 'low' THEN v_where := v_where || ' AND COALESCE(sl.quantity, 0) > 0 AND COALESCE(sl.quantity, 0) <= COALESCE(a.stock_min, 0)';
WHEN 'in' THEN v_where := v_where || ' AND COALESCE(sl.quantity, 0) > COALESCE(a.stock_min, 0)';
ELSE NULL;
END CASE;
END IF;
IF p_cursor_val IS NOT NULL AND p_cursor_id IS NOT NULL THEN
v_where := v_where || ' AND (' || v_sort_column || ', a.id) ' || v_cursor_cmp || ' (' || quote_literal(p_cursor_val) || ', ' || quote_literal(p_cursor_id) || ')';
END IF;

EXECUTE 'SELECT jsonb_build_object(
' || chr(39) || 'total_articles' || chr(39) || ', count(*),
' || chr(39) || 'in_stock' || chr(39) || ', count(*) FILTER (WHERE COALESCE(sl.quantity, 0) > COALESCE(a.stock_min, 0)),
' || chr(39) || 'low_stock' || chr(39) || ', count(*) FILTER (WHERE COALESCE(sl.quantity, 0) > 0 AND COALESCE(sl.quantity, 0) <= COALESCE(a.stock_min, 0)),
' || chr(39) || 'out_stock' || chr(39) || ', count(*) FILTER (WHERE COALESCE(sl.quantity, 0) = 0),
' || chr(39) || 'total_value' || chr(39) || ', COALESCE(sum(COALESCE(sl.quantity, 0) * a.purchase_price), 0)
) FROM articles a LEFT JOIN stock_levels sl ON sl.article_id = a.id AND sl.site_id = ' || quote_literal(p_site_id) || ' ' || v_where INTO v_totals;

v_sql := 'SELECT jsonb_agg(row_data) FROM (
SELECT jsonb_build_object(
' || chr(39) || 'id' || chr(39) || ', a.id,
' || chr(39) || 'article_id' || chr(39) || ', a.id,
' || chr(39) || 'name' || chr(39) || ', a.name,
' || chr(39) || 'internal_ref' || chr(39) || ', a.internal_ref,
' || chr(39) || 'oem_ref' || chr(39) || ', a.oem_ref,
' || chr(39) || 'barcode' || chr(39) || ', a.barcode,
' || chr(39) || 'category_id' || chr(39) || ', a.category_id,
' || chr(39) || 'sale_price' || chr(39) || ', a.sale_price,
' || chr(39) || 'purchase_price' || chr(39) || ', a.purchase_price,
' || chr(39) || 'quantity' || chr(39) || ', COALESCE(sl.quantity, 0),
' || chr(39) || 'stock_quantity' || chr(39) || ', COALESCE(sl.quantity, 0),
' || chr(39) || 'stock_min' || chr(39) || ', COALESCE(a.stock_min, 0)
) as row_data
FROM articles a LEFT JOIN stock_levels sl ON sl.article_id = a.id AND sl.site_id = ' || quote_literal(p_site_id) || '
' || v_where || '
ORDER BY ' || v_sort_column || ' ' || v_sort_direction || ', a.id ' || v_sort_direction || '
LIMIT ' || v_safe_size || '
) sub';
EXECUTE v_sql INTO v_rows;

RETURN jsonb_build_object(
'rows', COALESCE(v_rows, '[]'::jsonb),
'total_count', v_totals->'total_articles',
'totals', COALESCE(v_totals, '{}'::jsonb)
);
END;
$function$;

CREATE OR REPLACE FUNCTION public.rpc_paginated_invoices(p_tenant_id uuid, p_site_id uuid DEFAULT NULL::uuid, p_page_size integer DEFAULT 50, p_cursor_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_id uuid DEFAULT NULL::uuid, p_search text DEFAULT NULL::text, p_status_filter text DEFAULT NULL::text, p_customer_id uuid DEFAULT NULL::uuid, p_date_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_date_to timestamp with time zone DEFAULT NULL::timestamp with time zone, p_min_amount numeric DEFAULT NULL::numeric, p_max_amount numeric DEFAULT NULL::numeric, p_payment_method text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
v_where text := '';
v_cursor_clause text := '';
v_total_count int;
v_totals jsonb;
v_rows jsonb;
v_site_filter text := '';
q text := chr(39);
v_search_trimmed text;
v_search_numeric numeric;
BEGIN
-- Authorization guards
IF p_tenant_id IS DISTINCT FROM current_tenant_id() THEN
RAISE EXCEPTION 'tenant mismatch';
END IF;
IF p_site_id IS NOT NULL AND NOT current_user_can_access_site(p_site_id) THEN
RAISE EXCEPTION 'site access denied';
END IF;

IF p_site_id IS NOT NULL THEN
v_site_filter := ' AND site_id = ' || quote_literal(p_site_id);
END IF;

v_where := ' WHERE tenant_id = ' || quote_literal(p_tenant_id) || v_site_filter;

IF p_status_filter IS DISTINCT FROM 'deleted' THEN
v_where := v_where || ' AND status <> ' || q || 'deleted' || q;
END IF;

IF p_status_filter IS NOT NULL AND p_status_filter <> '' THEN
CASE p_status_filter
WHEN 'paid' THEN
v_where := v_where || ' AND status <> ' || q || 'cancelled' || q || ' AND paid >= coalesce(ipm_patient_total,total)';
WHEN 'partial' THEN
v_where := v_where || ' AND status <> ' || q || 'cancelled' || q || ' AND paid > 0 AND paid < coalesce(ipm_patient_total,total)';
WHEN 'validated' THEN
v_where := v_where || ' AND status <> ' || q || 'cancelled' || q || ' AND paid = 0 AND (ipm_patient_total IS NULL OR ipm_patient_total>0)';
WHEN 'cancelled' THEN
v_where := v_where || ' AND status = ' || q || 'cancelled' || q;
WHEN 'deleted' THEN
v_where := v_where || ' AND status = ' || q || 'deleted' || q;
ELSE
v_where := v_where || ' AND status = ' || quote_literal(p_status_filter);
END CASE;
END IF;

IF p_customer_id IS NOT NULL THEN
v_where := v_where || ' AND customer_id = ' || quote_literal(p_customer_id);
END IF;
IF p_date_from IS NOT NULL THEN
v_where := v_where || ' AND created_at >= ' || quote_literal(p_date_from);
END IF;
IF p_date_to IS NOT NULL THEN
v_where := v_where || ' AND created_at < ' || quote_literal(p_date_to);
END IF;
IF p_min_amount IS NOT NULL THEN
v_where := v_where || ' AND total >= ' || p_min_amount::text;
END IF;
IF p_max_amount IS NOT NULL THEN
v_where := v_where || ' AND total <= ' || p_max_amount::text;
END IF;
IF p_search IS NOT NULL AND p_search <> '' THEN
v_search_trimmed := regexp_replace(trim(p_search), '[\s,.]', '', 'g');
v_where := v_where || ' AND (sale_number ILIKE ' || quote_literal('%' || p_search || '%')
|| ' OR EXISTS (SELECT 1 FROM customers c WHERE c.id = sales.customer_id AND c.name ILIKE ' || quote_literal('%' || p_search || '%') || ')';
IF v_search_trimmed ~ '^\d+$' THEN
BEGIN
v_search_numeric := v_search_trimmed::numeric;
v_where := v_where || ' OR total = ' || v_search_numeric::text;
EXCEPTION WHEN OTHERS THEN NULL;
END;
END IF;
v_where := v_where || ')';
END IF;
IF p_payment_method IS NOT NULL AND p_payment_method <> '' THEN
v_where := v_where || ' AND EXISTS (SELECT 1 FROM sale_payments sp WHERE sp.sale_id = sales.id AND sp.method_name ILIKE ' || quote_literal('%' || p_payment_method || '%') || ')';
END IF;

IF p_cursor_created_at IS NOT NULL AND p_cursor_id IS NOT NULL THEN
v_cursor_clause := ' AND (created_at, id) < (' || quote_literal(p_cursor_created_at) || ', ' || quote_literal(p_cursor_id) || ')';
END IF;

EXECUTE 'SELECT count(*), jsonb_build_object(
' || q || 'sum_total' || q || ', COALESCE(sum(total), 0),
' || q || 'sum_paid' || q || ', COALESCE(sum(CASE WHEN status <> ' || q || 'cancelled' || q || ' THEN paid ELSE 0 END), 0),
' || q || 'count_paid' || q || ', count(*) FILTER (WHERE status <> ' || q || 'cancelled' || q || ' AND paid >= coalesce(ipm_patient_total,total)),
' || q || 'count_credit' || q || ', count(*) FILTER (WHERE status <> ' || q || 'cancelled' || q || ' AND paid = 0 AND (ipm_patient_total IS NULL OR ipm_patient_total>0)),
' || q || 'count_cancelled' || q || ', count(*) FILTER (WHERE status = ' || q || 'cancelled' || q || ')
) FROM sales ' || v_where INTO v_total_count, v_totals;

EXECUTE 'SELECT jsonb_agg(row_to_json(t)) FROM (
SELECT id, sale_number, total, paid, status, ipm_patient_total, customer_id, user_id, representative_id, rep_commission, created_at, public_code, accounting_status,
(SELECT name FROM customers WHERE customers.id = sales.customer_id) AS customer_name
FROM sales ' || v_where || v_cursor_clause ||
' ORDER BY created_at DESC, id DESC LIMIT ' || GREATEST(p_page_size, 1) || ') t' INTO v_rows;

RETURN jsonb_build_object('rows', COALESCE(v_rows, '[]'::jsonb), 'total_count', v_total_count, 'totals', v_totals);
END;
$function$;
