import { useEffect, useId, useRef, useState } from 'react';
import { IconDeviceDesktop, IconDeviceMobile, IconLayoutGrid, IconLoader2, IconPhoto, IconSettings, IconTextWrap } from '@tabler/icons-react';
import { useToast } from '../../context/ToastContext';
import {
  DEFAULT_SHOP_PRESENTATION,
  SHOP_FOOTER_BLOCKS,
  parseShopCoverImageUrl,
  parseShopPresentation,
  parseShopPresentationDraft,
  type ShopCoverSlide,
  type ShopPresentation,
  type ShopPresentationDraft,
  type ShopFooterBlock,
} from '../../lib/shopPresentation';
import type { ShopSettings } from '../../lib/shopTypes';
import { supabase } from '../../lib/supabase';
import { isRpcConflict } from '../../lib/rpcConflict';
import { ShopPresentationPreview, type ShopPresentationPreviewScreen } from './ShopPresentationView';
import { ShopCoverCampaignEditor, ShopCoverFocus, type ShopCoverCategory } from './ShopCoverCampaignEditor';
import './shop-presentation-editor.css';

type Props = {
  tenantId: string;
  tenantName: string;
  tenantLogo?: string;
  settings: ShopSettings;
  categories?: ShopCoverCategory[];
  onPublicationStateChange?: (published: boolean) => void;
};

type Operation = 'load' | 'save' | 'publish';

const EDITOR_SECTIONS = [
  { value: 'style', label: 'Style', icon: IconSettings },
  { value: 'cover', label: 'Couverture', icon: IconPhoto },
  { value: 'catalogue', label: 'Catalogue et fiches', icon: IconLayoutGrid },
  { value: 'footer', label: 'Pied de page', icon: IconTextWrap },
] as const;
type EditorSection = (typeof EDITOR_SECTIONS)[number]['value'];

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

const COVER_MODES = [
  { value: 'single', label: 'Image et texte' },
  { value: 'campaigns', label: 'Campagnes' },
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

const CONTROL = 'shop-editor-control';
const FIELD = 'shop-editor-input';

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
      return JSON.stringify(value) !== JSON.stringify(previous);
    }
    return value !== previous;
  }));
}

