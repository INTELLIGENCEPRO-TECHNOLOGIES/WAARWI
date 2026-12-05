-- Subscription delivery deduplication is platform state, alongside tenant_subscriptions.
INSERT INTO public._br_table_registry
  (schema_name, table_name, tenant_link, tenant_id_column, category, restore_order,
   reset_behavior, is_mandatory, exclusion_reason)
VALUES ('public', '_subscription_reminder_deliveries', 'excluded', 'tenant_id', 'platform', 0,
        'preserve', false, 'Platform subscription reminder delivery history. Preserve it across tenant restores.')
ON CONFLICT (schema_name, table_name) DO NOTHING;

CREATE OR REPLACE PROCEDURE public._br_rs_executor_next()
 LANGUAGE plpgsql
AS $procedure$
DECLARE request record; result jsonb; verify_job uuid; token uuid;
BEGIN
  -- Recovery must also run for abandoned maintenance locks or backend contexts.
  IF NOT EXISTS (SELECT 1 FROM public._br_restore_jobs WHERE status IN ('preparing', 'prepared'))
     AND NOT EXISTS (SELECT 1 FROM public._br_tenant_maintenance)
     AND NOT EXISTS (SELECT 1 FROM public._br_restore_context) THEN
    PERFORM public._br_rs_assert_server();
    RETURN;
  END IF;
  PERFORM public._br_rs_recover();
  IF NOT public._br_rs_api_ready() THEN RETURN; END IF;

  -- The complete schema/FK check can exceed the HTTP API statement timeout.
  SELECT j.id INTO verify_job FROM public._br_restore_jobs j
  JOIN public._br_tenant_activation a ON a.tenant_id = j.tenant_id AND a.enabled
  WHERE j.status = 'preparing' AND j.source_format = 3 AND j.manifest_ok
    AND public._br_rs_api_tenant(j.requested_by) = j.tenant_id
    AND (j.lease_expires_at IS NULL OR j.lease_expires_at <= now())
    AND NOT EXISTS (
      SELECT 1 FROM public._br_v3_archive_blocks b WHERE b.archive_id = j.source_archive_id AND NOT EXISTS (
        SELECT 1 FROM public._br_restore_blocks rb WHERE rb.job_id = j.id AND rb.block_no = b.block_no))
  ORDER BY j.updated_at, j.id LIMIT 1 FOR UPDATE OF j SKIP LOCKED;
  IF FOUND THEN
    BEGIN
      result := public._br_rs_claim(verify_job, 'pg_cron:verify');
      token := (result->>'token')::uuid;
      PERFORM public._br_rs_verify(verify_job, token);
      PERFORM public._br_rs_unlease(verify_job, token);
    EXCEPTION WHEN OTHERS THEN
      PERFORM public._br_rs_fail(verify_job, 'BRR-077', 'staging verification failed');
    END;
    COMMIT;
  END IF;
  PERFORM public._br_rs_dispatch_load();

  -- A revoked authorization or a failed security backup must never reach the swap.
  FOR request IN
    SELECT j.id, b.status AS capture_status
    FROM public._br_restore_jobs j
    LEFT JOIN public._br_backup_jobs b ON b.tenant_id = j.tenant_id AND b.period_key = 'pre-op:' || j.id::text
    WHERE j.status = 'prepared' AND j.execute_requested_at IS NOT NULL
      AND (j.lease_expires_at IS NULL OR j.lease_expires_at <= now())
      AND (b.status IN ('failed','cancelled','abandoned') OR
        public._br_rs_api_tenant(j.execute_requested_by) IS DISTINCT FROM j.tenant_id OR NOT EXISTS (
          SELECT 1 FROM public._br_tenant_activation a WHERE a.tenant_id = j.tenant_id AND a.enabled))
    FOR UPDATE OF j SKIP LOCKED
  LOOP
    PERFORM public._br_rs_fail(request.id,
      CASE WHEN request.capture_status IN ('failed','cancelled','abandoned') THEN 'BRR-080' ELSE 'BRR-403' END,
      'recovery authorization or its safety backup is unavailable');
  END LOOP;

  SELECT j.id, j.tenant_id, a.id AS archive_id INTO request
  FROM public._br_restore_jobs j
  JOIN public._br_backup_jobs b ON b.tenant_id = j.tenant_id AND b.period_key = 'pre-op:' || j.id::text
  JOIN public._br_v3_archives a ON a.tenant_id = j.tenant_id AND a.job_id = b.id AND a.status = 'verified'
  WHERE j.status = 'prepared' AND j.execute_requested_at IS NOT NULL
    AND a.verified_at IS NOT NULL AND a.blocks_verified = a.block_count
    AND (j.lease_expires_at IS NULL OR j.lease_expires_at <= now())
  ORDER BY j.execute_requested_at, j.id LIMIT 1 FOR UPDATE OF j SKIP LOCKED;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE public._br_restore_jobs SET safety_archive_id = request.archive_id WHERE id = request.id;
  COMMIT;
  CALL public._br_rs_executor(request.id, 'pg_cron:' || pg_backend_pid()::text, result);
  IF result->>'status' = 'succeeded' THEN
    BEGIN
      PERFORM realtime.send('{"table":"*"}'::jsonb, 'data_changed', 'waarwi:tenant:' || request.tenant_id::text, true);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'V3 recovery completed but the refresh notice failed (%).', SQLSTATE;
    END;
  END IF;
