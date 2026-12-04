import { useEffect, useId, useRef, useState } from 'react';
import {
  IconAlertCircle, IconArrowLeft, IconBan, IconCircleCheck, IconClock,
  IconLoader2, IconPackage, IconPhone, IconSearch, IconShoppingBag, IconTruck,
} from '@tabler/icons-react';
import { supabase } from '../lib/supabase';
import { formatFCFA, formatDateTime } from '../lib/format';
import { DELIVERY_LABELS, PAYMENT_LABELS } from '../lib/shopTypes';
import { ShopBrand } from './shop/ShopBrand';

const STATUS_LABEL = {
  nouvelle: 'Commande reçue',
  confirmee: 'Confirmée',
  en_preparation: 'En préparation',
  prete: 'Prête',
  livree: 'Livrée',
  annulee: 'Annulée',
};

const PAY_LABEL = {
  non_paye: 'Non payé',
  en_attente: 'En attente',
  paye: 'Payé',
  rembourse: 'Remboursé',
};

const STEPS = [
  { key: 'nouvelle', icon: IconShoppingBag },
  { key: 'confirmee', icon: IconCircleCheck },
  { key: 'en_preparation', icon: IconPackage },
  { key: 'prete', icon: IconShoppingBag },
  { key: 'livree', icon: IconTruck },
] as const;

type OrderStatus = keyof typeof STATUS_LABEL;
type TrackedItem = { article_name: string; quantity: number; unit_price: number; line_total: number };
type TrackedHistory = { new_status: OrderStatus; created_at: string };
export type TrackedOrder = {
  order_number: string;
  status: OrderStatus | null;
  payment_status: keyof typeof PAY_LABEL | null;
  delivery_mode: 'livraison' | 'retrait' | null;
  payment_mode: string | null;
  total: number;
  created_at: string;
  items: TrackedItem[];
  history: TrackedHistory[];
};

type Lookup = { orderNumber: string; phone: string };
type LookupStatus = keyof typeof LOOKUP_MESSAGES;

const LOOKUP_MESSAGES = {
  idle: '',
  incomplete: 'Saisissez le numéro de commande et le téléphone utilisé.',
  searching: 'Recherche en cours.',
  found: 'Commande trouvée.',
  notFound: 'Aucune commande trouvée pour ce numéro de commande et ce téléphone.',
  unavailable: 'Le suivi est temporairement indisponible. Réessayez dans un instant.',
};
const REFRESH_INTERVAL = 20_000;
const border = 'border-[color:var(--ww-shop-border,#dbdbe0)]';
const muted = 'text-[color:var(--ww-shop-muted,#52525b)]';
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ww-shop-focus,#2f62a0)]';
const radius = 'rounded-[var(--ww-shop-radius,6px)]';
const input = `w-full min-h-11 border border-[color:var(--ww-shop-control-border,#82828b)] bg-[color:var(--ww-shop-surface,#fff)] px-3 text-base ${radius} ${focus}`;

