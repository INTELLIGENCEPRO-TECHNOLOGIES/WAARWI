-- This schedule only publishes in-app notices. Subscription lifecycle actions
-- and manual reminders keep their separate entry points.
CREATE TABLE public._subscription_reminder_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT false,
  days_before integer NOT NULL DEFAULT 5 CHECK (days_before BETWEEN 1 AND 30),
  hour integer NOT NULL DEFAULT 8 CHECK (hour BETWEEN 0 AND 23),
  minute integer NOT NULL DEFAULT 0 CHECK (minute BETWEEN 0 AND 59),
  send_overdue boolean NOT NULL DEFAULT true,
  effective_at timestamptz,
  last_run_at timestamptz,
  last_sent_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  CHECK (enabled = (effective_at IS NOT NULL))
);

CREATE TABLE public._subscription_reminder_deliveries (
  tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  due_at timestamptz NOT NULL,
  stage text NOT NULL CHECK (stage IN ('upcoming', 'overdue')),
  sent_at timestamptz NOT NULL,
  PRIMARY KEY (tenant_id, due_at, stage)
);

ALTER TABLE public._subscription_reminder_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public._subscription_reminder_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._subscription_reminder_settings, public._subscription_reminder_deliveries
  FROM PUBLIC, anon, authenticated, service_role;

INSERT INTO public._subscription_reminder_settings (id) VALUES (1);

-- Identifies generated notices after renewal without interpreting their text.
ALTER TABLE public.tenant_messages ADD COLUMN subscription_reminder_due_at timestamptz;

CREATE FUNCTION public.platform_get_subscription_reminder_settings()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_config public._subscription_reminder_settings%ROWTYPE;
  v_next_at timestamptz;
  v_today date := (now() AT TIME ZONE 'Africa/Dakar')::date;
  v_next_day date;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'super_admin' AND p.is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Administration de la plateforme requise' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO STRICT v_config FROM public._subscription_reminder_settings WHERE id = 1;
  IF v_config.enabled THEN
    v_next_day := greatest(v_today, (v_config.last_run_at AT TIME ZONE 'Africa/Dakar')::date + 1);
    v_next_at := greatest(v_config.effective_at,
      (v_next_day + make_time(v_config.hour, v_config.minute, 0)) AT TIME ZONE 'Africa/Dakar');
  END IF;

  RETURN jsonb_build_object(
    'enabled', v_config.enabled,
    'days_before', v_config.days_before,
    'hour', v_config.hour,
    'minute', v_config.minute,
    'send_overdue', v_config.send_overdue,
    'timezone', 'Africa/Dakar',
    'last_run_at', v_config.last_run_at,
    'last_sent_count', v_config.last_sent_count,
    'next_run_at', v_next_at
  );
END;
$$;

CREATE FUNCTION public.platform_save_subscription_reminder_settings(
  p_enabled boolean,
  p_days_before integer,
  p_hour integer,
  p_minute integer,
  p_send_overdue boolean
)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_effective_at timestamptz;
  v_now timestamptz := statement_timestamp();
  v_today date := (v_now AT TIME ZONE 'Africa/Dakar')::date;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'super_admin' AND p.is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Administration de la plateforme requise' USING ERRCODE = '42501';
  END IF;

  IF p_enabled IS NULL OR p_send_overdue IS NULL
    OR p_days_before IS NULL OR p_days_before NOT BETWEEN 1 AND 30
    OR p_hour IS NULL OR p_hour NOT BETWEEN 0 AND 23
    OR p_minute IS NULL OR p_minute NOT BETWEEN 0 AND 59
  THEN
    RAISE EXCEPTION 'Paramètres du rappel invalides' USING ERRCODE = '22023';
  END IF;

  -- A configuration change is effective at the next scheduled clock time.
  IF p_enabled THEN
    v_effective_at := (v_today + make_time(p_hour, p_minute, 0)) AT TIME ZONE 'Africa/Dakar';
    IF v_effective_at <= v_now THEN
      v_effective_at := ((v_today + 1) + make_time(p_hour, p_minute, 0)) AT TIME ZONE 'Africa/Dakar';
    END IF;
  END IF;

  UPDATE public._subscription_reminder_settings
  SET enabled = p_enabled, days_before = p_days_before, hour = p_hour, minute = p_minute,
    send_overdue = p_send_overdue, effective_at = v_effective_at, updated_at = v_now, updated_by = auth.uid()
  WHERE id = 1
    AND (enabled, days_before, hour, minute, send_overdue)
      IS DISTINCT FROM (p_enabled, p_days_before, p_hour, p_minute, p_send_overdue);

  RETURN public.platform_get_subscription_reminder_settings();
END;
$$;

