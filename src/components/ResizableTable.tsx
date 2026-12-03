import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type TableHTMLAttributes, type ThHTMLAttributes } from 'react';
import { useManagementViewport } from '../lib/useManagementViewport';
import './resizable-table.css';

export type TableColumn = {
  id: string;
  width: string;
  minWidth?: number;
  compactHidden?: boolean;
};

type Widths = Record<string, number>;
type Resize = { column: string; width: number };
type HeadingLayout = { width?: string; minWidth: number; maxWidth?: number };
type MeasuredColumn = { id: string; preferred: number; minimum: number; resizable: boolean };
type TableSpace = { width: number; columns: MeasuredColumn[] };
const maxWidth = 1600;

const ResizeContext = createContext<{
  headings: Record<string, HeadingLayout>;
  resize: Resize | null;
  stacked: boolean;
  preview: (resize: Resize | null) => void;
  save: (column: string, width?: number) => void;
} | null>(null);

function readWidths(storageKey: string, limit = maxWidth, fallbackKey?: string): Widths {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? (fallbackKey ? localStorage.getItem(fallbackKey) : null) ?? '{}') as Widths;
    return Object.fromEntries(Object.entries(stored).filter(([, width]) => Number.isFinite(width) && width > 0 && width <= limit));
  } catch {
    return {};
  }
}

function fitColumns(space: TableSpace, primaryColumn: string, saved: Widths, resize: Resize | null) {
  const headings: Record<string, HeadingLayout> = {};
  const totalMinimum = space.columns.reduce((total, column) => total + column.minimum, 0);
  if (space.width < totalMinimum) return { headings, stacked: true };

  let remaining = space.width - totalMinimum;
  const adjustable = space.columns.filter(column => column.resizable);
  const priority = [...Object.keys(saved)].reverse();
  if (resize) priority.unshift(resize.column);
  const active = adjustable.length > 1 ? priority.find(id => adjustable.some(column => column.id === id)) : undefined;
  const unassigned = adjustable.filter(column => column.id !== active);
  const flexible = unassigned.find(column => column.id === primaryColumn) ?? unassigned[0];
  const extras: Widths = {};

  if (active) {
    const column = adjustable.find(column => column.id === active)!;
    const desired = resize?.column === active ? resize.width : saved[active];
    extras[active] = Math.max(0, Math.min(remaining, desired - column.minimum));
    remaining -= extras[active];
  }

  const desiredExtras = unassigned.map(column => ({
    id: column.id,
    width: Math.max(0, (saved[column.id] ?? column.preferred) - column.minimum),
  }));
  const desiredTotal = desiredExtras.reduce((total, column) => total + column.width, 0);
  const ratio = desiredTotal ? Math.min(1, remaining / desiredTotal) : 0;
  desiredExtras.forEach(({ id, width }) => { extras[id] = width * ratio; });
  if (flexible) extras[flexible.id] += remaining - desiredTotal * ratio;

  space.columns.forEach(column => {
    const available = space.width - totalMinimum;
    headings[column.id] = {
      width: `${column.minimum + (extras[column.id] ?? 0)}px`,
      minWidth: column.minimum,
      maxWidth: column.minimum + (adjustable.length > 1 ? available : 0),
    };
  });
  return { headings, stacked: false };
}

