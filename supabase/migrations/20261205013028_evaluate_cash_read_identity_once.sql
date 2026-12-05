SET LOCAL lock_timeout = '250ms';

ALTER POLICY "cash_movements tenant select" ON public.cash_movements
  USING (tenant_id = (SELECT public.current_tenant_id()));

ALTER POLICY "mc1d select" ON public.sales
  USING (
    (SELECT NOT public._cs_multi_current())
    OR CASE WHEN cash_session_id IS NOT NULL THEN
      cash_session_id IN (SELECT cs.id FROM public.cash_sessions cs)
    ELSE
      user_id = (SELECT auth.uid())
      OR site_id = ANY ((SELECT public._cs_supervised_site_ids())::uuid[])
    END
  );

ALTER POLICY "mc1d select" ON public.cash_movements
  USING (
    (SELECT NOT public._cs_multi_current())
    OR CASE WHEN cash_session_id IS NOT NULL THEN
      cash_session_id IN (SELECT cs.id FROM public.cash_sessions cs)
    ELSE
      user_id = (SELECT auth.uid())
      OR site_id = ANY ((SELECT public._cs_supervised_site_ids())::uuid[])
    END
  );
