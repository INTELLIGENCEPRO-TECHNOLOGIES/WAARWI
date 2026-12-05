import { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';

type DashboardDay = { date: string; value: number | null };
type WeekSnapshot = { key: string; days: DashboardDay[] };

const defaultTimezone = 'Africa/Dakar';

function businessDayFormatter(timezone: string): Intl.DateTimeFormat {
  const components = { year: 'numeric', month: '2-digit', day: '2-digit' } as const;
  try {
    return new Intl.DateTimeFormat('en-CA', { ...components, timeZone: timezone });
  } catch {
    return new Intl.DateTimeFormat('en-CA', { ...components, timeZone: defaultTimezone });
  }
}

function businessDay(formatter: Intl.DateTimeFormat): string {
  const parts = formatter.formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function weekEndingAt(today: string): DashboardDay[] {
  return Array.from({ length: 7 }, (_, index) => {
    // Calendar arithmetic in UTC keeps the date labels independent of daylight saving and local time.
    const date = new Date(`${today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - (6 - index));
    return { date: date.toISOString().slice(0, 10), value: null };
  });
}

export function useDashboardWeek(
  siteId: string | undefined,
  timezone: string | undefined,
  refreshTick: number,
  enabled: boolean,
): { days: DashboardDay[]; loading: boolean; failed: boolean } {
  const formatter = useMemo(() => businessDayFormatter(timezone || defaultTimezone), [timezone]);
  const [, setClock] = useState(0);
  const today = businessDay(formatter);
  const key = enabled && siteId ? JSON.stringify([siteId, formatter.resolvedOptions().timeZone, today, refreshTick]) : null;
  const dates = useMemo(() => weekEndingAt(today), [today]);
  const [snapshot, setSnapshot] = useState<WeekSnapshot | null>(null);
  const snapshotKey = snapshot?.key;
  const current = key && snapshot?.key === key ? snapshot : null;

  useEffect(() => {
    if (!enabled || !siteId) return;
    const timer = window.setInterval(() => {
      if (businessDay(formatter) !== today) setClock(clock => clock + 1);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [enabled, formatter, siteId, today]);

  useEffect(() => {
    if (!key || !siteId || snapshotKey === key) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function loadWeek() {
      let days = dates;
      try {
        const { data, error } = await supabase.rpc('get_site_weekly_revenue', {
          p_site_id: siteId,
          p_to: today,
        }).abortSignal(signal);
        if (!error && Array.isArray(data)) {
          const values = new Map<string, number>();
          for (const { business_date, ca_net } of data) {
            if (typeof ca_net !== 'number' && !(typeof ca_net === 'string' && ca_net.trim())) continue;
            const value = Number(ca_net);
            if (Number.isFinite(value)) values.set(business_date, value);
          }
          days = dates.map(({ date }) => ({ date, value: values.get(date) ?? null }));
        }
      } catch {
        // Missing data remains distinguishable from a day with zero revenue.
      }
      if (key && !signal.aborted) setSnapshot({ key, days });
    }
    void loadWeek();
    return () => controller.abort();
  }, [dates, key, siteId, snapshotKey, today]);

  return {
    days: current?.days ?? dates,
    loading: Boolean(key && !current),
    failed: current?.days.some(day => day.value === null) ?? false,
  };
}
