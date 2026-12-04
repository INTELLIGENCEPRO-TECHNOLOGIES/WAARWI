import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { IconArrowUpRight, IconCheck, IconCopy, IconLink, IconLoader2, IconPhoto, IconShoppingBag, IconUser, IconWindow } from '@tabler/icons-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { shopOrderOptions, shopPaymentName, type ShopPayment } from '../../lib/shopOrderOptions';
import { DELIVERY_LABELS, type ShopSettings } from '../../lib/shopTypes';
import { supabase } from '../../lib/supabase';
import { useRealtimeRefresh } from '../../lib/useRealtimeData';
import { ConfirmDialog } from '../Modal';
import { SearchableSelect } from '../SearchableSelect';
import { ShopAppearanceSettings } from './ShopAppearanceSettings';
import './shop-administration.css';

const SECTIONS = [
  { id: 'display', name: 'Vitrine', icon: IconWindow },
  { id: 'identity', name: 'Identité', icon: IconUser },
  { id: 'orders', name: 'Commandes', icon: IconShoppingBag },
  { id: 'visibility', name: 'Visibilité', icon: IconLink },
] as const;

const IDENTITY_FIELDS = [
  { key: 'shop_name', label: 'Nom de la boutique', full: true },
  { key: 'tagline', label: 'Accroche', full: true },
  { key: 'phone', label: 'Téléphone', type: 'tel' },
  { key: 'whatsapp', label: 'WhatsApp', type: 'tel' },
  { key: 'address', label: 'Adresse du point de retrait', full: true },
  { key: 'footer_text', label: 'Texte du pied de page', full: true },
] as const;

const SALE_PAYMENTS: ShopPayment[] = ['retrait', 'livraison', 'wave', 'orange_money', 'free_money', 'especes', 'virement'];
const DELIVERY_METHODS = ['retrait', 'livraison'] as const;

type Section = typeof SECTIONS[number]['id'];
type Option = { id: string; name: string };
type Settings = ShopSettings & { tenant_id: string; site_id: string | null; is_active: boolean; allow_search_indexing: boolean };

function preserveEdits(previous: Settings, draft: Settings) {
  return Object.fromEntries(Object.entries(draft).filter(([key, value]) =>
    JSON.stringify(value) !== JSON.stringify(previous[key as keyof Settings])));
}

function toggleOption(values: string[], value: string, checked: boolean, alias?: string) {
  const filtered = values.filter(item => item !== value && item !== alias);
  return checked ? [...filtered, value] : filtered;
}

function settingError(message: string) {
  if (message.includes('SHOP_SITE_IS_DEPOT')) return 'Choisissez un magasin de vente pour alimenter la boutique.';
  if (message.includes('SHOP_SITE_INACTIVE')) return 'Ce magasin est désactivé. Choisissez un magasin actif.';
  if (message.includes('SHOP_SITE_INVALID')) return 'Ce magasin n’appartient pas à votre entreprise.';
  if (message.includes('SHOP_SITE_REQUIRED') || message.includes('shop_settings_active_requires_site')) return 'Choisissez le magasin qui alimente la boutique.';
  return message;
}