export function ShopTrackOrder({
  slug, tenantId, shopName, shopLogo, fallbackLogo, shopPhone, onBack, initialOrderNumber, initialPhone, exampleReceipt,
}: {
  slug?: string;
  tenantId?: string;
  shopName: string;
  shopLogo?: string;
  fallbackLogo?: string | null;
  shopPhone?: string;
  onBack: () => void;
  initialOrderNumber?: string;
  initialPhone?: string;
  exampleReceipt?: TrackedOrder;
}) {
  const orderFieldId = useId();
  const phoneFieldId = useId();
  const lookupStatusId = useId();
  const orderField = useRef<HTMLInputElement>(null);
  const phoneField = useRef<HTMLInputElement>(null);
  const activeLookup = useRef<Lookup | null>(null);
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber ?? '');
  const [phone, setPhone] = useState(initialPhone ?? '');
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [result, setResult] = useState<TrackedOrder | null>(exampleReceipt ?? null);
  const [lookupStatus, setLookupStatus] = useState<LookupStatus>('idle');
  const loading = lookupStatus === 'searching';
  const invalidOrder = lookupStatus === 'incomplete' && !orderNumber.trim();
  const invalidPhone = lookupStatus === 'incomplete' && !phone.trim();
  const lookupError = lookupStatus === 'incomplete' || lookupStatus === 'notFound' || lookupStatus === 'unavailable';

  const clearLookup = () => {
    activeLookup.current = null;
    setLookup(null);
    setResult(null);
    setLookupStatus('idle');
  };

  useEffect(() => {
    if (!lookup) return;

    const controller = new AbortController();
    let timer: number | undefined;
    const isCurrent = () => !controller.signal.aborted && activeLookup.current === lookup;

    const refresh = async (initial: boolean) => {
      let retry = !initial;
      try {
        if (!isCurrent() || (!initial && document.hidden)) return;
        const args = { p_order_number: lookup.orderNumber, p_phone: lookup.phone };
        const request = slug
          ? supabase.rpc('track_online_order_by_slug', { ...args, p_slug: slug })
          : supabase.rpc('track_online_order', { ...args, p_tenant_id: tenantId });
        const { data, error } = await request.abortSignal(controller.signal);
        if (!isCurrent()) return;
        if (error) throw error;
        if (!data) {
          retry = false;
          setResult(null);
          setLookupStatus('notFound');
          return;
        }
        setResult(data as TrackedOrder);
        setLookupStatus('found');
        retry = true;
      } catch {
        if (initial && isCurrent()) setLookupStatus('unavailable');
      } finally {
        if (retry && isCurrent()) timer = window.setTimeout(() => void refresh(false), REFRESH_INTERVAL);
      }
    };

    void refresh(true);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [lookup, slug, tenantId]);

  const isCancelled = result?.status === 'annulee';
  const currentStepIdx = result ? STEPS.findIndex(step => step.key === result.status) : -1;

  return (
    <div data-shop-order-page="tracking" className="min-h-screen bg-[color:var(--ww-shop-bg,#f4f4f5)] text-[color:var(--ww-shop-text,#18181b)]">
      <header className={`border-b bg-[color:var(--ww-shop-surface,#fff)] ${border}`}>
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-2 sm:px-6">
          <button type="button" onClick={onBack} aria-label="Retour à la boutique"
            className={`inline-grid h-11 w-11 shrink-0 place-items-center ${radius} ${focus}`}>
            <IconArrowLeft size={20} aria-hidden />
          </button>
          <ShopBrand name={shopName} logo={shopLogo} fallbackLogo={fallbackLogo} className="shop-tracking-brand text-sm font-semibold" />
        </div>
      </header>

      <main className="shop-tracking-body shop-order-stack mx-auto max-w-2xl space-y-7 px-4 py-6 sm:px-6">
        <form className="shop-order-panel space-y-4" aria-busy={loading} noValidate
          onSubmit={event => {
            event.preventDefault();
            if (loading || (!slug && !tenantId)) return;
            const order = orderNumber.trim().toUpperCase();
            const contact = phone.trim();

            if (!order || !contact) {
              clearLookup();
              setLookupStatus('incomplete');
              (order ? phoneField : orderField).current?.focus();
              return;
            }
            const nextLookup = { orderNumber: order, phone: contact };
            activeLookup.current = nextLookup;
            setResult(null);
            setLookupStatus('searching');
            setLookup(nextLookup);
          }}>
          <h1 className="shop-tracking-title text-xl font-bold">Retrouver une commande</h1>
          <div>
            <label htmlFor={orderFieldId} className="mb-1 block text-sm font-medium">Numéro de commande</label>
            <input ref={orderField} id={orderFieldId} className={input} value={orderNumber}
              onChange={event => { setOrderNumber(event.target.value); clearLookup(); }}
              aria-invalid={invalidOrder || undefined} aria-describedby={invalidOrder ? lookupStatusId : undefined}
              autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={120} placeholder="WEB-00001" required />
          </div>
          <div>
            <label htmlFor={phoneFieldId} className="mb-1 block text-sm font-medium">Téléphone utilisé lors de la commande</label>
            <input ref={phoneField} id={phoneFieldId} className={input} value={phone}
              onChange={event => { setPhone(event.target.value); clearLookup(); }}
              aria-invalid={invalidPhone || undefined} aria-describedby={invalidPhone ? lookupStatusId : undefined}
              type="tel" autoComplete="tel" maxLength={40} placeholder="77 123 45 67" required />
          </div>
          <button type="submit" disabled={loading || (!slug && !tenantId)}
            className={`inline-flex min-h-11 w-full items-center justify-center gap-2 bg-[color:var(--ww-shop-action,#0a0a0a)] px-4 py-2 text-sm font-semibold text-[color:var(--ww-shop-on-action,#fff)] disabled:opacity-60 sm:w-auto ${radius} ${focus}`}>
            {loading ? <IconLoader2 size={18} aria-hidden className="motion-safe:animate-spin" /> : <IconSearch size={18} aria-hidden />}
            {loading ? 'Recherche en cours' : 'Rechercher'}
          </button>
        </form>

        <p id={lookupStatusId} role="status" aria-atomic="true"
          className={lookupStatus === 'idle' ? 'sr-only' : `flex items-start gap-2 text-sm ${lookupError ? 'text-[color:var(--ww-shop-unavailable,#a32934)]' : muted}`}>
          {lookupError && <IconAlertCircle size={18} aria-hidden className="shrink-0" />}
          {LOOKUP_MESSAGES[lookupStatus]}
        </p>

        {result && (
          <section className="shop-order-stack space-y-4" aria-labelledby={`${orderFieldId}-receipt`}>
            <div className={`shop-order-panel border bg-[color:var(--ww-shop-surface,#fff)] p-4 ${border} ${radius}`}>
              <h2 id={`${orderFieldId}-receipt`} className="break-words text-lg font-semibold">Commande {result.order_number}</h2>
              {isCancelled ? (
                <p className="mt-2 flex items-center gap-2 text-sm font-medium text-[color:var(--ww-shop-unavailable,#a32934)]">
                  <IconBan size={18} aria-hidden /> Commande annulée
                </p>
              ) : currentStepIdx < 0 ? (
                <p className={`mt-2 text-sm ${muted}`}>Statut indisponible</p>
              ) : (
                <ol className="mt-4 space-y-3" aria-label="Étapes de la commande">
                  {STEPS.map(({ key, icon: Icon }, idx) => (
                    <li key={key} aria-current={idx === currentStepIdx ? 'step' : undefined} className="flex items-center gap-3">
                      <span className={`grid h-8 w-8 shrink-0 place-items-center border ${border} ${radius}`}>
                        <Icon size={17} aria-hidden />
                      </span>
                      <span className={`min-w-0 text-sm ${idx === currentStepIdx ? 'font-semibold' : muted}`}>
                        {STATUS_LABEL[key]}
                        {idx === currentStepIdx && <span className="block text-xs font-normal">Étape actuelle</span>}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <dl className={`shop-order-panel shop-tracking-summary grid grid-cols-2 gap-3 border bg-[color:var(--ww-shop-surface,#fff)] p-4 ${border} ${radius}`}>
              <div className="min-w-0">
                <dt className={`text-sm ${muted}`}>Paiement</dt>
                <dd className="break-words text-sm font-semibold">{result.payment_status ? PAY_LABEL[result.payment_status] : 'Statut indisponible'}</dd>
                {result.payment_mode && PAYMENT_LABELS[result.payment_mode] && (
                  <dd className={`break-words text-sm ${muted}`}>{PAYMENT_LABELS[result.payment_mode]}</dd>
                )}
              </div>
              <div className="min-w-0">
                <dt className={`text-sm ${muted}`}>Total</dt>
                <dd className="break-words font-semibold">{formatFCFA(result.total)}</dd>
                <dd className={`break-words text-sm ${muted}`}>{formatDateTime(result.created_at)}</dd>
              </div>
            </dl>

            {result.items.length > 0 && (
              <div className={`shop-order-panel border bg-[color:var(--ww-shop-surface,#fff)] ${border} ${radius}`}>
                <h3 className="shop-tracking-panel-heading px-4 pt-4 text-sm font-semibold">Articles commandés</h3>
                <ul>
                  {result.items.map((item, i) => (
                    <li key={i} className={`shop-tracking-line mx-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-1 border-b py-3 last:border-b-0 ${border}`}>
                      <div className="min-w-0 flex-[1_1_9rem]">
                        <div className="break-words text-sm font-medium">{item.article_name}</div>
                        <div className={`break-words text-sm ${muted}`}>{item.quantity} × {formatFCFA(item.unit_price)}</div>
                      </div>
                      <div className="max-w-full break-words text-sm font-semibold">{formatFCFA(item.line_total)}</div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {result.delivery_mode && (
              <div className={`shop-order-panel shop-tracking-delivery flex items-center gap-2 border bg-[color:var(--ww-shop-surface,#fff)] p-4 text-sm font-medium ${border} ${radius}`}>
                {result.delivery_mode === 'livraison'
                  ? <IconTruck size={18} aria-hidden className="shrink-0" />
                  : <IconShoppingBag size={18} aria-hidden className="shrink-0" />}
                {DELIVERY_LABELS[result.delivery_mode]}
              </div>
            )}

            {result.history.length > 0 && (
              <div className={`shop-order-panel border bg-[color:var(--ww-shop-surface,#fff)] p-4 ${border} ${radius}`}>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold"><IconClock size={18} aria-hidden /> Historique</h3>
                <ol className="space-y-2">
                  {result.history.map((history, i) => (
                    <li key={i} className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm">
                      <span>{STATUS_LABEL[history.new_status]}</span>
                      <time dateTime={history.created_at} className={muted}>{formatDateTime(history.created_at)}</time>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {shopPhone && (
              <a href={`tel:${shopPhone}`} className={`flex min-h-11 items-center justify-center gap-2 border px-3 py-2 text-center text-sm font-medium ${border} ${radius} ${focus}`}>
                <IconPhone size={18} aria-hidden className="shrink-0" />
                <span className="min-w-0 break-words">Contacter {shopName}</span>
              </a>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
