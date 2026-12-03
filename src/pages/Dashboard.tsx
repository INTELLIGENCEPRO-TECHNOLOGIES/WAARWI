import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useApp } from '../context/AppContext';
import { usePermissions } from '../lib/permissions';
import { formatFCFA, formatCompactFCFA, formatDateTime } from '../lib/format';
import { setNavContext, type NavContext } from '../lib/navHighlight';
import { isSaleSettlementIncome } from '../lib/cashMovements';
import { getOperationalCashContext } from '../lib/cashSession';
import { useManagementViewport } from '../lib/useManagementViewport';
import { useDashboardWeek } from '../lib/useDashboardWeek';
import { DashboardPhone } from './DashboardPhone';
import SubscriptionStatus from '../components/SubscriptionStatus';
import { Modal } from '../components/Modal';
import { DesktopSitePicker } from '../components/SitePicker';
import { AppZoomControl } from '../components/AppZoom';
import { SubscriptionPaymentButton } from '../components/SubscriptionPaymentPanel';
import { TrendingUp, AlertTriangle, Package, Loader2, Users, FileText, ExternalLink, Globe, ShoppingCart, ChevronRight, Calendar, CheckCircle, Clock, Receipt, Wallet, ArrowUpRight, ArrowUpLeft, CreditCard, Truck, Activity, Eye, EyeOff, X, Share2, Copy, Check as CheckIcon, MessageCircle, ClipboardList, Coins, ArrowDownCircle, ArrowUpCircle, ArrowRightLeft, BarChart3, Store, Network, Award, ChevronDown, Monitor, LogOut } from 'lucide-react';

type ShopInfo = { slug: string | null; isActive: boolean };

type ActivityItem = {
  id: string;
  type: 'sale' | 'quote' | 'supplier_order' | 'payment_received' | 'online_order' | 'stock_movement' | 'return' | 'expense';
  title: string;
  detail: string;
  amount: number | null;
  amountType: 'positive' | 'negative' | 'neutral';
  time: string;
  route: string;
  routeCtx?: NavContext;
  siteName?: string;
  userName?: string;
  highlightId?: string;
};

export type Stats = {
  todaySales: number;
  todayCollected: number;
  todayDirectCash: number;
  todayCount: number;
  monthSales?: number;
  monthMarginRate?: number;
  cashBalance: number;
  sessionInfo: { id: string; openedAt: string; openingAmount: number } | null;
  receivables: number;
  payables: number;
  articlesCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  customersCount: number;
  suppliersCount: number;
  customersToChase: number;
  suppliersToChase: number;
  pendingQuotes: number;
  pendingReturns: number;
  todayMargin: number;
  periodTauxMarge: number;
  periodMargeBrute: number;
  periodCharges: number;
  periodResultat: number;
  periodExpenses: number;
  periodRefunds: number;
  periodWithdrawals: number;
  periodCustomerLoans: number;
  periodCashBalance: number;
  // Session financial data (from RPC)
  sessionCaNet: number;
  sessionMargeBrute: number;
  sessionTauxMarge: number;
  sessionNbVentes: number;
  sessionDepenses: number;
  sessionRemboursements: number;
  sessionRetraits: number;
  sessionPretsClients: number;
  sessionEntreesDirectes: number;
  sessionEncaissements: number;
  sessionCreditTotal: number;
  sessionCreditCount: number;
  sessionResultat: number;
  recentSales: Array<{
    id: string; sale_number: string; total: number; created_at: string;
    customers: { name: string } | null;
    sale_payments?: Array<{ method_name?: string | null }>;
  }>;
  recentActivities?: ActivityItem[];
  sessionReady: boolean;
  stockReady: boolean;
  balancesReady: boolean;
  countsReady: boolean;
  webNew: number;
};

const emptySessionStats = {
  cashBalance: 0, sessionInfo: null, sessionCaNet: 0, sessionMargeBrute: 0, sessionTauxMarge: 0,
  sessionNbVentes: 0, sessionDepenses: 0, sessionRemboursements: 0, sessionRetraits: 0,
  sessionPretsClients: 0, sessionEntreesDirectes: 0, sessionEncaissements: 0,
  sessionCreditTotal: 0, sessionCreditCount: 0, sessionResultat: 0,
};

let dashCache: { stats: Stats; shopInfo: ShopInfo | null; key: string } | null = null;

