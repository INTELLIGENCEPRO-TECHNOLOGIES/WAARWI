import { useEffect, useState } from 'react';

function readViewport() {
  if (window.matchMedia('(min-width: 1024px)').matches) return 'desktop';
  return window.matchMedia('(min-width: 640px)').matches ? 'tablet' : 'mobile';
}

export type ManagementViewport = ReturnType<typeof readViewport>;

export function useManagementViewport() {
  const [viewport, setViewport] = useState<ManagementViewport>(readViewport);
  useEffect(() => {
    const queries = [window.matchMedia('(min-width: 640px)'), window.matchMedia('(min-width: 1024px)')];
    const sync = () => setViewport(readViewport());
    queries.forEach(query => query.addEventListener('change', sync));
    return () => queries.forEach(query => query.removeEventListener('change', sync));
  }, []);
  return viewport;
}
