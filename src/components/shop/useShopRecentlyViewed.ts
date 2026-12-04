import { useCallback, useEffect, useRef, useState } from 'react';
import { SHOP_ARTICLE_ID } from '../../lib/shopRoutes';
import type { ShopArticle } from '../../lib/shopTypes';

const LIMIT = 4;
const EMPTY_IDS: string[] = [];
const EMPTY_ARTICLES: ShopArticle[] = [];

type History = { key: string; ids: string[] };
type ResolveArticles = (ids: string[], signal: AbortSignal) => Promise<ShopArticle[]>;

function readHistory(key: string) {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (!Array.isArray(data)) return EMPTY_IDS;
    const ids = data.filter(id => typeof id === 'string' && SHOP_ARTICLE_ID.test(id));
    return [...new Set(ids)].slice(0, LIMIT);
  } catch {
    return undefined;
  }
}

export function useShopRecentlyViewed(slug: string, siteId: string | null, enabled: boolean, visible: boolean, resolve: ResolveArticles) {
  const key = 'waarwi_shop_recently_viewed_' + slug;
  const current = useRef<History>();
  const [history, setHistory] = useState<History>();
  const [resolved, setResolved] = useState<{ key: string; articles: ShopArticle[] }>();

  useEffect(() => {
    if (!enabled) return;
    const next = { key, ids: readHistory(key) ?? EMPTY_IDS };
    current.current = next;
    setHistory(next);
  }, [key, enabled]);

  const remember = useCallback((id: string) => {
    if (!enabled || !SHOP_ARTICLE_ID.test(id)) return;
    const previous = readHistory(key) ?? (current.current?.key === key ? current.current.ids : EMPTY_IDS);
    if (previous[0] === id) return;
    const ids = [id, ...previous.filter(saved => saved !== id)].slice(0, LIMIT);
    try {
      localStorage.setItem(key, JSON.stringify(ids));
    } catch {
      // The current tab can still show its own recent items.
    }
    const next = { key, ids };
    current.current = next;
    setHistory(next);
  }, [key, enabled]);

  const ids = history?.key === key ? history.ids : EMPTY_IDS;
  const lookupKey = enabled && visible && siteId && ids.length ? `${key}:${siteId}:${ids.join(',')}` : null;
  useEffect(() => {
    if (!lookupKey) return;
    const controller = new AbortController();
    void resolve(ids, controller.signal).then(articles => {
      if (controller.signal.aborted) return;
      const byId = new Map(articles.map(article => [article.id, article]));
      setResolved({ key: lookupKey, articles: ids.flatMap(id => byId.get(id) ?? []) });
    }).catch(() => {});
    return () => controller.abort();
  }, [lookupKey, ids, resolve]);

  return { remember, recentArticles: resolved?.key === lookupKey ? resolved.articles : EMPTY_ARTICLES };
}
