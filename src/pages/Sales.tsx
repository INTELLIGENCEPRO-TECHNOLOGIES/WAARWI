import { useManagementNavigation } from '../context/ManagementNavigationContext';
import { useManagementViewport } from '../lib/useManagementViewport';
import type { VatAmounts } from '../lib/salesVat';
import { useRealtimeTick } from '../lib/useRealtimeData';
import { useEffect, useRef, useState, useCallback } from 'react';
import { Calculator, Loader2, Plus, X, Calendar, Filter, Check, Pencil, Trash2, ChevronLeft, ChevronRight, RefreshCw, Wallet, RotateCcw } from 'lucide-react';
import { PageSearch } from '../components/PageSearch';
import { supabase } from '../lib/supabase';
import { isRpcConflict } from '../lib/rpcConflict';
import { getOperationalCashContext, missingSessionMessage } from '../lib/cashSession';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { usePermissions } from '../lib/permissions';
import { formatFCFA, formatDateTime } from '../lib/format';
import { Modal, DocPanel } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';
import { PremiumDateRangePicker } from '../components/PremiumDateRangePicker';
import { printDocumentA4, buildPrintTenantForSite, type PrintTenant } from '../lib/print';
import { consumeNavContext } from '../lib/navHighlight';
import { DocSectionTitle } from '../components/DocLayout';
import { MobileInvoiceDetail } from '../components/MobileInvoiceDetail';
import { DocumentEditor, type DocLineItem, type DocHeaderForm, type DocPaymentLine } from '../components/DocumentEditor';
import { DEFAULT_DOC_SETTINGS, mergeColumns, type DocSettings } from '../components/DocumentSettingsTab';
import { DocumentEditLeaseBar } from '../components/DocumentEditLeaseBar';
import { InvoiceEditSnapshotBar } from '../components/InvoiceEditSnapshotBar';
import { useDocumentEditLease } from '../lib/useDocumentEditLease';
import { useLockedInvoiceSnapshot, type LockedInvoiceSnapshot } from '../lib/useLockedInvoiceSnapshot';

type Sale = VatAmounts & {
  discount?: number;
  id: string; sale_number: string; total: number; paid: number;
  status: string; created_at: string; source: string;
  customer_id?: string | null;
  doc_header?: Record<string, string | null> | null;
  deleted_at?: string | null;
  user_id: string;
  cash_session_id: string | null;
  accounting_status: string;
  customer_name: string | null;
  customers: { name: string } | null;
  sites: { name: string } | null;
  sale_payments?: { method_name: string }[];
  ipm_ventes?: { part_ipm: number; part_client: number; statut: string }[];
};

type DateRange = 'all' | 'today' | 'week' | 'month' | 'custom';

const PAGE_SIZE = 50;
const EDITABLE_SALE_SOURCES = new Set(['billing', 'pos', 'quote']);

function editLines(items: DocLineItem[]) {
  return items.map(({ article_id, name, quantity, unit_price, discount }) => ({
    article_id, name, quantity, unit_price, discount,
  }));
}

const DATE_OPTIONS: { value: DateRange; label: string }[] = [
  { value: 'all', label: 'Toutes les dates' },
  { value: 'today', label: "Aujourd'hui" },
  { value: 'week', label: '7 derniers jours' },
  { value: 'month', label: '30 derniers jours' },
  { value: 'custom', label: 'Personnalisé' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'Tous les statuts' },
  { value: 'paid', label: 'Payée' },
  { value: 'partial', label: 'Partielle' },
  { value: 'validated', label: 'Crédit' },
  { value: 'cancelled', label: 'Annulée' },
  { value: 'deleted', label: 'Supprimée' },
];

function statusStyles(status: string, sale?: Sale) {
  const hasIpm = sale?.ipm_ventes && sale.ipm_ventes.length > 0;
  if (status === 'paid' && hasIpm) return { textColor: 'text-neutral-700', label: 'Réglée (IPM à recouvrer)' };
  if (status === 'paid') return { textColor: 'text-neutral-700', label: 'Payée' };
  if (status === 'cancelled') return { textColor: 'text-red-600', label: 'Annulée' };
  if (status === 'deleted') return { textColor: 'text-neutral-400', label: 'Supprimée' };
  if (status === 'validated') return { textColor: 'text-slate-600', label: 'Crédit' };
  if (hasIpm) return { textColor: 'text-amber-600', label: 'Partielle (IPM)' };
  return { textColor: 'text-amber-600', label: 'Partielle' };
}

function computeDateRange(dateRange: DateRange, customFrom: string, customTo: string): { from: string | null; to: string | null } {
  if (dateRange === 'custom') {
    return {
      from: customFrom ? new Date(customFrom).toISOString() : null,
      to: customTo ? new Date(customTo + 'T23:59:59.999').toISOString() : null,
    };
  }
  if (dateRange === 'all') return { from: null, to: null };
  const cutoff = new Date();
  if (dateRange === 'today') cutoff.setHours(0, 0, 0, 0);
  else if (dateRange === 'week') cutoff.setDate(cutoff.getDate() - 7);
  else if (dateRange === 'month') cutoff.setDate(cutoff.getDate() - 30);
  return { from: cutoff.toISOString(), to: null };
}

