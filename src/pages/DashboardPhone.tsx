import { useState, type CSSProperties } from 'react';
import { Calendar, ChevronRight, Clock, CreditCard, Eye, EyeOff, Share2, Store } from 'lucide-react';
import { Modal } from '../components/Modal';
import { formatNum, formatNumber } from '../lib/format';
import type { NavContext } from '../lib/navHighlight';
import type { Site } from '../lib/types';
import type { useDashboardWeek } from '../lib/useDashboardWeek';
import type { Stats } from './Dashboard';
import '../styles/dashboard-phone.css';

type View = 'period' | 'session';
type StoreStats = { id: string; todaySales: number; sessionOpen: boolean };
type DashboardPhoneProps = {
  stats: Stats;
  subscription: { planName: string; status: string; expiresAt: string | null } | null;
  stores: Site[];
  activeSiteId?: string;
  storeStats: StoreStats[];
  onSelectStore: (site: Site) => void;
  canViewStats: boolean;
  canViewMargin: boolean;
  balanceHidden: boolean;
  onToggleBalance: () => void;
  week: ReturnType<typeof useDashboardWeek>;
  timezone?: string;
  view: View;
  onChangeView: (view: View) => void;
  period: string;
  periodLabel: string;
  periodOptions: { value: string; label: string }[];
  onChangePeriod: (period: string) => void;
  onOpenSubscription?: () => void;
  onShareShop?: () => void;
  nav: (route: string, context?: NavContext) => void;
};

const mask = '••••';
const weekday = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'UTC' });

function formatAmount(value: number) {
  if (!Number.isFinite(value)) return '0';
  if (Math.abs(value) < 10_000_000_000) return formatNum(value);
  return formatNumber(value / 1_000_000_000, { maximumFractionDigits: 1 }) + ' Md';
}

function timeFormatter(timezone?: string) {
  const options = { hour: '2-digit', minute: '2-digit', timeZone: timezone || 'Africa/Dakar' } as const;
  try {
    return new Intl.DateTimeFormat('fr-FR', options);
  } catch {
    return new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: 'Africa/Dakar' });
  }
}

function Metric({ label, value, detail, wide, warning, onClick }: {
  label: string;
  value: string | null;
  detail?: string;
  wide?: boolean;
  warning?: boolean;
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className="dashboard-phone-metric" data-wide={wide || undefined} data-tone={warning ? 'warning' : undefined} onClick={onClick}>
      <span>{label}</span>
      {value === null
        ? <span className="dashboard-phone-skeleton" role="status" aria-label="Chargement" />
        : <strong>{value}</strong>}
      {detail && <small>{detail}</small>}
    </Tag>
  );
}

