import { Monitor, User, Clock, Layers } from 'lucide-react';
import type { ReactNode } from 'react';
import { registerText } from '../../lib/cashSession';
import type { Site } from '../../lib/types';
import { SearchableSelect, type SelectOption } from '../SearchableSelect';

export type ScopeRegister = { id: string; name: string; code?: string | null; site_id: string | null };
export type ScopeCashier = { id: string; name: string };
export type ScopeSession = {
  id: string; opened_at: string; closed_at: string | null; status: string;
  user_id: string; cashier_name: string; cash_register_id: string | null;
};
export type CashScopeOptions = {
  multi: true; elevated: boolean; user_id: string;
  registers: ScopeRegister[]; cashiers: ScopeCashier[]; sessions: ScopeSession[];
};

export type CashScopeSelection = { registerId: string; userId: string; sessionId: string };
export const EMPTY_SCOPE: CashScopeSelection = { registerId: '', userId: '', sessionId: '' };

export function parseScopeOptions(raw: unknown): CashScopeOptions | null {
  const o = raw as any;
  if (!o || o.multi !== true) return null;
  return {
    multi: true,
    elevated: !!o.elevated,
    user_id: String(o.user_id || ''),
    registers: Array.isArray(o.registers) ? o.registers : [],
    cashiers: Array.isArray(o.cashiers) ? o.cashiers : [],
    sessions: Array.isArray(o.sessions) ? o.sessions : [],
  };
}

export function getScopeRegisterLabels(
  registers: readonly ScopeRegister[],
  sites: readonly Pick<Site, 'id' | 'name' | 'code' | 'is_warehouse'>[],
): ReadonlyMap<string, string> {
  const siteById = new Map(sites.map(site => [site.id, site]));
  const labels = new Map<string, string>();
  const groups = new Map<string, ScopeRegister[]>();

  for (const register of registers) {
    if (labels.has(register.id)) continue;
    const label = registerText(register.code, register.name);
    const key = label.toLocaleLowerCase('fr');
    const group = groups.get(key);
    if (group) group.push(register);
    else groups.set(key, [register]);
    labels.set(register.id, label);
  }

  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const qualified = group.map(register => {
      const site = register.site_id ? siteById.get(register.site_id) : undefined;
      const location = site?.name || 'Site indisponible';
      const label = `${labels.get(register.id)} │ ${site?.is_warehouse ? 'Dépôt ' : ''}${location}`;
      const reference = [site?.code, register.code].filter(Boolean).join(' / ');
      return { register, label, reference };
    });

    for (const entry of qualified) {
      const peers = qualified.filter(other => other.label.toLocaleLowerCase('fr') === entry.label.toLocaleLowerCase('fr'));
      const uniqueReference = entry.reference && peers.filter(other => other.reference === entry.reference).length === 1;
      const label = peers.length === 1
        ? entry.label
        : `${entry.label} │ ${uniqueReference ? entry.reference : entry.register.id.slice(0, 8)}`;
      labels.set(entry.register.id, label);
    }
  }

  return labels;
}

export function sessionLabel(s: ScopeSession, withCashier: boolean) {
  const d = new Date(s.opened_at);
  const when = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ' '
    + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const state = s.closed_at ? '' : ' (ouverte)';
  return withCashier && s.cashier_name ? `${when} │ ${s.cashier_name}${state}` : `${when}${state}`;
}

export function scopeLabel(opts: CashScopeOptions, sel: CashScopeSelection, registerLabels?: ReadonlyMap<string, string>): string {
  const parts: string[] = [];
  const reg = opts.registers.find(r => r.id === sel.registerId);
  if (reg) parts.push(`Caisse : ${registerLabels?.get(reg.id) ?? registerText(reg.code, reg.name)}`);
  else if (!sel.registerId && opts.elevated) parts.push('Toutes les caisses');
  const cashier = opts.cashiers.find(c => c.id === sel.userId);
  if (cashier && opts.elevated) parts.push(`Caissier : ${cashier.name}`);
  const ses = opts.sessions.find(s => s.id === sel.sessionId);
  if (ses) parts.push(`Session : ${sessionLabel(ses, opts.elevated)}`);
  const filtered = !!(sel.registerId || sel.userId || sel.sessionId);
  parts.push(opts.elevated
    ? `Périmètre : ${filtered ? 'filtré' : 'sites supervisés, historique sans caisse attribuée inclus'}`
    : 'Périmètre : mes opérations');
  return parts.join(' │ ');
}

