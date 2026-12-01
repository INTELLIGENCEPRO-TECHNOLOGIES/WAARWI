import { clayTouchHandlers } from '../lib/clayTouch';
import { useRealtimeTick } from '../lib/useRealtimeData';
import { type CSSProperties, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutDashboard, ShoppingCart, Package, Boxes, Users, BookOpen, Settings, LogOut, Menu, ChevronDown, Calculator, History, FileText, TrendingUp, Globe, Bell, Crown, Library, Truck, Plus, ChevronRight, BarChart3, ClipboardList, Star, PanelLeftClose, PanelLeftOpen, Search, Lock, HeartPulse, ShieldCheck, ArrowRightLeft, UserCheck, X, Monitor, Check, Activity } from 'lucide-react';
import { AddressBook, CashRegister } from './Icons';
import { AccountingNavigation } from './AccountingNavigation';
import { useApp } from '../context/AppContext';
import { usePermissions, type PermissionKey } from '../lib/permissions';
import { supabase } from '../lib/supabase';
import { useTranslation } from 'react-i18next';
import { QuickActionsPanel } from './QuickActionsPanel';
import { QuickActionProvider } from '../context/QuickActionContext';
import { CompactThemeToggle } from './ThemeToggle';
import SubscriptionStatus from './SubscriptionStatus';
import { SubscriptionPaymentButton } from './SubscriptionPaymentPanel';
import { WindowTaskbar } from './DesktopWindow';
import { useWindowManager } from '../context/WindowManagerContext';


export type Route =
  | 'dashboard' | 'pos' | 'cash_history' | 'coffre' | 'articles' | 'stock' | 'tiers'
  | 'sales' | 'billing' | 'supplier_orders' | 'online_orders' | 'master_catalog'
  | 'acc_analytics' | 'acc_assets' | 'acc_revision' | 'acc_aging' | 'acc_journal_settings' | 'acc_overview' | 'acc_entry' | 'acc_templates' | 'acc_guide' | 'acc_plan' | 'acc_journals' | 'acc_balance' | 'acc_grandlivre' | 'acc_tiers' | 'acc_search' | 'acc_cloture' | 'acc_vat' | 'acc_statement' | 'acc_bank' | 'acc_fiscal' | 'acc_financial'
  | 'ipm' | 'warranties' | 'money_transfer' | 'representatives'
  | 'settings' | 'platform_admin' | 'reports';

type NavItem = { key: Route; labelKey: string; icon: any };
type NavGroup = { titleKey: string; items: NavItem[]; compactIcon?: NavItem['icon'] };
const ACCOUNTING_SECTION = 'nav.accounting';

const NAV_ALIASES: Partial<Record<Route, string[]>> = {
  billing: ['devis', 'retour', 'retours', 'avoir', 'avoirs', 'facture', 'factures', 'quote', 'quotes', 'return', 'returns', 'credit', 'credits', 'invoice', 'invoices'],
  pos: ['vente', 'ventes', 'sale', 'sales', 'caisse', 'encaissement'],
  articles: ['produit', 'produits', 'piece', 'pieces', 'article', 'catalogue'],
  stock: ['inventaire', 'entrepot', 'depot', 'magasin'],
  tiers: ['client', 'clients', 'fournisseur', 'fournisseurs', 'customer', 'supplier'],
  sales: ['journal', 'historique', 'historique des ventes'],
  cash_history: ['caisse', 'session', 'sessions', 'cash'],
  coffre: ['coffre', 'coffre-fort', 'safe', 'vault', 'reserve'],
  supplier_orders: ['commande', 'commandes', 'achat', 'achats', 'purchase', 'orders'],
  online_orders: ['commande en ligne', 'commandes en ligne', 'online'],
  warranties: ['garantie', 'garanties', 'warranty', 'warranties'],
  representatives: ['representant', 'representants', 'rep', 'commission', 'commissions'],
  reports: ['rapport', 'rapports', 'statistique', 'statistiques', 'report', 'statistics'],
  money_transfer: ['transfert', 'transfert d argent', 'money', 'transfer', 'western union', 'ria', 'moneygram'],
  ipm: ['ipm', 'bordereau', 'bordereaux'],
  acc_analytics: ['analytique','budgets','centres de coûts','ventilations'],
  acc_assets: ['immobilisations','amortissements','registre des actifs'],
  acc_revision: ['révision comptable','dossier de révision','cycles de révision'],
  acc_aging: ['balance âgée','échéancier','échéances'],
  acc_journal_settings: ['codes journaux','journaux paramétrables'],
  acc_overview: ['accueil comptable','situation comptable'],
  acc_entry: ['saisie','nouvelle ecriture','od'],
  acc_templates: ['modèles comptables','modèles de saisie','écritures récurrentes'],
  acc_guide: ['manuel comptable','guide de comptabilité','aide comptable'],
  acc_plan: ['compte', 'comptes'],
  acc_cloture: ['cloture'],
  acc_vat: ['tva', 'taxe', 'fiscalite'],
  acc_statement: ['interrogation','releve','extrait','compte'],
  acc_bank: ['banque','rapprochement','pointage','releve'],
  acc_fiscal: ['exercice','cloture annuelle','ran','report a nouveau'],
  acc_financial: ['bilan','resultat','etats financiers','syscohada','sig'],
};