export function ResizableTable({ preferenceKey, primaryColumn, columns, className = '', style, children, ...props }:
  TableHTMLAttributes<HTMLTableElement> & { preferenceKey: string; primaryColumn: string; columns: TableColumn[] }) {
  const storageKey = `waarwi:table-widths:${preferenceKey}`;
  const desktopStorageKey = `${storageKey}:desktop`;
  const desktop = useManagementViewport() === 'desktop';
  const tableRef = useRef<HTMLTableElement>(null);
  const [space, setSpace] = useState<TableSpace | null>(null);
  const [widths, setWidths] = useState(() => readWidths(storageKey));
  const [desktopWidths, setDesktopWidths] = useState(() => readWidths(desktopStorageKey, Infinity, storageKey));
  const [resize, preview] = useState<Resize | null>(null);
  const chosenWidth = (column: string) => resize?.column === column ? resize.width : widths[column];
  const fixedPrimary = chosenWidth(primaryColumn) !== undefined;
  const headings: Record<string, HeadingLayout> = {};
  const fullWidths: string[] = [];
  const compactWidths: string[] = [];

  for (const column of columns) {
    const chosen = chosenWidth(column.id);
    const primary = column.id === primaryColumn;
    const minWidth = column.minWidth ?? 64;
    const manualWidth = `${Math.max(chosen ?? minWidth, minWidth)}px`;
    const size = chosen === undefined ? column.width : primary ? `min(${manualWidth}, 100cqi)` : manualWidth;
    headings[column.id] = { width: primary && !fixedPrimary ? undefined : size, minWidth };
    fullWidths.push(size);
    if (!column.compactHidden) compactWidths.push(size);
  }

  const save = (column: string, width?: number) => {
    (desktop ? setDesktopWidths : setWidths)(previous => {
      const next = { ...previous };
      if (desktop || width === undefined) delete next[column];
      if (width !== undefined) next[column] = width;
      return next;
    });
  };

  useEffect(() => {
    if (desktop) return;
    try { localStorage.setItem(storageKey, JSON.stringify(widths)); } catch { /* The chosen widths still apply in this view. */ }
  }, [desktop, storageKey, widths]);
  useEffect(() => {
    if (!desktop) return;
    try { localStorage.setItem(desktopStorageKey, JSON.stringify(desktopWidths)); } catch { /* The chosen widths still apply in this view. */ }
  }, [desktop, desktopStorageKey, desktopWidths]);

  useLayoutEffect(() => {
    const table = tableRef.current;
    const wrapper = table?.parentElement;
    if (!desktop || !table || !wrapper) return;

    // The rulers resolve rem and container units against the same space as the headers.
    const ruler = document.createElement('div');
    ruler.setAttribute('aria-hidden', 'true');
    ruler.style.cssText = 'position:absolute;inline-size:0;block-size:0;overflow:hidden;visibility:hidden;pointer-events:none';
    const probes = columns.map(column => {
      const probe = document.createElement('div');
      probe.style.inlineSize = column.width;
      ruler.append(probe);
      return probe;
    });
    wrapper.append(ruler);
    const measure = () => {
      const cells = new Map(Array.from(table.tHead?.querySelectorAll<HTMLTableCellElement>('th[data-col]') ?? [], cell => [cell.dataset.col, cell]));
      const scale = Math.max(1, parseFloat(getComputedStyle(document.documentElement).fontSize) / 18);
      const measured = columns.flatMap((column, index) => {
        const cell = cells.get(column.id);
        if (!cell || getComputedStyle(cell).display === 'none') return [];
        const preferred = probes[index].offsetWidth;
        const resizable = Boolean(cell.dataset.resizeLabel);
        const minimum = resizable ? Math.ceil((column.minWidth ?? 64) * scale) : preferred;
        return [{ id: column.id, preferred, minimum, resizable }];
      });
      const width = wrapper.clientWidth;
      setSpace(previous => previous?.width === width && previous.columns.length === measured.length
        && previous.columns.every((column, index) => column.id === measured[index].id
          && column.preferred === measured[index].preferred && column.minimum === measured[index].minimum
          && column.resizable === measured[index].resizable)
        ? previous : { width, columns: measured });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(wrapper);
    probes.forEach(probe => observer.observe(probe));
    measure();
    return () => { observer.disconnect(); ruler.remove(); };
  }, [columns, desktop]);

  const fitted = desktop && space ? fitColumns(space, primaryColumn, desktopWidths, resize) : null;
  const stacked = fitted?.stacked ?? false;

  return (
    <ResizeContext.Provider value={{ headings: fitted?.headings ?? headings, resize, stacked, preview, save }}>
      <table {...props} ref={tableRef} data-desktop-table={desktop || undefined} data-desktop-table-stacked={stacked || undefined}
        className={`waarwi-resizable-table ${className}`} style={{
        ...style,
        '--w-table-width': `calc(${fullWidths.join(' + ')})`,
        '--w-table-compact-width': `calc(${compactWidths.join(' + ')})`,
        inlineSize: desktop ? '100%' : fixedPrimary ? 'var(--w-table-effective-width)' : 'max(100%, var(--w-table-effective-width))',
      } as CSSProperties}>
        {children}
      </table>
    </ResizeContext.Provider>
  );
}

type Gesture = { pointer: number; x: number; start: number; direction: number; width?: number };

export function ResizableHeading({ column, label, children, style, className = '', ...props }:
  ThHTMLAttributes<HTMLTableCellElement> & { column: string; label?: string }) {
  const layout = useContext(ResizeContext);
  const gesture = useRef<Gesture | null>(null);
  const heading = layout?.headings[column];
  const canResize = Boolean(label && heading && layout && !layout.stacked && heading.minWidth !== heading.maxWidth);
  const limit = (width: number) => Math.round(Math.max(heading?.minWidth ?? 64, Math.min(heading?.maxWidth ?? maxWidth, width)));

  return (
    <th {...props} scope="col" className={`waarwi-table-heading ${className}`} data-col={column} data-resize-label={label}
      data-can-resize={canResize || undefined} style={{ ...style, inlineSize: heading?.width }}>
      {children ?? label}
      {canResize && layout && (
        <button type="button" className="waarwi-column-resizer" aria-label={`Redimensionner la colonne ${label}`}
          title="Glisser ou utiliser les flèches. Double-clic pour rétablir la largeur."
          data-resizing={layout.resize?.column === column || undefined}
          onClick={event => event.stopPropagation()}
          onDoubleClick={event => { event.stopPropagation(); layout.save(column); }}
          onPointerDown={event => {
            const cell = event.currentTarget.parentElement;
            if (!cell || !event.isPrimary || event.button !== 0) return;
            const start = cell.getBoundingClientRect().width;
            gesture.current = { pointer: event.pointerId, x: event.clientX, start, direction: getComputedStyle(cell).direction === 'rtl' ? -1 : 1 };
            event.currentTarget.focus({ preventScroll: true });
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={event => {
            const drag = gesture.current;
            if (!drag || drag.pointer !== event.pointerId || (drag.width === undefined && Math.abs(event.clientX - drag.x) < 2)) return;
            drag.width = limit(drag.start + drag.direction * (event.clientX - drag.x));
            layout.preview({ column, width: drag.width });
          }}
          onPointerUp={event => {
            const drag = gesture.current;
            if (!drag || drag.pointer !== event.pointerId) return;
            if (drag.width !== undefined) layout.save(column, drag.width);
            gesture.current = null;
            layout.preview(null);
          }}
          onLostPointerCapture={event => {
            if (gesture.current?.pointer !== event.pointerId) return;
            gesture.current = null;
            layout.preview(null);
          }}
          onKeyDown={event => {
            const cell = event.currentTarget.parentElement;
            if (!cell || !['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) return;
            event.preventDefault();
            event.stopPropagation();
            if (event.key === 'Home') { layout.save(column); return; }
            const direction = getComputedStyle(cell).direction === 'rtl' ? -1 : 1;
            const step = event.shiftKey ? 48 : 16;
            layout.save(column, limit(cell.getBoundingClientRect().width + (event.key === 'ArrowRight' ? step : -step) * direction));
          }} />
      )}
    </th>
  );
}