export function Sales({ onNavigate }: { onNavigate?: (route: string) => void }) {
  const desktop = useManagementViewport() === 'desktop';
  const navigation = useManagementNavigation();
  const { tenant, currentSite, user, profile } = useApp();
  const dataTick = useRealtimeTick(['sales', 'sale_items', 'sale_payments', 'sale_returns', 'sale_return_items', 'customers']);
  const { success: toastSuccess, error: toastError } = useToast();
  const { can } = usePermissions();
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [serverTotals, setServerTotals] = useState<{ sum_total: number; sum_paid: number; count_paid: number; count_credit: number; count_cancelled: number }>({ sum_total: 0, sum_paid: 0, count_paid: 0, count_credit: 0, count_cancelled: 0 });
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [cursors, setCursors] = useState<{ val: string | null; id: string | null }[]>([]);
  const reqIdRef = useRef(0);
  const [debouncedTick, setDebouncedTick] = useState(0);
  const tickRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { if (dataTick === 0) return; if (tickRef.current) clearTimeout(tickRef.current); tickRef.current = setTimeout(() => setDebouncedTick(dataTick), 400); return () => { if (tickRef.current) clearTimeout(tickRef.current); }; }, [dataTick]);
  const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Sale | null>(null);
  const [items, setItems] = useState<any[]>([]);
  const [pays, setPays] = useState<any[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const context = JSON.stringify([tenant?.id, currentSite?.id, user?.id]);
  const currentContext = useRef(context);
  currentContext.current = context;
  const detailRequest = useRef(0);
  const editInFlight = useRef(false);
  const [accounting, setAccounting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [cancelModal, setCancelModal] = useState<Sale | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelPaymentAction, setCancelPaymentAction] = useState<'keep_credit' | 'refund_cash' | 'none'>('none');
  const [cancelling, setCancelling] = useState(false);
  const [editorItems, setEditorItems] = useState<DocLineItem[]>([]);
  const [editorPayments, setEditorPayments] = useState<DocPaymentLine[]>([]);
  const [editorHeader, setEditorHeader] = useState<DocHeaderForm>({ customer_id: '', note: '', doc_date: '', delivery_date: '', reference: '', warranty: '', representative: '', imei: '', valid_until: '' });
  const [docSettings, setDocSettings] = useState<DocSettings>(DEFAULT_DOC_SETTINGS);
  const [articles, setArticles] = useState<any[]>([]);
  const [profileNames, setProfileNames] = useState<Record<string, string>>({});
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const ctx = consumeNavContext();
    if (ctx?.highlightId) {
      setHighlightId(ctx.highlightId);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => setHighlightId(null), 6800);
    }
    return () => { if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current); };
  }, [navigation]);

  useEffect(() => {
    if (!highlightId || loading) return;
    let raf: number;
    let tries = 0;
    const tryScroll = () => {
      const el = document.querySelector(`[data-row-id="${highlightId}"]`);
      if (el) {
        el.classList.remove('waarwi-flash');
        if (el instanceof HTMLElement) void el.offsetWidth;
        el.classList.add('waarwi-flash');
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (++tries < 20) raf = requestAnimationFrame(tryScroll);
    };
    raf = requestAnimationFrame(tryScroll);
    return () => cancelAnimationFrame(raf);
  }, [highlightId, sales, loading]);

  useEffect(() => {
    if (!tenant) return;
    supabase.from('profiles').select('id, full_name, email').eq('tenant_id', tenant.id).then(({ data }) => {
      const m: Record<string, string> = {};
      (data || []).forEach((p: any) => { m[p.id] = p.full_name || p.email || ''; });
      setProfileNames(m);
    });
  }, [tenant?.id]);

  const creatorName = (userId?: string | null) => (userId && profileNames[userId]) || 'Utilisateur non renseigné';

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const debounceSearchRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounce search
  useEffect(() => {
    if (debounceSearchRef.current) clearTimeout(debounceSearchRef.current);
    debounceSearchRef.current = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(0);
      setCursors([]);
    }, 250);
    return () => { if (debounceSearchRef.current) clearTimeout(debounceSearchRef.current); };
  }, [search]);

  // Reset to page 0 when filters change
  useEffect(() => { setPage(0); setCursors([]); }, [statusFilter, dateRange, customFrom, customTo, tenant?.id, currentSite?.id]);

  // Load document settings for invoice
  useEffect(() => {
    if (!tenant) return;
    supabase
      .from('document_settings')
      .select('*')
      .eq('tenant_id', tenant.id)
      .eq('doc_type', 'invoice')
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setDocSettings({
            show_delivery_date: data.show_delivery_date ?? false,
            show_reference: data.show_reference ?? false,
            show_warranty: data.show_warranty ?? false,
            show_imei: data.show_imei ?? false,
            show_representative: data.show_representative ?? false,
            default_representative: data.default_representative ?? '',
            warranty_terms: data.warranty_terms ?? '',
            require_header_lock: data.require_header_lock ?? false,
            allow_edit: data.allow_edit ?? false,
            allow_delete: data.allow_delete ?? false,
            columns_config: mergeColumns(data.columns_config ?? []),
          });
        }
      });
  }, [tenant?.id, debouncedTick]);

  // Server-paginated fetch
  const fetchPage = useCallback(async (pageNum: number) => {
    if (!tenant || !currentSite) return;
    const myReqId = ++reqIdRef.current;
    const isRefresh = pageNum === page && sales.length > 0;
    if (isRefresh) { setRefreshing(true); }
    else if (pageNum === 0) { setLoading(true); }
    else { setRefreshing(true); }

    const { from, to } = computeDateRange(dateRange, customFrom, customTo);
    const cursor = pageNum > 0 && cursors[pageNum - 1] ? cursors[pageNum - 1] : { val: null, id: null };

    const params: Record<string, any> = {
      p_tenant_id: tenant.id,
      p_site_id: currentSite.id,
      p_page_size: PAGE_SIZE,
      p_search: debouncedSearch || null,
      p_status_filter: statusFilter || null,
      p_date_from: from,
      p_date_to: to,
    };
    if (cursor.val && cursor.id) {
      params.p_cursor_created_at = cursor.val;
      params.p_cursor_id = cursor.id;
    }

    const { data, error } = await supabase.rpc('rpc_paginated_invoices', params);
    if (myReqId !== reqIdRef.current) return;

    if (error || !data) {
      setLoading(false); setRefreshing(false);
      return;
    }

    const rows = (data.rows || []).map((r: any) => ({
      ...r,
      customers: r.customer_name ? { name: r.customer_name } : null,
      sites: null,
      sale_payments: [],
      ipm_ventes: [],
    })) as Sale[];

    setSales(rows);
    setTotalCount(data.total_count || 0);
    setServerTotals(data.totals || {});
    setHasMore(rows.length >= PAGE_SIZE);

    // Save cursor for next page
    if (rows.length > 0) {
      const lastRow = rows[rows.length - 1];
      setCursors(prev => {
        const next = [...prev];
        next[pageNum] = { val: lastRow.created_at, id: lastRow.id };
        return next;
      });
    }

    setLoading(false);
    setRefreshing(false);
  }, [tenant, currentSite, dateRange, customFrom, customTo, debouncedSearch, statusFilter, page, sales.length, cursors]);

  useEffect(() => {
    fetchPage(page);
  }, [page, debouncedSearch, statusFilter, dateRange, customFrom, customTo, tenant?.id, currentSite?.id, debouncedTick]);

  const openDetail = async (s: Sale) => {
    if (editInFlight.current) return;
    const request = ++detailRequest.current;
    setEditContext(null);
    setSelected(s); setOpen(true); setItemsLoading(true);
    setItems([]); setPays([]); setEditorItems([]); setEditorPayments([]);
    const [{ data: it }, { data: pp }, { data: fullSale }] = await Promise.all([
      supabase.from('sale_items').select('*, articles(internal_ref, oem_ref)').eq('sale_id', s.id),
      supabase.from('sale_payments').select('*').eq('sale_id', s.id),
      supabase.from('sales').select('*, customers(name, phone, address), sites(name), sale_payments(method_name), ipm_ventes(part_ipm, part_client, statut)').eq('id', s.id).maybeSingle(),
    ]);
    if (request !== detailRequest.current || context !== currentContext.current) return;
    setItems(it || []); setPays(pp || []);
    const sale = (fullSale as Sale | null) ?? s;
    setSelected(sale);
    setEditorItems((it || []).map((i: any) => ({ article_id: i.article_id, name: i.name, quantity: Number(i.quantity), unit_price: Number(i.unit_price), discount: Number(i.discount ?? 0), total: Number(i.total) })));
    setEditorPayments((pp || []).map((p: any) => ({ method_id: p.method_id || '', method_name: p.method_name, amount: Number(p.amount), reference: p.reference || '' })));
    const dh = sale.doc_header;
    setEditorHeader({ customer_id: sale.customer_id || '', note: '', doc_date: dh?.doc_date || sale.created_at.slice(0, 10), delivery_date: dh?.delivery_date || '', reference: dh?.reference || '', warranty: dh?.warranty || '', representative: dh?.representative || '', imei: dh?.imei || '', valid_until: '' });
    setItemsLoading(false);
  };

  const closeDetail = () => {
    if (editInFlight.current) return;
    detailRequest.current++;
    setOpen(false); setEditContext(null); setSelected(null);
  };

  useEffect(() => {
    setOpen(false); setEditContext(null); setSelected(null);
    return () => { detailRequest.current++; };
  }, [context]);

  useEffect(() => {
    if (!open || !isDesktop) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; };
  }, [open, isDesktop]);

  const currentIdx = selected ? sales.findIndex(s => s.id === selected.id) : -1;
  const goPrev = () => { if (currentIdx > 0) openDetail(sales[currentIdx - 1]); };
  const goNext = () => { if (currentIdx >= 0 && currentIdx < sales.length - 1) openDetail(sales[currentIdx + 1]); };

  const copyInvoiceLink = async (s: Sale) => {
    if (!s) return;
    const { data } = await supabase.from('sales').select('public_token').eq('id', s.id).maybeSingle();
    const token = (data as any)?.public_token;
    if (token) {
      const url = `${window.location.origin}/invoice/${token}`;
      navigator.clipboard?.writeText(url);
      toastSuccess('Lien copié');
    } else {
      toastError('Lien non disponible');
    }
  };

  const sendWhatsApp = (s: Sale) => {
    if (!s.customers) return;
    const msg = `Facture ${s.sale_number} - Total: ${formatFCFA(Number(s.total))}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const cancelInvoice = (s: Sale) => {
    setCancelReason('');
    const hasRealPayments = (s.sale_payments || []).length > 0 && s.paid > 0;
    setCancelPaymentAction(hasRealPayments ? 'keep_credit' : 'none');
    setCancelModal(s);
  };

  const confirmCancelInvoice = async () => {
    if (!cancelModal || !tenant) return;
    if (!cancelReason.trim()) { toastError('Un motif d\'annulation est obligatoire'); return; }
    setCancelling(true);
    try {
      let cashSessionId: string | null = null;
      if (cancelPaymentAction === 'refund_cash') {
        if (!currentSite) throw new Error('Aucun point de vente sélectionné');
        const cashCtx = await getOperationalCashContext(currentSite.id);
        cashSessionId = cashCtx.session?.id || null;
        if (!cashSessionId) throw new Error(missingSessionMessage(cashCtx, "Aucune session de caisse ouverte : impossible de rembourser en espèces. Ouvrez une caisse ou choisissez « Conserver en crédit »."));
      }
      const { data, error: e } = await supabase.rpc('cancel_sale', {
        p_sale_id: cancelModal.id,
        p_tenant_id: tenant.id,
        p_cancel_reason: cancelReason.trim(),
        p_payment_action: cancelPaymentAction,
        p_cash_session_id: cashSessionId,
      });
      if (e) throw e;
      if (!(data as any)?.success) {
        const code = (data as any)?.error;
        throw new Error(
          code === 'requires_open_session' ? "Aucune session de caisse ouverte : impossible de rembourser en espèces."
          : code === 'requires_payment_action' ? "Veuillez choisir comment traiter le paiement déjà encaissé."
          : code || 'Échec de l\'annulation'
        );
      }
      toastSuccess('Vente annulée');
      setSales(prev => prev.map(x => x.id === cancelModal.id ? { ...x, status: 'cancelled' } : x));
      setCancelModal(null);
      closeDetail();
    } catch (e: any) { toastError(e.message); }
    finally { setCancelling(false); }
  };

  const tenantForPrint: PrintTenant = buildPrintTenantForSite(tenant, currentSite);

  

  const printInvoice = () => {
    if (!selected || !tenant) return;
    const printItems = items.map(i => ({
      name: i.name,
      supplier_ref: null,
      oem_ref: i.articles?.oem_ref ?? null, internal_ref: i.articles?.internal_ref ?? null,
      quantity: Number(i.quantity),
      unit_price: Number(i.unit_price),
      discount: Number(i.discount ?? 0),
    }));
    const subtotal = printItems.reduce((s, i) => s + i.quantity * i.unit_price - (i.discount || 0), 0);
    const paidTotal = pays.reduce((s, p) => s + Number(p.amount), 0);
    printDocumentA4({
      tenant: tenantForPrint,
      docLabel: 'FACTURE',
      docNumber: selected.sale_number,
      docDate: new Date(selected.created_at).toLocaleDateString('fr-FR'),
      docCreatedAt: selected.created_at,
      customer: selected.customers ? { name: selected.customers.name, phone: (selected.customers as any).phone || undefined, address: (selected.customers as any).address || undefined } : null,
      items: printItems,
      subtotal,
      discount: Number(selected.discount ?? 0),
      vat: selected,
      total: Number(selected.total),
      payments: pays.map(p => ({ method_name: p.method_name, amount: Number(p.amount) })),
      paid: paidTotal,
      issuedBy: creatorName(selected.user_id),
      docHeader: (selected as any).doc_header ?? null,
    });
  };

  const hasFilters = search || statusFilter || dateRange !== 'all';
  const activeFilterCount = (statusFilter ? 1 : 0) + (dateRange !== 'all' ? 1 : 0);
  const clearFilters = () => { setSearch(''); setDebouncedSearch(''); setStatusFilter(''); setDateRange('all'); setCustomFrom(''); setCustomTo(''); setFiltersOpen(false); };

  const canEditSale = !!selected && !itemsLoading && can('edit_invoices') && docSettings.allow_edit
    && EDITABLE_SALE_SOURCES.has(selected.source) && selected.accounting_status === 'not_accounted'
    && !selected.deleted_at && selected.status !== 'cancelled' && selected.status !== 'deleted';
  const canDeleteSale = can('delete_invoices') && docSettings.allow_delete;
  const [editContext, setEditContext] = useState<string | null>(null);
  const [editItems, setEditItems] = useState<DocLineItem[]>([]);
  const [lockedSale, setLockedSale] = useState<LockedInvoiceSnapshot | null>(null);
  const [versionConflict, setVersionConflict] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const editing = editContext === context;
  const editingSaleId = editing ? selected?.id ?? null : null;
  const editEnabled = editing && canEditSale;
  const editBaseline = lockedSale ? { saleId: lockedSale.sale.id, version: lockedSale.version } : null;
  const editDirty = !!lockedSale && JSON.stringify(editLines(editItems)) !== JSON.stringify(editLines(lockedSale.items));
  const editLease = useDocumentEditLease({ tenantId: tenant?.id, userId: profile?.id ?? user?.id, kind: 'sale', resource: editingSaleId ?? '', enabled: editEnabled, dirty: editDirty, saving: savingEdit });
  const editSnapshot = useLockedInvoiceSnapshot({
    tenantId: tenant?.id, saleId: editingSaleId, lease: editLease, enabled: editEnabled,
    baseline: editBaseline, preserveDraft: false,
    hydrate: snapshot => {
      setLockedSale(snapshot);
      setEditItems(snapshot.items);
      setVersionConflict(false);
    },
    onBaseline: () => {},
  });
  const editReady = editEnabled && editLease.held && editSnapshot.ready && !versionConflict;

  const startEdit = async () => {
    if (!canEditSale || !tenant || !currentSite || editInFlight.current) return;
    const request = detailRequest.current;
    setLockedSale(null);
    setVersionConflict(false);
    setEditItems([]);
    setEditContext(context);
    if (!isDesktop) return;
    setArticles([]);
    const { data } = await supabase.from('articles').select('id, name, internal_ref, oem_ref, sale_price').eq('tenant_id', tenant.id).eq('site_id', currentSite.id);
    if (request === detailRequest.current && context === currentContext.current) setArticles(data ?? []);
  };

  const stopEdit = () => {
    if (!editInFlight.current) setEditContext(null);
  };

  const saveEdit = async () => {
    if (!selected || !tenant || !editReady || !editLease.token || !lockedSale || lockedSale.sale.id !== selected.id
      || context !== currentContext.current || editInFlight.current) return;
    const payload = editLines(editItems);
    if (payload.length === 0 || payload.some(item => !item.article_id || !item.name.trim())) {
      toastError('Ajoutez au moins un article du catalogue.');
      return;
    }
    const request = detailRequest.current;
    const current = () => request === detailRequest.current && context === currentContext.current;
    editInFlight.current = true;
    setSavingEdit(true);
    let saved = false;
    try {
      const { data, error } = await supabase.rpc('save_locked_invoice_edit', {
        p_tenant_id: tenant.id,
        p_sale_id: selected.id,
        p_window_id: editLease.windowId,
        p_lock_token: editLease.token,
        p_expected_version: lockedSale.version,
        p_items: payload,
        p_customer_id: lockedSale.sale.customer_id,
        p_doc_header: null,
        p_representative_id: lockedSale.sale.representative_id,
        p_rep_commission: null,
        p_release: true,
      });
      if (error) {
        if (isRpcConflict(error) && current()) setVersionConflict(true);
        throw error;
      }
      if (!data?.success) throw new Error('La vente n’a pas été modifiée.');
      saved = true;
    } catch (error) {
      if (current()) toastError(error && typeof error === 'object' && 'message' in error ? String(error.message) : 'Enregistrement impossible.');
    } finally {
      editInFlight.current = false;
      setSavingEdit(false);
    }
    if (saved && current()) {
      toastSuccess('Vente modifiée');
      void openDetail(selected);
      void fetchPage(page);
    }
  };

  const updateEditItem = (idx: number, field: 'quantity' | 'unit_price' | 'discount', value: number) => {
    if (editReady && !editInFlight.current) setEditItems(prev => prev.map((item, i) => i === idx ? { ...item, [field]: value } : item));
  };

  const removeEditItem = (idx: number) => {
    if (editReady && !editInFlight.current) setEditItems(prev => prev.filter((_, i) => i !== idx));
  };

  const editBanner = editing && <>
    <DocumentEditLeaseBar lease={editLease} dirty={editDirty} saving={savingEdit} label="cette vente" onSaveAndRelease={editReady ? saveEdit : undefined} />
    <InvoiceEditSnapshotBar state={versionConflict && !editSnapshot.checking ? { ...editSnapshot, conflict: true, error: 'Cette vente a changé. Rechargez la version enregistrée avant de poursuivre.' } : editSnapshot} />
  </>;
  const displayedLines = editing && lockedSale ? editItems : editorItems;
  const editorCustomers = selected?.customer_id && selected.customers ? [{ id: selected.customer_id, ...selected.customers }] : [];

  const deleteSale = useCallback(async () => {
    if (!selected || !tenant || deleting) return;
    if (!can('delete_invoices')) { toastError('Vous n\'avez pas la permission de supprimer les ventes'); return; }
    if (!deleteReason.trim()) { toastError('Un motif de suppression est obligatoire'); return; }
    setDeleting(true);
    try {
      const { data, error } = await supabase.rpc('delete_sale_and_recalculate', {
        p_sale_id: selected.id,
        p_tenant_id: tenant.id,
        p_reason: deleteReason.trim(),
      });
      if (error) throw error;
      if (!(data as any)?.success) throw new Error((data as any)?.error || 'Erreur');
      toastSuccess('Facture supprimée, stock restauré');
      setSales(prev => prev.filter(s => s.id !== selected.id));
      setOpen(false);
      setConfirmDelete(false);
      setDeleteReason('');
    } catch (e: any) { toastError(e.message); }
    finally { setDeleting(false); }
  }, [selected, tenant, deleting, can, deleteReason]);

  const comptabiliserVente = async () => {
    if (!selected || accounting || !can('manage_accounting')) return;
    setAccounting(true);
    try {
      const { data, error } = await supabase.rpc('comptabiliser_vente', { p_sale_id: selected.id });
      if (error) throw error;
      if (!(data as any)?.success) throw new Error((data as any)?.error || 'Erreur inconnue');
      toastSuccess((data as any).piece_number ? `Comptabilisé │ ${(data as any).piece_number}` : 'Vente comptabilisée');
      setSelected(prev => prev?.id === selected.id ? { ...prev, accounting_status: 'accounted' } : prev);
      setSales(prev => prev.map(s => s.id === selected.id ? { ...s, accounting_status: 'accounted' } : s));
    } catch (e: any) { toastError(e.message); }
    finally { setAccounting(false); }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const pageStart = page * PAGE_SIZE + 1;
  const pageEnd = Math.min((page + 1) * PAGE_SIZE, totalCount);
  const canGoNext = hasMore && page + 1 < totalPages && !refreshing;

  const searchField = (
    <PageSearch
      value={search}
      onChange={setSearch}
      placeholder="Rechercher par N° facture…"
      rightSlot={
        <button
          onClick={() => setFiltersOpen(true)}
          className={`shrink-0 inline-flex items-center gap-1.5 pl-2 text-[0.75rem] font-semibold transition-colors ${
            activeFilterCount > 0 ? 'text-[var(--w-text)]' : 'text-[var(--w-text-sec)] hover:text-[var(--w-text)]'
          }`}
          title="Filtres"
        >
          <Filter className="w-4 h-4" />
          <span>Filtres</span>
          {activeFilterCount > 0 && <span className="num">({activeFilterCount})</span>}
        </button>
      }
    />
  );

  return (
    <div className="space-y-3 pb-6">
      {/* ── Page Header ───────────────────────────────────────────── */}
      <div className="sticky top-0 z-10 waarwi-page-header-bleed -mx-3 px-3 pb-3 pt-4 -mt-3 sm:-mt-4 lg:-mt-6 bg-[var(--w-surface)] space-y-3 border-b border-[var(--w-separator)]">

        {/* Row 1: Title */}
        <h1 className="waarwi-inline-page-title text-lg font-bold text-neutral-900 leading-tight">Journal des ventes</h1>

        {desktop && <div className="waarwi-sales-search">{searchField}</div>}

        {/* Stats */}
        <div role="group" aria-label="Totaux des ventes" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium">
          <span className="shrink-0 text-neutral-500 num">{totalCount} vente{totalCount > 1 ? 's' : ''}</span>
          <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[var(--w-text-sec)]">
            Total <span aria-hidden="true" className="w-inline-divider" /> <span className="num">{formatFCFA(serverTotals.sum_total)}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[var(--w-text-sec)]">
            Encaissé <span aria-hidden="true" className="w-inline-divider" /> <span className="num">{formatFCFA(serverTotals.sum_paid)}</span>
          </span>
          {refreshing && <RefreshCw className="w-3 h-3 animate-spin text-neutral-400 shrink-0" />}
          {hasFilters && (
            <button
              onClick={clearFilters}
              className="shrink-0 text-neutral-500 hover:text-neutral-700 inline-flex items-center gap-1 transition-colors"
            >
              <X className="w-3 h-3" />Réinitialiser
            </button>
          )}
        </div>

        {!desktop && searchField}
      </div>

      {/* ── List ─────────────────────────────────────────────────── */}
      {loading ? (
        <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-brand-700" /></div>
      ) : sales.length === 0 ? (
        <div>
          <EmptyState icon={Calculator} title="Aucune vente" description="Les ventes apparaîtront ici. Commencez par ouvrir la caisse." action={<button onClick={() => onNavigate?.('pos')} className="btn-icon-primary" title="Aller à la caisse"><Plus className="w-4 h-4" /></button>} />
        </div>
      ) : (
        <>
          {/* ── MOBILE: list ──────────────────────────────── */}
          <ul aria-label="Ventes du journal" className="waarwi-sales-list divide-y divide-[var(--w-separator)] lg:hidden">
            {sales.map(s => {
              const st = statusStyles(s.status, s);
              const payMethods = (s.sale_payments || []).map(p => p.method_name).join(', ');
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    data-row-id={s.id}
                    onClick={() => openDetail(s)}
                    className="w-tr-hover block w-full px-2 py-3 text-left transition-colors"
                  >
                    <div className="waarwi-sale-summary flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="break-words text-sm font-semibold text-[var(--w-text)]">{s.customers?.name || 'Client comptoir'}</div>
                        <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-[var(--w-text-sec)]">
                          <span className="doc-number break-all font-semibold">{s.sale_number}</span>
                          <span className="num">{formatDateTime(s.created_at)}</span>
                        </div>
                      </div>
                      <span className="waarwi-sale-amount num shrink-0 whitespace-nowrap text-sm font-semibold text-[var(--w-text)]">{formatFCFA(s.total)}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className={st.textColor}>{st.label}</span>
                      {s.accounting_status === 'accounted' && <span className="text-[var(--w-text-sec)]">Comptabilisée</span>}
                      {payMethods && <span className="text-[var(--w-text-sec)]">{payMethods}</span>}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>

          {/* ── DESKTOP: table ─────────────────────────────────── */}
          <div className="waarwi-sales-table-view hidden lg:block waarwi-table-scroll">
            <table className="waarwi-sales-table w-full text-sm">
              <thead className="w-thead border-b border-[var(--w-separator)] text-xs font-semibold">
                <tr>
                  <th className="px-4 py-2.5 text-left whitespace-nowrap">N° Vente</th>
                  <th className="px-4 py-2.5 text-left whitespace-nowrap">Date</th>
                  <th className="px-4 py-2.5 text-left whitespace-nowrap waarwi-table-main">Client</th>
                  <th className="px-4 py-2.5 text-center whitespace-nowrap">Statut</th>
                  <th className="px-4 py-2.5 text-center hidden lg:table-cell whitespace-nowrap">Compta</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Total</th>
                  <th className="px-4 py-2.5 text-right w-16"></th>
                </tr>
              </thead>
              <tbody>
                {sales.map(s => {
                  const st = statusStyles(s.status, s);
                  return (
                    <tr key={s.id} data-row-id={s.id} className={`w-tr-hover border-b border-[var(--w-separator-l)] transition-colors cursor-pointer ${highlightId === s.id ? 'waarwi-flash' : ''}`} onClick={() => openDetail(s)}>
                      <td className="px-4 py-1.5 doc-number text-[0.75rem] font-bold text-neutral-700 whitespace-nowrap">{s.sale_number}</td>
                      <td className="px-4 py-1.5 text-[0.6875rem] whitespace-nowrap text-neutral-500 num">{formatDateTime(s.created_at)}</td>
                      <td className="px-4 py-1.5 text-[0.75rem] text-neutral-700 [overflow-wrap:anywhere]">{s.customers?.name || <span className="text-neutral-400">Client comptoir</span>}</td>
                      <td className="px-4 py-1.5 text-center">
                        <span className={`text-xs font-medium whitespace-nowrap ${st.textColor}`}>{st.label}</span>
                      </td>
                      <td className="px-4 py-1.5 text-center hidden lg:table-cell">
                        {s.accounting_status === 'accounted' ? (
                          <span className="text-xs text-[var(--w-text-sec)]">Comptabilisée</span>
                        ) : (
                          <span className="text-[0.5625rem] text-neutral-300">—</span>
                        )}
                      </td>
                      <td className="px-4 py-1.5 text-right text-[0.75rem] font-bold text-neutral-900 num whitespace-nowrap">{formatFCFA(s.total)}</td>
                      <td className="px-4 py-1.5 text-right">
                        <button
                          onClick={(e) => { e.stopPropagation(); openDetail(s); }}
                          className="btn-ghost text-xs"
                          title="Voir détail"
                        >
                          Voir
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* ── Pagination ───────────────────────────────────────── */}
          {totalCount > PAGE_SIZE && (
            <nav aria-label="Pagination des ventes" className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--w-separator)] px-2 py-3">
              <p className="num text-xs text-[var(--w-text-sec)]">{pageStart}–{pageEnd} sur {totalCount}</p>
              <div className="flex items-center gap-2">
                <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0 || refreshing} className="btn-icon" aria-label="Page précédente">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="num whitespace-nowrap text-xs text-[var(--w-text-sec)]">{page + 1} / {totalPages}</span>
                <button onClick={() => setPage(p => p + 1)} disabled={!canGoNext} className="btn-icon" aria-label="Page suivante">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </nav>
          )}
        </>
      )}

      {/* ── Filters Modal ────────────────────────────────────────── */}
      <Modal open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filtres" size="sm"
        footer={<>
          <button onClick={clearFilters} className="btn-secondary text-xs">Réinitialiser</button>
          <button onClick={() => setFiltersOpen(false)} className="btn-primary text-xs"><Check className="h-4 w-4" />Appliquer</button>
        </>}
      >
        <div className="divide-y divide-[var(--w-separator)]">
          {/* Période */}
          <div className="pb-5">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[var(--w-text)]">
              <Calendar className="w-3.5 h-3.5 text-neutral-900" />Période
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              {DATE_OPTIONS.map(o => {
                const active = dateRange === o.value;
                return (
                  <button
                    key={o.value}
                    onClick={() => { setDateRange(o.value); if (o.value === 'custom') setPickerOpen(true); }}
                    aria-pressed={active}
                    className={`w-option rounded-md px-2 py-2 text-left text-sm ${active ? 'w-option-selected font-semibold' : ''}`}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
            {dateRange === 'custom' && (customFrom || customTo) && (
              <div className="mt-4 flex items-end gap-3">
                <div className="flex-1">
                  <div className="text-[0.625rem] font-bold uppercase tracking-wider text-neutral-400 mb-1">Du</div>
                  <div className="relative">
                    <span className="block text-sm font-semibold text-neutral-900 pb-1.5">
                      {customFrom ? new Date(customFrom).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                    </span>
                    <span className="absolute bottom-0 left-0 right-0 h-px bg-neutral-200" />
                  </div>
                </div>
                <span className="text-neutral-300 text-sm pb-1.5">—</span>
                <div className="flex-1">
                  <div className="text-[0.625rem] font-bold uppercase tracking-wider text-neutral-400 mb-1">Au</div>
                  <div className="relative">
                    <span className="block text-sm font-semibold text-neutral-900 pb-1.5">
                      {customTo ? new Date(customTo).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                    </span>
                    <span className="absolute bottom-0 left-0 right-0 h-px bg-neutral-200" />
                  </div>
                </div>
                <button onClick={() => setPickerOpen(true)} className="p-1.5 -mb-1 text-neutral-400 hover:text-neutral-900 transition-colors" title="Modifier">
                  <Pencil className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
          {/* Statut */}
          <div className="pt-5">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[var(--w-text)]">
              <Filter className="w-3.5 h-3.5 text-neutral-900" />Statut
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              {STATUS_OPTIONS.map(o => {
                const active = statusFilter === o.value;
                return (
                  <button
                    key={o.value}
                    onClick={() => setStatusFilter(o.value)}
                    aria-pressed={active}
                    className={`w-option rounded-md px-2 py-2 text-left text-sm ${active ? 'w-option-selected font-semibold' : ''}`}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Modal>

      <PremiumDateRangePicker open={pickerOpen} onClose={() => setPickerOpen(false)} from={customFrom} to={customTo}
        onApply={(f, t) => { setCustomFrom(f); setCustomTo(t); setDateRange('custom'); setPickerOpen(false); }} />

      {/* ── Mobile: Full-screen invoice detail ─────────────────────── */}
      {open && !isDesktop && !editing && selected && (() => {
        const due = Math.max(0, Number(selected.total) - pays.reduce((s, p) => s + Number(p.amount), 0));
        const isCancelled = selected.status === 'cancelled';
        const isAccounted = selected.accounting_status === 'accounted';
        const dh = (selected as any).doc_header;
        return (
          <MobileInvoiceDetail
            invoice={selected}
            items={items.map(i => ({ article_id: i.article_id, name: i.name, quantity: Number(i.quantity), unit_price: Number(i.unit_price), discount: Number(i.discount ?? 0), total: Number(i.total) }))}
            payments={pays.map(p => ({ method_name: p.method_name, amount: Number(p.amount) }))}
            docHeader={dh ? { doc_date: dh.doc_date || null, reference: dh.reference || null, delivery_date: dh.delivery_date || null, warranty: dh.warranty || null, representative: dh.representative || null, imei: dh.imei || null } : { doc_date: selected.created_at.slice(0, 10) }}
            onClose={closeDetail}
            onEdit={canEditSale ? startEdit : undefined}
            onDelete={canDeleteSale && !isAccounted && !isCancelled ? () => setConfirmDelete(true) : undefined}
            onPay={due > 0 && !isCancelled ? () => onNavigate?.('billing') : undefined}
            onPrint={printInvoice}
            onCopyLink={() => copyInvoiceLink(selected)}
            onWhatsApp={selected.customers ? () => sendWhatsApp(selected) : undefined}
            onComptabiliser={!isAccounted && !isCancelled && can('manage_accounting') ? comptabiliserVente : undefined}
            accountingBusy={accounting}
            onCancel={!isCancelled && !isAccounted ? () => cancelInvoice(selected) : undefined}
          />
        );
      })()}

      {/* ── Desktop: Full-screen DocumentEditor (view + edit mode) ─── */}
      {open && isDesktop && selected && (
        <div data-sales-invoice className="fixed inset-0 z-[60] flex min-w-0 flex-col bg-[var(--w-bg)] animate-fade-in" onPointerDownCapture={editLease.markActivity} onKeyDownCapture={editLease.markActivity} onInputCapture={editLease.markActivity}>
          {editing && <div className="min-w-0 shrink-0 px-3 pt-2">{editBanner}</div>}
          <div className="min-h-0 min-w-0 flex-1">
            <DocumentEditor
              key={editing ? `${selected.id}-${lockedSale?.version ?? 'pending'}` : selected.id}
              embedded
              docType="invoice"
              mode={editReady ? 'edit' : 'view'}
              editLinesOnly={editing}
              articles={articles}
              customers={editorCustomers}
              headerForm={editorHeader}
              setHeaderForm={() => {}}
              items={displayedLines}
              setItems={editReady && !savingEdit ? setEditItems : () => {}}
              subtotal={displayedLines.reduce((sum, item) => sum + item.quantity * item.unit_price - item.discount, 0)}
              saving={savingEdit}
              onSave={editReady ? saveEdit : undefined}
              onClose={editing ? stopEdit : closeDetail}
              editingId={selected.id}
              documentNumber={selected.sale_number}
              documentStatus={selected.status}
              accountingStatus={selected.accounting_status}
              accountingBusy={accounting}
              vat={editing ? undefined : selected}
              documentTotal={editing ? undefined : Number(selected.total)}
              invoiceDue={Math.max(0, Number(selected.total) - pays.reduce((s, p) => s + Number(p.amount), 0))}
              docSettings={docSettings}
              payments={editorPayments}
              totalPaid={pays.reduce((s, p) => s + Number(p.amount), 0)}
              hasPrev={currentIdx > 0}
              hasNext={currentIdx >= 0 && currentIdx < sales.length - 1}
              onPrev={!editing && currentIdx > 0 ? goPrev : undefined}
              onNext={!editing && currentIdx >= 0 && currentIdx < sales.length - 1 ? goNext : undefined}
              onEdit={!editing && canEditSale ? startEdit : undefined}
              onDelete={!editing && canDeleteSale && selected.accounting_status !== 'accounted' && selected.status !== 'cancelled' ? () => setConfirmDelete(true) : undefined}
              onPay={!editing && Number(selected.total) > pays.reduce((sum, payment) => sum + Number(payment.amount), 0) && selected.status !== 'cancelled' ? () => onNavigate?.('billing') : undefined}
              onPrint={editing ? undefined : printInvoice}
              onCopyLink={editing ? undefined : () => copyInvoiceLink(selected)}
              onWhatsApp={!editing && selected.customers ? () => sendWhatsApp(selected) : undefined}
              onComptabiliser={!editing && selected.accounting_status !== 'accounted' && selected.status !== 'cancelled' && can('manage_accounting') ? comptabiliserVente : undefined}
              onCancel={!editing && selected.status !== 'cancelled' && selected.accounting_status !== 'accounted' ? () => cancelInvoice(selected) : undefined}
              docCreatedInfo={{ createdAt: selected.created_at, createdBy: creatorName(selected.user_id) }}
            />
          </div>
        </div>
      )}

      {/* ── Mobile Edit Panel (shown when editing on mobile) ────────── */}
      <DocPanel open={open && editing && !isDesktop} fullscreenMobile onClose={stopEdit} title={selected ? `Modifier la vente ${selected.sale_number}` : ''}
        footer={<>
          <button type="button" onClick={stopEdit} disabled={savingEdit} className="btn-secondary text-xs">Annuler</button>
          <button type="button" onClick={saveEdit} disabled={!editReady || savingEdit} className="btn-primary text-xs">
            {savingEdit && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />} Enregistrer
          </button>
        </>}
      >
        {selected && (
            <div className="min-w-0 space-y-3" onPointerDownCapture={editLease.markActivity} onKeyDownCapture={editLease.markActivity} onInputCapture={editLease.markActivity}>
              {editBanner}
              <fieldset disabled={!editReady || savingEdit} className="min-w-0 space-y-3">
                <DocSectionTitle title="Modifier les articles" count={editItems.length} />
                <div className="space-y-2">
                  {editItems.map((item, idx) => (
                    <div key={idx} className="min-w-0 space-y-2 border-b border-[var(--w-separator-l)] py-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 flex-1 text-xs font-semibold text-[var(--w-text)] [overflow-wrap:anywhere]">{item.name}</span>
                        <button type="button" onClick={() => removeEditItem(idx)} className="btn-icon-danger shrink-0" aria-label={`Retirer ${item.name}`}>
                          <Trash2 aria-hidden="true" className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <label className="min-w-0 text-xs font-medium text-[var(--w-text-sec)]">
                          Quantité
                          <input type="number" min="0" step="any" value={item.quantity}
                            onChange={e => updateEditItem(idx, 'quantity', Number(e.target.value) || 1)}
                            aria-label={`Quantité │ ${item.name}`} className="w-input-ul min-w-0 py-1.5 text-right text-xs num [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                        </label>
                        <label className="min-w-0 text-xs font-medium text-[var(--w-text-sec)]">
                          Prix unitaire
                          <input type="number" min="0" value={item.unit_price}
                            onChange={e => updateEditItem(idx, 'unit_price', Number(e.target.value) || 0)}
                            aria-label={`Prix unitaire │ ${item.name}`} className="w-input-ul min-w-0 py-1.5 text-right text-xs num [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                        </label>
                        <label className="min-w-0 text-xs font-medium text-[var(--w-text-sec)]">
                          Remise
                          <input type="number" min="0" value={item.discount}
                            onChange={e => updateEditItem(idx, 'discount', Number(e.target.value) || 0)}
                            aria-label={`Remise │ ${item.name}`} className="w-input-ul min-w-0 py-1.5 text-right text-xs num [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                        </label>
                      </div>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs text-[var(--w-text-sec)]">
                        <span>Total de la ligne</span>
                        <strong className="num whitespace-nowrap text-[var(--w-text)]">{formatFCFA(item.quantity * item.unit_price - (item.discount || 0))}</strong>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-[var(--w-separator)] py-3">
                  <span className="text-xs text-[var(--w-text-sec)]">Nouveau total</span>
                  <span className="num whitespace-nowrap text-sm font-bold text-[var(--w-text)]">
                    {formatFCFA(editItems.reduce((s, i) => s + (i.quantity * i.unit_price - (i.discount || 0)), 0))}
                  </span>
                </div>
              </fieldset>
            </div>
        )}
      </DocPanel>

      {/* Delete confirmation */}
      <Modal open={confirmDelete} onClose={() => { setConfirmDelete(false); setDeleteReason(''); }} title="Confirmer la suppression" size="sm" layer="top"
        footer={<>
          <button onClick={() => { setConfirmDelete(false); setDeleteReason(''); }} className="btn-icon" title="Annuler"><X className="w-4 h-4" /></button>
          <button onClick={deleteSale} disabled={deleting || !deleteReason.trim()} className="btn-icon-danger-solid" title="Supprimer">
            {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
          </button>
        </>}
      >
        <div className="space-y-3">
          <p className="text-sm text-neutral-700 font-medium">
            Supprimer la facture <span className="font-bold">{selected?.sale_number}</span> ?
          </p>
          <p className="text-xs text-[var(--w-text-sec)]">
            La facture reste conservée dans l'historique et le compte client avec son numéro, mais est marquée comme supprimée. Le stock sera restauré et la dette retirée du solde client. Une facture avec règlement, retour, avoir ou IPM ne peut pas être supprimée — utilisez l'annulation.
          </p>
          <div className="w-full text-left">
            <label className="text-[0.6875rem] font-bold uppercase tracking-wider text-neutral-400 mb-1.5 block">Motif de suppression *</label>
            <textarea
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="Indiquez le motif de la suppression…"
              rows={2}
              className="w-textarea-ul w-full resize-y py-2 text-sm"
            />
          </div>
        </div>
      </Modal>

      <Modal open={!!cancelModal} onClose={() => { if (!cancelling) setCancelModal(null); }}
        title="Annuler la facture" size="sm" layer="top"
        footer={<>
          <button type="button" disabled={cancelling} onClick={() => setCancelModal(null)} className="btn-secondary text-xs disabled:opacity-50">
            Garder la facture
          </button>
          <button type="button" disabled={cancelling || !cancelReason.trim()} onClick={confirmCancelInvoice} className="btn-danger text-xs disabled:opacity-50">
            {cancelling && <Loader2 className="h-4 w-4 animate-spin" />}
            Annuler la facture
          </button>
        </>}
      >
        {cancelModal && (
          <div className="space-y-3">
            <p className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--w-separator)] pb-2 text-sm">
              <strong className="doc-number">{cancelModal.sale_number}</strong>
              <span className="num whitespace-nowrap font-semibold">{formatFCFA(Number(cancelModal.total))}</span>
            </p>
            <div>
              <label htmlFor="sale-cancel-reason" className="block text-xs text-[var(--w-text-sec)]">Motif d’annulation *</label>
              <textarea id="sale-cancel-reason" value={cancelReason} onChange={event => setCancelReason(event.target.value)}
                placeholder="Indiquez le motif…" rows={2} className="w-textarea-ul w-full resize-y py-2 text-sm" />
            </div>

            {cancelModal.paid > 0 && (
              <fieldset className="border-t border-[var(--w-separator)] pt-2">
                <legend className="text-xs font-semibold">Paiement encaissé</legend>
                <button type="button" onClick={() => setCancelPaymentAction('keep_credit')} aria-pressed={cancelPaymentAction === 'keep_credit'}
                  className={`w-option flex w-full items-center gap-2 rounded-md px-2 py-2 text-left ${cancelPaymentAction === 'keep_credit' ? 'w-option-selected' : ''}`}>
                  <Wallet className="h-4 w-4 shrink-0" />
                  <span>
                    <span className="block text-xs font-semibold">Conserver comme crédit client</span>
                    <span className="block text-xs text-[var(--w-text-sec)]">Le paiement reste encaissé.</span>
                  </span>
                </button>
                <button type="button" onClick={() => setCancelPaymentAction('refund_cash')} aria-pressed={cancelPaymentAction === 'refund_cash'}
                  className={`w-option flex w-full items-center gap-2 rounded-md px-2 py-2 text-left ${cancelPaymentAction === 'refund_cash' ? 'w-option-selected' : ''}`}>
                  <RotateCcw className="h-4 w-4 shrink-0" />
                  <span>
                    <span className="block text-xs font-semibold">Rembourser le client</span>
                    <span className="block text-xs text-[var(--w-text-sec)]">Le montant est déduit de la caisse.</span>
                  </span>
                </button>
              </fieldset>
            )}

            <ul className="list-disc border-t border-[var(--w-separator)] pl-4 pt-2 text-xs text-[var(--w-text-sec)]">
              <li>Le stock est restitué au dépôt source.</li>
              <li>La garantie liée est annulée.</li>
              {!!cancelModal.ipm_ventes?.length && <li>L’opération IPM en attente est annulée.</li>}
            </ul>
          </div>
        )}
      </Modal>
    </div>
  );
}