export function DashboardPhone({
  stats, subscription, stores, activeSiteId, storeStats, onSelectStore, canViewStats, canViewMargin,
  balanceHidden, onToggleBalance, week, timezone, view, onChangeView, period, periodLabel,
  periodOptions, onChangePeriod, onOpenSubscription, onShareShop, nav,
}: DashboardPhoneProps) {
  const [panel, setPanel] = useState<'period' | 'stores' | 'share' | null>(null);
  const [copied, setCopied] = useState(false);
  const session = view === 'session';
  const sessionPending = session && !stats.sessionReady;
  const sessionClosed = session && stats.sessionReady && !stats.sessionInfo;
  const time = timeFormatter(timezone);
  const headline = session ? 'Session de caisse' : 'Chiffre d’affaires net';
  const amount = session ? stats.sessionCaNet : stats.todaySales;
  const mainAmount = balanceHidden ? mask : formatAmount(amount);
  const tickets = session ? stats.sessionNbVentes : stats.todayCount;
  const collected = session ? stats.sessionEncaissements + stats.sessionEntreesDirectes : stats.todayCollected;
  const cash = session ? stats.cashBalance : stats.periodCashBalance;
  const money = (value: number | undefined) => balanceHidden ? mask : value === undefined ? null : formatAmount(value);
  const lastSale = stats.recentSales[0];
  const daysLeft = subscription?.expiresAt ? Math.ceil((new Date(subscription.expiresAt).getTime() - Date.now()) / 86_400_000) : Infinity;
  const nearExpiry = subscription && daysLeft <= 7;
  const sortedStores = [...stores].sort((a, b) => Number(b.id === activeSiteId) - Number(a.id === activeSiteId));
  const stockLow = stats.outOfStockCount === 0 && stats.lowStockCount > 0;
  const chartMax = Math.max(1, ...week.days.map(day => Math.abs(day.value ?? 0)));
  const chartTotal = week.days.reduce((sum, day) => sum + (day.value ?? 0), 0);
  const chartUnavailable = canViewStats && !balanceHidden && week.failed && !week.loading;
  const shareText = [headline, balanceHidden ? 'Montants masqués' : sessionPending ? 'Données de caisse en attente' : formatAmount(amount) + ' FCFA',
    canViewStats && !sessionPending ? tickets + (tickets > 1 ? ' tickets' : ' ticket') : ''].filter(Boolean).join('\n');

  async function shareDashboard() {
    if (onShareShop) {
      onShareShop();
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Tableau de bord Waarwi', text: shareText });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    setCopied(false);
    setPanel('share');
  }

  function storeButton(site: Site) {
    const active = site.id === activeSiteId;
    const summary = storeStats.find(row => row.id === site.id);
    const open = active ? (stats.sessionReady ? !!stats.sessionInfo : undefined) : summary?.sessionOpen;
    const billed = active ? (sessionPending ? undefined : amount) : summary?.todaySales;
    return (
      <button className="dashboard-phone-store-button" type="button" aria-pressed={active}
        onClick={() => { onSelectStore(site); setPanel(null); }}>
        <span className="dashboard-phone-store-name"><span className="dashboard-phone-dot" aria-hidden="true" /><span title={site.name}>{site.name}</span></span>
        <span className="dashboard-phone-store-state">{open === undefined ? 'En attente' : open ? 'Ouverte' : 'Fermée'}</span>
        <span className="dashboard-phone-store-amount">
          {open ? balanceHidden ? mask : billed === undefined ? '—' : <>{formatAmount(billed)}<span className="dashboard-phone-store-unit"> FCFA</span></> : '—'}
        </span>
      </button>
    );
  }

  return (
    <div className="dashboard-phone">
      {nearExpiry && (
        <div className="dashboard-phone-plan">
          <button type="button" onClick={() => nav('settings')}>
            <span>Plan {subscription.planName}</span>
            <strong data-expired={daysLeft <= 0 || undefined}>{daysLeft <= 0 ? 'Expiré' : daysLeft === 1 ? 'Expire demain' : 'Expire dans ' + daysLeft + ' j'}</strong>
          </button>
          {onOpenSubscription && (
            <button type="button" aria-label="Se réabonner" onClick={onOpenSubscription}><CreditCard aria-hidden="true" /><span className="dashboard-phone-renew-label">Se réabonner</span></button>
          )}
        </div>
      )}

      <div className="dashboard-phone-tabs" role="group" aria-label="Vue du tableau de bord">
        <button type="button" aria-pressed={!session} onClick={() => onChangeView('period')}>Période</button>
        <button type="button" aria-pressed={session} onClick={() => onChangeView('session')}>Session</button>
      </div>
      {!session && (
        <button className="dashboard-phone-date" type="button" aria-haspopup="dialog" onClick={() => setPanel('period')}>
          <Calendar aria-hidden="true" /><span>{periodLabel.replace("Aujourd'hui", 'Aujourd’hui')}</span><ChevronRight aria-hidden="true" />
        </button>
      )}

      <section className="dashboard-phone-hero" aria-label={headline}>
        <div className="dashboard-phone-lead">
          <span className="dashboard-phone-caption">{headline}</span>
          <div className="dashboard-phone-tools">
            <button type="button" className="dashboard-phone-icon" aria-label={onShareShop ? 'Partager la boutique' : 'Partager le tableau de bord'} onClick={shareDashboard}><Share2 aria-hidden="true" /></button>
            {canViewStats && (
              <button type="button" className="dashboard-phone-icon" aria-label={balanceHidden ? 'Afficher les montants' : 'Masquer les montants'} onClick={onToggleBalance}>
                {balanceHidden ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
              </button>
            )}
          </div>
          <div className="dashboard-phone-main-amount" data-long={mainAmount.replace(/\s/g, '').length > 7 || undefined}>
            {sessionPending && !balanceHidden ? <span className="dashboard-phone-skeleton" role="status" aria-label="Données de caisse en attente" /> : <strong>{mainAmount}</strong>}
            {!balanceHidden && !sessionPending && <span>FCFA</span>}
          </div>
          <div className="dashboard-phone-context">
            {canViewStats && !sessionPending && <span className="dashboard-phone-ticket">{tickets} {tickets > 1 ? 'tickets' : 'ticket'}</span>}
            {stats.sessionInfo && session && <span className="dashboard-phone-time" aria-label={'Début de session à ' + time.format(new Date(stats.sessionInfo.openedAt))}><Clock aria-hidden="true" />{time.format(new Date(stats.sessionInfo.openedAt))}</span>}
          </div>
        </div>
        {sessionClosed ? (
          <div className="dashboard-phone-session-empty">
            <span>Aucune session de caisse ouverte</span>
            <button type="button" onClick={() => nav('pos')}><Store aria-hidden="true" /> Ouvrir le POS</button>
          </div>
        ) : (
          <div className="dashboard-phone-grid" data-view={view}>
            <Metric label="Encaissements" value={money(sessionPending ? undefined : collected)} wide={session && !canViewMargin} />
            {session && canViewMargin && <Metric label="Marge brute" value={money(sessionPending ? undefined : stats.sessionMargeBrute)} />}
            <Metric label="Dépenses" value={money(sessionPending ? undefined : session ? stats.sessionDepenses : stats.periodExpenses)} wide={session && !canViewMargin} />
            <Metric label={session ? 'Caisse théorique' : 'Solde caisse'} value={money(sessionPending ? undefined : cash)} wide={session} />
            <Metric label="CA du mois" value={money(stats.monthSales)} wide={session} />
            <Metric label="Créances" value={money(stats.balancesReady ? stats.receivables : undefined)} wide={session} warning onClick={() => nav('tiers', { target: 'receivables' })} />
            <Metric label="Dettes" value={money(stats.balancesReady ? stats.payables : undefined)} wide={session} onClick={() => nav('tiers', { target: 'payables' })} />
          </div>
        )}
      </section>

      <div className="dashboard-phone-alerts">
        <button type="button" className="dashboard-phone-alert" data-tone={stockLow ? 'warning' : 'danger'} onClick={() => nav('stock', { target: stockLow ? 'lowStock' : 'outOfStock' })}>
          <span className="dashboard-phone-dot" aria-hidden="true" /><span><strong>{stats.stockReady ? stockLow ? stats.lowStockCount : stats.outOfStockCount : '—'}</strong> {stockLow ? 'stocks bas' : 'ruptures'}</span><ChevronRight aria-hidden="true" />
        </button>
        <button type="button" className="dashboard-phone-alert" data-tone="warning" onClick={() => nav('billing', { target: 'quotes' })}>
          <span className="dashboard-phone-dot" aria-hidden="true" /><span><strong>{stats.countsReady ? stats.pendingQuotes : '—'}</strong> devis</span><ChevronRight aria-hidden="true" />
        </button>
      </div>

      <section className="dashboard-phone-stats" aria-label="Statistiques de vente">
        <div className="dashboard-phone-stats-head">
          <span>CA des 7 derniers jours</span>
          {balanceHidden ? <strong>{mask}</strong> : week.loading
            ? <span className="dashboard-phone-skeleton" role="status" aria-label="Chargement du chiffre d’affaires" />
            : chartUnavailable ? <span role="status">Indisponible</span> : <strong>{formatAmount(chartTotal)} <span>FCFA</span></strong>}
        </div>
        <div className="dashboard-phone-chart" role="group" aria-label={balanceHidden ? 'Graphique des montants masqués' : 'Chiffre d’affaires net par jour'}>
          {week.days.map(({ date, value }, index) => {
            const dateLabel = weekday.format(new Date(date + 'T12:00:00Z'));
            const label = dateLabel + ' ' + date.slice(8) + (balanceHidden ? '' : value === null ? (week.loading ? ', chargement' : ', indisponible') : ', ' + formatNum(value) + ' FCFA');
            const height = balanceHidden ? '34%' : (Math.abs(value ?? 0) / chartMax * 100) + '%';
            return (
              <div key={date} className="dashboard-phone-bar" data-today={index === week.days.length - 1 || undefined}
                data-negative={!balanceHidden && (value ?? 0) < 0 || undefined} data-unavailable={!balanceHidden && value === null || undefined}
                role="img" aria-label={label} title={label} style={{ '--dashboard-bar-height': height } as CSSProperties}>
                <span className="dashboard-phone-bar-fill" /><small aria-hidden="true">{dateLabel[0].toUpperCase()}</small>
              </div>
            );
          })}
        </div>
        <div className="dashboard-phone-summary">
          <Metric label="Ticket moyen" value={money(sessionPending ? undefined : tickets ? amount / tickets : 0)} />
          <Metric label="Dernière vente" value={money(lastSale?.total ?? 0)}
            detail={canViewStats && lastSale ? lastSale.sale_number + ' à ' + time.format(new Date(lastSale.created_at)) : undefined}
            onClick={() => nav('sales')} />
        </div>
      </section>

      {sortedStores.length > 0 && (
        <div className="dashboard-phone-stores" aria-label="Magasins">
          {sortedStores.slice(0, 2).map((site, index) => (
            <div className="dashboard-phone-store" key={site.id} data-active={site.id === activeSiteId || undefined}
              data-open={site.id === activeSiteId ? stats.sessionReady && !!stats.sessionInfo : storeStats.find(row => row.id === site.id)?.sessionOpen}>
              {storeButton(site)}
              {index === 1 && sortedStores.length > 2 && (
                <button type="button" className="dashboard-phone-store-more" aria-label="Tous les magasins" aria-haspopup="dialog" onClick={() => setPanel('stores')}><ChevronRight aria-hidden="true" /></button>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal open={panel === 'period'} onClose={() => setPanel(null)} title="Choisir une période" layer="top" focusOnOpen>
        <div className="dashboard-phone-options">
          {periodOptions.map(option => (
            <button key={option.value} type="button" aria-pressed={option.value === period} onClick={() => { onChangePeriod(option.value); setPanel(null); }}>{option.label}</button>
          ))}
        </div>
      </Modal>
      <Modal open={panel === 'stores'} onClose={() => setPanel(null)} title="Choisir un magasin" layer="top" focusOnOpen>
        <div className="dashboard-phone-options">{sortedStores.map(site => <div key={site.id}>{storeButton(site)}</div>)}</div>
      </Modal>
      <Modal open={panel === 'share'} onClose={() => setPanel(null)} title="Partager le tableau de bord" layer="top" focusOnOpen>
        <div className="dashboard-phone-options">
          <textarea readOnly value={shareText} aria-label="Résumé à partager" rows={3} />
          {navigator.clipboard && <button type="button" onClick={async () => {
            try { await navigator.clipboard.writeText(shareText); setCopied(true); } catch { setCopied(false); }
          }}>{copied ? 'Copié' : 'Copier le résumé'}</button>}
        </div>
      </Modal>
    </div>
  );
}
