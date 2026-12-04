import { useRef, useState } from 'react';
import { IconAlertCircle, IconPhoto, IconUpload } from '@tabler/icons-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { SHOP_THEMES } from '../../lib/shopThemes';
import type { ShopSettings } from '../../lib/shopTypes';
import { supabase } from '../../lib/supabase';
import { ShopPresentationEditor } from './ShopPresentationEditor';

type Props = {
  settings: ShopSettings;
  publishedSettings?: ShopSettings | null;
  categories?: { id: string; name: string }[];
  onSettingsChange: (settings: ShopSettings) => void;
  onLegacySaved: (settings: Partial<ShopSettings>) => void;
};

export function ShopAppearanceSettings(props: Props) {
  const { tenant } = useApp();
  const [published, setPublished] = useState<boolean | null>(null);
  const [editingLive, setEditingLive] = useState(false);
  const showLive = published === false && editingLive;

  return (
    <div className="shop-appearance-menu">
      {published === false && (
        <div className="shop-admin-notice shop-appearance-legacy-notice">
          <IconAlertCircle size={19} aria-hidden />
          <p>{showLive
            ? 'Les changements enregistrés ici s’appliquent à la vitrine actuellement en ligne.'
            : 'La vitrine actuelle reste en ligne jusqu’à la publication de cette nouvelle présentation.'}</p>
          <button type="button" className="shop-admin-action" onClick={() => setEditingLive(!editingLive)}>
            {showLive ? 'Reprendre le brouillon' : 'Modifier la vitrine actuelle'}
          </button>
        </div>
      )}
      {tenant && (
        <div hidden={showLive}>
          <ShopPresentationEditor key={tenant.id} tenantId={tenant.id} tenantName={tenant.name} tenantLogo={tenant.logo_url}
            settings={props.publishedSettings ?? props.settings} categories={props.categories} onPublicationStateChange={setPublished} />
        </div>
      )}
      {showLive && <LegacyShopAppearanceSettings {...props} />}
    </div>
  );
}