END;
$procedure$;

CREATE OR REPLACE FUNCTION public._br_capture_executor_claim(p_worker_label text DEFAULT 'pg_cron'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
v_cfg public._br_capture_executor_config%ROWTYPE;
v_job_id uuid;
v_token uuid;
v_attempt integer;
v_exp timestamptz;
BEGIN
PERFORM set_config('waarwi.br_executor_claim', '', false);
SELECT * INTO v_cfg FROM public._br_capture_executor_config WHERE id;
IF NOT FOUND OR NOT v_cfg.enabled THEN
RETURN jsonb_build_object('state', 'disabled');
END IF;

-- Recovery remains eligible when an expired lease is the only work.
IF NOT EXISTS (
  SELECT 1 FROM public._br_backup_jobs WHERE status = 'pending' AND next_attempt_at <= now()
) AND NOT EXISTS (
  SELECT 1 FROM public._br_backup_jobs WHERE status IN ('leased', 'processing') AND lease_expires_at < now()
) THEN
  RETURN jsonb_build_object('state', 'idle');
END IF;

SELECT c.job_id, c.lease_token, c.attempt, c.lease_expires_at INTO v_job_id, v_token, v_attempt, v_exp
FROM public._br_job_claim(left(coalesce(nullif(p_worker_label, ''), 'pg_cron'), 64) || ':' || pg_backend_pid(),
v_cfg.capture_timeout_seconds + v_cfg.lease_margin_seconds) c;
IF v_job_id IS NULL THEN
RETURN jsonb_build_object('state', 'idle');
END IF;
PERFORM public._br_job_mark_processing(v_job_id, v_token);

-- Portée session : survit au COMMIT qui suit, invisible des autres sessions.
PERFORM set_config('waarwi.br_executor_claim',
jsonb_build_object('job_id', v_job_id, 'lease_token', v_token)::text, false);
RETURN jsonb_build_object('state', 'claimed', 'job_id', v_job_id, 'attempt', v_attempt, 'lease_expires_at', v_exp);
END $function$;

CREATE OR REPLACE FUNCTION public._br_v3_dispatch_backups()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  config record;
  runner jsonb;
  ready_archive uuid;
  export_due boolean;
  transfer_due boolean := false;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtextextended('waarwi.backup.v3.dispatch', 0)) THEN RETURN; END IF;
  IF EXISTS (
    SELECT 1 FROM public._br_backup_jobs WHERE status IN ('leased', 'processing') AND lease_expires_at < now()
  ) THEN
    PERFORM public._br_jobs_recover_expired(10, 300);
  END IF;
  SELECT c.enabled, c.offsite_enabled INTO config FROM public._br_v3_export_config c WHERE c.id = 1;
  IF NOT coalesce(config.enabled OR config.offsite_enabled, false) THEN RETURN; END IF;

  export_due := config.enabled AND EXISTS (
    SELECT 1 FROM public._br_backup_jobs j
    WHERE j.status IN ('capture_ready','exporting','verifying','publishing') AND NOT EXISTS (
      SELECT 1 FROM public._br_v3_archives a WHERE a.job_id = j.id AND a.export_lease_expires_at > now()
    )
  );

  IF config.offsite_enabled AND EXISTS (SELECT 1 FROM public._br_offsite_config c WHERE c.id = 1 AND c.auto_transfer) THEN
    FOR ready_archive IN
      SELECT a.id FROM public._br_v3_archives a
      JOIN public._br_backup_jobs j ON j.id = a.job_id
      WHERE a.status = 'verified' AND j.period_key NOT LIKE 'manual_test:%'
        AND NOT EXISTS (SELECT 1 FROM public._br_v3_offsite_transfers t WHERE t.archive_id = a.id)
      ORDER BY a.verified_at, a.id LIMIT 8
    LOOP
      PERFORM public._br_v3_offsite_request(ready_archive);
    END LOOP;
  END IF;
  transfer_due := config.offsite_enabled AND EXISTS (
    SELECT 1 FROM public._br_v3_offsite_transfers t
    WHERE t.status IN ('pending','in_progress')
      AND (t.lease_expires_at IS NULL OR t.lease_expires_at <= now())
  );
  IF NOT (coalesce(export_due, false) OR coalesce(transfer_due, false)) THEN RETURN; END IF;

  SELECT s.decrypted_secret::jsonb INTO runner
  FROM vault.decrypted_secrets s WHERE s.name = 'waarwi_backup_v3_runner';
  IF runner IS NULL OR coalesce(runner->>'url', '') = ''
     OR coalesce(runner->'headers'->>'X-Cron-Secret', '') = '' THEN
    RAISE EXCEPTION 'BRV-045: configuration de planification V3 manquante';
  END IF;

  IF export_due THEN
    PERFORM net.http_post(
      url := runner->>'url', headers := runner->'headers',
      body := '{"action":"run_export"}'::jsonb, timeout_milliseconds := 75000
    );
  END IF;
  IF transfer_due THEN
    PERFORM net.http_post(
      url := runner->>'url', headers := runner->'headers',
      body := '{"action":"run_offsite"}'::jsonb, timeout_milliseconds := 75000
    );
  END IF;
END;
$function$;
