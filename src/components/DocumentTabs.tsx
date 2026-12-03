type Props<Key extends string> = {
  tabs: readonly { key: Key; label: string }[];
  active: Key;
  counts: Partial<Record<Key, number>>;
  onChange: (key: Key) => void;
  className: string;
};

export function DocumentTabs<Key extends string>({ tabs, active, counts, onChange, className }: Props<Key>) {
  return (
    <div className={`neo-tab-strip neo-billing-tabs ${className} items-center gap-1 -mb-3`}>
      {tabs.map(({ key, label }) => (
        <button
          key={key}
          aria-pressed={active === key}
          onClick={() => onChange(key)}
          className={`neo-tab-button shrink-0 inline-flex items-center gap-2 px-3 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
            active === key
              ? 'text-[var(--w-text)] border-[var(--w-text)]'
              : 'text-neutral-500 border-transparent hover:text-neutral-800 hover:border-neutral-200'
          }`}
        >
          <span>{label}</span>
          <span className="num text-xs font-medium text-[var(--w-text-sec)]">{counts[key] ?? 0}</span>
        </button>
      ))}
    </div>
  );
}
