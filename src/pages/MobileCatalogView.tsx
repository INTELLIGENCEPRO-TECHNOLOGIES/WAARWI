import { CheckSquare, ChevronRight, LayoutGrid, List, Package, Square } from 'lucide-react';
import { formatFCFA } from '../lib/format';

export type CatalogView = 'list' | 'cards';

export function MobileCatalogViewSwitch({ view, onChange }: { view: CatalogView; onChange: (view: CatalogView) => void }) {
  return (
    <div role="group" aria-label="Affichage des articles" className="catalog-mobile-view">
      <button type="button" aria-pressed={view === 'list'} onClick={() => onChange('list')} className="btn-secondary article-button">
        <List size={16} aria-hidden="true" /> Liste
      </button>
      <button type="button" aria-pressed={view === 'cards'} onClick={() => onChange('cards')} className="btn-secondary article-button">
        <LayoutGrid size={16} aria-hidden="true" /> Cartes
      </button>
    </div>
  );
}

export function MobileCatalogProduct({ name, price, image, status, view, selected, onClick }: {
  name: string;
  price: number;
  image?: string;
  status?: string;
  view: CatalogView;
  selected?: boolean;
  onClick: () => void;
}) {
  const Icon = selected === undefined ? ChevronRight : selected ? CheckSquare : Square;
  return (
    <button type="button" className="catalog-mobile-product" onClick={onClick}
      aria-pressed={selected} aria-haspopup={selected === undefined ? 'dialog' : undefined}>
      {view === 'cards' && (
        <span className="catalog-mobile-image" aria-hidden="true">
          {image ? <img src={image} alt="" loading="lazy" decoding="async" /> : <Package size={22} />}
        </span>
      )}
      <span className="catalog-mobile-name">
        <strong>{name}</strong>
        {status && <small>{status}</small>}
      </span>
      <strong className="num article-money catalog-mobile-price">{formatFCFA(price)}</strong>
      <Icon size={16} className="catalog-mobile-product-icon" aria-hidden="true" />
    </button>
  );
}
