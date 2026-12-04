import { useEffect, useId, useRef, useState } from 'react';
import { IconDeviceDesktop, IconDeviceMobile, IconLoader2 } from '@tabler/icons-react';
import { useToast } from '../../context/ToastContext';
import {
  DEFAULT_SHOP_PRESENTATION,
  SHOP_FOOTER_BLOCKS,
  parseShopPresentation,
  parseShopPresentationDraft,
  type ShopPresentation,
  type ShopPresentationDraft,
  type ShopFooterBlock,
} from '../../lib/shopPresentation';
import type { ShopSettings } from '../../lib/shopTypes';
import { supabase } from '../../lib/supabase';
import { ShopPresentationPreview, type ShopPresentationPreviewScreen } from './ShopPresentationView';

type Props = {
  tenantId: string;
  tenantName: string;
  tenantLogo?: string;
  settings: ShopSettings;
};

type Operation = 'load' | 'save' | 'publish';

const LAYOUTS = [
  { value: 'comptoir', label: 'A · Comptoir' },
  { value: 'vitrine', label: 'B · Vitrine' },
] as const;

const THEMES = [
  { value: 'essentiel', label: 'Essentiel' },
  { value: 'reference', label: 'Référence' },
  { value: 'galerie', label: 'Galerie' },
  { value: 'courses', label: 'Courses' },
] as const;

const MODES = [
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
  { value: 'system', label: 'Automatique' },
] as const;

const DENSITIES = [
  { value: 'theme', label: 'Du thème' },
  { value: 'compact', label: 'Compacte' },
  { value: 'comfortable', label: 'Confortable' },
  { value: 'spacious', label: 'Aérée' },
] as const;

const FONTS = [
  { value: 'theme', label: 'Du thème' },
  { value: 'inter', label: 'Inter' },
  { value: 'system', label: 'Système' },
] as const;

const RADII = [
  { value: 'theme', label: 'Du thème' },
  { value: 0, label: 'Droits' },
  { value: 6, label: 'Discrets' },
  { value: 12, label: 'Arrondis' },
] as const;

const CATALOGUE_COLUMNS = [
  { value: 'theme', label: 'Du thème' },
  { value: 3, label: '3' },
  { value: 4, label: '4' },
  { value: 5, label: '5' },
] as const;

const COVER_HEIGHTS = [
  { value: 'theme', label: 'Du thème' },
  { value: 'compact', label: 'Compacte' },
  { value: 'standard', label: 'Standard' },
  { value: 'tall', label: 'Haute' },
] as const;

const FOOTER_BLOCK_LABELS: Record<ShopFooterBlock, string> = {
  identity: 'Identité', help: 'Aide', fulfilment: 'Retrait et paiement', hours: 'Horaires',
  whatsapp: 'Contact WhatsApp', address: 'Adresse', social: 'Réseaux sociaux',
};

const CONTROL = 'min-h-11 min-w-0 rounded-md border border-neutral-300 px-3 text-sm font-medium disabled:opacity-50 dark:border-neutral-600';
const FIELD = 'min-h-11 w-full min-w-0 rounded-md border border-neutral-300 bg-transparent px-3 py-2 text-base dark:border-neutral-600';

function initialConfig(settings: ShopSettings): ShopPresentation {
  return {
    ...DEFAULT_SHOP_PRESENTATION,
    cover: Boolean(settings.cover_image_url || settings.hero_title || settings.hero_subtitle),
    showReferences: settings.show_references !== false,
    showStock: settings.show_stock !== false,
    lowStockThreshold: Number.isInteger(settings.low_stock_threshold) && settings.low_stock_threshold >= 1 && settings.low_stock_threshold <= 20
      ? settings.low_stock_threshold
      : 3,
  };
}

function changesBetween(form: ShopPresentation, baseline: ShopPresentation): Partial<ShopPresentation> {
  return Object.fromEntries(Object.entries(form).filter(([key, value]) => {
    const previous = baseline[key as keyof ShopPresentation];
    if (Array.isArray(value) && Array.isArray(previous)) {
      return value.length !== previous.length || value.some((item, index) => item !== previous[index]);
    }
    return value !== previous;
  }));
}

