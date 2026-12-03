import { type ReactNode, useEffect, useRef, useCallback, useReducer } from 'react';
import { Minus, Maximize2, Minimize2, X, LayoutGrid } from 'lucide-react';
import { useWindowManager } from '../context/WindowManagerContext';
import './window-surfaces.css';

type Props = {
  id: string;
  title: string;
  titleDetail?: string;
  icon?: ReactNode;
  children: ReactNode;
  onClose: () => void;
  initialRect?: { x?: number; y?: number; w?: number; h?: number };
  minW?: number;
  minH?: number;
  siteId?: string;
  background?: boolean;
  groupId?: string;
  startMaximized?: boolean;
  contained?: boolean;
  active?: boolean;
  onActivate?: () => void;
  onMinimize?: () => void;
  inline?: boolean;
};

const HEADER_H = 38;
const MIN_W_DEFAULT = 480;
const MIN_H_DEFAULT = 320;

export function DesktopWindow({ id, title, titleDetail, icon, children, onClose, initialRect, minW = MIN_W_DEFAULT, minH = MIN_H_DEFAULT, siteId, background, groupId, startMaximized, contained = false, active = true, onActivate, onMinimize, inline }: Props) {
  const { windows, register, unregister, focus, minimize, setMaximized, updateRect, tileVisibleWindows, getArea } = useWindowManager();
  const win = windows.find(w => w.id === id);

  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const resizing = useRef<string | null>(null);
  const dragStart = useRef({ mx: 0, my: 0, wx: 0, wy: 0, ww: 0, wh: 0 });

  const maximized = win?.maximized ?? false;
  const confined = contained || inline === false;
  const [, recalculateWorkArea] = useReducer(n => n + 1, 0);

  useEffect(() => {
    if (inline) return;
    const area = getArea();
    const width = Math.min(initialRect?.w ?? area.w, area.w);
    const height = Math.min(initialRect?.h ?? area.h, area.h);
    const bounds = initialRect && {
      x: initialRect.x === undefined ? undefined : Math.max(area.x, Math.min(initialRect.x, area.x + area.w - width)),
      y: initialRect.y === undefined ? undefined : Math.max(area.y, Math.min(initialRect.y, area.y + area.h - height)),
      w: initialRect.w === undefined ? undefined : width,
      h: initialRect.h === undefined ? undefined : height,
    };
    register(id, title, bounds, icon, siteId, background, groupId, startMaximized);
    return () => unregister(id);
  }, [id, inline]);

  const clamp = useCallback((rect: { x: number; y: number; w: number; h: number }) => {
    const wa = getArea();
    const maxW = wa.w - 8;
    const maxH = wa.h - 8;
    const w = confined ? Math.min(wa.w, Math.max(Math.min(minW, wa.w), rect.w)) : Math.max(minW, Math.min(rect.w, maxW));
    const h = confined ? Math.min(wa.h, Math.max(Math.min(minH, wa.h), rect.h)) : Math.max(minH, Math.min(rect.h, maxH));
    const x = Math.max(wa.x, Math.min(rect.x, wa.x + wa.w - (confined ? w : Math.min(120, w))));
    const y = Math.max(wa.y, Math.min(rect.y, wa.y + wa.h - (confined ? h : 60)));
    return { w, h, x, y };
  }, [minW, minH, confined, getArea]);

  // Recalculate bounds on viewport / sidebar changes
  useEffect(() => {
    if (inline) return;
    const recalc = () => {
      if (!win) return;
      if (maximized) { recalculateWorkArea(); return; }
      const next=clamp(win.rect);
      if(next.x!==win.rect.x||next.y!==win.rect.y||next.w!==win.rect.w||next.h!==win.rect.h)updateRect(id,next);
    };
    window.addEventListener('resize', recalc);
    const mo = new MutationObserver(recalc);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    const ro=contained&&containerRef.current?.parentElement?new ResizeObserver(recalc):null;
    if(ro&&containerRef.current?.parentElement)ro.observe(containerRef.current.parentElement);
    return () => { window.removeEventListener('resize', recalc); mo.disconnect(); ro?.disconnect(); };
  }, [id, win, maximized, clamp, updateRect, contained, inline]);

  const onPointerDownHeader = useCallback((e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    focus(id);
    if (maximized) return;
    dragging.current = true;
    const r = win?.rect || { x: 0, y: 0, w: 800, h: 600 };
    dragStart.current = { mx: e.clientX, my: e.clientY, wx: r.x, wy: r.y, ww: r.w, wh: r.h };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, [id, focus, win, maximized]);

  const onPointerMoveHeader = useCallback((e: React.PointerEvent) => {
    if (!dragging.current) return;
    const dx = e.clientX - dragStart.current.mx;
    const dy = e.clientY - dragStart.current.my;
    updateRect(id, clamp({
      x: dragStart.current.wx + dx,
      y: dragStart.current.wy + dy,
      w: dragStart.current.ww,
      h: dragStart.current.wh,
    }));
  }, [id, updateRect, clamp]);

  const onPointerUpHeader = useCallback(() => { dragging.current = false; }, []);

  const onResizePointerDown = useCallback((edge: string, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    focus(id);
    if (maximized) return;
    resizing.current = edge;
    const r = win?.rect || { x: 0, y: 0, w: 800, h: 600 };
    dragStart.current = { mx: e.clientX, my: e.clientY, wx: r.x, wy: r.y, ww: r.w, wh: r.h };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, [id, focus, win, maximized]);

  const onResizePointerMove = useCallback((e: React.PointerEvent) => {
    if (!resizing.current) return;
    const dx = e.clientX - dragStart.current.mx;
    const dy = e.clientY - dragStart.current.my;
    const s = dragStart.current;
    const edge = resizing.current;
    let { x, y, w, h } = { x: s.wx, y: s.wy, w: s.ww, h: s.wh };

    if (edge.includes('e')) w = s.ww + dx;
    if (edge.includes('w')) { w = s.ww - dx; x = s.wx + dx; }
    if (edge.includes('s')) h = s.wh + dy;
    if (edge.includes('n')) { h = s.wh - dy; y = s.wy + dy; }

    updateRect(id, clamp({ x, y, w, h }));
  }, [id, updateRect, clamp]);

  const onResizePointerUp = useCallback(() => { resizing.current = null; }, []);

  const toggleMaximize = () => {
    if (maximized && win) updateRect(id, clamp(win.rect));
    setMaximized(id, !maximized);
  };

  if (!win && inline === undefined) return null;

  const { x, y, w, h } = maximized || !win ? getArea() : win.rect;

  const edgeCls = 'waarwi-window-move absolute z-10';
  const cornerSize = 12;
  const edgeThick = 5;

  return (
    <div
      ref={containerRef}
      role={inline ? undefined : 'region'}
      aria-label={inline ? undefined : title}
      data-active={inline ? undefined : contained ? active : win?.zIndex === Math.max(...windows.filter(w => !w.minimized).map(w => w.zIndex))}
      data-maximized={inline ? undefined : maximized}
      data-management-window={inline === false || undefined}
      className={inline ? (active ? 'contents' : 'hidden') : `waarwi-window-surface waarwi-desktop-window ${contained ? 'absolute acc-work-window' : 'fixed'}`}
      style={inline ? undefined : {
        left: x, top: y, width: w, height: h,
        zIndex: win?.zIndex,
        borderRadius: contained || maximized ? 0 : 8,
        display: !win || win.minimized ? 'none' : undefined,
      }}
      onPointerDown={inline ? undefined : e => {
        if (contained && (e.target as HTMLElement).closest('[data-acc-window-control]')) return;
        focus(id);
        if (!(inline === false && (e.target as HTMLElement).closest('.waarwi-window-bar button'))) onActivate?.();
      }}
    >
      {/* Title bar */}
      {!inline && <div
        className="waarwi-window-bar waarwi-window-move select-none cursor-grab active:cursor-grabbing"
        style={{ height: contained?32:HEADER_H }}
        onPointerDown={onPointerDownHeader}
        onPointerMove={onPointerMoveHeader}
        onPointerUp={onPointerUpHeader} onPointerCancel={onPointerUpHeader} onLostPointerCapture={onPointerUpHeader}
        onDoubleClick={e => { if (!(e.target as HTMLElement).closest('button')) toggleMaximize(); }}
      >
        {icon && <span className="text-[var(--w-text-muted)] flex-shrink-0 [&>svg]:w-4 [&>svg]:h-4">{icon}</span>}
        {titleDetail ? (
          <div className="waarwi-window-caption">
            <span className="waarwi-window-title" title={title}>{title}</span>
            <span className="waarwi-window-title-detail" title={titleDetail}>{titleDetail}</span>
          </div>
        ) : <span className="waarwi-window-title" title={title}>{title}</span>}
        {!contained && windows.filter(w => !w.minimized).length >= 2 && (
          <button type="button" onClick={tileVisibleWindows} className="waarwi-window-button acc-tile-control" aria-label="Répartir les fenêtres" title="Répartir les fenêtres">
            <LayoutGrid className="w-3.5 h-3.5" />
          </button>
        )}
        <button type="button" data-acc-window-control={contained?true:undefined} onClick={() => onMinimize?onMinimize():minimize(id)} className="waarwi-window-button" aria-label="Réduire" title="Réduire">
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button type="button" data-acc-window-control={contained?true:undefined} onClick={toggleMaximize} className="waarwi-window-button" aria-label={maximized ? 'Restaurer' : 'Agrandir'} title={maximized ? 'Restaurer' : 'Agrandir'}>
          {maximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
        <button type="button" data-acc-window-control={contained?true:undefined} onClick={onClose} className="waarwi-window-button" aria-label="Fermer" title="Fermer">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>}

      {/* Content */}
      <div className={inline ? 'contents' : 'flex-1 min-h-0 min-w-0 overflow-hidden'}>{children}</div>

      {/* Resize edges (hidden when maximized) */}
      {!inline && !maximized && <>
        <div className={`${edgeCls} top-0 cursor-n-resize`} style={{ height: edgeThick, left: cornerSize, right: cornerSize }}
          onPointerDown={e => onResizePointerDown('n', e)} onPointerMove={onResizePointerMove} onPointerUp={onResizePointerUp} onPointerCancel={onResizePointerUp} onLostPointerCapture={onResizePointerUp} />
        <div className={`${edgeCls} bottom-0 cursor-s-resize`} style={{ height: edgeThick, left: cornerSize, right: cornerSize }}
          onPointerDown={e => onResizePointerDown('s', e)} onPointerMove={onResizePointerMove} onPointerUp={onResizePointerUp} onPointerCancel={onResizePointerUp} onLostPointerCapture={onResizePointerUp} />
        <div className={`${edgeCls} left-0 cursor-w-resize`} style={{ width: edgeThick, top: cornerSize, bottom: cornerSize }}
          onPointerDown={e => onResizePointerDown('w', e)} onPointerMove={onResizePointerMove} onPointerUp={onResizePointerUp} onPointerCancel={onResizePointerUp} onLostPointerCapture={onResizePointerUp} />
        <div className={`${edgeCls} right-0 cursor-e-resize`} style={{ width: edgeThick, top: cornerSize, bottom: cornerSize }}
          onPointerDown={e => onResizePointerDown('e', e)} onPointerMove={onResizePointerMove} onPointerUp={onResizePointerUp} onPointerCancel={onResizePointerUp} onLostPointerCapture={onResizePointerUp} />
        {/* Corners */}
        <div className={`${edgeCls} top-0 left-0 cursor-nw-resize`} style={{ width: cornerSize, height: cornerSize }}
          onPointerDown={e => onResizePointerDown('nw', e)} onPointerMove={onResizePointerMove} onPointerUp={onResizePointerUp} onPointerCancel={onResizePointerUp} onLostPointerCapture={onResizePointerUp} />
        <div className={`${edgeCls} top-0 right-0 cursor-ne-resize`} style={{ width: cornerSize, height: cornerSize }}
          onPointerDown={e => onResizePointerDown('ne', e)} onPointerMove={onResizePointerMove} onPointerUp={onResizePointerUp} onPointerCancel={onResizePointerUp} onLostPointerCapture={onResizePointerUp} />
        <div className={`${edgeCls} bottom-0 left-0 cursor-sw-resize`} style={{ width: cornerSize, height: cornerSize }}
          onPointerDown={e => onResizePointerDown('sw', e)} onPointerMove={onResizePointerMove} onPointerUp={onResizePointerUp} onPointerCancel={onResizePointerUp} onLostPointerCapture={onResizePointerUp} />
        <div className={`${edgeCls} bottom-0 right-0 cursor-se-resize`} style={{ width: cornerSize, height: cornerSize }}
          onPointerDown={e => onResizePointerDown('se', e)} onPointerMove={onResizePointerMove} onPointerUp={onResizePointerUp} onPointerCancel={onResizePointerUp} onLostPointerCapture={onResizePointerUp} />
      </>}
    </div>
  );
}

export function WindowTaskbar({ onBeforeRestore, activeSiteId, excludeManagement }: { onBeforeRestore?: (id: string) => void; activeSiteId?: string; excludeManagement?: boolean } = {}) {
  const { windows, restore, focus } = useWindowManager();

  // Groups whose parent (a non-minimized window with id === groupId + '-page') is currently visible
  // are hidden from the global taskbar; those children live in the parent window's internal strip.
  const hiddenGroups = new Set<string>();
  for (const w of windows) {
    if (!w.groupId) continue;
    const parentId = `${w.groupId}-page`;
    const parent = windows.find(p => p.id === parentId);
    if (parent && !parent.minimized) hiddenGroups.add(w.groupId);
  }

  const minimized = windows.filter(w => {
    if (!w.minimized) return false;
    if (excludeManagement && w.groupId === 'management') return false;
    if (w.groupId && hiddenGroups.has(w.groupId)) return false;
    if (activeSiteId && w.siteId && w.siteId !== activeSiteId) return false;
    return true;
  });
  if (minimized.length === 0) return null;

  return (
    <nav aria-label="Fenêtres réduites" className="waarwi-window-taskbar fixed inset-x-0 bottom-0 z-[9999] h-10">
      {minimized.map(w => (
        <button
          key={w.id}
          type="button"
          title={w.title}
          onClick={() => { onBeforeRestore?.(w.id); restore(w.id); focus(w.id); }}
          className="waarwi-window-task"
        >
          {w.icon && <span className="[&>svg]:w-3.5 [&>svg]:h-3.5 text-[var(--w-text-muted)]">{w.icon}</span>}
          <span className="truncate">{w.title}</span>
        </button>
      ))}
    </nav>
  );
}