function submissionError(error: { message: string; code?: string }): string {
  if (isRpcConflict(error) || error.message.includes('VERSION_CONFLICT')) {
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

function PreviewCanvas({ form, settings, tenantName, tenantLogo, previewSlideIndex }: {
  form: ShopPresentation;
  settings: ShopSettings;
  tenantName: string;
  tenantLogo?: string;
  previewSlideIndex?: number;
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
    <section className="shop-editor-preview" aria-label="Aperçu privé">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3>Aperçu privé</h3>
          <p className="shop-editor-muted">Catalogue de démonstration</p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Format de l’aperçu">
          <button type="button" aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')} className={`${CONTROL} inline-flex items-center gap-1.5`}>
            <IconDeviceMobile size={18} aria-hidden="true" /> Mobile
          </button>
          <button type="button" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')} className={`${CONTROL} inline-flex items-center gap-1.5`}>
            <IconDeviceDesktop size={18} aria-hidden="true" /> Ordinateur
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Couleurs de l’aperçu">
        {(['shop', 'light', 'dark'] as const).map((option) => (
          <button type="button" key={option} aria-pressed={mode === option} onClick={() => setMode(option)} className={`${CONTROL}`}>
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
            className={`${CONTROL}`}>{label}</button>
        ))}
      </div>
      <div className="shop-editor-preview-viewport" role="region" aria-label="Faire défiler l’aperçu" tabIndex={0}>
        <div ref={stage} className="relative overflow-hidden" style={{ height: Math.ceil(size.height * scale), minHeight: 96 }} aria-hidden="true">
          <div ref={content} className="absolute top-0" style={{ width, left: Math.max(0, (size.width - width * scale) / 2), transform: `scale(${scale})`, transformOrigin: 'top left' }}>
            <ShopPresentationPreview
              presentation={form}
              previewSlideIndex={previewSlideIndex}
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

export function ShopPresentationEditor({ tenantId, tenantName, tenantLogo, settings, categories, onPublicationStateChange }: Props) {
  const { success } = useToast();
  const id = useId();
  const defaults = initialConfig(settings);
  const [snapshot, setSnapshot] = useState<ShopPresentationDraft | null>(null);
  const [baseline, setBaseline] = useState<ShopPresentation>(defaults);
  const [form, setForm] = useState<ShopPresentation>(defaults);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState(false);
  const [section, setSection] = useState<EditorSection>('style');
  const [previewSlideIndex, setPreviewSlideIndex] = useState(0);
  const [uploading, setUploading] = useState(false);
  const rememberedCampaigns = useRef<{ slides: ShopCoverSlide[]; autoplay?: boolean } | undefined>(undefined);
  const previousSingleImage = useRef<{ visible?: boolean }>();
  const request = useRef<AbortController | null>(null);
  const dirty = Object.keys(changesBetween(form, baseline)).length > 0;
  const draftIsPublished = snapshot?.draftIsPublished === true;
  const publishedRevisionId = snapshot?.publishedRevisionId;

  useEffect(() => {
    if (publishedRevisionId !== undefined) onPublicationStateChange?.(publishedRevisionId !== null);
  }, [onPublicationStateChange, publishedRevisionId]);

  const update = (patch: Partial<ShopPresentation>) => setForm((previous) => ({ ...previous, ...patch }));

  function setCoverMode(mode: 'single' | 'campaigns') {
    if (mode === 'single' && form.coverSlides !== undefined) {
      rememberedCampaigns.current = { slides: form.coverSlides, autoplay: form.coverAutoplay };
      update({ coverSlides: undefined, coverAutoplay: undefined, coverImage: previousSingleImage.current ? previousSingleImage.current.visible : form.coverImage });
    }
    if (mode === 'campaigns' && form.coverSlides === undefined) {
      const remembered = rememberedCampaigns.current;
      previousSingleImage.current = { visible: form.coverImage };
      update({ coverSlides: remembered?.slides ?? [], coverAutoplay: remembered?.autoplay, coverImage: true });
      setPreviewSlideIndex(0);
    }
  }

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
      if (!retainEdits) {
        rememberedCampaigns.current = undefined;
        previousSingleImage.current = undefined;
      }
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
    if (!snapshot || request.current || conflict || uploading) return;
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
        setConflict(isRpcConflict(error) || error.message.includes('VERSION_CONFLICT'));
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
  const legacyImage = parseShopCoverImageUrl(settings.cover_image_url);
  const legacySlide = legacyImage ? {
    imageUrl: legacyImage,
    title: (form.coverTitle ?? settings.hero_title)?.slice(0, 160),
    subtitle: (form.coverSubtitle ?? settings.hero_subtitle)?.slice(0, 280),
    alt: settings.cover_image_alt?.slice(0, 240),
    ctaLabel: (form.coverCtaLabel ?? settings.hero_cta_label)?.slice(0, 80),
    focusX: form.coverFocusX ?? settings.cover_focal_x ?? 50,
    focusY: form.coverFocusY ?? settings.cover_focal_y ?? 50,
  } : undefined;

  return (
    <section aria-labelledby={`${id}-title`} className="shop-editor">
      <header className="shop-editor-header">
        <div>
          <h2 id={`${id}-title`}>Présentation de la boutique</h2>
          <p className="shop-editor-muted">Préparez les changements, puis publiez-les pour vos clients.</p>
        </div>
        {snapshot && <p className="shop-editor-state" role="status">{displayStatus}</p>}
      </header>

      {message && (
        <div role={conflict || !snapshot ? 'alert' : 'status'} className="shop-editor-notice">
          <p>{message}</p>
          {conflict && <button type="button" className={CONTROL} disabled={!!operation} onClick={() => void load(true)}>Relire la version enregistrée</button>}
          {!snapshot && <button type="button" className={CONTROL} disabled={!!operation} onClick={() => void load()}>Réessayer</button>}
        </div>
      )}

      {!snapshot && operation === 'load' && <p role="status" className="shop-editor-muted">Chargement du brouillon…</p>}

      {snapshot && (
        <>
          <div className="shop-editor-workspace">
            <div className="shop-editor-controls">
              <nav className="shop-editor-nav" aria-label="Réglages de la vitrine">
                {EDITOR_SECTIONS.map(({ value, label, icon: Icon }) => (
                  <button type="button" key={value} aria-current={section === value ? 'page' : undefined}
                    aria-controls={`${id}-fields`} disabled={uploading} onClick={() => setSection(value)}>
                    <Icon size={17} aria-hidden="true" />{label}
                  </button>
                ))}
              </nav>
              <fieldset disabled={!!operation} className="shop-editor-fields" id={`${id}-fields`}>
                {section === 'style' && (
                  <>
                    <ChoiceGroup label="Disposition" options={LAYOUTS} value={form.layout} onChange={(layout) => update({ layout })} />
                    <ChoiceGroup label="Thème" options={THEMES} value={form.theme} onChange={(theme) => update({ theme })} />
                    <ChoiceGroup label="Mode de couleur" options={MODES} value={form.mode} onChange={(mode) => update({ mode })} columns="grid-cols-3" />
                    <div className="shop-editor-pair">
                      <ChoiceGroup label="Police" options={FONTS} value={form.font || 'theme'} onChange={value => update({ font: value === 'theme' ? undefined : value })} />
                      <ChoiceGroup label="Angles" options={RADII} value={form.radius ?? 'theme'} onChange={value => update({ radius: value === 'theme' ? undefined : value })} />
                    </div>
                    <div className="shop-editor-pair">
                      <AccentInput label="Accent clair" fallback="#0a0a0a" value={form.accentLight} onChange={accentLight => update({ accentLight })} />
                      <AccentInput label="Accent sombre" fallback="#ffffff" value={form.accentDark} onChange={accentDark => update({ accentDark })} />
                    </div>
                    <div className="shop-editor-section">
                      <label className="shop-editor-check">
                        <input type="checkbox" checked={form.motion !== false} onChange={event => update({ motion: event.target.checked })} />
                        Animer le défilement et les actions
                      </label>
                      <label className="shop-editor-check">
                        <input type="checkbox" checked={form.readability === true} onChange={event => update({ readability: event.target.checked })} />
                        Lisibilité renforcée
                      </label>
                      <label className="shop-editor-check">
                        <input type="checkbox" checked={form.themedOrderFlow === true} onChange={event => update({ themedOrderFlow: event.target.checked })} />
                        Appliquer le thème aux écrans de commande
                      </label>
                    </div>
                  </>
                )}

                {section === 'cover' && (
                  <>
                    <label className="shop-editor-check">
                      <input type="checkbox" checked={form.cover !== false} disabled={uploading}
                        onChange={event => update({ cover: event.target.checked })} />
                      Afficher la couverture
                    </label>
                    {form.cover !== false && (
                      <>
                        <fieldset disabled={uploading} className="shop-editor-section">
                          <ChoiceGroup label="Format de couverture" options={COVER_MODES}
                            value={form.coverSlides === undefined ? 'single' : 'campaigns'} onChange={setCoverMode} />
                          <ChoiceGroup label="Hauteur" options={COVER_HEIGHTS} value={form.coverHeight ?? 'theme'}
                            onChange={value => update({ coverHeight: value === 'theme' ? undefined : value })} />
                        </fieldset>
                        {form.coverSlides !== undefined ? (
                          <ShopCoverCampaignEditor tenantId={tenantId} slides={form.coverSlides} selectedIndex={previewSlideIndex}
                            categories={categories} legacySlide={legacySlide} autoplay={form.coverAutoplay === true}
                            onChange={coverSlides => update({ coverSlides })} onSelect={setPreviewSlideIndex}
                            onAutoplayChange={coverAutoplay => update({ coverAutoplay })} onUploadingChange={setUploading} />
                        ) : (
                          <div className="shop-editor-section">
                            <label className="shop-editor-check">
                              <input type="checkbox" checked={form.coverImage !== false}
                                onChange={event => update({ coverImage: event.target.checked })} />
                              Afficher l’image existante
                            </label>
                            {form.coverImage !== false && legacyImage && (
                              <ShopCoverFocus x={form.coverFocusX ?? settings.cover_focal_x ?? 50} y={form.coverFocusY ?? settings.cover_focal_y ?? 50}
                                onChange={(axis, value) => update(axis === 'x' ? { coverFocusX: value } : { coverFocusY: value })} />
                            )}
                            {form.coverImage !== false && !legacyImage && (
                              <p className="shop-editor-muted">Pour ajouter une nouvelle image, ouvrez le mode Campagnes. Une seule campagne reste fixe.</p>
                            )}
                            <label className="shop-editor-label">
                              <span>Titre</span>
                              <input value={form.coverTitle ?? settings.hero_title ?? ''} maxLength={160}
                                onChange={event => update({ coverTitle: event.target.value })} className={FIELD} />
                            </label>
                            <label className="shop-editor-label">
                              <span>Sous-titre</span>
                              <textarea value={form.coverSubtitle ?? settings.hero_subtitle ?? ''} maxLength={400} rows={2}
                                onChange={event => update({ coverSubtitle: event.target.value })} className={FIELD} />
                            </label>
                            <label className="shop-editor-label">
                              <span>Libellé du bouton</span>
                              <input value={form.coverCtaLabel ?? settings.hero_cta_label ?? ''} placeholder="Voir le catalogue" maxLength={80}
                                onChange={event => update({ coverCtaLabel: event.target.value })} className={FIELD} />
                            </label>
                          </div>
                        )}
                      </>
                    )}
                  </>
                )}

                {section === 'catalogue' && (
                  <>
                    <ChoiceGroup label="Densité des produits" options={DENSITIES} value={form.density || 'theme'}
                      onChange={value => update({ density: value === 'theme' ? undefined : value })} />
                    {form.theme === 'galerie' && (
                      <ChoiceGroup label="Colonnes du catalogue" options={CATALOGUE_COLUMNS} value={form.catalogueColumns ?? 'theme'}
                        onChange={value => update({ catalogueColumns: value === 'theme' ? undefined : value })} />
                    )}
                    <div className="shop-editor-section">
                      <label className="shop-editor-check">
                        <input type="checkbox" checked={form.showReferences ?? settings.show_references ?? true}
                          onChange={event => update({ showReferences: event.target.checked })} />
                        Afficher les références publiques
                      </label>
                      <label className="shop-editor-check">
                        <input type="checkbox" checked={form.showStock ?? settings.show_stock ?? true}
                          onChange={event => update({ showStock: event.target.checked })} />
                        Afficher les badges de disponibilité
                      </label>
                      {(form.showStock ?? settings.show_stock ?? true) && (
                        <label className="shop-editor-label">
                          <span>Seuil de stock faible</span>
                          <input type="number" min={1} max={20} step={1} value={form.lowStockThreshold || ''}
                            placeholder={String(settings.low_stock_threshold ?? 3)}
                            onChange={event => update({ lowStockThreshold: event.target.value ? Number(event.target.value) : undefined })} className={FIELD} />
                        </label>
                      )}
                      <label className="shop-editor-check">
                        <input type="checkbox" checked={form.recentlyViewed === true}
                          onChange={event => update({ recentlyViewed: event.target.checked })} />
                        Afficher les produits récemment consultés
                      </label>
                    </div>
                    <fieldset className="shop-editor-fieldset">
                      <legend>Fiche produit</legend>
                      <label className="shop-editor-check">
                        <input type="checkbox" checked={form.adaptProductPhoto === true}
                          onChange={event => update({ adaptProductPhoto: event.target.checked })} />
                        Adapter le cadre au format de la photo
                      </label>
                      <label className="shop-editor-check">
                        <input type="checkbox" checked={form.productQuantity === true}
                          onChange={event => update({ productQuantity: event.target.checked })} />
                        Afficher le sélecteur de quantité
                      </label>
                      <label className="shop-editor-check">
                        <input type="checkbox" checked={form.productThumbnails === true}
                          onChange={event => update({ productThumbnails: event.target.checked })} />
                        Afficher les miniatures si plusieurs photos sont disponibles
                      </label>
                      <label className="shop-editor-check">
                        <input type="checkbox" checked={form.productReassurance === true}
                          onChange={event => update({ productReassurance: event.target.checked })} />
                        Afficher les indications sous le bouton d’achat
                      </label>
                      {form.productReassurance && (
                        <label className="shop-editor-label">
                          <span>Texte personnalisé</span>
                          <textarea className={FIELD} value={form.reassuranceText ?? ''} maxLength={180} rows={2}
                            placeholder="Les modes de retrait, livraison et paiement s’affichent automatiquement" onChange={event => update({ reassuranceText: event.target.value })} />
                        </label>
                      )}
                    </fieldset>
                  </>
                )}

                {section === 'footer' && (
                  <>
                    <p className="shop-editor-muted">Les coordonnées et les liens des réseaux sociaux se modifient dans Identité.</p>
                    <label className="shop-editor-check">
                      <input type="checkbox" checked={form.footerBlocks !== undefined}
                        onChange={event => update({ footerBlocks: event.target.checked ? [...SHOP_FOOTER_BLOCKS] : undefined })} />
                      Choisir les blocs visibles dans le pied de page
                    </label>
                    {form.footerBlocks && (
                      <div className="shop-editor-section">
                        {SHOP_FOOTER_BLOCKS.map(block => (
                          <label key={block} className="shop-editor-check">
                            <input type="checkbox" checked={form.footerBlocks?.includes(block)}
                              onChange={event => update({ footerBlocks: SHOP_FOOTER_BLOCKS.filter(value => value === block
                                ? event.target.checked : form.footerBlocks?.includes(value)) })} />
                            {FOOTER_BLOCK_LABELS[block]}
                          </label>
                        ))}
                        {form.footerBlocks.includes('hours') && (
                          <label className="shop-editor-label">
                            <span>Horaires à afficher</span>
                            <textarea className={FIELD} value={form.openingHours ?? ''} maxLength={360} rows={3}
                              onChange={event => update({ openingHours: event.target.value })} />
                          </label>
                        )}
                      </div>
                    )}
                  </>
                )}
              </fieldset>
            </div>

            <PreviewCanvas form={form} settings={settings} tenantName={tenantName} tenantLogo={tenantLogo}
              previewSlideIndex={form.coverSlides === undefined ? undefined : Math.min(previewSlideIndex, Math.max(0, form.coverSlides.length - 1))} />
          </div>

          <div className="shop-editor-publish">
            <button type="button" className={CONTROL} disabled={!!operation || uploading || conflict || (!dirty && !!snapshot.config)} onClick={() => void write('save')}>
              {operation === 'save' && <IconLoader2 size={16} aria-hidden="true" className="animate-spin" />}
              Enregistrer le brouillon
            </button>
            <button type="button" className={`${CONTROL} shop-editor-primary`} disabled={!!operation || uploading || conflict || dirty || !snapshot.config || !!draftIsPublished} onClick={() => void write('publish')}>
              {operation === 'publish' && <IconLoader2 size={16} aria-hidden="true" className="animate-spin" />}
              Publier la présentation
            </button>
          </div>
        </>
      )}
    </section>
  );
}
