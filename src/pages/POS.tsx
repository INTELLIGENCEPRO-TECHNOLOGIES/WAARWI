import { PageContainer } from '../components/PageContainer';
import { PageSearchInput } from '../components/PageSearch';
import { useSalePrice } from '../lib/useSalePrice';
import { formatVatAmount } from '../lib/salesVat';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import ReactDOM from 'react-dom';
import {
  Search,
  Trash2,
  ShoppingCart,
  CreditCard,
  Loader2,
  Package,
  X,
  User,
  Check,
  LogOut,
  Lock,
  Printer,
  BarChart2,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  AlertTriangle,
  ArrowRight,
  Pause,
  RotateCcw,
  FileText,
  List,
  LayoutGrid,
  Play,
  Car,
  Tag,
  ArrowDownAZ,
  CheckCircle2,
  Wallet,
  ArrowDownRight,
  Globe,
  Truck,
  ShoppingBag,
  ArrowRightCircle,
  Clock as ClockIcon,
  Phone,
  AlertCircle,
  Shield,
  MapPin,
  TrendingUp,
  UserPlus,
  Store,
  History,
  Menu as MenuIcon,
  MoreHorizontal,
  Eye,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useRealtimeRefresh } from '../lib/useRealtimeData';
import { useApp } from '../context/AppContext';
import { usePermissions } from '../lib/permissions';
import { useToast } from '../context/ToastContext';
import { formatFCFA } from '../lib/format';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';
import { MarqueeText } from '../components/MarqueeText';
import { SearchableSelect } from '../components/SearchableSelect';
import { VehicleArticlePicker } from '../components/VehicleArticlePicker';

import { isAutoParts } from '../lib/types';
import { desktopAutoFocus } from '../lib/device';
import { useManagementViewport } from '../lib/useManagementViewport';
import { buildPrintTenantForSite, type PrintTenant } from '../lib/print';
import type { CartItem, PaymentMethod, Customer, CashSession, SalePayment, Profile } from '../lib/types';
import { peekNavContext, consumeNavContext } from '../lib/navHighlight';
import { isSaleSettlementIncome } from '../lib/cashMovements';
import { CashSupervision } from '../components/CashSupervision';
import { CashMovementModal } from '../components/cash/CashMovementModal';
import { CustomerPaymentModal } from '../components/cash/CustomerPaymentModal';
import { SaleReturnModal } from '../components/cash/SaleReturnModal';
import { CashCloseModal } from '../components/cash/CashCloseModal';
import { permsPendingMessage, type CashOpContext } from '../components/cash/cashOpContext';
import { printSaleTicketDoc, printSaleInvoiceDoc, type PrintableSale } from '../components/cash/saleDocPrint';
import { SessionTicketsModal } from '../components/cash/SessionTicketsModal';
import { SessionStatsModal } from '../components/cash/SessionStatsModal';
import { LotPickerModal, type ArticleLotSelection } from '../components/LotPickerModal';
import { calculerIpm, parseConvention, type IpmArticleLine } from '../lib/ipm';
import { QuickCreateArticleModal, QuickCreateCustomerModal, QuickCreateButton } from '../components/QuickCreate';
import { QuickActionsPanel } from '../components/QuickActionsPanel';
import { Activity } from 'lucide-react';
import { CategoryPickerModal } from './ArticlesComponents';
import { PosNumpad, type NumpadField } from '../components/PosNumpad';
import { QtyInput } from '../components/QtyInput';
import { PosRegisterPicker } from '../components/PosRegisterPicker';
import { newIdempotencyKey, registerText, type OperationalCashSession, type PosCashContext } from '../lib/cashSession';
import { type SalesRepresentative, type RepCommissionSettings, DEFAULT_REP_SETTINGS, computeRepCommission, repDisplayName } from '../lib/repCommission';

import { fetchPosArticlesById, fetchPosCatalog, type PosArticle as ArticleLite, type PosArticleTier } from '../lib/posCatalog';

const noScores: Record<string, number> = {};
type PopularityRanking = { profile: Profile; scope: string; scores: Record<string, number>; expiresAt: number };
const recentRankings = new WeakMap<Profile, PopularityRanking>();
const cardZoomStorageKey = 'waarwi:pos-card-zoom';
const cardZoomOptions = [
  { value: 'compact', label: 'Zoom compact' },
  { value: 'standard', label: 'Zoom standard' },
  { value: 'large', label: 'Zoom agrandi' },
];

function readCardZoom() {
  try {
    const saved = localStorage.getItem(cardZoomStorageKey);
    return cardZoomOptions.find(option => option.value === saved)?.value ?? 'standard';
  } catch {
    return 'standard';
  }
}

const WEB_ORDER_STATUS_LABELS: Record<string, string> = {
  nouvelle: 'Nouvelle',
  confirmee: 'Confirmée',
  en_preparation: 'En préparation',
  prete: 'Prête',
  livree: 'Livrée',
  annulee: 'Annulée',
};

type PosCashSession = CashSession & Pick<OperationalCashSession, 'register_code' | 'register_name'>;

type HeldCart = {
  id: string;
  label: string;
  cart: CartItem[];
  customer: Customer | null;
  discount: number;
  savedAt: string;
};


function PosCardImage({ url, alt }: { url: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <div className="pos-card-noimg w-full h-full" aria-hidden="true" />;
  return (
    <img src={url} alt={alt} loading="lazy" onError={() => setFailed(true)}
      style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'center', margin: 0, padding: 0 }} />
  );
}


// ─── POS Landing Screens (Desktop-first) ──────────────────────────────────────

type LandingSite = { id: string; name: string } | null;

type DaySummary = {
  salesCount: number; salesTotal: number;
  byMethod: { method_name: string; amount: number }[];
};

function useDaySummary(tenantId?: string, siteId?: string, sessionId?: string) {
  const [summary, setSummary] = useState<DaySummary | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!tenantId || !siteId || !sessionId) return;
    setLoading(true);
    (async () => {
      const [{ data: sales }, { data: payments }, { data: movements }] = await Promise.all([
        supabase
          .from('sales')
          .select('id, total')
          .eq('tenant_id', tenantId)
          .eq('cash_session_id', sessionId)
          .neq('status', 'cancelled'),
        supabase
          .from('sale_payments')
          .select('method_name, amount')
          .eq('tenant_id', tenantId)
          .eq('cash_session_id', sessionId),
        supabase
          .from('cash_movements')
          .select('kind, amount, reason, method_name')
          .eq('tenant_id', tenantId)
          .eq('cash_session_id', sessionId),
      ]);
      const salesArr = sales || [];
      const paymentsArr = (payments || []) as { method_name: string; amount: number }[];
      const movementsArr = (movements || []) as { kind: string; amount: number; reason: string | null; method_name: string | null }[];
      const byMethod: Record<string, number> = {};
      let total = 0;
      for (const p of paymentsArr) {
        const amt = Number(p.amount);
        byMethod[p.method_name] = (byMethod[p.method_name] || 0) + amt;
        total += amt;
      }
      for (const m of movementsArr) {
        if (m.kind !== 'income' && m.kind !== 'customer_prepayment') continue;
        if (isSaleSettlementIncome(m.kind, m.reason)) continue;
        const amt = Number(m.amount);
        const method = m.method_name || 'Espèces';
        byMethod[method] = (byMethod[method] || 0) + amt;
        total += amt;
      }
      setSummary({
        salesCount: salesArr.length,
        salesTotal: total,
        byMethod: Object.entries(byMethod).map(([method_name, amount]) => ({ method_name, amount })),
      });
      setLoading(false);
    })();
  }, [tenantId, siteId, sessionId]);
  return { summary, loading };
}



type RecentSessionSale = {
  id: string;
  sale_number: string;
  total: number;
  created_at: string;
  customer_name: string | null;
};

function useRecentSessionSales(tenantId?: string, sessionId?: string) {
  const [sales, setSales] = useState<RecentSessionSale[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!tenantId || !sessionId) return;
    setLoading(true);
    (async () => {
      const { data } = await supabase
        .from('sales')
        .select('id, sale_number, total, created_at, customers(name)')
        .eq('tenant_id', tenantId)
        .eq('cash_session_id', sessionId)
        .neq('status', 'cancelled')
        .order('created_at', { ascending: false })
        .limit(5);
      setSales((data || []).map((s: any) => ({
        id: s.id,
        sale_number: s.sale_number,
        total: Number(s.total),
        created_at: s.created_at,
        customer_name: s.customers?.name || null,
      })));
      setLoading(false);
    })();
  }, [tenantId, sessionId]);
  return { sales, loading };
}

const fmtDateShort = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
const fmtTimeLanding = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });


function sessionDuration(opened: string) {
  const ms = Date.now() - new Date(opened).getTime();
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (h > 0) return `${h}h ${m}min`;
  return `${m} min`;
}





function OpeningFundModal({ open, onClose, amount, onAmountChange, submitting, onSubmit }: {
  open: boolean;
  onClose: () => void;
  amount: number;
  onAmountChange: (amount: number) => void;
  submitting: boolean;
  onSubmit: () => void;
}) {
  const formId = useId();
  const amountId = useId();
  const input = useRef<HTMLInputElement>(null);
  const close = () => { if (!submitting) onClose(); };

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  return (
    <Modal open={open} onClose={close} title="Fond de caisse" size="sm" layer="top" footerClassName="neo-mobile-actions"
      footer={<>
        <button type="button" onClick={close} disabled={submitting} className="btn-secondary text-xs disabled:opacity-50">Annuler</button>
        <button type="submit" form={formId} disabled={submitting} className="btn-primary text-xs">
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
          Ouvrir la caisse
        </button>
      </>}
    >
      <form id={formId} onSubmit={event => {
        event.preventDefault();
        if (!submitting) onSubmit();
      }}>
        <label htmlFor={amountId} className="mb-1 block text-xs text-[var(--w-text-sec)]">Montant initial (facultatif)</label>
        <div className="flex items-baseline gap-2">
          <input ref={input} id={amountId} type="number" value={amount || ''}
            onChange={event => onAmountChange(Math.max(0, Number(event.target.value)))}
            className="w-input-ul min-w-0 flex-1 py-2 text-lg font-semibold num [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            placeholder="0" min="0" inputMode="numeric" disabled={submitting} />
          <span className="shrink-0 text-xs text-[var(--w-text-sec)]">FCFA</span>
        </div>
      </form>
    </Modal>
  );
}

