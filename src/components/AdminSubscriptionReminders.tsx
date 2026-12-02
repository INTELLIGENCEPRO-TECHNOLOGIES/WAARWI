import { useEffect, useState, type FormEvent } from 'react';
import { Bell, Check, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

type ReminderSettings = {
  enabled: boolean;
  days_before: number;
  hour: number;
  minute: number;
  send_overdue: boolean;
  last_run_at: string | null;
  last_sent_count: number;
  next_run_at: string | null;
};

type ReminderDraft = {
  enabled: boolean;
  daysBefore: string;
  time: string;
  sendOverdue: boolean;
};

const dakarDateTime = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Dakar',
});

function toDraft(settings: ReminderSettings): ReminderDraft {
  return {
    enabled: settings.enabled,
    daysBefore: String(settings.days_before),
    time: [settings.hour, settings.minute].map(value => String(value).padStart(2, '0')).join(':'),
    sendOverdue: settings.send_overdue,
  };
}

export function AdminSubscriptionReminders() {
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [draft, setDraft] = useState<ReminderDraft | null>(null);
  const [retry, setRetry] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<'saved' | 'failed' | null>(null);

  useEffect(() => {
    const request = new AbortController();

    async function load() {
      try {
        const { data, error } = await supabase.rpc('platform_get_subscription_reminder_settings').abortSignal(request.signal);
        if (request.signal.aborted) return;
        if (error || !data) {
          setLoadFailed(true);
          return;
        }
        const saved: ReminderSettings = data;
        setSettings(saved);
        setDraft(toDraft(saved));
      } catch {
        if (!request.signal.aborted) setLoadFailed(true);
      }
    }

    void load();
    return () => request.abort();
  }, [retry]);

  const savedDraft = settings && toDraft(settings);
  const dirty = draft && savedDraft && (
    draft.enabled !== savedDraft.enabled
    || draft.daysBefore !== savedDraft.daysBefore
    || draft.time !== savedDraft.time
    || draft.sendOverdue !== savedDraft.sendOverdue
  );
  const daysBefore = Number(draft?.daysBefore);
  const valid = Number.isInteger(daysBefore) && daysBefore >= 1 && daysBefore <= 30
    && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(draft?.time ?? '');

  const updateDraft = (change: Partial<ReminderDraft>) => {
    setDraft(current => current && { ...current, ...change });
    setFeedback(null);
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft || saving || !dirty || !valid) return;
    setSaving(true);
    setFeedback(null);
    try {
      const [hour, minute] = draft.time.split(':').map(Number);
      const { data, error } = await supabase.rpc('platform_save_subscription_reminder_settings', {
        p_enabled: draft.enabled,
        p_days_before: daysBefore,
        p_hour: hour,
        p_minute: minute,
        p_send_overdue: draft.sendOverdue,
      });
      if (error || !data) throw error ?? new Error();
      const saved: ReminderSettings = data;
      setSettings(saved);
      setDraft(toDraft(saved));
      setFeedback('saved');
    } catch {
      setFeedback('failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="pa-page pa-reminder-page" aria-labelledby="pa-reminder-title">
      <header className="pa-reminder-header">
        <h2 id="pa-reminder-title" className="pa-work-title">
          <Bell size={18} aria-hidden="true" /> Rappels automatiques
        </h2>
        <p className="pa-copy pa-muted">
          Les notifications s’affichent dans l’espace de l’entreprise. Pour une même échéance, une entreprise reçoit au plus un rappel automatique avant la date et un après, si cette option est activée.
        </p>
      </header>

      {loadFailed ? (
        <div className="pa-reminder-load-error">
          <p role="alert">Impossible de charger la programmation des rappels.</p>
          <button type="button" className="btn-secondary" onClick={() => { setLoadFailed(false); setRetry(current => current + 1); }}>
            Réessayer
          </button>
        </div>
      ) : !settings || !draft ? (
        <div className="pa-empty" role="status"><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Chargement…</div>
      ) : (
        <>
          <dl className="pa-reminder-status" aria-label="Programmation enregistrée">
            <div>
              <dt>Programmation</dt>
              <dd data-active={settings.enabled || undefined}>{settings.enabled ? 'Active' : 'En pause'}</dd>
            </div>
            <div>
              <dt>Prochain contrôle</dt>
              <dd>{settings.next_run_at ? <time dateTime={settings.next_run_at}>
                {dakarDateTime.format(new Date(settings.next_run_at))}
              </time> : '—'}</dd>
            </div>
            <div>
              <dt>Dernier contrôle</dt>
              <dd>{settings.last_run_at ? <>
                <time dateTime={settings.last_run_at}>{dakarDateTime.format(new Date(settings.last_run_at))}</time>
                <small>{settings.last_sent_count} notification{settings.last_sent_count > 1 ? 's' : ''}</small>
              </> : 'Aucun contrôle effectué'}</dd>
            </div>
          </dl>

          <form className="pa-form pa-reminder-form" onSubmit={save} aria-label="Paramètres des rappels">
            <fieldset disabled={saving} className="pa-reminder-fields">
              <legend className="sr-only">Réglages de la programmation</legend>
              <label className="pa-toggle-row pa-reminder-toggle">
                <span>
                  <strong id="pa-reminder-enabled">Activer les rappels automatiques</strong>
                  <small id="pa-reminder-enabled-help">Pour les entreprises actives dont l’inscription est validée.</small>
                </span>
                <input type="checkbox" role="switch" className="sr-only" aria-labelledby="pa-reminder-enabled"
                  aria-describedby="pa-reminder-enabled-help" checked={draft.enabled} onChange={event => updateDraft({ enabled: event.target.checked })} />
                <span className="pa-reminder-track" aria-hidden="true" />
              </label>

              <div className="pa-reminder-interval">
                <div className="pa-field-label">
                  <label htmlFor="pa-reminder-days">Jours avant l’échéance</label>
                  <input id="pa-reminder-days" type="number" className="input" min={1} max={30} step={1} inputMode="numeric" required
                    aria-describedby="pa-reminder-days-hint" value={draft.daysBefore}
                    onChange={event => updateDraft({ daysBefore: event.target.value })} />
                  <span id="pa-reminder-days-hint">Entre 1 et 30 jours</span>
                </div>
                <div className="pa-field-label">
                  <label htmlFor="pa-reminder-time">Heure quotidienne</label>
                  <input id="pa-reminder-time" type="time" className="input" step={60} required aria-describedby="pa-reminder-time-hint"
                    value={draft.time} onChange={event => updateDraft({ time: event.target.value })} />
                  <span id="pa-reminder-time-hint">Heure de Dakar</span>
                </div>
              </div>

              <label className="pa-toggle-row pa-reminder-toggle">
                <span>
                  <strong id="pa-reminder-overdue">Alerter après l’échéance</strong>
                  <small id="pa-reminder-overdue-help">Pour les abonnements expirés depuis 30 jours ou moins.</small>
                </span>
                <input type="checkbox" role="switch" className="sr-only" aria-labelledby="pa-reminder-overdue"
                  aria-describedby="pa-reminder-overdue-help" checked={draft.sendOverdue} onChange={event => updateDraft({ sendOverdue: event.target.checked })} />
                <span className="pa-reminder-track" aria-hidden="true" />
              </label>
            </fieldset>
            <div className="pa-reminder-actions">
              <button type="button" className="btn-secondary" disabled={saving || !dirty}
                onClick={() => { setDraft(savedDraft); setFeedback(null); }}>
                Annuler
              </button>
              <button type="submit" className="btn-primary" disabled={saving || !dirty || !valid} aria-busy={saving || undefined}>
                {saving ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
                Enregistrer
              </button>
            </div>
            {feedback === 'saved' && <p className="pa-feedback" role="status">Programmation enregistrée.</p>}
            {feedback === 'failed' && <p className="pa-feedback pa-reminder-error" role="alert">
              Impossible d’enregistrer la programmation. Réessayez.
            </p>}
          </form>
        </>
      )}
    </section>
  );
}