const NAV_GROUPS: NavGroup[] = [
  { titleKey: 'nav.pilotage', items: [
    { key: 'dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
  ]},
  { titleKey: 'nav.pos', items: [
    { key: 'pos', labelKey: 'nav.pos', icon: CashRegister },
    { key: 'sales', labelKey: 'nav.sales', icon: Calculator },
    { key: 'cash_history', labelKey: 'nav.cashHistory', icon: History },
    { key: 'coffre', labelKey: 'nav.coffre', icon: Lock },
  ]},
  { titleKey: 'nav.catalogStock', items: [
    { key: 'articles', labelKey: 'nav.articles', icon: Package },
    { key: 'master_catalog', labelKey: 'nav.masterCatalog', icon: Library },
    { key: 'stock', labelKey: 'nav.stock', icon: Boxes },
  ]},
  { titleKey: 'nav.commercial', items: [
    { key: 'billing', labelKey: 'nav.billing', icon: ClipboardList },
    { key: 'online_orders', labelKey: 'nav.onlineOrders', icon: Globe },
    { key: 'warranties', labelKey: 'nav.warranties', icon: ShieldCheck },
    { key: 'representatives', labelKey: 'nav.representatives', icon: UserCheck },
    { key: 'tiers', labelKey: 'nav.tiers', icon: AddressBook },
    { key: 'supplier_orders', labelKey: 'nav.supplierOrders', icon: Truck },
  ]},
  { titleKey: ACCOUNTING_SECTION, compactIcon: BookOpen, items: [
    { key: 'acc_overview', labelKey: 'nav.accountingOverview', icon: LayoutDashboard },
    { key: 'acc_entry', labelKey: 'nav.accountingEntry', icon: Plus },
    { key: 'acc_templates', labelKey: 'nav.accountingTemplates', icon: FileText },
    { key: 'acc_guide', labelKey: 'nav.accountingGuide', icon: BookOpen },
    { key: 'acc_plan', labelKey: 'nav.accountingPlan', icon: BookOpen },
    { key: 'acc_journals', labelKey: 'nav.journals', icon: FileText },
    { key: 'acc_balance', labelKey: 'nav.balance', icon: TrendingUp },
    { key: 'acc_grandlivre', labelKey: 'nav.generalLedger', icon: BookOpen },
    { key: 'acc_tiers', labelKey: 'nav.tiers', icon: Users },
    { key: 'acc_search', labelKey: 'nav.journal', icon: Search },
    { key: 'acc_statement', labelKey: 'nav.accountStatement', icon: Search },
    { key: 'acc_bank', labelKey: 'nav.bankReconciliation', icon: ArrowRightLeft },
    { key: 'acc_vat', labelKey: 'nav.vatReport', icon: FileText },
    { key: 'acc_cloture', labelKey: 'nav.closings', icon: Lock },
    { key: 'acc_fiscal', labelKey: 'nav.fiscalYears', icon: Lock },
    { key: 'acc_financial', labelKey: 'nav.financialReports', icon: FileText },
  ]},
  { titleKey: 'nav.tools', items: [
    { key: 'money_transfer', labelKey: 'nav.moneyTransfer', icon: ArrowRightLeft },
    { key: 'reports', labelKey: 'nav.reports', icon: BarChart3 },
    { key: 'ipm', labelKey: 'nav.ipm', icon: HeartPulse },
  ]},
];

// Mobile tabs are now contextual — see POS_MOBILE_TABS and DEFAULT_MOBILE_TABS below

const ROUTE_MODULE: Record<string, string> = {
  dashboard: 'dashboard', pos: 'pos', sales: 'sales', cash_history: 'cash_history',
  coffre: 'vault',
  articles: 'articles', master_catalog: 'articles', stock: 'stock',
  billing: 'billing', online_orders: 'online_orders', warranties: 'billing', representatives: 'billing',
  tiers: 'tiers', supplier_orders: 'supplier_orders',
  acc_analytics: 'accounting', acc_assets: 'accounting', acc_revision: 'accounting', acc_aging: 'accounting', acc_journal_settings: 'accounting', acc_overview: 'accounting', acc_entry: 'accounting', acc_templates: 'accounting', acc_guide: 'accounting', acc_plan: 'accounting', acc_journals: 'accounting', acc_balance: 'accounting', acc_grandlivre: 'accounting', acc_tiers: 'accounting', acc_search: 'accounting', acc_cloture: 'accounting', acc_vat: 'accounting', acc_statement: 'accounting', acc_bank: 'accounting', acc_fiscal: 'accounting', acc_financial: 'accounting',
  ipm: 'ipm', money_transfer: 'money_transfer',
  settings: 'settings', reports: 'reports',
};

const ROUTE_PERMISSION: Partial<Record<Route, PermissionKey>> = {
  dashboard: 'access_dashboard',
  pos: 'access_pos',
  articles: 'access_articles',
  master_catalog: 'access_master_catalog',
  billing: 'access_billing',
  tiers: 'access_tiers',
  reports: 'access_reports',
  sales: 'view_sales_history',
  cash_history: 'view_cash_sessions',
  coffre: 'access_vault',
  stock: 'view_stock_levels',
  supplier_orders: 'manage_supplier_orders',
  online_orders: 'manage_online_orders',
  acc_analytics: 'view_accounting',
  acc_assets: 'view_accounting',
  acc_revision: 'view_accounting',
  acc_aging: 'view_accounting',
  acc_journal_settings: 'view_accounting',
  acc_overview: 'view_accounting',
  acc_entry: 'manage_accounting',
  acc_templates: 'view_accounting',
  acc_guide: 'view_accounting',
  acc_plan: 'view_accounting',
  acc_journals: 'view_accounting',
  acc_balance: 'view_accounting',
  acc_grandlivre: 'view_accounting',
  acc_tiers: 'view_accounting',
  acc_search: 'view_accounting',
  acc_cloture: 'view_accounting',
  acc_vat: 'view_accounting',
  acc_statement: 'view_accounting',
  acc_bank: 'view_accounting',
  acc_fiscal: 'view_accounting',
  acc_financial: 'view_accounting',
  money_transfer: 'access_money_transfer',
  representatives: 'rep_view',
  settings: 'manage_settings',
};

const BREADCRUMB_MAP: Record<string, { group: string; labelKey: string }> = {
  dashboard: { group: 'nav.pilotage', labelKey: 'nav.dashboard' },
  pos: { group: 'nav.pos', labelKey: 'nav.pos' },
  sales: { group: 'nav.pos', labelKey: 'nav.sales' },
  cash_history: { group: 'nav.pos', labelKey: 'nav.cashHistory' },
  coffre: { group: 'nav.pos', labelKey: 'nav.coffre' },
  articles: { group: 'nav.catalogStock', labelKey: 'nav.articles' },
  master_catalog: { group: 'nav.catalogStock', labelKey: 'nav.masterCatalog' },
  stock: { group: 'nav.catalogStock', labelKey: 'nav.stock' },
  billing: { group: 'nav.commercial', labelKey: 'nav.billing' },
  online_orders: { group: 'nav.commercial', labelKey: 'nav.onlineOrders' },
  warranties: { group: 'nav.commercial', labelKey: 'nav.warranties' },
  representatives: { group: 'nav.commercial', labelKey: 'nav.representatives' },
  tiers: { group: 'nav.commercial', labelKey: 'nav.tiers' },
  supplier_orders: { group: 'nav.commercial', labelKey: 'nav.supplierOrders' },
  acc_analytics: {group:'nav.accounting',labelKey:'nav.accountingAnalytics'},
  acc_assets: {group:'nav.accounting',labelKey:'nav.accountingAssets'},
  acc_revision: {group:'nav.accounting',labelKey:'nav.accountingRevision'},
  acc_aging: {group:'nav.accounting',labelKey:'nav.accountingAging'},
  acc_journal_settings: {group:'nav.accounting',labelKey:'nav.accountingJournalSettings'},
  acc_overview: { group: 'nav.accounting', labelKey: 'nav.accountingOverview' },
  acc_entry: { group: 'nav.accounting', labelKey: 'nav.accountingEntry' },
  acc_templates: { group: 'nav.accounting', labelKey: 'nav.accountingTemplates' },
  acc_guide: { group: 'nav.accounting', labelKey: 'nav.accountingGuide' },
  acc_plan: { group: 'nav.accounting', labelKey: 'nav.accountingPlan' },
  acc_journals: { group: 'nav.accounting', labelKey: 'nav.journals' },
  acc_balance: { group: 'nav.accounting', labelKey: 'nav.balance' },
  acc_grandlivre: { group: 'nav.accounting', labelKey: 'nav.generalLedger' },
  acc_tiers: { group: 'nav.accounting', labelKey: 'nav.tiers' },
  acc_search: { group: 'nav.accounting', labelKey: 'nav.journal' },
  acc_cloture: { group: 'nav.accounting', labelKey: 'nav.closings' },
  acc_vat: { group: 'nav.accounting', labelKey: 'nav.vatReport' },
  acc_statement: { group: 'nav.accounting', labelKey: 'nav.accountStatement' },
  acc_bank: { group: 'nav.accounting', labelKey: 'nav.bankReconciliation' },
  acc_fiscal: { group: 'nav.accounting', labelKey: 'nav.fiscalYears' },
  acc_financial: { group: 'nav.accounting', labelKey: 'nav.financialReports' },
  money_transfer: { group: 'nav.tools', labelKey: 'nav.moneyTransfer' },
  reports: { group: 'nav.tools', labelKey: 'nav.reports' },
  ipm: { group: 'nav.tools', labelKey: 'nav.ipm' },
  settings: { group: 'nav.system', labelKey: 'nav.settings' },
  platform_admin: { group: 'nav.platform', labelKey: 'nav.platform' },
};

const POS_MOBILE_TABS: { key: Route; labelKey: string; icon: any }[] = [
  { key: 'dashboard', labelKey: 'nav.home', icon: LayoutDashboard },
  { key: 'pos', labelKey: 'nav.pos', icon: CashRegister },
  { key: 'tiers', labelKey: 'nav.tiers', icon: AddressBook },
  { key: 'settings', labelKey: 'nav.settings', icon: Settings },
];

const DEFAULT_MOBILE_TABS: { key: Route; labelKey: string; icon: any }[] = [
  { key: 'dashboard', labelKey: 'nav.home', icon: LayoutDashboard },
  { key: 'billing', labelKey: 'nav.billing', icon: ClipboardList },
  { key: 'articles', labelKey: 'nav.articles', icon: Package },
  { key: 'settings', labelKey: 'nav.settings', icon: Settings },
];

function getUsageMap(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem('nav_usage') || '{}'); } catch { return {}; }
}
function trackUsage(key: Route) {
  try {
    const map = getUsageMap();
    map[key] = (map[key] || 0) + 1;
    localStorage.setItem('nav_usage', JSON.stringify(map));
  } catch {}
}

