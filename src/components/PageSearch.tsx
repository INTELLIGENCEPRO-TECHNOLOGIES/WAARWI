import { Search, X } from 'lucide-react';
import type { ComponentPropsWithoutRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useManagementViewport } from '../lib/useManagementViewport';

export function PageSearchInput({ placeholder, 'aria-label': ariaLabel, ...props }: ComponentPropsWithoutRef<'input'>) {
  const { t } = useTranslation();
  const desktop = useManagementViewport() === 'desktop';

  return <input
    {...props}
    aria-label={ariaLabel ?? (desktop && !props['aria-labelledby'] ? placeholder : undefined)}
    placeholder={desktop ? t('common.search') : placeholder}
  />;
}

interface PageSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onFocus?: () => void;
  onBlur?: () => void;
  rightSlot?: React.ReactNode;
}

export function PageSearch({ value, onChange, placeholder = 'Rechercher…', onFocus, onBlur, rightSlot }: PageSearchProps) {
  return (
    <div className="w-page-search flex min-w-0 items-center gap-2 border-b border-[var(--w-separator)] pb-1.5 focus-within:border-[var(--w-text-sec)]">
      <div className="waarwi-desktop-search-frame contents" data-desktop-search>
        <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--w-text-muted)]" />
        <PageSearchInput
          aria-label={placeholder}
          value={value}
          onChange={event => onChange(event.target.value)}
          onFocus={onFocus}
          onBlur={onBlur}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent py-0.5 text-[16px] text-[var(--w-text)] outline-none placeholder:text-[var(--w-text-muted)] sm:text-sm"
        />
        {value && (
          <button type="button" aria-label="Effacer la recherche" title="Effacer la recherche" onClick={() => onChange('')}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-sm text-[var(--w-text-muted)] hover:bg-[var(--w-hover)] hover:text-[var(--w-text)] focus-visible:outline focus-visible:-outline-offset-2">
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        )}
      </div>
      {rightSlot}
    </div>
  );
}
