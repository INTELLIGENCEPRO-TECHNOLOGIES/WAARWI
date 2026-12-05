-- Acquire the write-conflicting lock only if it is immediately available.
-- Bound the wait for any dependent catalog lock as well.
SET LOCAL lock_timeout = '250ms';
LOCK TABLE public.sales IN SHARE MODE NOWAIT;
CREATE INDEX idx_sales_cash_session_tenant_created
  ON public.sales (cash_session_id, tenant_id, created_at DESC)
  INCLUDE (status, total, paid);