function submissionError(error: { message: string; code?: string }): string {
  if (error.code === '40001' || error.message.includes('VERSION_CONFLICT')) {
    return 'Une autre session a enregistré ce brouillon. Relisez sa dernière version avant de poursuivre.';
  }
  if (error.code === '42501' || error.message.includes('ACCESS_DENIED')) {
    return 'Votre compte ne peut pas modifier cette présentation.';
  }
  if (error.message.includes('NOT_PUBLISHABLE')) {
    return 'Vérifiez le magasin source, l’adresse publique et l’accès au module boutique avant de publier.';
  }
  if (error.message.includes('DRAFT_REQUIRED')) return 'Enregistrez le brouillon avant de le publier.';
  if (error.message.includes('CONFIG_INVALID')) return 'Vérifiez les réglages de présentation avant de poursuivre.';
  if (error.code === 'PGRST202' || error.code === '42883') {
    return 'L’éditeur de présentation est indisponible sur cet environnement.';
  }
  return 'Une erreur est survenue. Réessayez dans un instant.';
}

function ChoiceGroup<T extends string | number>({ label, options, value, onChange, columns = '' }: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  columns?: string;
}) {
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-semibold">{label}</legend>
      <div className={`grid gap-2 ${columns || 'grid-cols-2'}`}>
        {options.map((option) => (
          <button
            type="button"
            key={option.value}
            aria-pressed={value === option.value}
            className={`${CONTROL} break-words py-2 aria-pressed:border-neutral-950 aria-pressed:bg-neutral-950 aria-pressed:text-white dark:aria-pressed:border-white dark:aria-pressed:bg-white dark:aria-pressed:text-neutral-950`}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function AccentInput({ label, fallback, value, onChange }: {
  label: string;
  fallback: string;
  value?: string;
  onChange: (value?: string) => void;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-2">
      <label htmlFor={id} className="block text-sm font-semibold">{label}</label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={id}
          type="color"
          className="h-11 w-14 shrink-0 cursor-pointer rounded-md border border-neutral-300 bg-transparent p-1 dark:border-neutral-600"
          value={value || fallback}
          onChange={(event) => onChange(event.target.value)}
        />
        <span className="font-mono text-sm">{value || fallback}</span>
        {value && <button type="button" className={CONTROL} onClick={() => onChange(undefined)}>Réinitialiser</button>}
      </div>
    </div>
  );
}

function PreviewCanvas({ form, settings, tenantName, tenantLogo }: {
  form: ShopPresentation;
  settings: ShopSettings;
  tenantName: string;
  tenantLogo?: string;
}) {
  const [device, setDevice] = useState<'mobile' | 'desktop'>('mobile');
  const [mode, setMode] = useState<'shop' | 'light' | 'dark'>('shop');
  const [view, setView] = useState<ShopPresentationPreviewScreen>('storefront');
  const [size, setSize] = useState({ width: 0, height: 0 });
  const stage = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const width = device === 'mobile' ? 390 : 1024;
  const scale = Math.min(1, size.width / width);

  useEffect(() => {
    const stageNode = stage.current;
    const contentNode = content.current;
    if (!stageNode || !contentNode) return;
    const measure = () => {
      const next = { width: stageNode.clientWidth, height: contentNode.scrollHeight };
      setSize((previous) => previous.width === next.width && previous.height === next.height ? previous : next);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(stageNode);
    observer.observe(contentNode);
    contentNode.inert = true;
    measure();
    return () => observer.disconnect();
  }, [width]);

  return (
    <section className="min-w-0 space-y-4" aria-label="Aperçu privé">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Aperçu privé</h3>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">Données de démonstration</p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Format de l’aperçu">
          <button type="button" aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')} className={`${CONTROL} inline-flex items-center gap-1.5 aria-pressed:bg-neutral-100 dark:aria-pressed:bg-neutral-800`}>
            <IconDeviceMobile size={18} aria-hidden="true" /> Mobile
          </button>
          <button type="button" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')} className={`${CONTROL} inline-flex items-center gap-1.5 aria-pressed:bg-neutral-100 dark:aria-pressed:bg-neutral-800`}>
            <IconDeviceDesktop size={18} aria-hidden="true" /> Ordinateur
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Couleurs de l’aperçu">
        {(['shop', 'light', 'dark'] as const).map((option) => (
          <button type="button" key={option} aria-pressed={mode === option} onClick={() => setMode(option)} className={`${CONTROL} aria-pressed:bg-neutral-100 dark:aria-pressed:bg-neutral-800`}>
            {option === 'shop' ? 'Mode choisi' : option === 'light' ? 'Aperçu clair' : 'Aperçu sombre'}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Écran de l’aperçu">
        {([
          ['storefront', 'Accueil et catalogue'], ['product', 'Fiche produit'], ['cart', 'Panier'],
          ['checkout', 'Commande'], ['confirmation', 'Confirmation'], ['tracking', 'Suivi'],
        ] as const).map(([screen, label]) => (
          <button key={screen} type="button" aria-pressed={view === screen} onClick={() => setView(screen)}
            className={`${CONTROL} aria-pressed:bg-neutral-100 dark:aria-pressed:bg-neutral-800`}>{label}</button>
        ))}
      </div>
      <div className="overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700">
        <div ref={stage} className="relative overflow-hidden" style={{ height: Math.ceil(size.height * scale), minHeight: 96 }} aria-hidden="true">
          <div ref={content} className="absolute top-0" style={{ width, left: Math.max(0, (size.width - width * scale) / 2), transform: `scale(${scale})`, transformOrigin: 'top left' }}>
            <ShopPresentationPreview
              presentation={form}
              view={view}
              mode={mode === 'shop' ? undefined : mode}
              shopName={settings.shop_name || tenantName || 'Votre boutique'}
              shopLogo={settings.logo_url || tenantLogo}
              settings={settings}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

export function ShopPresentationEditor({ tenantId, tenantName, tenantLogo, settings }: Props) {
  const { success } = useToast();
  const id = useId();
  const defaults = initialConfig(settings);
  const [snapshot, setSnapshot] = useState<ShopPresentationDraft | null>(null);
  const [baseline, setBaseline] = useState<ShopPresentation>(defaults);
  const [form, setForm] = useState<ShopPresentation>(defaults);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState(false);
  const request = useRef<AbortController | null>(null);
  const dirty = Object.keys(changesBetween(form, baseline)).length > 0;
  const draftIsPublished = snapshot?.draftIsPublished === true;

  const update = (patch: Partial<ShopPresentation>) => setForm((previous) => ({ ...previous, ...patch }));

  function start(next: Operation) {
    const controller = new AbortController();
    request.current = controller;
    setOperation(next);
    setMessage('');
    return controller;
  }

  function finish(controller: AbortController) {
    if (request.current === controller && !controller.signal.aborted) {
      request.current = null;
      setOperation(null);
    }
  }

  async function load(retainEdits = false) {
    if (request.current) return;
    const controller = start('load');
    try {
      const { data, error } = await supabase.rpc('get_shop_presentation_draft', { p_tenant_id: tenantId }).abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      if (error) {
        setMessage(submissionError(error));
        return;
      }
      const draft = parseShopPresentationDraft(data);
      if (!draft) {
        setMessage('Le brouillon reçu ne peut pas être lu.');
        return;
      }
      const nextBaseline = draft.config ?? defaults;
      setSnapshot(draft);
      setBaseline(nextBaseline);
      setForm(retainEdits ? { ...nextBaseline, ...changesBetween(form, baseline) } : nextBaseline);
      if (retainEdits) setMessage('Version relue. Vos modifications sont dans l’éditeur. Vérifiez-les avant de les enregistrer.');
      setConflict(false);
    } catch {
      if (!controller.signal.aborted) setMessage('Le brouillon ne peut pas être chargé. Réessayez dans un instant.');
    } finally {
      finish(controller);
    }
  }

  useEffect(() => {
    void load();
    return () => {
      request.current?.abort();
      request.current = null;
    };
    // L’intégration remonte ce composant avec la clé de l’entreprise.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);

  async function write(action: 'save' | 'publish') {
    if (!snapshot || request.current || conflict) return;
    if (action === 'publish' && (!snapshot.config || dirty || draftIsPublished)) return;
    const config = parseShopPresentation(form);
    if (!config || (form.lowStockThreshold !== undefined && (!Number.isInteger(form.lowStockThreshold) || form.lowStockThreshold < 1 || form.lowStockThreshold > 20))) {
      setMessage('Vérifiez les réglages de présentation avant de poursuivre.');
      return;
    }
    const controller = start(action);
    const params = { p_tenant_id: tenantId, p_expected_version: snapshot.version };
    try {
      const query = action === 'save'
        ? supabase.rpc('save_shop_presentation_draft', { ...params, p_config: config })
        : supabase.rpc('publish_shop_presentation', params);
      const { data, error } = await query.abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      if (error) {
        setConflict(error.code === '40001' || error.message.includes('VERSION_CONFLICT'));
        setMessage(submissionError(error));
        return;
      }
      const draft = parseShopPresentationDraft(data);
      if (!draft?.config) {
        setMessage('La version enregistrée ne peut pas être relue.');
        return;
      }
      setSnapshot(action === 'publish' ? { ...draft, draftIsPublished: true } : draft);
      setBaseline(draft.config);
      setForm(draft.config);
      success(action === 'save' ? 'Brouillon enregistré' : 'Présentation publiée');
    } catch {
      if (!controller.signal.aborted) setMessage('La demande n’a pas abouti. Réessayez dans un instant.');
    } finally {
      finish(controller);
    }
  }

  const displayStatus = dirty
    ? 'Modifications à enregistrer'
    : draftIsPublished
      ? 'Présentation publiée'
      : snapshot?.config
        ? 'Brouillon enregistré'
        : 'Aucun brouillon enregistré';

  return (
    <section aria-labelledby={`${id}-title`} className="min-w-0 space-y-5 border-y border-neutral-200 py-6 dark:border-neutral-700">
      <header className="space-y-1">
        <h2 id={`${id}-title`} className="text-base font-semibold">Présentation de la boutique</h2>
        {snapshot && <p className="text-sm text-neutral-600 dark:text-neutral-300" aria-live="polite">{displayStatus}</p>}
      </header>

      {message && (
        <div role={conflict || !snapshot ? 'alert' : 'status'} className="space-y-2 rounded-md border border-neutral-300 p-3 text-sm dark:border-neutral-600">
          <p>{message}</p>
          {conflict && <button type="button" className={CONTROL} disabled={!!operation} onClick={() => void load(true)}>Relire la version enregistrée</button>}
          {!snapshot && <button type="button" className={CONTROL} disabled={!!operation} onClick={() => void load()}>Réessayer</button>}
        </div>
      )}

      {!snapshot && operation === 'load' && <p role="status" className="text-sm">Chargement du brouillon…</p>}

      {snapshot && (
        <>
          <fieldset disabled={!!operation} className="min-w-0 space-y-5">
            <ChoiceGroup label="Présentation" options={LAYOUTS} value={form.layout} onChange={(layout) => update({ layout })} />
            <ChoiceGroup label="Thème" options={THEMES} value={form.theme} onChange={(theme) => update({ theme })} columns="grid-cols-2 sm:grid-cols-4" />
            <ChoiceGroup label="Mode de couleur" options={MODES} value={form.mode} onChange={(mode) => update({ mode })} columns="grid-cols-3" />

            <details className="min-w-0 border-y border-neutral-200 dark:border-neutral-700">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">Réglages visuels</summary>
              <div className="grid min-w-0 gap-5 pb-5 sm:grid-cols-2">
                <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" className="h-6 w-6 shrink-0" checked={form.readability === true}
                    onChange={(event) => update({ readability: event.target.checked })} />
                  Lisibilité renforcée
                </label>
                <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" className="h-6 w-6 shrink-0" checked={form.themedOrderFlow === true}
                    onChange={(event) => update({ themedOrderFlow: event.target.checked })} />
                  Appliquer le thème aux écrans de commande
                </label>
                <ChoiceGroup label="Densité des produits" options={DENSITIES} value={form.density || 'theme'} onChange={(value) => update({ density: value === 'theme' ? undefined : value })} />
                {form.theme === 'galerie' && (
                  <ChoiceGroup label="Colonnes du catalogue" options={CATALOGUE_COLUMNS} value={form.catalogueColumns ?? 'theme'}
                    columns="grid-cols-2 sm:grid-cols-4" onChange={value => update({ catalogueColumns: value === 'theme' ? undefined : value })} />
                )}
                <ChoiceGroup label="Police" options={FONTS} value={form.font || 'theme'} onChange={(value) => update({ font: value === 'theme' ? undefined : value })} />
                <ChoiceGroup label="Angles" options={RADII} value={form.radius ?? 'theme'} onChange={(value) => update({ radius: value === 'theme' ? undefined : value })} />
                <div className="grid min-w-0 gap-3 min-[380px]:grid-cols-2 sm:col-span-2">
                  <AccentInput label="Accent clair" fallback="#0a0a0a" value={form.accentLight} onChange={(accentLight) => update({ accentLight })} />
                  <AccentInput label="Accent sombre" fallback="#ffffff" value={form.accentDark} onChange={(accentDark) => update({ accentDark })} />
                </div>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.showReferences !== false} onChange={(event) => update({ showReferences: event.target.checked })} />
                  Afficher les références publiques
                </label>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.showStock !== false} onChange={(event) => update({ showStock: event.target.checked })} />
                  Afficher les badges de disponibilité
                </label>
                {form.showStock !== false && (
                  <label className="min-w-0 space-y-1 text-sm">
                    <span>Seuil de stock faible</span>
                    <input type="number" min={1} max={20} step={1} value={form.lowStockThreshold ?? 3} onChange={(event) => update({ lowStockThreshold: Number(event.target.value) })} className={FIELD} />
                  </label>
                )}
              </div>
            </details>

            <details className="min-w-0 border-b border-neutral-200 dark:border-neutral-700">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">Fiche produit</summary>
              <div className="space-y-2 pb-3">
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" className="h-6 w-6 shrink-0" checked={form.adaptProductPhoto === true}
                    onChange={(event) => update({ adaptProductPhoto: event.target.checked })} />
                  Adapter le cadre au format de la photo
                </label>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" className="h-6 w-6 shrink-0" checked={form.productQuantity === true}
                    onChange={event => update({ productQuantity: event.target.checked })} />
                  Afficher le sélecteur de quantité
                </label>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" className="h-6 w-6 shrink-0" checked={form.productThumbnails === true}
                    onChange={event => update({ productThumbnails: event.target.checked })} />
                  Afficher les miniatures des articles avec plusieurs photos
                </label>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" className="h-6 w-6 shrink-0" checked={form.productReassurance === true}
                    onChange={event => update({ productReassurance: event.target.checked })} />
                  Afficher les indications sous le bouton d’achat
                </label>
                {form.productReassurance && (
                  <label className="block space-y-1 text-sm">
                    <span>Texte personnalisé</span>
                    <textarea className={FIELD} value={form.reassuranceText ?? ''} maxLength={180} rows={2}
                      placeholder="Les modes de retrait, livraison et paiement s’affichent automatiquement" onChange={event => update({ reassuranceText: event.target.value })} />
                  </label>
                )}
              </div>
            </details>

            <details className="min-w-0 border-b border-neutral-200 dark:border-neutral-700">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">Pied de page</summary>
              <div className="space-y-3 pb-3">
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" className="h-6 w-6 shrink-0" checked={form.footerBlocks !== undefined}
                    onChange={(event) => update({ footerBlocks: event.target.checked ? [...SHOP_FOOTER_BLOCKS] : undefined })} />
                  Personnaliser les blocs du pied de page
                </label>
                {form.footerBlocks && (
                  <div className="grid gap-x-3 sm:grid-cols-2">
                    {SHOP_FOOTER_BLOCKS.map(block => (
                      <label key={block} className="flex min-h-11 items-center gap-2 text-sm">
                        <input type="checkbox" className="h-6 w-6 shrink-0" checked={form.footerBlocks?.includes(block)}
                          onChange={(event) => update({ footerBlocks: SHOP_FOOTER_BLOCKS.filter(value => value === block
                            ? event.target.checked : form.footerBlocks?.includes(value)) })} />
                        {FOOTER_BLOCK_LABELS[block]}
                      </label>
                    ))}
                    {form.footerBlocks.includes('hours') && (
                      <label className="space-y-1 text-sm sm:col-span-2">
                        <span>Horaires à afficher</span>
                        <textarea className={FIELD} value={form.openingHours ?? ''} maxLength={360} rows={3}
                          onChange={event => update({ openingHours: event.target.value })} />
                      </label>
                    )}
                  </div>
                )}
              </div>
            </details>

            <details className="min-w-0 border-b border-neutral-200 dark:border-neutral-700">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">Couverture</summary>
              <div className="min-w-0 space-y-3 pb-4">
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" className="h-6 w-6 shrink-0" checked={form.cover !== false} onChange={(event) => update({ cover: event.target.checked })} />
                  Afficher la couverture
                </label>
                {form.cover !== false && (
                  <div className="grid min-w-0 gap-3">
                    <label className="flex min-h-11 items-center gap-2 text-sm">
                      <input type="checkbox" className="h-6 w-6 shrink-0" checked={form.coverImage !== false}
                        onChange={event => update({ coverImage: event.target.checked })} />
                      Afficher l’image de couverture
                    </label>
                    {form.coverImage !== false && (
                      <>
                        <ChoiceGroup label="Hauteur de couverture" options={COVER_HEIGHTS} value={form.coverHeight ?? 'theme'}
                          columns="grid-cols-2 sm:grid-cols-4" onChange={value => update({ coverHeight: value === 'theme' ? undefined : value })} />
                        <fieldset className="grid min-w-0 gap-2 sm:grid-cols-2">
                          <legend className="mb-2 text-sm font-semibold">Point focal</legend>
                          <label className="flex min-w-0 flex-col text-sm">
                            <span>Horizontal · {form.coverFocusX ?? settings.cover_focal_x ?? 50} %</span>
                            <input type="range" className="min-h-11 w-full accent-neutral-900 dark:accent-white" min={0} max={100}
                              value={form.coverFocusX ?? settings.cover_focal_x ?? 50}
                              onChange={event => update({ coverFocusX: Number(event.target.value) })} />
                          </label>
                          <label className="flex min-w-0 flex-col text-sm">
                            <span>Vertical · {form.coverFocusY ?? settings.cover_focal_y ?? 50} %</span>
                            <input type="range" className="min-h-11 w-full accent-neutral-900 dark:accent-white" min={0} max={100}
                              value={form.coverFocusY ?? settings.cover_focal_y ?? 50}
                              onChange={event => update({ coverFocusY: Number(event.target.value) })} />
                          </label>
                        </fieldset>
                      </>
                    )}
                    <label className="min-w-0 space-y-1 text-sm"><span>Titre</span><input value={form.coverTitle ?? settings.hero_title ?? ''} maxLength={160} onChange={(event) => update({ coverTitle: event.target.value })} className={FIELD} /></label>
                    <label className="min-w-0 space-y-1 text-sm"><span>Sous-titre</span><textarea value={form.coverSubtitle ?? settings.hero_subtitle ?? ''} maxLength={400} rows={2} onChange={(event) => update({ coverSubtitle: event.target.value })} className={FIELD} /></label>
                    <label className="min-w-0 space-y-1 text-sm"><span>Libellé du bouton</span><input value={form.coverCtaLabel ?? settings.hero_cta_label ?? ''} placeholder="Voir le catalogue" maxLength={80} onChange={(event) => update({ coverCtaLabel: event.target.value })} className={FIELD} /></label>
                  </div>
                )}
              </div>
            </details>
          </fieldset>

          <PreviewCanvas form={form} settings={settings} tenantName={tenantName} tenantLogo={tenantLogo} />
          <div className="grid min-w-0 gap-2 sm:flex sm:flex-wrap sm:justify-end">
            <button type="button" className={CONTROL} disabled={!!operation || conflict || (!dirty && !!snapshot.config)} onClick={() => void write('save')}>
              {operation === 'save' && <IconLoader2 size={16} aria-hidden="true" className="mr-1.5 inline animate-spin" />}
              Enregistrer le brouillon
            </button>
            <button type="button" className={`${CONTROL} border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950`} disabled={!!operation || conflict || dirty || !snapshot.config || !!draftIsPublished} onClick={() => void write('publish')}>
              {operation === 'publish' && <IconLoader2 size={16} aria-hidden="true" className="mr-1.5 inline animate-spin" />}
              Publier la présentation
            </button>
          </div>
        </>
      )}
    </section>
  );
}
