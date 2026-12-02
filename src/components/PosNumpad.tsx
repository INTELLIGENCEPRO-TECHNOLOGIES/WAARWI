import { useState } from 'react';
import { Delete } from 'lucide-react';

export type NumpadField = 'qty' | 'price' | 'discount';

export type NumpadTarget = {
  qty: number;
  price: number;
  discount: number;
};

type Props = {
  target: NumpadTarget;
  onCommit: (field: NumpadField, value: number) => void;
  canDiscount?: boolean;
};

const displayNumber = (value: number) => String(value).replace('.', ',');
const keyClass = 'neo-pos-keypad-key flex min-h-8 items-center justify-center font-semibold text-[var(--w-text)]';
const digitKeys = ['1', '2', '3', 'backspace', '4', '5', '6', ',', '7', '8', '9', '0'];

export function PosNumpad({
  target,
  onCommit,
  canDiscount = true,
}: Props) {
  const [mode, setMode] = useState<NumpadField>('qty');
  const [draft, setDraft] = useState<{ field: NumpadField; text: string; value: number } | null>(null);
  const activeField = mode === 'discount' && !canDiscount ? 'qty' : mode;
  const value = target[activeField];
  const buffer = draft?.field === activeField && draft.value === value
    ? draft.text
    : displayNumber(value);

  const apply = (next: string) => {
    const parsed = Number(next.replace(',', '.'));
    if (!Number.isFinite(parsed)) return;
    const amount = Math.max(activeField === 'qty' ? 1 : 0, parsed);
    setDraft({ field: activeField, text: next, value: amount });
    if (amount !== value) onCommit(activeField, amount);
  };

  const pressKey = (key: string) => {
    if (key === ',') {
      if (!buffer.includes(',')) apply(`${buffer || '0'},`);
      return;
    }
    apply(`${buffer === '0' ? '' : buffer}${key}`);
  };

  const switchField = (field: NumpadField) => {
    if (activeField === field) return;
    setDraft(null);
    setMode(field);
  };

  const fieldButton = (field: NumpadField, label: string) => (
    <button
      type="button"
      onClick={() => switchField(field)}
      aria-pressed={activeField === field}
      className={`${keyClass} neo-keypad-field flex-wrap`}
    >
      <span className="text-[10px] font-bold uppercase tracking-wide">{label}</span>
      <span className="text-xs num">{(activeField === field ? buffer : displayNumber(target[field])) || '0'}</span>
    </button>
  );

  return (
    <div role="group" aria-label="Pavé numérique" className="neo-pos-keypad flex flex-col">
      <div className="neo-keypad-fields grid grid-cols-4">
        {fieldButton('qty', 'Qté')}
        {fieldButton('price', 'Prix')}
        {canDiscount && fieldButton('discount', 'Remise')}
        <button type="button" onClick={() => apply('')} aria-label="Effacer la saisie" className={`${keyClass} neo-pos-keypad-clear`}>C</button>
      </div>

      <div className="neo-keypad-digits grid grid-cols-4">
        {digitKeys.map(key => key === 'backspace' ? (
          <button type="button" key={key} onClick={() => apply(buffer.slice(0, -1))} aria-label="Effacer le dernier chiffre" className={keyClass}>
            <Delete aria-hidden="true" className="h-4 w-4" />
          </button>
        ) : (
          <button type="button" key={key} onClick={() => pressKey(key)} aria-label={key === ',' ? 'Virgule décimale' : undefined} className={keyClass}>{key}</button>
        ))}
      </div>

    </div>
  );
}
