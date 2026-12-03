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

    void Promise.all(dates.map(async ({ date, value }): Promise<DashboardDay> => {
      try {
        const { data, error } = await supabase.rpc('get_financial_summary', {
          p_site_id: siteId,
          p_from: date,
          p_to: date,
        }).abortSignal(signal);
        const amount = data?.ca_net;
        if (!error && (typeof amount === 'number' || (typeof amount === 'string' && amount.trim()))) {
          const numeric = Number(amount);
          if (Number.isFinite(numeric)) return { date, value: numeric };
        }
      } catch {
        // Keep the day unavailable so a request error cannot appear as zero revenue.
      }
      return { date, value };
    })).then(days => {
      if (!signal.aborted) setSnapshot({ key, days });
    });

    return () => controller.abort();
  }, [dates, key, siteId, snapshotKey]);

  return {
    days: current?.days ?? dates,
    loading: Boolean(key && !current),
    failed: current?.days.some(day => day.value === null) ?? false,
  };
}
