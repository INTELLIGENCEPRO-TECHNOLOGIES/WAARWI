import { useRealtimeRefresh } from '../lib/useRealtimeData';
import { type KeyboardEvent, useEffect, useState, useCallback, useRef, useId } from 'react';
import { AlertTriangle, Info, CheckCircle2, AlertOctagon, Calendar, X, ExternalLink } from './Icons';
import { supabase } from '../lib/supabase';
import { useApp } from '../context/AppContext';
import { formatDate } from '../lib/format';
import { useBodyScrollLock } from './modalStack';
import './tenant-message-popup.css';

const icons = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  critical: AlertOctagon,
  upcoming: Calendar,
} as const;

type TenantMessage = {
  id: string;
  title: string;
  body: string;
  severity: string;
  target: string;
  tenant_id: string | null;
  plan_code: string | null;
  requires_ack: boolean;
  cta_url: string | null;
  cta_label: string | null;
  expires_at: string | null;
  subscription_reminder_due_at?: string | null;
};

function isCurrentReminder(message: TenantMessage, expiry: string | null | undefined, now: number) {
  if (!message.subscription_reminder_due_at) return true;
  return !!expiry && Date.parse(message.subscription_reminder_due_at) === Date.parse(expiry)
    && (!message.expires_at || Date.parse(message.expires_at) > now);
}

function messageTone(message: TenantMessage): keyof typeof icons {
  const { severity, title, target } = message;
  if (severity === 'warning' && target === 'tenant') {
    // Lifecycle and manual reminders are stored as warnings alongside ordinary platform messages.
    const plainTitle = title.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'");
    if (plainTitle === 'votre abonnement arrive a expiration' || plainTitle === "rappel : renouvellement d'abonnement") return 'upcoming';
  }
  if (severity === 'success' || severity === 'critical' || severity === 'warning') return severity;
  return 'info';
}

export function TenantMessagePopup() {
  const { user, tenant, profile } = useApp();
  const [queue, setQueue] = useState<TenantMessage[]>([]);
  const [idx, setIdx] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const bodyId = useId();
  const expiry = tenant?.plan_expires_at;
  const next = queue[idx];
  const m = next && isCurrentReminder(next, expiry, Date.now()) ? next : undefined;
  const open = !!m;
  const messageId = m?.id;

  useBodyScrollLock(open);

  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    const previousFocus = document.activeElement;
    return () => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected &&
        (document.activeElement === document.body || panel.contains(document.activeElement))) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [open]);

  useEffect(() => {
    if (messageId) panelRef.current?.focus({ preventScroll: true });
  }, [messageId]);

  const loadMessages = useCallback(async () => {
    if (!user || profile?.role === 'super_admin') return;
    const now = new Date();
    const { data: msgs } = await supabase
      .from('tenant_messages')
      .select('*')
      .or(`expires_at.is.null,expires_at.gt.${now.toISOString()}`)
      .order('created_at', { ascending: false });
    if (!msgs || msgs.length === 0) { setQueue([]); return; }
    const eligible = (msgs as TenantMessage[]).filter(m => {
      if (!isCurrentReminder(m, expiry, now.getTime())) return false;
      if (m.target === 'all') return true;
      if (m.target === 'tenant') return m.tenant_id === tenant?.id;
      if (m.target === 'plan') return m.plan_code === tenant?.plan;
      return false;
    });
    if (eligible.length === 0) { setQueue([]); return; }
    const { data: reads } = await supabase
      .from('tenant_message_reads')
      .select('message_id')
      .eq('user_id', user.id);
    const readIds = new Set((reads || []).map(read => read.message_id));
    const unread = eligible.filter(m => !readIds.has(m.id));
    setQueue(unread);
    setIdx(0);
  }, [user?.id, tenant?.id, tenant?.plan, profile?.role, expiry]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  useRealtimeRefresh(['tenant_messages'], loadMessages, !!user && !!tenant?.id && profile?.role !== 'super_admin');

  if (!m) return null;
  const initialTone = messageTone(m);
  // A delivered reminder can remain unread when its subscription reaches the due date.
  const overdue = initialTone === 'upcoming' && expiry && Date.parse(expiry) <= Date.now();
  const tone = overdue ? 'critical' : initialTone;
  const title = overdue ? 'URGENT : Abonnement expiré' : m.title;
  const body = overdue
    ? m.body.replace(/^(Votre abonnement .+?)(?: expire dans \d+ jours?| expire le \d{2}\/\d{2}\/\d{4})(?=\.)/u,
      `$1 est arrivé à échéance le ${formatDate(expiry)}`)
    : m.body;
  const Icon = icons[tone];

  const ack = async () => {
    if (user) {
      await supabase.from('tenant_message_reads').insert({ message_id: m.id, user_id: user.id }).then(() => {});
    }
    setIdx(i => i + 1);
  };

  const dismiss = () => {
    if (m.requires_ack) return;
    setIdx(i => i + 1);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      dismiss();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = event.currentTarget.querySelectorAll<HTMLElement>('button, a[href]');
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (document.activeElement === event.currentTarget || document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  };

  return (
    <div data-app-overlay className="tenant-message-overlay">
      <div ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId}
        aria-describedby={body ? bodyId : undefined} onKeyDown={onKeyDown}
        className="tenant-message-dialog" data-tone={tone}>
        <header className="tenant-message-heading">
          <Icon className="tenant-message-icon h-6 w-6" aria-hidden="true" />
          <div className="min-w-0">
            <p className="tenant-message-meta text-[10px] uppercase tracking-wider font-bold">Message de la plateforme</p>
            <h3 id={titleId} className="mt-0.5 text-lg font-bold leading-tight">{title}</h3>
          </div>
          {!m.requires_ack && (
            <button type="button" onClick={dismiss} className="btn-icon" aria-label="Fermer le message">
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </header>
        {(body || queue.length > 1) && (
          <div className="tenant-message-body">
            {body && <p id={bodyId} className="text-sm whitespace-pre-wrap leading-relaxed">{body}</p>}
            {queue.length > 1 && (
              <p className="tenant-message-meta text-[11px] font-semibold">Message {idx + 1} sur {queue.length}</p>
            )}
          </div>
        )}
        <footer className="tenant-message-actions">
          {m.cta_url && m.cta_label && (
            <a href={m.cta_url} target="_blank" rel="noreferrer" className="btn-secondary">
              <span>{m.cta_label}{' '}<ExternalLink className="ms-1 inline-block h-3.5 w-3.5" aria-hidden="true" /></span>
            </a>
          )}
          <button type="button" onClick={ack} className="btn-primary">
            {m.requires_ack ? 'J\'ai compris' : 'Fermer'}
          </button>
        </footer>
      </div>
    </div>
  );
}