export function Dashboard({ onNavigate, onOpenSubscription }: {
  onNavigate?: (route: string) => void; onOpenSubscription?: () => void;
}) {
  const { tenant, profile, currentSite, onDataChange } = useApp();
  const [period, setPeriod] = useState('today');
  const cacheKey = JSON.stringify([profile?.id, tenant?.id, currentSite?.id, period, new Date().toDateString()]);
  const [snapshot, setSnapshot] = useState(() => dashCache?.key === cacheKey ? dashCache : null);
  const [loadIssue, setLoadIssue] = useState<{ key: string; blocks: string[] } | null>(null);
  const stats = snapshot?.key === cacheKey ? snapshot.stats : null;
  const shopInfo = snapshot?.key === cacheKey ? snapshot.shopInfo : null;
  const viewport = useManagementViewport();
  const desktop = viewport === 'desktop';
  const phone = viewport === 'mobile';

  const [refreshTick, setRefreshTick] = useState(0);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!tenant) return;
    const unsub = onDataChange(
      ['sales', 'sale_payments', 'cash_movements', 'cash_sessions', 'customers', 'suppliers', 'articles', 'stock_levels', 'quotes', 'sale_returns', 'online_orders', 'supplier_orders'],
      () => {
        if (refreshTimer.current) return;
        refreshTimer.current = setTimeout(() => {
          refreshTimer.current = null;
          setRefreshTick(t => t + 1);
        }, 1500); // Coalesce related Realtime events from a single business operation.
      }
    );
    return () => {
      unsub();
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = null;
    };
  }, [tenant?.id, onDataChange]);
  const [balanceHidden, setBalanceHidden] = useState(() => {
    try { return localStorage.getItem('dashboardBalanceHidden') === '1'; } catch { return false; }
  });
  const toggleBalanceHidden = () => {
    setBalanceHidden(prev => {
      const next = !prev;
      try { localStorage.setItem('dashboardBalanceHidden', next ? '1' : '0'); } catch {}
      return next;
    });
  };
  const { can } = usePermissions();
  const canViewStats = can('view_dashboard_stats');
  const timezone = (tenant as { settings?: { timezone?: string } } | null)?.settings?.timezone;
  const week = useDashboardWeek(currentSite?.id, timezone, refreshTick, phone && canViewStats);

  const [showPeriodMenu, setShowPeriodMenu] = useState(false);
  const periodOptions = [
    { value: 'today', label: `Aujourd'hui, ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}` },
    { value: 'yesterday', label: 'Hier' },
    { value: 'this_week', label: 'Cette semaine' },
    { value: 'last_week', label: 'Semaine dernière' },
    { value: 'this_month', label: 'Ce mois' },
    { value: 'last_month', label: 'Mois dernier' },
  ];
  const periodLabel = periodOptions.find(o => o.value === period)?.label || 'Aujourd\'hui';

  const [viewMode, setViewMode] = useState<'period' | 'session'>(() => {
    try { return (localStorage.getItem('dashboard_view_mode') as 'period' | 'session') || 'period'; } catch { return 'period'; }
  });
  const toggleViewMode = (mode: 'period' | 'session') => {
    setViewMode(mode);
    try { localStorage.setItem('dashboard_view_mode', mode); } catch {}
  };

  useEffect(() => {
    if (!tenant || !currentSite) return;
    const sharedSuppliers = (tenant as any)?.settings?.shared_suppliers !== false;
    const sharedArticles = (tenant as any)?.settings?.shared_articles !== false;
    const controller = new AbortController();
    const signal = controller.signal;
    setLoadIssue(null);

    const reportIssue = (block: string, cause: unknown) => {
      if (signal.aborted) return;
      console.error('[Dashboard]', block, cause);
      setLoadIssue(previous => ({ key: cacheKey, blocks: [...(previous?.key === cacheKey ? previous.blocks : []), block] }));
    };

    (async () => {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const yest = new Date(today); yest.setDate(yest.getDate() - 1);

      let periodStart: Date;
      let periodEnd: Date | null;
      if (period === 'yesterday') {
        periodStart = yest;
        periodEnd = today;
      } else if (period === 'this_week') {
        periodStart = new Date(today);
        const dow = periodStart.getDay();
        periodStart.setDate(periodStart.getDate() - (dow === 0 ? 6 : dow - 1));
        periodEnd = null;
      } else if (period === 'last_week') {
        periodStart = new Date(today);
        const dow = periodStart.getDay();
        periodStart.setDate(periodStart.getDate() - (dow === 0 ? 6 : dow - 1) - 7);
        periodEnd = new Date(periodStart);
        periodEnd.setDate(periodEnd.getDate() + 7);
      } else if (period === 'this_month') {
        periodStart = new Date(today.getFullYear(), today.getMonth(), 1);
        periodEnd = null;
      } else if (period === 'last_month') {
        periodStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        periodEnd = new Date(today.getFullYear(), today.getMonth(), 1);
      } else {
        periodStart = today;
        periodEnd = null;
      }

      const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      const siteId = currentSite.id;
      const salesQuery = supabase.from('sales').select('id', { count: 'exact', head: true })
        .eq('tenant_id', tenant.id).eq('site_id', siteId).gte('created_at', periodStart.toISOString()).neq('status', 'cancelled');
      const paymentsQuery = supabase.from('sale_payments').select('amount, sales!inner(site_id)')
        .eq('tenant_id', tenant.id).eq('sales.site_id', siteId).gte('created_at', periodStart.toISOString());
      const movementsQuery = supabase.from('cash_movements').select('kind, amount, reason')
        .eq('tenant_id', tenant.id).eq('site_id', siteId).gte('created_at', periodStart.toISOString());
      if (periodEnd) {
        const end = periodEnd.toISOString();
        salesQuery.lt('created_at', end);
        paymentsQuery.lt('created_at', end);
        movementsQuery.lt('created_at', end);
      }
      const periodFromDate = periodStart.toISOString().slice(0, 10);
      // The dashboard's invoice and cash filters end at midnight exclusively, while the RPC includes its last date.
      const periodLastDate = phone && periodEnd ? new Date(periodEnd.getTime() - 1) : (periodEnd || new Date());
      const periodToDate = periodLastDate.toISOString().slice(0, 10);
      const [sales, financial, payments, movements] = await Promise.all([
        salesQuery.abortSignal(signal),
        supabase.rpc('get_financial_summary', { p_site_id: siteId, p_from: periodFromDate, p_to: periodToDate }).abortSignal(signal),
        paymentsQuery.abortSignal(signal),
        movementsQuery.abortSignal(signal),
      ]);
      if (signal.aborted) return;
      const essentialError = sales.error || financial.error || payments.error || movements.error;
      if (essentialError) throw essentialError;
      if (!financial.data) throw new Error('Missing financial summary');
      const periodRpc = financial.data;
      const periodPayments = payments.data;
      const periodMovs = movements.data;
      const todayPaymentsTotal = (periodPayments || []).reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
      const todayMovIncome = (periodMovs || [])
        .filter((m: any) => m.kind !== 'expense' && m.kind !== 'refund' && m.kind !== 'withdrawal' && m.kind !== 'customer_loan' && m.kind !== 'vault_withdrawal' && m.kind !== 'vault_deposit' && !isSaleSettlementIncome(m.kind, m.reason))
        .reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
      const todayCollected = todayPaymentsTotal + todayMovIncome;
      const periodExpenses = (periodMovs || []).filter((m: any) => m.kind === 'expense').reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
      const periodRefunds = (periodMovs || []).filter((m: any) => m.kind === 'refund').reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
      const periodWithdrawals = (periodMovs || []).filter((m: any) => m.kind === 'withdrawal').reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
      const periodCustomerLoans = (periodMovs || []).filter((m: any) => m.kind === 'customer_loan').reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
      const periodVaultIn = (periodMovs || []).filter((m: any) => m.kind === 'vault_withdrawal').reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
      const periodVaultOut = (periodMovs || []).filter((m: any) => m.kind === 'vault_deposit').reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
      const periodCashBalance = todayCollected + periodVaultIn - periodExpenses - periodRefunds - periodWithdrawals - periodCustomerLoans - periodVaultOut;
      let next: Stats = {
        ...emptySessionStats,
        articlesCount: 0, customersCount: 0, suppliersCount: 0, lowStockCount: 0, outOfStockCount: 0,
        receivables: 0, payables: 0, customersToChase: 0, suppliersToChase: 0,
        pendingQuotes: 0, pendingReturns: 0, webNew: 0, recentSales: [],
        balancesReady: false, stockReady: false, sessionReady: false, countsReady: false,
        ...(dashCache?.key === cacheKey ? dashCache.stats : {}),
        todaySales: Number(periodRpc.ca_net || 0), todayCollected, todayDirectCash: todayMovIncome, todayCount: sales.count || 0,
        todayMargin: Number(periodRpc.marge_brute || 0),
        periodTauxMarge: Number(periodRpc.taux_marge || 0),
        periodMargeBrute: Number(periodRpc.marge_brute || 0),
        periodCharges: Number(periodRpc.charges_exploitation || 0),
        periodResultat: Number(periodRpc.resultat_exploitation || 0),
        periodExpenses, periodRefunds, periodWithdrawals, periodCustomerLoans, periodCashBalance,
      };
      let nextShop = dashCache?.key === cacheKey ? dashCache.shopInfo : null;
      const publish = (patch: Partial<Stats> = {}) => {
        if (signal.aborted) return;
        next = { ...next, ...patch };
        dashCache = { key: cacheKey, stats: next, shopInfo: nextShop };
        setSnapshot(dashCache);
      };
      publish();

      const section = async (name: string, task: () => Promise<void>) => {
        try { await task(); } catch (cause) { reportIssue(name, cause); }
      };

      await Promise.all([
        section('session de caisse', async () => {
          const { data, error } = await supabase.from('cash_sessions').select('id, opening_amount, opened_at, user_id')
            .eq('tenant_id', tenant.id).eq('site_id', siteId).eq('status', 'open').abortSignal(signal);
          if (error) throw error;
          if (signal.aborted) return;
          const currentSession = data.sort((a, b) =>
            Number(b.user_id === profile?.id) - Number(a.user_id === profile?.id)
            || new Date(b.opened_at).getTime() - new Date(a.opened_at).getTime())[0];
          if (!currentSession) {
            publish({ ...emptySessionStats, sessionReady: true });
            return;
          }
          const sessionInfo = { id: currentSession.id, openedAt: currentSession.opened_at, openingAmount: Number(currentSession.opening_amount || 0) };
          const summary = await supabase.rpc('get_session_financial_summary', { p_cash_session_id: currentSession.id }).abortSignal(signal);
          if (summary.error) throw summary.error;
          const sessionFinancials = summary.data || {};
          const cashBalance = sessionInfo.openingAmount + Number(sessionFinancials.encaissements || 0) + Number(sessionFinancials.entrees_directes || 0)
            - Number(sessionFinancials.depenses_session || 0) - Number(sessionFinancials.remboursements || 0)
            - Number(sessionFinancials.retraits || 0) - Number(sessionFinancials.prets_clients || 0);
          publish({
            cashBalance, sessionReady: true,
            sessionCaNet: Number(sessionFinancials.ca_net || 0),
            sessionMargeBrute: Number(sessionFinancials.marge_brute || 0),
            sessionTauxMarge: Number(sessionFinancials.taux_marge || 0),
            sessionNbVentes: Number(sessionFinancials.nb_ventes || 0),
            sessionDepenses: Number(sessionFinancials.depenses_session || 0),
            sessionRemboursements: Number(sessionFinancials.remboursements || 0),
            sessionRetraits: Number(sessionFinancials.retraits || 0),
            sessionPretsClients: Number(sessionFinancials.prets_clients || 0),
            sessionEntreesDirectes: Number(sessionFinancials.entrees_directes || 0),
            sessionEncaissements: Number(sessionFinancials.encaissements || 0),
            sessionCreditTotal: Number(sessionFinancials.credit_sales_total || 0),
            sessionCreditCount: Number(sessionFinancials.credit_sales_count || 0),
            sessionResultat: Number(sessionFinancials.resultat_exploitation || 0),
            sessionInfo,
          });
        }),
        section('créances et dettes', async () => {
          const unpaidOrdersQuery = supabase
            .from('supplier_orders')
            .select('total, paid, supplier_id')
            .eq('tenant_id', tenant.id)
            .neq('status', 'cancelled')
            .limit(5000);
          if (!sharedSuppliers) unpaidOrdersQuery.eq('site_id', siteId);
          const unpaidSalesQuery = supabase
            .from('sales')
            .select('total, paid, customer_id')
            .eq('tenant_id', tenant.id)
            .eq('site_id', siteId)
            .not('customer_id', 'is', null)
            .neq('status', 'cancelled')
            .neq('status', 'paid')
            .limit(5000);
          const [ordersResult, salesResult] = await Promise.all([unpaidOrdersQuery.abortSignal(signal), unpaidSalesQuery.abortSignal(signal)]);
          if (ordersResult.error || salesResult.error) throw ordersResult.error || salesResult.error;
          const unpaidOrders = ordersResult.data;
          const unpaidSales = salesResult.data;
          const payables = (unpaidOrders || []).reduce((s: number, o: any) => {
            const remaining = Number(o.total || 0) - Number(o.paid || 0);
            return s + Math.max(0, remaining);
          }, 0);
          const payablesSupplierIds = new Set(
            (unpaidOrders || []).filter((o: any) => Number(o.total || 0) - Number(o.paid || 0) > 0).map((o: any) => o.supplier_id)
          );
          const payablesSupplierCount = payablesSupplierIds.size;

          const receivables = (unpaidSales || []).reduce((s: number, sale: any) => {
            const remaining = Number(sale.total || 0) - Number(sale.paid || 0);
            return s + Math.max(0, remaining);
          }, 0);
          const receivablesCustomerIds = new Set(
            (unpaidSales || []).filter((s: any) => Number(s.total || 0) - Number(s.paid || 0) > 0).map((s: any) => s.customer_id)
          );
          const customersToChaseCount = receivablesCustomerIds.size;
          publish({ receivables, payables, customersToChase: customersToChaseCount, suppliersToChase: payablesSupplierCount, balancesReady: true });
        }),
        section('stock', async () => {
          const { data, error } = await supabase.rpc('dashboard_stock_counts', {
            p_tenant_id: tenant.id, p_site_id: siteId, p_shared_articles: sharedArticles,
          }).abortSignal(signal).single();
          if (error) throw error;
          if (!data) throw new Error('Missing stock counts');
          const counts = data as { low_stock_count: number | string; out_of_stock_count: number | string };
          publish({ stockReady: true, lowStockCount: Number(counts.low_stock_count), outOfStockCount: Number(counts.out_of_stock_count) });
        }),
        section('compteurs', async () => {
          let articleCount = supabase.from('articles').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant.id).eq('is_active', true);
          if (!sharedArticles) articleCount = articleCount.eq('site_id', siteId);
          let supplierCount = supabase.from('suppliers').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant.id).eq('is_active', true);
          if (!sharedSuppliers) supplierCount = supplierCount.eq('site_id', siteId);
          const results = await Promise.all([
            articleCount, supplierCount,
            supabase.from('customers').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant.id).eq('is_active', true),
            supabase.from('quotes').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant.id).eq('site_id', siteId).in('status', ['draft', 'sent']),
            supabase.from('sale_returns').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant.id).eq('site_id', siteId).eq('status', 'pending'),
          ].map(query => query.abortSignal(signal)));
          const failed = results.find(entry => entry.error);
          if (failed) throw failed.error;
          const [articlesCount, suppliersCount, customersCount, pendingQuotes, pendingReturns] = results.map(result => result.count || 0);
          publish({ countsReady: true, articlesCount, suppliersCount, customersCount, pendingQuotes, pendingReturns });
        }),
        section('boutique en ligne', async () => {
          const [shop, online] = await Promise.all([
            supabase.from('tenants').select('public_slug').eq('id', tenant.id).abortSignal(signal).maybeSingle(),
            supabase.from('online_orders').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant.id).eq('status', 'nouvelle').abortSignal(signal),
          ]);
          if (shop.error || online.error) throw shop.error || online.error;
          if (signal.aborted) return;
          publish({ webNew: online.count || 0 });
          const slug = shop.data?.public_slug;
          if (!slug) { nextShop = null; publish(); return; }
          const settings = await supabase.from('shop_settings').select('is_active').eq('tenant_id', tenant.id).abortSignal(signal).maybeSingle();
          if (settings.error) throw settings.error;
          nextShop = { slug, isActive: settings.data?.is_active ?? false };
          publish();
        }),
        section('dernière vente', async () => {
          const { data, error } = await supabase.from('sales').select('id, sale_number, total, created_at, customers(name)')
            .eq('tenant_id', tenant.id).eq('site_id', siteId).neq('status', 'cancelled').order('created_at', { ascending: false })
            .limit(1).abortSignal(signal);
          if (error) throw error;
          publish({ recentSales: data as unknown as Stats['recentSales'] });
        }),
        desktop ? section('activité récente', async () => {
          const entries = await Promise.all([
            supabase.from('sales').select('id, sale_number, total, created_at, status, site_id, user_id, customers(name), sale_payments(method_name)').eq('tenant_id', tenant.id).eq('site_id', siteId).order('created_at', { ascending: false }).limit(8),
            supabase.from('quotes').select('id, quote_number, total, created_at, status, site_id, user_id, customers(name)').eq('tenant_id', tenant.id).eq('site_id', siteId).order('created_at', { ascending: false }).limit(5),
            sharedSuppliers
              ? supabase.from('supplier_orders').select('id, order_number, total, created_at, status, site_id, user_id, suppliers(name)').eq('tenant_id', tenant.id).order('created_at', { ascending: false }).limit(5)
              : supabase.from('supplier_orders').select('id, order_number, total, created_at, status, site_id, user_id, suppliers(name)').eq('tenant_id', tenant.id).eq('site_id', siteId).order('created_at', { ascending: false }).limit(5),
            supabase.from('online_orders').select('id, order_number, total, created_at, status, customer_name').eq('tenant_id', tenant.id).order('created_at', { ascending: false }).limit(5),
            supabase.from('sale_returns').select('id, return_number, total, created_at, status, site_id, user_id, customers(name)').eq('tenant_id', tenant.id).eq('site_id', siteId).order('created_at', { ascending: false }).limit(3),
            supabase.from('sale_payments').select('id, amount, created_at, method_name, sales!inner(sale_number, site_id, user_id, customers(name))').eq('tenant_id', tenant.id).eq('sales.site_id', siteId).order('created_at', { ascending: false }).limit(5),
            supabase.from('cash_movements').select('id, kind, amount, note, created_at, site_id, user_id, customers(name)').eq('tenant_id', tenant.id).eq('site_id', siteId).in('kind', ['expense', 'refund', 'customer_loan', 'withdrawal', 'deposit', 'customer_prepayment']).order('created_at', { ascending: false }).limit(8),
          ].map(query => query.abortSignal(signal)));
          const failed = entries.find(entry => entry.error);
          if (failed) throw failed.error;
          const [actSales, actQuotes, actSupOrders, actOnline, actReturns, actPayments, actMovements] = entries;
          const recentSales = (actSales.data || []) as any[];
          const recentPayments = (actPayments.data || []) as any[];
          const salesByNumber = new Map(recentSales.map(sale => [sale.sale_number, sale]));
          const paidAtIssue = new Map<string, number>();
          // Initial payments share the sale timestamp when recorded in the same transaction.
          for (const payment of recentPayments) {
            const sale = salesByNumber.get(payment.sales?.sale_number);
            if (sale?.status !== 'paid' || !sale.created_at || payment.created_at !== sale.created_at) continue;
            const amount = Math.round(Number(payment.amount) * 100);
            paidAtIssue.set(sale.id, (paidAtIssue.get(sale.id) ?? 0) + amount);
          }

          // Batch-fetch profile names for all user_ids referenced in activities
          const activityUserIds = new Set<string>();
          for (const s of recentSales) if (s.user_id) activityUserIds.add(s.user_id);
          for (const q of (actQuotes.data || []) as any[]) if (q.user_id) activityUserIds.add(q.user_id);
          for (const o of (actSupOrders.data || []) as any[]) if (o.user_id) activityUserIds.add(o.user_id);
          for (const r of (actReturns.data || []) as any[]) if (r.user_id) activityUserIds.add(r.user_id);
          for (const p of recentPayments) if (p.sales?.user_id) activityUserIds.add(p.sales.user_id);
          for (const m of (actMovements.data || []) as any[]) if (m.user_id) activityUserIds.add(m.user_id);
          let activityProfileMap: Record<string, string> = {};
          if (activityUserIds.size > 0) {
            const { data: actProfiles } = await supabase.from('profiles').select('id, full_name').in('id', Array.from(activityUserIds)).abortSignal(signal);
            for (const p of (actProfiles || []) as any[]) activityProfileMap[p.id] = p.full_name || '';
          }
          const siteNameMap: Record<string, string> = {};
          for (const s of (tenant as any)?.sites || []) siteNameMap[s.id] = s.name;
          if (currentSite) siteNameMap[currentSite.id] = currentSite.name;
          const hasMultiSitesAct = ((tenant as any)?.sites?.length || 0) > 1;

          const activities: ActivityItem[] = [];

          for (const s of recentSales) {
            const client = s.customers?.name || 'Client comptoir';
            const method = s.sale_payments?.[0]?.method_name || '';
            const statusLabel = s.status === 'paid' ? 'Payée' : s.status === 'partial' ? 'Partielle' : s.status === 'cancelled' ? 'Annulée' : 'Créée';
            activities.push({
              id: `sale-${s.id}`,
              type: 'sale',
              title: `Vente ${s.sale_number}`,
              detail: `${client}${method ? ' │ ' + method : ''} │ ${statusLabel}`,
              amount: Number(s.total),
              amountType: s.status === 'cancelled' ? 'negative' : 'positive',
              time: s.created_at,
              route: 'sales',
              siteName: hasMultiSitesAct ? (siteNameMap[s.site_id] || '') : '',
              userName: s.user_id ? (activityProfileMap[s.user_id] || '') : '',
              highlightId: s.id,
            });
          }

          for (const q of (actQuotes.data || []) as any[]) {
            const client = q.customers?.name || 'Client';
            const statusLabel = q.status === 'sent' ? 'Envoyé' : q.status === 'accepted' ? 'Accepté' : q.status === 'converted' ? 'Converti' : 'Brouillon';
            activities.push({
              id: `quote-${q.id}`,
              type: 'quote',
              title: `Devis ${q.quote_number}`,
              detail: `${client} │ ${statusLabel}`,
              amount: Number(q.total),
              amountType: 'neutral',
              time: q.created_at,
              route: 'sales',
              siteName: hasMultiSitesAct ? (siteNameMap[q.site_id] || '') : '',
              userName: q.user_id ? (activityProfileMap[q.user_id] || '') : '',
              highlightId: q.id,
            });
          }

          for (const o of (actSupOrders.data || []) as any[]) {
            const supplier = o.suppliers?.name || 'Fournisseur';
            const statusLabel = o.status === 'delivered' ? 'Livrée' : o.status === 'sent' ? 'Envoyée' : o.status === 'partial' ? 'Partielle' : 'Brouillon';
            activities.push({
              id: `suporder-${o.id}`,
              type: 'supplier_order',
              title: `Commande ${o.order_number}`,
              detail: `${supplier} │ ${statusLabel}`,
              amount: Number(o.total),
              amountType: 'negative',
              time: o.created_at,
              route: 'supplier_orders',
              siteName: hasMultiSitesAct ? (siteNameMap[o.site_id] || '') : '',
              userName: o.user_id ? (activityProfileMap[o.user_id] || '') : '',
              highlightId: o.id,
            });
          }

          for (const o of (actOnline.data || []) as any[]) {
            const client = o.customer_name || 'Client web';
            const statusLabel = o.status === 'nouvelle' ? 'Nouvelle' : o.status === 'en_preparation' ? 'En préparation' : o.status === 'prete' ? 'Prête' : o.status === 'livree' ? 'Livrée' : o.status;
            activities.push({
              id: `online-${o.id}`,
              type: 'online_order',
              title: `Commande en ligne ${o.order_number}`,
              detail: `${client} │ ${statusLabel}`,
              amount: Number(o.total),
              amountType: 'positive',
              time: o.created_at,
              route: 'online_orders',
              highlightId: o.id,
            });
          }

          for (const r of (actReturns.data || []) as any[]) {
            const client = r.customers?.name || 'Client';
            activities.push({
              id: `return-${r.id}`,
              type: 'return',
              title: `Retour ${r.return_number || ''}`,
              detail: `${client} │ ${r.status === 'pending' ? 'En attente' : 'Traité'}`,
              amount: Number(r.total || 0),
              amountType: 'negative',
              time: r.created_at,
              route: 'sales',
              siteName: hasMultiSitesAct ? (siteNameMap[r.site_id] || '') : '',
              userName: r.user_id ? (activityProfileMap[r.user_id] || '') : '',
              highlightId: r.id,
            });
          }

          for (const p of recentPayments) {
            const saleRef = p.sales?.sale_number || '';
            const sale = salesByNumber.get(saleRef);
            const total = sale ? Math.round(Number(sale.total) * 100) : 0;
            if (total > 0 && sale?.created_at && sale.created_at === p.created_at && (paidAtIssue.get(sale.id) ?? 0) >= total) continue;
            const client = p.sales?.customers?.name || 'Client';
            activities.push({
              id: `payment-${p.id}`,
              type: 'payment_received',
              title: `Règlement ${saleRef}`,
              detail: `${client} │ ${p.method_name || 'Espèces'}`,
              amount: Number(p.amount),
              amountType: 'positive',
              time: p.created_at,
              route: 'sales',
              siteName: hasMultiSitesAct ? (siteNameMap[p.sales?.site_id] || '') : '',
              userName: p.sales?.user_id ? (activityProfileMap[p.sales.user_id] || '') : '',
              highlightId: p.sales?.id || p.id,
            });
          }

          for (const m of (actMovements.data || []) as any[]) {
            const kindLabels: Record<string, string> = { expense: 'Sortie', refund: 'Remboursement', customer_loan: 'Prêt client', withdrawal: 'Retrait', deposit: 'Entrée', customer_prepayment: 'Acompte' };
            const label = kindLabels[m.kind] || m.kind;
            const client = m.customers?.name;
            activities.push({
              id: `movement-${m.id}`,
              type: m.kind === 'expense' ? 'expense' : m.kind === 'refund' ? 'return' : 'payment_received',
              title: label,
              detail: `${client ? client + ' │ ' : ''}${m.note || ''}`.replace(/ │ $/, '') || label,
              amount: Number(m.amount),
              amountType: (m.kind === 'deposit' || m.kind === 'customer_prepayment') ? 'positive' : 'negative',
              time: m.created_at,
              route: 'cash_history',
              siteName: hasMultiSitesAct ? (siteNameMap[m.site_id] || '') : '',
              userName: m.user_id ? (activityProfileMap[m.user_id] || '') : '',
              highlightId: m.id,
            });
          }

          activities.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
          const recentActivities = activities.slice(0, 15);
          publish({ recentActivities });
        }) : section('synthèse mensuelle', async () => {
          const from = firstOfMonth.toISOString().slice(0, 10);
          const to = new Date().toISOString().slice(0, 10);
          const monthly = periodFromDate === from && periodToDate === to
            ? financial
            : await supabase.rpc('get_financial_summary', { p_site_id: siteId, p_from: from, p_to: to }).abortSignal(signal);
          if (monthly.error) throw monthly.error;
          publish({ monthSales: Number(monthly.data?.ca_net || 0), monthMarginRate: Number(monthly.data?.taux_marge || 0) });
        }),
      ]);
    })().catch(cause => reportIssue('indicateurs principaux', cause));
    return () => controller.abort();
  }, [tenant, currentSite?.id, profile?.id, refreshTick, period, cacheKey, desktop, phone]);

  const nav = (route: string, ctx?: NavContext) => {
    setNavContext(ctx || null);
    onNavigate?.(route);
  };

  const issues = loadIssue?.key === cacheKey ? loadIssue.blocks : [];
  if (!stats) {
    return (
      <section className={phone ? 'dashboard-phone-loading' : 'neo-dashboard-placeholder px-4 py-5'} aria-busy={issues.length === 0}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className={phone ? 'sr-only' : 'waarwi-inline-page-title text-lg font-semibold text-[var(--w-text)]'}>Tableau de bord</h1>
          {!phone && onOpenSubscription && <SubscriptionPaymentButton onClick={onOpenSubscription} />}
        </div>
        {issues.length > 0 ? (
          <p role="alert" className="mt-2 text-sm text-[var(--w-text-muted)]">
            Indicateurs indisponibles.{' '}
            <button className="underline" onClick={() => setRefreshTick(tick => tick + 1)}>Réessayer</button>
          </p>
        ) : (
          <p role="status" className={phone ? 'sr-only' : 'mt-2 text-xs text-[var(--w-text-muted)]'}>Chargement des indicateurs…</p>
        )}
        {phone && !issues.length && <><div aria-hidden="true" /><div aria-hidden="true" /><div aria-hidden="true" /></>}
      </section>
    );
  }

  const marginPct = can('view_margins') ? Math.round(stats.monthMarginRate || 0) : 0;
  const dayMarginPct = can('view_margins') ? Math.round(stats.periodTauxMarge) : 0;

  return (
    <>
      <h1 className="sr-only">Tableau de bord</h1>
      {issues.length > 0 && (
        <p role="alert" className="neo-dashboard-feedback px-3 py-2 text-xs text-[var(--w-text-muted)]">
          Actualisation indisponible pour {issues.join(', ')}.{' '}
          <button className="underline" onClick={() => setRefreshTick(tick => tick + 1)}>Réessayer</button>
        </p>
      )}
      {!desktop ? <div className={phone ? 'dashboard-phone-content' : 'space-y-2.5'}>
        <MobileDashboard
          stats={stats}
          shopInfo={shopInfo}
          phone={phone}
          canViewStats={canViewStats}
          timezone={timezone}
          week={week}
          marginPct={marginPct}
          dayMarginPct={dayMarginPct}
          nav={nav}
          onOpenSubscription={onOpenSubscription}
          balanceHidden={balanceHidden || !can('view_dashboard_stats')}
          toggleBalanceHidden={toggleBalanceHidden}
          canViewMargin={can('view_margins')}
          viewMode={viewMode}
          toggleViewMode={toggleViewMode}
          period={period}
          setPeriod={setPeriod}
          periodLabel={periodLabel}
          periodOptions={periodOptions}
          showPeriodMenu={showPeriodMenu}
          setShowPeriodMenu={setShowPeriodMenu}
        />
      </div> : <div>
        <DesktopDashboard
          stats={can('view_dashboard_stats') ? stats : { ...stats, todaySales: 0, todayCollected: 0, todayDirectCash: 0, monthSales: 0, cashBalance: 0, receivables: 0, payables: 0, periodTauxMarge: 0, periodMargeBrute: 0, periodCharges: 0, periodResultat: 0, periodExpenses: 0, periodRefunds: 0, periodWithdrawals: 0, periodCustomerLoans: 0, periodCashBalance: 0, sessionCaNet: 0, sessionMargeBrute: 0, sessionTauxMarge: 0, sessionNbVentes: 0, sessionDepenses: 0, sessionRemboursements: 0, sessionRetraits: 0, sessionPretsClients: 0, sessionEntreesDirectes: 0, sessionEncaissements: 0, sessionCreditTotal: 0, sessionCreditCount: 0, sessionResultat: 0 }}
          nav={nav}
          onOpenSubscription={onOpenSubscription}
          period={period}
          setPeriod={setPeriod}
          showPeriodMenu={showPeriodMenu}
          setShowPeriodMenu={setShowPeriodMenu}
          periodOptions={periodOptions}
          periodLabel={periodLabel}
          canViewMargin={can('view_margins')}
          viewMode={viewMode}
          toggleViewMode={toggleViewMode}
        />
      </div>}
    </>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 *  MOBILE DASHBOARD — Ultra-compact Premium Fintech 2026
 * ════════════════════════════════════════════════════════════════════════════ */
function MobileDashboard({
  stats, shopInfo, marginPct, dayMarginPct, nav, onOpenSubscription, phone, week, canViewStats, timezone,
  balanceHidden, toggleBalanceHidden, canViewMargin,
  viewMode, toggleViewMode, period, setPeriod, periodLabel, periodOptions, showPeriodMenu, setShowPeriodMenu,
}: any) {
  const { tenant, currentSite, sites, setCurrentSite } = useApp();

  // ── Subscription info ─────────────────────────────────────────────────
  const [subInfo, setSubInfo] = useState<{ planName: string; status: string; startsAt: string | null; expiresAt: string | null; price: number; billingCycle: string } | null>(null);
  useEffect(() => {
    if (!tenant) return;
    const planCode = (tenant as any)?.plan || (tenant as any)?.selected_plan_code;
    const approvalStatus = (tenant as any)?.approval_status;
    const trialStart = (tenant as any)?.trial_start_date || null;
    const trialEnd = (tenant as any)?.trial_end_date || null;
    const subStart = (tenant as any)?.subscription_start_date || null;
    const planExpires = (tenant as any)?.plan_expires_at || null;
    const billingCycle = (tenant as any)?.billing_cycle || 'monthly';
    const now = Date.now();

    let status: string;
    let startsAt: string | null;
    let expiresAt: string | null;

    if (approvalStatus !== 'approved') {
      status = 'pending_review';
      startsAt = null;
      expiresAt = null;
    } else if (billingCycle === 'lifetime') {
      status = 'active';
      startsAt = subStart || trialStart;
      expiresAt = null;
    } else if (trialEnd && new Date(trialEnd).getTime() > now) {
      status = 'trial_active';
      startsAt = trialStart;
      expiresAt = trialEnd;
    } else if (planExpires && new Date(planExpires).getTime() < now) {
      status = 'expired';
      startsAt = subStart || trialStart;
      expiresAt = planExpires;
    } else {
      status = 'active';
      startsAt = subStart || trialStart;
      expiresAt = planExpires;
    }

    if (planCode) {
      supabase.from('plans').select('name, price_monthly, price_yearly, price_lifetime').eq('code', planCode).maybeSingle().then(({ data }) => {
        const price = billingCycle === 'lifetime' ? (data?.price_lifetime || 0) : billingCycle === 'yearly' ? (data?.price_yearly || 0) : (data?.price_monthly || 0);
        setSubInfo({ planName: data?.name || planCode, status, startsAt, expiresAt, price, billingCycle });
      });
    } else {
      setSubInfo({ planName: 'Standard', status, startsAt, expiresAt, price: 0, billingCycle });
    }
  }, [tenant]);

  // ── Multi-site overview ────────────────────────────────────────────────
  type SiteStat = { id: string; name: string; todaySales: number; todayCollected: number; todayDirectCash: number; salesCount: number; cashBalance: number; openingAmount: number; sessionOpen: boolean; expenses: number };
  const [multiSiteStats, setMultiSiteStats] = useState<SiteStat[]>([]);
  const hasMultiSites = sites.length > 1;

  useEffect(() => {
    if (!hasMultiSites || !tenant) return;
    let cancelled = false;
    (async () => {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      let pStart = today; let pEnd: Date | null = null;
      if (period === 'yesterday') { pStart = new Date(today); pStart.setDate(pStart.getDate() - 1); pEnd = today; }
      else if (period === 'this_week') { pStart = new Date(today); const d = pStart.getDay(); pStart.setDate(pStart.getDate() - (d === 0 ? 6 : d - 1)); }
      else if (period === 'last_week') { pStart = new Date(today); const d = pStart.getDay(); pStart.setDate(pStart.getDate() - (d === 0 ? 6 : d - 1) - 7); pEnd = new Date(pStart); pEnd.setDate(pEnd.getDate() + 7); }
      else if (period === 'this_month') { pStart = new Date(today.getFullYear(), today.getMonth(), 1); }
      else if (period === 'last_month') { pStart = new Date(today.getFullYear(), today.getMonth() - 1, 1); pEnd = new Date(today.getFullYear(), today.getMonth(), 1); }
      const results: SiteStat[] = [];
      for (const site of sites) {
        const session = (await getOperationalCashContext(site.id)).session;
        const salesQ = supabase.from('sales').select('total').eq('tenant_id', tenant.id).eq('site_id', site.id).gte('created_at', pStart.toISOString()).in('status', ['paid', 'partial', 'validated']);
        if (pEnd) salesQ.lt('created_at', pEnd.toISOString());
        const pmtQ = supabase.from('sale_payments').select('amount, sales!inner(site_id)').eq('tenant_id', tenant.id).eq('sales.site_id', site.id).gte('created_at', pStart.toISOString());
        if (pEnd) pmtQ.lt('created_at', pEnd.toISOString());
        const movQ = supabase.from('cash_movements').select('kind, amount, reason').eq('tenant_id', tenant.id).eq('site_id', site.id).gte('created_at', pStart.toISOString());
        if (pEnd) movQ.lt('created_at', pEnd.toISOString());
        const [{ data: salesData }, { data: collectedPmts }, { data: collectedMovs }, { data: sfData }] = await Promise.all([
          salesQ,
          pmtQ,
          movQ,
          session ? supabase.rpc('get_session_financial_summary', { p_cash_session_id: session.id }) : Promise.resolve({ data: null }),
        ]);
        const sf: any = sfData || {};
        const salesCount = (salesData || []).length;
        const todaySales = (salesData || []).reduce((s: number, r: any) => s + Number(r.total), 0);
        const todayDirectCash = (collectedMovs || []).filter((m: any) => m.kind !== 'expense' && m.kind !== 'refund' && m.kind !== 'withdrawal' && m.kind !== 'customer_loan' && m.kind !== 'vault_withdrawal' && m.kind !== 'vault_deposit' && !isSaleSettlementIncome(m.kind, m.reason)).reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
        const todayCollected = (collectedPmts || []).reduce((s: number, p: any) => s + Number(p.amount || 0), 0) + todayDirectCash;
        const periodExpenses = (collectedMovs || []).filter((m: any) => m.kind === 'expense').reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
        const periodRefunds = (collectedMovs || []).filter((m: any) => m.kind === 'refund').reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
        const periodWithdrawals = (collectedMovs || []).filter((m: any) => m.kind === 'withdrawal').reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
        const periodLoans = (collectedMovs || []).filter((m: any) => m.kind === 'customer_loan').reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
        const periodCashBalance = todayCollected - periodExpenses - periodRefunds - periodWithdrawals - periodLoans;
        const openingAmount = session ? Number(session.opening_amount || 0) : 0;
        const sessionEncaissements = Number(sf.encaissements || 0);
        const sessionEntrees = Number(sf.entrees_directes || 0);
        const sessionDepenses = Number(sf.depenses_session || 0);
        const sessionRemboursements = Number(sf.remboursements || 0);
        const sessionRetraits = Number(sf.retraits || 0);
        const sessionPrets = Number(sf.prets_clients || 0);
        const sessionTotalOutflows = sessionDepenses + sessionRemboursements + sessionRetraits + sessionPrets;
        const sessionCashBalance = session ? openingAmount + sessionEncaissements + sessionEntrees - sessionTotalOutflows : 0;
        const sessionSales = Number(sf.ventes_validees || 0);
        const sessionCollected = sessionEncaissements + sessionEntrees;
        const sessionSalesCount = Number(sf.nb_ventes || 0);
        results.push({
          id: site.id, name: site.name,
          todaySales: viewMode === 'session' ? sessionSales : todaySales,
          todayCollected: viewMode === 'session' ? sessionCollected : todayCollected,
          todayDirectCash: viewMode === 'session' ? sessionEntrees : todayDirectCash,
          salesCount: viewMode === 'session' ? sessionSalesCount : salesCount,
          cashBalance: viewMode === 'session' ? sessionCashBalance : periodCashBalance,
          openingAmount,
          sessionOpen: !!session,
          expenses: viewMode === 'session' ? sessionTotalOutflows : periodExpenses,
        });
      }
      if (!cancelled) setMultiSiteStats(results);
    })();
    return () => { cancelled = true; };
  }, [hasMultiSites, tenant?.id, sites.length, stats.todaySales, viewMode, period]);

  // ── Web order notification (blink + sound) ──────────────────────────────
  const prevWebNew = useRef(stats.webNew);
  const [, setWebBlink] = useState(false);

  // ── Share shop modal ─────────────────────────────────────────────────────
  const [shareOpen, setShareOpen] = useState(false);
  const [waNumber, setWaNumber] = useState('');
  const [copied, setCopied] = useState(false);
  const shopUrl = shopInfo?.slug ? `${window.location.origin}/shop/${shopInfo.slug}` : '';


  const copyLink = () => {
    navigator.clipboard.writeText(shopUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const sendWhatsApp = () => {
    const clean = waNumber.replace(/\D/g, '');
    if (!clean) return;
    const msg = encodeURIComponent(`Bonjour ! Voici le lien de notre boutique en ligne : ${shopUrl}`);
    window.open(`https://wa.me/${clean}?text=${msg}`, '_blank');
  };

  useEffect(() => {
    if (stats.webNew > 0 && stats.webNew >= prevWebNew.current) {
      setWebBlink(true);
      // Try to play a notification sound (short beep via AudioContext)
      try {
        const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.4);
      } catch { /* AudioContext blocked is fine */ }
    }
    if (stats.webNew === 0) setWebBlink(false);
    prevWebNew.current = stats.webNew;
  }, [stats.webNew]);

  return (
    <div className={phone ? 'dashboard-phone-content' : 'dashboard-compact space-y-0 animate-fade-in pb-16 sm:pb-2'}>
      {phone ? (
        <DashboardPhone
          stats={stats}
          subscription={subInfo}
          stores={sites}
          activeSiteId={currentSite?.id}
          storeStats={multiSiteStats}
          onSelectStore={setCurrentSite}
          canViewStats={canViewStats}
          canViewMargin={canViewMargin}
          balanceHidden={balanceHidden}
          onToggleBalance={toggleBalanceHidden}
          week={week}
          timezone={timezone}
          view={viewMode}
          onChangeView={toggleViewMode}
          period={period}
          periodLabel={periodLabel}
          periodOptions={periodOptions}
          onChangePeriod={setPeriod}
          onOpenSubscription={onOpenSubscription}
          onShareShop={shopUrl && shopInfo?.isActive ? () => setShareOpen(true) : undefined}
          nav={nav}
        />
      ) : <>


      {/* ── SUBSCRIPTION INFO (discrete) ── */}
      <div className="dashboard-compact-subscription col-span-full flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 px-1">
      {subInfo && (
        <button onClick={() => nav('settings', { target: 'subscription' })} className="min-w-0 text-left">
          <span className="text-[0.625rem] text-[var(--w-text-muted)]">
            Plan {subInfo.planName}
            {subInfo.expiresAt && (
              <>
                {' │ '}
                <span className={(() => {
                  const days = Math.ceil((new Date(subInfo.expiresAt).getTime() - Date.now()) / 86400000);
                  return days <= 0 ? 'text-[var(--w-error)]' : '';
                })()}>
                  {(() => {
                    const days = Math.ceil((new Date(subInfo.expiresAt).getTime() - Date.now()) / 86400000);
                    if (days <= 0) return 'Expiré';
                    return `jusqu'au ${new Date(subInfo.expiresAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`;
                  })()}
                </span>
              </>
            )}
            {subInfo.billingCycle === 'lifetime' && ' │ À vie'}
          </span>
        </button>
      )}

      {onOpenSubscription && <SubscriptionPaymentButton onClick={onOpenSubscription} />}
      </div>

      {/* ── VIEW MODE TABS ── */}
      <div className="dashboard-compact-tabs flex items-center gap-6 px-1">
        <button
          onClick={() => toggleViewMode('period')}
          className={`relative pb-2 text-[0.6875rem] font-semibold uppercase tracking-wide transition-colors ${
            viewMode === 'period'
              ? 'text-[var(--w-text)]'
              : 'text-[var(--w-text-muted)]'
          }`}
        >
          Période
          {viewMode === 'period' && <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--w-accent)] rounded-full" />}
        </button>
        <button
          onClick={() => toggleViewMode('session')}
          className={`relative pb-2 text-[0.6875rem] font-semibold uppercase tracking-wide transition-colors ${
            viewMode === 'session'
              ? 'text-[var(--w-text)]'
              : 'text-[var(--w-text-muted)]'
          }`}
        >
          Session
          {viewMode === 'session' && <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--w-accent)] rounded-full" />}
        </button>
      </div>

      {/* ── PERIOD SELECTOR (only in period mode) ── */}
      {viewMode === 'period' && (
        <div className="dashboard-compact-period relative">
          <button
            onClick={() => setShowPeriodMenu(!showPeriodMenu)}
            className="w-full flex items-center justify-between px-1 py-2 border-b border-[var(--w-separator-l)] active:bg-[var(--w-hover)] transition-colors"
          >
            <div className="flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-[var(--w-text-muted)]" />
              <span className="text-[0.6875rem] font-semibold text-[var(--w-text-sec)]">{periodLabel}</span>
            </div>
            <ChevronRight className={`w-3.5 h-3.5 text-[var(--w-text-muted)] transition-transform ${showPeriodMenu ? 'rotate-90' : ''}`} />
          </button>
          {showPeriodMenu && (
            <div className="neo-dashboard-popover absolute top-full left-0 right-0 mt-1 rounded-xl border z-50 py-1 animate-fade-in">
              {periodOptions.map((opt: any) => (
                <button
                  key={opt.value}
                  onClick={() => { setPeriod(opt.value); setShowPeriodMenu(false); }}
                  className={`w-full text-left px-3.5 py-2 text-[0.6875rem] font-semibold transition-colors ${
                    period === opt.value ? 'text-[var(--w-text)] bg-[var(--w-hover)]' : 'text-[var(--w-text-muted)] hover:bg-[var(--w-hover)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {viewMode === 'session' && !stats.sessionReady ? (
        <p role="status" className="col-span-full py-4 text-xs text-[var(--w-text-muted)]">Données de caisse en attente…</p>
      ) : viewMode === 'session' && !stats.sessionInfo ? (
        <div className="neo-dashboard-panel dashboard-compact-panel col-span-full mt-4 rounded-[18px] bg-[var(--w-bg)] p-6 text-center">
          <div className="w-14 h-14 mx-auto rounded-full bg-[var(--w-hover)] flex items-center justify-center mb-3">
            <Wallet className="w-6 h-6 text-[var(--w-text-muted)]" />
          </div>
          <p className="text-sm font-bold text-[var(--w-text-sec)]">Aucune session de caisse ouverte</p>
          <p className="text-xs text-[var(--w-text-muted)] mt-1">Ouvrez une session au POS pour voir les données de session.</p>
          <button onClick={() => nav('pos')} className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--w-accent)] text-[var(--w-accent-text)] text-xs font-bold">
            <Store className="w-3.5 h-3.5" /> Ouvrir le POS
          </button>
        </div>
      ) : (
      <button
        onClick={() => nav('sales')}
        className="neo-dashboard-panel dashboard-compact-panel col-span-full w-full text-left relative overflow-hidden rounded-xl p-3.5 mt-4 active:scale-[0.985] transition-transform duration-200"
      >
        <div className="relative">
          {/* Header row */}
          <div className="flex items-center justify-between mb-1.5">
            {viewMode === 'session' && (
              <span className={`text-[0.5625rem] font-bold uppercase tracking-[0.15em] text-[var(--w-text-muted)]`}>Session de caisse</span>
            )}
            {viewMode !== 'session' && <div />}
            <div className="flex items-center gap-2">
              {shopInfo?.isActive && shopUrl && (
                <button
                  onClick={(e) => { e.stopPropagation(); setShareOpen(true); }}
                  className="active:scale-90 transition-transform"
                  aria-label="Partager la boutique"
                >
                  <Share2 className={`w-3 h-3 text-[var(--w-text-muted)]`} />
                </button>
              )}
              <button
                onClick={(e) => { e.stopPropagation(); toggleBalanceHidden(); }}
                className="active:scale-90 transition-transform"
              >
                {balanceHidden
                  ? <Eye className={`w-3 h-3 text-[var(--w-text-muted)]`} />
                  : <EyeOff className={`w-3 h-3 text-[var(--w-text-muted)]`} />}
              </button>

            </div>
          </div>

          {/* Main amount + delta */}
          <div className="flex items-end gap-3 mb-2.5">
            <div className={`dashboard-compact-amount num font-black leading-none tracking-tight text-[var(--w-text)]`}>
              {balanceHidden ? '••••••' : formatFCFA(viewMode === 'session' ? stats.sessionCaNet : stats.todayCollected)}
            </div>
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className={`text-[0.5rem] num text-[var(--w-text-muted)]`}>{viewMode === 'session' ? stats.sessionNbVentes : stats.todayCount} ticket{(viewMode === 'session' ? stats.sessionNbVentes : stats.todayCount) > 1 ? 's' : ''}</span>
            </div>
          </div>

          {/* Stats rows list */}
          <div style={{ borderTop: '1px solid var(--w-separator)' }} className="pt-2 space-y-0">

            {/* Session info */}
            {stats.sessionInfo && (
              <div className={`flex items-center gap-1 mb-1.5 text-[0.5rem] font-semibold uppercase tracking-[0.1em] text-[var(--w-text-muted)]`}>
                <Clock className="w-2.5 h-2.5" />
                Session depuis {new Date(stats.sessionInfo.openedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
              </div>
            )}

            {viewMode === 'session' ? (<>
            {/* SESSION: Encaissements */}
            <div className="flex items-center justify-between py-1.5" style={{ borderBottom: '1px solid var(--w-separator)' }}>
              <div className="flex items-center gap-2">
                <Wallet className={`w-2.5 h-2.5 text-[var(--w-text-sec)]`} />
                <span className={`text-[0.5625rem] font-bold uppercase tracking-[0.07em] text-[var(--w-text-sec)]`}>Encaissements</span>
              </div>
              <span className={`num text-[0.8125rem] font-black text-[var(--w-text)]`}>
                {balanceHidden ? '•••' : formatFCFA(stats.sessionEncaissements)}
              </span>
            </div>
            {/* SESSION: Marge brute */}
            {canViewMargin && (
            <div className="flex items-center justify-between py-1.5" style={{ borderBottom: '1px solid var(--w-separator)' }}>
              <div className="flex items-center gap-2">
                <TrendingUp className={`w-2.5 h-2.5 text-[var(--w-text-sec)]`} />
                <span className={`text-[0.5625rem] font-bold uppercase tracking-[0.07em] text-[var(--w-text-sec)]`}>Marge brute</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`num text-[0.8125rem] font-black text-[var(--w-text)]`}>
                  {balanceHidden ? '•••' : formatFCFA(stats.sessionMargeBrute)}
                </span>
                {stats.sessionTauxMarge > 0 && <span className={`text-[0.5rem] font-bold num text-[var(--w-text-muted)]`}>{Math.round(stats.sessionTauxMarge)}%</span>}
              </div>
            </div>
            )}
            {/* SESSION: Ventes à crédit */}
            {stats.sessionCreditCount > 0 && (
            <div className="flex items-center justify-between py-1.5" style={{ borderBottom: '1px solid var(--w-separator)' }}>
              <div className="flex items-center gap-2">
                <Users className={`w-2.5 h-2.5 text-[var(--w-warning)]`} />
                <span className={`text-[0.5625rem] font-bold uppercase tracking-[0.07em] text-[var(--w-text-sec)]`}>Ventes à crédit</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`num text-[0.8125rem] font-black text-[var(--w-warning)]`}>
                  {balanceHidden ? '•••' : formatFCFA(stats.sessionCreditTotal)}
                </span>
                <span className={`text-[0.5rem] font-bold num text-[var(--w-text-muted)]`}>{stats.sessionCreditCount}</span>
              </div>
            </div>
            )}
            {/* SESSION: Dépenses */}
            <div className="flex items-center justify-between py-1.5" style={{ borderBottom: '1px solid var(--w-separator)' }}>
              <div className="flex items-center gap-2">
                <ArrowUpLeft className={`w-2.5 h-2.5 text-[var(--w-error)]`} />
                <span className={`text-[0.5625rem] font-bold uppercase tracking-[0.07em] text-[var(--w-text-sec)]`}>Dépenses</span>
              </div>
              <span className={`num text-[0.8125rem] font-black text-[var(--w-text)]`}>
                {balanceHidden ? '•••' : formatFCFA(stats.sessionDepenses)}
              </span>
            </div>
            {/* SESSION: Caisse théorique */}
            <div className="flex items-center justify-between py-1.5" style={{ borderBottom: '1px solid var(--w-separator)' }}>
              <div className="flex items-center gap-2">
                <Wallet className={`w-2.5 h-2.5 text-[var(--w-text-sec)]`} />
                <span className={`text-[0.5625rem] font-bold uppercase tracking-[0.07em] text-[var(--w-text-sec)]`}>Caisse théorique</span>
              </div>
              <span className={`num text-[0.8125rem] font-black text-[var(--w-text)]`}>
                {balanceHidden ? '•••' : formatFCFA((stats.sessionInfo?.openingAmount || 0) + stats.sessionEncaissements + stats.sessionEntreesDirectes - stats.sessionDepenses - stats.sessionRemboursements - stats.sessionRetraits - stats.sessionPretsClients)}
              </span>
            </div>
            </>) : (<>
            {/* PÉRIODE: CA net */}
            <div className="flex items-center justify-between py-1.5" style={{ borderBottom: '1px solid var(--w-separator)' }}>
              <div className="flex items-center gap-2">
                <Receipt className={`w-2.5 h-2.5 text-[var(--w-text-sec)]`} />
                <span className={`text-[0.5625rem] font-bold uppercase tracking-[0.07em] text-[var(--w-text-sec)]`}>CA net</span>
              </div>
              <span className={`num text-[0.8125rem] font-black text-[var(--w-text)]`}>
                {balanceHidden ? '•••' : formatFCFA(stats.todaySales)}
              </span>
            </div>
            {/* PÉRIODE: Encaissements directs */}
            <div className="flex items-center justify-between py-1.5" style={{ borderBottom: '1px solid var(--w-separator)' }}>
              <div className="flex items-center gap-2">
                <Wallet className={`w-2.5 h-2.5 text-[var(--w-text-sec)]`} />
                <span className={`text-[0.5625rem] font-bold uppercase tracking-[0.07em] text-[var(--w-text-sec)]`}>Encaiss. directs</span>
              </div>
              <span className={`num text-[0.8125rem] font-black text-[var(--w-text)]`}>
                {balanceHidden ? '•••' : formatFCFA(stats.todayDirectCash)}
              </span>
            </div>
            {/* PÉRIODE: Dépenses */}
            <div className="flex items-center justify-between py-1.5" style={{ borderBottom: '1px solid var(--w-separator)' }}>
              <div className="flex items-center gap-2">
                <ArrowUpLeft className={`w-2.5 h-2.5 text-[var(--w-error)]`} />
                <span className={`text-[0.5625rem] font-bold uppercase tracking-[0.07em] text-[var(--w-text-sec)]`}>Dépenses</span>
              </div>
              <span className={`num text-[0.8125rem] font-black text-[var(--w-text)]`}>
                {balanceHidden ? '•••' : formatFCFA(stats.periodExpenses)}
              </span>
            </div>
            {/* PÉRIODE: Solde caisse */}
            <div className="flex items-center justify-between py-1.5" style={{ borderBottom: '1px solid var(--w-separator)' }}>
              <div className="flex items-center gap-2">
                <Wallet className={`w-2.5 h-2.5 text-[var(--w-text-sec)]`} />
                <span className={`text-[0.5625rem] font-bold uppercase tracking-[0.07em] text-[var(--w-text-sec)]`}>Solde caisse</span>
              </div>
              <span className={`num text-[0.8125rem] font-black text-[var(--w-text)]`}>
                {balanceHidden ? '•••' : formatFCFA(stats.periodCashBalance)}
              </span>
            </div>
            </>)}

            {/* CRÉANCES CLIENTS row - period only */}
            {viewMode !== 'session' && stats.receivables > 0 && (
              <div className="flex items-center justify-between py-1.5" style={{ borderBottom: '1px solid var(--w-separator)' }}>
                <div className="flex items-center gap-2">
                  <Users className={`w-2.5 h-2.5 text-[var(--w-warning)]`} />
                  <span className={`text-[0.5625rem] font-bold uppercase tracking-[0.07em] text-[var(--w-text-sec)]`}>Créances</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`num text-[0.8125rem] font-black text-[var(--w-warning)]`}>
                    {balanceHidden ? '•••' : stats.balancesReady ? formatFCFA(stats.receivables) : '—'}
                  </span>
                  <span className={`text-[0.5rem] font-bold num text-[var(--w-text-muted)]`}>{stats.balancesReady ? stats.customersToChase : '—'} client{stats.customersToChase > 1 ? 's' : ''}</span>
                </div>
              </div>
            )}

            {/* MARGE DU JOUR row - period only */}
            {viewMode !== 'session' && !balanceHidden && dayMarginPct > 0 && (
              <div className="flex items-center justify-between py-1.5" style={{ borderBottom: '1px solid var(--w-separator)' }}>
                <div className="flex items-center gap-2">
                  <TrendingUp className={`w-2.5 h-2.5 text-[var(--w-text-sec)]`} />
                  <span className={`text-[0.5625rem] font-bold uppercase tracking-[0.07em] text-[var(--w-text-sec)]`}>Marge jour</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`num text-[0.8125rem] font-black text-[var(--w-text)]`}>
                    {formatFCFA(stats.todayMargin)}
                  </span>
                  <span className={`text-[0.5rem] font-bold num text-[var(--w-text-muted)]`}>{dayMarginPct}%</span>
                </div>
              </div>
            )}

            {/* MOIS row */}
            {!balanceHidden && (
              <div className="flex items-center justify-between py-1.5">
                <div className="flex items-center gap-2">
                  <BarChart3 className={`w-2.5 h-2.5 text-[var(--w-text-muted)]`} />
                  <span className={`text-[0.5625rem] font-bold uppercase tracking-[0.07em] text-[var(--w-text-muted)]`}>CA du mois</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`num text-[0.8125rem] font-black text-[var(--w-text-sec)]`}>{stats.monthSales == null ? '—' : formatCompactFCFA(stats.monthSales)}</span>
                  {marginPct > 0 && <span className={`text-[0.5rem] font-bold num text-[var(--w-text-muted)]`}>marge {marginPct}%</span>}
                </div>
              </div>
            )}
          </div>
        </div>
      </button>
      )}

      {/* ── MULTI-SITE STRIP (mobile) — compact list ── */}
      {sites.length > 1 && multiSiteStats.length > 0 && (
        <div className="dashboard-compact-panel col-span-full pt-4">
          <div className="flex items-center justify-between px-1 mb-2">
            <span className="text-[0.625rem] font-bold text-[var(--w-text)] uppercase tracking-wider">Magasins</span>
            <span className="text-[0.5625rem] font-semibold text-[var(--w-text-muted)] num">Total: {formatCompactFCFA(multiSiteStats.reduce((s, x) => s + (viewMode === 'session' && !x.sessionOpen ? 0 : x.todayCollected), 0))}</span>
          </div>
          <div className="border-t border-[var(--w-separator-l)]" />
          <div className="dashboard-compact-stores divide-y divide-[var(--w-separator-l)]">
            {multiSiteStats.map(site => {
              const isCurrent = site.id === currentSite?.id;
              return (
                <button
                  key={site.id}
                  onClick={() => { const s = sites.find((x: any) => x.id === site.id); if (s) setCurrentSite(s); }}
                  className={`w-full px-3.5 py-2.5 text-left active:bg-[var(--w-hover)] transition-colors ${isCurrent ? 'bg-[var(--w-hover)]' : ''}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${site.sessionOpen ? 'bg-[var(--w-accent)]' : 'bg-[var(--w-text-muted)]'}`} />
                      <span className={`text-[0.6875rem] truncate ${isCurrent ? 'font-bold text-[var(--w-text)]' : 'font-semibold text-[var(--w-text-sec)]'}`}>{site.name}</span>
                      {isCurrent && <span className="text-[0.5rem] font-bold text-[var(--w-text)] bg-[var(--w-separator)] px-1 py-0.5 rounded shrink-0">Actif</span>}
                    </div>
                    <span className={`text-[0.625rem] font-bold ${site.sessionOpen ? 'text-[var(--w-text-sec)]' : 'text-[var(--w-text-muted)]'}`}>{site.sessionOpen ? 'Ouverte' : 'Fermée'}</span>
                  </div>
                  <div className="flex items-center gap-3 ml-3">
                    <span className="text-[0.5625rem] text-[var(--w-text-muted)]">Facturé <span className="font-bold text-[var(--w-text-sec)] num">{viewMode === 'session' && !site.sessionOpen ? '--' : formatCompactFCFA(site.todaySales)}</span></span>
                    <span className="text-[0.5625rem] text-[var(--w-text-muted)]">Encaissé <span className="font-bold text-[var(--w-text)] num">{viewMode === 'session' && !site.sessionOpen ? '--' : formatCompactFCFA(site.todayCollected)}</span></span>
                    <span className="text-[0.5625rem] text-[var(--w-text-muted)]">Dép. <span className="font-bold text-[var(--w-error)] num">{viewMode === 'session' && !site.sessionOpen ? '--' : (site.expenses > 0 ? `-${formatCompactFCFA(site.expenses)}` : '0')}</span></span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── FINANCES ── */}
      <div className="dashboard-compact-panel pt-4">
        <div className="flex items-center justify-between px-1 mb-2">
          <span className="text-[0.625rem] font-bold text-[var(--w-text)] uppercase tracking-wider">Finances</span>
          <button onClick={() => nav('accounting')} className="text-[0.5625rem] font-semibold text-[var(--w-text-muted)] flex items-center gap-0.5">
            Voir tout <ChevronRight className="w-2.5 h-2.5" />
          </button>
        </div>
        <div className="border-t border-[var(--w-separator-l)]" />
        <span className="text-[0.5rem] font-semibold text-[var(--w-text-muted)] uppercase tracking-wider px-1 pt-2 block">Situation actuelle</span>
        <div className="grid grid-cols-2 mt-1">
          <button onClick={() => nav('tiers', { target: 'receivables' })} className="px-1 py-2.5 text-left active:bg-[var(--w-hover)] transition-colors border-r border-[var(--w-separator-l)]">
            <div className="text-[0.5625rem] text-[var(--w-text-muted)] font-medium mb-0.5">Créances</div>
            <div className="num text-[0.9375rem] font-black text-[var(--w-text)] leading-tight">{balanceHidden ? '•••' : stats.balancesReady ? formatFCFA(stats.receivables) : '—'}</div>
            <div className="text-[0.5625rem] text-[var(--w-text-muted)] mt-0.5">{stats.balancesReady ? stats.customersToChase : '—'} client{stats.customersToChase > 1 ? 's' : ''}</div>
          </button>
          <button onClick={() => nav('supplier_orders', { target: 'payables' })} className="px-3 py-2.5 text-left active:bg-[var(--w-hover)] transition-colors">
            <div className="text-[0.5625rem] text-[var(--w-text-muted)] font-medium mb-0.5">Fournisseurs</div>
            <div className="num text-[0.9375rem] font-black text-[var(--w-text)] leading-tight">{balanceHidden ? '•••' : stats.balancesReady ? formatFCFA(stats.payables) : '—'}</div>
            <div className="text-[0.5625rem] text-[var(--w-text-muted)] mt-0.5">{stats.balancesReady ? stats.suppliersToChase : '—'} fournisseur{stats.suppliersToChase > 1 ? 's' : ''}</div>
          </button>
        </div>
      </div>

      {/* ── ALERTES ── */}
      {(stats.lowStockCount > 0 || stats.outOfStockCount > 0 || stats.pendingQuotes > 0) && (
        <div className="dashboard-compact-panel dashboard-compact-alerts pt-4">
          <div className="flex items-center justify-between px-1 mb-2">
            <span className="text-[0.625rem] font-bold text-[var(--w-text)] uppercase tracking-wider">Alertes</span>
            <button onClick={() => nav('stock')} className="text-[0.5625rem] font-semibold text-[var(--w-text-muted)] flex items-center gap-0.5">
              Voir tout <ChevronRight className="w-2.5 h-2.5" />
            </button>
          </div>
          <div className="border-t border-[var(--w-separator-l)]" />
          <div className="divide-y divide-[var(--w-separator-l)]">
            {stats.outOfStockCount > 0 && (
              <button onClick={() => nav('stock', { target: 'outOfStock' })} className="w-full px-1 py-2.5 text-left flex items-center gap-2.5 active:bg-[var(--w-hover)] transition-colors">
                <AlertTriangle className="w-3 h-3 text-[var(--w-error)] shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-[0.6875rem] font-semibold text-[var(--w-text)]">{stats.outOfStockCount} rupture{stats.outOfStockCount > 1 ? 's' : ''} de stock</div>
                  <div className="text-[0.5625rem] text-[var(--w-text-muted)]">À commander d'urgence</div>
                </div>
                <ChevronRight className="w-3 h-3 text-[var(--w-text-muted)] shrink-0" />
              </button>
            )}
            {stats.lowStockCount > 0 && (
              <button onClick={() => nav('stock', { target: 'lowStock' })} className="w-full px-1 py-2.5 text-left flex items-center gap-2.5 active:bg-[var(--w-hover)] transition-colors">
                <AlertTriangle className="w-3 h-3 text-[var(--w-warning)] shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-[0.6875rem] font-semibold text-[var(--w-text)]">{stats.lowStockCount} stock{stats.lowStockCount > 1 ? 's' : ''} bas</div>
                  <div className="text-[0.5625rem] text-[var(--w-text-muted)]">Seuil minimum atteint</div>
                </div>
                <ChevronRight className="w-3 h-3 text-[var(--w-text-muted)] shrink-0" />
              </button>
            )}
            {stats.pendingQuotes > 0 && (
              <button onClick={() => nav('billing', { target: 'quotes' })} className="w-full px-1 py-2.5 text-left flex items-center gap-2.5 active:bg-[var(--w-hover)] transition-colors">
                <FileText className="w-3 h-3 text-[var(--w-text-sec)] shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-[0.6875rem] font-semibold text-[var(--w-text)]">{stats.pendingQuotes} devis en attente</div>
                  <div className="text-[0.5625rem] text-[var(--w-text-muted)]">À traiter</div>
                </div>
                <ChevronRight className="w-3 h-3 text-[var(--w-text-muted)] shrink-0" />
              </button>
            )}
          </div>
        </div>
      )}


      {/* ── SANTÉ BUSINESS ── */}
      <div className="dashboard-compact-panel dashboard-compact-health pt-4">
        <div className="flex items-center justify-between px-1 mb-2">
          <span className="text-[0.625rem] font-bold text-[var(--w-text)] uppercase tracking-wider">Santé business</span>
          <button onClick={() => nav('sales')} className="text-[0.5625rem] font-semibold text-[var(--w-text-muted)] flex items-center gap-0.5">
            Voir le journal <ChevronRight className="w-2.5 h-2.5" />
          </button>
        </div>
        <div className="border-t border-[var(--w-separator-l)]" />
        <div className="grid grid-cols-2 mt-1">
          <div className="px-1 py-2.5 border-r border-[var(--w-separator-l)]">
            <div className="text-[0.5625rem] font-medium text-[var(--w-text-muted)] uppercase tracking-wider mb-0.5">Ticket moyen</div>
            <div className="num text-[0.9375rem] font-black text-[var(--w-text)] leading-tight">
              {balanceHidden ? '•••' : formatFCFA((viewMode === 'session' ? stats.sessionNbVentes : stats.todayCount) > 0 ? Math.round((viewMode === 'session' ? stats.sessionCaNet : stats.todaySales) / (viewMode === 'session' ? stats.sessionNbVentes : stats.todayCount)) : 0)}
            </div>
          </div>
          <div className="px-3 py-2.5">
            <div className="text-[0.5625rem] font-medium text-[var(--w-text-muted)] uppercase tracking-wider mb-0.5">Dernière vente</div>
            <div className="num text-[0.9375rem] font-black text-[var(--w-text)] leading-tight">
              {stats.recentSales.length > 0 ? (balanceHidden ? '•••' : formatFCFA(stats.recentSales[0].total)) : '-'}
            </div>
          </div>
        </div>
        <div className="border-t border-[var(--w-separator-l)]" />
        {stats.recentSales.length > 0 && (
          <button onClick={() => nav('sales')} className="w-full flex items-center gap-2.5 px-1 py-2.5 active:bg-[var(--w-hover)] transition-colors text-left border-b border-[var(--w-separator-l)]">
            <CheckCircle className="w-3 h-3 text-[var(--w-text-muted)] shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-[0.6875rem] font-semibold text-[var(--w-text)] truncate">
                {(stats.recentSales[0] as any).customers?.name || 'Client comptoir'}
                <span className="font-mono text-[0.5625rem] font-bold text-[var(--w-text-muted)] ml-1">│ {stats.recentSales[0].sale_number}</span>
              </div>
              <div className="text-[0.5625rem] text-[var(--w-text-muted)] num">{formatDateTime(stats.recentSales[0].created_at)}</div>
            </div>
            <ChevronRight className="w-3 h-3 text-[var(--w-text-muted)] shrink-0" />
          </button>
        )}
        <div className="grid grid-cols-3 border-t border-[var(--w-separator-l)]">
          <button onClick={() => nav('articles')} className="flex items-center gap-1.5 px-1 py-2.5 active:bg-[var(--w-hover)] transition-colors border-r border-[var(--w-separator-l)]">
            <Package className="w-3 h-3 text-[var(--w-text-muted)] shrink-0" />
            <div>
              <div className="num text-[0.8125rem] font-extrabold text-[var(--w-text)] leading-none">{stats.countsReady ? stats.articlesCount : '—'}</div>
              <div className="text-[0.5625rem] text-[var(--w-text-muted)] font-medium mt-0.5">Articles</div>
            </div>
          </button>
          <button onClick={() => nav('tiers')} className="flex items-center gap-1.5 px-2.5 py-2.5 active:bg-[var(--w-hover)] transition-colors border-r border-[var(--w-separator-l)]">
            <Users className="w-3 h-3 text-[var(--w-text-muted)] shrink-0" />
            <div>
              <div className="num text-[0.8125rem] font-extrabold text-[var(--w-text)] leading-none">{stats.countsReady ? stats.customersCount : '—'}</div>
              <div className="text-[0.5625rem] text-[var(--w-text-muted)] font-medium mt-0.5">Clients</div>
            </div>
          </button>
          <button onClick={() => nav('tiers')} className="flex items-center gap-1.5 px-2.5 py-2.5 active:bg-[var(--w-hover)] transition-colors">
            <Truck className="w-3 h-3 text-[var(--w-text-muted)] shrink-0" />
            <div>
              <div className="num text-[0.8125rem] font-extrabold text-[var(--w-text)] leading-none">{stats.countsReady ? stats.suppliersCount : '—'}</div>
              <div className="text-[0.5625rem] text-[var(--w-text-muted)] font-medium mt-0.5">Fourn.</div>
            </div>
          </button>
        </div>
      </div>



      </>}

      {/* ── SHARE SHOP MODAL ── */}
      {shareOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 pb-8" onClick={() => setShareOpen(false)}>
          <div className="absolute inset-0 bg-[var(--w-overlay)] backdrop-blur-sm" />
          <div
            className="neo-dashboard-panel relative w-full max-w-sm rounded-[24px] overflow-hidden bg-[var(--w-bg)]"
            onClick={e => e.stopPropagation()}
          >
            {/* Decorative glow */}
            <div className="absolute -top-16 -right-16 w-40 h-40 rounded-full bg-[var(--w-hover)] blur-3xl pointer-events-none" />

            <div className="relative p-5">
              {/* Header */}
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl border border-[var(--w-separator)] flex items-center justify-center">
                    <Share2 className="w-4 h-4 text-[var(--w-text-sec)]" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[var(--w-text)] leading-tight">Partager la boutique</div>
                    <div className="text-[0.625rem] text-[var(--w-text-muted)] font-medium">Boutique en ligne active</div>
                  </div>
                </div>
                <button
                  onClick={() => setShareOpen(false)}
                  className="neo-dashboard-share-control w-7 h-7 rounded-full border flex items-center justify-center"
                >
                  <X className="w-3.5 h-3.5 text-[var(--w-text-sec)]" />
                </button>
              </div>

              {/* Link field */}
              <div className="mb-3">
                <div className="text-[0.5625rem] font-bold text-[var(--w-text-muted)] uppercase tracking-[0.1em] mb-1.5">Lien de la boutique</div>
                <div className="neo-dashboard-share-field flex items-center gap-2 px-3 py-2.5 rounded-xl border">
                  <Globe className="w-3.5 h-3.5 text-[var(--w-text-muted)] shrink-0" />
                  <span className="flex-1 text-[0.6875rem] text-[var(--w-text-sec)] font-medium truncate min-w-0">{shopUrl}</span>
                  <button
                    onClick={copyLink}
                    className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg text-[0.625rem] font-bold text-[var(--w-text)] hover:bg-[var(--w-hover)] data-[copied=true]:bg-[var(--w-hover)]"
                    data-copied={copied || undefined}
                  >
                    {copied ? <CheckIcon className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copied ? 'Copié !' : 'Copier'}
                  </button>
                </div>
              </div>

              {/* WhatsApp section */}
              <div className="mb-4">
                <div className="text-[0.5625rem] font-bold text-[var(--w-text-muted)] uppercase tracking-[0.1em] mb-1.5">Envoyer par WhatsApp</div>
                <div className="flex items-center gap-2">
                  <div className="neo-dashboard-share-field flex-1 flex items-center gap-2 px-3 py-2.5 rounded-xl border">
                    <MessageCircle className="w-3.5 h-3.5 text-[var(--w-text-muted)] shrink-0" />
                    <input
                      type="tel"
                      value={waNumber}
                      onChange={e => setWaNumber(e.target.value)}
                      placeholder="Numéro (ex: 221771234567)"
                      className="flex-1 bg-transparent text-[0.6875rem] text-[var(--w-text)] placeholder:text-[var(--w-text-muted)] font-medium outline-none min-w-0"
                    />
                  </div>
                  <button
                    onClick={sendWhatsApp}
                    disabled={!waNumber.replace(/\D/g, '')}
                    className="shrink-0 h-10 px-3 rounded-xl bg-[var(--w-accent)] text-[0.6875rem] font-bold text-[var(--w-accent-text)] disabled:opacity-50"
                  >
                    Envoyer
                  </button>
                </div>
              </div>

              {/* Open in browser */}
              <button
                onClick={() => window.open(shopUrl, '_blank')}
                className="neo-dashboard-share-control w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border text-[0.6875rem] font-bold text-[var(--w-text-sec)]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Ouvrir la boutique
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


/* ════════════════════════════════════════════════════════════════════════════
 *  KPI helpers — divider-separated inline KPIs (no mini-cards)
 * ════════════════════════════════════════════════════════════════════════════ */
function KpiItem({ label, value, sub, negative, accent }: {
  label: string; value: string; sub?: string; negative?: boolean; accent?: 'amber';
}) {
  const valColor = negative
    ? 'text-[var(--w-error)]'
    : accent === 'amber'
      ? 'text-[var(--w-warning)]'
      : 'text-[var(--w-text)]';
  return (
    <div className="flex min-w-0 flex-col border-l border-[var(--w-separator)] pl-2">
      <p className={`text-[0.625rem] font-medium uppercase tracking-wide mb-0.5 text-[var(--w-text-muted)]`}>{label}</p>
      <p className={`text-lg font-bold num leading-tight ${valColor}`}>{value}</p>
      {sub && <p className={`text-[0.5625rem] mt-0.5 text-[var(--w-text-muted)]`}>{sub}</p>}
    </div>
  );
}


/* ════════════════════════════════════════════════════════════════════════════
 *  DESKTOP DASHBOARD — Exact match to capture specification
 * ════════════════════════════════════════════════════════════════════════════ */





function DesktopDashboard({ stats, nav, onOpenSubscription, period, setPeriod, showPeriodMenu, setShowPeriodMenu, periodOptions, periodLabel, canViewMargin, viewMode, toggleViewMode }: any) {
  const { tenant, currentSite, sites, setCurrentSite, setDefaultSite, localDefaultSiteId, profile, signOut } = useApp();

  // ── Subscription info ─────────────────────────────────────────────────
  const [subInfo, setSubInfo] = useState<{ planName: string; status: string; startsAt: string | null; expiresAt: string | null; price: number; billingCycle: string } | null>(null);
  useEffect(() => {
    if (!tenant) return;
    const planCode = (tenant as any)?.plan || (tenant as any)?.selected_plan_code;
    const approvalStatus = (tenant as any)?.approval_status;
    const trialStart = (tenant as any)?.trial_start_date || null;
    const trialEnd = (tenant as any)?.trial_end_date || null;
    const subStart = (tenant as any)?.subscription_start_date || null;
    const planExpires = (tenant as any)?.plan_expires_at || null;
    const billingCycle = (tenant as any)?.billing_cycle || 'monthly';
    const now = Date.now();

    let status: string;
    let startsAt: string | null;
    let expiresAt: string | null;

    if (approvalStatus !== 'approved') {
      status = 'pending_review';
      startsAt = null;
      expiresAt = null;
    } else if (billingCycle === 'lifetime') {
      status = 'active';
      startsAt = subStart || trialStart;
      expiresAt = null;
    } else if (trialEnd && new Date(trialEnd).getTime() > now) {
      status = 'trial_active';
      startsAt = trialStart;
      expiresAt = trialEnd;
    } else if (planExpires && new Date(planExpires).getTime() < now) {
      status = 'expired';
      startsAt = subStart || trialStart;
      expiresAt = planExpires;
    } else {
      status = 'active';
      startsAt = subStart || trialStart;
      expiresAt = planExpires;
    }

    if (planCode) {
      supabase.from('plans').select('name, price_monthly, price_yearly, price_lifetime').eq('code', planCode).maybeSingle().then(({ data }) => {
        const price = billingCycle === 'lifetime' ? (data?.price_lifetime || 0) : billingCycle === 'yearly' ? (data?.price_yearly || 0) : (data?.price_monthly || 0);
        setSubInfo({ planName: data?.name || planCode, status, startsAt, expiresAt, price, billingCycle });
      });
    } else {
      setSubInfo({ planName: 'Standard', status, startsAt, expiresAt, price: 0, billingCycle });
    }
  }, [tenant]);

  // ── Multi-site overview ────────────────────────────────────────────────
  type SiteStat = { id: string; name: string; todaySales: number; todayCollected: number; todayDirectCash: number; salesCount: number; cashBalance: number; openingAmount: number; sessionOpen: boolean; expenses: number };
  const [multiSiteStats, setMultiSiteStats] = useState<SiteStat[]>([]);
  const hasMultiSites = sites.length > 1;
  const showProfitability = canViewMargin && (viewMode !== 'session' || stats.sessionReady);
  const showStoreOverview = hasMultiSites && multiSiteStats.length > 0;

  useEffect(() => {
    if (!hasMultiSites || !tenant) return;
    let cancelled = false;
    (async () => {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      let pStart = today; let pEnd: Date | null = null;
      if (period === 'yesterday') { pStart = new Date(today); pStart.setDate(pStart.getDate() - 1); pEnd = today; }
      else if (period === 'this_week') { pStart = new Date(today); const d = pStart.getDay(); pStart.setDate(pStart.getDate() - (d === 0 ? 6 : d - 1)); }
      else if (period === 'last_week') { pStart = new Date(today); const d = pStart.getDay(); pStart.setDate(pStart.getDate() - (d === 0 ? 6 : d - 1) - 7); pEnd = new Date(pStart); pEnd.setDate(pEnd.getDate() + 7); }
      else if (period === 'this_month') { pStart = new Date(today.getFullYear(), today.getMonth(), 1); }
      else if (period === 'last_month') { pStart = new Date(today.getFullYear(), today.getMonth() - 1, 1); pEnd = new Date(today.getFullYear(), today.getMonth(), 1); }
      const results: SiteStat[] = [];
      for (const site of sites) {
        const session = (await getOperationalCashContext(site.id)).session;
        const salesQ = supabase.from('sales').select('total').eq('tenant_id', tenant.id).eq('site_id', site.id).gte('created_at', pStart.toISOString()).in('status', ['paid', 'partial', 'validated']);
        if (pEnd) salesQ.lt('created_at', pEnd.toISOString());
        const pmtQ = supabase.from('sale_payments').select('amount, sales!inner(site_id)').eq('tenant_id', tenant.id).eq('sales.site_id', site.id).gte('created_at', pStart.toISOString());
        if (pEnd) pmtQ.lt('created_at', pEnd.toISOString());
        const movQ = supabase.from('cash_movements').select('kind, amount, reason').eq('tenant_id', tenant.id).eq('site_id', site.id).gte('created_at', pStart.toISOString());
        if (pEnd) movQ.lt('created_at', pEnd.toISOString());
        const [{ data: salesData }, { data: collectedPmts }, { data: collectedMovs }, { data: sfData }] = await Promise.all([
          salesQ,
          pmtQ,
          movQ,
          session ? supabase.rpc('get_session_financial_summary', { p_cash_session_id: session.id }) : Promise.resolve({ data: null }),
        ]);
        const sf: any = sfData || {};
        const salesCount = (salesData || []).length;
        const todaySales = (salesData || []).reduce((s: number, r: any) => s + Number(r.total), 0);
        const todayDirectCash = (collectedMovs || []).filter((m: any) => m.kind !== 'expense' && m.kind !== 'refund' && m.kind !== 'withdrawal' && m.kind !== 'customer_loan' && m.kind !== 'vault_withdrawal' && m.kind !== 'vault_deposit' && !isSaleSettlementIncome(m.kind, m.reason)).reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
        const todayCollected = (collectedPmts || []).reduce((s: number, p: any) => s + Number(p.amount || 0), 0) + todayDirectCash;
        const periodExpenses = (collectedMovs || []).filter((m: any) => m.kind === 'expense').reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
        const periodRefunds = (collectedMovs || []).filter((m: any) => m.kind === 'refund').reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
        const periodWithdrawals = (collectedMovs || []).filter((m: any) => m.kind === 'withdrawal').reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
        const periodLoans = (collectedMovs || []).filter((m: any) => m.kind === 'customer_loan').reduce((s: number, m: any) => s + Number(m.amount || 0), 0);
        const periodCashBalance = todayCollected - periodExpenses - periodRefunds - periodWithdrawals - periodLoans;
        const openingAmount = session ? Number(session.opening_amount || 0) : 0;
        const sessionEncaissements = Number(sf.encaissements || 0);
        const sessionEntrees = Number(sf.entrees_directes || 0);
        const sessionDepenses = Number(sf.depenses_session || 0);
        const sessionRemboursements = Number(sf.remboursements || 0);
        const sessionRetraits = Number(sf.retraits || 0);
        const sessionPrets = Number(sf.prets_clients || 0);
        const sessionTotalOutflows = sessionDepenses + sessionRemboursements + sessionRetraits + sessionPrets;
        const sessionCashBalance = session ? openingAmount + sessionEncaissements + sessionEntrees - sessionTotalOutflows : 0;
        const sessionSales = Number(sf.ventes_validees || 0);
        const sessionCollected = sessionEncaissements + sessionEntrees;
        const sessionSalesCount = Number(sf.nb_ventes || 0);
        results.push({
          id: site.id, name: site.name,
          todaySales: viewMode === 'session' ? sessionSales : todaySales,
          todayCollected: viewMode === 'session' ? sessionCollected : todayCollected,
          todayDirectCash: viewMode === 'session' ? sessionEntrees : todayDirectCash,
          salesCount: viewMode === 'session' ? sessionSalesCount : salesCount,
          cashBalance: viewMode === 'session' ? sessionCashBalance : periodCashBalance,
          openingAmount,
          sessionOpen: !!session,
          expenses: viewMode === 'session' ? sessionTotalOutflows : periodExpenses,
        });
      }
      if (!cancelled) setMultiSiteStats(results);
    })();
    return () => { cancelled = true; };
  }, [hasMultiSites, tenant?.id, sites.length, stats.todaySales, viewMode, period]);

  // ── Top articles du jour (single-site fallback) ─────────────────────────
  type TopArticle = { article_id: string; name: string; quantity: number; total: number };
  const [topArticles, setTopArticles] = useState<TopArticle[]>([]);
  const [topArticlesLoading, setTopArticlesLoading] = useState(false);
  useEffect(() => {
    if (hasMultiSites || !tenant || !currentSite) return;
    let cancelled = false;
    (async () => {
      setTopArticlesLoading(true);
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const yest = new Date(today); yest.setDate(yest.getDate() - 1);
      let periodStart: Date;
      let periodEnd: Date | null;
      if (period === 'yesterday') {
        periodStart = yest;
        periodEnd = today;
      } else if (period === 'this_week') {
        periodStart = new Date(today);
        const dow = periodStart.getDay();
        periodStart.setDate(periodStart.getDate() - (dow === 0 ? 6 : dow - 1));
        periodEnd = null;
      } else if (period === 'last_week') {
        periodStart = new Date(today);
        const dow = periodStart.getDay();
        periodStart.setDate(periodStart.getDate() - (dow === 0 ? 6 : dow - 1) - 7);
        periodEnd = new Date(periodStart);
        periodEnd.setDate(periodEnd.getDate() + 7);
      } else if (period === 'this_month') {
        periodStart = new Date(today.getFullYear(), today.getMonth(), 1);
        periodEnd = null;
      } else if (period === 'last_month') {
        periodStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        periodEnd = new Date(today.getFullYear(), today.getMonth(), 1);
      } else {
        periodStart = today;
        periodEnd = null;
      }
      const salesQ = supabase
        .from('sales')
        .select('id')
        .eq('tenant_id', tenant.id)
        .eq('site_id', currentSite.id)
        .gte('created_at', periodStart.toISOString())
        .in('status', ['paid', 'partial', 'validated']);
      if (periodEnd) salesQ.lt('created_at', periodEnd.toISOString());
      const { data: salesRows } = await salesQ;
      const saleIds = (salesRows || []).map((r: any) => r.id);
      if (saleIds.length === 0) {
        if (!cancelled) { setTopArticles([]); setTopArticlesLoading(false); }
        return;
      }
      const { data: items } = await supabase
        .from('sale_items')
        .select('article_id, name, quantity, total')
        .eq('tenant_id', tenant.id)
        .in('sale_id', saleIds);
      const agg = new Map<string, TopArticle>();
      for (const it of items || []) {
        const key = String(it.article_id);
        const prev = agg.get(key);
        if (prev) {
          prev.quantity += Number(it.quantity || 0);
          prev.total += Number(it.total || 0);
        } else {
          agg.set(key, {
            article_id: key,
            name: String(it.name || '—'),
            quantity: Number(it.quantity || 0),
            total: Number(it.total || 0),
          });
        }
      }
      const list = Array.from(agg.values()).sort((a, b) => b.total - a.total).slice(0, 50);
      if (!cancelled) { setTopArticles(list); setTopArticlesLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [hasMultiSites, tenant?.id, currentSite?.id, stats.todaySales, period]);

  const lastSaleTime = stats.recentSales.length > 0
    ? new Date(stats.recentSales[0].created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : null;

  // ── Quick-action FAB overlay ──────────────────────────────────────────
  const [fabOpen, setFabOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const userName = profile?.full_name || profile?.email || '?';

  return (
    <div className="dashboard-desktop min-h-full bg-[var(--w-bg)] animate-fade-in">
      {/* ── STICKY: TOP BAR ONLY ── */}
      <div className="sticky top-0 z-20 bg-[var(--w-bg)] border-b border-[var(--w-separator)]">
      <div className="dashboard-toolbar">
        {/* LEFT: title */}
        <h1 className="waarwi-inline-page-title dashboard-toolbar-title text-[0.9375rem] font-bold text-[var(--w-text)] tracking-tight">Tableau de bord</h1>

        <div className="dashboard-toolbar-controls">
          {/* Période / Session — underline tabs, no card */}
          <div className="flex shrink-0 items-center gap-3">
            <button
              onClick={() => toggleViewMode('period')}
              aria-pressed={viewMode === 'period'}
              className={`relative pb-1 text-xs font-semibold transition-colors ${
                viewMode === 'period' ? 'text-[var(--w-text)]' : 'text-[var(--w-text-muted)] hover:text-[var(--w-text-sec)]'
              }`}
            >
              Période
              {viewMode === 'period' && <span className="absolute left-0 right-0 -bottom-px h-[2px] bg-[var(--w-accent)] rounded-full" />}
            </button>
            <button
              onClick={() => toggleViewMode('session')}
              aria-pressed={viewMode === 'session'}
              className={`relative pb-1 text-xs font-semibold transition-colors ${
                viewMode === 'session' ? 'text-[var(--w-text)]' : 'text-[var(--w-text-muted)] hover:text-[var(--w-text-sec)]'
              }`}
            >
              Session
              {viewMode === 'session' && <span className="absolute left-0 right-0 -bottom-px h-[2px] bg-[var(--w-accent)] rounded-full" />}
            </button>
          </div>

          {/* Date selector — no card, inline */}
          {viewMode !== 'session' && (
            <div className="dashboard-toolbar-period relative min-w-0">
              <button
                onClick={() => setShowPeriodMenu(!showPeriodMenu)}
                aria-expanded={showPeriodMenu}
                title={periodLabel}
                aria-label={periodLabel}
                className="flex max-w-full min-h-9 items-center gap-1.5 text-xs text-[var(--w-text-sec)] hover:text-[var(--w-text)] transition-colors"
              >
                <Calendar className="w-3.5 h-3.5 shrink-0 text-[var(--w-text-muted)]" />
                <span className="dashboard-toolbar-period-label text-start font-medium [overflow-wrap:anywhere]">{period === 'today' ? "Aujourd’hui" : periodLabel}</span>
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-[var(--w-text-muted)] transition-transform ${showPeriodMenu ? 'rotate-180' : ''}`} />
              </button>
              {showPeriodMenu && (
                <div className="neo-dashboard-popover absolute top-full left-0 mt-2 w-56 rounded-xl border z-50 py-1">
                  {periodOptions.map((opt: any) => (
                    <button
                      key={opt.value}
                      onClick={() => { setPeriod(opt.value); setShowPeriodMenu(false); }}
                      className={`w-full text-left px-4 py-2.5 text-xs font-medium transition-colors ${period === opt.value ? 'bg-[var(--w-hover)] text-[var(--w-text)] font-semibold' : 'text-[var(--w-text-sec)] hover:bg-[var(--w-hover)]'}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Actions rapides — inline, no card */}
          <button
            onClick={() => setFabOpen(true)}
            aria-label="Actions rapides"
            title="Actions rapides"
            className="flex min-h-9 shrink-0 items-center gap-1.5 text-xs text-[var(--w-text-sec)] hover:text-[var(--w-text)] transition-colors active:scale-95"
          >
            <Activity className="w-3.5 h-3.5 text-[var(--w-text-muted)]" />
            <span className="dashboard-toolbar-quick-label font-medium">Actions rapides</span>
          </button>
        </div>

        {(subInfo || onOpenSubscription) && (
          <div className="dashboard-toolbar-subscription flex min-w-0 flex-wrap items-center gap-2">
            {subInfo && <SubscriptionStatus info={subInfo} compact onClick={() => nav('settings', { target: 'subscription' })} />}
            {onOpenSubscription && <SubscriptionPaymentButton onClick={onOpenSubscription} />}
          </div>
        )}

        <div className="dashboard-toolbar-context">
          {hasMultiSites && (
            <DesktopSitePicker
              dashboard
              sites={sites}
              activeSite={currentSite}
              defaultSiteId={localDefaultSiteId ?? profile?.default_site_id ?? null}
              onSelect={setCurrentSite}
              onSetDefault={site => {
                void setDefaultSite(site);
                return true;
              }}
            />
          )}

          {/* User — compact, no card */}
          <div className="dashboard-toolbar-profile relative min-w-0">
            <button
              onClick={() => setUserOpen(v => !v)}
              aria-expanded={userOpen}
              className="flex min-h-9 max-w-full min-w-0 items-center gap-2 rounded-lg py-1 pl-0.5 pr-1 transition-colors hover:bg-[var(--w-hover)]"
            >
              <div aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--w-accent)] text-[0.6875rem] font-bold text-[var(--w-accent-text)]">
                {userName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 text-left leading-tight">
                <div className="dashboard-toolbar-user-name text-[0.75rem] font-semibold text-[var(--w-text)]" title={userName}>{userName}</div>
                <div className="text-[0.5625rem] text-[var(--w-text-muted)] uppercase tracking-wider font-medium">{profile?.role}</div>
              </div>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--w-text-muted)]" />
            </button>
            {userOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setUserOpen(false)} />
                <div className="neo-dashboard-popover dashboard-profile-panel absolute end-0 mt-2 w-56 border rounded-xl py-1 animate-slide-down z-20">
                  <div className="px-3 py-2.5 border-b border-[var(--w-separator-l)]">
                    <div className="text-sm font-semibold text-[var(--w-text)] [overflow-wrap:anywhere]">{profile?.full_name}</div>
                    <div className="text-xs text-[var(--w-text-muted)] [overflow-wrap:anywhere]">{profile?.email}</div>
                  </div>
                  <button onClick={() => { setUserOpen(false); nav('settings'); }} className="w-full text-left px-3 py-2 text-sm hover:bg-[var(--w-hover)] flex items-center gap-2 transition-colors">
                    <Monitor className="w-4 h-4 text-[var(--w-text-muted)]" /> Paramètres
                  </button>
                  <AppZoomControl />
                  <button onClick={() => { setUserOpen(false); signOut(); }} className="w-full text-left px-3 py-2 text-sm hover:bg-[var(--w-hover)] text-[var(--w-error)] flex items-center gap-2 transition-colors">
                    <LogOut className="w-4 h-4" /> Déconnexion
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── FAB Overlay — Quick actions ── */}
      <Modal open={fabOpen} onClose={() => setFabOpen(false)} title="Actions rapides" size="sm" layer="top" focusOnOpen>
        <ul className="divide-y divide-[var(--w-separator)]">
          {[
            { icon: ShoppingCart, label: 'Nouvelle vente', action: () => { setFabOpen(false); nav('pos', { target: 'directPos' }); } },
            { icon: CreditCard, label: 'Encaisser', action: () => { setFabOpen(false); nav('pos', { target: 'directPos' }); } },
            { icon: ClipboardList, label: 'Nouvelle commande', action: () => { setFabOpen(false); nav('supplier_orders', { target: 'newOrder' }); } },
            { icon: Users, label: 'Nouveau client', action: () => { setFabOpen(false); nav('tiers', { target: 'newCustomer' }); } },
            { icon: Truck, label: 'Nouveau fournisseur', action: () => { setFabOpen(false); nav('tiers', { target: 'newSupplier' }); } },
            { icon: ArrowDownCircle, label: 'Entrée stock', action: () => { setFabOpen(false); nav('stock', { target: 'stockIn' }); } },
            { icon: ArrowUpCircle, label: 'Sortie stock', action: () => { setFabOpen(false); nav('stock', { target: 'stockOut' }); } },
            { icon: ArrowRightLeft, label: 'Transfert', action: () => { setFabOpen(false); nav('stock', { target: 'stockTransfer' }); } },
            { icon: BarChart3, label: 'Rapport', action: () => { setFabOpen(false); nav('reports'); } },
          ].map(({ icon: Icon, label, action }) => (
            <li key={label}>
              <button type="button" onClick={action} className="flex min-h-11 w-full items-center gap-3 px-2 py-2 text-left text-sm font-medium text-[var(--w-text)] transition-colors hover:bg-[var(--w-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]">
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--w-text-sec)]" />
                <span className="min-w-0 flex-1">{label}</span>
                <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--w-text-muted)]" />
              </button>
            </li>
          ))}
        </ul>
      </Modal>
      </div>{/* closes sticky top bar wrapper */}

      <div className="dashboard-grid grid gap-3 py-3" data-multiple-stores={hasMultiSites || undefined}>
          {/* Situation du jour */}
          <div
            className="neo-dashboard-panel dashboard-summary relative flex min-w-0 flex-col rounded-xl p-4"
          >

            <div className="relative flex flex-col h-full">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <TrendingUp className={`w-5 h-5 text-[var(--w-text-sec)]`} />
                <h2 className={`text-base font-bold text-[var(--w-text)]`}>{viewMode === 'session' ? 'Session de caisse' : `Situation ${period === 'today' ? 'du jour' : period === 'yesterday' ? "d'hier" : 'de la période'}`}</h2>
              </div>

            </div>

            {viewMode === 'session' && !stats.sessionReady ? (
              <p role="status" className="py-4 text-xs text-[var(--w-text-muted)]">Données de caisse en attente…</p>
            ) : <div className="dashboard-summary-body grid min-h-0 flex-1 items-center gap-4">
              {/* Main amount */}
              <div>
                <p className={`text-[0.6875rem] font-medium mb-1 text-[var(--w-text-muted)]`}>{viewMode === 'session' ? 'CA net session' : `Encaissements ${period === 'today' ? 'du jour' : period === 'yesterday' ? "d'hier" : 'de la période'}`}</p>
                <p className="dashboard-primary-value text-kpi font-bold num tabular-nums tracking-tight leading-none text-[var(--w-text)]">{formatFCFA(viewMode === 'session' ? stats.sessionCaNet : stats.todayCollected)}</p>
              </div>

              {/* Indicateurs */}
              {viewMode === 'session' ? (
                <div className="dashboard-summary-kpis flex min-w-0 flex-wrap gap-2">
                  <KpiItem label="Nb ventes" value={String(stats.sessionNbVentes)} />
                  <KpiItem label="Encaissements" value={formatCompactFCFA(stats.sessionEncaissements)} />
                  {canViewMargin && (
                    <KpiItem label="Marge brute" value={formatCompactFCFA(stats.sessionMargeBrute)} sub={stats.sessionTauxMarge > 0 ? `${Math.round(stats.sessionTauxMarge)}%` : undefined} />
                  )}
                  <KpiItem label="Ventes à crédit" value={String(stats.sessionCreditCount)} sub={formatCompactFCFA(stats.sessionCreditTotal)} />
                  <KpiItem label="Dépenses" value={formatCompactFCFA(stats.sessionDepenses)} negative />
                  <KpiItem label="Caisse théorique" value={formatCompactFCFA((stats.sessionInfo?.openingAmount || 0) + stats.sessionEncaissements + stats.sessionEntreesDirectes - stats.sessionDepenses - stats.sessionRemboursements - stats.sessionRetraits - stats.sessionPretsClients)} />
                </div>
              ) : (
                <div className="dashboard-summary-kpis flex min-w-0 flex-wrap gap-2">
                  <KpiItem label="CA net" value={formatCompactFCFA(stats.todaySales)} />
                  <KpiItem label="Encaiss. directs" value={formatCompactFCFA(stats.todayDirectCash)} />
                  <KpiItem label="Ventes" value={String(stats.todayCount)} />
                  <KpiItem label="Solde caisse" value={formatCompactFCFA(stats.periodCashBalance)} />
                  <KpiItem label="Dépenses" value={formatCompactFCFA(stats.periodExpenses)} negative />
                  <KpiItem label="Créances" value={stats.balancesReady ? formatCompactFCFA(stats.receivables) : '—'} sub={`${stats.customersToChase} client${stats.customersToChase > 1 ? 's' : ''}`} accent={stats.receivables > 0 ? 'amber' : undefined} />
                </div>
              )}
            </div>}

            {/* Footer */}
            <div className={`flex items-center justify-between pt-3 mt-3 border-t border-[var(--w-separator-l)]`}>
              {lastSaleTime && (
                <div className={`flex items-center gap-1.5 text-xs text-[var(--w-text-muted)]`}>
                  <Clock className="w-3.5 h-3.5" />
                  Dernière vente à {lastSaleTime}
                </div>
              )}
              <button onClick={() => nav('sales')} className={`flex items-center gap-1 text-xs font-semibold transition-colors ml-auto text-[var(--w-text)] hover:text-[var(--w-text-sec)]`}>
                Voir le détail <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          </div>

          {/* Situation actuelle */}
          <div className="dashboard-position flex min-w-0 flex-col rounded-xl border border-[var(--w-separator)] bg-[var(--w-bg)] px-4 py-3">
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <h2 className="text-sm font-bold text-[var(--w-text)]">Situation actuelle</h2>
              <span className="text-[0.5rem] font-bold text-[var(--w-text-muted)] uppercase tracking-wider">État de l'entreprise</span>
            </div>

            {/* Créances clients */}
            <button onClick={() => nav('tiers')} className="flex items-center justify-between gap-2 py-2 border-b border-[var(--w-separator-l)] text-left group">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Users className="w-3.5 h-3.5 text-[var(--w-text-muted)] shrink-0" />
                  <span className="text-xs font-semibold text-[var(--w-text-sec)]">Créances clients</span>
                </div>
                <div className="ms-5 mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="text-sm font-bold text-[var(--w-text)] num leading-tight whitespace-nowrap">{stats.balancesReady ? formatFCFA(stats.receivables) : '—'}</span>
                  <span className="text-[0.6875rem] text-[var(--w-text-muted)]">{stats.balancesReady ? stats.customersToChase : '—'} client{stats.customersToChase > 1 ? 's' : ''} à relancer</span>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[var(--w-text-muted)] group-hover:text-[var(--w-text-muted)] transition-colors" />
            </button>

            {/* Dettes fournisseurs */}
            <button onClick={() => nav('supplier_orders')} className="flex items-center justify-between gap-2 py-2 border-b border-[var(--w-separator-l)] text-left group">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Truck className="w-3.5 h-3.5 text-[var(--w-text-muted)] shrink-0" />
                  <span className="text-xs font-semibold text-[var(--w-text-sec)]">Dettes fournisseurs</span>
                </div>
                <div className="ms-5 mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="text-sm font-bold text-[var(--w-text)] num leading-tight whitespace-nowrap">{stats.balancesReady ? formatFCFA(stats.payables) : '—'}</span>
                  <span className="text-[0.6875rem] text-[var(--w-text-muted)]">{stats.balancesReady ? stats.suppliersToChase : '—'} fournisseur{stats.suppliersToChase > 1 ? 's' : ''} à payer</span>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[var(--w-text-muted)] group-hover:text-[var(--w-text-muted)] transition-colors" />
            </button>

            {/* Stock à surveiller */}
            <button onClick={() => nav('stock')} className="flex flex-col py-2 text-left group min-h-0">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Package className="w-3.5 h-3.5 text-[var(--w-text-muted)] shrink-0" />
                  <span className="text-xs font-semibold text-[var(--w-text-sec)]">Stock à surveiller</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-[var(--w-text-muted)] group-hover:text-[var(--w-text-muted)] transition-colors" />
              </div>
              <div className="ms-5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <div className="flex items-baseline gap-1">
                  <span className="text-sm font-bold text-[var(--w-error)] num">{stats.stockReady ? stats.outOfStockCount : '—'}</span>
                  <span className="text-[0.5625rem] text-[var(--w-text-muted)]">Ruptures</span>
                </div>
                <div className="flex items-baseline gap-1 border-s border-[var(--w-separator)] ps-2">
                  <span className="text-sm font-bold text-[var(--w-text-sec)] num">{stats.stockReady ? stats.lowStockCount : '—'}</span>
                  <span className="text-[0.5625rem] text-[var(--w-text-muted)]">Stock bas</span>
                </div>
                <div className="flex items-baseline gap-1 border-s border-[var(--w-separator)] ps-2">
                  <span className="text-sm font-bold text-[var(--w-text)] num">{stats.stockReady ? stats.outOfStockCount + stats.lowStockCount : '—'}</span>
                  <span className="text-[0.5625rem] text-[var(--w-text-muted)]">À commander</span>
                </div>
              </div>
            </button>
          </div>


        {(showProfitability || showStoreOverview) && (
          <div className="dashboard-finance min-w-0 rounded-xl border border-[var(--w-separator)] bg-[var(--w-bg)]">
            {showProfitability && (
              <div className="min-w-0 px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-2">
                  <TrendingUp className="w-4 h-4 text-[var(--w-text-sec)]" />
                  <h2 className="text-sm font-bold text-[var(--w-text)]">{viewMode === 'session' ? 'Rentabilité │ Session' : 'Rentabilité'}</h2>
                  <span className="text-[0.625rem] text-[var(--w-text-muted)] font-medium ml-1">{viewMode === 'session' ? 'Session en cours' : periodLabel}</span>
                </div>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-3">
                  <div className="flex flex-col">
                    <p className="text-[0.625rem] font-medium text-[var(--w-text-muted)] uppercase tracking-wide mb-0.5">Marge brute</p>
                    <p className="text-lg font-bold text-[var(--w-text)] num leading-tight">{formatCompactFCFA(viewMode === 'session' ? stats.sessionMargeBrute : stats.periodMargeBrute)}</p>
                    {(viewMode === 'session' ? stats.sessionTauxMarge : stats.periodTauxMarge) > 0 && <p className="text-[0.625rem] text-[var(--w-text-muted)] mt-0.5 num">{Math.round(viewMode === 'session' ? stats.sessionTauxMarge : stats.periodTauxMarge)}% de marge</p>}
                  </div>
                  <div className="flex flex-col border-l border-[var(--w-separator)] pl-3">
                    <p className="text-[0.625rem] font-medium text-[var(--w-text-muted)] uppercase tracking-wide mb-0.5">{viewMode === 'session' ? 'Dépenses session' : 'Charges exploit.'}</p>
                    <p className={`text-lg font-bold num leading-tight ${(viewMode === 'session' ? stats.sessionDepenses : stats.periodCharges) > 0 ? 'text-[var(--w-error)]' : 'text-[var(--w-text)]'}`}>{formatCompactFCFA(viewMode === 'session' ? stats.sessionDepenses : stats.periodCharges)}</p>
                  </div>
                  <div className="flex flex-col border-l border-[var(--w-separator)] pl-3">
                    <p className="text-[0.625rem] font-medium text-[var(--w-text-muted)] uppercase tracking-wide mb-0.5">{viewMode === 'session' ? 'Résultat session' : 'Résultat exploit.'}</p>
                    <p className={`text-lg font-bold num leading-tight ${(viewMode === 'session' ? stats.sessionResultat : stats.periodResultat) < 0 ? 'text-[var(--w-error)]' : 'text-[var(--w-text)]'}`}>{(viewMode === 'session' ? stats.sessionResultat : stats.periodResultat) < 0 ? '-' : ''}{formatCompactFCFA(Math.abs(viewMode === 'session' ? stats.sessionResultat : stats.periodResultat))}</p>
                  </div>
                  <div className="flex flex-col border-l border-[var(--w-separator)] pl-3">
                    <p className="text-[0.625rem] font-medium text-[var(--w-text-muted)] uppercase tracking-wide mb-0.5">Ticket moyen</p>
                    <p className="text-lg font-bold text-[var(--w-text)] num leading-tight">{(viewMode === 'session' ? stats.sessionNbVentes : stats.todayCount) > 0 ? formatCompactFCFA(Math.round((viewMode === 'session' ? stats.sessionCaNet : stats.todaySales) / (viewMode === 'session' ? stats.sessionNbVentes : stats.todayCount))) : '--'}</p>
                  </div>
                </div>
              </div>
            )}
            {showStoreOverview && (
              <section className="dashboard-stores min-w-0 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Network className="w-4.5 h-4.5 text-[var(--w-text-sec)]" />
                    <h2 id="dashboard-stores-heading" className="text-sm font-bold text-[var(--w-text)]">Vue multi-magasins</h2>
                    <span className="text-[0.625rem] text-[var(--w-text-muted)] font-semibold">{sites.length} magasins</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[0.6875rem] text-[var(--w-text-muted)]">Total encaissé :</span>
                    <span className="text-xs font-bold text-[var(--w-text)] num">{formatFCFA(multiSiteStats.reduce((s, x) => s + (viewMode === 'session' && !x.sessionOpen ? 0 : x.todayCollected), 0))}</span>
                  </div>
                </div>
                <div
                  className="dashboard-store-scroll overflow-auto"
                  role="region"
                  aria-labelledby="dashboard-stores-heading"
                  tabIndex={0}
                >
                  <table className="w-full whitespace-nowrap">
                    <thead className="sticky top-0 z-10 bg-[var(--w-bg)]">
                      <tr className="text-[0.625rem] font-bold text-[var(--w-text-muted)] uppercase tracking-wider border-b border-[var(--w-separator-l)]">
                        <th className="text-left py-2 pl-2 pr-4">Magasin</th>
                        <th className="text-right py-2 px-3">Facturé</th>
                        <th className="text-right py-2 px-3">Encaissé</th>
                        <th className="text-right py-2 px-3">Dépenses</th>
                        <th className="text-right py-2 px-3">Solde caisse</th>
                        <th className="text-right py-2 pl-3 pr-2">État</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--w-separator-l)]">
                      {multiSiteStats.map(site => {
                        const isCurrent = site.id === currentSite?.id;
                        return (
                          <tr
                            key={site.id}
                            onClick={() => { const s = sites.find((x: any) => x.id === site.id); if (s) setCurrentSite(s); }}
                            className={`cursor-pointer transition-colors ${isCurrent ? 'bg-[var(--w-hover)]' : 'hover:bg-[var(--w-hover)]'}`}
                          >
                            <td className="py-2 pl-2 pr-4">
                              <button type="button" className="flex items-center gap-2 text-start" aria-current={isCurrent || undefined}>
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${site.sessionOpen ? 'bg-[var(--w-accent)]' : 'bg-[var(--w-text-muted)]'}`} />
                                <span className={`text-sm truncate ${isCurrent ? 'font-bold text-[var(--w-text)]' : 'font-semibold text-[var(--w-text-sec)]'}`}>{site.name}</span>
                                {isCurrent && <span className="text-[0.5rem] font-bold text-[var(--w-text-muted)] shrink-0 uppercase tracking-wider">Actif</span>}
                              </button>
                            </td>
                            <td className="py-2 px-3 text-right text-sm font-bold text-[var(--w-text)] num">{viewMode === 'session' && !site.sessionOpen ? '—' : formatCompactFCFA(site.todaySales)}</td>
                            <td className="py-2 px-3 text-right text-sm font-bold text-[var(--w-text)] num">{viewMode === 'session' && !site.sessionOpen ? '—' : formatCompactFCFA(site.todayCollected)}</td>
                            <td className="py-2 px-3 text-right text-sm font-bold text-[var(--w-error)] num">{viewMode === 'session' && !site.sessionOpen ? '—' : (site.expenses > 0 ? `-${formatCompactFCFA(site.expenses)}` : '0')}</td>
                            <td className={`py-2 px-3 text-right text-sm font-black num ${site.sessionOpen ? 'text-[var(--w-text)]' : 'text-[var(--w-text-muted)]'}`}>{site.sessionOpen ? formatCompactFCFA(site.cashBalance) : '—'}</td>
                            <td className="py-2 pl-3 pr-2 text-right">
                              <span className={`text-[0.625rem] font-bold ${site.sessionOpen ? 'text-[var(--w-text-sec)]' : 'text-[var(--w-text-muted)]'}`}>{site.sessionOpen ? 'Ouverte' : 'Fermée'}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}

        {!hasMultiSites && (
          <div className="col-span-full min-w-0 bg-[var(--w-bg)] rounded-xl border border-[var(--w-separator)] p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <Award className="w-5 h-5 text-[var(--w-text-sec)]" />
                <h2 className="text-base font-bold text-[var(--w-text)]">Top articles</h2>
                <span className="text-xs text-[var(--w-text-muted)] font-semibold">{periodLabel}</span>
                {topArticles.length > 0 && (
                  <span className="text-xs text-[var(--w-text-muted)] font-semibold">{topArticles.length}</span>
                )}
              </div>
              <button
                onClick={() => nav('sales')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--w-text-muted)] hover:text-[var(--w-text)] transition-colors"
              >
                Voir le journal des ventes
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {topArticlesLoading ? (
              <div className="flex items-center justify-center py-12 text-[var(--w-text-muted)]">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
            ) : topArticles.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <div className="w-12 h-12 rounded-full bg-[var(--w-hover)] flex items-center justify-center mb-3">
                  <Package className="w-5 h-5 text-[var(--w-text-muted)]" />
                </div>
                <p className="text-sm font-semibold text-[var(--w-text-sec)]">Aucune vente sur la période</p>
                <p className="text-xs text-[var(--w-text-muted)] mt-1">Les articles vendus apparaitront ici en temps reel.</p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[var(--w-separator-l)]">
                <div className="max-h-[330px] overflow-y-auto">
                  <table className="w-full">
                    <thead className="sticky top-0 z-10 bg-[var(--w-bg)] backdrop-blur">
                      <tr className="border-b border-[var(--w-separator-l)]">
                        <th className="text-left px-4 py-2.5 text-[0.625rem] font-bold uppercase tracking-wider text-[var(--w-text-muted)] w-10">#</th>
                        <th className="text-left px-4 py-2.5 text-[0.625rem] font-bold uppercase tracking-wider text-[var(--w-text-muted)]">Article</th>
                        <th className="text-right px-4 py-2.5 text-[0.625rem] font-bold uppercase tracking-wider text-[var(--w-text-muted)] w-28">Quantité</th>
                        <th className="text-right px-4 py-2.5 text-[0.625rem] font-bold uppercase tracking-wider text-[var(--w-text-muted)] w-32">Chiffre d&apos;affaires</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--w-separator-l)]">
                      {(() => {
                        const maxTotal = Math.max(...topArticles.map(a => a.total), 1);
                        return topArticles.map((art, idx) => {
                          const pct = Math.round((art.total / maxTotal) * 100);
                          return (
                            <tr key={art.article_id} className="hover:bg-[var(--w-hover)] transition-colors">
                              <td className="px-4 py-3">
                                <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[0.625rem] font-bold ${idx === 0 ? 'bg-[var(--w-accent)] text-[var(--w-accent-text)]' : 'bg-[var(--w-hover)] text-[var(--w-text-sec)]'}`}>
                                  {idx + 1}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <div className="text-sm font-semibold text-[var(--w-text)] truncate max-w-md">{art.name}</div>
                                <div className="mt-1.5 h-1 rounded-full bg-[var(--w-hover)] overflow-hidden">
                                  <div className="h-full bg-[var(--w-accent)] rounded-full transition-all" style={{ width: `${pct}%` }} />
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right text-sm font-bold text-[var(--w-text)] num">{art.quantity}</td>
                              <td className="px-4 py-3 text-right text-sm font-bold text-[var(--w-text)] num">{formatFCFA(art.total)}</td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── ROW 3: Activité récente + Priorités du jour + Mouvements de caisse ── */}
          {/* Activité récente */}
          <div className="dashboard-activity min-w-0 bg-[var(--w-bg)] rounded-xl border border-[var(--w-separator)] p-3 flex flex-col">
            <div className="flex items-center justify-between mb-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-4 h-4 text-[var(--w-text-muted)]" />
                <h2 className="text-sm font-bold text-[var(--w-text)]">Activités récentes</h2>
              </div>
              {(stats.recentActivities?.length ?? 0) > 0 && (
                <button onClick={() => nav('sales')} className="flex items-center gap-1 text-xs font-bold text-[var(--w-text)] hover:text-[var(--w-text-sec)] transition-colors shrink-0">
                  Voir toute l'activité <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="flex-1 overflow-auto max-h-72" style={{ scrollbarGutter: 'stable' }}>
              <table className="w-full">
                <thead className="sticky top-0 bg-[var(--w-surface)] z-10">
                  <tr className="text-[0.625rem] font-bold text-[var(--w-text-muted)] uppercase tracking-wider border-b border-[var(--w-separator-l)]">
                    <th className="text-left py-2 pr-1 w-10">Type</th>
                    <th className="text-left py-2 pr-2">Réf</th>
                    <th className="text-left py-2 pr-2">Tiers</th>
                    <th className="text-left py-2 pr-2 whitespace-nowrap">Par</th>
                    <th className="text-right py-2 pr-2 whitespace-nowrap">Date</th>
                    <th className="text-right py-2">Montant</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.recentActivities?.slice(0, 9).map((act: ActivityItem) => {
                    const codeMap: Record<ActivityItem['type'], string> = {
                      sale: 'VTE',
                      quote: 'DEV',
                      supplier_order: 'CMD',
                      payment_received: 'REG',
                      online_order: 'WEB',
                      stock_movement: 'STK',
                      return: 'RET',
                      expense: 'MVT',
                    };
                    const isMovement = act.type === 'expense';
                    const refPart = isMovement ? act.title : act.title.split(' ').slice(1).join(' ');
                    const clientPart = isMovement ? '' : act.detail.split(' │ ')[0];
                    const d = act.time ? new Date(act.time) : null;
                    const dateStr = d
                      ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(-2)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
                      : '';
                    return (
                      <tr key={act.id} onClick={() => nav(act.route, act.highlightId ? { highlightId: act.highlightId, ...(act.routeCtx || {}) } : act.routeCtx)} className="border-b border-[var(--w-separator-l)] hover:bg-[var(--w-hover)] cursor-pointer transition-colors whitespace-nowrap">
                        <td className="py-2 pr-1">
                          <span className="text-[0.625rem] font-bold text-[var(--w-text-muted)] uppercase tracking-wide">{codeMap[act.type]}</span>
                        </td>
                        <td className="py-2 pr-2">
                          <span className="text-xs font-semibold text-[var(--w-text-sec)] truncate max-w-[100px] inline-block align-bottom">{refPart}</span>
                        </td>
                        <td className="py-2 pr-2 max-w-[120px]">
                          {clientPart ? <span className="text-xs text-[var(--w-text-muted)] truncate inline-block align-bottom max-w-full">{clientPart}</span> : <span className="text-[0.625rem] text-[var(--w-text-muted)]">—</span>}
                        </td>
                        <td className="py-2 pr-2">
                          {act.userName ? <span className="text-[0.625rem] text-[var(--w-text-muted)] font-medium whitespace-nowrap">{act.userName}</span> : <span className="text-[0.625rem] text-[var(--w-text-muted)]">—</span>}
                        </td>
                        <td className="py-2 pr-2 text-right">
                          <span className="text-[0.625rem] text-[var(--w-text-muted)] num whitespace-nowrap">{dateStr}</span>
                        </td>
                        <td className="py-2 text-right">
                          {act.amount !== null && (
                            <span className={`text-xs font-bold num ${act.amountType === 'positive' ? 'text-[var(--w-text)]' : act.amountType === 'negative' ? 'text-[var(--w-error)]' : 'text-[var(--w-text-sec)]'}`}>
                              {act.amountType === 'positive' ? '+' : act.amountType === 'negative' ? '-' : ''}{formatCompactFCFA(Math.abs(act.amount))}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {stats.recentActivities == null && (
                <p className="py-4 text-xs text-[var(--w-text-muted)]">Activité en cours de chargement…</p>
              )}
              {stats.recentActivities?.length === 0 && (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <Activity className="w-8 h-8 text-[var(--w-text-muted)] mb-2" />
                  <p className="text-xs text-[var(--w-text-muted)]">Aucune activité récente</p>
                </div>
              )}
            </div>
          </div>

          {/* Mouvements de caisse + Priorités du jour — carte fusionnée */}
          <div className="dashboard-cash min-w-0 bg-[var(--w-bg)] rounded-xl border border-[var(--w-separator)] p-3 flex flex-col">
            {/* Section haute: Mouvements de caisse */}
            <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <Coins className="w-4 h-4 text-[var(--w-text-sec)] shrink-0" />
                <h2 className="text-sm font-bold text-[var(--w-text)]">Mouvements de caisse</h2>
              </div>
              <span className="text-[0.625rem] font-medium text-[var(--w-text-muted)]">{viewMode === 'session' ? 'Session' : periodLabel}</span>
            </div>
            <div className="space-y-1">
              {viewMode === 'session' && !stats.sessionReady ? (
                <p className="py-2 text-xs text-[var(--w-text-muted)]">Données de caisse en attente…</p>
              ) : viewMode === 'session' ? (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs text-[var(--w-text-muted)] leading-tight">Solde d'ouverture</span>
                    <span className="text-xs font-semibold text-[var(--w-text)] num text-right shrink-0">{formatCompactFCFA(stats.sessionInfo?.openingAmount || 0)}</span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs text-[var(--w-text-muted)] leading-tight">Encaissements</span>
                    <span className="text-xs font-bold text-[var(--w-text)] num text-right shrink-0">+{formatCompactFCFA(stats.sessionEncaissements)}</span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs text-[var(--w-text-muted)] leading-tight">Entrées directes</span>
                    <span className="text-xs font-bold text-[var(--w-text)] num text-right shrink-0">+{formatCompactFCFA(stats.sessionEntreesDirectes)}</span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs text-[var(--w-text-muted)] leading-tight">Dépenses</span>
                    <span className="text-xs font-bold text-[var(--w-error)] num text-right shrink-0">-{formatCompactFCFA(stats.sessionDepenses)}</span>
                  </div>
                  {stats.sessionRemboursements > 0 && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs text-[var(--w-text-muted)] leading-tight">Remboursements</span>
                      <span className="text-xs font-bold text-[var(--w-error)] num text-right shrink-0">-{formatCompactFCFA(stats.sessionRemboursements)}</span>
                    </div>
                  )}
                  {stats.sessionRetraits > 0 && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs text-[var(--w-text-muted)] leading-tight">Retraits</span>
                      <span className="text-xs font-bold text-[var(--w-error)] num text-right shrink-0">-{formatCompactFCFA(stats.sessionRetraits)}</span>
                    </div>
                  )}
                  {stats.sessionPretsClients > 0 && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs text-[var(--w-text-muted)] leading-tight">Prêts clients</span>
                      <span className="text-xs font-bold text-[var(--w-error)] num text-right shrink-0">-{formatCompactFCFA(stats.sessionPretsClients)}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-1.5 mt-1 border-t border-[var(--w-separator)]">
                    <button onClick={() => nav('cash_history')} className="flex items-center gap-1 text-xs font-bold text-[var(--w-text)] hover:text-[var(--w-text-sec)] transition-colors">
                      Voir le détail <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-xs font-bold text-[var(--w-text)] leading-tight">Solde actuel</span>
                      <span className="text-sm font-black text-[var(--w-text)] num text-right">{formatCompactFCFA(stats.cashBalance)}</span>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs text-[var(--w-text-muted)] leading-tight">Encaissements</span>
                    <span className="text-xs font-bold text-[var(--w-text)] num text-right shrink-0">+{formatCompactFCFA(stats.todayCollected)}</span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs text-[var(--w-text-muted)] leading-tight">Dépenses</span>
                    <span className="text-xs font-bold text-[var(--w-error)] num text-right shrink-0">-{formatCompactFCFA(stats.periodExpenses)}</span>
                  </div>
                  {stats.periodRefunds > 0 && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs text-[var(--w-text-muted)] leading-tight">Remboursements</span>
                      <span className="text-xs font-bold text-[var(--w-error)] num text-right shrink-0">-{formatCompactFCFA(stats.periodRefunds)}</span>
                    </div>
                  )}
                  {stats.periodWithdrawals > 0 && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs text-[var(--w-text-muted)] leading-tight">Retraits</span>
                      <span className="text-xs font-bold text-[var(--w-error)] num text-right shrink-0">-{formatCompactFCFA(stats.periodWithdrawals)}</span>
                    </div>
                  )}
                  {stats.periodCustomerLoans > 0 && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs text-[var(--w-text-muted)] leading-tight">Prêts clients</span>
                      <span className="text-xs font-bold text-[var(--w-error)] num text-right shrink-0">-{formatCompactFCFA(stats.periodCustomerLoans)}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-1.5 mt-1 border-t border-[var(--w-separator)]">
                    <button onClick={() => nav('cash_history')} className="flex items-center gap-1 text-xs font-bold text-[var(--w-text)] hover:text-[var(--w-text-sec)] transition-colors">
                      Voir le détail <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-xs font-bold text-[var(--w-text)] leading-tight">Solde période</span>
                      <span className="text-sm font-black text-[var(--w-text)] num text-right">{formatCompactFCFA(stats.periodCashBalance)}</span>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Trait fin de séparation */}
            <div className="my-2.5 h-px bg-[var(--w-hover)]" />

            {/* Section basse: Priorités du jour */}
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle className="w-4 h-4 text-[var(--w-warning)] shrink-0" />
              <h2 className="text-sm font-bold text-[var(--w-text)] truncate">Priorités du jour</h2>
            </div>
            <div className="space-y-0.5">
              {stats.receivables > 0 && (
                <button onClick={() => nav('tiers')} className="w-full flex items-center gap-2 py-2 px-1.5 rounded-xl hover:bg-[var(--w-hover)] active:scale-[0.98] transition-all text-left group">
                  <div className="w-2 h-2 rounded-full bg-[var(--w-text-muted)] shrink-0" />
                  <span className="flex-1 text-xs text-[var(--w-text-sec)] group-hover:text-[var(--w-text)] transition-colors leading-tight">Relancer clients</span>
                  <span className="text-xs font-bold text-[var(--w-text-muted)] shrink-0">{stats.customersToChase}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--w-text-muted)] shrink-0" />
                </button>
              )}
              {stats.payables > 0 && (
                <button onClick={() => nav('supplier_orders')} className="w-full flex items-center gap-2 py-2 px-1.5 rounded-xl hover:bg-[var(--w-hover)] active:scale-[0.98] transition-all text-left group">
                  <div className="w-2 h-2 rounded-full bg-[var(--w-text-muted)] shrink-0" />
                  <span className="flex-1 text-xs text-[var(--w-text-sec)] group-hover:text-[var(--w-text)] transition-colors leading-tight">Payer fournisseurs</span>
                  <span className="text-xs font-bold text-[var(--w-text-muted)] shrink-0">{stats.suppliersToChase}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--w-text-muted)] shrink-0" />
                </button>
              )}
              {stats.pendingReturns > 0 && (
                <button onClick={() => nav('sales')} className="w-full flex items-center gap-2 py-2 px-1.5 rounded-xl hover:bg-[var(--w-hover)] active:scale-[0.98] transition-all text-left group">
                  <div className="w-2 h-2 rounded-full bg-[var(--w-text-muted)] shrink-0" />
                  <span className="flex-1 text-xs text-[var(--w-text-sec)] group-hover:text-[var(--w-text)] transition-colors leading-tight">Réception fournisseur</span>
                  <span className="text-xs font-bold text-[var(--w-text-muted)] shrink-0">{stats.pendingReturns}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--w-text-muted)] shrink-0" />
                </button>
              )}
              {stats.sessionInfo && (
                <button onClick={() => nav('pos')} className="w-full flex items-center gap-2 py-2 px-1.5 rounded-xl hover:bg-[var(--w-hover)] active:scale-[0.98] transition-all text-left group">
                  <div className="w-2 h-2 rounded-full bg-[var(--w-text-muted)] shrink-0" />
                  <span className="flex-1 text-xs text-[var(--w-text-sec)] group-hover:text-[var(--w-text)] transition-colors leading-tight">Clôturer caisse</span>
                  <span className="min-w-0 text-right text-[0.625rem] font-bold text-[var(--w-text-muted)]">{periodLabel}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--w-text-muted)] shrink-0" />
                </button>
              )}
              {stats.balancesReady && stats.countsReady && stats.sessionReady && !stats.receivables && !stats.payables && !stats.pendingReturns && !stats.sessionInfo && (
                <div className="flex items-center gap-2 py-2">
                  <CheckCircle className="w-4 h-4 text-[var(--w-text-muted)] shrink-0" />
                  <p className="text-xs font-semibold text-[var(--w-text-muted)]">Tout est en ordre</p>
                </div>
              )}
            </div>
          </div>
      </div>

    </div>
  );
}
