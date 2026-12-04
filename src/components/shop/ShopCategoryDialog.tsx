import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { IconCheck, IconSearch, IconX } from '@tabler/icons-react';
import { listShopCategories, normalizeShopSearch } from '../../lib/shopCatalogue';
import type { Category } from '../../lib/shopTypes';
import { useBodyScrollLock } from '../modalStack';
import './shop-category-dialog.css';

type Props = {
  categories: readonly Category[];
  selectedId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
};

export function ShopCategoryDialog({ categories, selectedId, onSelect, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const titleId = useId();
  const searchId = useId();
  const [search, setSearch] = useState('');
  const rows = useMemo(() => listShopCategories(categories), [categories]);
  const selectedName = categories.find(category => category.id === selectedId)?.name;
  const normalized = normalizeShopSearch(search);
  const visibleRows = useMemo(() => {
    if (!normalized) return rows;
    const words = normalized.split(' ');
    return rows.filter(({ category, ancestors }) => {
      const label = normalizeShopSearch(ancestors + ' ' + category.name);
      return words.every(word => label.includes(word));
    });
  }, [normalized, rows]);

  useBodyScrollLock(true);
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    // Open the panel without activating the virtual keyboard on a phone.
    closeRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  const select = (id: string) => {
    onSelect(id);
    onClose();
  };

  const changeSearch = (value: string) => {
    setSearch(value);
    if (listRef.current) listRef.current.scrollTop = 0;
  };

  return (
    <dialog
      ref={dialogRef}
      className="shop-category-dialog"
      aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onKeyDownCapture={event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="shop-category-dialog__panel">
        <div className="shop-category-dialog__header">
          <div>
            <h2 id={titleId}>Catégories</h2>
            {selectedName && <p>Sélection actuelle · {selectedName}</p>}
          </div>
          <button ref={closeRef} type="button" aria-label="Fermer" className="shop-category-dialog__icon" onClick={onClose}>
            <IconX size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="shop-category-dialog__controls">
          <div className="shop-category-dialog__search">
            <label htmlFor={searchId} className="sr-only">Rechercher une catégorie</label>
            <IconSearch size={19} aria-hidden="true" />
            <input
              ref={searchRef}
              id={searchId}
              type="search"
              value={search}
              placeholder="Rechercher une catégorie"
              onChange={event => changeSearch(event.target.value)}
            />
            {search && (
              <button type="button" className="shop-category-dialog__icon" aria-label="Effacer la recherche"
                onClick={() => { changeSearch(''); searchRef.current?.focus(); }}>
                <IconX size={18} aria-hidden="true" />
              </button>
            )}
          </div>

          <button className="shop-category-dialog__row shop-category-dialog__all" type="button"
            aria-pressed={!selectedId} onClick={() => select('')}>
            <span>Tout voir</span>
            {!selectedId && <IconCheck size={20} aria-hidden="true" />}
          </button>
          <p className="shop-category-dialog__count" role="status">
            {visibleRows.length === 0 ? 'Aucune catégorie trouvée' : visibleRows.length + (visibleRows.length === 1 ? ' catégorie' : ' catégories')}
          </p>
        </div>

        <ul ref={listRef} className="shop-category-dialog__list">
          {visibleRows.map(({ category, depth, ancestors }) => {
            const selected = category.id === selectedId;
            return (
              <li key={category.id} className={depth === 0 ? 'shop-category-dialog__section' : undefined}>
                <button
                  className="shop-category-dialog__row"
                  type="button"
                  aria-pressed={selected}
                  style={{ paddingInlineStart: (0.625 + 0.625 * Math.min(depth, 3)) + 'rem' }}
                  onClick={() => select(category.id)}
                >
                  <span>
                    {category.name}
                    {normalized && ancestors && <small>{ancestors}</small>}
                  </span>
                  {selected && <IconCheck size={20} aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </dialog>
  );
}