export function Shell({ route, onRoute, children, onOpenSubscription }: {
  route: Route; onRoute: (r: Route) => void; children: ReactNode; onOpenSubscription?: () => void;
}) {
  const { t } = useTranslation();
  const { tenant, profile, signOut, sites, currentSite, setCurrentSite, setDefaultSite, localDefaultSiteId, posCartCount, posCartOpen, setPosCart } = useApp();
  const brandLogo = currentSite?.logo_url || tenant?.logo_url;
  const brandName = currentSite?.logo_url ? currentSite.name : tenant?.name;
  const effectiveDefaultSiteId = localDefaultSiteId ?? (profile as any)?.default_site_id ?? null;
  const { can, loading: permsLoading } = usePermissions();
  const isSuperAdmin = profile?.role === 'super_admin';
  const isPharmacy = (tenant?.business_activity_type_name || '').toLowerCase() === 'pharmacie';
  const activityLower = (tenant?.business_activity_type_name || '').toLowerCase().trim();
  const isImeiActivity = ['électroménager', 'electromenager', 'smartphones et accessoires', 'smartphones'].some(t => activityLower.includes(t));
  const enabledModules: string[] = Array.isArray((tenant as any)?.enabled_modules)
    ? (tenant as any).enabled_modules
    : ['dashboard','pos','cash_history','articles','stock','tiers','sales','billing','supplier_orders','online_orders','accounting','settings','reports','ipm'];
  const routeVisible = (key: Route) => {
    if (key === 'ipm' && !isPharmacy) return false;
    if (key === 'warranties' && !isImeiActivity) return false;
    const mod = ROUTE_MODULE[key];
    if (mod && !enabledModules.includes(mod)) return false;
    const perm = ROUTE_PERMISSION[key];
    if (perm && permsLoading) return false;
    if (perm && !can(perm)) return false;
    return true;
  };

  const isAccounting = ROUTE_MODULE[route] === 'accounting';
  const navItemActive = (key: Route) => key === 'acc_overview' ? isAccounting : route === key;
  const visibleNav = NAV_GROUPS
    .map(g => ({
      ...g,
      items: g.items.filter(i => routeVisible(i.key) && (g.titleKey !== ACCOUNTING_SECTION || i.key === 'acc_overview')).map(i => g.titleKey === ACCOUNTING_SECTION ? {...i, labelKey: 'nav.accounting', icon: BookOpen} : i),
    }))
    .filter(g => g.items.length > 0);
  const visibleMobileTabs = (route === 'pos' ? POS_MOBILE_TABS : DEFAULT_MOBILE_TABS).filter(t => routeVisible(t.key));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  useEffect(() => {
    if (isAccounting && window.matchMedia('(max-width: 1023px)').matches) setFabOpen(false);
  }, [isAccounting]);
  const [newOrdersCount, setNewOrdersCount] = useState(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarManualOverride, setSidebarManualOverride] = useState(false);

  // Hover-expand: only on desktop with a real pointer
  const [hoverExpanded, setHoverExpanded] = useState(false);
  const canHoverRef = useRef(false);
  useEffect(() => {
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    canHoverRef.current = mq.matches;
    const h = (e: MediaQueryListEvent) => { canHoverRef.current = e.matches; if (!e.matches) setHoverExpanded(false); };
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);
  const hoverTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSidebarEnter = useCallback(() => {
    if (!canHoverRef.current || !sidebarCollapsed) return;
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    setHoverExpanded(true);
  }, [sidebarCollapsed]);
  const onSidebarLeave = useCallback(() => {
    if (!canHoverRef.current) return;
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    hoverTimeout.current = setTimeout(() => setHoverExpanded(false), 80);
  }, []);
  const onSidebarFocusIn = useCallback(() => {
    if (!canHoverRef.current || !sidebarCollapsed) return;
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    setHoverExpanded(true);
  }, [sidebarCollapsed]);
  const onSidebarFocusOut = useCallback((e: React.FocusEvent) => {
    if (!canHoverRef.current) return;
    const aside = e.currentTarget as HTMLElement;
    requestAnimationFrame(() => {
      if (!aside.contains(document.activeElement)) setHoverExpanded(false);
    });
  }, []);
  useEffect(() => {
    if (!sidebarCollapsed) setHoverExpanded(false);
  }, [sidebarCollapsed]);
  const sidebarVisualCollapsed = sidebarCollapsed && !hoverExpanded;
  const wm = useWindowManager();

  // Publish work-area metrics to CSS vars so DesktopWindow can clamp/maximize within them.
  useEffect(() => {
    const root = document.documentElement;
    const isDesktop = window.matchMedia('(min-width: 1024px)').matches;
    const sidebarW = isDesktop ? (sidebarVisualCollapsed ? 72 : 240) : 0;
    root.style.setProperty('--w-sidebar-w', `${sidebarW}px`);
    root.style.setProperty('--w-topbar-h', `56px`);
    const hasMinimized = wm.windows.some(w => w.minimized);
    root.style.setProperty('--w-taskbar-h', hasMinimized ? '40px' : '0px');
  }, [sidebarVisualCollapsed, wm.windows]);

  // Menu click on Facturation/Achats: always restore/reopen its page window, even when already on that route.
  const handleRoute = useCallback((r: Route) => {
    if (r === 'billing') {
      const hasPage = wm.windows.some(w => w.id === 'billing-page');
      if (hasPage) {
        wm.setMaximized('billing-page', true);
        wm.restore('billing-page');
      }
      if (route === 'billing') return;
    }
    if (r === 'supplier_orders') {
      const hasPage = wm.windows.some(w => w.id === 'supplier-orders-page');
      if (hasPage) wm.restore('supplier-orders-page');
      if (route === 'supplier_orders') return;
    }
    if (r === 'tiers') {
      const hasPage = wm.windows.some(w => w.id === 'tiers-page');
      if (hasPage) wm.restore('tiers-page');
      if (route === 'tiers') return;
    }
    if (ROUTE_MODULE[route]==='accounting') {
      if(ROUTE_MODULE[r]==='accounting')window.dispatchEvent(new CustomEvent('waarwi:accounting-open-window',{detail:{route:r}}));

    }
    onRoute(r);
  }, [onRoute, route, wm]);

  useEffect(() => {
    if (route === 'pos') {
      if (!sidebarManualOverride) setSidebarCollapsed(true);
    } else {
      setSidebarManualOverride(false);
    }
  }, [route]);
  const [now, setNow] = useState(() => new Date());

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

  const sectionStorageKey = tenant?.id && profile?.id ? `sidebar_sections_${tenant.id}_${profile.id}` : null;
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!sectionStorageKey) return;
    try {
      const raw = localStorage.getItem(sectionStorageKey);
      setOpenSections(raw ? JSON.parse(raw) : {});
    } catch { setOpenSections({}); }
  }, [sectionStorageKey]);
  const isSectionOpen = (titleKey: string) => openSections[titleKey] ?? (titleKey !== ACCOUNTING_SECTION);
  const setSectionExpanded = useCallback((titleKey: string, expanded?: boolean) => {
    setOpenSections(prev => {
      const current = prev[titleKey] ?? (titleKey !== ACCOUNTING_SECTION);
      const nextOpen = expanded ?? !current;
      if (nextOpen === current) return prev;
      const next = { ...prev, [titleKey]: nextOpen };
      if (sectionStorageKey) { try { localStorage.setItem(sectionStorageKey, JSON.stringify(next)); } catch {} }
      return next;
    });
  }, [sectionStorageKey]);

  const ordersTick = useRealtimeTick(['online_orders']);
  useEffect(() => {
    if (!tenant) return;
    let active = true;
    const load = async () => {
      const { count } = await supabase
        .from('online_orders')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', tenant.id)
        .eq('status', 'nouvelle');
      if (active) setNewOrdersCount(count || 0);
    };
    load();
    return () => { active = false; };
  }, [tenant?.id, ordersTick]);

  const badgeFor = (key: Route) => {
    if (key === 'online_orders' && newOrdersCount > 0) return newOrdersCount;
    return 0;
  };
  const [closing, setClosing] = useState(false);
  const [siteOpen, setSiteOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [shellSubInfo, setShellSubInfo] = useState<{ planName: string; status: string; expiresAt: string | null; billingCycle: string } | null>(null);

  useEffect(() => {
    if (!tenant) return;
    const planCode = (tenant as any)?.plan || (tenant as any)?.selected_plan_code;
    const approvalStatus = (tenant as any)?.approval_status;
    const trialEnd = (tenant as any)?.trial_end_date || null;
    const planExpires = (tenant as any)?.plan_expires_at || null;
    const billingCycle = (tenant as any)?.billing_cycle || 'monthly';
    const now = Date.now();
    let status: string;
    let expiresAt: string | null;
    if (approvalStatus !== 'approved') { status = 'pending_review'; expiresAt = null; }
    else if (billingCycle === 'lifetime') { status = 'active'; expiresAt = null; }
    else if (trialEnd && new Date(trialEnd).getTime() > now) { status = 'trial_active'; expiresAt = trialEnd; }
    else if (planExpires && new Date(planExpires).getTime() < now) { status = 'expired'; expiresAt = planExpires; }
    else { status = 'active'; expiresAt = planExpires; }
    if (planCode) {
      supabase.from('plans').select('name').eq('code', planCode).maybeSingle().then(({ data }) => {
        setShellSubInfo({ planName: data?.name || planCode, status, expiresAt, billingCycle });
      });
    } else {
      setShellSubInfo({ planName: 'Standard', status, expiresAt, billingCycle });
    }
  }, [tenant]);
  const [siteConfirmPending, setSiteConfirmPending] = useState<typeof sites[0] | null>(null);

  const isPOS = route === 'pos';
  const isTiers = route === 'tiers';
  const isDashboard = route === 'dashboard';
  const isPlatformAdmin = route === 'platform_admin';
  const [dashMenuOpen, setDashMenuOpen] = useState(false);
  useEffect(() => { if (!isDashboard) setDashMenuOpen(false); }, [isDashboard]);

  useEffect(() => {
    if (ROUTE_MODULE[route] === 'accounting') setSectionExpanded(ACCOUNTING_SECTION, true);
  }, [route, setSectionExpanded]);

  // Track page usage for dynamic nav ordering
  const [usageTick, setUsageTick] = useState(0);
  useEffect(() => { trackUsage(route); setUsageTick(t => t + 1); }, [route]);

  // Sidebar search
  const [navSearch, setNavSearch] = useState('');
  const navSearchRef = useRef<HTMLInputElement | null>(null);
  const [, setSearchFocused] = useState(false);
  const [searchExpanded, setSearchExpanded] = useState(false);

  const allNavItems = useMemo(() => NAV_GROUPS.flatMap(group =>
    group.items.map(item => ({ ...item, group: group.titleKey })),
  ), []);

  const searchResults = useMemo(() => {
    if (!navSearch.trim()) return [];
    const q = navSearch.toLowerCase().trim();
    return allNavItems.filter(item => {
      if (!routeVisible(item.key)) return false;
      const label = t(item.labelKey).toLowerCase();
      const aliases = NAV_ALIASES[item.key] || [];
      const matchesAccounting = item.group === ACCOUNTING_SECTION
        && (q === t(ACCOUNTING_SECTION).toLowerCase() || q === 'comptabilite');
      return matchesAccounting || label.includes(q) || item.key.toLowerCase().includes(q) || aliases.some(a => a.includes(q) || q.includes(a));
    }).slice(0, 8);
  }, [navSearch, usageTick, permsLoading]);

  // Sort nav groups items by usage (most used first) — only when not searching
  const sortedNav = useMemo(() => {
    if (navSearch.trim()) return visibleNav;
    const usage = getUsageMap();
    return visibleNav.map(g => ({
      ...g,
      items: g.titleKey === ACCOUNTING_SECTION ? g.items : [...g.items].sort((a, b) => {
        const aUsage = usage[a.key] || 0;
        const bUsage = usage[b.key] || 0;
        if (bUsage !== aUsage) return bUsage - aUsage;
        return 0;
      }),
    }));
  }, [navSearch, usageTick, permsLoading]);

  const panelRef = useRef<HTMLElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const touch = useRef<{ x: number; y: number; active: boolean; dx: number }>({ x: 0, y: 0, active: false, dx: 0 });
  const openTouch = useRef<{ x: number; y: number; active: boolean; moved: boolean }>({ x: 0, y: 0, active: false, moved: false });


  const onMainTouchStart = (e: React.TouchEvent) => {
    if (mobileOpen) return;
    const t = e.touches[0];
    if (t.clientX > 28) return;
    openTouch.current = { x: t.clientX, y: t.clientY, active: true, moved: false };
  };
  const onMainTouchMove = (e: React.TouchEvent) => {
    if (!openTouch.current.active) return;
    const t = e.touches[0];
    const dx = t.clientX - openTouch.current.x;
    const dy = Math.abs(t.clientY - openTouch.current.y);
    if (dy > Math.abs(dx) + 8) { openTouch.current.active = false; return; }
    if (dx > 10) openTouch.current.moved = true;
  };
  const onMainTouchEnd = () => {
    if (openTouch.current.active && openTouch.current.moved) setMobileOpen(true);
    openTouch.current = { x: 0, y: 0, active: false, moved: false };
  };

  const closeDrawer = () => {
    setClosing(true);
    setTimeout(() => { setMobileOpen(false); setClosing(false); }, 200);
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (!panelRef.current) return;
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.closest('button[role="search-clear"]')) return;
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY, active: true, dx: 0 };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!touch.current.active || !panelRef.current) return;
    const t = e.touches[0];
    const dx = t.clientX - touch.current.x;
    const dy = t.clientY - touch.current.y;
    if (Math.abs(dy) > Math.abs(dx) + 8) { touch.current.active = false; return; }
    if (dx < 0) {
      touch.current.dx = dx;
      panelRef.current.style.transform = `translateX(${dx}px)`;
      if (overlayRef.current) overlayRef.current.style.opacity = String(Math.max(0, 1 + dx / 280));
    }
  };
  const onTouchEnd = () => {
    if (!touch.current.active || !panelRef.current) { touch.current.active = false; return; }
    touch.current.active = false;
    const dx = touch.current.dx;
    if (dx < -90) {
      panelRef.current.style.transition = 'transform 200ms ease';
      panelRef.current.style.transform = 'translateX(-110%)';
      if (overlayRef.current) { overlayRef.current.style.transition = 'opacity 200ms'; overlayRef.current.style.opacity = '0'; }
      setTimeout(() => setMobileOpen(false), 200);
    } else {
      panelRef.current.style.transition = 'transform 200ms ease';
      panelRef.current.style.transform = '';
      if (overlayRef.current) { overlayRef.current.style.transition = 'opacity 200ms'; overlayRef.current.style.opacity = ''; }
      setTimeout(() => { if (panelRef.current) panelRef.current.style.transition = ''; if (overlayRef.current) overlayRef.current.style.transition = ''; }, 220);
    }
  };

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeDrawer(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setFabOpen(v => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const navList = (
    <nav className={`flex-1 overflow-y-auto py-4 space-y-4 side-scroll ${sidebarVisualCollapsed ? 'px-2' : 'px-3'}`}>
      {isSuperAdmin ? (
        <div>
          {!sidebarVisualCollapsed && <div className={`px-3 mb-1 text-[10px] font-semibold tracking-widest uppercase text-[var(--w-text-muted)]`}>Plateforme</div>}
          <button
            onClick={() => { onRoute('platform_admin'); setMobileOpen(false); }}
            className={`nav-item clay-action ${route === 'platform_admin' ? 'nav-item-active' : 'nav-item-idle'} ${sidebarVisualCollapsed ? 'justify-center px-0' : ''}`}
            title={sidebarVisualCollapsed ? t('nav.platform') : undefined}
          >
            <Crown className={`w-[17px] h-[17px] flex-shrink-0 ${route === 'platform_admin' ? 'text-[var(--w-text)]' : 'text-[var(--w-text-muted)]'}`} />
            {!sidebarVisualCollapsed && <span>{t('nav.platform')}</span>}
          </button>
        </div>
      ) : (
      <>
      {!sidebarVisualCollapsed && (
        <div className="px-1 mb-1">
          {searchExpanded ? (
            <div className="neo-shell-search relative flex items-center">
              <Search className={`absolute left-1 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--w-text-muted)]`} />
              <input
                ref={navSearchRef}
                autoFocus
                type="text"
                value={navSearch}
                onChange={e => setNavSearch(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => { setTimeout(() => setSearchFocused(false), 150); if (!navSearch) setSearchExpanded(false); }}
                placeholder={t('nav.search')}
                className={`neo-shell-search-input w-full pl-7 pr-6 py-1.5 text-[13px] outline-none bg-transparent border-0 transition-colors text-[var(--w-text)] placeholder:text-[var(--w-text-muted)]`}
              />
              {navSearch ? (
                <button onClick={() => { setNavSearch(''); navSearchRef.current?.focus(); }} className={`absolute right-1 top-1/2 -translate-y-1/2 text-[var(--w-text-muted)] hover:text-[var(--w-text-sec)]`}>
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button onClick={() => setSearchExpanded(false)} className={`absolute right-1 top-1/2 -translate-y-1/2 text-[var(--w-text-muted)] hover:text-[var(--w-text-sec)]`}>
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <button
              onClick={() => { setSearchExpanded(true); setTimeout(() => navSearchRef.current?.focus(), 10); }}
              className={`neo-shell-icon flex items-center justify-center w-8 h-8 rounded-lg transition-colors text-[var(--w-text-muted)] hover:bg-[var(--w-hover)] hover:text-[var(--w-text-sec)]`}
              title={t('nav.search')}
            >
              <Search className="w-4 h-4" />
            </button>
          )}
        </div>
      )}
      {!sidebarVisualCollapsed && !navSearch.trim() && (
        <div className={`border-b border-[var(--w-separator-l)]`} />
      )}
      {navSearch.trim() && searchResults.length > 0 && (
        <div className="space-y-0.5 px-1">
          {!sidebarVisualCollapsed && <div className={`px-2 mb-1 text-[10px] font-semibold tracking-widest uppercase text-[var(--w-text-muted)]`}>{t('nav.searchResults')}</div>}
          {searchResults.map(item => {
            const Icon = item.icon;
            const active = navItemActive(item.key);
            return (
              <button
                key={item.key}
                onClick={() => { handleRoute(item.key); setNavSearch(''); setMobileOpen(false); }}
                className={`nav-item clay-action ${active ? 'nav-item-active' : 'nav-item-idle'}`}
              >
                <Icon className={`w-[17px] h-[17px] flex-shrink-0 ${active ? 'text-[var(--w-text)]' : 'text-[var(--w-text-muted)]'}`} />
                {!sidebarVisualCollapsed && <span className="whitespace-nowrap">{t(item.labelKey)}</span>}
              </button>
            );
          })}
        </div>
      )}
      {navSearch.trim() && searchResults.length === 0 && !sidebarVisualCollapsed && (
        <div className={`px-3 py-4 text-center text-[13px] text-[var(--w-text-muted)]`}>{t('nav.noResults')}</div>
      )}
      {!navSearch.trim() && sortedNav.map(group => {
        const CompactIcon = group.compactIcon;
        const sectionOpen = sidebarVisualCollapsed ? !CompactIcon : isSectionOpen(group.titleKey);
        if(group.titleKey===ACCOUNTING_SECTION){const active=isAccounting;return <div key={group.titleKey}><button type="button" onClick={()=>{handleRoute('acc_overview');setMobileOpen(false);}} className={`nav-item clay-action ${active?'nav-item-active':'nav-item-idle'} ${sidebarVisualCollapsed?'justify-center px-0':''}`} title={t('nav.accounting')} aria-current={active?'page':undefined}><BookOpen className="w-[17px] h-[17px] shrink-0"/>{!sidebarVisualCollapsed&&<span>{t('nav.accounting')}</span>}</button></div>;}
        const sectionId = `nav-section-${group.titleKey.replace(/[^a-zA-Z0-9]/g, '-')}`;
        return (
        <div key={group.titleKey}>
          {(!sidebarVisualCollapsed || CompactIcon) && (
            <button
              type="button"
              onClick={() => {
                if (sidebarVisualCollapsed) {
                  setSidebarCollapsed(false);
                  if (isPOS) setSidebarManualOverride(true);
                  setSectionExpanded(group.titleKey, true);
                } else {
                  setSectionExpanded(group.titleKey);
                }
              }}
              aria-expanded={sectionOpen}
              aria-controls={sectionId}
              title={sidebarVisualCollapsed ? t(group.titleKey) : undefined}
              className={`flex w-full items-center rounded text-[11px] font-semibold uppercase tracking-wider text-[var(--w-text-muted)] transition-colors hover:text-[var(--w-text-sec)] focus:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400 ${sidebarVisualCollapsed ? 'h-[42px] justify-center' : 'mb-1 gap-1.5 px-3 py-1'}`}
            >
              {sidebarVisualCollapsed && CompactIcon ? (
                <CompactIcon className="h-[17px] w-[17px]" aria-hidden="true" />
              ) : (
                <>
                  {sectionOpen
                    ? <ChevronDown className="w-4 h-4 flex-shrink-0" />
                    : <ChevronRight className="w-4 h-4 flex-shrink-0" />}
                  <span>{t(group.titleKey)}</span>
                </>
              )}
            </button>
          )}
          <div id={sectionId} className="space-y-0.5" style={{ display: sectionOpen ? undefined : 'none' }}>
            {group.items.map(item => {
              const Icon = item.icon;
              const active = navItemActive(item.key);
              const badge = badgeFor(item.key);
              return (
                <button
                  key={item.key}
                  onClick={() => { handleRoute(item.key); setMobileOpen(false); }}
                  className={`nav-item clay-action ${active ? 'nav-item-active' : 'nav-item-idle'} ${sidebarVisualCollapsed ? 'justify-center px-0' : ''}`}
                  title={sidebarVisualCollapsed ? t(item.labelKey) : undefined}
                >
                  <Icon className={`w-[17px] h-[17px] flex-shrink-0 ${active ? 'text-[var(--w-text)]' : 'text-[var(--w-text-muted)]'}`} />
                  {!sidebarVisualCollapsed && <span className="whitespace-normal break-words">{t(item.labelKey)}</span>}
                  {!sidebarVisualCollapsed && badge > 0 && (
                    <span className={`ml-auto min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center rounded-full text-[10px] font-bold ${active ? 'bg-white text-neutral-900' : 'bg-red-500 text-white'}`}>{badge > 99 ? '99+' : badge}</span>
                  )}
                  {sidebarVisualCollapsed && badge > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-red-500 text-white text-[8px] font-bold flex items-center justify-center">{badge > 9 ? '9+' : badge}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        );
      })}
      </>
      )}
    </nav>
  );
  return (
    <QuickActionProvider onNavigate={(r) => { onRoute(r as Route); setMobileOpen(false); }}>
    <div className={`neo-shell flex flex-col overflow-hidden ${isDashboard && !dashMenuOpen ? 'neo-shell-dashboard' : ''} ${isPlatformAdmin ? 'h-[100dvh] bg-[var(--w-bg)]' : isAccounting ? 'h-[100dvh] min-h-0 bg-white lg:h-screen lg:min-h-screen' : 'min-h-screen h-screen bg-white'}`}>
      {/* Desktop header */}
      <header
        className={`neo-shell-header ${(isDashboard && !dashMenuOpen) || isPlatformAdmin ? 'hidden' : 'hidden lg:flex'} items-center h-14 border-b ${isPOS ? 'pos-header-sep' : 'border-neutral-200'} bg-white sticky top-0 z-30 flex-shrink-0`}
        style={{ '--neo-shell-menu-layer': wm.topZ + 1 } as CSSProperties}
      >
        <div className={`flex items-center gap-2.5 px-4 h-full transition-all duration-200 ${sidebarCollapsed ? 'w-[72px]' : ''}`}>
          {brandLogo ? (
            <img src={brandLogo} alt={brandName} className="w-9 h-9 object-contain flex-shrink-0" />
          ) : (
            <img src="/newlogo.png" alt="WAARWI" className="h-7 w-auto max-w-[120px] object-contain flex-shrink-0 w-platform-logo" />
          )}
          {!sidebarCollapsed && (
            <div className="leading-tight">
              {brandLogo && <div className="text-sm font-bold text-neutral-900 tracking-tight whitespace-nowrap">{brandName || 'WAARWI'}</div>}
              {tenant?.slogan && <div className="text-[10px] text-neutral-500 leading-tight whitespace-nowrap">{tenant.slogan}</div>}
            </div>
          )}
        </div>
        <div className="flex-1 flex items-center gap-3 px-5">
          <div className="flex-1" />
          {(shellSubInfo || onOpenSubscription) && (
            <div className="flex shrink-0 items-center gap-3">
              {shellSubInfo && <SubscriptionStatus info={shellSubInfo} compact={isDashboard} onClick={() => onRoute('settings')} />}
              {onOpenSubscription && <SubscriptionPaymentButton onClick={onOpenSubscription} />}
            </div>
          )}
          {shellSubInfo && sites.length > 1 && !isDashboard && <div className="w-px h-5 bg-neutral-200 shrink-0" />}
          {/* Desktop site selector dropdown — hidden on dashboard (has its own) */}
          {sites.length > 1 && !isDashboard && (
            <div className="relative">
              <button
                onClick={() => setSiteOpen(!siteOpen)}
                aria-expanded={siteOpen}
                className="neo-shell-header-action flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-neutral-50 transition-colors"
              >
                <span className="text-[12px] text-neutral-500 whitespace-nowrap">Magasin actif:</span>
                <span className="text-[12px] font-semibold text-neutral-900 whitespace-nowrap">{currentSite?.name || 'Site'}</span>
                <ChevronDown className={`w-3.5 h-3.5 text-neutral-400 transition-transform ${siteOpen ? 'rotate-180' : ''}`} />
              </button>
              {siteOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setSiteOpen(false)} />
                  <div className="neo-shell-popover absolute right-0 top-full mt-1.5 w-60 bg-white rounded-xl shadow-elevated border border-neutral-200 py-1 z-50 max-h-80 overflow-y-auto">
                    <div className="px-3 py-1.5 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">Magasins</div>
                    {sites.map(s => {
                      const isActive = currentSite?.id === s.id;
                      const isDefault = effectiveDefaultSiteId === s.id;
                      return (
                        <div
                          key={s.id}
                          className={`flex items-center gap-2 px-2.5 py-2 mx-1 rounded-lg cursor-pointer transition-colors ${isActive ? 'bg-neutral-100' : 'hover:bg-neutral-50'}`}
                          onClick={() => { if (isActive) { setSiteOpen(false); return; } setSiteConfirmPending(s); setSiteOpen(false); }}
                        >
                          <div className={`w-4.5 h-4.5 w-[18px] h-[18px] rounded border-2 flex items-center justify-center shrink-0 ${isActive ? 'border-neutral-900 bg-neutral-900' : 'border-neutral-300'}`}>
                            {isActive && <Check className="w-2.5 h-2.5 text-white" />}
                          </div>
                          <span className={`flex-1 text-sm truncate ${isActive ? 'font-semibold text-neutral-900' : 'text-neutral-600'}`}>{s.name}</span>
                          {isDefault && <Star className="w-3.5 h-3.5 text-neutral-900 shrink-0" fill="currentColor" />}
                          {!isDefault && (
                            <button
                              onClick={(e) => { e.stopPropagation(); setDefaultSite(s); }}
                              className="shrink-0 p-0.5 rounded text-neutral-300 hover:text-neutral-700 transition-colors"
                              title="Definir comme defaut"
                            >
                              <Star className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
          <div className={`flex items-center gap-2 shrink-0 ${isDashboard ? 'hidden' : ''}`}>
            <button
              onClick={() => setFabOpen(v => !v)}
              aria-expanded={fabOpen}
              className={`neo-shell-header-action flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors ${fabOpen ? 'text-neutral-900 bg-neutral-50' : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50 quick-action-pulse'}`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>{t('quickAction.title')}</span>
            </button>
            {newOrdersCount > 0 && (
              <button
                onClick={() => onRoute('online_orders')}
                className="neo-shell-icon relative w-9 h-9 rounded-lg border border-neutral-200 flex items-center justify-center hover:bg-neutral-50 transition-colors"
              >
                <Bell className="w-4 h-4 text-neutral-700" />
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center border-2 border-white num">
                  {newOrdersCount > 9 ? '9+' : newOrdersCount}
                </span>
              </button>
            )}
            <div className="relative">
              <button
                onClick={() => setUserOpen(v => !v)}
                aria-expanded={userOpen}
                className="neo-shell-profile flex items-center gap-2 pl-1 pr-2 h-9 rounded-lg hover:bg-neutral-50 transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-neutral-900 flex items-center justify-center text-white text-[12px] font-bold">
                  {(profile?.full_name || profile?.email || '?').charAt(0).toUpperCase()}
                </div>
                <div className="text-left leading-tight">
                  <div className="text-[12px] font-semibold text-neutral-900 whitespace-nowrap">{profile?.full_name || profile?.email}</div>
                  <div className="text-[9px] text-neutral-400 uppercase tracking-wider font-medium">{profile?.role}</div>
                </div>
              </button>
              {userOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setUserOpen(false)} />
                  <div className="neo-shell-popover absolute right-0 mt-2 w-56 bg-white border border-neutral-200 rounded-xl shadow-elevated py-1 animate-slide-down z-20">
                    <div className="px-3 py-2.5 border-b border-neutral-100">
                      <div className="text-sm font-semibold text-neutral-900 truncate">{profile?.full_name}</div>
                      <div className="text-xs text-neutral-500 truncate">{profile?.email}</div>
                    </div>
                    <button onClick={() => { setUserOpen(false); onRoute('settings'); }} className="w-full text-left px-3 py-2 text-sm hover:bg-neutral-50 flex items-center gap-2 transition-colors">
                      <Settings className="w-4 h-4 text-neutral-400" /> {t('nav.settings')}
                    </button>
                    <CompactThemeToggle />
                    <button onClick={signOut} className="w-full text-left px-3 py-2 text-sm hover:bg-red-50 text-red-600 flex items-center gap-2 transition-colors">
                      <LogOut className="w-4 h-4" /> Déconnexion
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 overflow-hidden relative">
      {/* Desktop sidebar: relative wrapper owns layout width, aside is absolute inside */}
      {!((isDashboard && !dashMenuOpen) || isPlatformAdmin) && (
        <div className={`hidden lg:block relative h-full flex-shrink-0 overflow-visible ${isDashboard ? 'neo-dashboard-sidebar' : 'transition-[width] duration-200'} ${(isDashboard ? sidebarVisualCollapsed : sidebarCollapsed) ? 'w-[72px]' : 'w-[240px]'}`}>
          <aside
            className={`absolute inset-y-0 left-0 z-40 flex flex-col h-full border-r sidebar-aside ${sidebarVisualCollapsed ? 'w-[72px]' : 'w-[240px]'} border-[var(--w-separator)]`}
            data-collapsed={sidebarVisualCollapsed || undefined}
            style={{ background: 'var(--w-surface)' }}
            onMouseEnter={onSidebarEnter}
            onMouseLeave={onSidebarLeave}
            onFocus={onSidebarFocusIn}
            onBlur={onSidebarFocusOut}
            {...clayTouchHandlers}
          >
            {navList}
            <div className="neo-sidebar-footer p-3 border-t space-y-2 border-[var(--w-separator-l)]">
              <button onClick={signOut} className={`neo-sidebar-footer-action w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${sidebarVisualCollapsed ? 'justify-center' : ''} text-[var(--w-text-muted)] hover:bg-[var(--w-hover)] hover:text-[var(--w-text)]`}>
                <LogOut className="w-4 h-4 flex-shrink-0" /> {!sidebarVisualCollapsed && 'Déconnexion'}
              </button>
              <div className={`flex items-center ${sidebarVisualCollapsed ? 'flex-col gap-1' : 'gap-1'}`}>
                <button
                  onClick={() => { setSidebarCollapsed(v => !v); if (isPOS) setSidebarManualOverride(true); }}
                  className={`neo-sidebar-footer-action flex-1 flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors justify-center text-[var(--w-text-muted)] hover:bg-[var(--w-hover)] hover:text-[var(--w-text-sec)]`}
                  title={sidebarCollapsed ? 'Ouvrir le menu' : 'Réduire le menu'}
                >
                  {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Mobile floating sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            ref={overlayRef}
            className={closing ? 'float-sidebar-overlay float-sidebar-overlay-out' : 'float-sidebar-overlay'}
            onClick={closeDrawer}
          />
          <aside
            ref={panelRef}
            className={closing ? 'float-sidebar-panel float-sidebar-panel-out' : 'float-sidebar-panel'}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
          >
            <div
              className="float-sidebar-content"
              {...clayTouchHandlers}
            >
              <div className={`flex items-center px-4 pt-3.5 pb-3 border-b border-[var(--w-separator-l)]`}>
                <div className="flex items-center min-w-0 shrink-0">
                  {brandLogo ? (
                    <img src={brandLogo} alt={brandName} className="w-9 h-9 object-contain shrink-0" />
                  ) : (
                    <img src="/newlogo.png" alt="WAARWI" className={`h-7 w-auto max-w-[110px] object-contain shrink-0 w-platform-logo`} />
                  )}
                </div>
                <div className="flex-1 flex flex-col items-center justify-center px-2 min-w-0">
                  <span className="text-lg font-bold tabular-nums text-[var(--w-text)] leading-none tracking-tight">
                    {now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                  <span className="text-[10px] font-medium text-[var(--w-text-muted)] capitalize leading-tight mt-0.5">
                    {now.toLocaleDateString('fr-FR', { weekday: 'long' })}
                  </span>
                  <span className="text-[9px] text-[var(--w-text-disabled)] capitalize leading-tight">
                    {now.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </span>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-2.5 pb-1 space-y-1.5 scrollbar-hide">
                {isSuperAdmin && (
                  <div>
                    <div className={`px-2.5 mb-0.5 text-[9px] font-semibold tracking-widest uppercase text-[var(--w-text-muted)]`}>Plateforme</div>
                    <button
                      onClick={() => { onRoute('platform_admin'); closeDrawer(); }}
                      className={`float-nav-item-compact clay-action ${route === 'platform_admin' ? 'float-nav-item-active' : ''}`}
                    >
                      <Crown className={`w-4 h-4 shrink-0 ${route === 'platform_admin' ? 'text-[var(--w-text)]' : 'text-[var(--w-text-muted)]'}`} />
                      <span className="truncate">{t('nav.platform')}</span>
                    </button>
                  </div>
                )}
                {!isSuperAdmin && (
                  <div className="px-1 mb-1">
                    {searchExpanded ? (
                      <div className="neo-shell-search relative flex items-center">
                        <Search className={`absolute left-1 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--w-text-muted)]`} />
                        <input
                          ref={navSearchRef}
                          autoFocus
                          type="text"
                          value={navSearch}
                          onChange={e => setNavSearch(e.target.value)}
                          onBlur={() => { if (!navSearch) setSearchExpanded(false); }}
                          placeholder={t('nav.search')}
                          className={`neo-shell-search-input w-full pl-7 pr-6 py-2 text-[13px] outline-none bg-transparent border-0 text-[var(--w-text)] placeholder:text-[var(--w-text-muted)]`}
                        />
                        {navSearch ? (
                          <button onClick={() => { setNavSearch(''); navSearchRef.current?.focus(); }} className={`absolute right-1 top-1/2 -translate-y-1/2 text-[var(--w-text-muted)] hover:text-[var(--w-text-sec)]`}>
                            <X className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button onClick={() => setSearchExpanded(false)} className={`absolute right-1 top-1/2 -translate-y-1/2 text-[var(--w-text-muted)] hover:text-[var(--w-text-sec)]`}>
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <button
                        onClick={() => { setSearchExpanded(true); setTimeout(() => navSearchRef.current?.focus(), 10); }}
                        className={`neo-shell-icon flex items-center justify-center w-8 h-8 rounded-lg transition-colors text-[var(--w-text-muted)] hover:bg-[var(--w-hover)] hover:text-[var(--w-text-sec)]`}
                        title={t('nav.search')}
                      >
                        <Search className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
                {navSearch.trim() && searchResults.length > 0 && (
                  <div className="space-y-0.5 px-1">
                    <div className={`px-2.5 mb-0.5 text-[9px] font-semibold tracking-widest uppercase text-[var(--w-text-muted)]`}>{t('nav.searchResults')}</div>
                    {searchResults.map(item => {
                      const Icon = item.icon;
                      const active = navItemActive(item.key);
                      return (
                        <button
                          key={item.key}
                          onClick={() => { handleRoute(item.key); setNavSearch(''); closeDrawer(); }}
                          className={`float-nav-item-compact clay-action ${active ? 'float-nav-item-active' : ''}`}
                        >
                          <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[var(--w-text)]' : 'text-[var(--w-text-muted)]'}`} />
                          <span className="truncate">{t(item.labelKey)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {navSearch.trim() && searchResults.length === 0 && (
                  <div className={`px-3 py-4 text-center text-[13px] text-[var(--w-text-muted)]`}>{t('nav.noResults')}</div>
                )}
                {!isSuperAdmin && !navSearch.trim() && sortedNav.map(group => {
                  const sectionOpen = isSectionOpen(group.titleKey);
                  if(group.titleKey===ACCOUNTING_SECTION)return <div key={group.titleKey}><button type="button" onClick={()=>{handleRoute('acc_overview');closeDrawer();}} className={`float-nav-item-compact clay-action ${isAccounting?'float-nav-item-active':''}`} aria-current={isAccounting?'page':undefined}><BookOpen className="w-4 h-4 shrink-0"/><span>{t('nav.accounting')}</span></button></div>;
                  const sectionId = `mnav-section-${group.titleKey.replace(/[^a-zA-Z0-9]/g, '-')}`;
                  return (
                  <div key={group.titleKey}>
                    <button
                      type="button"
                      onClick={() => setSectionExpanded(group.titleKey)}
                      aria-expanded={sectionOpen}
                      aria-controls={sectionId}
                      className={`w-full flex items-center gap-1.5 px-2.5 mb-0.5 py-1 rounded text-[9px] font-semibold tracking-widest uppercase transition-colors focus:outline-none focus-visible:ring-1 text-[var(--w-text-muted)] focus-visible:ring-neutral-400`}
                    >
                      {sectionOpen
                        ? <ChevronDown className="w-3.5 h-3.5 flex-shrink-0" />
                        : <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />}
                      <span>{t(group.titleKey)}</span>
                    </button>
                    <div id={sectionId} style={{ display: sectionOpen ? undefined : 'none' }}>
                      {group.items.map(item => {
                        const Icon = item.icon;
                        const active = navItemActive(item.key);
                        const badge = badgeFor(item.key);
                        return (
                          <button
                            key={item.key}
                            onClick={() => { handleRoute(item.key); closeDrawer(); }}
                            className={`float-nav-item-compact clay-action ${active ? 'float-nav-item-active' : ''}`}
                          >
                            <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[var(--w-text)]' : 'text-[var(--w-text-muted)]'}`} />
                            <span className="truncate">{t(item.labelKey)}</span>
                            {badge > 0 && (
                              <span className="ml-auto min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center rounded-full text-[10px] font-bold bg-red-500 text-white">{badge > 99 ? '99+' : badge}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  );
                })}
              </div>

              <div className={`px-3 pt-2 pb-2.5 border-t space-y-1.5 border-[var(--w-separator-l)]`} style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))' }}>
                {sites.length > 0 && (
                  <div>
                    <div className={`px-1 mb-1 text-[9px] font-semibold tracking-widest uppercase text-[var(--w-text-muted)]`}>Point de vente</div>
                    <div className="max-h-28 overflow-auto space-y-0.5">
                      {sites.map(s => {
                        const isDefault = effectiveDefaultSiteId === s.id;
                        return (
                          <div key={s.id} className={`flex items-center gap-1 rounded-lg transition-colors hover:bg-[var(--w-hover)]`}>
                            <button
                              onClick={() => { if (s.id === currentSite?.id) { closeDrawer(); return; } setSiteConfirmPending(s); closeDrawer(); }}
                              className={`clay-action flex-1 flex items-center px-2.5 py-1.5 text-[12px] font-medium transition-colors ${currentSite?.id === s.id ? 'clay-selected text-[var(--w-text)] font-semibold' : 'text-[var(--w-text-sec)]'}`}
                            >
                              <span className="truncate flex-1 text-left">{s.name}</span>
                            </button>
                            <button
                              onClick={() => { setDefaultSite(s); closeDrawer(); }}
                              title={isDefault ? 'Défaut' : 'Définir défaut'}
                              className={`clay-action shrink-0 p-1.5 transition-colors ${isDefault ? 'text-[var(--w-text)]' : 'text-[var(--w-text-disabled)] hover:text-[var(--w-text-sec)]'}`}
                            >
                              <Star className="w-3 h-3" fill={isDefault ? 'currentColor' : 'none'} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                <button onClick={signOut} className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-red-600 hover:bg-red-50">
                  <LogOut className="w-4 h-4" />
                  <span>Déconnexion</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0"
        onTouchStart={onMainTouchStart}
        onTouchMove={onMainTouchMove}
        onTouchEnd={onMainTouchEnd}
      >
        {/* Floating mobile hamburger with logo */}
        {!isPlatformAdmin && (
        <button
          onClick={() => setMobileOpen(true)}
          className="neo-shell-mobile-menu lg:hidden fixed z-40 flex items-center justify-center transition-all active:scale-90"
          style={{
            top: isAccounting ? 'env(safe-area-inset-top)' : 'calc(env(safe-area-inset-top) + 14px)',
            left: '12px',
            height: '48px',
            borderRadius: '0',
            background: 'transparent',
            border: 'none',
            boxShadow: 'none',
            paddingLeft: '0',
            paddingRight: '0',
            gap: '8px',
          }}
          aria-label="Menu"
        >
          <Menu className="w-5 h-5 text-neutral-800 shrink-0" strokeWidth={2.2} />
          {brandLogo ? (
            <img src={brandLogo} alt="" className="h-8 w-8 object-contain rounded" />
          ) : (
            <img src="/newlogo.png" alt="" className="h-5 w-auto max-w-[48px] object-contain w-platform-logo" />
          )}
        </button>
        )}

        {/* Desktop dashboard menu button */}
        {isDashboard && !dashMenuOpen && (
          <button
            onClick={() => setDashMenuOpen(true)}
            className="neo-shell-icon neo-dashboard-menu hidden lg:flex fixed z-40 items-center justify-center rounded-lg"
            aria-label="Menu"
          >
            <Menu className="w-5 h-5" strokeWidth={2} />
          </button>
        )}

        {/* Mobile header */}
        <header
          className={`neo-shell-header ${isPlatformAdmin ? 'hidden' : 'lg:hidden'} sticky top-0 z-30 flex items-center border-b border-neutral-200 bg-white`}
          style={{
            paddingTop: isAccounting ? 'env(safe-area-inset-top)' : 'calc(env(safe-area-inset-top) + 12px)',
            paddingBottom: isAccounting ? '0' : '12px',
            paddingLeft: '108px',
            paddingRight: '12px',
            minHeight: isAccounting ? 'calc(48px + env(safe-area-inset-top))' : 'calc(76px + env(safe-area-inset-top))',
          }}
        >
          <div className="flex-1 min-w-0 px-2">
            <div className="font-bold tracking-tight text-neutral-900 text-[13px] leading-[1.2]"
              style={{
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                wordBreak: 'break-word',
              }}
            >
              {tenant?.name || 'WAARWI'}
            </div>
            {tenant?.slogan && <div className="text-[10px] text-neutral-500 leading-tight mt-0.5 truncate">{tenant.slogan}</div>}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
          {!isDashboard && onOpenSubscription && <SubscriptionPaymentButton iconOnly onClick={onOpenSubscription} />}
          {newOrdersCount > 0 && (
            <button
              onClick={() => onRoute('online_orders')}
              className="neo-shell-icon relative w-9 h-9 rounded-lg border border-neutral-200 flex items-center justify-center hover:bg-neutral-50 transition-colors"
            >
              <Bell className="w-4 h-4 text-neutral-700" />
              <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-red-500 text-white text-[8px] font-bold flex items-center justify-center border-2 border-white num">
                {newOrdersCount > 9 ? '9+' : newOrdersCount}
              </span>
            </button>
          )}
          <div className="relative">
            <button
              onClick={() => setUserOpen(v => !v)}
              aria-expanded={userOpen}
              className="neo-shell-avatar w-10 h-10 rounded-full bg-neutral-900 flex items-center justify-center text-white text-[13px] font-bold"
            >
              {(profile?.full_name || profile?.email || '?').charAt(0).toUpperCase()}
            </button>
            {userOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setUserOpen(false)} />
                <div className="neo-shell-popover absolute right-0 mt-2 w-56 bg-white border border-neutral-200 rounded-xl shadow-elevated py-1 animate-slide-down z-20">
                  <div className="px-3 py-2.5 border-b border-neutral-100">
                    <div className="text-sm font-semibold text-neutral-900 truncate">{profile?.full_name}</div>
                    <div className="text-xs text-neutral-500 truncate">{profile?.email}</div>
                  </div>
                  <button onClick={() => { setUserOpen(false); onRoute('settings'); }} className="w-full text-left px-3 py-2 text-sm hover:bg-neutral-50 flex items-center gap-2 transition-colors">
                    <Settings className="w-4 h-4 text-neutral-400" /> Paramètres
                  </button>
                  <CompactThemeToggle />
                  <button onClick={signOut} className="w-full text-left px-3 py-2 text-sm hover:bg-red-50 text-red-600 flex items-center gap-2 transition-colors">
                    <LogOut className="w-4 h-4" /> Déconnexion
                  </button>
                </div>
              </>
            )}
          </div>
          </div>
        </header>

        {isAccounting&&<div className="hidden lg:contents"><AccountingNavigation route={route} canAccess={routeVisible} onNavigate={handleRoute}/></div>}

        {/* Desktop breadcrumb bar */}
        {!isAccounting && !isDashboard && !isPOS && !isTiers && !isPlatformAdmin && !isSuperAdmin && BREADCRUMB_MAP[route] && (
          <div className="hidden lg:flex items-center gap-1.5 px-8 pt-3 pb-0 text-[12px] text-neutral-500">
            <span>{t(BREADCRUMB_MAP[route].group)}</span>
            <ChevronRight className="w-3 h-3 text-neutral-300" />
            <span className="font-medium text-neutral-700">{t(BREADCRUMB_MAP[route].labelKey)}</span>
          </div>
        )}

        <main className={`flex-1 w-full min-h-0 ${isPOS || isTiers || isPlatformAdmin || isAccounting ? 'flex flex-col max-w-none p-0 overflow-hidden' : (isDashboard && !dashMenuOpen) ? 'flex flex-col max-w-none p-0 overflow-y-auto overflow-x-hidden overscroll-none scrollbar-hide' : 'overflow-y-auto overflow-x-hidden scrollbar-hide'}`} style={{ paddingBottom: isPlatformAdmin ? 0 : 'var(--w-taskbar-h, 0px)' }}>
          {isPOS || isTiers ? (
            <div className={`flex-1 flex flex-col min-h-0 ${isPOS && posCartOpen ? 'pb-0' : 'pb-[60px]'} lg:pb-0`}>{children}</div>
          ) : isAccounting ? (
            <div className="flex flex-col flex-1 min-h-0 min-w-0 overflow-hidden">{children}</div>
          ) : isPlatformAdmin ? (
            <div className="flex-1 min-h-0">{children}</div>
          ) : (isDashboard && !dashMenuOpen) ? (
            <div className="neo-dashboard-landing flex-1 min-h-0 px-1 sm:px-2 lg:px-0 pt-3 lg:pt-0 pb-[100px] lg:pb-0">{children}</div>
          ) : (
            <div className={`w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-8 ${isAccounting?'pt-1 lg:pt-1':'pt-3 sm:pt-4 lg:pt-6'} pb-[72px] lg:pb-8 ${isDashboard ? 'dashboard-with-shell-header' : ''}`}>{children}</div>
          )}
        </main>

        {/* Bottom nav */}
        {!isAccounting && !isPlatformAdmin && !(isPOS && posCartOpen) && (
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 pointer-events-none" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          <div className="pointer-events-auto">
            <div className="neo-bottom-nav relative flex items-center justify-around h-[52px] bg-[var(--w-surface)] border-t border-neutral-200">
              <div className="absolute top-0 inset-x-0 h-px bg-neutral-100" />
              {(() => {
                const tabs = isSuperAdmin ? [{ key: 'platform_admin' as Route, labelKey: 'nav.platform', icon: Crown }] : visibleMobileTabs;
                const mid = Math.floor(tabs.length / 2);
                const left = tabs.slice(0, mid);
                const right = tabs.slice(mid);
                return (
                  <>
                    {left.map(tab => {
                      const Icon = tab.icon;
                      const active = route === tab.key;
                      const badge = tab.key === 'online_orders' ? badgeFor(tab.key) : 0;
                      return (
                        <button
                          key={tab.key}
                          onClick={() => onRoute(tab.key)}
                          aria-current={active ? 'page' : undefined}
                          className="neo-bottom-nav-item relative flex flex-col items-center justify-center gap-[2px] transition-all duration-150 active:scale-[0.88] min-w-0 flex-1 h-full"
                        >
                          <div className="relative flex items-center justify-center">
                            <Icon className={`w-[17px] h-[17px] ${active ? 'text-neutral-900' : 'text-neutral-400'}`} strokeWidth={active ? 2.2 : 1.8} />
                            {badge > 0 && (
                              <span className="absolute -top-1 -right-1.5 min-w-[12px] h-[12px] px-0.5 rounded-full bg-red-500 text-white text-[7px] font-bold flex items-center justify-center num">
                                {badge > 9 ? '9+' : badge}
                              </span>
                            )}
                          </div>
                          <span className={`text-[8px] font-medium leading-none ${active ? 'text-neutral-900' : 'text-neutral-400'}`}>{t(tab.labelKey)}</span>
                          {active && <span className="neo-bottom-nav-marker absolute bottom-[5px] left-1/2 -translate-x-1/2 w-3 h-[1.5px] rounded-full bg-neutral-900" />}
                        </button>
                      );
                    })}
                    <div className="w-[72px] shrink-0" />
                    {right.map(tab => {
                      const Icon = tab.icon;
                      const active = route === tab.key;
                      const badge = tab.key === 'online_orders' ? badgeFor(tab.key) : 0;
                      return (
                        <button
                          key={tab.key}
                          onClick={() => onRoute(tab.key)}
                          aria-current={active ? 'page' : undefined}
                          className="neo-bottom-nav-item relative flex flex-col items-center justify-center gap-[2px] transition-all duration-150 active:scale-[0.88] min-w-0 flex-1 h-full"
                        >
                          <div className="relative flex items-center justify-center">
                            <Icon className={`w-[17px] h-[17px] ${active ? 'text-neutral-900' : 'text-neutral-400'}`} strokeWidth={active ? 2.2 : 1.8} />
                            {badge > 0 && (
                              <span className="absolute -top-1 -right-1.5 min-w-[12px] h-[12px] px-0.5 rounded-full bg-red-500 text-white text-[7px] font-bold flex items-center justify-center num">
                                {badge > 9 ? '9+' : badge}
                              </span>
                            )}
                          </div>
                          <span className={`text-[8px] font-medium leading-none ${active ? 'text-neutral-900' : 'text-neutral-400'}`}>{t(tab.labelKey)}</span>
                          {active && <span className="neo-bottom-nav-marker absolute bottom-[5px] left-1/2 -translate-x-1/2 w-3 h-[1.5px] rounded-full bg-neutral-900" />}
                        </button>
                      );
                    })}
                  </>
                );
              })()}
            </div>
          </div>
        </nav>
        )}

        {/* Quick Actions Panel (mobile + desktop) */}
        {fabOpen && <QuickActionsPanel onClose={() => setFabOpen(false)} />}

        {/* FAB button */}
        {!isAccounting && !isPlatformAdmin && !(isPOS && posCartOpen) && (route === 'pos' ? (
          <button
            onClick={() => setPosCart(posCartCount, !posCartOpen)}
            aria-label="Ouvrir le panier"
            className={`neo-cart-fab lg:hidden fixed z-[45] left-1/2 flex items-center justify-center transition-all duration-200 active:scale-90${posCartCount > 0 && !posCartOpen ? ' cart-fab-blink' : ''}`}
            style={{
              bottom: 'calc(env(safe-area-inset-bottom) + 26px)',
              transform: 'translateX(-50%)',
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              background: 'var(--w-accent)',
              boxShadow: '0 4px 12px -2px rgba(0,0,0,0.25)',
              border: '1px solid var(--w-accent-border)',
            }}
          >
            <ShoppingCart className="w-5 h-5" style={{ color: 'var(--w-accent-text)' }} strokeWidth={2} />
            {posCartCount > 0 && !posCartOpen && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 text-[9px] rounded-full bg-red-500 text-white flex items-center justify-center font-bold">{posCartCount}</span>
            )}
          </button>
        ) : (
          <button
            onClick={() => setFabOpen(v => !v)}
            className={`neo-quick-fab lg:hidden fixed z-[45] left-1/2 flex items-center justify-center transition-all duration-200 active:scale-90 ${!fabOpen ? 'quick-action-pulse' : ''}`}
            style={{
              bottom: 'calc(env(safe-area-inset-bottom) + 26px)',
              transform: `translateX(-50%) ${fabOpen ? 'rotate(135deg)' : 'rotate(0deg)'}`,
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              background: 'var(--w-accent)',
              boxShadow: '0 4px 12px -2px rgba(0,0,0,0.25)',
              border: '1px solid var(--w-accent-border)',
            }}
          >
            <Plus className="w-5 h-5" style={{ color: 'var(--w-accent-text)' }} strokeWidth={2} />
          </button>
        ))}
      </div>
      </div>

      {/* Site switch confirmation modal */}
      {siteConfirmPending && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={() => setSiteConfirmPending(null)} />
          <div className="relative bg-white rounded-2xl shadow-premium border border-neutral-200 w-[90vw] max-w-[340px] overflow-hidden animate-scale-in">
            <div className="px-5 pt-5 pb-4">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-9 h-9 rounded-lg bg-neutral-100 flex items-center justify-center">
                  <Monitor className="w-4.5 h-4.5 text-neutral-700" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900">Changer de magasin</h3>
                  <p className="text-[11px] text-neutral-400">Confirmer la bascule</p>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-neutral-50 border border-neutral-100">
                  <div className="w-2 h-2 rounded-full bg-neutral-300" />
                  <span className="text-xs text-neutral-500 flex-1">Actuel</span>
                  <span className="text-xs font-medium text-neutral-700">{currentSite?.name}</span>
                </div>
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800">
                  <div className="w-2 h-2 rounded-full bg-white" />
                  <span className="text-xs text-neutral-400 flex-1">Nouveau</span>
                  <span className="text-xs font-semibold text-white">{siteConfirmPending.name}</span>
                </div>
              </div>
              {route === 'pos' && posCartCount > 0 && (
                <p className="mt-3 text-xs text-neutral-600">Le changement de magasin vide le panier en cours.</p>
              )}
            </div>
            <div className="flex border-t border-neutral-100">
              <button
                onClick={() => setSiteConfirmPending(null)}
                className="flex-1 flex items-center justify-center gap-1.5 px-4 py-3 text-xs font-medium text-neutral-500 hover:bg-neutral-50 transition-colors border-r border-neutral-100"
              >
                <X className="w-3.5 h-3.5" />
                Annuler
              </button>
              <button
                onClick={() => { setCurrentSite(siteConfirmPending); setSiteConfirmPending(null); }}
                className="flex-1 flex items-center justify-center gap-1.5 px-4 py-3 text-xs font-semibold text-neutral-900 hover:bg-neutral-50 transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    <WindowTaskbar onBeforeRestore={(id) => {
      if (id === 'billing-page' && route !== 'billing') onRoute('billing');
      if (id === 'supplier-orders-page' && route !== 'supplier_orders') onRoute('supplier_orders');
      if (id === 'tiers-page' && route !== 'tiers') onRoute('tiers');
    }} activeSiteId={currentSite?.id} />
    </QuickActionProvider>
  );
}