function POSLandingOpenMinimal({
  tenantName, tenantLogo, fundModalOpen, setFundModalOpen,
  openingAmount, setOpeningAmount, openingSubmitting, openSessionSubmit,
  siteName, cashierName, onMenu, registerSlot, openDisabled,
}: {
  registerSlot?: React.ReactNode;
  openDisabled?: boolean;
  tenantName?: string;
  tenantLogo?: string | null;
  fundModalOpen: boolean;
  setFundModalOpen: (v: boolean) => void;
  openingAmount: number;
  setOpeningAmount: (v: number) => void;
  openingSubmitting: boolean;
  openSessionSubmit: () => void;
  siteName?: string;
  cashierName?: string;
  onMenu: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onVis = () => { if (!document.hidden) setNow(new Date()); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', onVis); };
  }, []);

  useEffect(() => {
    if (!fundModalOpen) setOpeningAmount(0);
  }, [fundModalOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const timeStr = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const dayStr = now.toLocaleDateString('fr-FR', { weekday: 'long' });
  const dateStr = now.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-[var(--w-bg)] overflow-hidden">
      {/* Top bar: clock left, logo right — aligned on all sizes */}
      <div className="flex items-center justify-between px-4 sm:px-10 pt-4 sm:pt-8">
        {/* Clock: time on left, day+date stacked on right at same height */}
        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-4">
          <span className="text-2xl sm:text-5xl font-bold tabular-nums text-neutral-900 leading-none tracking-tight">{timeStr}</span>
          <div className="flex flex-col justify-center gap-0.5">
            <span className="text-[0.625rem] sm:text-sm font-medium text-neutral-500 capitalize leading-none">{dayStr}</span>
            <span className="text-[0.5625rem] sm:text-xs text-neutral-400 capitalize leading-none">{dateStr}</span>
          </div>
        </div>
        {/* Logo zone: directly on page background */}
        <div className="flex-1 min-w-0 flex items-center justify-end px-2 py-1.5 sm:px-3 sm:py-2 overflow-hidden">
          {tenantLogo ? (
            <img src={tenantLogo} alt={tenantName || ''} className="max-h-8 sm:max-h-16 max-w-full object-contain" />
          ) : (
            <span className="text-xs sm:text-lg font-bold text-neutral-700 tracking-tight truncate whitespace-nowrap">{tenantName || 'Waarwi'}</span>
          )}
        </div>
      </div>

      {/* Center: site + cashier info, then Ouvrir la caisse */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-y-auto px-4 py-2">
        {/* Site name (larger, higher) + cashier below */}
        <div className="flex flex-col items-center gap-1.5 text-center">
          {siteName && <div className="text-sm sm:text-base font-semibold text-neutral-800"><span className="text-neutral-400 font-normal">Point de vente : </span>{siteName}</div>}
          {cashierName && <div className="text-[0.6875rem] leading-tight"><span className="text-neutral-400">Vendeur : </span><span className="font-semibold text-neutral-700">{cashierName}</span></div>}
        </div>
        {registerSlot}
        <button
          onClick={() => setFundModalOpen(true)}
          disabled={openDisabled}
          className="btn-primary min-h-11 text-sm"
        >
          <ShoppingCart className="h-4 w-4" />
          <span className="font-semibold">Ouvrir la caisse</span>
        </button>
      </div>

      {/* Bottom: Menu + Quick Actions buttons */}
      <div className="neo-mobile-actions neo-pos-opening-actions flex items-center justify-center gap-3 pb-4 sm:pb-8">
        <button
          onClick={onMenu}
          className="btn-secondary min-h-11 text-sm"
        >
          <MenuIcon className="w-5 h-5" />
          Menu
        </button>
        <button
          onClick={() => setQuickActionsOpen(true)}
          className="btn-secondary min-h-11 text-sm"
        >
          <Activity className="w-4 h-4" />
          <span>Actions rapides</span>
        </button>
      </div>

      {quickActionsOpen && <QuickActionsPanel onClose={() => setQuickActionsOpen(false)} />}

      {/* Fund modal */}
      <OpeningFundModal open={fundModalOpen} onClose={() => setFundModalOpen(false)}
        amount={openingAmount} onAmountChange={setOpeningAmount} submitting={openingSubmitting}
        onSubmit={openSessionSubmit} />
    </div>
  );
}

function POSLandingOpenInline({ fundModalOpen, setFundModalOpen, openingAmount, setOpeningAmount, openingSubmitting, openSessionSubmit, siteName, cashierName, onBack, registerSlot, openDisabled }: {
  registerSlot?: React.ReactNode;
  openDisabled?: boolean;
  tenantName?: string;
  tenantLogo?: string | null;
  fundModalOpen: boolean;
  setFundModalOpen: (v: boolean) => void;
  openingAmount: number;
  setOpeningAmount: (v: number) => void;
  openingSubmitting: boolean;
  openSessionSubmit: () => void;
  siteName?: string;
  cashierName?: string;
  onBack: () => void;
}) {

  useEffect(() => {
    if (!fundModalOpen) setOpeningAmount(0);
  }, [fundModalOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
      <button
        onClick={onBack}
        className="absolute top-2 left-2 px-3 py-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 transition-colors"
      >
        Plein écran
      </button>

      <div className="flex flex-col items-center gap-1 text-center">
        {siteName && <div className="text-[0.6875rem] leading-tight"><span className="text-neutral-400">Point de vente : </span><span className="font-semibold text-neutral-700">{siteName}</span></div>}
        {cashierName && <div className="text-[0.6875rem] leading-tight"><span className="text-neutral-400">Vendeur : </span><span className="font-semibold text-neutral-700">{cashierName}</span></div>}
      </div>

      {registerSlot}
      <button
        onClick={() => setFundModalOpen(true)}
        disabled={openDisabled}
        className="btn-primary min-h-11 text-sm"
      >
        <ShoppingCart className="h-4 w-4" />
        <span className="font-semibold">Ouvrir la caisse</span>
      </button>

      <OpeningFundModal open={fundModalOpen} onClose={() => setFundModalOpen(false)}
        amount={openingAmount} onAmountChange={setOpeningAmount} submitting={openingSubmitting}
        onSubmit={openSessionSubmit} />
    </div>
  );
}

function POSLandingResume({
  session, currentSite, onResume, tenantId, onSeeAll, cashierName, tenantName, onSwitchSite, siteCount,
  actions,
}: {
  session: CashSession; currentSite: LandingSite;
  onResume: () => void; tenantId?: string; onSeeAll?: () => void; cashierName: string; tenantName?: string; onSwitchSite?: () => void; siteCount?: number;
  actions?: {
    onStats: () => void;
    onTickets: () => void;
    onReturn: () => void;
    onCustomerPayment: () => void;
    onMovement: () => void;
    onWebOrders: () => void;
    onClose: () => void;
    canReturn: boolean;
    canMovement: boolean;
    canClose: boolean;
    canWebOrders?: boolean;
    canViewSummary?: boolean;
    webOrdersBadge?: number;
    sessionOpen: boolean;
  };
}) {
  const { summary, loading: loadingSummary } = useDaySummary(tenantId, currentSite?.id, session.id);
  const { sales: recentSales, loading: loadingRecentSales } = useRecentSessionSales(tenantId, session.id);
  const isOpen = actions?.sessionOpen !== false;

  const shortcutBtns = actions ? [
    { icon: Wallet, label: 'Encaisser', onClick: actions.onCustomerPayment, show: true },
    { icon: ArrowDownRight, label: 'Mouvement', onClick: actions.onMovement, show: actions.canMovement },
    { icon: RotateCcw, label: 'Retour client', onClick: actions.onReturn, show: actions.canReturn },
    { icon: List, label: 'Tickets', onClick: actions.onTickets, show: true },
  ].filter(b => b.show) : [];

  return (
    <div className="h-full overflow-hidden lg:overflow-auto pb-0 lg:pb-6">
      {/* ── Desktop layout ── */}
      <div className="hidden lg:block">
        {/* Title row: Caisse + tenant */}
        <div className="flex items-end px-8 pt-6 pb-5 border-b border-neutral-100">
          <div className="leading-tight">
            <h1 className="text-2xl font-bold tracking-tight text-neutral-900">Caisse</h1>
            <p className="text-sm text-neutral-500 mt-0.5 truncate whitespace-nowrap">{tenantName || currentSite?.name || '-'}</p>
          </div>
        </div>

        {/* Two-row body: row 1 = session info + résumé, row 2 = tickets + accès rapide */}
        <div className="px-8 pt-6">
          {/* ── Row 1: Informations + Résumé ── */}
          <div className="grid lg:grid-cols-[1fr_300px]">
            {/* Left: session info */}
            <div className="pr-8">
              <h3 className="text-sm font-bold text-neutral-900 mb-4">Informations de la session</h3>
              <div className="grid grid-cols-3">
                {/* Row 1 */}
                <div className="py-4 pr-4 border-b border-neutral-100">
                  <p className="text-[0.625rem] text-neutral-400 leading-none mb-1.5">Point de vente</p>
                  <p className="text-[0.8125rem] font-bold text-neutral-900 truncate">{currentSite?.name || '-'}</p>
                </div>
                <div className="py-4 px-4 border-l border-b border-neutral-100">
                  <p className="text-[0.625rem] text-neutral-400 leading-none mb-1.5">Ouverte le</p>
                  <p className="text-[0.8125rem] font-bold text-neutral-900 leading-tight">{new Date(session.opened_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })} │ {fmtTimeLanding(session.opened_at)}</p>
                </div>
                <div className="py-4 pl-4 border-l border-b border-neutral-100">
                  <p className="text-[0.625rem] text-neutral-400 leading-none mb-1.5">Durée</p>
                  <p className="text-[0.8125rem] font-bold text-neutral-900">{sessionDuration(session.opened_at)}</p>
                </div>
                {/* Row 2 */}
                <div className="py-4 pr-4">
                  <p className="text-[0.625rem] text-neutral-400 leading-none mb-1.5">Fond initial</p>
                  <p className="text-[0.8125rem] font-bold text-neutral-900 tabular-nums">{formatFCFA(Number(session.opening_amount))}</p>
                </div>
                <div className="py-4 px-4 border-l border-neutral-100">
                  <p className="text-[0.625rem] text-neutral-400 leading-none mb-1.5">Vendeur</p>
                  <p className="text-[0.8125rem] font-bold text-neutral-900 uppercase truncate">{cashierName || '-'}</p>
                </div>
                <div className="py-4 pl-4 border-l border-neutral-100">
                  <p className="text-[0.625rem] text-neutral-400 leading-none mb-1.5">Statut</p>
                  <p className="text-[0.8125rem] font-bold text-emerald-600">Ouverte</p>
                </div>
              </div>
            </div>

            {/* Right: résumé */}
            <div className="lg:border-l border-neutral-100 pl-8">
              {actions?.canViewSummary !== false && (
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 mb-3">Résumé de session</h3>
                  {loadingSummary ? (
                    <div className="space-y-2.5 animate-pulse">
                      <div className="h-10 bg-neutral-100 rounded" />
                      <div className="h-10 bg-neutral-100 rounded" />
                    </div>
                  ) : summary ? (
                    <div>
                      <div className="flex items-center justify-between py-2.5 border-b border-neutral-100">
                        <span className="text-[0.8125rem] text-neutral-600">Total encaissé</span>
                        <span className="text-[0.875rem] font-bold text-neutral-900 tabular-nums">{formatFCFA(summary.salesTotal)}</span>
                      </div>
                      <div className="flex items-center justify-between py-2.5 border-b border-neutral-100">
                        <span className="text-[0.8125rem] text-neutral-600">Nombre de ventes</span>
                        <span className="text-[0.875rem] font-bold text-neutral-900 tabular-nums">{summary.salesCount}</span>
                      </div>
                      {summary.byMethod.length > 0 && (
                        <div className="pt-2.5">
                          <p className="text-[0.625rem] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">Par mode de paiement</p>
                          {summary.byMethod.map(m => (
                            <div key={m.method_name} className="flex items-center justify-between py-1.5">
                              <span className="text-[0.75rem] text-neutral-500">{m.method_name}</span>
                              <span className="text-[0.8125rem] font-bold text-neutral-800 tabular-nums">{formatFCFA(m.amount)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-[0.8125rem] text-neutral-400 text-center py-3">Aucune donnée</p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Separator between rows */}
          <div className="h-px bg-[var(--w-separator-l)] mt-6 mb-6" />

          {/* ── Row 2: Tickets récents + Accès rapide ── */}
          <div className="grid lg:grid-cols-[1fr_300px]">
            {/* Left: tickets récents */}
            <div className="pr-8">
              <h3 className="text-sm font-bold text-neutral-900 mb-3">Tickets récents</h3>
              {loadingRecentSales ? (
                <div className="space-y-2 animate-pulse">
                  <div className="h-8 bg-neutral-100 rounded" />
                  <div className="h-8 bg-neutral-100 rounded" />
                </div>
              ) : recentSales.length > 0 ? (
                <div className="divide-y divide-neutral-100">
                  {recentSales.map(s => (
                    <div key={s.id} className="flex items-center gap-3 py-2.5">
                      <span className="text-[0.75rem] tabular-nums text-neutral-500 shrink-0 w-16">{fmtDateShort(s.created_at)}</span>
                      <span className="text-[0.75rem] font-medium text-neutral-700 shrink-0">{s.sale_number}</span>
                      <span className="text-[0.75rem] text-neutral-500 truncate flex-1 min-w-0">{s.customer_name || '-'}</span>
                      <span className="text-[0.75rem] font-bold text-neutral-900 tabular-nums shrink-0">{formatFCFA(s.total)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[0.75rem] text-neutral-400 py-3">Aucun ticket</p>
              )}
            </div>

            {/* Right: accès rapide */}
            <div className="lg:border-l border-neutral-100 pl-8 flex flex-col">
              <h3 className="text-sm font-bold text-neutral-900 mb-3">Accès rapide</h3>

              {/* Main actions: Reprendre / Clôturer */}
              <div className="neo-cash-actions grid grid-cols-2 mb-2">
                <button onClick={onResume} className="btn-secondary justify-start">
                  <Play className="w-4 h-4 fill-current shrink-0 text-neutral-700" />
                  <span className="text-[0.8125rem] font-bold">Reprendre</span>
                </button>
                {actions?.canClose ? (
                  <button onClick={actions.onClose} disabled={!isOpen} className="btn-secondary justify-start disabled:opacity-40 disabled:pointer-events-none">
                    <Lock className="w-4 h-4 shrink-0 text-neutral-600" />
                    <span className="text-[0.8125rem] font-bold">Clôturer</span>
                  </button>
                ) : <div />}
              </div>

              {/* Shortcut buttons */}
              {shortcutBtns.length > 0 && (
                <div className="neo-cash-actions grid grid-cols-2 mb-3">
                  {shortcutBtns.map(btn => (
                    <button key={btn.label} onClick={btn.onClick} disabled={!isOpen} className="btn-secondary justify-start disabled:opacity-40 disabled:pointer-events-none">
                      <btn.icon className="w-4 h-4 shrink-0 text-neutral-600" />
                      <span className="text-[0.75rem] font-medium">{btn.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Links without titles */}
              <div className="space-y-0.5 mt-auto">
                {onSeeAll && (
                  <button onClick={onSeeAll} className="neo-cash-option w-full flex items-center group">
                    <History className="w-4 h-4 text-neutral-500 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[0.8125rem] font-medium text-neutral-700 leading-tight">Historique des sessions</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-neutral-300 group-hover:text-neutral-500 shrink-0" />
                  </button>
                )}
                <button onClick={() => { if (siteCount && siteCount > 1 && onSwitchSite) onSwitchSite(); else if (onResume) onResume(); }} className="neo-cash-option w-full flex items-center group">
                  <Store className="w-4 h-4 text-neutral-500 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[0.8125rem] font-medium text-neutral-700 leading-tight">Point de vente</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-300 group-hover:text-neutral-500 shrink-0" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Mobile layout ── */}
      <div className="lg:hidden px-0 pt-1">
        <div className="px-2">
          {/* Header: title + tenant */}
          <div className="py-3">
            <h2 className="text-lg font-bold tracking-tight text-neutral-900 leading-tight">Caisse</h2>
            <p className="text-[0.75rem] text-neutral-500 leading-tight mt-0.5 truncate">{tenantName || currentSite?.name || '-'}</p>
          </div>

          {/* Informations de la session */}
          <div className="py-3 border-t border-neutral-100">
            <h3 className="text-[0.8125rem] font-bold text-neutral-900 mb-2">Informations de la session</h3>
            <div className="grid grid-cols-2 gap-y-2.5 gap-x-1">
              <div>
                <p className="text-[0.5625rem] text-neutral-400 leading-none mb-0.5">Point de vente</p>
                <p className="text-[0.6875rem] font-bold text-neutral-900 truncate">{currentSite?.name || '-'}</p>
              </div>
              <div>
                <p className="text-[0.5625rem] text-neutral-400 leading-none mb-0.5">Ouverte le</p>
                <p className="text-[0.6875rem] font-bold text-neutral-900 leading-tight">{fmtTimeLanding(session.opened_at)}</p>
                <p className="text-[0.625rem] text-neutral-500 leading-tight">{new Date(session.opened_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</p>
              </div>
              <div>
                <p className="text-[0.5625rem] text-neutral-400 leading-none mb-0.5">Durée</p>
                <p className="text-[0.6875rem] font-bold text-neutral-900 truncate">{sessionDuration(session.opened_at)}</p>
              </div>
              <div>
                <p className="text-[0.5625rem] text-neutral-400 leading-none mb-0.5">Fond initial</p>
                <p className="text-[0.6875rem] font-bold text-neutral-900 truncate tabular-nums">{formatFCFA(Number(session.opening_amount))}</p>
              </div>
              <div>
                <p className="text-[0.5625rem] text-neutral-400 leading-none mb-0.5">Vendeur</p>
                <p className="text-[0.6875rem] font-bold text-neutral-900 truncate">{cashierName ? cashierName.charAt(0).toUpperCase() + cashierName.slice(1).toLowerCase() : '-'}</p>
              </div>
              <div>
                <p className="text-[0.5625rem] text-neutral-400 leading-none mb-0.5">Statut</p>
                <p className="text-[0.6875rem] font-bold text-emerald-600">Ouverte</p>
              </div>
            </div>
          </div>

          {/* Résumé */}
          {actions?.canViewSummary !== false && (
            <div className="mt-2 pt-3 border-t border-neutral-100">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-[0.8125rem] font-bold text-neutral-900">Résumé de session</h3>
                <span className="text-[0.6875rem] text-neutral-400">Aujourd'hui</span>
              </div>
              {loadingSummary ? (
                <div className="space-y-2 animate-pulse">
                  <div className="h-14 bg-neutral-100 rounded-md" />
                  <div className="h-8 bg-neutral-100 rounded-md" />
                </div>
              ) : summary ? (
                <>
                  <div className="neo-pos-session-total px-4 py-3.5">
                    <p className="text-[0.5625rem] uppercase tracking-wider leading-none mb-1.5">Total encaissé</p>
                    <p className="text-xl font-bold tabular-nums leading-tight">{formatFCFA(summary.salesTotal)}</p>
                  </div>
                  <div className="flex items-center mt-3">
                    <div className="flex-1 text-center">
                      <p className="text-[0.625rem] text-neutral-400 leading-none mb-1">Ventes</p>
                      <p className="text-[0.875rem] font-bold text-neutral-900 tabular-nums">{summary.salesCount}</p>
                    </div>
                    <div className="w-px h-8 bg-neutral-200 shrink-0" />
                    {(() => {
                      const cash = summary.byMethod.find(m => /esp[èe]ces|cash/i.test(m.method_name));
                      return (
                        <div className="flex-1 text-center">
                          <p className="text-[0.625rem] text-neutral-400 leading-none mb-1">Espèces</p>
                          <p className="text-[0.875rem] font-bold text-neutral-900 tabular-nums">{cash ? formatFCFA(cash.amount) : formatFCFA(0)}</p>
                        </div>
                      );
                    })()}
                  </div>
                </>
              ) : (
                <p className="text-[0.75rem] text-neutral-400 text-center py-4">Aucune donnée</p>
              )}
            </div>
          )}

          {/* Accès rapide — buttons + links in same zone */}
          <div className="mt-4 pt-3 border-t border-neutral-100">
            <h3 className="text-[0.8125rem] font-bold text-neutral-900 mb-3">Accès rapide</h3>

            {/* Main actions */}
            <div className="neo-cash-actions grid grid-cols-2 mb-2">
              <button onClick={onResume} className="btn-secondary justify-start">
                <Play className="w-4 h-4 fill-current shrink-0 text-neutral-700" />
                <span className="text-[0.8125rem] font-bold">Reprendre</span>
              </button>
              {actions?.canClose ? (
                <button onClick={actions.onClose} disabled={!isOpen} className="btn-secondary justify-start disabled:opacity-40 disabled:pointer-events-none">
                  <Lock className="w-4 h-4 shrink-0 text-neutral-600" />
                  <span className="text-[0.8125rem] font-bold">Clôturer</span>
                </button>
              ) : <div />}
            </div>

            {/* Shortcut buttons */}
            {shortcutBtns.length > 0 && (
              <div className="neo-cash-actions grid grid-cols-2 mb-3">
                {shortcutBtns.map(btn => (
                  <button key={btn.label} onClick={btn.onClick} disabled={!isOpen} className="btn-secondary justify-start disabled:opacity-40 disabled:pointer-events-none">
                    <btn.icon className="w-4 h-4 shrink-0 text-neutral-600" />
                    <span className="text-[0.75rem] font-medium">{btn.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Links without titles */}
            <div className="space-y-0.5">
              {onSeeAll && (
                <button onClick={onSeeAll} className="neo-cash-option w-full flex items-center group">
                  <History className="w-4 h-4 text-neutral-500 shrink-0" />
                  <p className="flex-1 text-[0.8125rem] font-medium text-neutral-700 leading-tight">Historique des sessions</p>
                  <ChevronRight className="w-4 h-4 text-neutral-300 group-hover:text-neutral-500 shrink-0" />
                </button>
              )}
              <button onClick={() => { if (siteCount && siteCount > 1 && onSwitchSite) onSwitchSite(); else if (onResume) onResume(); }} className="neo-cash-option w-full flex items-center group">
                <Store className="w-4 h-4 text-neutral-500 shrink-0" />
                <p className="flex-1 text-[0.8125rem] font-medium text-neutral-700 leading-tight">Point de vente</p>
                <ChevronRight className="w-4 h-4 text-neutral-300 group-hover:text-neutral-500 shrink-0" />
              </button>
            </div>
          </div>

          <div className="h-4" />
        </div>
      </div>
    </div>
  );
}

// ─── Component ─────────────────────────────────────────────────────────────────

export function POS({ onLeave, onNavigate }: { onLeave?: () => void; onNavigate?: (route: string) => void }) {
  const { tenant, currentSite, sites, depots, profile, setPosCart, posCartOpen, refData, onDataChange, setCurrentSite } = useApp();
  const desktop = useManagementViewport() === 'desktop';
  const { can, loading: permsLoading, error: permsError } = usePermissions();
  const permsPending = permsPendingMessage(permsLoading, permsError);
  const enabledModules: string[] = Array.isArray((tenant as any)?.enabled_modules)
    ? (tenant as any).enabled_modules
    : ['dashboard','pos','cash_history','articles','stock','tiers','sales','billing','supplier_orders','online_orders','accounting','settings','reports','ipm'];
  const hasModule = (m: string) => enabledModules.includes(m);
  const tenantForPrint: PrintTenant = buildPrintTenantForSite(tenant, currentSite);
  const cashierName = profile?.full_name || profile?.email || '';

  const buildDocHeader = () => {
    if (!docDeliveryDate && !docReference && !docWarranty && !docImei && !docRepresentative) return null;
    return {
      delivery_date: docDeliveryDate || null,
      reference: docReference || null,
      warranty: docWarranty || null,
      imei: docImei || null,
      representative: posRepLabel(docRepresentative) || docRepresentative || null,
    };
  };

  const printSaleTicket = (sale: PrintableSale, docHeaderOverride?: Record<string, string | null> | null) =>
    printSaleTicketDoc(sale, docHeaderOverride !== undefined ? docHeaderOverride : buildDocHeader(), tenantForPrint, cashierName);

  const printSaleInvoice = (sale: PrintableSale, docHeaderOverride?: Record<string, string | null> | null, issuedByOverride?: string) =>
    printSaleInvoiceDoc(sale, docHeaderOverride !== undefined ? docHeaderOverride : buildDocHeader(), tenantForPrint, cashierName, issuedByOverride ?? (profile?.full_name || undefined));
  const autoMode = isAutoParts(tenant);
  const { success, error } = useToast();

  const depotAllOptions = useMemo(() => {
    const sharedCatalog = (tenant as any)?.settings?.shared_articles !== false;
    const interDepot = !!(tenant as any)?.settings?.inter_depot_transfer;
    const available = depots.filter(d => d.parent_site_id === currentSite?.id || (sharedCatalog && interDepot));
    return [...(currentSite ? [currentSite] : []), ...available];
  }, [tenant, currentSite, depots]);

  const [screen, setScreen] = useState<'open-form' | 'resume' | 'pos'>('open-form');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customersStatus, setCustomersStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const methods = useMemo(() => (refData?.paymentMethods || []).filter(m => m.tenant_id === tenant?.id && m.payment_type !== 'credit') as PaymentMethod[], [refData, tenant?.id]);
  const [session, setSession] = useState<PosCashSession | null>(null);
  const cashCtx: CashOpContext | null = session ? {
    mode: 'personal', sessionId: session.id, siteId: session.site_id,
    registerLabel: '', operatorName: cashierName, siteName: currentSite?.name || '',
    userName: cashierName, printTenant: tenantForPrint, methods, customers,
  } : null;
  const [loadingData, setLoadingData] = useState(true);
  const cashContextRequest = useRef<AbortController | null>(null);

  // Session open form
  const [openingAmount, setOpeningAmount] = useState(0);
  const [openingNote, setOpeningNote] = useState('');
  const [openingSubmitting, setOpeningSubmitting] = useState(false);
  const [posCashCtx, setPosCashCtx] = useState<PosCashContext | null>(null);
  const [supervising, setSupervising] = useState(false);
  const [posCashCtxError, setPosCashCtxError] = useState('');
  const [selectedRegisterId, setSelectedRegisterId] = useState<string | null>(null);
  const openIdemRef = useRef<{ key: string; registerId: string | null }>({ key: '', registerId: null });
  const [fundModalOpen, setFundModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Catalog filters
  const categories = useMemo(() => (refData?.categories || []).filter(category => category.tenant_id === tenant?.id), [refData, tenant?.id]);
  const [ranking, setRanking] = useState<PopularityRanking | null>(null);
  const [catalogRevision, refreshCatalog] = useState(0);
  const [customersRevision, refreshCustomers] = useState(0);
  const [catalog, setCatalog] = useState<{ key: string; articles: ArticleLite[]; failed?: boolean }>({ key: '', articles: [] });
  const [sortMode, setSortMode] = useState<'top' | 'alpha'>('top');
  const [categoryId, setCategoryId] = useState<string>('');
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [articleView, setArticleView] = useState<'grid' | 'list'>('grid');
  const [cardZoom, setCardZoom] = useState(readCardZoom);

  const changeCardZoom = (value: string) => {
    setCardZoom(value);
    try { localStorage.setItem(cardZoomStorageKey, value); } catch { /* The current view still uses the chosen zoom. */ }
  };

  // Cart
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [discount, setDiscount] = useState(0);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const mobileCartRef = useRef<HTMLDivElement>(null);
  const [sessionPopOpen, setSessionPopOpen] = useState(false);
  const [desktopDepotOpen, setDesktopDepotOpen] = useState(false);
  const [mobileDepotOpen, setMobileDepotOpen] = useState(false);
  const mobileDepotTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [mobileDepotPos, setMobileDepotPos] = useState<{ top?: number; bottom?: number; left: number; maxHeight: number } | null>(null);
  const [stockSourceLoading, setStockSourceLoading] = useState(false);
  const stockSourceRequest = useRef<AbortController | null>(null);
  const productActionRequest = useRef<AbortController | null>(null);
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);
  const [exceptionPrices, setExceptionPrices] = useState<Map<string, number>>(new Map());
  const [articleTiers, setArticleTiers] = useState<PosArticleTier[]>([]);
  const [tierPickerOpen, setTierPickerOpen] = useState(false);
  const [tierPickerArticle, setTierPickerArticle] = useState<ArticleLite | null>(null);
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);

  // Auto-select first cart line for desktop numpad editing
  useEffect(() => {
    if (cart.length > 0 && !cart.some(i => i.article_id === selectedLineId)) {
      setSelectedLineId(cart[0].article_id);
    } else if (cart.length === 0) {
      setSelectedLineId(null);
    }
  }, [cart]); // eslint-disable-line react-hooks/exhaustive-deps

  // Quick-create modals
  const [quickArticleOpen, setQuickArticleOpen] = useState(false);
  const [quickArticleName, setQuickArticleName] = useState('');
  const [quickCustomerOpen, setQuickCustomerOpen] = useState(false);
  const [quickCustomerName, setQuickCustomerName] = useState('');

  // Source site/depot selector for stock deduction
  const [saleSourceSiteId, setSaleSourceSiteId] = useState<string>(currentSite?.id || '');

  // IPM detection (pharmacy only)
  const isPharmacy = (tenant?.business_activity_type_name || '').toLowerCase() === 'pharmacie';
  const ipmCustomerId = isPharmacy ? customer?.id : undefined;
  const ipmTenantId = tenant?.id;
  const [ipmLookupAttempt, setIpmLookupAttempt] = useState(0);
  const ipmLookupKey = ipmTenantId && ipmCustomerId ? `${ipmTenantId}:${ipmCustomerId}:${ipmLookupAttempt}` : undefined;
  const [ipmLookup, setIpmLookup] = useState<{ key: string; beneficiary: any; failed: boolean }>();
  const currentIpmLookup = ipmLookup?.key === ipmLookupKey ? ipmLookup : undefined;
  const ipmBeneficiaire = currentIpmLookup?.beneficiary;
  const [ipmDocuments, setIpmDocuments] = useState<{ numero_ordonnance: string; medecin: string; numero_bon: string }>({ numero_ordonnance: '', medecin: '', numero_bon: '' });

  useEffect(() => {
    setIpmLookup(undefined);
    if (!ipmLookupKey || !ipmTenantId || !ipmCustomerId) return;
    let cancelled = false;
    const saveLookup = (beneficiary: any, failed: boolean) => {
      if (!cancelled) setIpmLookup({ key: ipmLookupKey, beneficiary, failed });
    };
    void supabase
      .from('ipm_beneficiaires')
      .select('*, ipm_organismes(nom), ipm_conventions(nom, taux_defaut, plafond_facture, mode_calcul, mode_arrondi, application_plafond, ordonnance_obligatoire, bon_prise_en_charge_obligatoire, numero_bon_obligatoire, numero_ordonnance_obligatoire, medecin_prescripteur_obligatoire, matricule_obligatoire)')
      .eq('tenant_id', ipmTenantId)
      .eq('customer_id', ipmCustomerId)
      .eq('statut', 'actif')
      .limit(1).maybeSingle()
      .then(
        ({ data, error }) => saveLookup(error ? null : data, !!error),
        () => saveLookup(null, true),
      );
    return () => { cancelled = true; };
  }, [ipmLookupKey, ipmTenantId, ipmCustomerId]);

  // Load exception prices when customer changes
  useEffect(() => {
    if (!customer || !tenant) { setExceptionPrices(new Map()); return; }
    supabase.from('customer_exception_prices')
      .select('article_id, exception_price')
      .eq('tenant_id', tenant.id)
      .eq('customer_id', customer.id)
      .then(({ data }) => {
        const m = new Map<string, number>();
        (data || []).forEach((r: any) => m.set(r.article_id, Number(r.exception_price)));
        setExceptionPrices(m);
        if (m.size > 0 && cart.length > 0) {
          setCart(c => c.map(item => {
            const ep = m.get(item.article_id);
            return ep !== undefined ? { ...item, unit_price: ep } : item;
          }));
        }
      });
  }, [customer?.id]);

  // Sync cart state to Shell FAB
  useEffect(() => {
    setPosCart(cart.length, mobileCartOpen);
  }, [cart.length, mobileCartOpen, setPosCart]);

  // React to Shell FAB toggling the cart
  useEffect(() => {
    setMobileCartOpen(posCartOpen);
  }, [posCartOpen]);

  useEffect(() => {
    const panel = mobileCartRef.current;
    const viewport = window.visualViewport;
    if (!mobileCartOpen || !panel || !viewport) return;

    const fitCart = () => {
      // The virtual keyboard can resize the visual viewport without changing the layout viewport.
      const keyboardResizesViewport = viewport.scale === 1 && viewport.height < window.innerHeight;
      panel.style.setProperty('--pos-cart-viewport-height', keyboardResizesViewport ? `${viewport.height}px` : '');
      panel.style.setProperty('--pos-cart-viewport-top', keyboardResizesViewport ? `${viewport.offsetTop}px` : '');
    };

    fitCart();
    viewport.addEventListener('resize', fitCart);
    viewport.addEventListener('scroll', fitCart);
    return () => {
      viewport.removeEventListener('resize', fitCart);
      viewport.removeEventListener('scroll', fitCart);
    };
  }, [mobileCartOpen]);

  // Reset FAB state on unmount
  useEffect(() => {
    return () => { setPosCart(0, false); };
  }, [setPosCart]);

  // Reposition mobile depot dropdown on scroll/resize/rotation
  useEffect(() => {
    if (!mobileDepotOpen) return;
    const reposition = () => {
      const el = mobileDepotTriggerRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const theme = getComputedStyle(el);
      const edge = Number.parseFloat(theme.getPropertyValue('--neo-edge'));
      const gap = Number.parseFloat(theme.getPropertyValue('--neo-gap'));
      const rowHeight = Number.parseFloat(theme.getPropertyValue('--neo-button-height'));
      const viewport = window.visualViewport;
      const viewportHeight = viewport?.height ?? window.innerHeight;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportBottom = viewportTop + viewportHeight;
      const spaceAbove = r.top - viewportTop - edge - gap;
      const spaceBelow = viewportBottom - r.bottom - edge - gap;
      const flip = spaceBelow < depotAllOptions.length * rowHeight + gap * 2 && spaceAbove > spaceBelow;
      setMobileDepotPos({
        top: flip ? undefined : r.bottom + gap,
        bottom: flip ? window.innerHeight - r.top + gap : undefined,
        left: Math.max(edge, r.left),
        maxHeight: Math.max(0, flip ? spaceAbove : spaceBelow),
      });
    };
    reposition();
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    const vv = window.visualViewport;
    if (vv) { vv.addEventListener('resize', reposition); vv.addEventListener('scroll', reposition); }
    return () => {
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
      if (vv) { vv.removeEventListener('resize', reposition); vv.removeEventListener('scroll', reposition); }
    };
  }, [mobileDepotOpen, depotAllOptions.length]);

  // Held carts (mise en attente) — persisted in DB
  const [heldCarts, setHeldCarts] = useState<HeldCart[]>([]);
  const [holdOpen, setHoldOpen] = useState(false);

  // Load held carts from DB when session changes
  useEffect(() => {
    if (!session || !tenant) { setHeldCarts([]); return; }
    (async () => {
      const { data } = await supabase
        .from('held_carts')
        .select('*')
        .eq('tenant_id', tenant.id)
        .eq('cash_session_id', session.id)
        .order('created_at');
      if (data) {
        setHeldCarts(data.map((r: any) => ({
          id: r.id,
          label: r.label,
          cart: r.cart_data as CartItem[],
          customer: r.customer_data as Customer | null,
          discount: Number(r.discount),
          savedAt: r.created_at,
        })));
      }
    })();
  }, [session?.id, tenant?.id]);

  // Payment
  const [payOpen, setPayOpen] = useState(false);
  const [payments, setPayments] = useState<SalePayment[]>([]);
  const [paying, setPaying] = useState(false);
  const [lastSale, setLastSale] = useState<PrintableSale | null>(null);
  const [, setPrintInvoice] = useState(false);
  const [autoPrintTicket, setAutoPrintTicket] = useState(false);
  const [autoPrintInvoice, setAutoPrintInvoice] = useState(false);

  // Load auto-print preferences from profile
  useEffect(() => {
    if (profile?.id) {
      setAutoPrintTicket(!!(profile as any).auto_print_ticket);
      setAutoPrintInvoice(!!(profile as any).auto_print_invoice);
    }
  }, [profile?.id]);

  const updateAutoPrintPref = async (key: 'auto_print_ticket' | 'auto_print_invoice', value: boolean) => {
    if (!profile?.id) return;
    if (key === 'auto_print_ticket') setAutoPrintTicket(value);
    else setAutoPrintInvoice(value);
    try {
      await supabase.from('profiles').update({ [key]: value } as any).eq('id', profile.id);
      // Update local profile state so it persists across reloads
      (profile as any)[key] = value;
    } catch {}
  };

  // Document settings fields for POS payment modal
  type PosDocSettings = { show_delivery_date: boolean; show_reference: boolean; show_warranty: boolean; show_imei: boolean; show_representative: boolean; default_representative: string };
  const [posDocSettings, setPosDocSettings] = useState<PosDocSettings>({ show_delivery_date: false, show_reference: false, show_warranty: false, show_imei: false, show_representative: false, default_representative: '' });
  const [docDeliveryDate, setDocDeliveryDate] = useState('');
  const [docReference, setDocReference] = useState('');
  const [docWarranty, setDocWarranty] = useState('');
  const [docImei, setDocImei] = useState('');
  const [docRepresentative, setDocRepresentative] = useState('');
  const [posReps, setPosReps] = useState<SalesRepresentative[]>([]);
  const [posRepSettings, setPosRepSettings] = useState<RepCommissionSettings>(DEFAULT_REP_SETTINGS);

  useEffect(() => {
    if (!tenant) return;
    supabase.from('document_settings').select('*').eq('tenant_id', tenant.id).eq('doc_type', 'invoice').maybeSingle().then(({ data }) => {
      if (data) {
        setPosDocSettings({
          show_delivery_date: data.show_delivery_date ?? false,
          show_reference: data.show_reference ?? false,
          show_warranty: data.show_warranty ?? false,
          show_imei: data.show_imei ?? false,
          show_representative: data.show_representative ?? false,
          default_representative: data.default_representative ?? '',
        });
      }
    });
    supabase.from('sales_representatives').select('*').eq('tenant_id', tenant.id).eq('status', 'actif').order('code').then(({ data }) => {
      setPosReps((data as SalesRepresentative[]) || []);
    });
    supabase.from('rep_commission_settings').select('enabled, commission_type, commission_base, rate, fixed_amount').eq('tenant_id', tenant.id).maybeSingle().then(({ data }) => {
      if (data) {
        setPosRepSettings({
          enabled: data.enabled === true,
          commission_type: (data.commission_type || 'pct_ca') as any,
          commission_base: (data.commission_base || 'ttc') as any,
          rate: Number(data.rate || 0),
          fixed_amount: Number(data.fixed_amount || 0),
        });
      }
    });
  }, [tenant?.id]);

  const posRepLabel = (id?: string | null) => {
    const r = posReps.find(x => x.id === id);
    return r ? repDisplayName(r) : '';
  };

  // Cash movement (expense / income / customer prepayment)
  const [mvOpen, setMvOpen] = useState(false);

  // Customer payment (encaissement libre)
  const [custPayOpen, setCustPayOpen] = useState(false);

  // Return ticket
  const [returnOpen, setReturnOpen] = useState(false);

  // Session tickets list
  const [ticketsOpen, setTicketsOpen] = useState(false);

  // Close workflow
  const [closeOpen, setCloseOpen] = useState(false);
  const [sitePickerOpen, setSitePickerOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);

  // Vehicle picker
  const [vehiclePickerOpen, setVehiclePickerOpen] = useState(false);

  // Web orders
  type WebOrder = {
    id: string; order_number: string; status: string; payment_status: string;
    delivery_mode: string; delivery_address: string; payment_mode: string;
    customer_name: string; customer_phone: string; customer_whatsapp: string;
    customer_note: string; subtotal: number; delivery_fee: number; total: number;
    created_at: string; sale_id: string | null;
  };
  type WebOrderItem = {
    id: string; article_id: string; article_name: string; internal_ref: string;
    quantity: number; unit_price: number; line_total: number;
  };
  const [webOrdersOpen, setWebOrdersOpen] = useState(false);
  const [webOrders, setWebOrders] = useState<WebOrder[]>([]);
  const [webOrdersLoading, setWebOrdersLoading] = useState(false);
  const [webOrdersFilter, setWebOrdersFilter] = useState<'all' | 'a_transformer' | 'livraison' | 'attente_paiement'>('a_transformer');
  const [webOrderDetail, setWebOrderDetail] = useState<WebOrder | null>(null);
  const [webOrderItems, setWebOrderItems] = useState<WebOrderItem[]>([]);
  const [transforming, setTransforming] = useState(false);

  // Regularization

  // Lot picker for sale
  const [lotPickerOpen, setLotPickerOpen] = useState(false);

  const tenantId = tenant?.id;
  const siteId = currentSite?.id;
  const catalogSiteId = (tenant as any)?.settings?.shared_articles === false ? siteId || null : null;
  const sharedCustomers = (tenant as any)?.settings?.shared_customers !== false;
  const stockSiteId = saleSourceSiteId || siteId;

  const loadCashContext = useCallback(async () => {
    if (!tenantId || !siteId) return;
    cashContextRequest.current?.abort();
    const controller = new AbortController();
    cashContextRequest.current = controller;
    const signal = controller.signal;
    try {
      const result = await supabase.rpc('cash_pos_context', { p_site_id: siteId }).abortSignal(signal);
      if (result.error || !result.data || typeof result.data.multi_enabled !== 'boolean') {
        throw result.error || new Error('Impossible de vérifier l’état des caisses');
      }
      const ctx = result.data as PosCashContext;
      let existingSession = ctx.my_session as PosCashSession | null;
      if (!ctx.multi_enabled) {
        // Legacy sessions can predate cash_register_id.
        const legacy = await supabase.from('cash_sessions').select('*')
          .eq('tenant_id', tenantId).eq('site_id', siteId).eq('status', 'open')
          .order('opened_at', { ascending: false }).limit(1).abortSignal(signal).maybeSingle();
        if (legacy.error) throw legacy.error;
        existingSession = legacy.data;
      }
      if (signal.aborted) return;
      setPosCashCtx(ctx);
      setPosCashCtxError('');
      setSession(existingSession || null);
      if (ctx.multi_enabled) {
        const usable = (ctx.registers || []).filter(r => r.status !== 'busy' && !r.locked);
        setSelectedRegisterId(previous => usable.some(r => r.id === previous) ? previous
          : usable.find(r => r.status === 'mine')?.id
            || (usable.length === 1 ? usable[0].id : usable.find(r => r.is_default)?.id)
            || null);
      }
      const directPos = existingSession && peekNavContext()?.target === 'directPos';
      if (directPos) consumeNavContext();
      setScreen(previous => !existingSession ? 'open-form' : (previous === 'pos' || directPos || ctx.multi_enabled ? 'pos' : 'resume'));
    } catch (cause) {
      if (signal.aborted) return;
      console.error('[POS] cash context', cause);
      setPosCashCtx(null);
      setSession(null);
      setScreen('open-form');
      setPosCashCtxError('Impossible de vérifier l’état des caisses.');
    } finally {
      if (!signal.aborted) setLoadingData(false);
    }
  }, [tenantId, siteId]);

  useEffect(() => {
    if (!tenantId || !siteId) { setLoadingData(false); return; }
    loadCashContext();
    return () => {
      cashContextRequest.current?.abort();
      stockSourceRequest.current?.abort();
      productActionRequest.current?.abort();
    };
  }, [tenantId, siteId, loadCashContext]);

  useRealtimeRefresh(['cash_sessions', 'cash_registers', 'cash_register_assignments', 'cash_register_settings'],
    () => loadCashContext(), !!tenantId && !!siteId && !loadingData && screen !== 'pos');

  const load = useCallback(() => {
    refreshCatalog(value => value + 1);
    refreshCustomers(value => value + 1);
    return loadCashContext();
  }, [loadCashContext]);

  useEffect(() => {
    if (!tenantId || !siteId || loadingData || !session) return;
    let catalogTimer: ReturnType<typeof setTimeout> | undefined;
    let customersTimer: ReturnType<typeof setTimeout> | undefined;
    const stopCatalog = onDataChange(['articles', 'stock_levels', 'stock_lots', 'article_pricing_tiers', 'customer_exception_prices'], () => {
      if (catalogTimer) return;
      catalogTimer = setTimeout(() => {
        catalogTimer = undefined;
        refreshCatalog(value => value + 1);
      }, 450);
    });
    const stopCustomers = onDataChange(['customers'], () => {
      if (customersTimer) return;
      customersTimer = setTimeout(() => {
        customersTimer = undefined;
        refreshCustomers(value => value + 1);
      }, 450);
    });
    return () => { stopCatalog(); stopCustomers(); clearTimeout(catalogTimer); clearTimeout(customersTimer); };
  }, [tenantId, siteId, loadingData, session?.id, onDataChange]);

  // Customer data also supports the resume screen and cash operations.
  useEffect(() => {
    if (!tenantId || !siteId || loadingData || (!session && !supervising)) return;
    const controller = new AbortController();
    const signal = controller.signal;
    (async () => {
      const rows = new Map<string, Customer>();
      for (let start = 0; !signal.aborted; start += 1000) {
        let query = supabase.from('customers')
          .select('id, name, phone, email, address, whatsapp, customer_type, credit_limit, credit_blocked, balance, is_active, tenant_id, site_id')
          .eq('tenant_id', tenantId).eq('is_active', true).order('name').order('id').range(start, start + 999);
        if (!sharedCustomers) query = query.or('site_id.eq.' + siteId + ',site_id.is.null');
        const { data, error } = await query.abortSignal(signal);
        if (signal.aborted) return;
        if (error) { setCustomersStatus('error'); return; }
        for (const row of data) rows.set(row.id, row as Customer);
        if (data.length < 1000) break;
      }
      if (!signal.aborted) { setCustomers([...rows.values()]); setCustomersStatus('ready'); }
    })();
    return () => controller.abort();
  }, [tenantId, siteId, loadingData, session?.id, supervising, sharedCustomers, customersRevision]);

  const hasCatalog = catalog.key !== '' && !catalog.failed;
  const rankingScope = JSON.stringify([tenantId, siteId, catalogSiteId, session?.id, profile?.id]);
  const topScores = ranking?.scope === rankingScope && ranking.profile === profile
    ? ranking.scores : noScores;
  useEffect(() => {
    if (!tenantId || !profile || !hasCatalog || screen !== 'pos' || sortMode !== 'top') return;
    const cached = recentRankings.get(profile);
    if (cached?.scope === rankingScope && cached.expiresAt > Date.now()) {
      setRanking(cached);
      return;
    }
    const publishScores = (scores: Record<string, number>) => {
      const entry = { profile, scope: rankingScope, scores, expiresAt: Date.now() + 120_000 };
      recentRankings.set(profile, entry);
      setRanking(entry);
    };
    const controller = new AbortController();
    // Popular items enhance the catalogue after its first results are available.
    const timer = setTimeout(async () => {
      const { data: aggregated, error: aggregationError } = await supabase
        .rpc('rpc_pos_popularity_scores', { p_tenant_id: tenantId, p_site_id: catalogSiteId || null })
        .abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      if (!aggregationError && aggregated && typeof aggregated === 'object' && !Array.isArray(aggregated)) {
        const scores: Record<string, number> = {};
        for (const [articleId, quantity] of Object.entries(aggregated)) {
          const score = Number(quantity);
          if (Number.isFinite(score)) scores[articleId] = score;
        }
        publishScores(scores);
        return;
      }
      // Compatibility during staged rollout, before the RPC is installed.
      if (aggregationError?.code !== 'PGRST202' && aggregationError?.code !== '42883') return;
      const since = new Date(Date.now() - 90 * 86400000).toISOString();
      const query = supabase.from('sale_items')
        .select('article_id, quantity, sales!inner(tenant_id, site_id, created_at, status)')
        .eq('tenant_id', tenantId).gte('sales.created_at', since).neq('sales.status', 'cancelled').limit(5000);
      if (catalogSiteId) query.eq('sales.site_id', catalogSiteId);
      const { data } = await query.abortSignal(controller.signal);
      if (!data || controller.signal.aborted) return;
      const scores: Record<string, number> = {};
      for (const row of data) {
        if (row.article_id) scores[row.article_id] = (scores[row.article_id] || 0) + Number(row.quantity || 0);
      }
      publishScores(scores);
    }, 800);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [tenantId, catalogSiteId, hasCatalog, screen, sortMode, profile, rankingScope]);

  const searchTerm = search.trim();
  const categoryIds = useMemo(() => categoryId
    ? [categoryId, ...categories.filter(c => c.parent_id === categoryId).map(c => c.id)]
    : [], [categoryId, categories]);
  const catalogKey = JSON.stringify([tenantId, catalogSiteId, stockSiteId, searchTerm, categoryIds, sortMode]);
  const catalogReady = catalog.key === catalogKey;
  const catalogFailed = catalogReady && catalog.failed;
  const filtered = catalogReady ? catalog.articles : [];

  useEffect(() => {
    if (!tenantId || !stockSiteId || screen !== 'pos') return;
    const controller = new AbortController();
    const signal = controller.signal;
    const timer = setTimeout(async () => {
      try {
        const articles = await fetchPosCatalog({ tenantId, catalogSiteId, stockSiteId, search: searchTerm,
          categories: categoryIds, scores: sortMode === 'top' ? topScores : noScores, signal });
        if (!signal.aborted) setCatalog({ key: catalogKey, articles });
      } catch (cause) {
        if (signal.aborted) return;
        console.error('[POS] catalog', cause);
        setCatalog(previous => ({ key: catalogKey, articles: previous.key === catalogKey ? previous.articles : [], failed: true }));
      }
    }, searchTerm ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [tenantId, catalogSiteId, stockSiteId, searchTerm, categoryIds, sortMode, topScores, catalogKey, screen, catalogRevision]);

  const handleStockSourceChange = async (nextSiteId: string) => {
    setDesktopDepotOpen(false);
    setMobileDepotOpen(false);
    if (!tenantId || nextSiteId === stockSiteId) return;
    setStockSourceLoading(true);
    stockSourceRequest.current?.abort();
    productActionRequest.current?.abort();
    setTierPickerOpen(false);
    setTierPickerArticle(null);
    const controller = new AbortController();
    stockSourceRequest.current = controller;
    const signal = controller.signal;
    try {
      const rows = await fetchPosArticlesById(tenantId, catalogSiteId, nextSiteId, cart.map(item => item.article_id), signal);
      if (signal.aborted) return;
      const byId = new Map(rows.map(row => [row.id, row]));
      setSaleSourceSiteId(nextSiteId);
      setCart(previous => previous.map(item => ({
        ...item, stock_available: byId.get(item.article_id)?.stock_available ?? 0,
        track_stock: byId.get(item.article_id)?.track_stock ?? item.track_stock,
      })));
    } catch {
      if (!signal.aborted) error('Impossible de charger le stock de ce dépôt');
    } finally {
      if (!signal.aborted) setStockSourceLoading(false);
    }
  };

  // Force-skip resume screen when coming from Dashboard "Ventes" button
  useEffect(() => {
    if (session && screen === 'resume') {
      const ctx = peekNavContext();
      if (ctx?.target === 'directPos') {
        consumeNavContext();
        setScreen('pos');
      }
    }
    // Handle quick-action targets on mount
    const ctx = peekNavContext();
    if (!ctx?.target) return;
    if (ctx.target === 'openCashSession') { consumeNavContext(); setScreen('open-form'); }
    else if (ctx.target === 'cashMovement' || ctx.target === 'newExpense') {
      consumeNavContext();
      if (session) { setScreen('pos'); }
    }
  }, [session, screen]);

  // ─── Cart operations ──────────────────────────────────────────────────────

  const tracksStock = (a: ArticleLite) => a.track_stock;

  const addToCart = async (a: ArticleLite) => {
    if (stockSourceLoading || !tenantId || productActionRequest.current) return;
    const allowNeg = !!(currentSite as any)?.allow_negative_stock;
    // If already in cart, just increment qty
    const existing = cart.find(i => i.article_id === a.id);
    if (existing) {
      if (!allowNeg && tracksStock(a) && existing.quantity + 1 > a.stock_available) { error(`Stock insuffisant (${a.stock_available})`); return; }
      setCart(c => c.map(i => i.article_id === a.id ? { ...i, quantity: i.quantity + 1 } : i));
      return;
    }
    if (!allowNeg && tracksStock(a) && a.stock_available <= 0) { error('Article en rupture'); return; }

    if (exceptionPrices.has(a.id)) { appendCartLine(a, exceptionPrices.get(a.id)!); return; }
    const controller = new AbortController();
    productActionRequest.current = controller;
    try {
      const { data, error: tierError } = await supabase.from('article_pricing_tiers').select('article_id, tier_name, price')
        .eq('tenant_id', tenantId).eq('article_id', a.id).order('sort_order').abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      if (tierError) { error('Impossible de vérifier les tarifs de cet article'); return; }
      const tiers = data as PosArticleTier[];
      if (tiers.length > 1) {
        setArticleTiers(tiers);
        setTierPickerArticle(a);
        setTierPickerOpen(true);
        return;
      }
      appendCartLine(a, Number(tiers[0]?.price ?? a.sale_price), tiers[0]?.tier_name);
    } catch {
      if (!controller.signal.aborted) error('Impossible de vérifier les tarifs de cet article');
    } finally {
      if (productActionRequest.current === controller) productActionRequest.current = null;
    }
  };

  const appendCartLine = (a: ArticleLite, price: number, tierName?: string) => {
    setCart(previous => [...previous, {
      article_id: a.id, name: a.name, internal_ref: a.internal_ref, oem_ref: a.oem_ref,
      quantity: 1, unit_price: price, discount: 0, stock_available: a.stock_available,
      purchase_cost: a.purchase_price, tier_name: tierName, ipm_eligible: a.ipm_eligible,
      track_stock: a.track_stock,
    }]);
    setTierPickerOpen(false);
    setTierPickerArticle(null);
  };

  const addToCartWithTier = (a: ArticleLite, tierName: string, tierPrice: number) => {
    appendCartLine(a, exceptionPrices.get(a.id) ?? tierPrice, tierName || undefined);
  };

  

  const setQty = (id: string, n: number) => {
    const allowNeg = !!(currentSite as any)?.allow_negative_stock;
    setCart(c => c.map(i => i.article_id === id
      ? { ...i, quantity: allowNeg || i.track_stock === false ? n : Math.min(n, i.stock_available) }
      : i));
  };

  const finalizeQty = (id: string) => {
    setCart(c => c.map(i => i.article_id === id ? { ...i, quantity: i.quantity > 0 ? i.quantity : 1 } : i));
  };

  const setPrice = (id: string, raw: string) => {
    const n = raw === '' ? 0 : Number(raw);
    if (isNaN(n)) return;
    setCart(c => c.map(i => i.article_id === id ? { ...i, unit_price: n } : i));
  };

  const finalizePrice = (id: string) => {
    setCart(c => c.map(i => i.article_id === id ? { ...i, unit_price: Math.max(0, i.unit_price) } : i));
  };

  const removeLine = (id: string) => setCart(c => c.filter(i => i.article_id !== id));

  const commitNumpad = (field: NumpadField, value: number) => {
    if (!selectedLineId) return;
    const allowNeg = !!(currentSite as any)?.allow_negative_stock;
    if (field === 'qty') {
      const item = cart.find(i => i.article_id === selectedLineId);
      if (!allowNeg && item && item.track_stock !== false && value > (item.stock_available ?? value)) {
        error(`Stock insuffisant (${item.stock_available})`);
        return;
      }
      setCart(c => c.map(i => i.article_id === selectedLineId ? { ...i, quantity: Math.max(1, value) } : i));
    } else if (field === 'price') {
      setCart(c => c.map(i => i.article_id === selectedLineId ? { ...i, unit_price: Math.max(0, value) } : i));
    } else if (field === 'discount') {
      setCart(c => c.map(i => i.article_id === selectedLineId ? { ...i, discount: Math.max(0, value) } : i));
    }
  };

  const subtotal = cart.reduce((s, i) => s + i.quantity * i.unit_price - (i.discount || 0), 0);
  const issueSiteId = saleSourceSiteId || currentSite?.id;
  const pricing = useSalePrice(issueSiteId, cart, discount);
  const total = pricing.price?.ttc ?? Math.max(0, subtotal - discount);
  const needsIpmReview = !!ipmBeneficiaire && Number(pricing.price?.vat) > 0;
  const webOrderPricing = useRef<{ original: number; confirmed: number | null; paid: boolean } | null>(null);

  useEffect(() => {
    if (cart.length === 0 && webOrderPricing.current) {
      webOrderPricing.current = null;
      (window as any).__pendingWebOrderId = undefined;
    }
  }, [cart.length]);
  const ipmConfig = parseConvention(ipmBeneficiaire?.ipm_conventions);
  const ipmTaux = ipmConfig?.taux_defaut || 0;
  const ipmModeCalcul = ipmConfig?.mode_calcul || 'total_facture';
  const ipmResult = ipmBeneficiaire && ipmConfig ? (() => {
    const lignes: IpmArticleLine[] = cart.map(i => ({
      montant_ligne: i.quantity * i.unit_price - (i.discount || 0),
      ipm_eligible: i.ipm_eligible !== false,
    }));
    return calculerIpm(ipmConfig, lignes, discount);
  })() : null;
  const ipmPartIpm = ipmResult?.part_ipm || 0;
  const ipmPartClient = ipmBeneficiaire ? total - ipmPartIpm : total;
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);

  // ─── Hold cart ────────────────────────────────────────────────────────────

  const holdCart = async () => {
    if (cart.length === 0) { error('Panier vide, rien à mettre en attente'); return; }
    if (!session || !tenant) return;
    const label = customer ? customer.name : `Ticket #${heldCarts.length + 1}`;
    const { data, error: err } = await supabase.from('held_carts').insert({
      tenant_id: tenant.id,
      cash_session_id: session.id,
      site_id: currentSite?.id || null,
      user_id: profile?.id || null,
      label,
      cart_data: cart,
      customer_data: customer,
      discount,
    }).select('id, created_at').single();
    if (err) { error('Erreur lors de la mise en attente'); return; }
    const held: HeldCart = { id: data.id, label, cart: [...cart], customer, discount, savedAt: data.created_at };
    setHeldCarts(h => [...h, held]);
    setCart([]); setDiscount(0); setCustomer(null);
    success('Ticket mis en attente');
  };

  const resumeHeld = async (h: HeldCart) => {
    if (!tenantId || !stockSiteId || stockSourceLoading || productActionRequest.current) return;
    if (cart.length > 0 && !confirm('Remplacer le panier actuel par ce ticket en attente ?')) return;
    const controller = new AbortController();
    productActionRequest.current = controller;
    try {
      const articles = await fetchPosArticlesById(tenantId, catalogSiteId, stockSiteId, h.cart.map(item => item.article_id), controller.signal);
      if (controller.signal.aborted) return;
      const byId = new Map(articles.map(article => [article.id, article]));
      setCart(h.cart.map(item => ({
        ...item, track_stock: byId.get(item.article_id)?.track_stock ?? item.track_stock,
        stock_available: byId.get(item.article_id)?.stock_available ?? 0,
      })));
      setCustomer(h.customer);
      setDiscount(h.discount);
      setHeldCarts(held => held.filter(x => x.id !== h.id));
      setHoldOpen(false);
      await supabase.from('held_carts').delete().eq('id', h.id);
    } catch {
      if (!controller.signal.aborted) error('Impossible de vérifier le stock du ticket en attente');
    } finally {
      if (productActionRequest.current === controller) productActionRequest.current = null;
    }
  };

  const deleteHeld = async (id: string) => {
    setHeldCarts(h => h.filter(x => x.id !== id));
    await supabase.from('held_carts').delete().eq('id', id);
  };

  // ─── Session open ─────────────────────────────────────────────────────────

  const refreshPosCashCtx = async () => {
    if (!currentSite) return;
    const { data, error: e } = await supabase.rpc('cash_pos_context', { p_site_id: currentSite.id });
    if (e || !data || typeof data !== 'object') { setPosCashCtxError(e?.message || 'Impossible de vérifier l’état des caisses'); return; }
    setPosCashCtx(data as PosCashContext);
    setPosCashCtxError('');
  };

  const openSessionSubmit = async () => {
    if (!tenant || !currentSite || !profile) return;
    if (permsPending) { error(permsPending); return; }
    if (!can('pos_open_session')) { error('Vous n\'avez pas la permission d\'ouvrir une session'); return; }
    if (!posCashCtx || posCashCtxError) { error(posCashCtxError || 'Vérification de la caisse en cours'); return; }
    if (posCashCtx?.multi_enabled) {
      if (!selectedRegisterId) { error('Choisissez une caisse avant de l’ouvrir'); return; }
      if (!openIdemRef.current.key || openIdemRef.current.registerId !== selectedRegisterId) {
        openIdemRef.current = { key: newIdempotencyKey(), registerId: selectedRegisterId };
      }
      setOpeningSubmitting(true);
      const { data, error: e } = await supabase.rpc('cash_session_open', {
        p_cash_register_id: selectedRegisterId,
        p_opening_amount: openingAmount,
        p_opening_note: openingNote,
        p_idempotency_key: openIdemRef.current.key,
      });
      setOpeningSubmitting(false);
      if (e || !data || typeof (data as any).id !== 'string') {
        error(e?.message || 'Ouverture de la caisse impossible');
        openIdemRef.current = { key: '', registerId: null };
        refreshPosCashCtx();
        return;
      }
      openIdemRef.current = { key: '', registerId: null };
      setSession(data as any); setScreen('pos'); setFundModalOpen(false);
      success((data as any).reused ? 'Votre session a été reprise' : 'Caisse ouverte');
      refreshPosCashCtx();
      return;
    }
    setOpeningSubmitting(true);
    const { data: existing, error: checkError } = await supabase.from('cash_sessions').select('*').eq('tenant_id', tenant.id).eq('site_id', currentSite.id).eq('status', 'open').order('opened_at', { ascending: false }).limit(1);
    if (checkError) { setOpeningSubmitting(false); error('Impossible de vérifier la session ouverte'); return; }
    if (existing && existing.length > 0) {
      setSession(existing[0]); setScreen('pos'); success('Session existante récupérée');
      setOpeningSubmitting(false);
      return;
    }
    const { data, error: e } = await supabase.from('cash_sessions').insert({
      tenant_id: tenant.id, site_id: currentSite.id, user_id: profile.id,
      opening_amount: openingAmount, opening_note: openingNote, status: 'open',
    }).select().single();
    setOpeningSubmitting(false);
    if (e) { error(e.message); return; }
    setSession(data); setScreen('pos'); success('Caisse ouverte');
  };

  const leaveSession = () => {
    setCart([]); setDiscount(0); setCustomer(null);
    onLeave?.();
  };

  // ─── Payment ──────────────────────────────────────────────────────────────

  const checkSalePrice = () => {
    if (!pricing.price) {
      error(pricing.error || 'Le montant à encaisser est en cours de calcul.');
      if (pricing.error) pricing.refresh();
      return false;
    }
    if (needsIpmReview) {
      error('La répartition d’une vente avec TVA entre le client et l’IPM doit être validée.');
      return false;
    }
    const webOrder = webOrderPricing.current;
    if (webOrder && pricing.price.vat > 0 && pricing.price.ttc !== webOrder.original && pricing.price.ttc !== webOrder.confirmed) {
      if (webOrder.paid) {
        error('Cette commande web a déjà été payée. Vérifiez son montant avant de la convertir en vente.');
        return false;
      }
      if (!confirm(`Commande web à ${formatVatAmount(webOrder.original)}. Total avec TVA : ${formatVatAmount(pricing.price.ttc)}. Le client confirme-t-il ce montant ?`)) return false;
      webOrder.confirmed = pricing.price.ttc;
    }
    return true;
  };

  const openPayment = () => {
    if (stockSourceLoading) return;
    if (!refData) { error('Modes de règlement en cours de chargement'); return; }
    if (cart.length === 0) { error('Panier vide'); return; }
    if (!session) { error('Ouvrez d\'abord la caisse'); return; }
    if (ipmLookupKey && !currentIpmLookup) { error('Vérification de la prise en charge IPM en cours.'); return; }
    if (currentIpmLookup?.failed) {
      setIpmLookupAttempt(attempt => attempt + 1);
      error('Impossible de vérifier la prise en charge IPM. Vérification relancée.');
      return;
    }
    if (!checkSalePrice()) return;
    // Pre-select Espèces (cash) as the default payment method
    const cashMethod = methods.find(m => /esp[èe]ces|cash|espèces/i.test(m.name) || m.code?.toLowerCase() === 'cash') || methods[0] || null;
    setPayments(cashMethod ? [{ payment_method_id: cashMethod.id, method_name: cashMethod.name, amount: Math.max(0, ipmPartClient), reference: '' }] : []);
    setPayOpen(true);
  };


  const loadIssuedSaleVat = async (saleId: string | null) => {
    if (!saleId) return null;
    const { data, error: failure } = await supabase.from('sales')
      .select('vat_net_amount, vat_amount').eq('id', saleId).single();
    if (failure) error('Vente enregistrée. Pour l’imprimer, ouvrez-la depuis le journal des ventes.');
    return data;
  };

  const validateCreditSale = async () => {
    if (!session || !currentSite || !checkSalePrice()) return;
    if (!customer) { error('Sélectionnez un client pour une vente à crédit'); return; }
    if (cart.length === 0) { error('Panier vide'); return; }
    if ((customer as any).credit_blocked) { error('Ventes à crédit bloquées pour ce client'); return; }
    const limit = Number((customer as any).credit_limit || 0);
    const currentBalance = Number((customer as any).balance || 0);
    if (limit > 0 && (currentBalance + total) > limit) {
      error(`Plafond crédit dépassé (${formatFCFA(limit)}). Solde actuel : ${formatFCFA(currentBalance)}`);
      return;
    }
    setPaying(true);
    const saleItems = cart.map((i, index) => ({
      ...(index === 0 ? { expected_ttc: total } : {}),
      article_id: i.article_id, name: i.name, quantity: i.quantity,
      unit_price: i.unit_price, discount: i.discount, purchase_cost: i.purchase_cost,
    }));
    const { data, error: e } = await supabase.rpc('create_credit_sale', {
      p_site_id: issueSiteId,
      p_cash_session_id: session.id,
      p_customer_id: customer.id,
      p_items: saleItems,
      p_discount: discount,
      p_note: '',
    });
    if (e) { setPaying(false); pricing.refresh(); error(e.message); return; }
    const saleNum = (data as any)?.sale_number || `VTE-${Date.now()}`;
    const creditSaleId = (data as any)?.sale_id || (data as any)?.id || null;
    if (creditSaleId && (docDeliveryDate || docReference || docWarranty || docRepresentative || docImei)) {
      const docHeader: Record<string, string | null> = {};
      if (docDeliveryDate) docHeader.delivery_date = docDeliveryDate;
      if (docReference) docHeader.reference = docReference;
      if (docWarranty) docHeader.warranty = docWarranty;
      if (docImei) docHeader.imei = docImei;
      if (docRepresentative) docHeader.representative = posRepLabel(docRepresentative) || docRepresentative;
      supabase.from('sales').update({ doc_header: docHeader }).eq('id', creditSaleId).then(() => {});
    }
    if (creditSaleId && docRepresentative) {
      const rep = posReps.find(r => r.id === docRepresentative) || null;
      if (rep) {
        const subtotal = cart.reduce((s, i) => s + i.quantity * i.unit_price - (i.discount || 0), 0);
        const net = Math.max(0, subtotal - (discount || 0));
        const margin = cart.reduce((s, i) => s + (i.unit_price - (i.purchase_cost || 0)) * i.quantity - (i.discount || 0), 0);
        const snapshot = computeRepCommission(rep, posRepSettings, { subtotal, net, margin });
        supabase.from('sales').update({ representative_id: rep.id, rep_commission: snapshot }).eq('id', creditSaleId).then(() => {});
      }
    }
    // Create IPM vente record if client is IPM beneficiary
    if (ipmBeneficiaire && ipmPartIpm > 0 && creditSaleId && tenant) {
      await supabase.from('ipm_ventes').insert({
        tenant_id: tenant.id,
        organisme_id: ipmBeneficiaire.organisme_id,
        beneficiaire_id: ipmBeneficiaire.id,
        convention_id: ipmBeneficiaire.convention_id || null,
        sale_id: creditSaleId,
        date_vente: new Date().toISOString().slice(0, 10),
        part_ipm: ipmPartIpm,
        part_client: ipmPartClient,
        montant_total: total,
        part_beneficiaire_payee: 0,
        statut: 'en_attente',
        numero_ordonnance: ipmDocuments.numero_ordonnance || null,
        medecin_prescripteur: ipmDocuments.medecin || null,
        numero_bon_pec: ipmDocuments.numero_bon || null,
      });
    }
    const vat = await loadIssuedSaleVat(creditSaleId);
    setPaying(false);
    if (vat) setLastSale({
      sale_number: saleNum, created_at: new Date().toISOString(),
      total, discount, items: [...cart], payments: [], customer, vat,
    });
    setPrintInvoice(false);
    success('Vente à crédit enregistrée');
    setCart([]); setDiscount(0); setCustomer(null); setPayments([]); setPayOpen(false); setMobileCartOpen(false);
    setDocDeliveryDate(''); setDocReference(''); setDocWarranty(''); setDocImei(''); setDocRepresentative('');
    load();
  };

  // ─── Customer payment (encaissement libre) ────────────────────────────────

  const openCustomerPayment = () => {
    if (!session) { error('Ouvrez d\'abord la caisse'); return; }
    setCustPayOpen(true);
  };

  const openMovement = () => {
    if (!session) { error('Ouvrez d\'abord la caisse'); return; }
    setMvOpen(true);
  };

  useEffect(() => {
    const handler = (e: Event) => {
      const target = (e as CustomEvent).detail?.target;
      if (target === 'directPos' && session) setScreen('pos');
      else if (target === 'openCashSession') setScreen('open-form');
      else if ((target === 'cashMovement' || target === 'newExpense') && session) {
        setScreen('pos');
        openMovement();
      }
    };
    window.addEventListener('waarwi:quickaction', handler);
    return () => window.removeEventListener('waarwi:quickaction', handler);
  }, [session]);


  const validateSale = async () => {
    if (!session || !currentSite || !tenant) return;
    if (discount > 0 && !can('apply_discounts')) { error('Vous n\'avez pas la permission d\'appliquer des remises'); return; }
    if (totalPaid < ipmPartClient && !customer) { error('Sélectionnez un client pour un paiement partiel'); return; }

    const stockMethod = (tenant as any)?.settings?.stock_method || 'none';

    // If lot mode, close payment modal and open lot picker for manual selection
    if (stockMethod === 'lot') {
      setPayOpen(false);
      setLotPickerOpen(true);
      return;
    }

    await executeSale(null);
  };

  const executeSale = async (lotSelections: ArticleLotSelection[] | null) => {
    if (!session || !currentSite || !checkSalePrice()) return;
    setLotPickerOpen(false);
    setPaying(true);
    const saleItems = cart.map((i, index) => ({
      ...(index === 0 ? { expected_ttc: total } : {}),
      article_id: i.article_id, name: i.name, quantity: i.quantity,
      unit_price: i.unit_price, discount: i.discount, purchase_cost: i.purchase_cost,
    }));
    const salePayments = payments.map(p => ({
      payment_method_id: p.payment_method_id, method_name: p.method_name,
      amount: p.amount, reference: p.reference,
    }));
    const stockMethod = (tenant as any)?.settings?.stock_method || 'none';
    const rpcName = stockMethod === 'lot' ? 'create_pos_sale_lot' : 'create_pos_sale';

    // Build lot assignments map for manual selection
    let lotAssignments: Record<string, { lot_id: string; quantity: number }[]> | null = null;
    if (lotSelections) {
      lotAssignments = {};
      for (const s of lotSelections) {
        const assigned = s.assignments.filter(a => a.quantity > 0).map(a => ({ lot_id: a.lot_id, quantity: a.quantity }));
        if (assigned.length > 0) lotAssignments[s.article_id] = assigned;
      }
    }

    const params: any = {
      p_site_id: saleSourceSiteId || currentSite.id,
      p_cash_session_id: session.id,
      p_customer_id: customer?.id || null,
      p_items: saleItems,
      p_payments: salePayments,
      p_discount: discount,
      p_note: '',
    };
    if (rpcName === 'create_pos_sale_lot' && lotAssignments && Object.keys(lotAssignments).length > 0) {
      params.p_lot_assignments = lotAssignments;
    }

    const { data, error: e } = await supabase.rpc(rpcName, params);
    if (e) { setPaying(false); pricing.refresh(); error(e.message); return; }
    const saleNum = (data as any)?.sale_number || `VTE-${Date.now()}`;
    const saleId = (data as any)?.sale_id || (data as any)?.id || null;

    // Save document header fields if any were filled
    if (saleId && (docDeliveryDate || docReference || docWarranty || docRepresentative || docImei)) {
      const docHeader: Record<string, string | null> = {};
      if (docDeliveryDate) docHeader.delivery_date = docDeliveryDate;
      if (docReference) docHeader.reference = docReference;
      if (docWarranty) docHeader.warranty = docWarranty;
      if (docImei) docHeader.imei = docImei;
      if (docRepresentative) docHeader.representative = posRepLabel(docRepresentative) || docRepresentative;
      supabase.from('sales').update({ doc_header: docHeader }).eq('id', saleId).then(() => {});
    }

    // Representative + commission snapshot (computed at validation only)
    if (saleId && docRepresentative) {
      const rep = posReps.find(r => r.id === docRepresentative) || null;
      if (rep) {
        const subtotal = cart.reduce((s, i) => s + i.quantity * i.unit_price - (i.discount || 0), 0);
        const net = Math.max(0, subtotal - (discount || 0));
        const margin = cart.reduce((s, i) => s + (i.unit_price - (i.purchase_cost || 0)) * i.quantity - (i.discount || 0), 0);
        const snapshot = computeRepCommission(rep, posRepSettings, { subtotal, net, margin });
        supabase.from('sales').update({ representative_id: rep.id, rep_commission: snapshot }).eq('id', saleId).then(() => {});
      }
    }

    const vat = await loadIssuedSaleVat(saleId);
    setPaying(false);
    const completedSale = {
      sale_number: saleNum, created_at: new Date().toISOString(),
      total, discount, items: [...cart], payments: [...payments], customer, vat: vat ?? undefined,
    };
    if (vat) setLastSale(completedSale);
    setPrintInvoice(false);
    // Auto-print if enabled
    if (vat && autoPrintTicket) {
      try { printSaleTicket(completedSale); } catch {}
    }
    if (vat && autoPrintInvoice) {
      try { printSaleInvoice(completedSale); } catch {}
    }
    // Link to web order if this sale originated from one
    const pendingWeb = (window as any).__pendingWebOrderId as string | undefined;
    if (pendingWeb && tenant && saleId) {
      await supabase.from('online_orders').update({
        status: 'livree', payment_status: 'paye', sale_id: saleId,
      }).eq('id', pendingWeb).eq('tenant_id', tenant.id);
      await supabase.rpc('log_online_order_status', {
        p_order_id: pendingWeb, p_old_status: 'prete', p_new_status: 'livree', p_note: `Transformée en vente ${saleNum}`,
      }).then(() => {}, () => {});
      (window as any).__pendingWebOrderId = undefined;
    }

    // Create IPM vente record if client is IPM beneficiary
    if (ipmBeneficiaire && ipmPartIpm > 0 && saleId && tenant) {
      await supabase.from('ipm_ventes').insert({
        tenant_id: tenant.id,
        organisme_id: ipmBeneficiaire.organisme_id,
        beneficiaire_id: ipmBeneficiaire.id,
        convention_id: ipmBeneficiaire.convention_id || null,
        sale_id: saleId,
        date_vente: new Date().toISOString().slice(0, 10),
        part_ipm: ipmPartIpm,
        part_client: ipmPartClient,
        montant_total: total,
        part_beneficiaire_payee: Math.min(totalPaid, ipmPartClient),
        statut: 'en_attente',
        numero_ordonnance: ipmDocuments.numero_ordonnance || null,
        medecin_prescripteur: ipmDocuments.medecin || null,
        numero_bon_pec: ipmDocuments.numero_bon || null,
      });
      // Update sale: mark as paid if client paid their part, include IPM coverage in paid amount
      if (totalPaid >= ipmPartClient) {
        await supabase.from('sales').update({ status: 'paid', paid: totalPaid + ipmPartIpm }).eq('id', saleId);
      }
    }
    success(`Vente enregistrée${ipmBeneficiaire && ipmPartIpm > 0 ? ` │ IPM: ${ipmBeneficiaire.ipm_organismes?.nom}` : ''}`);
    setCart([]); setDiscount(0); setCustomer(null); setPayments([]); setPayOpen(false); setMobileCartOpen(false);
    setDocDeliveryDate(''); setDocReference(''); setDocWarranty(''); setDocRepresentative('');
    setIpmDocuments({ numero_ordonnance: '', medecin: '', numero_bon: '' });
    load();
  };

  // ─── Return ticket ────────────────────────────────────────────────────────

  const openReturn = () => {
    if (!session) return;
    if (permsPending) { error(permsPending); return; }
    if (!can('pos_returns')) { error('Vous n\'avez pas la permission d\'effectuer des retours'); return; }
    setReturnOpen(true);
  };

  // ─── Session tickets ──────────────────────────────────────────────────────

  const openTickets = () => {
    if (!session) return;
    setTicketsOpen(true);
  };

  // ─── Web orders ───────────────────────────────────────────────────────────

  const loadWebOrders = useCallback(async () => {
    if (!tenant) return;
    setWebOrdersLoading(true);
    const webStoreId = currentSite ? (currentSite.is_warehouse ? currentSite.parent_site_id || null : currentSite.id) : null;
    let q = supabase
      .from('online_orders')
      .select('id, order_number, status, payment_status, delivery_mode, delivery_address, payment_mode, customer_name, customer_phone, customer_whatsapp, customer_note, subtotal, delivery_fee, total, created_at, sale_id')
      .eq('tenant_id', tenant.id)
      .in('status', ['nouvelle', 'confirmee', 'en_preparation', 'prete', 'livree']);
    if (webStoreId) q = q.eq('site_id', webStoreId);
    const { data } = await q.order('created_at', { ascending: false }).limit(200);
    setWebOrders((data || []) as WebOrder[]);
    setWebOrdersLoading(false);
  }, [tenant, currentSite]);

  // Fetch badge count on mount
  useEffect(() => { if (tenant) loadWebOrders(); }, [tenant, loadWebOrders]);

  const openWebOrders = () => {
    setWebOrdersOpen(true);
    setWebOrderDetail(null);
    setWebOrderItems([]);
    loadWebOrders();
  };

  const openWebOrderDetail = async (o: WebOrder) => {
    setWebOrderDetail(o);
    const { data } = await supabase
      .from('online_order_items')
      .select('id, article_id, article_name, internal_ref, quantity, unit_price, line_total')
      .eq('order_id', o.id);
    setWebOrderItems((data || []) as WebOrderItem[]);
  };

  const loadToCartFromWebOrder = async () => {
    if (!tenantId || !stockSiteId || !webOrderDetail || webOrderItems.length === 0 || stockSourceLoading || productActionRequest.current) return;
    if (cart.length > 0 && !confirm('Remplacer le panier actuel par cette commande web ?')) return;
    const controller = new AbortController();
    productActionRequest.current = controller;
    setTransforming(true);
    try {
      const ids = webOrderItems.flatMap(item => item.article_id ? [item.article_id] : []);
      const articles = await fetchPosArticlesById(tenantId, catalogSiteId, stockSiteId, ids, controller.signal);
      if (controller.signal.aborted) return;
      const newCart: CartItem[] = [];
      const missing: string[] = [];
      for (const it of webOrderItems) {
        const a = articles.find(x => x.id === it.article_id);
        if (!a) { missing.push(it.article_name); continue; }
        const allowNeg = !!(currentSite as any)?.allow_negative_stock;
        if (!allowNeg && tracksStock(a) && a.stock_available < it.quantity) {
          error(`Stock insuffisant pour "${a.name}" (${a.stock_available} dispo / ${it.quantity} requis)`);
          return;
        }
        newCart.push({
          article_id: a.id, name: a.name, internal_ref: a.internal_ref, oem_ref: a.oem_ref,
          quantity: it.quantity, unit_price: Number(it.unit_price), discount: 0,
          stock_available: a.stock_available, purchase_cost: a.purchase_price, track_stock: a.track_stock, ipm_eligible: a.ipm_eligible,
        });
      }
      if (missing.length > 0) { error(`Articles introuvables: ${missing.join(', ')}`); return; }
      webOrderPricing.current = {
        original: Number(webOrderDetail.subtotal), confirmed: null, paid: webOrderDetail.payment_status === 'paye',
      };
      setCart(newCart);
      setDiscount(0);
      setCustomer(null);
      setWebOrdersOpen(false);
      setMobileCartOpen(true);
      success(`Commande ${webOrderDetail.order_number} chargée. Validez le paiement pour finaliser.`);
      // Remember pending web order id for post-sale linking
      (window as any).__pendingWebOrderId = webOrderDetail.id;
    } catch {
      if (!controller.signal.aborted) error('Impossible de vérifier les articles de cette commande');
    } finally {
      if (productActionRequest.current === controller) productActionRequest.current = null;
      setTransforming(false);
    }
  };

  const markWebOrderDelivered = async (o: WebOrder) => {
    if (!tenant) return;
    if (!o.sale_id) { error('Commande non transformée en vente'); return; }
    const { error: e } = await supabase
      .from('online_orders')
      .update({ status: 'livree', payment_status: 'paye' })
      .eq('id', o.id).eq('tenant_id', tenant.id);
    if (e) { error(e.message); return; }
    await supabase.rpc('log_online_order_status', {
      p_order_id: o.id, p_old_status: o.status, p_new_status: 'livree', p_note: 'Livrée depuis caisse',
    }).then(() => {}, () => {});
    success('Commande marquée comme livrée');
    loadWebOrders();
  };

  const cancelWebOrder = async (o: WebOrder) => {
    if (!tenant) return;
    if (!confirm(`Annuler la commande ${o.order_number} ?`)) return;
    const { error: e } = await supabase
      .from('online_orders')
      .update({ status: 'annulee' })
      .eq('id', o.id).eq('tenant_id', tenant.id);
    if (e) { error(e.message); return; }
    await supabase.rpc('log_online_order_status', {
      p_order_id: o.id, p_old_status: o.status, p_new_status: 'annulee', p_note: 'Annulée depuis caisse',
    }).then(() => {}, () => {});
    success('Commande annulée');
    loadWebOrders();
    setWebOrderDetail(null);
  };

  const webOrdersFiltered = useMemo(() => {
    return webOrders.filter(o => {
      if (webOrdersFilter === 'all') return true;
      if (webOrdersFilter === 'a_transformer') return !o.sale_id && o.status !== 'annulee' && o.status !== 'livree';
      if (webOrdersFilter === 'livraison') return o.delivery_mode === 'livraison' && o.status !== 'annulee';
      if (webOrdersFilter === 'attente_paiement') return o.payment_status !== 'paye' && o.status !== 'annulee';
      return true;
    });
  }, [webOrders, webOrdersFilter]);

  const webOrdersCounts = useMemo(() => ({
    a_transformer: webOrders.filter(o => !o.sale_id && o.status !== 'annulee' && o.status !== 'livree').length,
    livraison: webOrders.filter(o => o.delivery_mode === 'livraison' && o.status !== 'annulee').length,
    attente_paiement: webOrders.filter(o => o.payment_status !== 'paye' && o.status !== 'annulee').length,
  }), [webOrders]);

  // ─── Stats ────────────────────────────────────────────────────────────────

  const openStats = () => {
    if (!session || !tenant) return;
    setStatsOpen(true);
  };

  // ─── Close workflow ──────────────────────────────

  const openCloseWorkflow = () => {
    if (!session || !tenant) return;
    if (permsPending) { error(permsPending); return; }
    if (!can('pos_close_session')) { error('Vous n\'avez pas la permission de cloturer la session'); return; }
    if (heldCarts.length > 0) {
      error(`Impossible de clôturer : ${heldCarts.length} ticket${heldCarts.length > 1 ? 's' : ''} en attente. Validez ou annulez-les d'abord.`);
      return;
    }
    setCloseOpen(true);
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  if (loadingData) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-brand-700" /></div>;
  }

  if (!currentSite) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center max-w-sm">
          <div className="w-12 h-12 rounded-md bg-neutral-100 flex items-center justify-center mx-auto mb-3">
            <MapPin className="w-6 h-6 text-neutral-400" />
          </div>
          <h2 className="text-sm font-bold text-neutral-900 mb-1">Aucun point de vente</h2>
          <p className="text-xs text-neutral-500">Aucun point de vente n'est configuré pour votre compte. Contactez un administrateur pour qu'il vous en assigne un.</p>
        </div>
      </div>
    );
  }

  // Screen: open form (no active session) — minimal full-screen view
  const multiCash = !!posCashCtx?.multi_enabled;
  const multiRegisters = posCashCtx?.registers || [];
  const multiNotice = posCashCtxError
    || (multiCash && posCashCtx?.can_open === false ? 'Vous n’avez pas l’autorisation d’ouvrir une caisse. Contactez votre administrateur.' : '');
  const canSupervise = multiCash && !!posCashCtx?.is_elevated;
  const registerSlot = (multiCash || posCashCtxError) ? (
    <>
      <PosRegisterPicker
        registers={multiRegisters}
        selectedId={selectedRegisterId}
        onSelect={setSelectedRegisterId}
        otherSession={posCashCtx?.other_session || null}
        notice={multiNotice}
      />
      {posCashCtxError && (
        <button type="button" onClick={() => { setLoadingData(true); loadCashContext(); }} className="w-full mt-2 py-2 text-xs font-medium underline">Réessayer</button>
      )}
      {canSupervise && (
        <button type="button" onClick={() => setSupervising(true)} className="neo-cash-text-button w-full mt-2 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-neutral-700 hover:text-black hover:underline underline-offset-4 transition-colors">
          <Eye className="w-3.5 h-3.5" />Supervision
        </button>
      )}
    </>
  ) : undefined;
  if (supervising && tenant) {
    return <CashSupervision tenantId={tenant.id} methods={methods} customers={customers}
      onExit={() => { setSupervising(false); load(); }} />;
  }
  const openDisabled = !posCashCtx || !!posCashCtxError || (multiCash && (
    !!multiNotice || !!posCashCtx?.other_session || !selectedRegisterId
    || multiRegisters.find(r => r.id === selectedRegisterId)?.status === 'busy'
    || !!multiRegisters.find(r => r.id === selectedRegisterId)?.locked
  ));
  if (screen === 'open-form' && !menuOpen) {
    return <POSLandingOpenMinimal
      tenantName={currentSite?.logo_url ? currentSite.name : tenant?.name}
      tenantLogo={currentSite?.logo_url || tenant?.logo_url}
      fundModalOpen={fundModalOpen}
      setFundModalOpen={setFundModalOpen}
      openingAmount={openingAmount}
      setOpeningAmount={setOpeningAmount}
      openingSubmitting={openingSubmitting}
      openSessionSubmit={openSessionSubmit}
      siteName={currentSite?.name}
      cashierName={cashierName}
      onMenu={() => setMenuOpen(true)}
      registerSlot={registerSlot}
      openDisabled={openDisabled}
    />;
  }

  // Screen: open form — inline (after Menu click, sidebar visible)
  if (screen === 'open-form' && menuOpen) {
    return (
      <div className="flex-1 overflow-y-auto lg:overflow-y-auto">
        <PageContainer className="max-sm:px-1.5 pt-2 sm:pt-4 lg:pt-6 pb-2 lg:pb-8">
          <POSLandingOpenInline
            tenantName={currentSite?.logo_url ? currentSite.name : tenant?.name}
            tenantLogo={currentSite?.logo_url || tenant?.logo_url}
            fundModalOpen={fundModalOpen}
            setFundModalOpen={setFundModalOpen}
            openingAmount={openingAmount}
            setOpeningAmount={setOpeningAmount}
            openingSubmitting={openingSubmitting}
            openSessionSubmit={openSessionSubmit}
            siteName={currentSite?.name}
            cashierName={cashierName}
            onBack={() => setMenuOpen(false)}
            registerSlot={registerSlot}
            openDisabled={openDisabled}
          />
        </PageContainer>
      </div>
    );
  }

  // Screen: resume (active session found — opened by someone else or after "Quitter")
  const isResumeScreen = screen === 'resume' && !!session;

  const selectedLine = cart.find(i => i.article_id === selectedLineId) || null;
  const vatPrice = pricing.price?.enabled ? pricing.price : undefined;
  const subtotalLabel = vatPrice ? 'Sous-total HT' : 'Sous-total';
  const subtotalAmount = vatPrice ? formatVatAmount(vatPrice.subtotal) : formatFCFA(subtotal);
  const totalLabel = vatPrice ? 'Total TTC' : 'Total';
  const totalAmount = vatPrice ? formatVatAmount(vatPrice.ttc) : formatFCFA(total);
  const vatBreakdown = vatPrice && (
    <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-[0.6875rem] text-[var(--w-text-sec)]">
      <span>Total HT <strong className="num whitespace-nowrap">{formatVatAmount(vatPrice.ht)}</strong></span>
      <span>TVA <span className="num whitespace-nowrap">{formatVatAmount(vatPrice.vat)}</span></span>
    </div>
  );

  // ─── Main POS screen ──────────────────────────────────────────────────────

  const CartPanel = (
    <div className="neo-pos-cart flex flex-col h-full bg-[var(--w-surface)]">
      {/* Header — single compact line: Panier | count | customer | add | held | clear */}
      <div className="neo-pos-cart-tools px-3 py-1.5 border-b border-[var(--w-separator)] bg-[var(--w-surface)]">
        <div className="neo-pos-cart-tools-row flex items-center gap-1.5">
          <div className="neo-pos-customer-select flex-1 min-w-0">
            <SearchableSelect
              options={[{ value: '', label: 'Client comptoir' }, ...customers.map(c => ({ value: c.id, label: c.name, sublabel: (c as any).phone || undefined }))]}
              value={customer?.id || ''}
              onChange={v => setCustomer(customers.find(c => c.id === v) || null)}
              placeholder="Client comptoir"
              disabled={customersStatus === 'loading'}
              maxResults={50}
            />
          </div>
          <button onClick={() => { setQuickCustomerName(''); setQuickCustomerOpen(true); }} className="shrink-0 p-1.5 rounded-md text-neutral-900 hover:bg-[var(--w-hover)] transition-all active:scale-95" title="Créer un client">
            <UserPlus className="w-3.5 h-3.5" />
          </button>
          {heldCarts.length > 0 && (
            <button onClick={() => setHoldOpen(true)} className="relative shrink-0 p-1.5 rounded-md hover:bg-amber-50 text-amber-600 transition-colors" title="Tickets en attente">
              <List className="w-3.5 h-3.5" />
              <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 text-[0.5625rem] rounded-full neo-pos-count neo-pos-count-warning flex items-center justify-center font-bold">{heldCarts.length}</span>
            </button>
          )}
          {cart.length > 0 && (
            <button onClick={() => setCart([])} className="neo-pos-cart-clear shrink-0 p-1.5 rounded-md hover:bg-red-50 text-red-400 transition-colors" title="Vider les articles du panier" aria-label="Vider les articles du panier">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {customersStatus === 'error' && (
          <button type="button" className="mt-1 text-xs underline" onClick={() => { setCustomersStatus('loading'); refreshCustomers(value => value + 1); }}>
            Clients indisponibles │ Réessayer
          </button>
        )}
        {customer && (() => {
          const limit = Number((customer as any).credit_limit || 0);
          const balance = Number((customer as any).balance || 0);
          const blocked = (customer as any).credit_blocked;
          if (blocked) return <div className="mt-1 flex items-center gap-1 text-[0.625rem] font-semibold text-red-600"><AlertTriangle className="w-3 h-3" />Crédit bloqué</div>;
          if (limit > 0) {
            const usage = Math.round((balance / limit) * 100);
            const isOver = balance >= limit;
            const isNear = usage >= 80;
            if (isOver || isNear) return <div className={`mt-1 flex items-center gap-1 text-[0.625rem] font-semibold ${isOver ? 'text-red-600' : 'text-amber-600'}`}><AlertTriangle className="w-3 h-3" />{isOver ? 'Plafond atteint' : `Crédit à ${usage}%`} ({formatFCFA(balance)}/{formatFCFA(limit)})</div>;
          }
          return null;
        })()}
      </div>

      {/* Cart lines */}
      <div className="neo-pos-cart-lines flex-1 overflow-y-auto">
        {cart.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-neutral-400 p-6">
            <ShoppingCart className="w-8 h-8 opacity-30" />
            <p className="text-xs font-medium text-neutral-400">Panier vide</p>
            {heldCarts.length > 0 && (
              <button onClick={() => setHoldOpen(true)} className="mt-1 chip text-amber-700 bg-amber-50 border-amber-200 hover:bg-amber-100 text-[0.6875rem]">
                <List className="w-3 h-3" />
                {heldCarts.length} ticket{heldCarts.length > 1 ? 's' : ''} en attente
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {cart.map(i => (
              <div key={i.article_id} onClick={() => setSelectedLineId(i.article_id)} className="neo-pos-cart-line group px-3 py-1.5 cursor-pointer" data-selected={selectedLineId === i.article_id}>
                <button type="button" onClick={() => setSelectedLineId(i.article_id)} aria-pressed={selectedLineId === i.article_id} className="neo-pos-cart-line-select block w-full min-w-0 text-start">
                  <span className="block text-[0.6875rem] font-semibold text-neutral-900 leading-snug">{i.name}</span>
                  {i.tier_name && <span className="block text-[0.5625rem] font-medium text-brand-600 leading-tight">{i.tier_name}</span>}
                </button>
                <div className="neo-pos-cart-line-values flex items-center gap-2 mt-1">
                  <QtyInput value={i.quantity} onValueChange={n => setQty(i.article_id, n)} onBlur={() => finalizeQty(i.article_id)} onClick={e => e.stopPropagation()} className="w-12 bg-transparent border-b border-neutral-200 focus:border-neutral-900 text-[0.625rem] text-center font-bold num outline-none pb-0.5 shrink-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" title="Quantité" />
                  <span className="text-[0.625rem] text-neutral-400">x</span>
                  <input type="number" inputMode="decimal" value={i.unit_price || ''} onChange={e => setPrice(i.article_id, e.target.value)} onBlur={() => finalizePrice(i.article_id)} onClick={e => e.stopPropagation()} className="w-16 bg-transparent border-b border-neutral-200 focus:border-neutral-900 text-[0.625rem] text-right num outline-none pb-0.5 shrink-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" title="Prix unitaire" />
                  <span className="text-[0.625rem] text-neutral-400">=</span>
                  <div className="text-[0.6875rem] font-bold text-neutral-900 num whitespace-nowrap ml-auto">{formatFCFA(i.quantity * i.unit_price - i.discount)}</div>
                </div>
                <button type="button" onClick={(e) => { e.stopPropagation(); removeLine(i.article_id); }} aria-label={`Retirer ${i.name}`} className="neo-pos-cart-line-remove grid place-items-center rounded p-0.5 text-red-400 hover:bg-red-50">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer totals + pay button — mobile */}
      <div className="neo-pos-cart-summary neo-pos-cart-summary-mobile lg:hidden border-t border-[var(--w-separator)] px-3 pt-2 pb-3 bg-[var(--w-surface)] pb-safe space-y-1.5">
        <div className="flex items-center justify-between text-[0.6875rem]">
          <span className="text-neutral-500">{subtotalLabel}</span>
          <span className="font-semibold text-neutral-800 num">{subtotalAmount}</span>
        </div>
        {can('apply_discounts') && (
          <div className="flex items-center justify-between text-[0.6875rem] gap-2">
            <span className="text-neutral-500 shrink-0">Remise</span>
            <input type="number" inputMode="decimal" aria-label="Remise globale" value={discount || ''} onChange={e => setDiscount(Math.max(0, Number(e.target.value)))} className="neo-pos-cart-global-discount bg-transparent border-b border-neutral-200 focus:border-neutral-900 text-[0.6875rem] text-right num w-24 outline-none pb-0.5 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" placeholder="0" />
          </div>
        )}
        {vatBreakdown}
        {ipmBeneficiaire && total > 0 && (
          <div className="px-2 py-1.5 bg-neutral-100 border border-neutral-200 rounded-lg text-[0.625rem] space-y-1">
            <div className="flex items-center gap-2">
              <Shield className="w-3.5 h-3.5 text-neutral-700 shrink-0" />
              <div className="flex-1 min-w-0">
                <span className="font-bold text-neutral-900">IPM {ipmBeneficiaire.ipm_organismes?.nom}</span>
                <span className="text-neutral-700 ml-1">({ipmTaux}%{ipmModeCalcul === 'articles_eligibles' ? ' sur articles eligibles' : ipmModeCalcul === 'ligne_par_ligne' ? ' ligne/ligne' : ''})</span>
              </div>
              <div className="text-right shrink-0 leading-tight">
                <div className="text-neutral-700">IPM: <span className="font-bold">{formatFCFA(ipmPartIpm)}</span></div>
                <div className="text-neutral-900 font-bold">Client: {formatFCFA(ipmPartClient)}</div>
              </div>
            </div>
            {ipmModeCalcul === 'articles_eligibles' && cart.some(i => i.ipm_eligible === false) && (
              <div className="text-[0.5625rem] text-amber-700 bg-amber-50 px-2 py-1 rounded">
                {cart.filter(i => i.ipm_eligible === false).length} article(s) non eligible(s) IPM, exclu(s) du calcul
              </div>
            )}
          </div>
        )}
        <div className="flex items-center justify-between pt-1.5 border-t border-neutral-200">
          <span className="text-[0.625rem] font-bold uppercase tracking-wider text-neutral-400">{totalLabel}</span>
          <div className="text-2xl font-bold text-neutral-900 num leading-none">{totalAmount}</div>
        </div>
        <button onClick={openPayment} disabled={cart.length === 0}
          className="neo-pos-pay btn-icon-primary w-full h-10 rounded-md disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none mt-1 gap-2">
          <CreditCard className="w-5 h-5" />
          {cart.length > 0 && <span className="text-sm font-bold tracking-wide">PAIEMENT</span>}
        </button>
      </div>

      {/* Encaissement sur ordinateur */}
      {cart.length > 0 && (
        <div className="neo-pos-cart-checkout hidden flex-col flex-shrink-0 border-t border-[var(--w-separator)] bg-[var(--w-surface)] lg:flex">
          <PosNumpad
            key={selectedLine?.article_id}
            target={{
              qty: selectedLine?.quantity || 1,
              price: selectedLine?.unit_price || 0,
              discount: selectedLine?.discount || 0,
            }}
            onCommit={commitNumpad}
            canDiscount={can('apply_discounts')}
          />
          <section aria-label="Encaissement" className="neo-pos-cart-summary neo-pos-cart-summary-desktop border-t border-[var(--w-separator)]">
            <div className="neo-pos-cart-summary-header text-[0.6875rem]">
              <span className="text-neutral-500">Panier {cart.length} ligne{cart.length !== 1 ? 's' : ''}</span>
              <div className="flex flex-wrap items-baseline justify-end gap-x-2">
                <span className="text-neutral-500">{subtotalLabel}</span>
                <span className="font-semibold text-neutral-800 num">{subtotalAmount}</span>
              </div>
            </div>
            {can('apply_discounts') && (
              <div className="flex items-center justify-between text-[0.6875rem] gap-2">
                <span className="text-neutral-500 shrink-0">Remise globale</span>
                <input type="number" aria-label="Remise globale" value={discount || ''} onChange={e => setDiscount(Math.max(0, Number(e.target.value)))} className="neo-pos-cart-global-discount bg-transparent border-b border-neutral-200 focus:border-neutral-900 text-[0.6875rem] text-right num w-24 outline-none pb-0.5 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" placeholder="0" />
              </div>
            )}
            {vatBreakdown}
            {ipmBeneficiaire && total > 0 && (
              <div className="px-2 py-1.5 bg-neutral-100 border border-neutral-200 rounded-lg text-[0.625rem] space-y-1">
                <div className="flex items-center gap-2">
                  <Shield className="w-3.5 h-3.5 text-neutral-700 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <span className="font-bold text-neutral-900">IPM {ipmBeneficiaire.ipm_organismes?.nom}</span>
                    <span className="text-neutral-700 ml-1">({ipmTaux}%{ipmModeCalcul === 'articles_eligibles' ? ' sur articles eligibles' : ipmModeCalcul === 'ligne_par_ligne' ? ' ligne/ligne' : ''})</span>
                  </div>
                  <div className="text-right shrink-0 leading-tight">
                    <div className="text-neutral-700">IPM: <span className="font-bold">{formatFCFA(ipmPartIpm)}</span></div>
                    <div className="text-neutral-900 font-bold">Client: {formatFCFA(ipmPartClient)}</div>
                  </div>
                </div>
                {ipmModeCalcul === 'articles_eligibles' && cart.some(i => i.ipm_eligible === false) && (
                  <div className="text-[0.5625rem] text-amber-700 bg-amber-50 px-2 py-1 rounded">
                    {cart.filter(i => i.ipm_eligible === false).length} article(s) non eligible(s) IPM, exclu(s) du calcul
                  </div>
                )}
              </div>
            )}
            <div className="neo-pos-cart-summary-payment flex flex-wrap items-center justify-between border-t border-[var(--w-separator)]">
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-[var(--w-text)]">{totalLabel}</span>
                <span className="num whitespace-nowrap text-xl font-bold leading-tight text-[var(--w-text)]">{totalAmount}</span>
              </div>
              <button type="button" onClick={openPayment} disabled={stockSourceLoading} className="neo-pos-pay btn-primary min-h-11 text-sm">
                <CreditCard aria-hidden="true" className="h-4 w-4" />
                Encaisser la vente
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );

  const activeRegisterHeader = multiCash && (session?.register_code || session?.register_name) && (
    <div className="neo-pos-register-heading">
      <div className="text-[0.6875rem] text-[var(--w-text-muted)]">Caisse active</div>
      <div className="break-words text-sm font-semibold text-[var(--w-text)]">
        {registerText(session.register_code, session.register_name)}
      </div>
    </div>
  );
  const stockSourceName = depotAllOptions.find(o => o.id === saleSourceSiteId)?.name || currentSite?.name || 'Stock';
  const activeCategoryName = categories.find(c => c.id === categoryId)?.name;

  return (
    <>
    {isResumeScreen && session ? (
      <div className="flex-1 overflow-y-auto lg:overflow-y-auto">
        <PageContainer className="max-sm:px-1.5 pt-2 sm:pt-4 lg:pt-6 pb-2 lg:pb-8">
          <POSLandingResume
            session={session}
            currentSite={currentSite}
            onResume={() => setScreen('pos')}
            tenantId={tenant?.id}
            onSeeAll={onNavigate ? () => onNavigate('cash_history') : undefined}
            cashierName={cashierName}
            tenantName={tenant?.name}
            onSwitchSite={() => setSitePickerOpen(true)}
            siteCount={sites.length}
            actions={{
              onStats: openStats,
              onTickets: openTickets,
              onReturn: openReturn,
              onCustomerPayment: openCustomerPayment,
              onMovement: openMovement,
              onWebOrders: openWebOrders,
              canWebOrders: hasModule('online_orders'),
              canViewSummary: can('pos_view_session_summary'),
              onClose: openCloseWorkflow,
              canReturn: can('pos_returns'),
              canMovement: can('pos_cash_movement'),
              canClose: can('pos_close_session'),
              webOrdersBadge: webOrdersCounts.a_transformer,
              sessionOpen: session.status === 'open',
            }}
          />
        </PageContainer>
      </div>
    ) : (
    <>
    <div className="flex-1 flex flex-col overflow-hidden w-full min-h-0" style={{ height: 'calc(100dvh - 56px - env(safe-area-inset-top))' }}>
      {/* ── Unified command bar ─────────────────────────────────────── */}
      <div className="pos-command-bar shrink-0 relative z-20">
        {/* ═══ DESKTOP ═══ */}
        <div className="pos-toolbar-desktop hidden min-h-[52px] flex-wrap items-center gap-x-3 gap-y-1.5 px-2 py-2 lg:flex">
          <div role="group" aria-label="Recherche et filtres du catalogue" className="flex flex-auto flex-wrap items-center gap-1.5">
            <div className="waarwi-pos-search-slot relative h-[34px] min-w-44 flex-1">
              <div className="pos-search flex items-center gap-2 px-2.5" data-desktop-search>
                <Search className="w-4 h-4 text-[var(--w-text-muted)] shrink-0" />
                <PageSearchInput
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Rechercher…"
                  className="flex-1 min-w-0 w-0 bg-transparent text-sm text-[var(--w-text)] focus:outline-none placeholder:text-[var(--neo-muted)]"
                  autoFocus={desktopAutoFocus}
                />
                {search && (
                  <button onClick={() => setSearch('')} className="shrink-0 p-1 text-[var(--w-text-muted)] hover:text-[var(--w-text)] transition-colors">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            {/* Source depot */}
            {depotAllOptions.length > 1 && (
              <div className="relative shrink-0">
                <button onClick={() => setDesktopDepotOpen(v => !v)} className="chip pos-toolbar-depot" title={stockSourceName} aria-label={`Dépôt source : ${stockSourceName}`} aria-expanded={desktopDepotOpen} disabled={stockSourceLoading}>
                  {stockSourceLoading && <Loader2 className="w-3 h-3 shrink-0 animate-spin" />}
                  <span className="min-w-0 truncate">Dépôt : {stockSourceName}</span>
                  <ChevronDown className={`w-3 h-3 shrink-0 transition-transform ${desktopDepotOpen ? 'rotate-180' : ''}`} />
                </button>
                {desktopDepotOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setDesktopDepotOpen(false)} />
                    <div className="neo-pos-popover absolute left-0 top-full z-[9999]">
                      {depotAllOptions.map(o => (
                        <button key={o.id} onClick={() => handleStockSourceChange(o.id)} className="pos-pop-item text-left" aria-pressed={o.id === saleSourceSiteId}>
                          {o.id === saleSourceSiteId && <Check className="w-4 h-4 shrink-0" />}
                          <span className="min-w-0 [overflow-wrap:anywhere]">{o.name}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
            <div className="relative flex shrink-0 items-center">
              <button onClick={() => setCategoryPickerOpen(true)} className={`chip ${categoryId ? 'pr-7' : ''}`} title={activeCategoryName || 'Catégorie'} aria-expanded={categoryPickerOpen} aria-pressed={!!categoryId}>
                <Tag className="w-3.5 h-3.5" />
                <span className="pos-toolbar-label max-w-[100px] truncate">{activeCategoryName || 'Catégorie'}</span>
              </button>
              {categoryId && (
                <button type="button" onClick={() => setCategoryId('')} className="absolute right-0.5 flex h-7 w-6 items-center justify-center rounded text-[var(--w-text-sec)] hover:text-[var(--w-text)]" aria-label="Effacer le filtre de catégorie">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {/* Top / Alpha */}
            <button onClick={() => setSortMode(m => m === 'top' ? 'alpha' : 'top')} className="chip" title={sortMode === 'top' ? 'Top ventes' : 'A→Z'}>
              {sortMode === 'top' ? <TrendingUp className="w-3.5 h-3.5" /> : <ArrowDownAZ className="w-3.5 h-3.5" />}
              <span className="pos-toolbar-label">{sortMode === 'top' ? 'Top' : 'A→Z'}</span>
            </button>
            {/* Grid / List */}
            <button onClick={() => setArticleView(v => v === 'grid' ? 'list' : 'grid')} className="chip" title={articleView === 'grid' ? 'Liste' : 'Grille'}>
              {articleView === 'grid' ? <List className="w-3.5 h-3.5" /> : <LayoutGrid className="w-3.5 h-3.5" />}
              <span className="pos-toolbar-label">{articleView === 'grid' ? 'Liste' : 'Grille'}</span>
            </button>
            {desktop && articleView === 'grid' && (
              <SearchableSelect options={cardZoomOptions} value={cardZoom} onChange={changeCardZoom}
                ariaLabel="Zoom des cartes produits" className="neo-pos-card-zoom shrink-0"
                searchable={false} clearable={false} />
            )}
            {autoMode && (
              <button onClick={() => setVehiclePickerOpen(true)} className="chip pos-toolbar-vehicle" title="Par véhicule">
                <Car className="w-3.5 h-3.5 text-brand-700" /><span className="pos-toolbar-label">Véhicule</span>
              </button>
            )}
          </div>
          <div role="group" aria-label="Actions de caisse" className="flex shrink-0 items-center gap-1.5 border-l border-[var(--w-separator)] pl-3">
            <button onClick={openTickets} className="chip" data-label="Tickets" aria-label="Tickets"><List className="w-3.5 h-3.5" /><span className="pos-toolbar-label">Tickets</span></button>
            {can('pos_returns') && <button onClick={openReturn} className="chip" data-label="Retour" aria-label="Retour"><RotateCcw className="w-3.5 h-3.5" /><span className="pos-toolbar-label">Retour</span></button>}
            {can('pos_cash_movement') && <button onClick={openMovement} className="chip" data-label="Mouvement" aria-label="Mouvement"><ArrowDownRight className="w-3.5 h-3.5" /><span className="pos-toolbar-label">Mouv.</span></button>}
            <button onClick={holdCart} className="chip" data-label="Pause" aria-label="Pause"><Pause className="w-3.5 h-3.5" /><span className="pos-toolbar-label">Pause</span></button>
            {/* Session popover button */}
            <div className="relative">
              <button
                onClick={() => setSessionPopOpen(v => !v)}
                className="chip"
                aria-expanded={sessionPopOpen}
                aria-label="Session"
                data-label={sessionPopOpen ? undefined : 'Session'}
              >
                <span>Session</span>
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${sessionPopOpen ? 'rotate-180' : ''}`} />
              </button>
              {sessionPopOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setSessionPopOpen(false)} />
                  <div className="neo-pos-popover absolute right-0 top-full z-50">
                    {activeRegisterHeader}
                    {can('pos_view_session_stats') && <button onClick={() => { setSessionPopOpen(false); openStats(); }} className="pos-pop-item"><BarChart2 className="w-4 h-4" />Stats</button>}
                    <button onClick={() => { setSessionPopOpen(false); openCustomerPayment(); }} className="pos-pop-item"><Wallet className="w-4 h-4" />Encaisser un client</button>
                    {hasModule('online_orders') && <button onClick={() => { setSessionPopOpen(false); openWebOrders(); }} className="pos-pop-item relative"><Globe className="w-4 h-4" />Commandes en ligne{webOrdersCounts.a_transformer > 0 && <span className="ml-auto min-w-[18px] h-[18px] px-1 text-[0.5625rem] rounded-full neo-pos-count neo-pos-count-danger flex items-center justify-center font-bold">{webOrdersCounts.a_transformer}</span>}</button>}
                    <div className="neo-pos-menu-divider" />
                    <button onClick={() => { setSessionPopOpen(false); leaveSession(); }} className="pos-pop-item"><LogOut className="w-4 h-4" />Quitter</button>
                    {multiCash && posCashCtx?.is_elevated && <button onClick={() => { setSessionPopOpen(false); setSupervising(true); }} className="pos-pop-item"><Eye className="w-4 h-4" />Supervision</button>}
                    {can('pos_close_session') && <button onClick={() => { setSessionPopOpen(false); openCloseWorkflow(); }} className="pos-pop-item"><Lock className="w-4 h-4" />Clôturer</button>}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ═══ MOBILE ═══ */}
        <div className="lg:hidden">
          {/* Line 1: search + filter + actions */}
          <div className="neo-pos-mobile-toolbar flex min-h-[52px] items-center gap-1.5 px-2 py-1">
            <div className="neo-pos-mobile-search flex items-center gap-1.5 flex-1 min-w-0 h-9">
              <Search className="w-4 h-4 text-[var(--w-text-muted)] shrink-0" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Rechercher…"
                className="flex-1 min-w-0 w-0 bg-transparent text-sm text-[var(--w-text)] focus:outline-none placeholder:text-[var(--neo-muted)]"
              />
              {search && (
                <button onClick={() => setSearch('')} className="shrink-0 p-1 text-[var(--w-text-muted)] hover:text-[var(--w-text)] transition-colors">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <span className="num shrink-0 text-[0.625rem] text-[var(--w-text-muted)]">{filtered.length} art.</span>
            <button onClick={() => setCategoryPickerOpen(true)} className="pos-touch-control shrink-0" aria-expanded={categoryPickerOpen} aria-pressed={!!categoryId} title="Catégorie">
              <Tag className="h-5 w-5" />
            </button>
            <button onClick={() => setMobileActionsOpen(true)} className="pos-touch-control relative shrink-0" aria-expanded={mobileActionsOpen} aria-label="Actions de caisse" title="Actions">
              <MoreHorizontal className="h-5 w-5" />
              {webOrdersCounts.a_transformer > 0 && <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full neo-pos-count neo-pos-count-danger" />}
            </button>
          </div>
          {/* Mobile catalogue filters */}
          <div role="group" aria-label="Filtres du catalogue" className="neo-pos-mobile-filters flex flex-col border-t border-[var(--w-separator)] px-2 py-1">
            <div className="neo-pos-mobile-filter-row flex items-center justify-end">
              {depotAllOptions.length > 1 && (
                <div className="relative min-w-0 flex-1">
                  <button ref={mobileDepotTriggerRef} onClick={() => setMobileDepotOpen(v => !v)} className="neo-pos-mobile-depot pos-touch-control w-full rounded-md text-[0.6875rem] font-semibold text-[var(--w-text-sec)] hover:bg-[var(--w-hover)]" title={stockSourceName} aria-label={`Dépôt source : ${stockSourceName}`} aria-expanded={mobileDepotOpen} disabled={stockSourceLoading}>
                    {stockSourceLoading && <Loader2 className="w-2.5 h-2.5 shrink-0 animate-spin" />}
                    <span className="min-w-0 flex-1 truncate text-left"><span className="hidden min-[360px]:inline">Dépôt : </span>{stockSourceName}</span>
                    <ChevronDown className={`w-2.5 h-2.5 shrink-0 transition-transform ${mobileDepotOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {mobileDepotOpen && mobileDepotPos && ReactDOM.createPortal(
                    <>
                      <div className="fixed inset-0 z-[9998]" onClick={() => setMobileDepotOpen(false)} />
                      <div className="neo-pos-popover neo-pos-popover-mobile fixed z-[9999]" style={{ ...mobileDepotPos, '--neo-pos-popover-left': `${mobileDepotPos.left}px` } as CSSProperties}>
                        {depotAllOptions.map(o => (
                          <button key={o.id} onClick={() => handleStockSourceChange(o.id)} className="pos-pop-item text-left" aria-pressed={o.id === saleSourceSiteId}>
                            {o.id === saleSourceSiteId && <Check className="w-3.5 h-3.5 shrink-0" />}
                            <span className="min-w-0 [overflow-wrap:anywhere]">{o.name}</span>
                          </button>
                        ))}
                      </div>
                    </>,
                    document.body
                  )}
                </div>
              )}
              <button onClick={() => setSortMode(m => m === 'top' ? 'alpha' : 'top')} className="pos-touch-control shrink-0 gap-1 px-2 text-[0.6875rem] font-semibold">
                {sortMode === 'top' ? <TrendingUp className="w-3 h-3" /> : <ArrowDownAZ className="w-3 h-3" />}
                {sortMode === 'top' ? 'Top' : 'A→Z'}
              </button>
              <button onClick={() => setArticleView(v => v === 'grid' ? 'list' : 'grid')} className="pos-touch-control shrink-0 gap-1 px-2 text-[0.6875rem] font-semibold">
                {articleView === 'grid' ? <List className="w-3 h-3" /> : <LayoutGrid className="w-3 h-3" />}
                {articleView === 'grid' ? 'Liste' : 'Grille'}
              </button>
            </div>
            {(autoMode || categoryId) && (
              <div className="neo-mobile-actions">
                {autoMode && (
                  <button onClick={() => setVehiclePickerOpen(true)} className="pos-touch-control gap-1 rounded-md text-[0.6875rem] font-semibold text-[var(--w-text-sec)] hover:bg-[var(--w-hover)]">
                    <Car className="w-3 h-3" />Véhicule
                  </button>
                )}
                {categoryId && (
                  <button onClick={() => setCategoryId('')} className="pos-touch-control gap-1 rounded-md bg-[var(--w-active)] text-[0.6875rem] font-semibold text-[var(--w-text)]" aria-label="Effacer le filtre de catégorie" title={activeCategoryName}>
                    <span className="min-w-0 truncate">{activeCategoryName || 'Catégorie'}</span><X className="w-2.5 h-2.5 shrink-0" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Mobile actions bottom sheet ──────────────────────────────── */}
      {mobileActionsOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="waarwi-overlay-scrim" aria-hidden="true" onClick={() => setMobileActionsOpen(false)} />
          <div className="neo-pos-action-sheet absolute bottom-0 inset-x-0">
            <div className="w-10 h-1 rounded-full bg-[var(--w-text-disabled)] mx-auto mt-2 mb-3" />
            <div className="neo-pos-sheet-options">
              {activeRegisterHeader}
              <div role="group" aria-label="Actions de vente" className="neo-mobile-actions neo-pos-sheet-actions">
                <button onClick={() => { setMobileActionsOpen(false); openTickets(); }} className="pos-sheet-item"><List className="w-5 h-5" />Tickets</button>
                {can('pos_returns') && <button onClick={() => { setMobileActionsOpen(false); openReturn(); }} className="pos-sheet-item"><RotateCcw className="w-5 h-5" />Retour</button>}
                {can('pos_cash_movement') && <button onClick={() => { setMobileActionsOpen(false); openMovement(); }} className="pos-sheet-item"><ArrowDownRight className="w-5 h-5" />Mouvement</button>}
                <button onClick={() => { setMobileActionsOpen(false); openCustomerPayment(); }} className="pos-sheet-item"><Wallet className="w-5 h-5" />Encaisser un client</button>
                {can('pos_view_session_stats') && <button onClick={() => { setMobileActionsOpen(false); openStats(); }} className="pos-sheet-item"><BarChart2 className="w-5 h-5" />Stats</button>}
                <button onClick={() => { setMobileActionsOpen(false); holdCart(); }} className="pos-sheet-item"><Pause className="w-5 h-5" />Pause</button>
                {hasModule('online_orders') && <button onClick={() => { setMobileActionsOpen(false); openWebOrders(); }} className="pos-sheet-item relative"><Globe className="w-5 h-5" />Commandes en ligne{webOrdersCounts.a_transformer > 0 && <span className="ml-auto min-w-[18px] h-[18px] px-1 text-[0.5625rem] rounded-full neo-pos-count neo-pos-count-danger flex items-center justify-center font-bold">{webOrdersCounts.a_transformer}</span>}</button>}
              </div>
              <div className="neo-pos-menu-divider" />
              <div role="group" aria-label="Gestion de la session" className="neo-mobile-actions neo-pos-sheet-actions">
                <button onClick={() => { setMobileActionsOpen(false); leaveSession(); }} className="pos-sheet-item"><LogOut className="w-5 h-5" />Quitter</button>
                {multiCash && posCashCtx?.is_elevated && <button onClick={() => { setMobileActionsOpen(false); setSupervising(true); }} className="pos-sheet-item"><Eye className="w-5 h-5" />Supervision</button>}
                {can('pos_close_session') && <button onClick={() => { setMobileActionsOpen(false); openCloseWorkflow(); }} className="pos-sheet-item"><Lock className="w-5 h-5" />Clôturer</button>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto overflow-x-hidden">
            <div className="neo-pos-catalogue p-2 sm:p-3 w-full max-w-full mx-auto">
            {!catalogReady ? (
              <p role="status" className="py-10 text-center text-xs text-[var(--w-text-muted)]">Chargement des articles…</p>
            ) : catalogFailed ? (
              <p role="alert" className="py-10 text-center text-xs text-[var(--w-text)]">
                Catalogue indisponible.{' '}
                <button type="button" className="underline" onClick={() => { setCatalog({ key: '', articles: [] }); refreshCatalog(value => value + 1); }}>Réessayer</button>
              </p>
            ) : filtered.length === 0 ? (
              <div>
                <EmptyState icon={Package} title="Aucun article" description={searchTerm || categoryId ? 'Essayez un autre nom, une autre référence ou une autre catégorie.' : 'Créez des articles dans le catalogue.'} />
                <div className="mt-3 flex justify-center">
                  <QuickCreateButton label="Créer un article" onClick={() => { setQuickArticleName(search); setQuickArticleOpen(true); }} />
                </div>
              </div>
            ) : articleView === 'grid' ? (
              <div className="neo-pos-catalogue-grid grid grid-cols-2 gap-2 sm:gap-2.5 w-full" data-card-zoom={desktop ? cardZoom : undefined}>
                {filtered.map(a => {
                  const allowNeg = !!(currentSite as any)?.allow_negative_stock;
                  const tracked = tracksStock(a);
                  const out = !allowNeg && tracked && a.stock_available <= 0;
                  const low = tracked && a.stock_available > 0 && a.stock_available <= 3;
                  return (
                    <button key={a.id} onClick={() => addToCart(a)} disabled={out} title={desktop ? a.name : undefined}
                      className="product-card disabled:cursor-not-allowed"
                    >
                      <div className="neo-pos-product-image relative aspect-[4/3] overflow-hidden">
                        <PosCardImage key={a.image_url || ''} url={a.image_url} alt={a.name} />
                        {tracked && can('view_stock_levels') && (
                          <span className="neo-pos-stock-badge absolute top-1 right-1 text-[0.5625rem] font-bold px-1.5 py-0.5 rounded-full num" data-status={a.stock_available <= 0 ? (allowNeg ? 'warning' : 'danger') : low ? 'warning' : undefined}>
                            {a.stock_available <= 0 ? (allowNeg ? '×0' : 'Rupture') : `×${a.stock_available}`}
                          </span>
                        )}
                      </div>
                      <div className="h-px bg-[var(--w-separator)]" />
                      <div className="neo-pos-product-text px-2 pt-1.5 pb-2 flex flex-col gap-1">
                        <div className="text-[0.625rem] font-semibold text-neutral-900 dark:text-neutral-100 line-clamp-3 leading-[1.2] article-text">{a.name}</div>
                        <div className="flex items-center justify-between mt-auto">
                          <span className="text-[0.8125rem] font-bold text-neutral-900 dark:text-neutral-100 num">{formatFCFA(a.sale_price)}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="neo-pos-catalogue-list flex flex-col divide-y divide-neutral-100 border-y border-neutral-100">
                {filtered.map(a => {
                  const allowNeg = !!(currentSite as any)?.allow_negative_stock;
                  const tracked = tracksStock(a);
                  const out = !allowNeg && tracked && a.stock_available <= 0;
                  const stockLabel = tracked && can('view_stock_levels') ? (a.stock_available <= 0 ? (allowNeg ? '0' : 'Rup') : `${a.stock_available}`) : '';
                  return (
                    <button
                      key={a.id}
                      onClick={() => addToCart(a)}
                      disabled={out}
                      className="w-full px-3 py-2 transition-colors text-left active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-neutral-50"
                    >
                      {/* Desktop: single row with vertical separators */}
                      <div className="hidden sm:flex items-center gap-2">
                        <span className={`text-[0.6875rem] font-bold num tabular-nums w-12 shrink-0 text-center ${a.stock_available <= 0 ? 'text-neutral-400' : 'text-neutral-700'}`}>
                          {stockLabel}
                        </span>
                        <span className="w-px h-4 bg-neutral-200 shrink-0" />
                        <span className="flex-1 min-w-0 text-[0.75rem] font-semibold text-neutral-900 leading-snug [overflow-wrap:anywhere]">{a.name}</span>
                        <span className="w-px h-4 bg-neutral-200 shrink-0" />
                        <span className="text-[0.75rem] font-bold text-neutral-900 num shrink-0 tabular-nums">{formatFCFA(a.sale_price)}</span>
                      </div>
                      {/* Mobile: name on top line (marquee), stock left + price right on second line */}
                      <div className="sm:hidden">
                        <MarqueeText className="text-[0.75rem] font-semibold text-neutral-900">{a.name}</MarqueeText>
                        <div className="flex items-center justify-between mt-0.5">
                          <span className={`text-[0.625rem] font-bold num ${a.stock_available <= 0 ? 'text-red-500' : 'text-neutral-500'}`}>
                            {stockLabel && `Stock: ${stockLabel}`}
                          </span>
                          <span className="text-[0.75rem] font-bold text-neutral-900 num">{formatFCFA(a.sale_price)}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
            </div>
          </div>
        </div>

        <aside aria-label="Panier" className="neo-pos-cart-desktop hidden lg:flex w-[400px] xl:w-[440px] bg-[var(--w-surface)] border-l border-[var(--w-separator)] flex-col">
          {CartPanel}
        </aside>

        {mobileCartOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div ref={mobileCartRef} className="neo-pos-cart-overlay absolute inset-0 bg-[var(--w-surface)] flex flex-col">
              <div className="neo-pos-cart-title flex items-center gap-2 px-3 h-11 border-b border-[var(--w-separator)] shrink-0">
                <button onClick={() => setMobileCartOpen(false)} aria-label="Fermer le panier" className="p-1 -ml-1 text-[var(--w-text-muted)] hover:text-[var(--w-text)]"><ChevronLeft className="w-5 h-5" /></button>
                <span className="text-sm font-bold text-[var(--w-text)] leading-none">Panier</span>
                <span className="text-[0.625rem] font-semibold text-[var(--w-text-muted)] num">{cart.length} ligne{cart.length !== 1 ? 's' : ''}</span>
                <div className="flex-1" />
                {heldCarts.length > 0 && (
                  <button onClick={() => setHoldOpen(true)} className="pos-btn relative" title="Paniers en pause" aria-label="Voir les paniers en pause">
                    <Pause className="w-4 h-4" />
                    <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 text-[0.5rem] rounded-full neo-pos-count neo-pos-count-warning flex items-center justify-center font-bold">{heldCarts.length}</span>
                  </button>
                )}
                {cart.length > 0 && (
                  <button onClick={() => { setCart([]); setDiscount(0); setCustomer(null); }} className="neo-pos-cart-clear pos-btn text-red-500" title="Réinitialiser le panier, la remise et le client" aria-label="Réinitialiser le panier, la remise et le client"><RotateCcw className="w-4 h-4" /></button>
                )}
              </div>
              {CartPanel}
            </div>
          </div>
        )}
      </div>

      {/* ── Modals ───────────────────────────────────────────────────────────── */}

      {/* Category picker modal */}
      <CategoryPickerModal open={categoryPickerOpen} onClose={() => setCategoryPickerOpen(false)} categories={categories} selected={categoryId} onSelect={v => { setCategoryId(v); setCategoryPickerOpen(false); }} />

      {/* Vehicle article picker */}
      {autoMode && <VehicleArticlePicker
        open={vehiclePickerOpen}
        onClose={() => setVehiclePickerOpen(false)}
        onSelect={async a => {
          if (!tenantId || !stockSiteId || stockSourceLoading || productActionRequest.current) return;
          const controller = new AbortController();
          productActionRequest.current = controller;
          try {
            const [article] = await fetchPosArticlesById(tenantId, catalogSiteId, stockSiteId, [a.id], controller.signal);
            if (controller.signal.aborted) return;
            productActionRequest.current = null;
            if (article) await addToCart(article);
            else error('Cet article est indisponible dans ce magasin');
          } catch {
            if (!controller.signal.aborted) error('Impossible de vérifier le stock de cet article');
          } finally {
            if (productActionRequest.current === controller) productActionRequest.current = null;
          }
        }}
        priceMode="sale"
        tenantId={tenant!.id}
        siteId={currentSite!.id}
      />}

      {/* Tier picker modal */}
      {tierPickerOpen && tierPickerArticle && (() => {
        const tiers = articleTiers.filter(t => t.article_id === tierPickerArticle.id);
        const defaultPrice = tierPickerArticle.sale_price;
        return (
          <Modal open={tierPickerOpen} onClose={() => { setTierPickerOpen(false); setTierPickerArticle(null); }} title="Choisir le tarif" size="sm">
            <div className="space-y-2">
              <p className="text-xs text-neutral-500 mb-3">Sélectionnez le tarif à appliquer pour <span className="font-semibold text-neutral-700">{tierPickerArticle.name}</span></p>
              <button onClick={() => addToCartWithTier(tierPickerArticle, '', defaultPrice)} className="neo-pos-price-option w-option w-full rounded-md px-3 py-2.5 text-left">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-neutral-900">Prix standard</span>
                  <span className="text-sm font-bold text-neutral-900 num">{formatFCFA(defaultPrice)}</span>
                </div>
              </button>
              {tiers.map(t => (
                <button key={t.tier_name} onClick={() => addToCartWithTier(tierPickerArticle, t.tier_name, t.price)} className="neo-pos-price-option w-option w-full rounded-md px-3 py-2.5 text-left">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-neutral-900">{t.tier_name}</span>
                    <span className="text-sm font-bold text-brand-700 num">{formatFCFA(t.price)}</span>
                  </div>
                </button>
              ))}
            </div>
          </Modal>
        );
      })()}

    </div>
    </>
    )}

      {mvOpen && cashCtx && (
        <CashMovementModal ctx={cashCtx} onClose={() => setMvOpen(false)} onDone={load} />
      )}

      {custPayOpen && cashCtx && (
        <CustomerPaymentModal ctx={cashCtx} onClose={() => setCustPayOpen(false)} onDone={load} />
      )}

      {/* Fullscreen immersive payment */}
      {payOpen && (
        <PaymentScreen
          total={ipmPartClient}
          showVat={pricing.price?.enabled}
          customer={customer}
          methods={methods}
          payments={payments}
          setPayments={setPayments}
          paying={paying}
          onClose={() => setPayOpen(false)}
          onValidate={validateSale}
          onValidateCredit={validateCreditSale}
          docSettings={posDocSettings}
          docFields={{ deliveryDate: docDeliveryDate, reference: docReference, warranty: docWarranty, imei: docImei, representative: docRepresentative }}
          setDocFields={{ setDeliveryDate: setDocDeliveryDate, setReference: setDocReference, setWarranty: setDocWarranty, setImei: setDocImei, setRepresentative: setDocRepresentative }}
          reps={posReps}
          ipmInfo={ipmBeneficiaire && ipmPartIpm > 0 ? { organisme: ipmBeneficiaire.ipm_organismes?.nom, partIpm: ipmPartIpm, taux: ipmTaux } : null}
          ipmDocRequired={ipmBeneficiaire && ipmPartIpm > 0 && ipmConfig ? {
            ordonnance: !!(ipmConfig.ordonnance_obligatoire || ipmConfig.numero_ordonnance_obligatoire),
            medecin: !!ipmConfig.medecin_prescripteur_obligatoire,
            bon: !!(ipmConfig.bon_prise_en_charge_obligatoire || ipmConfig.numero_bon_obligatoire),
          } : null}
          ipmDocuments={ipmDocuments}
          setIpmDocuments={setIpmDocuments}
          autoPrintTicket={autoPrintTicket}
          setAutoPrintTicket={(v) => updateAutoPrintPref('auto_print_ticket', v)}
          autoPrintInvoice={autoPrintInvoice}
          setAutoPrintInvoice={(v) => updateAutoPrintPref('auto_print_invoice', v)}
        />
      )}

      {/* Post-sale: print choice */}
      {lastSale && (
        <Modal open={!!lastSale} onClose={() => setLastSale(null)} title="Vente enregistrée" size="sm"
          footer={<div className="neo-mobile-actions w-full flex items-center justify-end gap-2">
            <button onClick={() => setLastSale(null)} className="btn-icon neo-cash-adaptive-action" title="Fermer"><X className="w-4 h-4" /><span className="neo-cash-mobile-label">Fermer</span></button>
            <button onClick={() => {
              printSaleTicket(lastSale);
              setLastSale(null);
            }} className="btn-icon neo-cash-adaptive-action" title="Ticket"><Printer className="w-4 h-4" /><span className="neo-cash-mobile-label">Ticket</span></button>
            <button onClick={() => {
              printSaleInvoice(lastSale);
              setLastSale(null);
            }} className="btn-icon-primary neo-cash-adaptive-action" title="Facture"><FileText className="w-4 h-4" /><span className="neo-cash-mobile-label">Facture</span></button>
          </div>}
        >
          <div className="space-y-1 py-2">
            <div className="font-semibold text-neutral-900">{lastSale.sale_number}</div>
            <div className="text-2xl font-bold text-brand-800 mt-1">{formatFCFA(lastSale.total)}</div>
            {lastSale.payments.reduce((s, p) => s + p.amount, 0) > lastSale.total && (
              <div className="mt-2 text-sm text-neutral-800 font-semibold">
                Monnaie : {formatFCFA(lastSale.payments.reduce((s, p) => s + p.amount, 0) - lastSale.total)}
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Held carts */}
      <Modal open={holdOpen} onClose={() => setHoldOpen(false)} title={`Tickets en attente (${heldCarts.length})`} size="md" footerClassName="neo-mobile-actions"
        footer={<button onClick={() => setHoldOpen(false)} className="btn-icon neo-cash-adaptive-action" title="Fermer"><X className="w-4 h-4" /><span className="neo-cash-mobile-label">Fermer</span></button>}
      >
        {heldCarts.length === 0 ? (
          <div className="py-8 text-center text-sm text-neutral-500">Aucun ticket en attente.</div>
        ) : (
          <div className="space-y-2">
            {heldCarts.map(h => (
              <div key={h.id} className="w-tr-hover flex items-center justify-between gap-2 border-b border-[var(--w-separator-l)] py-3">
                <div className="min-w-0">
                  <div className="font-semibold text-sm">{h.label}</div>
                  <div className="text-xs text-neutral-500">{h.cart.length} article{h.cart.length > 1 ? 's' : ''} │ {formatFCFA(h.cart.reduce((s, i) => s + i.quantity * i.unit_price - i.discount, 0) - h.discount)}</div>
                  <div className="text-xs text-neutral-400">{new Date(h.savedAt).toLocaleTimeString('fr-FR')}</div>
                </div>
                <div className="neo-cash-icon-pair flex items-center gap-2 ml-3 shrink-0">
                  <button onClick={() => resumeHeld(h)} className="btn-icon-primary" title="Reprendre">
                    <Play className="w-4 h-4" />
                  </button>
                  <button onClick={() => deleteHeld(h.id)} className="neo-cash-inline-icon p-1.5 rounded hover:bg-red-50 text-red-500" aria-label={`Supprimer ${h.label}`}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {returnOpen && cashCtx && (
        <SaleReturnModal ctx={cashCtx} onClose={() => setReturnOpen(false)} onDone={load} />
      )}

      {/* Lot picker modal for manual lot selection */}
      <LotPickerModal
        open={lotPickerOpen}
        onClose={() => setLotPickerOpen(false)}
        items={cart.map(c => ({ article_id: c.article_id, name: c.name, quantity: c.quantity }))}
        onConfirm={(selections) => executeSale(selections)}
        title="Selection des lots a consommer"
        confirmLabel="Confirmer la vente"
      />

      {ticketsOpen && cashCtx && <SessionTicketsModal ctx={cashCtx} onClose={() => setTicketsOpen(false)} />}

      {statsOpen && session && cashCtx && <SessionStatsModal ctx={cashCtx} session={session} onClose={() => setStatsOpen(false)} />}


      {closeOpen && session && cashCtx && (
        <CashCloseModal ctx={cashCtx} session={session} multiEnabled={!!posCashCtx?.multi_enabled}
          onClose={() => setCloseOpen(false)}
          onClosed={() => {
            setCloseOpen(false); setSession(null); setScreen('open-form');
            setCart([]); setDiscount(0); setCustomer(null);
            setOpeningAmount(0); setOpeningNote('');
            load();
          }} />
      )}

      {/* Site picker modal */}
      <Modal open={sitePickerOpen} onClose={() => setSitePickerOpen(false)} title="Changer de point de vente" size="md" footerClassName="neo-mobile-actions"
        footer={<button onClick={() => setSitePickerOpen(false)} className="btn-icon neo-cash-adaptive-action" title="Fermer"><X className="w-4 h-4" /><span className="neo-cash-mobile-label">Fermer</span></button>}>
        {sites.length <= 1 ? (
          <div className="py-8 text-center">
            <div className="w-12 h-12 rounded-full bg-neutral-100 flex items-center justify-center mx-auto mb-3">
              <Store className="w-6 h-6 text-neutral-400" />
            </div>
            <p className="text-sm font-semibold text-neutral-900">Un seul point de vente</p>
            <p className="text-xs text-neutral-500 mt-1">Vous n'avez qu'un seul magasin configuré. Contactez l'administrateur pour en ajouter d'autres.</p>
          </div>
        ) : (
          <div>
            <p className="text-[0.6875rem] text-neutral-500 uppercase tracking-wider font-semibold mb-1">Sélectionnez un magasin</p>
            <div className="divide-y divide-neutral-100">
            {sites.map(s => {
              const active = s.id === currentSite?.id;
              return (
                <button
                  key={s.id}
                  onClick={() => {
                    if (!active) {
                      setCurrentSite(s);
                      setSitePickerOpen(false);
                      setScreen('open-form');
                    }
                  }}
                  disabled={active}
                  className="w-full flex items-center gap-3 px-1 py-3 text-left transition-colors disabled:cursor-default"
                >
                  <Store className="h-4 w-4 shrink-0 text-[var(--w-text-sec)]" aria-hidden="true" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-neutral-900 truncate">{s.name}</p>
                    {s.address && <p className="text-[0.625rem] text-neutral-500 truncate">{s.address}</p>}
                  </div>
                  {active && <Check className="w-4 h-4 text-neutral-500 shrink-0" />}
                </button>
              );
            })}
            </div>
          </div>
        )}
      </Modal>

      {/* Web orders modal */}
      <Modal open={webOrdersOpen} onClose={() => { setWebOrdersOpen(false); setWebOrderDetail(null); }} title="Commandes web" size="lg" footerClassName="neo-mobile-actions"
        footer={<button onClick={() => { setWebOrdersOpen(false); setWebOrderDetail(null); }} className="btn-icon neo-cash-adaptive-action" title="Fermer"><X className="w-4 h-4" /><span className="neo-cash-mobile-label">Fermer</span></button>}>
        {!webOrderDetail ? (
          <div className="space-y-3">
            <div className="neo-tab-strip flex flex-wrap">
              {([
                { k: 'a_transformer', label: 'À transformer', count: webOrdersCounts.a_transformer, icon: ArrowRightCircle },
                { k: 'livraison', label: 'Livraison', count: webOrdersCounts.livraison, icon: Truck },
                { k: 'attente_paiement', label: 'Attente paiement', count: webOrdersCounts.attente_paiement, icon: ClockIcon },
                { k: 'all', label: 'Toutes', count: webOrders.length, icon: Globe },
              ] as const).map(f => {
                const Icon = f.icon;
                const active = webOrdersFilter === f.k;
                return (
                  <button key={f.k} onClick={() => setWebOrdersFilter(f.k as any)}
                    aria-pressed={active} className="neo-tab-button text-xs font-semibold">
                    <Icon className="w-3.5 h-3.5" />{f.label}
                    <span className="num text-[var(--w-text-sec)]">({f.count})</span>
                  </button>
                );
              })}
              <button onClick={loadWebOrders} className="btn-icon" title="Actualiser"><RotateCcw className="w-4 h-4" /></button>
            </div>
            {webOrdersLoading ? (
              <div className="flex items-center justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-brand-600" /></div>
            ) : webOrdersFiltered.length === 0 ? (
              <EmptyState icon={Globe} title="Aucune commande" description="Aucune commande web dans cette catégorie." />
            ) : (
              <div className="divide-y divide-[var(--w-separator-l)] border-t border-[var(--w-separator)]">
                {webOrdersFiltered.map(o => {
                  const transformed = !!o.sale_id;
                  return (
                    <button key={o.id} onClick={() => openWebOrderDetail(o)}
                      className="w-tr-hover w-full px-1 py-3 text-left transition-colors">
                      <div className="flex items-start gap-3">
                        {o.delivery_mode === 'livraison'
                          ? <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--w-text-sec)]" />
                          : <ShoppingBag className="mt-0.5 h-4 w-4 shrink-0 text-[var(--w-text-sec)]" />}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="doc-number break-all text-sm font-semibold text-[var(--w-text)]">{o.order_number}</span>
                            <span className={`text-xs ${o.status === 'annulee' ? 'text-red-600' : 'text-[var(--w-text-sec)]'}`}>
                              {WEB_ORDER_STATUS_LABELS[o.status] ?? o.status}
                            </span>
                            {transformed && <span className="inline-flex items-center gap-1 text-xs text-[var(--w-text-sec)]"><CheckCircle2 className="h-3 w-3" />Transformée</span>}
                            {o.payment_status !== 'paye' && <span className="text-xs text-amber-700">{o.payment_status === 'en_attente' ? 'Paiement en attente' : 'Non payée'}</span>}
                          </div>
                          <div className="text-xs text-neutral-600 mt-0.5 break-words">{o.customer_name} │ <Phone className="inline w-3 h-3" /> {o.customer_phone}</div>
                          <div className="text-[0.6875rem] text-neutral-400 mt-0.5">{new Date(o.created_at).toLocaleString('fr-FR')}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="num whitespace-nowrap text-sm font-semibold text-[var(--w-text)]">{formatFCFA(o.total)}</div>
                          <div className="text-[0.625rem] text-neutral-500 capitalize">{(o.payment_mode || '').replace(/_/g, ' ')}</div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <button onClick={() => { setWebOrderDetail(null); setWebOrderItems([]); }} className="btn-icon" title="Retour à la liste"><ChevronLeft className="w-4 h-4" /></button>
            <div className="border-b border-[var(--w-separator)] pb-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-[var(--w-text-sec)]">Commande</div>
                  <div className="doc-number text-lg font-semibold text-[var(--w-text)]">{webOrderDetail.order_number}</div>
                  <div className="text-xs text-neutral-600 mt-1">{new Date(webOrderDetail.created_at).toLocaleString('fr-FR')}</div>
                </div>
                <div className="text-right">
                  <div className="text-[0.625rem] font-bold uppercase tracking-wider text-neutral-500">Total</div>
                  <div className="num whitespace-nowrap text-xl font-semibold text-[var(--w-text)]">{formatFCFA(webOrderDetail.total)}</div>
                </div>
              </div>
            </div>
            <div className="grid gap-3 border-b border-[var(--w-separator)] pb-3 text-xs sm:grid-cols-2">
              <div className="min-w-0 break-words">
                <div className="text-[0.625rem] font-bold uppercase tracking-wider text-neutral-500 mb-1 flex items-center gap-1"><User className="w-3 h-3" />Client</div>
                <div className="font-bold text-neutral-900">{webOrderDetail.customer_name}</div>
                <div className="text-neutral-600 flex items-center gap-1 mt-0.5"><Phone className="w-3 h-3" />{webOrderDetail.customer_phone}</div>
                {webOrderDetail.customer_whatsapp && <div className="text-neutral-800 mt-0.5">WhatsApp: {webOrderDetail.customer_whatsapp}</div>}
              </div>
              <div className="min-w-0 break-words">
                <div className="text-[0.625rem] font-bold uppercase tracking-wider text-neutral-500 mb-1 flex items-center gap-1">
                  {webOrderDetail.delivery_mode === 'livraison' ? <Truck className="w-3 h-3" /> : <ShoppingBag className="w-3 h-3" />}
                  {webOrderDetail.delivery_mode === 'livraison' ? 'Livraison' : 'Retrait'}
                </div>
                <div className="text-neutral-800">{webOrderDetail.delivery_mode === 'livraison' ? (webOrderDetail.delivery_address || '—') : 'Retrait en boutique'}</div>
                {webOrderDetail.delivery_fee > 0 && <div className="text-neutral-500 mt-0.5">Frais: {formatFCFA(webOrderDetail.delivery_fee)}</div>}
              </div>
            </div>
            <div className="flex items-start gap-2 border-l border-[var(--w-separator)] pl-3">
              <AlertCircle className="w-4 h-4 text-[var(--w-text-sec)] shrink-0 mt-0.5" />
              <div className="text-xs text-[var(--w-text-sec)]">
                <div className="font-bold">Paiement: <span className="capitalize">{(webOrderDetail.payment_mode || '').replace(/_/g, ' ')}</span></div>
                <div className="mt-0.5">Le stock sera décrémenté uniquement lors de la validation de la vente en caisse.</div>
              </div>
            </div>
            <div className="border-y border-[var(--w-separator)]">
              <div className="w-thead px-2 py-2 text-xs font-semibold text-[var(--w-text-sec)]">Articles ({webOrderItems.length})</div>
              <div className="divide-y divide-[var(--w-separator-l)]">
                {webOrderItems.map(it => (
                  <div key={it.id} className="flex items-start justify-between px-3 py-2 gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-neutral-900 break-words">{it.article_name}</div>
                      <div className="text-[0.6875rem] text-neutral-500">Qté {it.quantity} × {formatFCFA(it.unit_price)}</div>
                    </div>
                    <div className="text-sm font-bold text-neutral-900 shrink-0 num whitespace-nowrap">{formatFCFA(it.line_total)}</div>
                  </div>
                ))}
              </div>
            </div>
            {webOrderDetail.customer_note && (
              <div className="break-words text-xs text-[var(--w-text-sec)]">
                <span className="font-bold">Note client:</span> {webOrderDetail.customer_note}
              </div>
            )}
            <div className="neo-mobile-actions flex flex-col sm:flex-row gap-2">
              {!webOrderDetail.sale_id && webOrderDetail.status !== 'annulee' && (
                <button onClick={loadToCartFromWebOrder} disabled={!session || transforming}
                  className="btn-primary min-h-11 text-sm">
                  <ArrowRight className="w-4 h-4" />Transformer en vente
                </button>
              )}
              {webOrderDetail.sale_id && webOrderDetail.status !== 'livree' && (
                <button onClick={() => markWebOrderDelivered(webOrderDetail)} className="btn-primary min-h-11 text-sm">
                  <CheckCircle2 className="w-4 h-4" />Marquer livrée
                </button>
              )}
              {webOrderDetail.customer_phone && (
                <a href={`tel:${webOrderDetail.customer_phone}`} className="btn-secondary min-h-11 text-sm">
                  <Phone className="w-4 h-4" />Appeler
                </a>
              )}
              {webOrderDetail.status !== 'annulee' && !webOrderDetail.sale_id && (
                <button onClick={() => cancelWebOrder(webOrderDetail)} className="btn-secondary min-h-11 text-sm">
                  <X className="w-4 h-4" />Annuler
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      <QuickCreateArticleModal
        open={quickArticleOpen}
        onClose={() => setQuickArticleOpen(false)}
        onCreated={() => refreshCatalog(value => value + 1)}
        initialName={quickArticleName}
      />
      <QuickCreateCustomerModal
        open={quickCustomerOpen}
        onClose={() => setQuickCustomerOpen(false)}
        onCreated={(c) => { setCustomers(prev => [c, ...prev]); }}
        initialName={quickCustomerName}
      />
    </>
  );
}

// ═══ Fullscreen immersive payment screen ═══════════════════════════════════════

function PaymentScreen({
  total, showVat, customer, methods, payments, setPayments, paying,
  onClose, onValidate, onValidateCredit,
  docSettings, docFields, setDocFields, ipmInfo,
  ipmDocRequired, ipmDocuments, setIpmDocuments, reps,
  autoPrintTicket, setAutoPrintTicket,
  autoPrintInvoice, setAutoPrintInvoice,
}: {
  total: number;
  showVat?: boolean;
  customer: Customer | null;
  methods: PaymentMethod[];
  payments: SalePayment[];
  setPayments: (updater: (p: SalePayment[]) => SalePayment[]) => void;
  paying: boolean;
  onClose: () => void;
  onValidate: () => void;
  onValidateCredit: () => void;
  docSettings: { show_delivery_date: boolean; show_reference: boolean; show_warranty: boolean; show_imei: boolean; show_representative: boolean; default_representative: string };
  docFields: { deliveryDate: string; reference: string; warranty: string; imei: string; representative: string };
  setDocFields: { setDeliveryDate: (v: string) => void; setReference: (v: string) => void; setWarranty: (v: string) => void; setImei: (v: string) => void; setRepresentative: (v: string) => void };
  reps?: SalesRepresentative[];
  ipmInfo?: { organisme: string; partIpm: number; taux: number } | null;
  ipmDocRequired?: { ordonnance: boolean; medecin: boolean; bon: boolean } | null;
  ipmDocuments?: { numero_ordonnance: string; medecin: string; numero_bon: string };
  setIpmDocuments?: (updater: (d: { numero_ordonnance: string; medecin: string; numero_bon: string }) => { numero_ordonnance: string; medecin: string; numero_bon: string }) => void;
  autoPrintTicket: boolean;
  setAutoPrintTicket: (v: boolean) => void;
  autoPrintInvoice: boolean;
  setAutoPrintInvoice: (v: boolean) => void;
}) {
  const formatPayment = showVat ? formatVatAmount : formatFCFA;
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);
  const remaining = total - totalPaid;
  const enough = totalPaid >= total && total > 0;
  const canPartial = customer && totalPaid > 0 && totalPaid < total;

  const hasDocFields = docSettings.show_delivery_date || docSettings.show_reference || docSettings.show_warranty || docSettings.show_imei || docSettings.show_representative;

  const ipmDocsValid = !ipmDocRequired || (
    (!ipmDocRequired.ordonnance || !!(ipmDocuments?.numero_ordonnance?.trim())) &&
    (!ipmDocRequired.medecin || !!(ipmDocuments?.medecin?.trim())) &&
    (!ipmDocRequired.bon || !!(ipmDocuments?.numero_bon?.trim()))
  );
  const hasIpmDocFields = !!(ipmDocRequired && (ipmDocRequired.ordonnance || ipmDocRequired.medecin || ipmDocRequired.bon));

  const selectMethod = (m: PaymentMethod) => {
    const existing = payments.findIndex(p => p.payment_method_id === m.id);
    if (existing >= 0) return;
    const amt = Math.max(0, remaining);
    setPayments(arr => [...arr.filter(p => p.amount > 0 || p.payment_method_id === m.id), { payment_method_id: m.id, method_name: m.name, amount: amt, reference: '' }]);
  };

  const updateAmount = (idx: number, val: string) => {
    const n = Math.max(0, Number(val) || 0);
    setPayments(arr => arr.map((p, i) => i === idx ? { ...p, amount: n } : p));
  };

  const removePayment = (idx: number) => {
    setPayments(arr => arr.filter((_, i) => i !== idx));
  };

  const setExact = (idx: number) => {
    const othersTotal = payments.reduce((s, p, i) => i === idx ? s : s + p.amount, 0);
    const needed = Math.max(0, total - othersTotal);
    setPayments(arr => arr.map((p, i) => i === idx ? { ...p, amount: needed } : p));
  };

  const close = () => { if (!paying) onClose(); };
  return (
    <Modal open onClose={close} title="Encaisser la vente" size="sm" layer="top" panelClassName="neo-pos-payment" footerClassName="neo-mobile-actions"
      footer={<>
        <button type="button" onClick={close} className="btn-secondary text-xs disabled:opacity-50" disabled={paying}>Annuler</button>
        {(enough || canPartial) && (
          <button type="button" onClick={onValidate} disabled={paying || !ipmDocsValid} className="btn-primary neo-cash-compact-footer-action text-xs">
            {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : enough ? <Check className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
            {paying ? 'Traitement…' : enough ? 'Valider le paiement' : 'Valider le paiement partiel'}
          </button>
        )}
      </>}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-[var(--w-separator)] pb-3">
        <div>
          <p className="text-xs text-[var(--w-text-sec)]">À encaisser</p>
          <p className="num whitespace-nowrap text-xl font-semibold text-[var(--w-text)]">{formatPayment(total)}</p>
        </div>
        {totalPaid > 0 && (
          <p role="status" className="num text-xs text-[var(--w-text-sec)]">
            {remaining > 0 ? 'Reste à payer' : 'Monnaie à rendre'} <strong className="whitespace-nowrap">{formatPayment(Math.abs(remaining))}</strong>
          </p>
        )}
      </div>

          {/* Customer + IPM compact banner */}
          {(customer || ipmInfo) && (
            <div className="py-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.6875rem] border-b border-[var(--w-separator-l)]">
              {customer && <><User className="w-3 h-3 text-neutral-400" /><span className="font-semibold text-neutral-700">{customer.name}</span>{
                Number((customer as any).balance || 0) !== 0 && <span className="text-amber-700 font-bold num">({formatFCFA(Number((customer as any).balance || 0))})</span>
              }</>}
              {customer && ipmInfo && <span className="text-neutral-200">|</span>}
              {ipmInfo && <><Shield className="w-3 h-3 text-neutral-400" /><span className="text-neutral-500">{ipmInfo.organisme} {ipmInfo.taux}%</span><span className="font-bold text-neutral-800 num">{formatFCFA(ipmInfo.partIpm)}</span></>}
            </div>
          )}

          {/* Payment lines */}
          {payments.length > 0 && (
            <div className="divide-y divide-[var(--w-separator-l)]">
              {payments.map((p, idx) => (
                <div key={idx} className="flex items-center gap-2 py-2">
                  <div className="flex-1 min-w-0">
                    <span className="text-[0.5625rem] font-semibold uppercase tracking-wide text-neutral-400">{p.method_name}</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={p.amount || ''}
                      onChange={e => updateAmount(idx, e.target.value)}
                      aria-label={`Montant │ ${p.method_name}`}
                      className="w-input-ul w-full py-1 text-sm font-semibold num [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      placeholder="0"
                    />
                  </div>
                  <button onClick={() => setExact(idx)} className="btn-secondary text-xs font-bold">Exact</button>
                  <button onClick={() => removePayment(idx)} aria-label={`Retirer ${p.method_name}`} className="btn-icon"><Trash2 className="w-3 h-3" /></button>
                </div>
              ))}
            </div>
          )}

          {/* Payment methods */}
          <div className="py-2.5">
            {payments.length === 0 && <p className="text-[0.5625rem] font-semibold uppercase tracking-[0.1em] text-neutral-400 mb-1.5">Mode de paiement</p>}
            <div>
              {methods.filter(m => !payments.some(p => p.payment_method_id === m.id)).map(m => (
                <button key={m.id} onClick={() => selectMethod(m)}
                  className="neo-pos-payment-method w-full text-left text-[0.75rem] font-semibold">
                  {m.name}
                </button>
              ))}
            </div>
          </div>

          {/* Credit sale option */}
          {customer && totalPaid === 0 && !(ipmInfo && total <= 0) && (
            <div className="border-t border-[var(--w-separator)] py-2">
              <button onClick={onValidateCredit} disabled={paying || !ipmDocsValid}
                className="btn-secondary w-full text-xs disabled:opacity-50">
                {paying ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileText className="w-3 h-3" />}
                Tout à crédit
              </button>
            </div>
          )}

          {/* Document fields */}
          {hasDocFields && (
            <div className="border-t border-[var(--w-separator)] py-2">
              <p className="text-[0.5625rem] font-semibold uppercase tracking-[0.1em] text-neutral-400 mb-2">Document</p>
              {docSettings.show_reference && (
                <div className="mb-2">
                  <label className="text-[0.5625rem] text-neutral-400 block">Référence client</label>
                  <input value={docFields.reference} onChange={e => setDocFields.setReference(e.target.value)} placeholder="Réf. commande / dossier" className="w-full bg-transparent border-b border-neutral-200 focus:border-neutral-900 text-[0.75rem] text-neutral-900 placeholder:text-neutral-300 outline-none pb-1 transition-colors" />
                </div>
              )}
              {docSettings.show_delivery_date && (
                <div className="mb-2">
                  <label className="text-[0.5625rem] text-neutral-400 block">Date de livraison</label>
                  <input type="date" value={docFields.deliveryDate} onChange={e => setDocFields.setDeliveryDate(e.target.value)} className="w-full bg-transparent border-b border-neutral-200 focus:border-neutral-900 text-[0.75rem] text-neutral-900 outline-none pb-1 transition-colors" />
                </div>
              )}
              {docSettings.show_warranty && (
                <div className="mb-2">
                  <label className="text-[0.5625rem] text-neutral-400 block">Garantie</label>
                  <input value={docFields.warranty} onChange={e => setDocFields.setWarranty(e.target.value)} placeholder="Ex : 6 mois, 1 an" className="w-full bg-transparent border-b border-neutral-200 focus:border-neutral-900 text-[0.75rem] text-neutral-900 placeholder:text-neutral-300 outline-none pb-1 transition-colors" />
                </div>
              )}
              {docSettings.show_imei && (
                <div className="mb-2">
                  <label className="text-[0.5625rem] text-neutral-400 block">IMEI / Téléphone</label>
                  <input value={docFields.imei} onChange={e => setDocFields.setImei(e.target.value)} placeholder="Numéro IMEI ou série" className="w-full bg-transparent border-b border-neutral-200 focus:border-neutral-900 text-[0.75rem] text-neutral-900 placeholder:text-neutral-300 outline-none pb-1 transition-colors" />
                </div>
              )}
              {docSettings.show_representative && (
                <div className="mb-2">
                  <SearchableSelect
                    label="Représentant"
                    options={[{ value: '', label: 'Aucun' }, ...(reps || []).map(r => ({ value: r.id, label: repDisplayName(r) }))]}
                    value={docFields.representative}
                    onChange={setDocFields.setRepresentative}
                    placeholder="Aucun"
                    searchable={false}
                  />
                </div>
              )}
            </div>
          )}

          {/* IPM mandatory documents */}
          {hasIpmDocFields && setIpmDocuments && (
            <div className="border-t border-[var(--w-separator)] py-2">
              <p className="text-[0.5625rem] font-semibold uppercase tracking-[0.1em] text-neutral-400 mb-2">Documents IPM</p>
              {ipmDocRequired?.ordonnance && (
                <div className="mb-2">
                  <label className="text-[0.5625rem] text-neutral-400 block">N° Ordonnance *</label>
                  <input value={ipmDocuments?.numero_ordonnance || ''} onChange={e => setIpmDocuments(d => ({ ...d, numero_ordonnance: e.target.value }))} placeholder="Numéro d'ordonnance" className={`w-full bg-transparent border-b text-[0.75rem] text-neutral-900 placeholder:text-neutral-300 outline-none pb-1 transition-colors ${!ipmDocuments?.numero_ordonnance?.trim() ? 'border-red-300 focus:border-red-500' : 'border-neutral-200 focus:border-neutral-900'}`} />
                </div>
              )}
              {ipmDocRequired?.medecin && (
                <div className="mb-2">
                  <label className="text-[0.5625rem] text-neutral-400 block">Médecin prescripteur *</label>
                  <input value={ipmDocuments?.medecin || ''} onChange={e => setIpmDocuments(d => ({ ...d, medecin: e.target.value }))} placeholder="Nom du médecin" className={`w-full bg-transparent border-b text-[0.75rem] text-neutral-900 placeholder:text-neutral-300 outline-none pb-1 transition-colors ${!ipmDocuments?.medecin?.trim() ? 'border-red-300 focus:border-red-500' : 'border-neutral-200 focus:border-neutral-900'}`} />
                </div>
              )}
              {ipmDocRequired?.bon && (
                <div className="mb-2">
                  <label className="text-[0.5625rem] text-neutral-400 block">N° Bon de prise en charge *</label>
                  <input value={ipmDocuments?.numero_bon || ''} onChange={e => setIpmDocuments(d => ({ ...d, numero_bon: e.target.value }))} placeholder="Numéro du bon IPM" className={`w-full bg-transparent border-b text-[0.75rem] text-neutral-900 placeholder:text-neutral-300 outline-none pb-1 transition-colors ${!ipmDocuments?.numero_bon?.trim() ? 'border-red-300 focus:border-red-500' : 'border-neutral-200 focus:border-neutral-900'}`} />
                </div>
              )}
              {!ipmDocsValid && (
                <p className="text-[0.625rem] text-red-500 font-medium mt-1">Remplissez tous les champs obligatoires</p>
              )}
            </div>
          )}

        {/* Print toggles */}
        <div className="border-t border-[var(--w-separator)] pt-2 text-xs text-[var(--w-text-sec)]">
          <label className="flex cursor-pointer select-none items-center gap-2 py-2">
            <input type="checkbox" checked={autoPrintTicket}
              onChange={e => { setAutoPrintTicket(e.target.checked); if (e.target.checked) setAutoPrintInvoice(false); }}
              className="h-4 w-4 shrink-0 accent-neutral-900" />
            Imprimer automatiquement le ticket
          </label>
          <label className="flex cursor-pointer select-none items-center gap-2 py-2">
            <input type="checkbox" checked={autoPrintInvoice}
              onChange={e => { setAutoPrintInvoice(e.target.checked); if (e.target.checked) setAutoPrintTicket(false); }}
              className="h-4 w-4 shrink-0 accent-neutral-900" />
            Imprimer automatiquement la facture
          </label>
        </div>

    </Modal>
  );
}
