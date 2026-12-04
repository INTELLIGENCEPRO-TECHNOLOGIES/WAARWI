import { useId, useState, type FormEvent } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { Modal } from '../Modal';

export function ShopShareDialog({ shopUrl, onClose }: { shopUrl: string; onClose: () => void }) {
  const [phone, setPhone] = useState('');
  const [copyStatus, setCopyStatus] = useState<'ready' | 'copied' | 'failed'>('ready');
  const phoneId = useId();
  const phoneDigits = phone.replace(/\D/g, '');

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shopUrl);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('failed');
    }
  };

  const sendWhatsApp = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!phoneDigits) return;
    const text = encodeURIComponent(`Bonjour ! Voici le lien de notre boutique en ligne : ${shopUrl}`);
    window.open(`https://wa.me/${phoneDigits}?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const flatAction = 'inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--w-text)]';
  const quietAction = `${flatAction} text-[var(--w-text)] hover:bg-[var(--w-hover)]`;

  return (
    <Modal open onClose={onClose} title="Partager la boutique" size="sm" layer="top" focusOnOpen
      panelClassName="![box-shadow:none]"
      footer={(
        <a href={shopUrl} target="_blank" rel="noopener noreferrer" className={quietAction}>
          Ouvrir la boutique <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      )}>
      <p className="text-sm font-medium">Lien de la boutique</p>
      <div className="mt-1 flex items-center gap-2">
        <p className="min-w-0 flex-1 select-text break-all text-sm text-[var(--w-text-sec)]">{shopUrl}</p>
        <button type="button" onClick={copyLink} className={quietAction}>
          {copyStatus === 'copied'
            ? <Check className="h-4 w-4" aria-hidden="true" />
            : <Copy className="h-4 w-4" aria-hidden="true" />}
          {copyStatus === 'copied' ? 'Copié' : 'Copier'}
        </button>
      </div>
      <div role="status" className={copyStatus === 'failed' ? 'mt-1 text-sm text-[var(--w-error)]' : 'sr-only'}>
        {copyStatus === 'copied' && 'Lien copié.'}
        {copyStatus === 'failed' && 'Impossible de copier le lien. Vous pouvez sélectionner le texte pour le copier.'}
      </div>

      <form className="mt-3 border-t border-[var(--w-separator)] pt-3" onSubmit={sendWhatsApp}>
        <label htmlFor={phoneId} className="text-sm font-medium">Numéro WhatsApp</label>
        <div className="mt-1.5 flex items-center gap-2">
          <input id={phoneId} type="tel" autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)}
            placeholder="+221 77 123 45 67"
            className="min-h-11 min-w-0 flex-1 rounded-md border border-[var(--w-separator)] bg-transparent px-2.5 text-base text-[var(--w-text)] placeholder:text-[var(--w-text-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--w-text)] sm:text-sm" />
          <button type="submit" disabled={!phoneDigits}
            className={`${flatAction} bg-[var(--w-accent)] text-[var(--w-accent-text)] hover:bg-[var(--w-accent-hover)] disabled:opacity-50`}>
            Envoyer
          </button>
        </div>
      </form>
    </Modal>
  );
}
