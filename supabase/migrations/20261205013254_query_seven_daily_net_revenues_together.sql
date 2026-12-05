-- The seven-day revenue chart only needs net revenue after approved returns.
CREATE FUNCTION public.get_site_weekly_revenue(p_site_id uuid, p_to date)
RETURNS TABLE (business_date date, ca_net numeric)
LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  tenant uuid := public.current_tenant_id();
  tz text;
  starts_at timestamptz;
  ends_at timestamptz;
BEGIN
  IF tenant IS NULL OR p_to IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.sites s WHERE s.id = p_site_id AND s.tenant_id = tenant
  ) THEN
    RAISE EXCEPTION 'Site or date unavailable';
  END IF;
  SELECT coalesce(nullif(t.settings->>'timezone',''), 'Africa/Dakar')
    INTO tz FROM public.tenants t WHERE t.id = tenant;
  tz := coalesce(tz, 'Africa/Dakar');
  starts_at := (p_to - 6)::timestamp AT TIME ZONE tz;
  ends_at := (p_to + 1)::timestamp AT TIME ZONE tz;

  RETURN QUERY
  WITH amounts AS (
    SELECT (s.created_at AT TIME ZONE tz)::date AS day, sum(s.total - coalesce(s.vat_amount,0)) AS amount
    FROM public.sales s
    WHERE s.tenant_id = tenant AND s.site_id = p_site_id AND s.status IN ('paid', 'partial', 'validated')
      AND s.created_at >= starts_at AND s.created_at < ends_at
    GROUP BY 1
    UNION ALL
    SELECT (r.created_at AT TIME ZONE tz)::date, -sum(coalesce(r.vat_net_amount, r.total))
    FROM public.sale_returns r
    WHERE r.tenant_id = tenant AND r.site_id = p_site_id AND r.status = 'approved'
      AND r.created_at >= starts_at AND r.created_at < ends_at
    GROUP BY 1
  )
  SELECT p_to - d.n, coalesce(sum(a.amount), 0)
  FROM generate_series(0,6) d(n) LEFT JOIN amounts a ON a.day = p_to - d.n
  GROUP BY d.n ORDER BY d.n DESC;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_site_weekly_revenue(uuid,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_site_weekly_revenue(uuid,date) TO authenticated;
