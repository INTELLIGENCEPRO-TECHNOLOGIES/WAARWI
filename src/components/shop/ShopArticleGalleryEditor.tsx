import { useEffect, useId, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { isRpcConflict } from '../../lib/rpcConflict';

const MAX_PHOTOS = 5;
const MAX_URL_LENGTH = 2048;
const PHOTO_URL = /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?(?:[/?][^\s<>\\#]*)?$/i;

type Gallery = { state: 'loading' | 'unavailable' | 'error' } | { state: 'ready'; urls: string[] };

function validatedPhotoUrl(input: string) {
  const value = input.trim();
  if (value.length > MAX_URL_LENGTH || !PHOTO_URL.test(value)) return null;
  try {
    const normalized = new URL(value).href;
    return normalized.length <= MAX_URL_LENGTH ? normalized : null;
  } catch {
    return null;
  }
}

export function ShopArticleGalleryEditor({ articleId }: { articleId: string }) {
  const fieldId = useId();
  const [gallery, setGallery] = useState<Gallery>({ state: 'loading' });
  const [revision, setRevision] = useState(0);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [message, setMessage] = useState('');
  const savePending = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const { data, error } = await supabase.rpc('get_shop_article_gallery', { p_article_id: articleId }).abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      if (error?.code === 'PGRST202' || error?.code === '42883') {
        setGallery({ state: 'unavailable' });
      } else if (error || !Array.isArray(data) || !data.every(item => typeof item === 'string')) {
        setGallery({ state: 'error' });
      } else {
        setGallery({ state: 'ready', urls: data });
      }
    }
    void load();
    return () => controller.abort();
  }, [articleId, revision]);

  function reload() {
    setGallery({ state: 'loading' });
    setRevision(value => value + 1);
  }

  function cancel() {
    setDraft(null);
    setErrorMessage('');
    if (conflict) reload();
    setConflict(false);
  }

  async function save() {
    if (gallery.state !== 'ready' || draft === null || conflict || savePending.current) return;
    const urls = draft.filter(url => url.trim()).map(validatedPhotoUrl);

    if (urls.some(url => url === null)) {
      setErrorMessage('Vérifiez les adresses HTTPS de vos photos.');
      return;
    }
    if (new Set(urls).size !== urls.length) {
      setErrorMessage('Chaque photo doit avoir une adresse différente.');
      return;
    }

    setErrorMessage('');
    setMessage('');
    savePending.current = true;
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc('save_shop_article_gallery', {
        p_article_id: articleId,
        p_urls: urls,
        p_expected_urls: gallery.urls,
      });

      if (isRpcConflict(error)) {
        setConflict(true);
        setErrorMessage('Une autre personne a modifié les photos. Annulez pour recharger les adresses enregistrées.');
      } else if (error || !Array.isArray(data) || !data.every(item => typeof item === 'string')) {
        setErrorMessage('Impossible d’enregistrer les photos. Réessayez.');
      } else {
        setGallery({ state: 'ready', urls: data });
        setDraft(null);
        setMessage('Photos enregistrées.');
      }
    } catch {
      setErrorMessage('Impossible d’enregistrer les photos. Réessayez.');
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  }

  if (gallery.state === 'unavailable') return null;

  return (
    <section className="grid min-w-0 gap-3 border-t border-[var(--w-separator)] pt-4" aria-labelledby={fieldId}>
      <div className="space-y-1">
        <h3 id={fieldId} className="text-sm font-semibold">Photos supplémentaires</h3>
        <p className="article-muted">Jusqu’à cinq adresses HTTPS d’images publiques pour les miniatures de la boutique.</p>
      </div>

      {gallery.state === 'loading' && <p className="article-muted" role="status">Chargement des photos…</p>}
      {gallery.state === 'error' && (
        <div className="space-y-2">
          <p className="article-muted" role="alert">Impossible de charger les photos.</p>
          <button type="button" className="btn-secondary article-button" onClick={reload}>Réessayer</button>
        </div>
      )}
      {gallery.state === 'ready' && draft === null && (
        <div className="space-y-2">
          {gallery.urls.length > 0 && <p className="article-muted">{gallery.urls.length} photo{gallery.urls.length > 1 ? 's' : ''}</p>}
          <button type="button" className="btn-secondary article-button" onClick={() => {
            setDraft(gallery.urls.length ? [...gallery.urls] : ['']);
            setMessage('');
          }}>
            {gallery.urls.length ? 'Modifier les photos' : 'Ajouter des photos'}
          </button>
        </div>
      )}
      {draft !== null && (
        <div className="grid min-w-0 gap-3" aria-busy={saving}>
          {draft.map((url, index) => (
            <div key={index} className="space-y-1">
              <label className="label" htmlFor={`${fieldId}-photo-${index}`}>Adresse de la photo {index + 1}</label>
              <div className="flex min-w-0 items-center gap-2">
                <input id={`${fieldId}-photo-${index}`} className="w-input-ul min-h-11 min-w-0 flex-1" type="url"
                  inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://" maxLength={MAX_URL_LENGTH}
                  value={url} disabled={saving} onChange={event => setDraft(draft.map((item, position) => position === index ? event.target.value : item))} />
                <button type="button" className="btn-secondary article-button min-h-11 min-w-11 shrink-0" disabled={saving}
                  aria-label={`Retirer l’adresse de la photo ${index + 1}`} onClick={() => setDraft(draft.filter((_, position) => position !== index))}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
          {draft.length < MAX_PHOTOS && (
            <div><button type="button" className="btn-secondary article-button" disabled={saving} onClick={() => setDraft([...draft, ''])}>
              <Plus size={15} aria-hidden="true" />Ajouter une adresse
            </button></div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary article-button" disabled={saving || conflict} onClick={() => void save()}>
              {saving ? 'Enregistrement…' : 'Enregistrer les photos'}
            </button>
            <button type="button" className="btn-secondary article-button" disabled={saving} onClick={cancel}>Annuler</button>
          </div>
        </div>
      )}
      {errorMessage && <p className="text-sm text-red-700 dark:text-red-300" role="alert">{errorMessage}</p>}
      {message && <p className="article-muted" role="status">{message}</p>}
    </section>
  );
}
