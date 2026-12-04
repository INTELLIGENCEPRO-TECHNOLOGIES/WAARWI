import { useRef, useState, type ChangeEvent } from 'react';
import { IconArrowDown, IconArrowUp, IconLoader2, IconPhoto, IconPlus, IconTrash } from '@tabler/icons-react';
import { parseShopCoverImageUrl, type ShopCoverSlide } from '../../lib/shopPresentation';
import { supabase } from '../../lib/supabase';
import { SearchableSelect } from '../SearchableSelect';

export type ShopCoverCategory = { id: string; name: string };

type Props = {
  tenantId: string;
  slides: ShopCoverSlide[];
  selectedIndex: number;
  categories?: ShopCoverCategory[];
  legacySlide?: ShopCoverSlide;
  autoplay: boolean;
  onChange: (slides: ShopCoverSlide[]) => void;
  onSelect: (index: number) => void;
  onAutoplayChange: (enabled: boolean) => void;
  onUploadingChange: (uploading: boolean) => void;
};

const MAX_SLIDES = 5;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

async function coverWebp(file: File): Promise<Blob> {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error('Choisissez une image JPEG, PNG ou WebP.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Choisissez une image de 5 Mo maximum.');

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Cette image ne peut pas être lue.'));
      image.src = url;
    });

    const scale = Math.min(1, 1920 / image.naturalWidth, 800 / image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('La conversion d’image est indisponible dans ce navigateur.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
    if (blob?.type !== 'image/webp') throw new Error('L’image n’a pas pu être convertie en WebP.');
    if (blob.size > 2 * 1024 * 1024) throw new Error('L’image convertie dépasse 2 Mo. Choisissez une image plus légère.');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ShopCoverFocus({ x, y, onChange }: {
  x: number;
  y: number;
  onChange: (axis: 'x' | 'y', value: number) => void;
}) {
  return (
    <fieldset className="shop-editor-fieldset">
      <legend>Point focal</legend>
      <div className="shop-editor-pair">
        <label className="shop-editor-label">
          <span>Horizontal · {x} %</span>
          <input type="range" min={0} max={100} value={x} onChange={event => onChange('x', Number(event.target.value))} />
        </label>
        <label className="shop-editor-label">
          <span>Vertical · {y} %</span>
          <input type="range" min={0} max={100} value={y} onChange={event => onChange('y', Number(event.target.value))} />
        </label>
      </div>
    </fieldset>
  );
}

export function ShopCoverCampaignEditor({
  tenantId, slides, selectedIndex, categories = [], legacySlide, autoplay, onChange, onSelect, onAutoplayChange, onUploadingChange,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const replaceIndex = useRef<number | null>(null);
  const uploadingRef = useRef(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const index = Math.min(selectedIndex, slides.length - 1);
  const selected = slides[index];
  const canAdd = slides.length < MAX_SLIDES;
  const canImport = canAdd && legacySlide && !slides.some(slide => slide.imageUrl === legacySlide.imageUrl);
  const categoryOptions = [
    { value: '', label: 'Catalogue complet' },
    ...categories.map(category => ({ value: category.id, label: category.name })),
  ];

  function updateSelected(patch: Partial<ShopCoverSlide>) {
    onChange(slides.map((slide, current) => current === index ? { ...slide, ...patch } : slide));
  }

  function append(slide: ShopCoverSlide) {
    onChange([...slides, slide]);
    onSelect(slides.length);
  }

  function chooseFile(target: number | null) {
    if (uploadingRef.current || (target === null && !canAdd)) return;
    replaceIndex.current = target;
    setError('');
    setAnnouncement('');
    fileRef.current?.click();
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || uploadingRef.current) return;
    const target = replaceIndex.current;
    uploadingRef.current = true;
    setUploading(true);
    onUploadingChange(true);
    try {
      const blob = await coverWebp(file);
      const path = `${tenantId}/covers/cover-${crypto.randomUUID()}.webp`;
      const bucket = supabase.storage.from('shop-media');
      const { error: uploadError } = await bucket.upload(path, blob, {
        contentType: 'image/webp',
        cacheControl: '3600',
        upsert: false,
      });
      if (uploadError) {
        setError('L’image n’a pas pu être téléversée. Réessayez dans un instant.');
        return;
      }
      const { data } = bucket.getPublicUrl(path);
      const imageUrl = parseShopCoverImageUrl(data.publicUrl);
      if (!imageUrl) {
        setError('Le lien de l’image reçue est invalide.');
        return;
      }
      if (target === null) {
        append({ imageUrl, focusX: 50, focusY: 50 });
        setAnnouncement('Campagne ajoutée.');
      } else {
        onChange(slides.map((slide, current) => current === target ? { ...slide, imageUrl } : slide));
        setAnnouncement('Image remplacée.');
      }
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Le téléversement a échoué.');
    } finally {
      uploadingRef.current = false;
      setUploading(false);
      onUploadingChange(false);
    }
  }

  function move(offset: -1 | 1) {
    const next = index + offset;
    if (!selected || next < 0 || next >= slides.length) return;
    const updated = [...slides];
    [updated[index], updated[next]] = [updated[next], updated[index]];
    onChange(updated);
    onSelect(next);
    setAnnouncement(`Campagne déplacée en position ${next + 1}.`);
  }

  function remove() {
    onChange(slides.filter((_, current) => current !== index));
    onSelect(Math.max(0, Math.min(index, slides.length - 2)));
    setAnnouncement('Campagne retirée.');
  }

  const focusX = selected?.focusX ?? 50;
  const focusY = selected?.focusY ?? 50;

  return (
    <div className="shop-editor-section">
      <div className="shop-editor-line">
        <h4>Campagnes</h4>
        <span className="shop-editor-muted">{slides.length} / {MAX_SLIDES}</span>
      </div>
      <fieldset disabled={uploading} className="shop-editor-section min-w-0">
        <div className="shop-editor-actions">
          <button type="button" className="shop-editor-control" onClick={() => chooseFile(null)} disabled={!canAdd}>
            {uploading ? <IconLoader2 size={17} className="animate-spin" aria-hidden="true" /> : <IconPlus size={17} aria-hidden="true" />}
            Ajouter une image
          </button>
          {canImport && <button type="button" className="shop-editor-control" onClick={() => {
            append(legacySlide);
            setError('');
            setAnnouncement('Image historique importée.');
          }}>Importer l’image historique</button>}
        </div>
        {slides.length > 0 && (
          <div className="shop-editor-campaign-list" role="group" aria-label="Sélection de la campagne">
            {slides.map((slide, position) => (
              <button key={position} type="button" className="shop-editor-control" aria-pressed={position === index}
                onClick={() => onSelect(position)}>
                {slide.title?.trim() || `Campagne ${position + 1}`}
              </button>
            ))}
          </div>
        )}
        {selected && (
          <>
            <img src={selected.imageUrl} alt={selected.alt || ''} className="shop-editor-cover-image"
              style={{ objectPosition: `${focusX}% ${focusY}%` }} />
            <div className="shop-editor-actions">
              <button type="button" className="shop-editor-control" onClick={() => chooseFile(index)}>
                <IconPhoto size={17} aria-hidden="true" /> Remplacer l’image
              </button>
              <button type="button" className="shop-editor-control shop-editor-square" aria-label="Monter la campagne"
                title="Monter la campagne" disabled={index === 0} onClick={() => move(-1)}>
                <IconArrowUp size={17} aria-hidden="true" />
              </button>
              <button type="button" className="shop-editor-control shop-editor-square" aria-label="Descendre la campagne"
                title="Descendre la campagne" disabled={index === slides.length - 1} onClick={() => move(1)}>
                <IconArrowDown size={17} aria-hidden="true" />
              </button>
              <button type="button" className="shop-editor-control shop-editor-square" aria-label="Retirer la campagne"
                title="Retirer la campagne" onClick={remove}>
                <IconTrash size={17} aria-hidden="true" />
              </button>
            </div>
            <div className="shop-editor-pair">
              <label className="shop-editor-label">
                <span>Titre</span>
                <input className="shop-editor-input" maxLength={160} value={selected.title ?? ''}
                  onChange={event => updateSelected({ title: event.target.value })} />
              </label>
              <label className="shop-editor-label">
                <span>Sous-titre</span>
                <textarea className="shop-editor-input" maxLength={280} rows={2} value={selected.subtitle ?? ''}
                  onChange={event => updateSelected({ subtitle: event.target.value })} />
              </label>
              <label className="shop-editor-label">
                <span>Texte alternatif</span>
                <input className="shop-editor-input" maxLength={240} value={selected.alt ?? ''}
                  onChange={event => updateSelected({ alt: event.target.value })} />
              </label>
              <label className="shop-editor-label">
                <span>Libellé du bouton</span>
                <input className="shop-editor-input" maxLength={80} value={selected.ctaLabel ?? ''} placeholder="Voir le catalogue"
                  onChange={event => updateSelected({ ctaLabel: event.target.value })} />
              </label>
            </div>
            <SearchableSelect
              label="Destination du bouton"
              className="shop-editor-select"
              options={categoryOptions}
              value={selected.categoryId ?? ''}
              onChange={value => updateSelected({ categoryId: value || undefined })}
              placeholder={selected.categoryId ? 'Catégorie indisponible' : 'Catalogue complet'}
              clearable={false}
              searchable={categories.length > 6}
              wrapLabels
              disabled={uploading}
            />
            <ShopCoverFocus x={focusX} y={focusY}
              onChange={(axis, value) => updateSelected(axis === 'x' ? { focusX: value } : { focusY: value })} />
          </>
        )}
        <label className="shop-editor-check">
          <input type="checkbox" checked={autoplay} disabled={slides.length < 2} onChange={event => onAutoplayChange(event.target.checked)} />
          Défilement automatique
        </label>
      </fieldset>
      <input ref={fileRef} type="file" accept={IMAGE_TYPES.join(',')} hidden onChange={event => void upload(event)} />
      {uploading && <p role="status" className="shop-editor-muted">Téléversement de l’image…</p>}
      {error && <p role="alert" className="shop-editor-error">{error}</p>}
      <p className="sr-only" aria-live="polite">{announcement}</p>
    </div>
  );
}
