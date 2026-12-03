import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type TableHTMLAttributes, type ThHTMLAttributes } from 'react';
import './resizable-table.css';

export type TableColumn = {
  id: string;
  width: string;
  minWidth?: number;
  compactHidden?: boolean;
};

type Widths = Record<string, number>;
type Resize = { column: string; width: number };
type HeadingLayout = { width?: string; minWidth: number };
const maxWidth = 1600;

const ResizeContext = createContext<{
  headings: Record<string, HeadingLayout>;
  resize: Resize | null;
  preview: (resize: Resize | null) => void;
  save: (column: string, width?: number) => void;
} | null>(null);

function readWidths(storageKey: string): Widths {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || '{}') as Widths;
    return Object.fromEntries(Object.entries(stored).filter(([, width]) => Number.isFinite(width) && width > 0 && width <= maxWidth));
  } catch {
    return {};
  }
}

export function ResizableTable({ preferenceKey, primaryColumn, columns, className = '', style, children, ...props }:
  TableHTMLAttributes<HTMLTableElement> & { preferenceKey: string; primaryColumn: string; columns: TableColumn[] }) {
  const storageKey = `waarwi:table-widths:${preferenceKey}`;
  const [widths, setWidths] = useState(() => readWidths(storageKey));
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
    setWidths(previous => {
      const next = { ...previous };
      if (width === undefined) delete next[column];
      else next[column] = width;
      return next;
    });
  };

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(widths)); } catch { /* The chosen widths still apply in this view. */ }
  }, [storageKey, widths]);

  return (
    <ResizeContext.Provider value={{ headings, resize, preview, save }}>
      <table {...props} className={`waarwi-resizable-table ${className}`} style={{
        ...style,
        '--w-table-width': `calc(${fullWidths.join(' + ')})`,
        '--w-table-compact-width': `calc(${compactWidths.join(' + ')})`,
        inlineSize: fixedPrimary ? 'var(--w-table-effective-width)' : 'max(100%, var(--w-table-effective-width))',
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
  const canResize = Boolean(label && heading);
  const limit = (width: number) => Math.round(Math.max(heading?.minWidth ?? 64, Math.min(maxWidth, width)));

  return (
    <th {...props} scope="col" className={`waarwi-table-heading ${className}`} data-col={column}
      data-can-resize={canResize || undefined} style={{ ...style, inlineSize: heading?.width }}>
      {children ?? label}
      {label && heading && layout && (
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