function LegacyShopAppearanceSettings({ settings, onSettingsChange, onLegacySaved, publishedSettings }: Props) {
  const { tenant } = useApp();
  const { success, error } = useToast();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function update(patch: Partial<ShopSettings>) {
    onSettingsChange({ ...settings, ...patch });
  }

  const payload = {
    theme: settings.theme,
    cover_image_url: settings.cover_image_url,
    cover_image_alt: settings.cover_image_alt,
    cover_focal_x: settings.cover_focal_x,
    cover_focal_y: settings.cover_focal_y,
    show_references: settings.show_references,
    show_stock: settings.show_stock,
    low_stock_threshold: settings.low_stock_threshold,
    hero_title: settings.hero_title,
    hero_subtitle: settings.hero_subtitle,
    hero_cta_label: settings.hero_cta_label,
  };
  const changed = Object.entries(payload).some(([key, value]) => value !== publishedSettings?.[key as keyof ShopSettings]);

  async function saveAppearance() {
    if (!tenant || saving || uploading) return;
    setSaving(true);
    try {
      const result = await supabase.from('shop_settings').update(payload).eq('tenant_id', tenant.id).select('tenant_id').maybeSingle();
      if (result.error || !result.data) {
        error('Les réglages de la vitrine actuelle n’ont pas pu être enregistrés.');
        return;
      }
      onLegacySaved(payload);
      success('Vitrine actuelle mise à jour.');
    } finally { setSaving(false); }
  }

  async function uploadCover(file: File) {
    if (!tenant || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      error('Choisissez une image JPG, PNG ou WebP de 5 Mo maximum.');
      return;
    }
    setUploading(true);
    const objectUrl = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = objectUrl;
      await image.decode();
      const scale = Math.min(1, 1920 / image.naturalWidth, 1000 / image.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Conversion d’image indisponible.');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', .82));
      if (!blob) throw new Error('Cette image n’a pas pu être convertie.');
      const path = `${tenant.id}/covers/cover-${crypto.randomUUID()}.webp`;
      const bucket = supabase.storage.from('shop-media');
      const result = await bucket.upload(path, blob, { contentType: 'image/webp', cacheControl: '3600', upsert: false });
      if (result.error) throw new Error('Le téléversement de la couverture a échoué.');
      update({ cover_image_url: bucket.getPublicUrl(path).data.publicUrl });
    } catch (cause) {
      error(cause instanceof Error ? cause.message : 'Image de couverture indisponible.');
    } finally {
      URL.revokeObjectURL(objectUrl);
      setUploading(false);
    }
  }

  return (
    <div className="shop-admin-panel shop-appearance-legacy">
      <div className="shop-admin-panel-heading"><h2>Vitrine actuelle</h2></div>
      <fieldset className="shop-admin-fields" disabled={saving || uploading}>
        <div className="shop-admin-full">
          <h3 className="shop-appearance-title">Thème historique</h3>
          <div className="shop-admin-actions">
            {Object.values(SHOP_THEMES).map(theme => (
              <button key={theme.id} type="button" className={'shop-admin-action' + (settings.theme === theme.id ? ' shop-admin-primary' : '')}
                aria-pressed={settings.theme === theme.id} onClick={() => update({ theme: theme.id })}>{theme.label}</button>
            ))}
          </div>
        </div>
        {settings.theme === 'immersive' && (
          <>
            <div className="shop-admin-full shop-legacy-media">
              {settings.cover_image_url ? (
                <img src={settings.cover_image_url} alt={settings.cover_image_alt || ''} style={{ objectPosition: `${settings.cover_focal_x ?? 50}% ${settings.cover_focal_y ?? 50}%` }} />
              ) : <IconPhoto size={28} aria-hidden />}
            </div>
            <div className="shop-admin-full shop-admin-actions">
              <button className="shop-admin-action" type="button" onClick={() => fileRef.current?.click()}>
                <IconUpload size={17} aria-hidden />{uploading ? 'Téléversement…' : 'Choisir la photo de couverture'}
              </button>
              {settings.cover_image_url && <button className="shop-admin-action" type="button" onClick={() => update({ cover_image_url: '' })}>Retirer la photo</button>}
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden
                onChange={event => { const file = event.target.files?.[0]; if (file) void uploadCover(file); event.target.value = ''; }} />
            </div>
            {settings.cover_image_url && <>
              <label className="shop-admin-full">Description de la photo
                <input className="shop-admin-field" value={settings.cover_image_alt || ''} onChange={event => update({ cover_image_alt: event.target.value })} />
              </label>
              <label>Cadrage horizontal
                <input type="range" min={0} max={100} value={settings.cover_focal_x ?? 50} onChange={event => update({ cover_focal_x: Number(event.target.value) })} />
              </label>
              <label>Cadrage vertical
                <input type="range" min={0} max={100} value={settings.cover_focal_y ?? 50} onChange={event => update({ cover_focal_y: Number(event.target.value) })} />
              </label>
            </>}
            <label className="shop-admin-full">Titre de la couverture
              <input className="shop-admin-field" value={settings.hero_title ?? ''} onChange={event => update({ hero_title: event.target.value })} />
            </label>
            <label className="shop-admin-full">Sous-titre
              <input className="shop-admin-field" value={settings.hero_subtitle ?? ''} onChange={event => update({ hero_subtitle: event.target.value })} />
            </label>
            <label className="shop-admin-full">Libellé du bouton
              <input className="shop-admin-field" value={settings.hero_cta_label ?? ''} onChange={event => update({ hero_cta_label: event.target.value })} />
            </label>
          </>
        )}
        <div className="shop-admin-full">
          <h3 className="shop-appearance-title">Informations du catalogue</h3>
          <label className="shop-admin-switch"><input type="checkbox" checked={settings.show_references}
            onChange={event => update({ show_references: event.target.checked })} />Références publiques</label>
          <label className="shop-admin-switch"><input type="checkbox" checked={settings.show_stock}
            onChange={event => update({ show_stock: event.target.checked })} />Badges de disponibilité</label>
        </div>
        {settings.show_stock && (
          <label>Seuil de stock faible · {settings.low_stock_threshold ?? 3}
            <input type="range" min={1} max={20} value={settings.low_stock_threshold ?? 3}
              onChange={event => update({ low_stock_threshold: Number(event.target.value) })} />
          </label>
        )}
      </fieldset>
      <div className="shop-admin-save">
        <button type="button" className="shop-admin-action shop-admin-primary" disabled={saving || uploading || !changed}
          onClick={() => void saveAppearance()}>Enregistrer la vitrine actuelle</button>
      </div>
    </div>
  );
}
