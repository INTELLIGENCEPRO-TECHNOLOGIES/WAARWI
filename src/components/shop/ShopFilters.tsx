import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import { SearchableSelect } from '../SearchableSelect';
import { useBodyScrollLock } from '../modalStack';
import type { Category, ShopCatalogueSort, VehicleBrand, VehicleModel } from '../../lib/shopTypes';

const sortOptions: { value: ShopCatalogueSort; label: string }[] = [
  { value: 'default', label: 'Ordre du catalogue' },
  { value: 'price-asc', label: 'Prix croissant' },
  { value: 'price-desc', label: 'Prix décroissant' },
  { value: 'name', label: 'Nom du produit' },
];

type Props = {
  categories: Category[];
  vehicleBrands: VehicleBrand[];
  vehicleModels: VehicleModel[];
  filterCat: string;
  filterBrand: string;
  filterModel: string;
  filterAvail: boolean;
  sort?: ShopCatalogueSort;
  accessibleDialog?: boolean;
  onCat: (v: string) => void;
  onBrand: (v: string) => void;
  onModel: (v: string) => void;
  onAvail: (v: boolean) => void;
  onSort?: (v: ShopCatalogueSort) => void;
  onClose: () => void;
};

export function ShopFilters({
  categories,
  vehicleBrands,
  vehicleModels,
  filterCat,
  filterBrand,
  filterModel,
  filterAvail,
  sort,
  accessibleDialog = false,
  onCat,
  onBrand,
  onModel,
  onAvail,
  onSort,
  onClose,
}: Props) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const getDialog = () => dialog.current;
  useBodyScrollLock(accessibleDialog);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const opener = document.activeElement;
    element.showModal();
    close.current?.focus();
    return () => {
      if (element.open) element.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [accessibleDialog]);

  useEffect(() => {
    if (accessibleDialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [accessibleDialog, onClose]);

  const roots = categories.filter((c) => !c.parent_id);

  const contents = (
      <div className="shop-filter-panel relative w-full sm:max-w-md bg-white sm:border sm:border-neutral-200 flex flex-col max-h-[88vh] animate-sheet-up sm:animate-slide-up">
        {/* Handle mobile */}
        <div className="pt-3 pb-1 sm:hidden flex justify-center">
          <div className="w-10 h-1 rounded-full bg-neutral-200" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-100">
          <h3 id={titleId} className="text-base font-bold text-neutral-900">{onSort ? 'Filtres et tri' : 'Filtres'}</h3>
          <button
            ref={close}
            onClick={onClose}
            className="min-w-11 min-h-11 p-2 text-neutral-600 hover:text-neutral-900 transition-colors"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {onSort && (
            <fieldset>
              <legend className="text-sm font-semibold text-neutral-800 mb-2">Trier par</legend>
              <div className="grid grid-cols-2 gap-2">
                {sortOptions.map(option => (
                  <button key={option.value} type="button" aria-pressed={sort === option.value} onClick={() => onSort(option.value)}
                    data-shop-sort
                    className={sort === option.value
                      ? 'min-h-11 px-2 py-2 text-sm bg-neutral-900 text-white'
                      : 'min-h-11 px-2 py-2 text-sm border border-neutral-200 text-neutral-800'}>
                    {option.label}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {/* Disponibilite */}
          <section>
            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-3">
              Disponibilité
            </div>
            <button
              onClick={() => onAvail(!filterAvail)}
              aria-pressed={filterAvail}
              className="flex items-center gap-3 min-h-11 py-2 text-sm text-neutral-700"
            >
              <span aria-hidden="true" className={`shop-availability-mark w-5 h-5 border flex items-center justify-center transition-all ${
                filterAvail ? 'bg-neutral-900 border-neutral-900' : 'border-neutral-300'
              }`}>
                {filterAvail && <CheckCircle2 className="w-3 h-3 text-white" />}
              </span>
              <span className={filterAvail ? 'font-bold text-neutral-900' : ''}>En stock uniquement</span>
            </button>
          </section>

          {/* Constructeur */}
          {vehicleBrands.length > 0 && (
            <section>
              <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-3">
                Constructeur
              </div>
              <SearchableSelect ariaLabel="Constructeur" value={filterBrand} onChange={onBrand}
                portalContainer={accessibleDialog ? getDialog : undefined}
                clearable={false} searchable={vehicleBrands.length > 8} wrapLabels
                options={[
                  { value: '', label: 'Tous les constructeurs' },
                  ...vehicleBrands.map(brand => ({ value: brand.id, label: brand.name })),
                ]} />
            </section>
          )}

          {/* Modele */}
          {filterBrand && vehicleModels.length > 0 && (
            <section>
              <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-3">
                Modèle
              </div>
              <SearchableSelect ariaLabel="Modèle" value={filterModel} onChange={onModel}
                portalContainer={accessibleDialog ? getDialog : undefined}
                clearable={false} searchable={vehicleModels.length > 8} wrapLabels
                options={[
                  { value: '', label: 'Tous les modèles' },
                  ...vehicleModels.map(model => ({ value: model.id, label: model.name })),
                ]} />
            </section>
          )}

          {/* Categorie */}
          {roots.length > 0 && (
            <section>
              <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-3">
                Catégorie
              </div>
              <div className="space-y-0.5">
                <button
                  onClick={() => onCat('')}
                  className={`w-full text-left px-3 py-2 text-sm transition-colors ${
                    !filterCat ? 'font-bold text-neutral-900 bg-neutral-50' : 'text-neutral-600 hover:bg-neutral-50'
                  }`}
                >
                  Toutes
                </button>
                {roots.map((root) => {
                  const children = categories.filter(c => c.parent_id === root.id);
                  const sel = filterCat === root.id;
                  return (
                    <div key={root.id}>
                      <button
                        onClick={() => onCat(root.id)}
                        className={`w-full text-left px-3 py-2 text-sm transition-colors ${
                          sel ? 'font-bold text-neutral-900 bg-neutral-50' : 'text-neutral-600 hover:bg-neutral-50'
                        }`}
                      >
                        {root.name}
                      </button>
                      {children.map((child) => {
                        const csel = filterCat === child.id;
                        return (
                          <button
                            key={child.id}
                            onClick={() => onCat(child.id)}
                            className={`w-full text-left pl-7 pr-3 py-2 text-sm transition-colors ${
                              csel ? 'font-bold text-neutral-900 bg-neutral-50' : 'text-neutral-500 hover:bg-neutral-50'
                            }`}
                          >
                            {child.name}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 border-t border-neutral-100 px-5 py-4 safe-bottom">
          <button
            onClick={onClose}
            className="shop-filter-apply w-full h-11 bg-neutral-900 text-white text-sm font-bold hover:bg-neutral-800 active:scale-[0.98] transition-all"
          >
            Voir les résultats
          </button>
        </div>
      </div>
  );

  if (accessibleDialog) return (
    <dialog ref={dialog} className="shop-filter-dialog" aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.currentTarget === event.target) onClose(); }}>
      {contents}
    </dialog>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center animate-fade-in">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      {contents}
    </div>
  );
}
