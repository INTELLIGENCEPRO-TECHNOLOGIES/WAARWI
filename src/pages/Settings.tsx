import { PageSearchInput } from '../components/PageSearch';
import { PageContainer } from '../components/PageContainer';
import { useRealtimeTick } from '../lib/useRealtimeData';
import { useRealtimeRefresh } from '../lib/useRealtimeData';
import { useEffect, useRef, useState } from 'react';
import { Loader2, Save, Building2, Store, CreditCard, Tag, BookOpen, Plus, CreditCard as Edit2, Trash2, Car, Upload, X, ImageOff, ShoppingBag, Check, ToggleLeft, ToggleRight, AlertCircle, Users, Shield, KeyRound, Image as ImageIcon, Database, ArrowLeft, ChevronRight, Package, Share2, FileText, Layers, Printer, AlertTriangle, TrendingDown, Search, MoreHorizontal, Info, Warehouse, Monitor } from 'lucide-react';
import { SalesVatSettings } from '../components/SalesVatSettings';
import { BackupTab } from '../components/BackupTab';
import { SubscriptionPaymentPanel, useCanPaySubscription } from '../components/SubscriptionPaymentPanel';
import { SubscriptionHistory } from '../components/SubscriptionHistory';
import { AccountingPlanIO } from '../components/AccountingPlanIO';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { PermissionsTab } from '../components/PermissionsTab';
import { CashRegistersTab } from '../components/CashRegistersTab';
import { DocumentSettingsTab } from '../components/DocumentSettingsTab';
import { RepCommissionSettingsTab } from '../components/RepCommissionSettingsTab';
import { ExpenseCategoriesTab } from '../components/ExpenseCategoriesTab';
import { TicketHeaderConfigTab } from '../components/TicketHeaderConfigTab';
import { ShopAppearanceSettings } from '../components/shop/ShopAppearanceSettings';
import { ThemeToggle } from '../components/ThemeToggle';
import type { ShopSettings } from '../lib/shopTypes';
import { supabase } from '../lib/supabase';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { Modal, ConfirmDialog } from '../components/Modal';
import { SearchableSelect } from '../components/SearchableSelect';
import { getBrandLogo } from '../lib/brandLogos';
import { desktopAutoFocus } from '../lib/device';
import { usePermissions } from '../lib/permissions';

type TabKey = 'home' | 'company' | 'boutique' | 'users' | 'permissions' | 'sites' | 'payments' | 'categories' | 'brands' | 'accounting' | 'stock' | 'tiers' | 'pricing_tiers' | 'backup' | 'documents' | 'ticket_header' | 'subscription' | 'rep_commissions' | 'expense_types' | 'cash_registers' | 'sales_vat';

type SettingLink = { k: TabKey; label: string; icon: typeof Building2 };

export function Settings({ initialTab }: { initialTab?: TabKey } = {}) {
  const { refresh, tenant, isOwner } = useApp();
  const { can } = usePermissions();
  const canManageRegisters = can('manage_cash_sessions') && can('manage_settings');
  const autoMode = (tenant?.business_type || 'auto_parts') === 'auto_parts';
  const [tab, setTab] = useState<TabKey>(initialTab || 'home');

  const groups: { title: string; links: SettingLink[] }[] = [
    {
      title: 'Votre entreprise',
      links: [
        ...(isOwner ? [{ k: 'company' as TabKey, label: 'Identification', icon: Building2 }] : []),
        { k: 'subscription', label: 'Abonnement', icon: CreditCard },
        { k: 'users', label: 'Utilisateurs', icon: Users },
        { k: 'permissions', label: 'Permissions', icon: Shield },
        { k: 'sites', label: 'Magasins', icon: Store },
        ...(canManageRegisters ? [{ k: 'cash_registers' as TabKey, label: 'Caisses', icon: Monitor }] : []),
        ...(can('backup_create') ? [{ k: 'backup' as TabKey, label: 'Sauvegarde et restauration', icon: Database }] : []),
      ],
    },
    {
      title: 'Données de structure',
      links: [
        { k: 'categories', label: 'Catégories', icon: Tag },
        ...(autoMode ? [{ k: 'brands' as TabKey, label: 'Marques véhicules', icon: Car }] : []),
        { k: 'payments', label: 'Modes de paiement', icon: CreditCard },
        { k: 'pricing_tiers', label: 'Catégories tarifaires', icon: Layers },
        { k: 'expense_types', label: 'Types de dépenses', icon: TrendingDown },
        { k: 'stock', label: 'Gestion des stocks', icon: Package },
        { k: 'tiers', label: 'Tiers', icon: Users },
      ],
    },
    {
      title: 'Configuration avancée',
      links: [
        { k: 'accounting', label: 'Comptabilité', icon: BookOpen },
        ...(isOwner ? [{ k: 'sales_vat' as TabKey, label: 'TVA sur les ventes', icon: FileText }] : []),
        { k: 'boutique', label: 'Boutique en ligne', icon: ShoppingBag },
        { k: 'documents', label: 'Paramètres documents', icon: FileText },
        { k: 'rep_commissions', label: 'Représentants & commissions', icon: Users },
        { k: 'ticket_header', label: 'En-tête tickets', icon: Printer },
      ],
    },
  ];

  if (tab === 'home') {
    return (
      <div className="space-y-5">
        <header className="waarwi-inline-page-title sticky -top-px z-10 waarwi-page-header-bleed -mx-3 px-3 py-3 sm:pt-4 lg:pt-6 -mt-3 sm:-mt-4 lg:-mt-6 border-b border-[var(--w-separator)] bg-[var(--w-bg)]">
          <h1 className="text-lg font-bold tracking-tight text-[var(--w-text)]">Paramètres</h1>
        </header>

        <div className="waarwi-settings-groups grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {groups.map(group => (
            <section key={group.title} aria-label={group.title} className="min-w-0">
              <h2 className="border-b border-[var(--w-separator)] pb-2 text-xs font-semibold text-[var(--w-text-sec)]">{group.title}</h2>
              <ul className="divide-y divide-[var(--w-separator)]">
                {group.links.map(({ k, label, icon: Icon }) => (
                  <li key={k}>
                    <button type="button" onClick={() => setTab(k)}
                      className="flex min-h-11 w-full min-w-0 items-center gap-3 px-2 py-2 text-left text-sm font-medium text-[var(--w-text)] transition-colors hover:bg-[var(--w-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]">
                      <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--w-text-sec)]" />
                      <span className="min-w-0 flex-1">{label}</span>
                      <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--w-text-muted)]" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    );
  }

  const currentLabel = groups.flatMap(group => group.links).find(t => t.k === tab)?.label || 'Paramètres';

  const isForm = ['company', 'boutique', 'accounting', 'sales_vat', 'stock', 'tiers', 'ticket_header'].includes(tab);

  return (
    <div className="space-y-4">
      <div className="sticky -top-px z-10 waarwi-page-header-bleed -mx-3 px-3 py-2 pt-3 sm:pt-4 lg:pt-6 -mt-3 sm:-mt-4 lg:-mt-6 bg-[var(--w-bg)] border-b border-transparent [&.scrolled]:border-[var(--w-separator)]" ref={(el) => { if (!el) return; const obs = new IntersectionObserver(([e]) => el.classList.toggle('scrolled', e.intersectionRatio < 1), { threshold: [1] }); obs.observe(el); }}>
      <button onClick={() => setTab('home')} className="neo-settings-back inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--w-text-sec)] hover:text-[var(--w-text)] transition-colors">
        <ArrowLeft className="w-3.5 h-3.5" />Paramètres / {currentLabel}
      </button>
      </div>

      <PageContainer variant={isForm ? 'narrow' : 'fluid'} className="waarwi-page-container--nested space-y-4">
      {tab === 'company' && <CompanyTab onRefresh={refresh} />}
      {tab === 'boutique' && <BoutiqueTab />}
      {tab === 'users' && <UsersTab />}
      {tab === 'permissions' && <PermissionsTab />}
      {tab === 'sites' && <SitesTab />}
      {tab === 'cash_registers' && canManageRegisters && <CashRegistersTab />}
      {tab === 'payments' && <PaymentsTab />}
      {tab === 'categories' && <CategoriesTab />}
      {tab === 'brands' && autoMode && <BrandsTab />}
      {tab === 'accounting' && <AccountingTab />}
      {tab === 'sales_vat' && isOwner && <SalesVatSettings />}
      {tab === 'stock' && <StockSettingsTab onRefresh={refresh} />}
      {tab === 'tiers' && <TiersSettingsTab onRefresh={refresh} />}
      {tab === 'pricing_tiers' && <PricingTiersTab />}
      {tab === 'backup' && can('backup_create') && <BackupTab key={tenant?.id} />}
      {tab === 'documents' && <DocumentSettingsTab />}
      {tab === 'rep_commissions' && <RepCommissionSettingsTab />}
      {tab === 'expense_types' && <ExpenseCategoriesTab />}
      {tab === 'ticket_header' && <TicketHeaderConfigTab />}
      {tab === 'subscription' && <SubscriptionTab initialReceipts={initialTab === 'subscription'} />}
      </PageContainer>
    </div>
  );
}