function Field({ icon, label, value, onChange, options, compactLabel, className = '' }: {
  icon: ReactNode;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: SelectOption[];
  compactLabel?: string;
  className?: string;
}) {
  return (
    <div className={`flex min-w-0 max-w-full items-center gap-1.5 ${className}`}>
      <span className="shrink-0 text-[var(--w-text-muted)]" aria-hidden="true">{icon}</span>
      <SearchableSelect ariaLabel={label} value={value} onChange={onChange} options={options}
        selectedLabel={value ? undefined : compactLabel} menuWidth={compactLabel ? 256 : undefined}
        searchable={options.length > 8} clearable={false} wrapLabels className="min-w-0 max-w-60" />
    </div>
  );
}

export function CashScopeFilters({ options, value, onChange, showSession = true, compact = false, siteFilter, registerLabels }: {
  options: CashScopeOptions; value: CashScopeSelection; onChange: (v: CashScopeSelection) => void;
  showSession?: boolean;
  compact?: boolean;
  siteFilter?: ReactNode;
  registerLabels?: ReadonlyMap<string, string>;
}) {
  const sessions = options.sessions.filter(s =>
    (!value.registerId || s.cash_register_id === value.registerId)
    && (!value.userId || s.user_id === value.userId));
  const hasFilter = !!(value.registerId || value.userId || value.sessionId);

  const scopeFields = (
    <>
      <Field label="Caisse" icon={<Monitor className="w-3.5 h-3.5" />} value={value.registerId}
        compactLabel={compact ? 'Caisses' : undefined}
        onChange={v => onChange(v ? { ...value, registerId: v, sessionId: '' } : EMPTY_SCOPE)}
        options={[
          { value: '', label: 'Toutes les caisses' },
          ...options.registers.map(register => ({
            value: register.id,
            label: registerLabels?.get(register.id) ?? registerText(register.code, register.name),
          })),
        ]} />

      {options.elevated && (
        <Field label="Caissier" icon={<User className="w-3.5 h-3.5" />} value={value.userId}
          compactLabel={compact ? 'Caissiers' : undefined}
          onChange={v => onChange({ ...value, userId: v, sessionId: '' })}
          options={[
            { value: '', label: 'Tous les caissiers' },
            ...options.cashiers.map(cashier => ({ value: cashier.id, label: cashier.name || 'Sans nom' })),
          ]} />
      )}
    </>
  );

  return (
    <>
      {compact ? <div className="neo-report-scope-fields">{siteFilter}{scopeFields}</div> : scopeFields}
      {showSession && (
        <Field className={compact ? 'neo-report-session' : ''} label="Session de caisse" icon={<Clock className="w-3.5 h-3.5" />} value={value.sessionId}
          onChange={v => onChange({ ...value, sessionId: v })}
          options={[
            { value: '', label: 'Toutes les sessions' },
            ...sessions.map(session => ({ value: session.id, label: sessionLabel(session, options.elevated) })),
          ]} />
      )}

      {hasFilter && (
        <button
          onClick={() => onChange(EMPTY_SCOPE)}
          title={options.elevated ? 'Rapport consolidé de toutes les caisses autorisées' : 'Toutes mes caisses'}
          className="neo-report-filter-reset inline-flex items-center gap-1 text-[12px] font-semibold text-neutral-600 hover:text-neutral-900 transition-colors"
        >
          <Layers className="w-3.5 h-3.5" aria-hidden="true" /> {compact ? 'Réinitialiser' : 'Toutes les caisses'}
        </button>
      )}
    </>
  );
}
