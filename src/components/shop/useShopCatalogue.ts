import { useCallback, useEffect, useRef, useState } from 'react';
import { INITIAL_SHOP_QUERY, loadShopCatalogue, type ShopCatalogueQuery } from '../../lib/shopCatalogueApi';

type LoadedCatalogue = Awaited<ReturnType<typeof loadShopCatalogue>> & {
  slug: string;
  query: ShopCatalogueQuery;
  refresh: number;
};

export function useShopCatalogue(slug: string, enabled: boolean, articleId?: string) {
  const [query, setQuery] = useState(INITIAL_SHOP_QUERY);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<LoadedCatalogue | null>(null);
  const [error, setError] = useState<{ slug: string; query: ShopCatalogueQuery; refresh: number } | null>(null);
  const lastLoad = useRef<LoadedCatalogue | null>(null);
  const requestedSearch = useRef('');
  const featuredIds = useRef<{ slug: string; site: string; ids: string[] } | null>(null);

  const changeFilters = useCallback((fields: Partial<Omit<ShopCatalogueQuery, 'page'>>) => {
    setQuery(previous => ({ ...previous, ...fields, page: 1 }));
  }, []);
  const setPage = useCallback((page: number) => setQuery(previous => ({ ...previous, page })), []);
  const retry = useCallback(() => setRefresh(previous => previous + 1), []);

  useEffect(() => {
    if (!enabled) return;
    const previous = lastLoad.current?.slug === slug ? lastLoad.current : null;
    if (previous?.legacy && previous.refresh === refresh) return;

    const controller = new AbortController();
    const delay = previous && requestedSearch.current !== query.search ? 220 : 0;
    const timer = window.setTimeout(async () => {
      requestedSearch.current = query.search;
      try {
        const found = await loadShopCatalogue(slug, query, controller.signal, previous?.legacy === true, articleId);
        if (controller.signal.aborted) return;
        const catalogue = found.catalogue;
        if (catalogue) {
          const home = query.page === 1 && query.sort === 'default' && !query.search.trim() &&
            !query.category && !query.brand && !query.model && !query.available;
          if (featuredIds.current?.slug !== slug || featuredIds.current.site !== catalogue.siteId || home || found.legacy) {
            const ids = catalogue.featuredIds.length ? catalogue.featuredIds
              : home || found.legacy ? catalogue.articles.slice(0, 6).map(article => article.id) : [];
            featuredIds.current = { slug, site: catalogue.siteId, ids };
          }
          catalogue.featuredIds = featuredIds.current.ids;
        }
        const loaded = { ...found, slug, query, refresh };
        lastLoad.current = loaded;
        setResult(loaded);
        setError(null);
      } catch {
        if (!controller.signal.aborted) setError({ slug, query, refresh });
      }
    }, delay);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [enabled, slug, query, refresh, articleId]);

  const current = result?.slug === slug ? result : null;
  const failed = error?.slug === slug && error.query === query && error.refresh === refresh;
  const pending = enabled && !failed && (!current || current.refresh !== refresh || (!current.legacy && current.query !== query));

  return {
    catalogue: current?.catalogue ?? null,
    legacy: current?.legacy ?? false,
    query,
    changeFilters,
    setPage,
    retry,
    loading: pending && !current?.catalogue,
    pending,
    failed,
  };
}