/* ===================== COMPANY ===================== */
function CompanyTab({ onRefresh }: { onRefresh: () => void }) {
  const { tenant } = useApp();
  const { success, error } = useToast();
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const previousTenant = useRef<typeof tenant>(null);
  useEffect(() => {
    if (!tenant) return;
    const before = previousTenant.current;
    previousTenant.current = tenant;
    setForm((draft: Record<string, unknown>) => {
      if (!before || before.id !== tenant.id) return { ...tenant };
      const saved = before as unknown as Record<string, unknown>;
      const edits = Object.entries(draft).filter(([key, value]) => value !== saved[key]);
      return { ...tenant, ...Object.fromEntries(edits) };
    });
  }, [tenant]);

  const uploadLogo = async (file: File) => {
    if (!tenant) return;
    if (file.size > 2 * 1024 * 1024) { error('Logo max 2 Mo'); return; }
    setUploading(true);
    const ext = file.name.split('.').pop() || 'png';
    const path = `${tenant.id}/logo-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from('tenant-logos').upload(path, file, { upsert: true, cacheControl: '3600' });
    if (upErr) { error(upErr.message); setUploading(false); return; }
    const { data: urlData } = supabase.storage.from('tenant-logos').getPublicUrl(path);
    const publicUrl = urlData.publicUrl;
    const { error: e } = await supabase.from('tenants').update({ logo_url: publicUrl }).eq('id', tenant.id);
    setUploading(false);
    if (e) error(e.message);
    else { setForm((f: any) => ({ ...f, logo_url: publicUrl })); success('Logo mis à jour'); onRefresh(); }
  };

  const removeLogo = async () => {
    if (!tenant) return;
    const { error: e } = await supabase.from('tenants').update({ logo_url: '' }).eq('id', tenant.id);
    if (e) error(e.message);
    else { setForm((f: any) => ({ ...f, logo_url: '' })); success('Logo retiré'); onRefresh(); }
  };

  const save = async () => {
    if (!tenant) return;
    setSaving(true);
    const { error: e } = await supabase.from('tenants').update({
      name: form.name, legal_name: form.legal_name || '', ninea: form.ninea || '',
      rccm: form.rccm || '', address: form.address || '', phone: form.phone || '', email: form.email || '',
      website: form.website || '', slogan: form.slogan || '',
    }).eq('id', tenant.id);
    setSaving(false);
    if (e) error(e.message); else { success('Paramètres enregistrés'); onRefresh(); }
  };

  return (
    <div className="flat-form space-y-8 max-w-none">
      {/* Logo */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Identite visuelle</h2>
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 shrink-0 flex items-center justify-center overflow-hidden">
            {form.logo_url ? <img src={form.logo_url} alt="Logo" className="w-full h-full object-contain" /> : <ImageIcon className="w-6 h-6 text-neutral-300" />}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[0.6875rem] text-neutral-500 mb-2">PNG, JPG, WebP ou SVG — max 2 Mo</p>
            <div className="flex items-center gap-3">
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) uploadLogo(f); e.target.value = ''; }} />
              <button onClick={() => fileRef.current?.click()} disabled={uploading} className="text-xs font-medium text-neutral-700 hover:text-neutral-900 transition">
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Telecharger'}
              </button>
              {form.logo_url && (
                <button onClick={removeLogo} className="text-xs text-red-600 hover:text-red-800 transition">Retirer</button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Identification */}
      <section className="space-y-4">
        <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Identification</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
          <div><label className="label">Nom commercial *</label><input value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value })} className="input" /></div>
          <div><label className="label">Slogan</label><input value={form.slogan || ''} onChange={e => setForm({ ...form, slogan: e.target.value })} className="input" placeholder="Ex : Pieces auto de qualite" /></div>
          <div><label className="label">Raison sociale</label><input value={form.legal_name || ''} onChange={e => setForm({ ...form, legal_name: e.target.value })} className="input" /></div>
          <div><label className="label">NINEA</label><input value={form.ninea || ''} onChange={e => setForm({ ...form, ninea: e.target.value })} className="input" /></div>
          <div><label className="label">RCCM</label><input value={form.rccm || ''} onChange={e => setForm({ ...form, rccm: e.target.value })} className="input" /></div>
        </div>
      </section>

      {/* Coordonnees */}
      <section className="space-y-4">
        <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Coordonnees</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
          <div><label className="label">Telephone</label><input value={form.phone || ''} onChange={e => setForm({ ...form, phone: e.target.value })} className="input" /></div>
          <div><label className="label">Email</label><input value={form.email || ''} onChange={e => setForm({ ...form, email: e.target.value })} className="input" /></div>
          <div><label className="label">Site web</label><input value={form.website || ''} onChange={e => setForm({ ...form, website: e.target.value })} className="input" placeholder="https://..." /></div>
          <div className="sm:col-span-2 lg:col-span-3"><label className="label">Adresse</label><textarea value={form.address || ''} onChange={e => setForm({ ...form, address: e.target.value })} className="input resize-none" rows={2} /></div>
        </div>
      </section>

      {/* Preferences */}
      <section className="space-y-4">
        <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Preferences</h2>
        <div className="space-y-3">
          <div className="flex items-center justify-between py-2 border-b border-neutral-100">
            <div className="flex-1 min-w-0 mr-3">
              <div className="text-sm font-medium text-neutral-800">Langue de l'interface</div>
              <div className="text-xs text-neutral-500 mt-0.5">Choisissez la langue d'affichage</div>
            </div>
            <LanguageSwitcher />
          </div>
          <SettingsToggle
            label="Afficher les marges dans les rapports"
            desc="Inclut la marge brute et le taux de marge dans les etats de ventes"
            active={!!(tenant as any)?.settings?.show_margin_in_reports}
            onToggle={async () => {
              if (!tenant) return;
              const cur = (tenant as any)?.settings || {};
              const newVal = !cur.show_margin_in_reports;
              await supabase.from('tenants').update({ settings: { ...cur, show_margin_in_reports: newVal } }).eq('id', tenant.id);
              onRefresh();
            }}
          />
        </div>
      </section>

      {/* Save */}
      <div className="flex justify-end pt-4 border-t border-neutral-100">
        <button onClick={save} disabled={saving} className="neo-settings-primary inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-900 text-white text-sm font-medium rounded-md hover:bg-neutral-800 transition-all active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Enregistrer
        </button>
      </div>
    </div>
  );
}

/* ===================== TOGGLE COMPONENT ===================== */
function SettingsToggle({ label, desc, active, onToggle }: { label: string; desc: string; active: boolean; onToggle: () => void }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-neutral-100">
      <div className="flex-1 min-w-0 mr-3">
        <div className="text-sm font-medium text-neutral-800">{label}</div>
        <div className="text-xs text-neutral-500 mt-0.5">{desc}</div>
      </div>
      <button type="button" onClick={onToggle} className="shrink-0">
        {active
          ? <ToggleRight className="w-7 h-7 text-neutral-900" />
          : <ToggleLeft className="w-7 h-7 text-neutral-300" />}
      </button>
    </div>
  );
}

/* ===================== BOUTIQUE ===================== */
function BoutiqueTab() {
  const { tenant, refresh } = useApp();
  const { success, error } = useToast();
  const [settings, setSettings] = useState<any>(null);
  const savedSettings = useRef<Record<string, unknown> | null>(null);
  const [slug, setSlug] = useState('');
  const [editingSlug, setEditingSlug] = useState(false);
  const [slugInput, setSlugInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [shopSites, setShopSites] = useState<{ id: string; name: string }[]>([]);
  const [pendingSiteId, setPendingSiteId] = useState<string | null>(null);

  const shopUrl = `${window.location.origin}/shop/${slug}`;

  const shopSiteError = (msg: string) => {
    if (msg.includes('SHOP_SITE_IS_DEPOT')) return 'Un dépôt ne peut pas alimenter la boutique : choisissez un magasin.';
    if (msg.includes('SHOP_SITE_INACTIVE')) return 'Ce magasin est désactivé : choisissez un magasin actif.';
    if (msg.includes('SHOP_SITE_INVALID')) return 'Ce magasin n\'appartient pas à votre entreprise.';
    if (msg.includes('SHOP_SITE_REQUIRED') || msg.includes('shop_settings_active_requires_site')) return 'Choisissez d\'abord le magasin qui alimente la boutique.';
    return msg;
  };

  const load = async (silent = false) => {
    if (!tenant) return;
    if (!silent) setLoading(true);
    let [{ data: s }, { data: t }, { data: st }] = await Promise.all([
      supabase.from('shop_settings').select('*').eq('tenant_id', tenant.id).maybeSingle(),
      supabase.from('tenants').select('public_slug').eq('id', tenant.id).maybeSingle(),
      supabase.from('sites').select('id,name').eq('tenant_id', tenant.id).eq('is_warehouse', false).eq('is_active', true).order('name'),
    ]);
    setShopSites(st || []);
    if (!s && !silent) {
      const { data: created } = await supabase
        .from('shop_settings')
        .insert({ tenant_id: tenant.id, shop_name: tenant.name || '' })
        .select()
        .maybeSingle();
      s = created;
    }
    const before = savedSettings.current;
    savedSettings.current = s || null;
    setSettings((draft: Record<string, unknown> | null) => {
      if (!silent || !before || !draft || !s) return s || null;
      const edits = Object.entries(draft).filter(([key, value]) => value !== before[key]);
      return { ...s, ...Object.fromEntries(edits) };
    });
    setSlug(t?.public_slug || '');
    setLoading(false);
  };

  useEffect(() => { load(); }, [tenant?.id]);
  useRealtimeRefresh(['shop_settings', 'sites', 'tenants'], () => load(true), !saving);

  const saveSettings = async () => {
    if (!tenant || !settings) return;
    setSaving(true);
    const { error: e } = await supabase.from('shop_settings').update({
      is_active: settings.is_active,
      shop_name: settings.shop_name,
      tagline: settings.tagline,
      phone: settings.phone,
      whatsapp: settings.whatsapp,
      address: settings.address,
      welcome_msg: settings.welcome_msg,
      footer_text: settings.footer_text,
    }).eq('tenant_id', tenant.id);
    setSaving(false);
    if (e) error(shopSiteError(e.message)); else success('Paramètres boutique enregistrés');
  };

  const saveSite = async (siteId: string) => {
    if (!tenant || !settings || !siteId) return;
    setSaving(true);
    const { error: e } = await supabase.from('shop_settings').update({ site_id: siteId }).eq('tenant_id', tenant.id);
    setSaving(false);
    if (e) { error(shopSiteError(e.message)); return; }
    setSettings({ ...settings, site_id: siteId });
    success('Magasin de la boutique mis à jour');
  };

  const requestSiteChange = (siteId: string) => {
    if (!siteId || siteId === settings?.site_id) return;
    if (settings?.is_active && settings?.site_id) setPendingSiteId(siteId);
    else saveSite(siteId);
  };

  const saveSlug = async () => {
    if (!tenant) return;
    const cleaned = slugInput.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    if (!cleaned) { error('Le slug ne peut pas être vide'); return; }
    setSaving(true);
    const { error: e } = await supabase.from('tenants').update({ public_slug: cleaned }).eq('id', tenant.id);
    setSaving(false);
    if (e) {
      error(e.message.includes('unique') ? 'Ce slug est déjà pris, choisissez-en un autre.' : e.message);
    } else {
      setSlug(cleaned);
      setEditingSlug(false);
      success('Slug mis à jour');
      refresh();
    }
  };

  const toggleActive = async () => {
    if (!tenant || !settings) return;
    if (!slug) { error('Vous devez d\'abord définir un slug public pour activer la boutique.'); return; }
    const next = !settings.is_active;
    if (next && !settings.site_id) { error('Choisissez d\'abord le magasin qui alimente la boutique.'); return; }
    setSaving(true);
    const { error: e } = await supabase.from('shop_settings').update({ is_active: next }).eq('tenant_id', tenant.id);
    setSaving(false);
    if (e) error(shopSiteError(e.message));
    else {
      setSettings({ ...settings, is_active: next });
      success(next ? 'Boutique activée — elle est maintenant accessible au public.' : 'Boutique désactivée.');
    }
  };

  const saveSearchIndexing = async (enabled: boolean) => {
    if (!tenant || !settings) return;
    setSaving(true);
    const { data: saved, error: saveError } = await supabase
      .from('shop_settings')
      .update({ allow_search_indexing: enabled })
      .eq('tenant_id', tenant.id)
      .select('allow_search_indexing')
      .maybeSingle();
    setSaving(false);
    if (saveError || saved?.allow_search_indexing !== enabled) {
      error('Le réglage de référencement n’a pas pu être enregistré.');
      return;
    }
    setSettings((current: Record<string, unknown> | null) => (
      current?.tenant_id === tenant.id ? { ...current, allow_search_indexing: enabled } : current
    ));
    success(enabled ? 'Indexation de la boutique publique autorisée.' : 'Indexation désactivée.');
  };

  const copyLink = () => {
    navigator.clipboard.writeText(shopUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const openShop = () => window.open(shopUrl, '_blank');

  if (loading) return <div className="flex items-center justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-neutral-400" /></div>;

  if (!settings) return (
    <div className="py-12 text-center">
      <AlertCircle className="w-6 h-6 mx-auto mb-2 text-neutral-300" />
      <p className="text-sm text-neutral-500">Paramètres boutique introuvables.</p>
    </div>
  );

  return (
    <div className="space-y-0">
      {/* Statut + toggle */}
      <div className="flex items-center justify-between py-4 border-b border-neutral-200">
        <div className="flex items-center gap-2.5">
          <div className={`w-2 h-2 rounded-full ${settings.is_active ? 'bg-emerald-500' : 'bg-neutral-300'}`} />
          <span className="text-sm font-medium text-neutral-900">Boutique {settings.is_active ? 'active' : 'inactive'}</span>
          <span className="text-[0.6875rem] text-neutral-500">{settings.is_active ? 'Visible au public' : 'Non visible'}</span>
        </div>
        <button onClick={toggleActive} disabled={saving} className="shrink-0 relative">
          <div className={`w-9 h-5 rounded-full transition-colors relative ${settings.is_active ? 'bg-neutral-900' : 'bg-neutral-200'}`}>
            <div className={`absolute top-0.5 bg-white rounded-full h-4 w-4 transition-transform shadow-sm ${settings.is_active ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
          </div>
        </button>
      </div>

      {/* Slug URL */}
      <div className="py-4 border-b border-neutral-200">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Adresse publique</span>
          {!editingSlug && <button onClick={() => { setSlugInput(slug); setEditingSlug(true); }} className="text-[0.6875rem] font-medium text-neutral-500 hover:text-neutral-900 transition">Modifier</button>}
        </div>
        {editingSlug ? (
          <div className="flex items-center gap-2">
            <span className="text-sm text-neutral-400 font-mono">/shop/</span>
            <input value={slugInput} onChange={e => setSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
              className="flex-1 w-input-ul px-0 py-1 text-sm font-mono text-[var(--w-text)] transition" placeholder="mon-entreprise" autoFocus
              onKeyDown={e => { if (e.key === 'Enter') saveSlug(); if (e.key === 'Escape') setEditingSlug(false); }} />
            <button onClick={saveSlug} disabled={saving} className="text-xs font-medium text-neutral-900 hover:text-neutral-700 transition">OK</button>
            <button onClick={() => setEditingSlug(false)} className="text-xs text-neutral-400 hover:text-neutral-600 transition">Annuler</button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <code className="text-sm font-mono text-neutral-800 flex-1 truncate">{slug ? shopUrl : 'Non défini'}</code>
            {slug && (
              <div className="flex items-center gap-2 shrink-0">
                <button onClick={copyLink} className="text-[0.6875rem] font-medium text-neutral-500 hover:text-neutral-900 transition">
                  {copied ? 'Copié' : 'Copier'}
                </button>
                <button onClick={openShop} className="text-[0.6875rem] font-medium text-neutral-500 hover:text-neutral-900 transition">
                  Ouvrir
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="py-4 border-b border-neutral-200 flat-form">
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-neutral-900">
          <input type="checkbox" className="h-4 w-4 accent-neutral-900"
            checked={settings.allow_search_indexing === true}
            disabled={saving}
            aria-describedby="shop-search-indexing-description"
            onChange={e => void saveSearchIndexing(e.target.checked)} />
          Autoriser l’indexation
        </label>
        <p id="shop-search-indexing-description" className="text-xs text-neutral-500">
          Lorsque la boutique est publique, les moteurs de recherche comme Google peuvent l’inclure dans leurs résultats.
        </p>
      </div>

      {/* Magasin source */}
      <div className="py-4 border-b border-neutral-200 flat-form">
        <label className="label">Magasin alimentant la boutique <span className="text-red-500">*</span></label>
        <select
          value={settings.site_id || ''}
          onChange={e => requestSiteChange(e.target.value)}
          disabled={saving}
          className="input"
        >
          <option value="" disabled>Choisir un magasin</option>
          {settings.site_id && !shopSites.some(x => x.id === settings.site_id) && (
            <option value={settings.site_id}>Magasin actuel (non accessible)</option>
          )}
          {shopSites.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <p className="text-[0.6875rem] text-neutral-500 mt-1.5">
          La boutique affiche uniquement les articles de ce magasin, avec son stock et celui des dépôts qui lui sont rattachés.
        </p>
        {!settings.site_id && (
          <p className="text-[0.6875rem] text-amber-700 mt-1">Aucun magasin choisi : la boutique ne peut pas être activée.</p>
        )}
      </div>

      {/* Informations boutique */}
      <div className="py-6 border-b border-neutral-200 flat-form">
        <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-4">Informations</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
          <div className="sm:col-span-2"><label className="label">Nom affiché</label><input value={settings.shop_name || ''} onChange={e => setSettings({ ...settings, shop_name: e.target.value })} className="input" /></div>
          <div className="sm:col-span-2"><label className="label">Accroche</label><input value={settings.tagline || ''} onChange={e => setSettings({ ...settings, tagline: e.target.value })} className="input" placeholder="Ex : Pièces auto de qualité" /></div>
          <div><label className="label">Téléphone</label><input value={settings.phone || ''} onChange={e => setSettings({ ...settings, phone: e.target.value })} className="input" /></div>
          <div><label className="label">WhatsApp</label><input value={settings.whatsapp || ''} onChange={e => setSettings({ ...settings, whatsapp: e.target.value })} className="input" /></div>
          <div className="sm:col-span-2"><label className="label">Adresse</label><input value={settings.address || ''} onChange={e => setSettings({ ...settings, address: e.target.value })} className="input" /></div>
          <div className="sm:col-span-2"><label className="label">Message d'accueil</label><textarea value={settings.welcome_msg || ''} onChange={e => setSettings({ ...settings, welcome_msg: e.target.value })} className="input resize-none" rows={2} /></div>
          <div className="sm:col-span-2"><label className="label">Pied de page</label><input value={settings.footer_text || ''} onChange={e => setSettings({ ...settings, footer_text: e.target.value })} className="input" /></div>
        </div>
        <div className="flex justify-end pt-4">
          <button onClick={saveSettings} disabled={saving} className="neo-settings-primary inline-flex items-center gap-2 px-4 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97] disabled:opacity-50">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Enregistrer
          </button>
        </div>
      </div>

      {/* Apparence */}
      <div className="pt-6 space-y-6">
        <div>
          <h3 className="text-sm font-semibold text-neutral-900 mb-3">Thème de l'interface</h3>
          <ThemeToggle />
        </div>
        <ShopAppearanceSettings
          settings={settings as ShopSettings}
          publishedSettings={savedSettings.current as ShopSettings | null}
          onSettingsChange={(s) => setSettings(s)}
        />
      </div>

      <ConfirmDialog
        open={!!pendingSiteId}
        onClose={() => setPendingSiteId(null)}
        onConfirm={() => { if (pendingSiteId) saveSite(pendingSiteId); }}
        title="Changer le magasin de la boutique ?"
        message={`La boutique en ligne est active. Elle affichera immédiatement les articles et le stock de « ${shopSites.find(x => x.id === pendingSiteId)?.name || ''} » à la place du magasin actuel. Les paniers en cours des clients seront vidés des articles non disponibles.`}
        confirmLabel="Changer"
      />
    </div>
  );
}

/* ===================== SITES ===================== */
function SitesTab() {
  const { tenant, refresh, sites: appSites, depots: appDepots, isOwner } = useApp();
  const { success, error } = useToast();
  const [list, setList] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const siteLogoRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<'stores' | 'warehouses'>('stores');
  const [storeSearch, setStoreSearch] = useState('');
  const [depotSearch, setDepotSearch] = useState('');
  const [actionMenuId, setActionMenuId] = useState<string | null>(null);

  const load = async () => {
    if (!tenant) return;
    const { data } = await supabase.from('sites').select('*').eq('tenant_id', tenant.id).order('is_warehouse').order('name');
    if (isOwner) {
      setList(data || []);
    } else {
      const accessibleIds = new Set([...appSites, ...appDepots].map(s => s.id));
      setList((data || []).filter(s => accessibleIds.has(s.id)));
    }
  };
  useEffect(() => { load(); }, [tenant?.id]);
  useRealtimeRefresh(['sites'], load);

  const stores = list.filter(s => !s.is_warehouse);
  const depots = list.filter(s => s.is_warehouse);

  const settings = (tenant as any)?.settings || {};
  const sharedArticles = settings.shared_articles !== false;
  const sharedCustomers = settings.shared_customers !== false;
  const sharedSuppliers = settings.shared_suppliers !== false;

  const filteredStores = stores.filter(s => {
    if (!storeSearch.trim()) return true;
    const q = storeSearch.toLowerCase();
    return s.name.toLowerCase().includes(q) || (s.code || '').toLowerCase().includes(q);
  });
  const filteredDepots = depots.filter(d => {
    if (!depotSearch.trim()) return true;
    const q = depotSearch.toLowerCase();
    const parent = stores.find(s => s.id === d.parent_site_id);
    return d.name.toLowerCase().includes(q) || (d.code || '').toLowerCase().includes(q) || (parent?.name || '').toLowerCase().includes(q);
  });

  const openCreateStore = () => { setEditing(null); setForm({ name: '', code: '', address: '', phone: '', is_warehouse: false, is_active: true, parent_site_id: null }); setOpen(true); };
  const openCreateDepot = () => { setEditing(null); setForm({ name: '', code: '', address: '', phone: '', is_warehouse: true, is_active: true, parent_site_id: stores[0]?.id || '' }); setOpen(true); };
  const openEdit = (s: any) => { setEditing(s); setForm({ ...s }); setOpen(true); setActionMenuId(null); };

  const toggleActive = async (s: any) => {
    setActionMenuId(null);
    const { error: e } = await supabase.from('sites').update({ is_active: !s.is_active }).eq('id', s.id);
    if (e) { error(e.message); return; }
    success(s.is_active ? 'Désactivé' : 'Activé');
    load(); refresh();
  };

  const uploadSiteLogo = async (file: File) => {
    if (!tenant || !editing) return;
    if (file.size > 2 * 1024 * 1024) { error('Logo max 2 Mo'); return; }
    setUploadingLogo(true);
    const ext = file.name.split('.').pop() || 'png';
    const path = `${tenant.id}/site-${editing.id}-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from('tenant-logos').upload(path, file, { upsert: true, cacheControl: '3600' });
    if (upErr) { error(upErr.message); setUploadingLogo(false); return; }
    const { data: urlData } = supabase.storage.from('tenant-logos').getPublicUrl(path);
    const publicUrl = urlData.publicUrl;
    const { error: e } = await supabase.from('sites').update({ logo_url: publicUrl }).eq('id', editing.id);
    setUploadingLogo(false);
    if (e) { error(e.message); return; }
    setForm((f: any) => ({ ...f, logo_url: publicUrl }));
    success('Logo du magasin mis à jour');
    load(); refresh();
  };

  const removeSiteLogo = async () => {
    if (!editing) return;
    const { error: e } = await supabase.from('sites').update({ logo_url: null }).eq('id', editing.id);
    if (e) { error(e.message); return; }
    setForm((f: any) => ({ ...f, logo_url: '' }));
    success('Logo retiré');
    load(); refresh();
  };

  const save = async () => {
    if (!tenant || !form.name) { error('Nom obligatoire'); return; }
    if (form.is_warehouse && !form.parent_site_id) { error('Sélectionnez le magasin rattaché'); return; }
    setSaving(true);
    const payload: any = {
      tenant_id: tenant.id, name: form.name, code: form.code || '',
      address: form.address || '', phone: form.phone || '',
      is_warehouse: !!form.is_warehouse, is_active: form.is_active !== false,
      parent_site_id: form.is_warehouse ? form.parent_site_id : null,
      logo_url: form.logo_url || null,
      legal_name: form.legal_name || null,
      ninea: form.ninea || null,
      rccm: form.rccm || null,
      email: form.email || null,
      website: form.website || null,
    };
    const { error: e } = editing
      ? await supabase.from('sites').update(payload).eq('id', editing.id)
      : await supabase.from('sites').insert(payload);
    setSaving(false);
    if (e) {
      const msg = e.message || '';
      error(msg.includes('Limite du plan') ? 'Limite de magasins atteinte pour votre plan. Mettez à niveau votre abonnement.' : msg);
    } else { success(editing ? 'Modifié' : 'Créé'); setOpen(false); load(); refresh(); }
  };

  const isPrimary = (s: any) => stores.indexOf(s) === 0;

  const ActionMenu = ({ item, type }: { item: any; type: 'store' | 'depot' }) => {
    const isOpen = actionMenuId === item.id;
    return (
      <div className="relative">
        <button onClick={(e) => { e.stopPropagation(); setActionMenuId(isOpen ? null : item.id); }}
          className="p-1.5 rounded-md hover:bg-neutral-100 transition text-neutral-500 hover:text-neutral-700">
          <MoreHorizontal className="w-4 h-4" />
        </button>
        {isOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setActionMenuId(null)} />
            <div className="absolute right-0 top-full mt-1 z-50 w-48 rounded-md border border-neutral-200 bg-white shadow-md py-1 animate-fade-in">
              <button onClick={() => openEdit(item)} className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[0.8125rem] text-neutral-700 hover:bg-neutral-50 transition-colors">
                <Edit2 className="w-3.5 h-3.5 text-neutral-400" />Modifier
              </button>
              <button onClick={() => toggleActive(item)} className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[0.8125rem] text-neutral-700 hover:bg-neutral-50 transition-colors">
                {item.is_active ? <ToggleLeft className="w-3.5 h-3.5 text-neutral-400" /> : <ToggleRight className="w-3.5 h-3.5 text-neutral-400" />}
                {item.is_active ? 'Désactiver' : 'Activer'}
              </button>
              {type === 'store' && (
                <button onClick={() => { setActionMenuId(null); setActiveTab('warehouses'); setDepotSearch(item.name); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[0.8125rem] text-neutral-700 hover:bg-neutral-50 transition-colors">
                  <Warehouse className="w-3.5 h-3.5 text-neutral-400" />Voir les dépôts
                </button>
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  const ShareDot = ({ active, label }: { active: boolean; label: string }) => (
    <span className={`inline-flex items-center gap-1.5 text-[0.8125rem] ${active ? 'text-neutral-700' : 'text-neutral-400'}`}>
      <span className={`w-[6px] h-[6px] rounded-full ${active ? 'bg-neutral-800' : 'bg-neutral-300'}`} />
      {label}
    </span>
  );

  const StatusBadge = ({ active }: { active: boolean }) => (
    <span className={`inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold ${active ? 'text-emerald-700' : 'text-neutral-400'}`}>
      {active && <span className="w-[6px] h-[6px] rounded-full bg-emerald-600" />}
      {active ? 'Actif' : 'Inactif'}
    </span>
  );

  return (
    <div className="max-w-none">
      {/* Tabs */}
      <div className="neo-tab-strip flex gap-8 border-b border-neutral-200 mt-4">
        <button
          onClick={() => setActiveTab('stores')}
          aria-pressed={activeTab === 'stores'}
          className={`neo-tab-button relative pb-3 text-[0.8125rem] font-bold transition-colors ${activeTab === 'stores' ? 'text-neutral-900' : 'text-neutral-400 hover:text-neutral-600'}`}
        >
          Magasins <span className="font-medium text-neutral-400 ml-1">{stores.length}</span>
          {activeTab === 'stores' && <span className="neo-tab-legacy-line absolute left-0 right-0 -bottom-px h-[2px] bg-neutral-900" />}
        </button>
        <button
          onClick={() => setActiveTab('warehouses')}
          aria-pressed={activeTab === 'warehouses'}
          className={`neo-tab-button relative pb-3 text-[0.8125rem] font-bold transition-colors ${activeTab === 'warehouses' ? 'text-neutral-900' : 'text-neutral-400 hover:text-neutral-600'}`}
        >
          Dépôts & entrepôts <span className="font-medium text-neutral-400 ml-1">{depots.length}</span>
          {activeTab === 'warehouses' && <span className="neo-tab-legacy-line absolute left-0 right-0 -bottom-px h-[2px] bg-neutral-900" />}
        </button>
      </div>

      {/* ═══ MAGASINS TAB ═══ */}
      {activeTab === 'stores' && (
        <section>
          {/* Section header */}
          <div className="flex items-center justify-between gap-4 py-6">
            <div>
              <h3 className="text-base sm:text-[1.0625rem] font-bold text-neutral-900 leading-snug">Vos magasins</h3>
              <p className="hidden sm:block mt-1 text-[0.8125rem] text-neutral-500 leading-relaxed">Chaque magasin peut disposer de son propre catalogue ou partager les données avec un autre magasin.</p>
            </div>
            {isOwner && (
              <button onClick={openCreateStore} className="inline-flex items-center gap-2 px-4 h-10 bg-neutral-900 text-white text-[0.8125rem] font-bold rounded-[5px] hover:bg-neutral-800 transition active:translate-y-px shrink-0">
                <Plus className="w-4 h-4" /><span className="hidden sm:inline">Ajouter un magasin</span><span className="sm:hidden">Ajouter</span>
              </button>
            )}
          </div>

          {/* Search toolbar */}
          <div className="flex items-center gap-4 h-[52px] border-t border-b border-neutral-200">
            <div className="waarwi-desktop-search-frame flex items-center gap-2.5 flex-1 min-w-0 max-w-[500px]" data-desktop-search>
              <Search className="w-4 h-4 text-neutral-400 shrink-0" />
              <PageSearchInput value={storeSearch} onChange={e => setStoreSearch(e.target.value)} placeholder="Rechercher un magasin..." className="w-full bg-transparent text-[0.8125rem] text-neutral-900 placeholder:text-neutral-400 outline-none" />
              {storeSearch && <button onClick={() => setStoreSearch('')} className="p-0.5 text-neutral-400 hover:text-neutral-600"><X className="w-3.5 h-3.5" /></button>}
            </div>
          </div>

          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[780px]">
              <thead>
                <tr className="border-b border-neutral-200">
                  <th className="py-3.5 pr-3 text-left text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-neutral-500">Nom</th>
                  <th className="py-3.5 px-3 text-left text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-neutral-500">Code</th>
                  <th className="py-3.5 px-3 text-left text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-neutral-500">Catalogue</th>
                  <th className="py-3.5 px-3 text-left text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-neutral-500">Clients</th>
                  <th className="py-3.5 px-3 text-left text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-neutral-500">Fournisseurs</th>
                  <th className="py-3.5 px-3 text-left text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-neutral-500">Statut</th>
                  <th className="py-3.5 pl-3 text-right text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-neutral-500"></th>
                </tr>
              </thead>
              <tbody>
                {filteredStores.map(s => (
                  <tr key={s.id} className="border-b border-neutral-100 hover:bg-neutral-50/40 transition-colors">
                    <td className="py-4 pr-3">
                      <div className="text-sm font-bold text-neutral-900">{s.name}</div>
                      <div className="text-[0.71875rem] text-neutral-400 mt-0.5">{isPrimary(s) ? 'Magasin principal' : 'Magasin secondaire'}</div>
                    </td>
                    <td className="py-4 px-3 font-mono text-[0.8125rem] text-neutral-500">{s.code || '—'}</td>
                    <td className="py-4 px-3"><ShareDot active={sharedArticles} label={sharedArticles ? 'Partagé' : 'Indépendant'} /></td>
                    <td className="py-4 px-3"><ShareDot active={sharedCustomers} label={sharedCustomers ? 'Partagés' : 'Indépendants'} /></td>
                    <td className="py-4 px-3"><ShareDot active={sharedSuppliers} label={sharedSuppliers ? 'Partagés' : 'Indépendants'} /></td>
                    <td className="py-4 px-3"><StatusBadge active={s.is_active} /></td>
                    <td className="py-4 pl-3 text-right"><ActionMenu item={s} type="store" /></td>
                  </tr>
                ))}
                {filteredStores.length === 0 && (
                  <tr><td colSpan={7} className="py-10 text-center text-[0.8125rem] text-neutral-400">{storeSearch ? 'Aucun magasin trouvé' : 'Aucun magasin'}</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile list */}
          <div className="md:hidden">
            {filteredStores.map(s => (
              <div key={s.id} className="py-4 border-b border-neutral-200">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-[0.9375rem] font-bold text-neutral-900 leading-snug">{s.name}</div>
                    <div className="text-[0.71875rem] text-neutral-400 mt-0.5">{isPrimary(s) ? 'Magasin principal' : 'Magasin secondaire'}</div>
                  </div>
                  <StatusBadge active={s.is_active} />
                </div>
                <div className="grid grid-cols-2 gap-3 mt-3">
                  <div>
                    <span className="block text-[0.625rem] font-extrabold uppercase tracking-[0.07em] text-neutral-400 mb-1">Code</span>
                    <span className="text-[0.78125rem] font-medium text-neutral-600 font-mono">{s.code || '—'}</span>
                  </div>
                  <div>
                    <span className="block text-[0.625rem] font-extrabold uppercase tracking-[0.07em] text-neutral-400 mb-1">Type</span>
                    <span className="text-[0.78125rem] font-medium text-neutral-600">{isPrimary(s) ? 'Principal' : 'Secondaire'}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-neutral-100">
                  <div className="flex flex-wrap gap-4">
                    <span className={`inline-flex items-center gap-1.5 text-[0.6875rem] ${sharedArticles ? 'text-neutral-600' : 'text-neutral-400'}`}>
                      <span className={`w-[5px] h-[5px] rounded-full ${sharedArticles ? 'bg-neutral-800' : 'bg-neutral-300'}`} />
                      Catalogue {sharedArticles ? 'partagé' : 'indépendant'}
                    </span>
                    <span className={`inline-flex items-center gap-1.5 text-[0.6875rem] ${sharedCustomers ? 'text-neutral-600' : 'text-neutral-400'}`}>
                      <span className={`w-[5px] h-[5px] rounded-full ${sharedCustomers ? 'bg-neutral-800' : 'bg-neutral-300'}`} />
                      Clients {sharedCustomers ? 'partagés' : 'indépendants'}
                    </span>
                    <span className={`inline-flex items-center gap-1.5 text-[0.6875rem] ${sharedSuppliers ? 'text-neutral-600' : 'text-neutral-400'}`}>
                      <span className={`w-[5px] h-[5px] rounded-full ${sharedSuppliers ? 'bg-neutral-800' : 'bg-neutral-300'}`} />
                      Fournisseurs {sharedSuppliers ? 'partagés' : 'indépendants'}
                    </span>
                  </div>
                  <ActionMenu item={s} type="store" />
                </div>
              </div>
            ))}
            {filteredStores.length === 0 && (
              <div className="py-8 text-center text-[0.8125rem] text-neutral-400">{storeSearch ? 'Aucun magasin trouvé' : 'Aucun magasin'}</div>
            )}
          </div>

          {/* Info note */}
          <div className="flex gap-3 mt-6 pt-4 border-t border-neutral-200">
            <Info className="w-4 h-4 text-neutral-500 shrink-0 mt-0.5" />
            <p className="text-xs text-neutral-500 leading-relaxed">Le magasin principal reste la référence du tenant. Les options de partage se configurent dans les onglets Gestion des stocks (catalogue) et Tiers (clients, fournisseurs) des paramètres.</p>
          </div>
        </section>
      )}

      {/* ═══ DEPOTS TAB ═══ */}
      {activeTab === 'warehouses' && (
        <section>
          {/* Section header */}
          <div className="flex items-center justify-between gap-4 py-6">
            <div>
              <h3 className="text-base sm:text-[1.0625rem] font-bold text-neutral-900 leading-snug">Dépôts & entrepôts</h3>
              <p className="hidden sm:block mt-1 text-[0.8125rem] text-neutral-500 leading-relaxed">Rattachez chaque dépôt à un magasin afin de garder une lecture claire des stocks et mouvements.</p>
            </div>
            {(isOwner || stores.length > 0) && (
              <button onClick={openCreateDepot} className="inline-flex items-center gap-2 px-4 h-10 bg-neutral-900 text-white text-[0.8125rem] font-bold rounded-[5px] hover:bg-neutral-800 transition active:translate-y-px shrink-0">
                <Plus className="w-4 h-4" /><span className="hidden sm:inline">Ajouter un dépôt</span><span className="sm:hidden">Ajouter</span>
              </button>
            )}
          </div>

          {/* Search toolbar */}
          <div className="flex items-center gap-4 h-[52px] border-t border-b border-neutral-200">
            <div className="waarwi-desktop-search-frame flex items-center gap-2.5 flex-1 min-w-0 max-w-[500px]" data-desktop-search>
              <Search className="w-4 h-4 text-neutral-400 shrink-0" />
              <PageSearchInput value={depotSearch} onChange={e => setDepotSearch(e.target.value)} placeholder="Rechercher un dépôt..." className="w-full bg-transparent text-[0.8125rem] text-neutral-900 placeholder:text-neutral-400 outline-none" />
              {depotSearch && <button onClick={() => setDepotSearch('')} className="p-0.5 text-neutral-400 hover:text-neutral-600"><X className="w-3.5 h-3.5" /></button>}
            </div>
          </div>

          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead>
                <tr className="border-b border-neutral-200">
                  <th className="py-3.5 pr-3 text-left text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-neutral-500">Nom</th>
                  <th className="py-3.5 px-3 text-left text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-neutral-500">Code</th>
                  <th className="py-3.5 px-3 text-left text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-neutral-500">Magasin rattaché</th>
                  <th className="py-3.5 px-3 text-left text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-neutral-500">Statut</th>
                  <th className="py-3.5 pl-3 text-right text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-neutral-500"></th>
                </tr>
              </thead>
              <tbody>
                {filteredDepots.map(d => {
                  const parentStore = stores.find(s => s.id === d.parent_site_id);
                  return (
                    <tr key={d.id} className="border-b border-neutral-100 hover:bg-neutral-50/40 transition-colors">
                      <td className="py-4 pr-3">
                        <div className="text-sm font-bold text-neutral-900">{d.name}</div>
                      </td>
                      <td className="py-4 px-3 font-mono text-[0.8125rem] text-neutral-500">{d.code || '—'}</td>
                      <td className="py-4 px-3 text-[0.8125rem] text-neutral-700">{parentStore?.name || <span className="text-amber-600 italic text-[0.75rem]">Non rattaché</span>}</td>
                      <td className="py-4 px-3"><StatusBadge active={d.is_active} /></td>
                      <td className="py-4 pl-3 text-right"><ActionMenu item={d} type="depot" /></td>
                    </tr>
                  );
                })}
                {filteredDepots.length === 0 && (
                  <tr><td colSpan={5} className="py-10 text-center text-[0.8125rem] text-neutral-400">{depotSearch ? 'Aucun dépôt trouvé' : 'Aucun dépôt créé'}</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile list */}
          <div className="md:hidden">
            {filteredDepots.map(d => {
              const parentStore = stores.find(s => s.id === d.parent_site_id);
              return (
                <div key={d.id} className="py-4 border-b border-neutral-200">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-[0.9375rem] font-bold text-neutral-900 leading-snug">{d.name}</div>
                    </div>
                    <StatusBadge active={d.is_active} />
                  </div>
                  <div className="grid grid-cols-2 gap-3 mt-3">
                    <div>
                      <span className="block text-[0.625rem] font-extrabold uppercase tracking-[0.07em] text-neutral-400 mb-1">Code</span>
                      <span className="text-[0.78125rem] font-medium text-neutral-600 font-mono">{d.code || '—'}</span>
                    </div>
                    <div>
                      <span className="block text-[0.625rem] font-extrabold uppercase tracking-[0.07em] text-neutral-400 mb-1">Magasin</span>
                      <span className="text-[0.78125rem] font-medium text-neutral-700">{parentStore?.name || <span className="text-amber-600 italic">Non rattaché</span>}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-3 pt-3 border-t border-neutral-100">
                    <span className="inline-flex items-center gap-1.5 text-[0.6875rem] text-neutral-500">
                      <span className="w-[5px] h-[5px] rounded-full bg-neutral-800" />
                      Rattaché {parentStore ? `à ${parentStore.name}` : '—'}
                    </span>
                    <ActionMenu item={d} type="depot" />
                  </div>
                </div>
              );
            })}
            {filteredDepots.length === 0 && (
              <div className="py-8 text-center text-[0.8125rem] text-neutral-400">{depotSearch ? 'Aucun dépôt trouvé' : 'Aucun dépôt créé'}</div>
            )}
          </div>

          {/* Info note */}
          <div className="flex gap-3 mt-6 pt-4 border-t border-neutral-200">
            <Info className="w-4 h-4 text-neutral-500 shrink-0 mt-0.5" />
            <p className="text-xs text-neutral-500 leading-relaxed">Un dépôt appartient à un magasin. Les stocks, réceptions et transferts conservent ce rattachement pour garantir la traçabilité multi-magasins.</p>
          </div>
        </section>
      )}

      {/* ═══ EDIT / CREATE MODAL ═══ */}
      <Modal open={open} onClose={() => setOpen(false)} title={editing ? (form.is_warehouse ? 'Modifier le dépôt' : 'Modifier le magasin') : (form.is_warehouse ? 'Nouveau dépôt' : 'Nouveau magasin')} size="md" fullscreenMobile
        footerClassName="neo-mobile-actions"
        footer={<><button onClick={() => setOpen(false)} className="neo-settings-secondary text-xs font-medium text-neutral-500 hover:text-neutral-700 transition">Annuler</button><button onClick={save} disabled={saving} className="neo-settings-primary inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97] disabled:opacity-50">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Enregistrer'}</button></>}>
        <div className="flat-form space-y-4">
          <div><label className="label">Nom *</label><input value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value })} className="input" autoFocus={desktopAutoFocus} /></div>
          <div><label className="label">Code court</label><input value={form.code || ''} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} className="input" placeholder="EX: DEP-01" /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="label">Téléphone</label><input value={form.phone || ''} onChange={e => setForm({ ...form, phone: e.target.value })} className="input" /></div>
            <div><label className="label">Email</label><input value={form.email || ''} onChange={e => setForm({ ...form, email: e.target.value })} className="input" type="email" placeholder="contact@magasin.com" /></div>
          </div>
          <div><label className="label">Adresse</label><input value={form.address || ''} onChange={e => setForm({ ...form, address: e.target.value })} className="input" /></div>
          {form.is_warehouse && (
            <div>
              <label className="label">Magasin rattaché *</label>
              <select value={form.parent_site_id || ''} onChange={e => setForm({ ...form, parent_site_id: e.target.value })} className="input">
                <option value="">— Sélectionner —</option>
                {(isOwner ? stores : stores.filter(s => appSites.some(as => as.id === s.id))).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <p className="text-[0.625rem] text-slate-400 mt-1">Seul ce magasin pourra vendre depuis ce dépôt (sauf si transfert inter-dépôts activé).</p>
            </div>
          )}

          {!form.is_warehouse && editing && (
            <div className="pt-3 border-t border-neutral-100 space-y-3">
              <p className="text-[0.625rem] font-bold text-neutral-400 uppercase tracking-wider">En-tête documents (propre à ce magasin)</p>
              <p className="text-[0.625rem] text-neutral-400">Laisser vide pour utiliser les infos générales de l'entreprise.</p>

              <div>
                <label className="label">Logo du magasin</label>
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 shrink-0 flex items-center justify-center overflow-hidden">
                    {form.logo_url ? (
                      <img src={form.logo_url} alt="Logo" className="w-full h-full object-contain" />
                    ) : tenant?.logo_url ? (
                      <img src={tenant.logo_url} alt="Logo tenant" className="w-full h-full object-contain opacity-40" />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-neutral-300" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    {!form.logo_url && tenant?.logo_url && (
                      <p className="text-[0.625rem] text-neutral-400 mb-1">Logo actuel : celui de l'entreprise (par défaut)</p>
                    )}
                    <p className="text-[0.625rem] text-neutral-500 mb-1.5">PNG, JPG, WebP ou SVG — max 2 Mo</p>
                    <div className="flex items-center gap-2">
                      <input ref={siteLogoRef} type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" className="hidden"
                        onChange={e => { const f = e.target.files?.[0]; if (f) uploadSiteLogo(f); e.target.value = ''; }} />
                      <button type="button" onClick={() => siteLogoRef.current?.click()} disabled={uploadingLogo}
                        className="text-xs font-medium text-neutral-700 hover:text-neutral-900 transition">
                        {uploadingLogo ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Télécharger'}
                      </button>
                      {form.logo_url && (
                        <button type="button" onClick={removeSiteLogo} className="text-xs text-red-600 hover:text-red-800 transition">Retirer</button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div><label className="label">Raison sociale / Nom commercial</label><input value={form.legal_name || ''} onChange={e => setForm({ ...form, legal_name: e.target.value })} className="input" placeholder={tenant?.legal_name || tenant?.name || ''} /></div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><label className="label">NINEA</label><input value={form.ninea || ''} onChange={e => setForm({ ...form, ninea: e.target.value })} className="input" placeholder={tenant?.ninea || ''} /></div>
                <div><label className="label">RCCM</label><input value={form.rccm || ''} onChange={e => setForm({ ...form, rccm: e.target.value })} className="input" placeholder={tenant?.rccm || ''} /></div>
              </div>
              <div><label className="label">Site web</label><input value={form.website || ''} onChange={e => setForm({ ...form, website: e.target.value })} className="input" placeholder={tenant?.website || ''} /></div>
            </div>
          )}

          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={form.is_active !== false} onChange={e => setForm({ ...form, is_active: e.target.checked })} className="w-4 h-4 rounded" /><span className="text-sm">Actif</span></label>
        </div>
      </Modal>
    </div>
  );
}

/* ===================== PAYMENTS ===================== */
function PaymentsTab() {
  const { tenant } = useApp();
  const { success, error } = useToast();
  const [list, setList] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!tenant) return;
    const { data } = await supabase.from('payment_methods').select('*').eq('tenant_id', tenant.id).order('sort_order');
    setList(data || []);
  };
  useEffect(() => { load(); }, [tenant?.id]);
  useRealtimeRefresh(['payment_methods'], load);

  const toggleActive = async (m: any) => {
    await supabase.from('payment_methods').update({ is_active: !m.is_active }).eq('id', m.id);
    success(m.is_active ? 'Désactivé' : 'Activé'); load();
  };

  const save = async () => {
    if (!tenant || !form.name || !form.code) { error('Nom et code obligatoires'); return; }
    setSaving(true);
    const payload = { tenant_id: tenant.id, name: form.name, code: form.code.toUpperCase(), payment_type: form.payment_type || 'cash', account_code: form.account_code || '', is_active: form.is_active !== false, sort_order: Number(form.sort_order || 99) };
    const { error: e } = editing
      ? await supabase.from('payment_methods').update(payload).eq('id', editing.id)
      : await supabase.from('payment_methods').insert(payload);
    setSaving(false);
    if (e) error(e.message); else { success(editing ? 'Modifié' : 'Créé'); setOpen(false); load(); }
  };

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button onClick={() => { setEditing(null); setForm({ payment_type: 'cash', is_active: true, sort_order: list.length + 1 }); setOpen(true); }} className="neo-settings-primary inline-flex items-center gap-1.5 px-3 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97]" title="Nouveau mode"><Plus className="w-3.5 h-3.5" />Nouveau</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-[0.625rem] uppercase tracking-wider text-neutral-400 font-bold border-b border-neutral-200">
            <tr><th className="px-3 py-2 text-left">Nom</th><th className="px-3 py-2 text-left hidden sm:table-cell">Code</th><th className="px-3 py-2 text-left hidden md:table-cell">Type</th><th className="px-3 py-2 text-left hidden lg:table-cell">Compte</th><th className="px-3 py-2 text-center">Statut</th><th className="px-3 py-2"></th></tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {list.map(m => (
              <tr key={m.id} className="hover:bg-neutral-50/60 transition-colors">
                <td className="px-3 py-2.5 font-medium text-sm text-neutral-900">{m.name}</td>
                <td className="px-3 py-2.5 hidden sm:table-cell font-mono text-xs text-neutral-500">{m.code}</td>
                <td className="px-3 py-2.5 hidden md:table-cell capitalize text-xs text-neutral-500">{m.payment_type}</td>
                <td className="px-3 py-2.5 hidden lg:table-cell font-mono text-xs text-neutral-400">{m.account_code}</td>
                <td className="px-3 py-2.5 text-center">
                  <button onClick={() => toggleActive(m)} className={`relative inline-flex items-center w-9 h-5 rounded-full transition-all ${m.is_active ? 'bg-neutral-900' : 'bg-neutral-200'}`}>
                    <span className={`inline-block w-4 h-4 rounded-full bg-white shadow transform transition-all ${m.is_active ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
                  </button>
                </td>
                <td className="px-3 py-2.5 text-right"><button onClick={() => { setEditing(m); setForm({ ...m }); setOpen(true); }} className="neo-settings-icon p-1.5 rounded-md hover:bg-neutral-100 transition"><Edit2 className="w-3.5 h-3.5 text-neutral-500" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Modifier le mode' : 'Nouveau mode de règlement'} size="sm" fullscreenMobile
        footerClassName="neo-mobile-actions"
        footer={<><button onClick={() => setOpen(false)} className="neo-settings-secondary text-xs font-medium text-neutral-500 hover:text-neutral-700 transition">Annuler</button><button onClick={save} disabled={saving} className="neo-settings-primary inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97] disabled:opacity-50">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Enregistrer'}</button></>}>
        <div className="flat-form space-y-3">
          <div><label className="label">Nom *</label><input value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value })} className="input" autoFocus={desktopAutoFocus} /></div>
          <div><label className="label">Code *</label><input value={form.code || ''} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} className="input" placeholder="EX: WAVE" /></div>
          <div><label className="label">Type</label>
            <select value={form.payment_type || 'cash'} onChange={e => setForm({ ...form, payment_type: e.target.value })} className="input">
              <option value="cash">Espèces</option><option value="mobile">Mobile Money</option>
              <option value="card">Carte bancaire</option><option value="bank">Virement</option>
              <option value="check">Chèque</option><option value="credit">Crédit client</option>
            </select>
          </div>
          <div><label className="label">Compte comptable (7 chiffres)</label><input value={form.account_code || ''} onChange={e => setForm({ ...form, account_code: e.target.value })} className="input" placeholder="5710000" maxLength={7} /></div>
          <div><label className="label">Ordre d'affichage</label><input type="number" value={form.sort_order || 99} onChange={e => setForm({ ...form, sort_order: Number(e.target.value) })} className="input" /></div>
        </div>
      </Modal>
    </div>
  );
}

/* ===================== CATEGORIES ===================== */
function CategoriesTab() {
  const { tenant, currentSite, isOwner, sites: appSites } = useApp();
  const rootSiteId = !isOwner ? (currentSite?.is_warehouse ? currentSite?.parent_site_id : currentSite?.id) : null;
  const allStores = appSites.filter((s: any) => !s.is_warehouse);
  const { success, error } = useToast();
  const [list, setList] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [toDelete, setToDelete] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!tenant) return;
    const { data } = await supabase.from('part_categories').select('*, site_id').eq('tenant_id', tenant.id).order('name');
    setList(data || []);
  };
  useEffect(() => { load(); }, [tenant?.id]);
  useRealtimeRefresh(['part_categories', 'categories', 'sites'], load);

  const roots = list.filter(c => !c.parent_id);
  const children = (parentId: string) => list.filter(c => c.parent_id === parentId);

  const openCreate = (parentId?: string) => {
    setEditing(null);
    setForm({ name: '', code: '', parent_id: parentId || null, is_active: true, site_id: isOwner ? null : rootSiteId });
    setOpen(true);
  };
  const openEdit = (c: any) => { setEditing(c); setForm({ ...c }); setOpen(true); };

  const save = async () => {
    if (!tenant || !form.name) { error('Nom obligatoire'); return; }
    setSaving(true);
    const newTrackStock = form.track_stock !== false;
    const payload = { tenant_id: tenant.id, name: form.name, code: form.code || '', parent_id: form.parent_id || null, is_active: form.is_active !== false, track_stock: newTrackStock, site_id: form.site_id || null };
    const { error: e } = editing
      ? await supabase.from('part_categories').update(payload).eq('id', editing.id)
      : await supabase.from('part_categories').insert(payload);
    if (!e && editing) {
      const oldTrackStock = editing.track_stock !== false;
      if (oldTrackStock !== newTrackStock) {
        await supabase.from('articles').update({ track_stock: newTrackStock }).eq('tenant_id', tenant.id).eq('category_id', editing.id);
      }
    }
    setSaving(false);
    if (e) error(e.message); else { success(editing ? 'Modifié' : 'Créée'); setOpen(false); load(); }
  };

  const del = async () => {
    if (!toDelete) return;
    const { error: e } = await supabase.from('part_categories').update({ is_active: false }).eq('id', toDelete.id);
    if (e) error(e.message); else { success('Désactivée'); load(); }
  };

  return (
    <div className="space-y-3">
      <div className="flex justify-end"><button onClick={() => openCreate()} className="neo-settings-primary inline-flex items-center gap-1.5 px-3 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97]" title="Nouvelle catégorie"><Plus className="w-3.5 h-3.5" />Nouvelle</button></div>
      <div className="overflow-x-auto">
        <div className="max-h-[520px] overflow-y-auto">
          {roots.length === 0 ? <div className="py-8 text-center text-sm text-neutral-400">Aucune catégorie</div> : (
            <table className="w-full text-sm">
              <thead className="text-[0.625rem] uppercase tracking-wider text-neutral-400 font-bold border-b border-neutral-200 sticky top-0 bg-white">
                <tr><th className="px-3 py-2 text-left">Catégorie</th><th className="px-3 py-2 text-left hidden sm:table-cell">Code</th><th className="px-3 py-2 text-center">Site</th><th className="px-3 py-2 text-center">Statut</th><th className="px-3 py-2 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {roots.map(cat => (
                  <>{/* Fragment per root */}
                    <tr key={cat.id} className="bg-neutral-50/60 hover:bg-neutral-100/60">
                      <td className="px-3 py-2 font-semibold text-neutral-900 text-sm">{cat.name}</td>
                      <td className="px-3 py-2 font-mono text-xs hidden sm:table-cell text-neutral-500">{cat.code}</td>
                      <td className="px-3 py-2 text-center"><span className={`text-[0.625rem] font-medium px-1.5 py-0.5 rounded-full ${cat.site_id ? 'bg-[var(--w-active)] text-blue-700' : 'bg-neutral-100 text-neutral-500'}`}>{cat.site_id ? (allStores.find((s: any) => s.id === cat.site_id)?.name || 'Site') : 'Global'}</span></td>
                      <td className="px-3 py-2 text-center"><span className={`text-[0.625rem] font-bold ${cat.is_active ? 'text-emerald-600' : 'text-neutral-400'}`}>{cat.is_active ? 'Active' : 'Inactive'}</span></td>
                      <td className="px-3 py-2 text-right">
                        {(isOwner || (cat.site_id && cat.site_id === rootSiteId)) ? <div className="inline-flex gap-0.5">
                          <button onClick={() => openCreate(cat.id)} className="p-1 rounded hover:bg-neutral-200 text-neutral-700" title="Sous-catégorie"><Plus className="w-3 h-3" /></button>
                          <button onClick={() => openEdit(cat)} className="p-1 rounded hover:bg-neutral-200"><Edit2 className="w-3 h-3 text-neutral-500" /></button>
                          <button onClick={() => setToDelete(cat)} className="p-1 rounded hover:bg-red-50 text-red-600"><Trash2 className="w-3 h-3" /></button>
                        </div> : null}
                      </td>
                    </tr>
                    {children(cat.id).map(sub => (
                      <tr key={sub.id} className="hover:bg-neutral-50/60">
                        <td className="px-3 py-2 pl-7 text-neutral-600 text-sm">↳ {sub.name}</td>
                        <td className="px-3 py-2 font-mono text-xs hidden sm:table-cell text-neutral-400">{sub.code}</td>
                        <td className="px-3 py-2 text-center"><span className={`text-[0.625rem] font-medium px-1.5 py-0.5 rounded-full ${sub.site_id ? 'bg-[var(--w-active)] text-blue-700' : 'bg-neutral-100 text-neutral-500'}`}>{sub.site_id ? (allStores.find((s: any) => s.id === sub.site_id)?.name || 'Site') : 'Global'}</span></td>
                        <td className="px-3 py-2 text-center"><span className={`text-[0.625rem] font-bold ${sub.is_active ? 'text-emerald-600' : 'text-neutral-400'}`}>{sub.is_active ? 'Active' : 'Inactive'}</span></td>
                        <td className="px-3 py-2 text-right">
                          {(isOwner || (sub.site_id && sub.site_id === rootSiteId)) ? <div className="inline-flex gap-0.5">
                            <button onClick={() => openEdit(sub)} className="p-1 rounded hover:bg-neutral-200"><Edit2 className="w-3 h-3 text-neutral-500" /></button>
                            <button onClick={() => setToDelete(sub)} className="p-1 rounded hover:bg-red-50 text-red-600"><Trash2 className="w-3 h-3" /></button>
                          </div> : null}
                        </td>
                      </tr>
                    ))}
                  </>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Modifier la catégorie' : (form.parent_id ? 'Nouvelle sous-catégorie' : 'Nouvelle catégorie')} size="sm" fullscreenMobile
        footerClassName="neo-mobile-actions"
        footer={<><button onClick={() => setOpen(false)} className="neo-settings-secondary text-xs font-medium text-neutral-500 hover:text-neutral-700 transition">Annuler</button><button onClick={save} disabled={saving} className="neo-settings-primary inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97] disabled:opacity-50">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Enregistrer'}</button></>}>
        <div className="flat-form space-y-3">
          <div><label className="label">Nom *</label><input value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value })} className="input" autoFocus={desktopAutoFocus} /></div>
          <div><label className="label">Code</label><input value={form.code || ''} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} className="input" placeholder="EX: FIL-HUI" /></div>
          <div><label className="label">Catégorie parente</label>
            <select value={form.parent_id || ''} onChange={e => setForm({ ...form, parent_id: e.target.value || null })} className="input">
              <option value="">— Catégorie principale —</option>
              {list.filter(c => !c.parent_id && (c.site_id === form.site_id || !c.site_id || !form.site_id)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          {isOwner ? (
            <div><label className="label">Site</label>
              <select value={form.site_id || ''} onChange={e => setForm({ ...form, site_id: e.target.value || null })} className="input">
                <option value="">Global (tous les sites)</option>
                {allStores.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          ) : (
            <div><label className="label">Site</label><div className="text-sm text-neutral-600 py-1.5">{allStores.find((s: any) => s.id === rootSiteId)?.name || 'Mon site'}</div></div>
          )}
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={form.is_active !== false} onChange={e => setForm({ ...form, is_active: e.target.checked })} className="w-4 h-4 rounded" /><span className="text-sm">Active</span></label>
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={form.track_stock !== false} onChange={e => setForm({ ...form, track_stock: e.target.checked })} className="w-4 h-4 rounded" /><span className="text-sm">Suivi de stock</span><span className="text-[0.625rem] text-neutral-400">(appliqué à tous les articles de cette catégorie)</span></label>
        </div>
      </Modal>

      <ConfirmDialog open={!!toDelete} onClose={() => setToDelete(null)} onConfirm={del}
        title="Désactiver la catégorie ?" message={`"${toDelete?.name}" sera désactivée.`} danger />
    </div>
  );
}

/* ===================== BRANDS ===================== */
function BrandsTab() {
  const { tenant } = useApp();
  const { success, error } = useToast();
  const [brands, setBrands] = useState<any[]>([]);
  const [models, setModels] = useState<any[]>([]);
  const [openBrand, setOpenBrand] = useState(false);
  const [openModel, setOpenModel] = useState(false);
  const [editingBrand, setEditingBrand] = useState<any>(null);
  const [editingModel, setEditingModel] = useState<any>(null);
  const [brandForm, setBrandForm] = useState<any>({});
  const [modelForm, setModelForm] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [selectedBrand, setSelectedBrand] = useState<string>('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string>('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    if (!tenant) return;
    const [{ data: b }, { data: m }] = await Promise.all([
      supabase.from('vehicle_brands').select('*').eq('tenant_id', tenant.id).order('name'),
      supabase.from('vehicle_models').select('*').eq('tenant_id', tenant.id).order('name'),
    ]);
    setBrands(b || []);
    setModels(m || []);
    if (!selectedBrand && b?.length) setSelectedBrand(b[0].id);
  };
  useEffect(() => { load(); }, [tenant?.id]);
  useRealtimeRefresh(['vehicle_brands', 'vehicle_models'], load);

  const openBrandModal = (brand?: any) => {
    setEditingBrand(brand || null);
    setBrandForm(brand ? { ...brand } : { is_active: true });
    setLogoFile(null);
    setLogoPreview(brand?.logo_url || '');
    setOpenBrand(true);
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { error('Image trop lourde (max 2 Mo)'); return; }
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const uploadLogo = async (brandId: string): Promise<string | null> => {
    if (!logoFile || !tenant) return brandForm.logo_url || null;
    setUploadingLogo(true);
    const ext = logoFile.name.split('.').pop();
    const path = `${tenant.id}/${brandId}.${ext}`;
    const { error: upErr } = await supabase.storage.from('brand-logos').upload(path, logoFile, { upsert: true, contentType: logoFile.type });
    setUploadingLogo(false);
    if (upErr) { error('Erreur upload: ' + upErr.message); return null; }
    const { data } = supabase.storage.from('brand-logos').getPublicUrl(path);
    return data.publicUrl + '?t=' + Date.now();
  };

  const removeLogo = () => {
    setLogoFile(null);
    setLogoPreview('');
    setBrandForm((f: any) => ({ ...f, logo_url: '' }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const saveBrand = async () => {
    if (!tenant || !brandForm.name) { error('Nom obligatoire'); return; }
    setSaving(true);
    let logoUrl = brandForm.logo_url || null;
    if (editingBrand) {
      if (logoFile) { logoUrl = await uploadLogo(editingBrand.id); if (logoUrl === null && logoFile) { setSaving(false); return; } }
      else if (logoPreview === '') { logoUrl = null; }
      const { error: e } = await supabase.from('vehicle_brands').update({ name: brandForm.name, is_active: brandForm.is_active !== false, logo_url: logoUrl }).eq('id', editingBrand.id);
      setSaving(false);
      if (e) { error(e.message); return; }
    } else {
      const { data: newBrand, error: e } = await supabase.from('vehicle_brands').insert({ tenant_id: tenant.id, name: brandForm.name, is_active: brandForm.is_active !== false, logo_url: null }).select().single();
      if (e || !newBrand) { setSaving(false); error(e?.message || 'Erreur'); return; }
      if (logoFile) { logoUrl = await uploadLogo(newBrand.id); if (logoUrl) { await supabase.from('vehicle_brands').update({ logo_url: logoUrl }).eq('id', newBrand.id); } }
      setSaving(false);
    }
    success(editingBrand ? 'Modifiée' : 'Créée');
    setOpenBrand(false);
    load();
  };

  const saveModel = async () => {
    if (!tenant || !modelForm.name || !modelForm.brand_id) { error('Marque et nom obligatoires'); return; }
    setSaving(true);
    const payload = { tenant_id: tenant.id, brand_id: modelForm.brand_id, name: modelForm.name, year_start: Number(modelForm.year_start || 0), year_end: Number(modelForm.year_end || 0), engine: modelForm.engine || '', fuel: modelForm.fuel || '', is_active: true };
    const { error: e } = editingModel
      ? await supabase.from('vehicle_models').update(payload).eq('id', editingModel.id)
      : await supabase.from('vehicle_models').insert(payload);
    setSaving(false);
    if (e) error(e.message); else { success(editingModel ? 'Modifié' : 'Créé'); setOpenModel(false); load(); }
  };

  const filteredModels = models.filter(m => m.brand_id === selectedBrand);
  const brandName = brands.find(b => b.id === selectedBrand)?.name;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Marques */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Marques ({brands.length})</h2>
          <button onClick={() => openBrandModal()} className="neo-settings-primary inline-flex items-center gap-1.5 px-3 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97]" title="Ajouter une marque"><Plus className="w-3.5 h-3.5" />Ajouter</button>
        </div>
        <div className="max-h-[480px] overflow-y-auto">
          {brands.length === 0 ? <div className="py-6 text-center text-xs text-neutral-400">Aucune marque</div> : (
            <div className="divide-y divide-neutral-100">
              {brands.map(b => (
                <div key={b.id} onClick={() => setSelectedBrand(b.id)}
                  className={`flex items-center justify-between px-3 py-2 cursor-pointer transition-colors ${selectedBrand === b.id ? 'bg-neutral-50' : 'hover:bg-neutral-50'}`}>
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-7 flex items-center justify-center overflow-hidden shrink-0">
                      {(() => { const logo = getBrandLogo(b.name); return logo ? <div className="w-full h-full">{logo}</div> : <Car className="w-4 h-4 text-neutral-300" />; })()}
                    </div>
                    <div>
                      <span className={`text-xs font-medium block ${selectedBrand === b.id ? 'text-neutral-900' : 'text-neutral-800'}`}>{b.name}</span>
                      <span className={`text-[0.625rem] ${b.is_active ? 'text-emerald-600' : 'text-neutral-400'}`}>{b.is_active ? 'Active' : 'Inactive'}</span>
                    </div>
                  </div>
                  <button onClick={ev => { ev.stopPropagation(); openBrandModal(b); }} className="p-1 rounded hover:bg-neutral-200 text-neutral-400"><Edit2 className="w-3 h-3" /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modèles */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Modèles {brandName ? `— ${brandName}` : ''} ({filteredModels.length})</h2>
          <button onClick={() => { setEditingModel(null); setModelForm({ brand_id: selectedBrand, fuel: 'essence' }); setOpenModel(true); }} disabled={!selectedBrand} className="neo-settings-primary inline-flex items-center gap-1.5 px-3 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97] disabled:opacity-50" title="Ajouter un modèle"><Plus className="w-3.5 h-3.5" />Ajouter</button>
        </div>
        <div className="max-h-[480px] overflow-y-auto">
          {filteredModels.length === 0 ? <div className="py-6 text-center text-xs text-neutral-400">Sélectionnez une marque</div> : (
            <div className="divide-y divide-neutral-100">
              {filteredModels.map(m => (
                <div key={m.id} className="flex items-center justify-between px-3 py-2 hover:bg-neutral-50">
                  <div>
                    <div className="text-xs font-medium text-neutral-900">{m.name}</div>
                    <div className="text-[0.625rem] text-neutral-500">{m.year_start > 0 ? `${m.year_start}–${m.year_end || '…'}` : ''} {m.engine} {m.fuel}</div>
                  </div>
                  <button onClick={() => { setEditingModel(m); setModelForm({ ...m }); setOpenModel(true); }} className="p-1 rounded hover:bg-neutral-200 text-neutral-400"><Edit2 className="w-3 h-3" /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal marque */}
      <Modal open={openBrand} onClose={() => setOpenBrand(false)} title={editingBrand ? 'Modifier la marque' : 'Nouvelle marque'} size="sm" fullscreenMobile
        footerClassName="neo-mobile-actions"
        footer={<><button onClick={() => setOpenBrand(false)} className="neo-settings-secondary text-xs font-medium text-neutral-500 hover:text-neutral-700 transition">Annuler</button><button onClick={saveBrand} disabled={saving || uploadingLogo} className="neo-settings-primary inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97] disabled:opacity-50">{(saving || uploadingLogo) ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Enregistrer'}</button></>}>
        <div className="flat-form space-y-3">
          <div><label className="label">Nom de la marque *</label><input value={brandForm.name || ''} onChange={e => setBrandForm({ ...brandForm, name: e.target.value })} className="input" autoFocus={desktopAutoFocus} /></div>
          <div>
            <label className="label">Logo</label>
            <div className="flex items-start gap-3">
              <div className="w-16 h-16 rounded-md border-2 border-dashed border-neutral-200 bg-neutral-50 flex items-center justify-center overflow-hidden shrink-0 relative group">
                {logoPreview ? (
                  <>
                    <img src={logoPreview} alt="Logo" className="w-full h-full object-contain p-1.5" />
                    <button onClick={removeLogo} className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity rounded-md"><X className="w-4 h-4 text-white" /></button>
                  </>
                ) : (() => { const inlineLogo = getBrandLogo(brandForm.name || ''); return inlineLogo ? <div className="w-full h-full p-1.5">{inlineLogo}</div> : <ImageOff className="w-5 h-5 text-neutral-300" />; })()}
              </div>
              <div className="flex-1 space-y-1.5">
                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" onChange={handleLogoChange} className="hidden" id="brand-logo-upload" />
                <label htmlFor="brand-logo-upload" className="text-xs font-medium text-neutral-500 hover:text-neutral-700 transition cursor-pointer w-full inline-flex items-center gap-1.5" title={logoPreview ? 'Changer' : 'Choisir'}><Upload className="w-4 h-4" />{logoPreview ? 'Changer' : 'Choisir'}</label>
                <p className="text-[0.625rem] text-neutral-400">JPG, PNG, WebP, SVG — max 2 Mo</p>
                {logoPreview && <button onClick={removeLogo} className="text-xs text-red-600 hover:text-red-800 transition" title="Supprimer"><Trash2 className="w-4 h-4" /></button>}
              </div>
            </div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={brandForm.is_active !== false} onChange={e => setBrandForm({ ...brandForm, is_active: e.target.checked })} className="w-4 h-4 rounded" /><span className="text-sm">Active</span></label>
        </div>
      </Modal>

      {/* Modal modèle */}
      <Modal open={openModel} onClose={() => setOpenModel(false)} title={editingModel ? 'Modifier le modèle' : 'Nouveau modèle'} size="sm" fullscreenMobile
        footerClassName="neo-mobile-actions"
        footer={<><button onClick={() => setOpenModel(false)} className="neo-settings-secondary text-xs font-medium text-neutral-500 hover:text-neutral-700 transition">Annuler</button><button onClick={saveModel} disabled={saving} className="neo-settings-primary inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97] disabled:opacity-50">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Enregistrer'}</button></>}>
        <div className="flat-form space-y-3">
          <div><label className="label">Marque *</label>
            <SearchableSelect options={brands.map(b => ({ value: b.id, label: b.name }))} value={modelForm.brand_id || ''} onChange={v => setModelForm({ ...modelForm, brand_id: v })} placeholder="— Choisir —" />
          </div>
          <div><label className="label">Nom du modèle *</label><input value={modelForm.name || ''} onChange={e => setModelForm({ ...modelForm, name: e.target.value })} className="input" autoFocus={desktopAutoFocus} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">Année début</label><input type="number" value={modelForm.year_start || ''} onChange={e => setModelForm({ ...modelForm, year_start: Number(e.target.value) })} className="input" placeholder="2005" /></div>
            <div><label className="label">Année fin</label><input type="number" value={modelForm.year_end || ''} onChange={e => setModelForm({ ...modelForm, year_end: Number(e.target.value) })} className="input" placeholder="2015" /></div>
          </div>
          <div><label className="label">Motorisation</label><input value={modelForm.engine || ''} onChange={e => setModelForm({ ...modelForm, engine: e.target.value })} className="input" placeholder="1.6 VVTi, 2.5D..." /></div>
          <div><label className="label">Carburant</label>
            <select value={modelForm.fuel || 'essence'} onChange={e => setModelForm({ ...modelForm, fuel: e.target.value })} className="input">
              <option value="essence">Essence</option><option value="diesel">Diesel</option>
              <option value="hybride">Hybride</option><option value="electrique">Électrique</option>
            </select>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ===================== ACCOUNTING ===================== */
function AccountingTab() {
  const { tenant } = useApp();
  const { success, error } = useToast();
  const { can } = usePermissions();
  const canManage = can('manage_accounting');
  const [list, setList] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!tenant) return;
    const { data } = await supabase.from('accounts').select('*').eq('tenant_id', tenant.id).order('code');
    setList(data || []);
  };
  useEffect(() => { load(); }, [tenant?.id]);
  useRealtimeRefresh(['accounts', 'accounting_accounts', 'accounting_account_mappings'], load);

  const save = async () => {
    if (!tenant || !form.code || !form.name) { error('Code et intitulé obligatoires'); return; }
    if (!editing && (form.code.length !== 7 || !/^\d+$/.test(form.code))) { error('Le code doit contenir exactement 7 chiffres'); return; }
    setSaving(true);
    const { data, error: e } = await supabase.rpc('save_accounting_account', {
      p_tenant_id: tenant.id,
      p_account_id: editing?.id || null,
      p_code: editing ? null : form.code,
      p_name: form.name,
    });
    setSaving(false);
    if (e) { error(e.message); return; }
    if (!(data as any)?.success) { error((data as any)?.error || 'Erreur'); return; }
    success(editing ? 'Modifié' : 'Créé'); setOpen(false); load();
  };

  const byClass = [1, 2, 3, 4, 5, 6, 7, 8].map(cl => ({
    cl, label: { 1: 'Ressources durables', 2: 'Actif immobilisé', 3: 'Stocks', 4: 'Tiers', 5: 'Trésorerie', 6: 'Charges', 7: 'Produits', 8: 'Autres' }[cl] || '', items: list.filter(a => a.class === cl),
  })).filter(g => g.items.length > 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-neutral-500">{list.length} compte{list.length > 1 ? 's' : ''} — SYSCOHADA révisé</p>
<div className="flex items-center gap-1.5">
          <AccountingPlanIO accounts={list} onImportDone={load} />
          {canManage && <button onClick={() => { setEditing(null); setForm({}); setOpen(true); }} className="neo-settings-primary inline-flex items-center gap-1.5 px-3 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97]" title="Nouveau compte"><Plus className="w-3.5 h-3.5" />Nouveau</button>}
        </div>
      </div>

      <div className="space-y-6">
        {byClass.map(({ cl, label, items }) => (
          <div key={cl}>
            <div className="px-3 py-2 border-b border-neutral-200 flex items-center gap-2">
              <span className="w-5 h-5 rounded bg-neutral-900 text-white text-[0.625rem] font-bold flex items-center justify-center">{cl}</span>
              <span className="text-xs font-semibold text-neutral-800">Classe {cl} — {label}</span>
              <span className="ml-auto text-[0.625rem] text-neutral-400">{items.length}</span>
            </div>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-neutral-100">
                {items.map(a => (
                  <tr key={a.id} className="hover:bg-neutral-50/60 transition-colors">
                    <td className="px-3 py-2 font-mono text-xs w-20 text-neutral-600">{a.code}</td>
                    <td className="px-3 py-2 text-xs font-medium text-neutral-900">{a.name}</td>
                    <td className="px-3 py-2 text-right">{canManage && <button onClick={() => { setEditing(a); setForm({ ...a }); setOpen(true); }} className="neo-settings-icon p-1.5 rounded-md hover:bg-neutral-100 transition"><Edit2 className="w-3.5 h-3.5 text-neutral-500" /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Modifier le compte' : 'Nouveau compte'} size="sm" fullscreenMobile
        footerClassName="neo-mobile-actions"
        footer={<><button onClick={() => setOpen(false)} className="neo-settings-secondary text-xs font-medium text-neutral-500 hover:text-neutral-700 transition">Annuler</button><button onClick={save} disabled={saving} className="neo-settings-primary inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97] disabled:opacity-50">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Enregistrer'}</button></>}>
        <div className="flat-form space-y-3">
          <div>
            <label className="label">Code comptable (7 chiffres) *</label>
            <input value={form.code || ''} onChange={e => setForm({ ...form, code: e.target.value })} className="input font-mono" placeholder="5710000" maxLength={7} disabled={!!editing} />
            {form.code?.length === 7 && <p className="text-[0.625rem] text-neutral-500 mt-0.5">Classe {form.code.charAt(0)}</p>}
          </div>
          <div><label className="label">Intitulé *</label><input value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value })} className="input" /></div>
        </div>
      </Modal>
    </div>
  );
}

/* ===================== USERS ===================== */
const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super administrateur',
  admin: 'Administrateur',
  manager: 'Responsable',
  cashier: 'Caissier(ère)',
  viewer: 'Consultation',
};

async function callAdminUsers(action: string, payload: Record<string, unknown> = {}) {
  const doFetch = async (accessToken: string) => {
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-users`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...payload }),
    });
    return res;
  };

  let { data: sess } = await supabase.auth.getSession();
  let token = sess.session?.access_token;
  if (!token) {
    const { data: refreshed } = await supabase.auth.refreshSession();
    token = refreshed.session?.access_token;
  }
  if (!token) throw new Error('Session expirée — veuillez vous reconnecter');

  let res = await doFetch(token);
  if (res.status === 401) {
    const { data: refreshed } = await supabase.auth.refreshSession();
    const newToken = refreshed.session?.access_token;
    if (!newToken) throw new Error('Session expirée — veuillez vous reconnecter');
    res = await doFetch(newToken);
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erreur');
  return data;
}

function UsersTab() {
  const { profile, tenant } = useApp();
  const { success, error } = useToast();
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({ email: '', password: '', full_name: '', role: 'cashier', assigned_site_ids: [] });
  const [saving, setSaving] = useState(false);
  const [resetFor, setResetFor] = useState<any>(null);
  const [newPass, setNewPass] = useState('');
  const [toDelete, setToDelete] = useState<any>(null);
  const [allSites, setAllSites] = useState<any[]>([]);

  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';

  const load = async () => {
    setLoading(true);
    try {
      const [{ users }, { data: sitesData }] = await Promise.all([
        callAdminUsers('list'),
        supabase.from('sites').select('id, name, code, is_active').eq('tenant_id', tenant!.id).order('name'),
      ]);
      setList(users || []);
      setAllSites(sitesData || []);
    } catch (e: any) { error(e.message); }
    setLoading(false);
  };
  useEffect(() => { if (tenant) load(); }, [tenant?.id]);
  useRealtimeRefresh(['profiles', 'cash_register_assignments'], load);

  const save = async () => {
    if (!form.email) { error('Email requis'); return; }
    setSaving(true);
    try {
      if (editing) {
        const siteIds = (form.assigned_site_ids && form.assigned_site_ids.length > 0) ? form.assigned_site_ids : null;
        const siteMode = (siteIds && siteIds.length > 0) ? 'selected' : 'all';
        await callAdminUsers('update', { user_id: editing.id, full_name: form.full_name, role: form.role, is_active: form.is_active, site_access_mode: siteMode, assigned_site_ids: siteIds });
        success('Utilisateur mis à jour');
      } else {
        if (!form.password || form.password.length < 6) { error('Mot de passe min 6 caractères'); setSaving(false); return; }
        const siteIds = (form.assigned_site_ids && form.assigned_site_ids.length > 0) ? form.assigned_site_ids : null;
        const siteMode = (siteIds && siteIds.length > 0) ? 'selected' : 'all';
        await callAdminUsers('create', { email: form.email, password: form.password, full_name: form.full_name, role: form.role, site_access_mode: siteMode, assigned_site_ids: siteIds });
        success('Utilisateur créé');
      }
      setOpen(false); setEditing(null); setForm({ email: '', password: '', full_name: '', role: 'cashier', assigned_site_ids: [] });
      load();
    } catch (e: any) { error(e.message); }
    setSaving(false);
  };

  const doReset = async () => {
    if (!resetFor || !newPass || newPass.length < 6) { error('Mot de passe min 6 caractères'); return; }
    try {
      await callAdminUsers('reset_password', { user_id: resetFor.id, new_password: newPass });
      success('Mot de passe réinitialisé');
      setResetFor(null); setNewPass('');
    } catch (e: any) { error(e.message); }
  };

  const doDelete = async () => {
    if (!toDelete) return;
    try {
      await callAdminUsers('delete', { user_id: toDelete.id });
      success('Utilisateur supprimé');
      setToDelete(null); load();
    } catch (e: any) { error(e.message); }
  };

  if (!isAdmin) return (
    <div className="py-12 text-center">
      <Shield className="w-6 h-6 text-neutral-300 mx-auto mb-2" />
      <p className="text-sm text-neutral-600 font-medium">Acces reserve aux administrateurs</p>
    </div>
  );

  return (
    <div className="space-y-4 max-w-none">
      <div className="flex items-center justify-between">
        <p className="text-xs text-neutral-500">{list.length} utilisateur{list.length > 1 ? 's' : ''}</p>
        <button onClick={() => { setEditing(null); setForm({ email: '', password: '', full_name: '', role: 'cashier', assigned_site_ids: [] }); setOpen(true); }} className="neo-settings-primary inline-flex items-center gap-1.5 px-3 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97]"><Plus className="w-3.5 h-3.5" />Ajouter</button>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-neutral-400" /></div>
      ) : (
        <div className="divide-y divide-neutral-100">
          {list.map(u => (
            <div key={u.id} className="flex items-center gap-3 py-3">
              <div className="w-8 h-8 rounded-full bg-neutral-900 text-white flex items-center justify-center text-xs font-bold shrink-0">
                {(u.full_name || u.email).charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-neutral-900 truncate">{u.full_name || u.email}</span>
                  {!u.is_active && <span className="text-[0.625rem] text-red-600 font-medium">Inactif</span>}
                </div>
                <div className="text-xs text-neutral-500 truncate">{u.email}</div>
              </div>
              <span className="shrink-0 text-[0.625rem] uppercase tracking-wider font-bold text-neutral-500">
                {ROLE_LABELS[u.role] || u.role}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button onClick={async () => {
                  setEditing(u); setForm({ ...u, assigned_site_ids: u.assigned_site_ids || [] }); setOpen(true);
                }} className="p-1.5 rounded-md hover:bg-neutral-100 text-neutral-500 transition" title="Modifier"><Edit2 className="w-3.5 h-3.5" /></button>
                <button onClick={() => { setResetFor(u); setNewPass(''); }} className="p-1.5 rounded-md hover:bg-neutral-100 text-neutral-500 transition" title="Mot de passe"><KeyRound className="w-3.5 h-3.5" /></button>
                {u.id !== profile?.id && (
                  <button onClick={() => setToDelete(u)} className="p-1.5 rounded-md hover:bg-red-50 text-red-500 transition" title="Supprimer"><Trash2 className="w-3.5 h-3.5" /></button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Modifier l\'utilisateur' : 'Nouvel utilisateur'} size="md" fullscreenMobile
        footerClassName="neo-mobile-actions"
        footer={<><button onClick={() => setOpen(false)} className="neo-settings-secondary text-xs font-medium text-neutral-500 hover:text-neutral-700 transition">Annuler</button><button onClick={save} disabled={saving} className="neo-settings-primary inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97] disabled:opacity-50">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : (editing ? 'Enregistrer' : 'Créer')}</button></>}>
        <div className="flat-form space-y-3">
          <div><label className="label">Email *</label><input value={form.email || ''} onChange={e => setForm({ ...form, email: e.target.value })} disabled={!!editing} className="input" placeholder="utilisateur@exemple.com" /></div>
          <div><label className="label">Nom complet</label><input value={form.full_name || ''} onChange={e => setForm({ ...form, full_name: e.target.value })} className="input" /></div>
          {!editing && (
            <div><label className="label">Mot de passe *</label><input type="password" value={form.password || ''} onChange={e => setForm({ ...form, password: e.target.value })} className="input" placeholder="Min. 6 caractères" /></div>
          )}
          <div><label className="label">Rôle</label>
            <select value={form.role || 'cashier'} onChange={e => setForm({ ...form, role: e.target.value })} className="input">
              {Object.entries(ROLE_LABELS).filter(([k]) => profile?.role === 'super_admin' || k !== 'super_admin').map(([k, l]) => (
                <option key={k} value={k}>{l}</option>
              ))}
            </select>
          </div>
          {allSites.length > 1 && (
            <div>
              <label className="label">Magasins assignés</label>
              <p className="text-[0.625rem] text-slate-500 mb-1.5">Si aucun n'est sélectionné, l'utilisateur a accès à tous les magasins.</p>
              <div className="space-y-0.5 max-h-36 overflow-y-auto rounded-lg border border-slate-200 p-1.5">
                {allSites.filter(s => s.is_active).map(site => {
                  const checked = (form.assigned_site_ids || []).includes(site.id);
                  return (
                    <label key={site.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[var(--w-hover)] cursor-pointer transition-colors">
                      <input type="checkbox" checked={checked}
                        onChange={e => {
                          const ids = form.assigned_site_ids || [];
                          setForm({ ...form, assigned_site_ids: e.target.checked ? [...ids, site.id] : ids.filter((x: string) => x !== site.id) });
                        }}
                        className="rounded border-slate-300 text-brand-600 focus:ring-brand-500" />
                      <span className="text-xs text-slate-800 font-medium">{site.name}</span>
                      {site.code && <span className="text-[0.5625rem] text-slate-400 font-mono">{site.code}</span>}
                    </label>
                  );
                })}
              </div>
            </div>
          )}
          {editing && (
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={form.is_active !== false} onChange={e => setForm({ ...form, is_active: e.target.checked })} className="rounded" /> Actif
            </label>
          )}
        </div>
      </Modal>

      <Modal open={!!resetFor} onClose={() => { setResetFor(null); setNewPass(''); }} title="Réinitialiser le mot de passe" size="sm"
        footerClassName="neo-mobile-actions"
        footer={<><button onClick={() => { setResetFor(null); setNewPass(''); }} className="neo-settings-secondary text-xs font-medium text-neutral-500 hover:text-neutral-700 transition">Annuler</button><button onClick={doReset} className="neo-settings-primary inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97]">Réinitialiser</button></>}>
        <div className="space-y-3">
          <p className="text-xs text-slate-600">Nouveau mot de passe pour <strong>{resetFor?.full_name || resetFor?.email}</strong>.</p>
          <div><label className="label">Nouveau mot de passe *</label><input type="password" value={newPass} onChange={e => setNewPass(e.target.value)} className="input" placeholder="Min. 6 caractères" /></div>
        </div>
      </Modal>

      <ConfirmDialog open={!!toDelete} onClose={() => setToDelete(null)} onConfirm={doDelete}
        title="Supprimer l'utilisateur ?" message={`Le compte "${toDelete?.email}" sera définitivement supprimé.`} danger />
    </div>
  );
}

/* ===================== STOCK SETTINGS ===================== */
type StockMethod = 'none' | 'cmup' | 'lot';

const STOCK_METHODS: { value: StockMethod; label: string; desc: string }[] = [
  { value: 'none', label: 'Aucune valorisation', desc: 'Le coût d\'achat est saisi manuellement par article. Pas de calcul automatique.' },
  { value: 'cmup', label: 'CMUP (Coût Moyen Unitaire Pondéré)', desc: 'Le prix d\'achat moyen est recalculé automatiquement à chaque entrée en stock.' },
  { value: 'lot', label: 'Suivi par lot', desc: 'Traçabilité par lot avec dates de péremption. Idéal pour pharmacies, alimentaire et cosmétiques.' },
];

function StockSettingsTab({ onRefresh }: { onRefresh: () => void }) {
  const { tenant, sites, depots, currentSite } = useApp();
  const { success } = useToast();

  const settings = (tenant as any)?.settings || {};
  const allowNegative = !!(currentSite as any)?.allow_negative_stock;
  const stockMethod: StockMethod = settings.stock_method || 'none';
  const sharedArticles = settings.shared_articles !== false;
  const interDepotTransfer = !!settings.inter_depot_transfer;
  const isMultiSite = sites.length > 1;
  const hasDepots = depots.length > 0;

  const updateSetting = async (key: string, value: any) => {
    if (!tenant) return;
    const cur = (tenant as any)?.settings || {};
    await supabase.from('tenants').update({ settings: { ...cur, [key]: value } }).eq('id', tenant.id);
    onRefresh();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Colonne gauche : contrôle + méthode */}
      <div className="space-y-8">
        <section className="space-y-3">
          <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Contrôle du stock</h2>
          <SettingsToggle
            label="Autoriser les stocks négatifs"
            desc="Permet de vendre des articles même si le stock est à zéro ou insuffisant."
            active={allowNegative}
            onToggle={async () => {
              if (!currentSite?.id) return;
              await supabase.from('sites').update({ allow_negative_stock: !allowNegative }).eq('id', currentSite.id);
              onRefresh();
              success(!allowNegative ? 'Stock négatif autorisé' : 'Stock négatif désactivé');
            }}
          />
          {allowNegative && (
            <p className="text-[0.6875rem] text-neutral-600 flex items-center gap-1.5"><AlertCircle className="w-3 h-3 text-neutral-400 shrink-0" />Les ventes ne seront plus bloquées par le stock. Régularisez les entrées pour éviter les écarts.</p>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Méthode de valorisation</h2>
          <p className="text-[0.6875rem] text-neutral-500">Définit comment calculer la valeur du stock et les marges.</p>
          <div className="divide-y divide-neutral-200">
            {STOCK_METHODS.map(m => {
              const active = stockMethod === m.value;
              return (
                <button key={m.value}
                  onClick={() => { updateSetting('stock_method', m.value); success('Méthode mise à jour'); }}
                  className="w-full text-left py-3 transition-all hover:bg-neutral-50">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-3.5 h-3.5 rounded-full border-2 shrink-0 flex items-center justify-center ${active ? 'border-neutral-900' : 'border-neutral-300'}`}>
                      {active && <div className="w-1.5 h-1.5 rounded-full bg-neutral-900" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className={`text-xs font-medium ${active ? 'text-neutral-900' : 'text-neutral-600'}`}>{m.label}</div>
                      <div className="text-[0.625rem] text-neutral-500 mt-0.5 leading-tight">{m.desc}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          {stockMethod === 'lot' && (
            <p className="text-[0.6875rem] text-neutral-600 pt-2 flex items-center gap-1.5"><AlertCircle className="w-3 h-3 text-neutral-400 shrink-0" />Suivi par lot actif — dates de péremption et alertes disponibles.</p>
          )}
          {stockMethod === 'cmup' && (
            <p className="text-[0.6875rem] text-neutral-600 pt-2 flex items-center gap-1.5"><AlertCircle className="w-3 h-3 text-neutral-400 shrink-0" />CMUP actif — le prix moyen est recalculé automatiquement à chaque entrée.</p>
          )}
        </section>
      </div>

      {/* Colonne droite : catalogue multi-magasins */}
      <div className="space-y-8">
        {isMultiSite ? (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Catalogue articles</h2>
              <span className="ml-auto text-[0.625rem] font-semibold text-neutral-400">{sites.length} magasins</span>
            </div>
            <p className="text-[0.6875rem] text-neutral-500">Partagé entre tous les magasins ou catalogue indépendant par site.</p>
            <div className="divide-y divide-neutral-200">
              {[
                { val: true, label: 'Catalogue partagé', desc: 'Même catalogue pour tous. Transfert de stock possible.' },
                { val: false, label: 'Catalogues indépendants', desc: 'Chaque magasin gère ses propres articles. Pas de transfert.' },
              ].map(opt => {
                const active = sharedArticles === opt.val;
                return (
                  <button key={String(opt.val)}
                    onClick={() => { updateSetting('shared_articles', opt.val); success(opt.val ? 'Catalogue partagé activé' : 'Catalogues indépendants activés'); }}
                    className="w-full text-left py-3 transition-all hover:bg-neutral-50">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-3.5 h-3.5 rounded-full border-2 shrink-0 flex items-center justify-center ${active ? 'border-neutral-900' : 'border-neutral-300'}`}>
                        {active && <div className="w-1.5 h-1.5 rounded-full bg-neutral-900" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className={`text-xs font-medium ${active ? 'text-neutral-900' : 'text-neutral-600'}`}>{opt.label}</div>
                        <div className="text-[0.625rem] text-neutral-500 mt-0.5">{opt.desc}</div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="flex items-start gap-2 pt-2">
              <Share2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${sharedArticles ? 'text-neutral-700' : 'text-neutral-400'}`} />
              <p className={`text-[0.6875rem] ${sharedArticles ? 'text-neutral-700' : 'text-neutral-500'}`}>
                {sharedArticles
                  ? `Transferts de stock activés entre vos ${sites.length} magasins (page Stock).`
                  : 'Articles isolés par magasin. Créés dans un site, invisibles dans les autres.'}
              </p>
            </div>
          </section>
        ) : (
          <section className="space-y-3">
            <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Options multi-magasins</h2>
            <div className="flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-neutral-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-neutral-600">Options multi-magasins</p>
                <p className="text-[0.6875rem] text-neutral-400 mt-0.5">Disponibles dès que vous ajoutez un deuxième magasin dans Paramètres → Magasins.</p>
              </div>
            </div>
          </section>
        )}

        {hasDepots && (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Dépôts</h2>
              <span className="ml-auto text-[0.625rem] font-semibold text-neutral-400">{depots.length} dépôt{depots.length > 1 ? 's' : ''}</span>
            </div>
            <SettingsToggle
              label="Transferts inter-dépôts"
              desc="Permet à tous les magasins d'accéder aux dépôts des autres magasins pour vendre ou transférer."
              active={interDepotTransfer}
              onToggle={async () => {
                await updateSetting('inter_depot_transfer', !interDepotTransfer);
                success(!interDepotTransfer ? 'Transferts inter-dépôts activés' : 'Transferts inter-dépôts désactivés');
              }}
            />
            {interDepotTransfer && (
              <p className="text-[0.6875rem] text-neutral-600 flex items-center gap-1.5"><AlertCircle className="w-3 h-3 text-neutral-400 shrink-0" />Tous les magasins peuvent accéder à tous les dépôts. Désactivez pour limiter l'accès au magasin rattaché uniquement.</p>
            )}
          </section>
        )}

        {/* RAZ Stock */}
        <StockResetCard />
      </div>
    </div>
  );
}

/* ===================== STOCK RESET CARD ===================== */
function StockResetCard() {
  const { currentSite, sites, profile } = useApp();
  const { success } = useToast();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [selectedSite, setSelectedSite] = useState('');

  const isAdmin = profile?.role === 'admin' || profile?.role === 'owner';
  if (!isAdmin) return null;

  const allSites = [...sites];

  const handleReset = async () => {
    if (confirmText !== 'CONFIRMER') { setErrMsg('Veuillez taper CONFIRMER pour valider'); return; }
    if (!password) { setErrMsg('Le mot de passe est requis'); return; }
    const targetSite = selectedSite || currentSite?.id;
    if (!targetSite) { setErrMsg('Aucun point de vente sélectionné'); return; }
    setSaving(true);
    setErrMsg('');
    try {
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: profile!.email,
        password,
      });
      if (authErr) { setErrMsg('Mot de passe incorrect'); setSaving(false); return; }

      const siteName = allSites.find(s => s.id === targetSite)?.name || '';
      const { data, error: rpcErr } = await supabase.rpc('reset_stock_for_site', {
        p_site_id: targetSite,
        p_note: `RAZ Stock - ${siteName} - ${new Date().toLocaleDateString('fr-FR')}`,
      });
      if (rpcErr) throw rpcErr;
      const result = data as any;
      success(`Stock remis à zéro. Document ${result.doc_number} créé (${result.line_count} articles, ${result.total_qty} unités)`);
      setOpen(false);
      setPassword('');
      setConfirmText('');
      setSelectedSite('');
    } catch (e: any) {
      setErrMsg(e.message || 'Erreur lors de la remise à zéro');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="space-y-3">
        <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Remise à zéro du stock</h2>
        <p className="text-[0.6875rem] text-neutral-500 leading-relaxed">
          Remet toutes les quantités en stock à zéro pour un point de vente. Un document de sortie de stock est automatiquement généré comme justificatif. Cette action est irréversible.
        </p>
        <button
          onClick={() => { setOpen(true); setErrMsg(''); setPassword(''); setConfirmText(''); setSelectedSite(currentSite?.id || ''); }}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-red-600 text-white text-xs font-medium hover:bg-red-700 transition active:scale-[0.97]"
        >
          <TrendingDown className="w-3.5 h-3.5" />
          Remettre à zéro le stock
        </button>
      </div>

      <Modal open={open} onClose={() => !saving && setOpen(false)} title="Remise à zéro du stock" size="sm">
        <div className="space-y-4">
          <div className="p-3 rounded-md bg-neutral-50 border border-neutral-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-neutral-900">Action irréversible</div>
                <div className="text-xs text-neutral-700 mt-1 leading-relaxed">
                  Cette opération va remettre à zéro <strong>tout le stock</strong> du point de vente sélectionné.
                  Un document de sortie de stock sera généré comme justificatif. Les quantités ne pourront pas être restaurées automatiquement.
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {allSites.length > 1 && (
              <div>
                <label className="label">Point de vente</label>
                <select
                  value={selectedSite}
                  onChange={e => setSelectedSite(e.target.value)}
                  className="input"
                >
                  {allSites.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="label">Mot de passe administrateur</label>
              <input
                type="password"
                value={password}
                onChange={e => { setPassword(e.target.value); setErrMsg(''); }}
                placeholder="Saisissez votre mot de passe"
                className="input"
                autoComplete="current-password"
              />
            </div>
            <div>
              <label className="label">
                Tapez <span className="font-mono text-red-600 bg-red-50 px-1 rounded">CONFIRMER</span> pour valider
              </label>
              <input
                type="text"
                value={confirmText}
                onChange={e => { setConfirmText(e.target.value); setErrMsg(''); }}
                placeholder="CONFIRMER"
                className="input font-mono tracking-wider"
                autoComplete="off"
              />
            </div>
          </div>

          {errMsg && (
            <div className="text-xs text-red-600 font-medium bg-red-50 px-3 py-2 rounded-md border border-red-100">
              {errMsg}
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              onClick={() => setOpen(false)}
              disabled={saving}
              className="text-xs font-medium text-neutral-500 hover:text-neutral-700 transition" title="Annuler"
            ><X className="w-4 h-4" /></button>
            <button
              onClick={handleReset}
              disabled={saving || confirmText !== 'CONFIRMER' || !password}
              className="inline-flex items-center gap-2 px-4 py-2 bg-red-600 text-white text-xs font-medium rounded-md hover:bg-red-700 transition active:scale-[0.97]" title="Remettre à zéro"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}

/* ===================== TIERS SETTINGS ===================== */
function TiersSettingsTab({ onRefresh }: { onRefresh: () => void }) {
  const { tenant, sites } = useApp();
  const { success } = useToast();

  const settings = (tenant as any)?.settings || {};
  const sharedCustomers = settings.shared_customers !== false;
  const sharedSuppliers = settings.shared_suppliers !== false;
  const isMultiSite = sites.length > 1;

  const updateSetting = async (key: string, value: any) => {
    if (!tenant) return;
    const cur = (tenant as any)?.settings || {};
    await supabase.from('tenants').update({ settings: { ...cur, [key]: value } }).eq('id', tenant.id);
    onRefresh();
  };

  const RadioBlock = ({ selected, label, desc, onSelect }: { value: boolean; selected: boolean; label: string; desc: string; onSelect: () => void }) => (
    <button
      onClick={onSelect}
      className="w-full text-left py-3 transition-all hover:bg-neutral-50">
      <div className="flex items-center gap-2.5">
        <div className={`w-3.5 h-3.5 rounded-full border-2 shrink-0 flex items-center justify-center ${selected ? 'border-neutral-900' : 'border-neutral-300'}`}>
          {selected && <div className="w-1.5 h-1.5 rounded-full bg-neutral-900" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className={`text-xs font-medium ${selected ? 'text-neutral-900' : 'text-neutral-600'}`}>{label}</div>
          <div className="text-[0.625rem] text-neutral-500 mt-0.5 leading-tight">{desc}</div>
        </div>
      </div>
    </button>
  );

  const loanWithdrawalCard = (
    <section className="space-y-3">
      <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Prêts & retraits clients</h2>
      <SettingsToggle
        label="Activer les prêts clients"
        desc="Permet d'accorder un prêt à un client depuis la caisse. Le montant est ajouté à sa créance (remboursable comme une vente à crédit)."
        active={!!settings.enable_customer_loans}
        onToggle={async () => {
          await updateSetting('enable_customer_loans', !settings.enable_customer_loans);
          success(!settings.enable_customer_loans ? 'Prêts clients activés' : 'Prêts clients désactivés');
        }}
      />
      {!!settings.enable_customer_loans && (
        <p className="text-[0.6875rem] text-neutral-600 flex items-center gap-1.5"><AlertCircle className="w-3 h-3 text-neutral-400 shrink-0" />Le bouton « Prêt » apparaîtra dans les mouvements de caisse. Le plafond crédit du client est respecté.</p>
      )}
      <div className="pt-2 border-t border-neutral-100">
        <SettingsToggle
          label="Activer les retraits clients"
          desc="Permet à un client de retirer de l'argent depuis son acompte disponible à la caisse. Le retrait est enregistré comme une sortie de caisse."
          active={!!settings.enable_customer_withdrawals}
          onToggle={async () => {
            await updateSetting('enable_customer_withdrawals', !settings.enable_customer_withdrawals);
            success(!settings.enable_customer_withdrawals ? 'Retraits clients activés' : 'Retraits clients désactivés');
          }}
        />
        {!!settings.enable_customer_withdrawals && (
          <p className="text-[0.6875rem] text-neutral-600 mt-2 flex items-center gap-1.5"><AlertCircle className="w-3 h-3 text-neutral-400 shrink-0" />Le bouton « Retrait » apparaîtra dans les mouvements de caisse. Le montant est limité à l'acompte disponible du client.</p>
        )}
      </div>
    </section>
  );

  if (!isMultiSite) {
    return (
      <div className="space-y-8 max-w-2xl">
        <section className="space-y-3">
          <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Options multi-magasins</h2>
          <div className="flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-neutral-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-neutral-600">Options multi-magasins</p>
              <p className="text-[0.6875rem] text-neutral-500 mt-0.5">Ces paramètres deviennent disponibles dès que vous ajoutez un deuxième magasin dans <strong>Paramètres → Magasins</strong>.</p>
            </div>
          </div>
        </section>
        {loanWithdrawalCard}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Clients */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Clients</h2>
          <span className="ml-auto text-[0.625rem] font-semibold text-neutral-400">{sites.length} magasins</span>
        </div>
        <p className="text-[0.6875rem] text-neutral-500">Définissez si les clients sont partagés entre tous les magasins ou gérés séparément.</p>
        <div className="divide-y divide-neutral-200">
          <RadioBlock
            value={true} selected={sharedCustomers}
            label="Clients partagés"
            desc="Tous les magasins voient et partagent la même base clients."
            onSelect={() => { updateSetting('shared_customers', true); success('Clients partagés activés'); }}
          />
          <RadioBlock
            value={false} selected={!sharedCustomers}
            label="Clients indépendants"
            desc="Chaque magasin gère sa propre base clients, invisible dans les autres."
            onSelect={() => { updateSetting('shared_customers', false); success('Clients indépendants activés'); }}
          />
        </div>
        <div className="flex items-start gap-2 pt-2">
          <Users className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${sharedCustomers ? 'text-neutral-700' : 'text-neutral-400'}`} />
          <p className={`text-[0.6875rem] ${sharedCustomers ? 'text-neutral-700' : 'text-neutral-500'}`}>
            {sharedCustomers
              ? 'Base clients commune — un client créé dans un magasin est visible partout.'
              : 'Clients isolés — un client créé dans un magasin reste invisible dans les autres.'}
          </p>
        </div>
      </section>

      {/* Fournisseurs */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Fournisseurs</h2>
          <span className="ml-auto text-[0.625rem] font-semibold text-neutral-400">{sites.length} magasins</span>
        </div>
        <p className="text-[0.6875rem] text-neutral-500">Définissez si les fournisseurs et commandes sont partagés ou gérés par site.</p>
        <div className="divide-y divide-neutral-200">
          <RadioBlock
            value={true} selected={sharedSuppliers}
            label="Fournisseurs partagés"
            desc="Base fournisseurs commune. Réception d'une commande = dispatch entre magasins."
            onSelect={() => { updateSetting('shared_suppliers', true); success('Fournisseurs partagés activés'); }}
          />
          <RadioBlock
            value={false} selected={!sharedSuppliers}
            label="Fournisseurs indépendants"
            desc="Chaque magasin gère ses propres fournisseurs et commandes."
            onSelect={() => { updateSetting('shared_suppliers', false); success('Fournisseurs indépendants activés'); }}
          />
        </div>
        <div className="flex items-start gap-2 pt-2">
          <Package className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${sharedSuppliers ? 'text-neutral-700' : 'text-neutral-400'}`} />
          <p className={`text-[0.6875rem] ${sharedSuppliers ? 'text-neutral-700' : 'text-neutral-500'}`}>
            {sharedSuppliers
              ? 'Fournisseurs communs — lors de la réception, vous pouvez dispatcher le stock entre vos magasins.'
              : 'Fournisseurs isolés par magasin — commandes et stocks indépendants.'}
          </p>
        </div>
      </section>
      {loanWithdrawalCard}
    </div>
  );
}

/* ===================== PRICING TIERS ===================== */
function PricingTiersTab() {
  const { tenant } = useApp();
  const { success, error } = useToast();
  const [tiers, setTiers] = useState<{ id: string; tier_name: string; sort_order: number; is_default: boolean }[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [toDelete, setToDelete] = useState<string | null>(null);

  const load = async () => {
    if (!tenant) return;
    const { data } = await supabase.from('pricing_tier_definitions').select('*').eq('tenant_id', tenant.id).order('sort_order');
    setTiers(data || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [tenant?.id]);
  useRealtimeRefresh(['pricing_tier_definitions', 'article_pricing_tiers'], load);

  const addTier = async () => {
    if (!tenant || !newName.trim()) return;
    setAdding(true);
    const nextOrder = tiers.length;
    const { error: e } = await supabase.from('pricing_tier_definitions').insert({
      tenant_id: tenant.id,
      tier_name: newName.trim(),
      sort_order: nextOrder,
      is_default: tiers.length === 0,
    });
    if (e) error(e.message);
    else { success('Catégorie tarifaire ajoutée'); setNewName(''); await load(); }
    setAdding(false);
  };

  const deleteTier = async (id: string) => {
    const tierDef = tiers.find(t => t.id === id);
    if (tierDef && tenant) {
      await supabase.from('article_pricing_tiers').delete().eq('tenant_id', tenant.id).eq('tier_name', tierDef.tier_name);
    }
    const { error: e } = await supabase.from('pricing_tier_definitions').delete().eq('id', id);
    if (e) error(e.message);
    else { success('Catégorie supprimée'); await load(); }
    setToDelete(null);
  };

  const setDefault = async (id: string) => {
    if (!tenant) return;
    await supabase.from('pricing_tier_definitions').update({ is_default: false }).eq('tenant_id', tenant.id);
    await supabase.from('pricing_tier_definitions').update({ is_default: true }).eq('id', id);
    await load();
  };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-neutral-400" /></div>;

  return (
    <div className="space-y-8 max-w-xl">
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Catégories tarifaires</h2>
        </div>
        <p className="text-xs text-neutral-500">
          Définissez vos grilles tarifaires (ex : Détail, Semi-gros, Grossiste). Pour chaque article, vous pourrez ensuite attribuer un prix par catégorie.
        </p>

        {tiers.length === 0 ? (
          <div className="text-center py-6 text-xs text-neutral-400">
            Aucune catégorie tarifaire définie. Ajoutez-en une pour commencer.
          </div>
        ) : (
          <div className="divide-y divide-neutral-200">
            {tiers.map(t => (
              <div key={t.id} className="flex items-center gap-3 py-3">
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-medium text-neutral-900">{t.tier_name}</span>
                  {t.is_default && <span className="ml-2 text-[0.625rem] font-bold uppercase tracking-wider text-neutral-500">Par défaut</span>}
                </div>
                {!t.is_default && (
                  <button onClick={() => setDefault(t.id)} className="text-[0.6875rem] font-medium text-neutral-500 hover:text-neutral-900 transition">
                    Définir par défaut
                  </button>
                )}
                <button onClick={() => setToDelete(t.id)} className="p-1.5 rounded-md hover:bg-red-50 text-red-500 transition">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flat-form flex items-center gap-3 pt-4 border-t border-neutral-200">
          <input
            value={newName}
            onChange={e => setNewName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') addTier(); }}
            placeholder="Nom du tarif (ex : Grossiste)"
            className="input flex-1"
          />
          <button onClick={addTier} disabled={adding || !newName.trim()} className="neo-settings-primary inline-flex items-center gap-1.5 px-3 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 transition active:scale-[0.97] disabled:opacity-50 shrink-0">
            {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Ajouter
          </button>
        </div>
      </section>

      <section className="pt-6 border-t border-neutral-200">
        <h3 className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">Comment utiliser les catégories tarifaires</h3>
        <ol className="text-[0.6875rem] text-neutral-600 space-y-1 list-decimal list-inside">
          <li>Ajoutez vos catégories ici (ex : Détail, Semi-gros, Grossiste)</li>
          <li>Dans la fiche article, onglet "Prix et tarifs", renseignez un prix par catégorie</li>
          <li>Lors de la vente (POS ou Facturation), si l'article a plusieurs tarifs, un sélecteur s'affiche</li>
          <li>Si un seul tarif est défini, il s'applique automatiquement sans sélecteur</li>
        </ol>
      </section>

      <ConfirmDialog open={!!toDelete} onClose={() => setToDelete(null)} onConfirm={() => toDelete && deleteTier(toDelete)} title="Supprimer cette catégorie tarifaire ?" message="Les prix associés à cette catégorie seront supprimés pour tous les articles." confirmLabel="Supprimer" danger />
    </div>
  );
}

/* ===================== SUBSCRIPTION ===================== */
function SubscriptionTab({ initialReceipts }: { initialReceipts: boolean }) {
  const { tenant } = useApp();
  const canViewHistory = useCanPaySubscription();
  const subscriptionTick = useRealtimeTick(['plans', 'tenant_subscriptions', 'tenant_subscription_payments']);
  const [loading, setLoading] = useState(true);
  const [limits, setLimits] = useState<any>(null);
  const [usage, setUsage] = useState<any>(null);
  const [plan, setPlan] = useState<any>(null);

  useEffect(() => {
    if (!tenant) return;
    (async () => {
      const [{ data: usageData }, { data: limitsData }, { data: planData }] = await Promise.all([
        supabase.rpc('tenant_usage', { p_tenant_id: tenant.id }),
        supabase.rpc('get_tenant_effective_limits', { p_tenant_id: tenant.id }),
        supabase.from('plans').select('*').eq('code', (tenant as any).plan || '').maybeSingle(),
      ]);
      const u = Array.isArray(usageData) ? usageData[0] : usageData;
      setUsage(u);
      setLimits(limitsData || {});
      setPlan(planData);
      setLoading(false);
    })();
  }, [tenant, subscriptionTick]);

  if (loading) return <div className="py-16 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>;
  if (!tenant) return null;

  const t = tenant as any;
  const billingCycle = t.billing_cycle || 'monthly';
  const autoRenew = t.auto_renew !== false;
  const trialEnd = t.trial_end_date ? new Date(t.trial_end_date) : null;
  const subStart = t.subscription_start_date ? new Date(t.subscription_start_date) : null;
  const planExpires = t.plan_expires_at ? new Date(t.plan_expires_at) : null;
  const now = new Date();

  let subStatus: string;
  if (t.approval_status !== 'approved') {
    subStatus = 'pending_review';
  } else if (billingCycle === 'lifetime') {
    subStatus = 'active';
  } else if (trialEnd && trialEnd.getTime() > now.getTime()) {
    subStatus = 'trial_active';
  } else if (planExpires && planExpires.getTime() < now.getTime()) {
    subStatus = 'expired';
  } else {
    subStatus = 'active';
  }

  const daysRemaining = trialEnd && subStatus === 'trial_active' ? Math.max(0, Math.ceil((trialEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))) : 0;

  const statusLabel = subStatus === 'trial_active' ? 'Essai gratuit' : subStatus === 'active' ? 'Actif' : subStatus === 'expired' ? 'Expire' : subStatus === 'pending_review' ? 'En attente' : subStatus;

  const price = billingCycle === 'lifetime' ? (plan?.price_lifetime || 0) : billingCycle === 'yearly' ? (plan?.price_yearly || 0) : (plan?.price_monthly || 0);
  const priceLabel = billingCycle === 'lifetime' ? (price > 0 ? `${Number(price).toLocaleString('fr-FR')} FCFA (à vie)` : 'À vie') : price > 0 ? `${Number(price).toLocaleString('fr-FR')} FCFA/${billingCycle === 'yearly' ? 'an' : 'mois'}` : 'Gratuit';

  const numericLimits = [
    { key: 'articles', label: 'Articles', current: usage?.articles_count },
    { key: 'sites', label: 'Magasins', current: usage?.sites_count },
    { key: 'users', label: 'Utilisateurs', current: usage?.users_count },
    { key: 'max_clients', label: 'Clients', current: usage?.customers_count },
    { key: 'max_suppliers', label: 'Fournisseurs', current: usage?.suppliers_count },
    { key: 'max_invoices_month', label: 'Factures / mois', current: null },
  ];

  const modules = [
    { key: 'online_shop', label: 'Boutique en ligne' },
    { key: 'accounting', label: 'Comptabilite SYSCOHADA' },
    { key: 'supplier_orders', label: 'Achats' },
    { key: 'has_whatsapp', label: 'Notifications WhatsApp' },
    { key: 'has_multi_store', label: 'Multi-magasins' },
    { key: 'has_advanced_reports', label: 'Rapports avances' },
    { key: 'has_accounting_export', label: 'Export comptable' },
  ];

  return (
    <div className="space-y-8 max-w-none">
      {/* Expired banner */}
      {subStatus === 'expired' && (
        <div className="flex items-start gap-3 py-3 border-b border-red-200">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-red-800">Votre abonnement a expire.</p>
            <p className="text-xs text-red-600 mt-0.5">Vous pouvez régler votre échéance en ligne ou contacter l’équipe Waarwi.</p>
          </div>
        </div>
      )}

      {/* Plan header */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-neutral-900">Plan {plan?.name || t.plan || 'Non defini'}</h3>
            <p className="text-sm text-neutral-500 mt-0.5">{priceLabel}</p>
          </div>
          <span className={`text-xs font-bold ${subStatus === 'expired' ? 'text-red-600' : subStatus === 'trial_active' ? 'text-blue-600' : subStatus === 'active' ? 'text-emerald-600' : 'text-amber-600'}`}>{statusLabel}</span>
        </div>

        {/* Subscription details */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-8 gap-y-3">
          <div>
            <div className="text-[0.625rem] font-bold uppercase tracking-wider text-neutral-400 mb-0.5">Cycle</div>
            <div className="text-sm font-semibold text-neutral-900">{billingCycle === 'lifetime' ? 'A vie' : billingCycle === 'yearly' ? 'Annuel' : 'Mensuel'}</div>
          </div>
          <div>
            <div className="text-[0.625rem] font-bold uppercase tracking-wider text-neutral-400 mb-0.5">Renouvellement</div>
            <div className="text-sm font-semibold text-neutral-900">{tenant.subscription_billing_online ? 'À chaque échéance' : autoRenew ? 'Auto' : 'Manuel'}</div>
          </div>
          {(subStart || (subStatus !== 'trial_active' && trialEnd)) && (
            <div>
              <div className="text-[0.625rem] font-bold uppercase tracking-wider text-neutral-400 mb-0.5">Debut</div>
              <div className="text-sm font-semibold text-neutral-900">
                {(subStart || trialEnd)?.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
              </div>
            </div>
          )}
          {planExpires && (
            <div>
              <div className="text-[0.625rem] font-bold uppercase tracking-wider text-neutral-400 mb-0.5">Expiration</div>
              <div className={`text-sm font-semibold ${subStatus === 'expired' ? 'text-red-600' : 'text-neutral-900'}`}>
                {planExpires.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
              </div>
            </div>
          )}
        </div>
      </section>

      <SubscriptionPaymentPanel />
      {canViewHistory && (
        <SubscriptionHistory key={tenant.id} initialSection={initialReceipts ? 'payments' : 'periods'} />
      )}

      {/* Trial info */}
      {subStatus === 'trial_active' && trialEnd && (
        <section className="flex items-center justify-between py-3 border-t border-neutral-100">
          <div>
            <p className="text-sm font-medium text-neutral-800">Periode d'essai en cours</p>
            <p className="text-xs text-neutral-500 mt-0.5">
              Fin de l'essai : {trialEnd.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
          <div className="text-right">
            <div className="text-xl font-extrabold text-neutral-900">{daysRemaining}</div>
            <div className="text-[0.625rem] text-neutral-500 font-medium">jour{daysRemaining > 1 ? 's' : ''} restant{daysRemaining > 1 ? 's' : ''}</div>
          </div>
        </section>
      )}

      {/* Usage limits */}
      <section className="space-y-4">
        <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Utilisation</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
          {numericLimits.map(({ key, label, current }) => {
            const limit = limits?.[key];
            const unlimited = limit === -1 || limit === undefined;
            const pct = unlimited ? 15 : (current != null ? Math.min(100, (current / Math.max(1, limit)) * 100) : 0);
            const reached = !unlimited && current != null && current >= limit;
            return (
              <div key={key}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-neutral-600">{label}</span>
                  <span className={`text-xs font-bold ${reached ? 'text-red-600' : 'text-neutral-800'}`}>
                    {current != null ? current : '—'} / {unlimited ? '∞' : limit}
                  </span>
                </div>
                <div className="h-1 rounded-full bg-neutral-200 overflow-hidden">
                  <div className={`h-full rounded-full ${reached ? 'bg-red-500' : 'bg-neutral-900'} transition-all`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Modules */}
      <section className="space-y-4">
        <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Modules inclus</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-2">
          {modules.map(({ key, label }) => {
            const enabled = !!limits?.[key];
            return (
              <div key={key} className="flex items-center gap-2 py-1.5">
                {enabled ? <Check className="w-4 h-4 text-neutral-900" /> : <X className="w-4 h-4 text-neutral-300" />}
                <span className={`text-sm ${enabled ? 'text-neutral-800 font-medium' : 'text-neutral-400'}`}>{label}</span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
