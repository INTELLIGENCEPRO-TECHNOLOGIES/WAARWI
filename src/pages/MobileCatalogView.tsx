import { CheckSquare, ChevronRight, LayoutGrid, List, Square } from 'lucide-react';
import { formatFCFA } from '../lib/format';

export type CatalogView = 'list' | 'cards';

export function MobileCatalogViewSwitch({ view, onChange, iconOnly = false }: { view: CatalogView; onChange: (view: CatalogView) => void; iconOnly?: boolean }) {
  const buttonClassName = iconOnly ? 'btn-icon' : 'btn-secondary article-button';
  return (
    <div role="group" aria-label="Affichage des articles" className={iconOnly ? 'catalog-article-view-switch' : 'catalog-mobile-view'}>
      <button type="button" aria-label="Liste" title={iconOnly ? 'Liste' : undefined} aria-pressed={view === 'list'} onClick={() => onChange('list')} className={buttonClassName}>
        <List size={16} aria-hidden="true" />{!iconOnly && ' Liste'}
      </button>
      <button type="button" aria-label="Cartes" title={iconOnly ? 'Cartes' : undefined} aria-pressed={view === 'cards'} onClick={() => onChange('cards')} className={buttonClassName}>
        <LayoutGrid size={16} aria-hidden="true" />{!iconOnly && ' Cartes'}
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