REVOKE ALL ON FUNCTION public.platform_get_subscription_reminder_settings(),
  public.platform_save_subscription_reminder_settings(boolean,integer,integer,integer,boolean)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.platform_get_subscription_reminder_settings(),
  public.platform_save_subscription_reminder_settings(boolean,integer,integer,integer,boolean)
  TO authenticated;

-- One slot per Dakar calendar day. A delayed cron tick can catch up later the
-- same day. Locking the singleton serializes worker runs with settings changes.
CREATE FUNCTION public._run_subscription_reminders(p_now timestamptz DEFAULT now())
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_config public._subscription_reminder_settings%ROWTYPE;
  v_dakar timestamp := p_now AT TIME ZONE 'Africa/Dakar';
  v_day date := v_dakar::date;
  v_first_overdue_at timestamptz := (v_day - 30)::timestamp AT TIME ZONE 'Africa/Dakar';
  v_end_before timestamptz;
  v_count integer;
BEGIN
  IF p_now IS NULL THEN RETURN 0; END IF;

  SELECT * INTO v_config
  FROM public._subscription_reminder_settings
  WHERE id = 1 AND enabled AND p_now >= effective_at
    AND v_dakar::time >= make_time(hour, minute, 0)
    AND (last_run_at IS NULL OR (last_run_at AT TIME ZONE 'Africa/Dakar')::date < v_day)
  FOR UPDATE SKIP LOCKED;

  IF NOT FOUND THEN RETURN 0; END IF;

  -- Match the platform list's 30-day overdue window. Upcoming deadlines
  -- include the complete last Dakar calendar day in the selected lead time.
  v_end_before := (v_day + v_config.days_before + 1)::timestamp AT TIME ZONE 'Africa/Dakar';

  WITH claimed AS (
    INSERT INTO public._subscription_reminder_deliveries (tenant_id, due_at, stage, sent_at)
    SELECT t.id, t.plan_expires_at,
      CASE WHEN t.plan_expires_at > p_now THEN 'upcoming' ELSE 'overdue' END, p_now
    FROM public.tenants t
    WHERE t.is_active AND t.approval_status = 'approved'
      AND t.billing_cycle IS DISTINCT FROM 'lifetime'
      AND t.status IS DISTINCT FROM 'suspended'
      AND coalesce(t.subscription_status, '') NOT IN ('suspended', 'cancelled')
      AND t.plan_expires_at >= v_first_overdue_at
      AND t.plan_expires_at < v_end_before
      AND (t.plan_expires_at > p_now OR v_config.send_overdue)
      -- Cancelling a contract can leave the tenant's displayed expiry unchanged.
      AND (NOT EXISTS (
        SELECT 1 FROM public.tenant_subscriptions s
        WHERE s.tenant_id = t.id AND s.plan_code = t.plan AND s.ends_at = t.plan_expires_at
          AND s.status = 'cancelled'
      ) OR EXISTS (
        SELECT 1 FROM public.tenant_subscriptions s
        WHERE s.tenant_id = t.id AND s.plan_code = t.plan AND s.ends_at = t.plan_expires_at
          AND s.status = 'active'
      ))
    ON CONFLICT (tenant_id, due_at, stage) DO NOTHING
    RETURNING tenant_id, due_at, stage
  )
  INSERT INTO public.tenant_messages (
    tenant_id, title, body, severity, target, requires_ack, published_at, created_at, expires_at,
    subscription_reminder_due_at
  )
  SELECT c.tenant_id,
    CASE WHEN c.stage = 'upcoming' THEN 'Votre abonnement arrive à expiration' ELSE 'URGENT : Abonnement expiré' END,
    format(
      CASE WHEN c.stage = 'upcoming'
        THEN 'Votre abonnement Waarwi expire le %s. Veuillez contacter l''administrateur pour le renouvellement.'
        ELSE 'Votre abonnement Waarwi est arrivé à échéance le %s. Veuillez contacter l''administrateur pour le renouvellement.'
      END,
      to_char(c.due_at AT TIME ZONE 'Africa/Dakar', 'DD/MM/YYYY')
    ),
    CASE WHEN c.stage = 'upcoming' THEN 'warning' ELSE 'critical' END,
    'tenant', true, p_now, p_now,
    CASE WHEN c.stage = 'upcoming' THEN c.due_at ELSE p_now + interval '48 hours' END,
    c.due_at
  FROM claimed c;

  GET DIAGNOSTICS v_count = ROW_COUNT;

  UPDATE public._subscription_reminder_settings
  SET last_run_at = p_now, last_sent_count = v_count
  WHERE id = 1;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public._run_subscription_reminders(timestamptz)
  FROM PUBLIC, anon, authenticated, service_role;

SELECT cron.schedule(
  'waarwi_subscription_reminders',
  '* * * * *',
  'SELECT public._run_subscription_reminders();'
);
