import { CheckSquare, ChevronRight, LayoutGrid, List, Square } from 'lucide-react';
import { formatFCFA } from '../lib/format';

export type CatalogView = 'list' | 'cards';

export function MobileCatalogViewSwitch({ view, onChange }: { view: CatalogView; onChange: (view: CatalogView) => void }) {
  return (
    <div role="group" aria-label="Affichage des articles" className="catalog-article-view-switch">
      <button type="button" aria-label="Liste" title="Liste" aria-pressed={view === 'list'} onClick={() => onChange('list')} className="btn-icon">
        <List size={16} aria-hidden="true" />
      </button>
      <button type="button" aria-label="Cartes" title="Cartes" aria-pressed={view === 'cards'} onClick={() => onChange('cards')} className="btn-icon">
        <LayoutGrid size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

export function MobileCatalogProduct({ name, price, status, view, selected, onClick }: {
  name: string;
  price: number;
  status?: string;
  view: CatalogView;
  selected?: boolean;
  onClick: () => void;
}) {
  const detail = status ?? (view === 'cards' && selected ? 'Sélectionné' : undefined);
  const Icon = selected === undefined ? ChevronRight : selected ? CheckSquare : Square;
  return (
    <button type="button" className="catalog-mobile-product" onClick={onClick}
      aria-pressed={selected} aria-haspopup={selected === undefined ? 'dialog' : undefined}>
      <span className="catalog-mobile-name">
        <strong>{name}</strong>
        {detail && <small>{detail}</small>}
      </span>
      <strong className="num article-money catalog-mobile-price">{formatFCFA(price)}</strong>
      {view === 'list' && <Icon size={16} className="catalog-mobile-product-icon" aria-hidden="true" />}
    </button>
  );
}
