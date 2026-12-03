import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';

const zoomLevels = [80, 90, 100, 110, 120] as const;
type ZoomLevel = (typeof zoomLevels)[number];
const storageKey = 'waarwi:app-zoom';

const AppZoomContext = createContext({ zoom: 100 as ZoomLevel, setZoom: (_zoom: ZoomLevel) => {} });

export function AppZoomProvider({ children }: { children: ReactNode }) {
  const [zoom, setZoom] = useState<ZoomLevel>(() => {
    try {
      const saved = Number(localStorage.getItem(storageKey));
      return zoomLevels.find(level => level === saved) ?? 100;
    } catch {
      return 100;
    }
  });

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--w-app-scale', String(zoom / 100));
    return () => { root.style.removeProperty('--w-app-scale'); };
  }, [zoom]);

  const changeZoom = (level: ZoomLevel) => {
    setZoom(level);
    try { localStorage.setItem(storageKey, String(level)); } catch { /* The selected level still applies in this tab. */ }
  };

  return <AppZoomContext.Provider value={{ zoom, setZoom: changeZoom }}>{children}</AppZoomContext.Provider>;
}

export function AppZoomControl() {
  const { zoom, setZoom } = useContext(AppZoomContext);
  const index = zoomLevels.indexOf(zoom);
  const previous = zoomLevels[index - 1];
  const next = zoomLevels[index + 1];

  return (
    <div role="group" aria-label="Zoom de l’interface"
      className="waarwi-app-zoom flex flex-wrap items-center justify-between gap-x-2 border-t border-[var(--w-separator)] px-3 py-1.5 text-sm text-[var(--w-text)]">
      <span>Zoom</span>
      <div className="flex items-center gap-1">
        <button type="button" className="waarwi-window-button disabled:opacity-40" disabled={!previous}
          onClick={() => previous && setZoom(previous)} aria-label="Réduire le zoom" title="Réduire le zoom">
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
        <button type="button" className="waarwi-window-button !w-auto px-2 font-medium tabular-nums whitespace-nowrap"
          onClick={() => setZoom(100)} aria-label={`Zoom ${zoom} %. Rétablir à 100 %`} title="Rétablir à 100 %">
          {zoom} %
        </button>
        <button type="button" className="waarwi-window-button disabled:opacity-40" disabled={!next}
          onClick={() => next && setZoom(next)} aria-label="Augmenter le zoom" title="Augmenter le zoom">
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
