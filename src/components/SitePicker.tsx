import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Store } from 'lucide-react';
import type { Site } from '../lib/types';
import './SitePicker.css';

type SiteOptionsProps = {
  sites: Site[];
  activeSiteId?: string;
  defaultSiteId: string | null;
  onSelect: (site: Site) => void;
  onSetDefault: (site: Site) => void;
  compact?: boolean;
};

export function SiteOptions({ sites, activeSiteId, defaultSiteId, onSelect, onSetDefault, compact }: SiteOptionsProps) {
  const headingId = useId();

  const options = (
    <section className="neo-site-options" aria-labelledby={headingId}>
      <div className="neo-site-options-heading">
        <h2 id={headingId}>Point de vente</h2>
        <span>Par défaut</span>
      </div>
      <ul className="neo-site-option-list">
        {sites.map(site => {
          const isActive = activeSiteId === site.id;
          const isDefault = defaultSiteId === site.id;
          return (
            <li key={site.id} className="neo-site-option" data-active={isActive}>
              <button
                type="button"
                className="neo-site-select"
                aria-current={isActive ? 'true' : undefined}
                onClick={() => onSelect(site)}
              >
                {!compact && <Store aria-hidden="true" className="neo-site-icon" />}
                <span className="neo-site-name">
                  {site.name}
                  {isActive && <span className="neo-site-active">Actif</span>}
                </span>
              </button>
              <button
                type="button"
                role="switch"
                className="neo-site-default"
                aria-label={`Point de vente par défaut : ${site.name}`}
                aria-checked={isDefault}
                aria-disabled={isDefault || undefined}
                onClick={() => { if (!isDefault) onSetDefault(site); }}
              >
                <span className="neo-site-switch-track" aria-hidden="true"><span /></span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );

  if (!compact) return options;

  const activeSite = sites.find(site => site.id === activeSiteId);
  return (
    <details className="neo-site-compact">
      <summary aria-label={activeSite ? `Magasin actif : ${activeSite.name}` : 'Choisir un magasin'}>
        <span>{activeSite?.name || 'Choisir un magasin'}</span>
        <ChevronDown aria-hidden="true" />
      </summary>
      {options}
    </details>
  );
}

type DesktopSitePickerProps = Omit<SiteOptionsProps, 'activeSiteId' | 'onSetDefault' | 'compact'> & {
  activeSite: Site | null;
  onSetDefault: (site: Site) => boolean | void;
  dashboard?: boolean;
};

export function DesktopSitePicker({ activeSite, onSelect, onSetDefault, dashboard, ...siteOptions }: DesktopSitePickerProps) {
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const optionId = useId();

  useEffect(() => {
    if (!open) return;
    const handleOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !field.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', handleOutsidePointer);
    return () => document.removeEventListener('pointerdown', handleOutsidePointer);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const siteName = activeSite?.name || 'Magasins';
  return (
    <div
      className="neo-desktop-site-picker"
      ref={field}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (open && event.key === 'Escape') {
          event.stopPropagation();
          close();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={`neo-desktop-site-trigger ${dashboard ? '' : 'neo-shell-header-action'}`}
        title={siteName}
        aria-label={activeSite ? `Magasin actif : ${siteName}` : 'Choisir un magasin'}
        aria-expanded={open}
        aria-controls={open ? optionId : undefined}
        onClick={() => setOpen(value => !value)}
      >
        <Store aria-hidden="true" className="neo-site-icon" />
        <span className={dashboard ? 'dashboard-toolbar-site-name' : undefined}>{siteName}</span>
        <ChevronDown aria-hidden="true" className="neo-desktop-site-chevron" />
      </button>
      {open && (
        <div id={optionId} className={`neo-desktop-site-panel ${dashboard ? 'neo-dashboard-popover' : 'neo-shell-popover'}`}>
          <SiteOptions
            {...siteOptions}
            activeSiteId={activeSite?.id}
            onSelect={site => {
              close();
              if (site.id !== activeSite?.id) onSelect(site);
            }}
            onSetDefault={site => { if (onSetDefault(site)) close(); }}
          />
        </div>
      )}
    </div>
  );
}
