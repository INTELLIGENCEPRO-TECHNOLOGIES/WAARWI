import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type TableHTMLAttributes, type ThHTMLAttributes } from 'react';
import './resizable-table.css';

export type TableColumn = {
  id: string;
  width: number;
  widthFloor?: number;
  minWidth?: number;
  compactHidden?: boolean;
};

type Widths = Record<string, number>;
type Resize = { column: string; width: number };
type HeadingLayout = { width: number; minimum: number; maximum: number };
type TableSpace = { width: number; rem: number; compact: boolean };

const ResizeContext = createContext<{
  headings: Record<string, HeadingLayout>;
  stacked: boolean;
  resize: Resize | null;
  preview: (resize: Resize | null) => void;
  save: (column: string, width?: number) => void;
} | null>(null);

function readWidths(storageKey: string): Widths {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || '{}') as Widths;
    return Object.fromEntries(Object.entries(stored).filter(([, width]) => Number.isFinite(width) && width > 0));
  } catch {
    return {};
  }
}

function fitColumns(columns: TableColumn[], space: TableSpace, primaryColumn: string, saved: Widths, resize: Resize | null) {
  const visible = columns.filter(column => !space.compact || !column.compactHidden).map(column => {
    const preferred = Math.max(column.width * space.rem, column.widthFloor ?? 0);
    const minimum = Math.ceil(column.minWidth ?? preferred);
    return { ...column, preferred, minimum };
  });
  const minimumTotal = visible.reduce((sum, column) => sum + column.minimum, 0);
  const available = space.width - minimumTotal;
  if (available < 0) return { stacked: true, headings: {} };

  const activeId = resize?.column ?? Object.keys(saved).reverse().find(id => visible.some(column => column.id === id));
  const active = visible.find(column => column.id === activeId);
  const activeExtra = active ? Math.min(available, Math.max(0, (resize?.width ?? saved[active.id]) - active.minimum)) : 0;
  const remaining = available - activeExtra;
  const extra = (column: typeof visible[number]) =>
    column.minWidth === undefined ? 0 : Math.max(0, (saved[column.id] ?? column.preferred) - column.minimum);
  const otherExtra = visible.filter(column => column !== active).reduce((sum, column) => sum + extra(column), 0);
  const scale = otherExtra > remaining ? remaining / otherExtra : 1;
  const fillColumn = visible.find(column => column.id === primaryColumn && column !== active)
    ?? visible.find(column => column !== active && column.minWidth !== undefined)
    ?? active;
  const headings = Object.fromEntries(visible.map(column => [column.id, {
    width: column.minimum + (column === active ? activeExtra : extra(column) * scale)
      + (column === fillColumn ? Math.max(0, remaining - otherExtra) : 0),
    minimum: column.minimum,
    maximum: column.minimum + available,
  }]));
  return { stacked: false, headings };
}

export function ResizableTable({ preferenceKey, primaryColumn, columns, className = '', children, ...props }:
  TableHTMLAttributes<HTMLTableElement> & { preferenceKey: string; primaryColumn: string; columns: TableColumn[] }) {
  const storageKey = `waarwi:table-widths:${preferenceKey}`;
  const table = useRef<HTMLTableElement>(null);
  const [widths, setWidths] = useState(() => readWidths(storageKey));
  const [resize, preview] = useState<Resize | null>(null);
  const [space, setSpace] = useState<TableSpace | null>(null);

  useLayoutEffect(() => {
    const element = table.current;
    const viewport = element?.parentElement;
    if (!element || !viewport) return;

    const measure = () => {
      const width = viewport.clientWidth;
      if (width === 0) return;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const compact = getComputedStyle(element).getPropertyValue('--w-resizable-compact').trim() === '1';
      setSpace(previous => previous?.width === width && previous.rem === rem && previous.compact === compact
        ? previous : { width, rem, compact });
    };
    measure();
    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(viewport);
    const zoomObserver = new MutationObserver(measure);
    zoomObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    return () => {
      resizeObserver.disconnect();
      zoomObserver.disconnect();
    };
  }, []);

  const { headings, stacked } = space ? fitColumns(columns, space, primaryColumn, widths, resize) : { headings: {}, stacked: false };

  const save = (column: string, width?: number) => {
    setWidths(previous => {
      const next = { ...previous };
      delete next[column];
      if (width !== undefined) next[column] = width;
      return next;
    });
  };

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(widths)); } catch { /* Storage can be unavailable. */ }
  }, [storageKey, widths]);

  return (
    <ResizeContext.Provider value={{ headings, stacked, resize, preview, save }}>
      <table {...props} role="table" ref={table} data-stacked={stacked || undefined} className={`waarwi-resizable-table ${className}`}>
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
  const canResize = Boolean(label && heading && heading.maximum > heading.minimum && !layout?.stacked);
  const limit = (width: number) => Math.max(heading?.minimum ?? 0, Math.min(heading?.maximum ?? width, Math.round(width)));

  return (
    <th {...props} scope="col" className={`waarwi-table-heading ${className}`} data-col={column}
      data-can-resize={canResize || undefined} style={{ ...style, inlineSize: heading?.width }}>
      {children ?? label}
      {canResize && label && layout && (
        <button type="button" className="waarwi-column-resizer" aria-label={`Redimensionner la colonne ${label}`}
          title="Glisser ou utiliser les flèches. Double-clic pour rétablir la largeur."
          data-resizing={layout.resize?.column === column || undefined}
          onClick={event => event.stopPropagation()}
          onDoubleClick={event => { event.stopPropagation(); layout.save(column); }}
          onPointerDown={event => {
            const cell = event.currentTarget.parentElement;
            if (!cell || !event.isPrimary || event.button !== 0) return;
            gesture.current = { pointer: event.pointerId, x: event.clientX, start: cell.getBoundingClientRect().width, direction: getComputedStyle(cell).direction === 'rtl' ? -1 : 1 };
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
