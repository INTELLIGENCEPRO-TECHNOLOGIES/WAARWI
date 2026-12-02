import { useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import { BookOpen, Download } from './Icons';
import './accounting-guide.css';

const guideHtml = '/guides/guide-comptabilite-waarwi.html';
const guidePdf = '/guides/guide-comptabilite-waarwi.pdf';
const guideTokens = [
  '--w-bg', '--w-text', '--w-text-sec', '--w-separator', '--w-surface-el', '--w-hover',
  '--neo-accent', '--neo-radius', '--neo-shadow-raised', '--neo-shadow-inset',
];

export function AccountingGuide() {
  const { resolved } = useTheme();
  const frame = useRef<HTMLIFrameElement>(null);
  const source = useRef(`${guideHtml}#theme=${resolved}`);

  useEffect(() => {
    const iframe = frame.current;
    if (!iframe) return;

    function syncTheme() {
      const app = document.documentElement;
      const guide = iframe?.contentDocument?.documentElement;
      if (!guide) return;
      const tokens = getComputedStyle(app);
      guide.dataset.theme = resolved;
      for (const token of guideTokens) {
        guide.style.setProperty(token, tokens.getPropertyValue(token));
      }
    }

    syncTheme();
    iframe.addEventListener('load', syncTheme);
    return () => iframe.removeEventListener('load', syncTheme);
  }, [resolved]);

  return (
    <section className="acc-guide">
      <div className="acc-toolbar acc-fixed">
        <a className="btn-secondary" href={guideHtml} target="_blank" rel="noopener">
          <BookOpen size={16} aria-hidden="true" />
          Ouvrir le guide
        </a>
        <a className="btn-primary" href={guidePdf} download>
          <Download size={16} aria-hidden="true" />
          Télécharger le PDF
        </a>
      </div>
      <iframe ref={frame} className="acc-guide-frame" title="Guide d’utilisation de la comptabilité Waarwi" src={source.current} />
    </section>
  );
}