export function ShopAdministration() {
  const { tenant, refresh } = useApp();
  const { success, error } = useToast();
  const groupId = useId();
  const baseline = useRef<Settings | null>(null);
  const request = useRef(0);
  const logoInput = useRef<HTMLInputElement>(null);
  const [section, setSection] = useState<Section>('display');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [slug, setSlug] = useState('');
  const [slugDraft, setSlugDraft] = useState<string | null>(null);
  const [sites, setSites] = useState<Option[]>([]);
  const [categories, setCategories] = useState<Option[]>([]);
  const [shopEligible, setShopEligible] = useState<boolean | null>(null);
  const [pendingSite, setPendingSite] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const shopUrl = slug ? `${window.location.origin}/shop/${slug}` : '';
  const tenantId = tenant?.id;
  const tenantName = tenant?.name;

  const load = useCallback(async (silent = false) => {
    if (!tenantId) { setLoading(false); return; }
    const sequence = ++request.current;
    if (!silent) {
      setLoading(true);
      setLoadError(false);
    }
    const [shop, profile, stores, items, eligibility] = await Promise.all([
      supabase.from('shop_settings').select('*').eq('tenant_id', tenantId).maybeSingle(),
      supabase.from('tenants').select('public_slug').eq('id', tenantId).maybeSingle(),
      supabase.from('sites').select('id,name').eq('tenant_id', tenantId).eq('is_warehouse', false).eq('is_active', true).order('name'),
      supabase.from('part_categories').select('id,name').eq('tenant_id', tenantId).eq('is_active', true).order('name'),
      supabase.rpc('is_shop_active', { p_tenant_id: tenantId }),
    ]);
    let row = shop.data as Settings | null;
    if (!row && !shop.error && !silent && sequence === request.current) {
      const inserted = await supabase.from('shop_settings').insert({ tenant_id: tenantId, shop_name: tenantName || '' }).select().maybeSingle();
      row = inserted.data as Settings | null;
    }
    if (sequence !== request.current) return;
    if (row && !profile.error && !stores.error) {
      const previous = baseline.current;
      baseline.current = row;
      setSettings(draft => silent && previous && draft ? { ...row, ...preserveEdits(previous, draft) } : row);
      setSlug(profile.data?.public_slug || '');
      setSites(stores.data ?? []);
      setCategories(items.data ?? []);
      setShopEligible(eligibility.error ? null : eligibility.data === true);
      setLoadError(false);
    } else if (!silent) {
      setLoadError(true);
    }
    setLoading(false);
  }, [tenantId, tenantName]);

  useEffect(() => {
    void load();
    return () => { request.current += 1; };
  }, [load]);

  useRealtimeRefresh(['shop_settings', 'sites', 'tenants', 'part_categories'], () => void load(true), !saving && !uploading);

  function edit(patch: Partial<ShopSettings>) {
    setSettings(current => current ? { ...current, ...patch } : current);
  }

  async function save(patch: Partial<Settings>, message: string) {
    if (!tenantId || saving || !settings) return false;
    request.current += 1;
    setSaving(true);
    try {
      const result = await supabase.from('shop_settings').update(patch).eq('tenant_id', tenantId).select('tenant_id').maybeSingle();
      if (result.error || !result.data) {
        error(result.error ? settingError(result.error.message) : 'Le réglage n’a pas pu être enregistré.');
        return false;
      }
      if (baseline.current) baseline.current = { ...baseline.current, ...patch };
      setSettings(current => current ? { ...current, ...patch } : current);
      success(message);
      return true;
    } finally {
      setSaving(false);
    }
  }

  async function saveSlug() {
    if (!tenantId || saving || slugDraft === null) return;
    const cleaned = slugDraft.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    if (!cleaned) { error('Renseignez une adresse publique.'); return; }
    setSaving(true);
    try {
      const result = await supabase.from('tenants').update({ public_slug: cleaned }).eq('id', tenantId).select('public_slug').maybeSingle();
      if (result.error || !result.data) {
        error(result.error?.code === '23505' ? 'Cette adresse est déjà utilisée.' : 'L’adresse publique n’a pas pu être enregistrée.');
        return;
      }
      setSlug(result.data.public_slug);
      setSlugDraft(null);
      success('Adresse publique mise à jour.');
      refresh();
      void load(true);
    } finally { setSaving(false); }
  }

  async function uploadLogo(file: File) {
    if (!tenantId || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 4 * 1024 * 1024) {
      error('Choisissez un logo JPG, PNG ou WebP de 4 Mo maximum.');
      return;
    }
    setUploading(true);
    try {
      const format = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
      const path = `${tenantId}/shop/logo-${crypto.randomUUID()}.${format}`;
      const bucket = supabase.storage.from('shop-media');
      const result = await bucket.upload(path, file, { contentType: file.type, cacheControl: '3600', upsert: false });
      if (result.error) { error('Le logo n’a pas pu être téléversé.'); return; }
      edit({ logo_url: bucket.getPublicUrl(path).data.publicUrl });
    } catch {
      error('Le logo n’a pas pu être téléversé.');
    } finally { setUploading(false); }
  }

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(shopUrl);
      setCopied(true);
    } catch {
      error('Impossible de copier l’adresse automatiquement.');
    }
  }

  function requestSite(siteId: string) {
    if (!siteId || siteId === settings?.site_id) return;
    if (settings?.is_active && settings.site_id) setPendingSite(siteId);
    else void save({ site_id: siteId }, 'Magasin source mis à jour.');
  }

  if (loading) return <p className="shop-admin-loading" role="status"><IconLoader2 className="animate-spin" size={18} aria-hidden />Chargement de la boutique</p>;
  if (loadError || !settings) return (
    <div className="shop-admin-loading">
      <p role="alert">Les paramètres de la boutique sont indisponibles.</p>
      <button type="button" className="shop-admin-action" onClick={() => void load()}>Réessayer</button>
    </div>
  );

  const logo = settings.logo_url || tenant?.logo_url;
  const site = sites.find(item => item.id === settings.site_id);
  const identityPatch: Partial<Settings> = Object.fromEntries([
    ...IDENTITY_FIELDS.map(({ key }) => [key, settings[key]]),
    ['logo_url', settings.logo_url || ''],
    ['social_links', settings.social_links || {}],
    ['promo_banner_active', settings.promo_banner_active],
    ['promo_banner_text', settings.promo_banner_text],
    ['promo_banner_color', settings.promo_banner_color],
    ['show_waarwi_badge', settings.show_waarwi_badge],
  ]);
  const identityDirty = Object.entries(identityPatch).some(([key, value]) =>
    JSON.stringify(value) !== JSON.stringify(key === 'social_links' ? baseline.current?.social_links || {}
      : key === 'logo_url' ? baseline.current?.logo_url || '' : baseline.current?.[key as keyof Settings]));
  const salePatch = { delivery_modes: settings.delivery_modes || [], payment_modes: settings.payment_modes || [] };
  const saleDirty = JSON.stringify(salePatch.delivery_modes) !== JSON.stringify(baseline.current?.delivery_modes ?? [])
    || JSON.stringify(salePatch.payment_modes) !== JSON.stringify(baseline.current?.payment_modes ?? []);
  const noCheckout = !shopOrderOptions(settings).delivery.length;
  const storefrontOpen = settings.is_active && Boolean(slug && settings.site_id) && shopEligible === true;
  const accessStatus = storefrontOpen ? 'Boutique ouverte' : settings.is_active && shopEligible === null
    ? 'Accès public à vérifier' : settings.is_active && shopEligible === false ? 'Accès public suspendu' : 'Boutique fermée';

  return (
    <div className="shop-admin">
      <header className="shop-admin-heading">
        <div>
          <p className="shop-admin-eyebrow"><span data-open={storefrontOpen} />{accessStatus}</p>
          <h1>Boutique en ligne</h1>
          <p>{settings.shop_name || tenant?.name || 'Votre boutique'}</p>
        </div>
        {shopUrl && <a className="shop-admin-action" href={shopUrl} target="_blank" rel="noopener noreferrer">Voir la boutique <IconArrowUpRight size={17} aria-hidden /></a>}
      </header>

      <nav className="shop-admin-sections" aria-label="Paramètres de la boutique">
        {SECTIONS.map(({ id, name, icon: Icon }) => (
          <button key={id} type="button" aria-current={section === id ? 'page' : undefined} aria-controls={`${groupId}-${id}`}
            onClick={() => setSection(id)}>
            <Icon size={18} aria-hidden /><span>{name}</span>
          </button>
        ))}
      </nav>

      <section id={`${groupId}-display`} aria-label="Vitrine" hidden={section !== 'display'} className="shop-admin-panel">
        <ShopAppearanceSettings settings={settings} publishedSettings={baseline.current} categories={categories}
          onSettingsChange={next => setSettings(current => current ? { ...current, ...next } : current)}
          onLegacySaved={patch => {
            if (baseline.current) baseline.current = { ...baseline.current, ...patch };
            setSettings(current => current ? { ...current, ...patch } : current);
          }} />
      </section>

      <section id={`${groupId}-identity`} aria-labelledby={`${groupId}-identity-title`} hidden={section !== 'identity'} className="shop-admin-panel">
        <div className="shop-admin-panel-heading">
          <h2 id={`${groupId}-identity-title`}>Identité et contacts</h2>
          <p>Renseignez le logo, les coordonnées et les liens que vos clients verront. Ils sont mis à jour à l’enregistrement.</p>
        </div>
        <fieldset className="shop-admin-fields" disabled={saving || uploading}>
          <div className="shop-admin-logo shop-admin-full">
            <div className="shop-admin-logo-preview">
              {logo ? <img src={logo} alt="" /> : <IconPhoto size={30} aria-hidden />}
            </div>
            <div>
              <strong>Logo de la boutique</strong>
              <p>{settings.logo_url ? 'Logo propre à la vitrine' : logo ? 'Logo de l’entreprise utilisé' : 'Le nom de la boutique s’affiche sans logo.'}</p>
              <div className="shop-admin-actions">
                <button type="button" className="shop-admin-action" onClick={() => logoInput.current?.click()}>{uploading ? 'Téléversement…' : 'Choisir un logo'}</button>
                {settings.logo_url && <button type="button" className="shop-admin-action" onClick={() => edit({ logo_url: '' })}>Utiliser le logo de l’entreprise</button>}
              </div>
              <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp" hidden
                onChange={event => { const file = event.target.files?.[0]; if (file) void uploadLogo(file); event.target.value = ''; }} />
            </div>
          </div>
          {IDENTITY_FIELDS.map(field => (
            <label key={field.key} className={'full' in field ? 'shop-admin-full' : undefined}>
              {field.label}
              <input className="shop-admin-field" type={'type' in field ? field.type : 'text'} value={settings[field.key] || ''}
                onChange={event => edit({ [field.key]: event.target.value })} />
            </label>
          ))}
          <div className="shop-admin-full shop-admin-rule" />
          {(['facebook', 'instagram', 'tiktok'] as const).map(network => (
            <label className="shop-admin-network" key={network}>
              {network === 'tiktok' ? 'TikTok' : network[0].toUpperCase() + network.slice(1)}
              <input className="shop-admin-field" value={settings.social_links?.[network] || ''} inputMode="url"
                onChange={event => edit({ social_links: { ...settings.social_links, [network]: event.target.value } })} />
            </label>
          ))}
          <div className="shop-admin-full shop-admin-rule" />
          <div className="shop-admin-full">
            <label className="shop-admin-switch">
              <input type="checkbox" checked={settings.show_waarwi_badge !== false} onChange={event => edit({ show_waarwi_badge: event.target.checked })} />
              Afficher la mention WAARWI dans le pied de page
            </label>
            <label className="shop-admin-switch">
              <input type="checkbox" checked={settings.promo_banner_active === true} onChange={event => edit({ promo_banner_active: event.target.checked })} />
              Afficher une annonce au-dessus de la couverture
            </label>
          </div>
          {settings.promo_banner_active && (
            <label className="shop-admin-full">Annonce
              <input className="shop-admin-field" value={settings.promo_banner_text ?? ''} maxLength={180}
                onChange={event => edit({ promo_banner_text: event.target.value })} />
            </label>
          )}
          {settings.promo_banner_active && (
            <label>Couleur de fond de l’annonce
              <input className="shop-admin-field" type="color" value={settings.promo_banner_color || '#dc2626'}
                onChange={event => edit({ promo_banner_color: event.target.value })} />
            </label>
          )}
        </fieldset>
        <div className="shop-admin-save">
          <button type="button" className="shop-admin-action shop-admin-primary" disabled={!identityDirty || saving || uploading}
            onClick={() => void save(identityPatch, 'Identité et contacts enregistrés.')}>Enregistrer l’identité</button>
        </div>
      </section>

      <section id={`${groupId}-orders`} aria-labelledby={`${groupId}-orders-title`} hidden={section !== 'orders'} className="shop-admin-panel">
        <div className="shop-admin-panel-heading">
          <h2 id={`${groupId}-orders-title`}>Stock et commandes</h2>
          <p>Choisissez d’où viennent le catalogue et le stock, puis les modes disponibles pour vos clients.</p>
        </div>
        <div className="shop-admin-operational">
          <div className="shop-admin-block">
            <h3>Magasin source</h3>
            <p>Les articles et le stock viennent du magasin choisi et de ses dépôts rattachés.</p>
            <SearchableSelect value={settings.site_id ?? ''} onChange={requestSite} options={sites.map(item => ({ value: item.id, label: item.name }))}
              selectedLabel={settings.site_id && !site ? 'Magasin actuel non accessible' : undefined} disabled={saving} clearable={false}
              ariaLabel="Magasin source de la boutique" placeholder="Choisir un magasin" wrapLabels />
          </div>
          <fieldset className="shop-admin-block" disabled={saving}>
            <legend>Réception</legend>
            {DELIVERY_METHODS.map(method => (
              <label className="shop-admin-switch" key={method}>
                <input type="checkbox" checked={salePatch.delivery_modes.includes(method)}
                  onChange={event => edit({ delivery_modes: toggleOption(salePatch.delivery_modes, method, event.target.checked) })} />
                <span>{DELIVERY_LABELS[method]}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="shop-admin-block" disabled={saving}>
            <legend>Règlement</legend>
            {SALE_PAYMENTS.map(method => {
              const alias = method === 'livraison' ? 'paiement_livraison' : undefined;
              return <label className="shop-admin-switch" key={method}>
                <input type="checkbox" checked={salePatch.payment_modes.includes(method) || Boolean(alias && salePatch.payment_modes.includes(alias))}
                  onChange={event => edit({ payment_modes: toggleOption(salePatch.payment_modes, method, event.target.checked, alias) })} />
                <span>{shopPaymentName(method)}</span>
              </label>;
            })}
          </fieldset>
        </div>
        {noCheckout && <p className="shop-admin-notice" role="status">Avec ces réglages, les clients pourront consulter le catalogue. Pour commander, ils ont besoin d’un mode de réception et d’un règlement compatibles.</p>}
        <div className="shop-admin-save">
          <button type="button" className="shop-admin-action shop-admin-primary" disabled={!saleDirty || saving}
            onClick={() => void save(salePatch, 'Modes de réception et de règlement enregistrés.')}>Enregistrer les modes</button>
        </div>
      </section>

      <section id={`${groupId}-visibility`} aria-labelledby={`${groupId}-visibility-title`} hidden={section !== 'visibility'} className="shop-admin-panel">
        <div className="shop-admin-panel-heading">
          <h2 id={`${groupId}-visibility-title`}>Adresse et visibilité</h2>
          <p>Gérez l’accès public, le lien de partage et l’indexation de votre boutique.</p>
        </div>
        <div className="shop-admin-operational">
          <div className="shop-admin-block">
            <h3>Lien de la boutique</h3>
            {slugDraft !== null ? (
              <>
                <label className="shop-admin-url-edit">Adresse après /shop/
                  <input className="shop-admin-field" value={slugDraft} maxLength={100} onChange={event => setSlugDraft(event.target.value)}
                    onKeyDown={event => { if (event.key === 'Enter') void saveSlug(); if (event.key === 'Escape') setSlugDraft(null); }} />
                </label>
                <div className="shop-admin-actions">
                  <button type="button" className="shop-admin-action shop-admin-primary" onClick={() => void saveSlug()} disabled={saving}>Enregistrer l’adresse</button>
                  <button type="button" className="shop-admin-action" onClick={() => setSlugDraft(null)}>Annuler</button>
                </div>
              </>
            ) : (
              <>
                <p className="shop-admin-address">{shopUrl || 'Adresse à définir'}</p>
                <div className="shop-admin-actions">
                  {shopUrl && <button type="button" className="shop-admin-action" onClick={() => void copyAddress()}>
                    {copied ? <IconCheck size={17} aria-hidden /> : <IconCopy size={17} aria-hidden />}{copied ? 'Copié' : 'Copier le lien'}
                  </button>}
                  <button type="button" className="shop-admin-action" onClick={() => { setCopied(false); setSlugDraft(slug); }}>Modifier l’adresse</button>
                </div>
              </>
            )}
          </div>
          <div className="shop-admin-block">
            <h3>Accès public</h3>
            <label className="shop-admin-switch">
              <input type="checkbox" checked={settings.is_active} disabled={saving || (!settings.is_active && (!slug || !settings.site_id))}
                onChange={event => { const is_active = event.target.checked; void save({ is_active }, is_active ? 'Boutique activée.' : 'Boutique fermée.'); }} />
              <span>Ouvrir la boutique</span>
            </label>
            {(!slug || !settings.site_id) && <p>Renseignez une adresse et un magasin source pour ouvrir la boutique.</p>}
            {slug && settings.site_id && shopEligible === false && <p>L’accès au module Commandes en ligne est suspendu pour cette entreprise.</p>}
          </div>
          <div className="shop-admin-block">
            <h3>Référencement</h3>
            <label className="shop-admin-switch">
              <input type="checkbox" checked={settings.allow_search_indexing} disabled={saving}
                onChange={event => { const allow_search_indexing = event.target.checked; void save({ allow_search_indexing }, 'Réglage d’indexation enregistré.'); }} />
              <span>Autoriser l’indexation</span>
            </label>
            <p>Une boutique ouverte et autorisée peut apparaître dans Google.</p>
          </div>
        </div>
      </section>

      <ConfirmDialog open={!!pendingSite} onClose={() => setPendingSite(null)}
        onConfirm={() => { if (pendingSite) void save({ site_id: pendingSite }, 'Magasin source mis à jour.'); }}
        title="Changer le magasin de la boutique ?"
        message={`La boutique affichera le catalogue de « ${sites.find(item => item.id === pendingSite)?.name ?? ''} ». Les paniers en cours seront vérifiés avec le stock de ce magasin.`}
        confirmLabel="Changer de magasin" />
    </div>
  );
}
