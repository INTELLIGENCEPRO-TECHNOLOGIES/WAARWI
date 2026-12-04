import { useCallback, useEffect, useRef, useState } from 'react';
import { shopStockLimit as stockLimit, type CartItem, type ShopArticle } from '../../lib/shopTypes';

const PREFIX = 'waarwi_shop_cart_';
const EMPTY_CART: CartItem[] = [];
type CartSnapshot = { key: string; items: CartItem[] };
type CartResolver = (ids: string[], signal: AbortSignal) => Promise<ShopArticle[]>;

function readCart(key: string): CartItem[] {
  try {
    const raw = localStorage.getItem(key);
    const stored: unknown = raw ? JSON.parse(raw) : null;
    if (Array.isArray(stored)) {
      const merged = new Map<string, CartItem>();
      for (const item of stored) {
        const article = item?.article;
        if (typeof article?.id !== 'string' || !article.id || typeof article.name !== 'string') continue;
        const previous = merged.get(article.id)?.qty ?? 0;
        const qty = stockLimit(previous + Math.max(1, stockLimit(Number(item.qty))));
        const price = Number(item.unit_price);
        merged.set(article.id, { article, qty, unit_price: Number.isFinite(price) ? Math.max(0, price) : 0 });
      }
      return [...merged.values()];
    }
  } catch {
    // The cart remains usable when persistence is unavailable.
  }
  return EMPTY_CART;
}

function hasPrice(article: ShopArticle) {
  return Number.isFinite(article.sale_price) && article.sale_price >= 0;
}

function pruneCart(items: CartItem[], catalog: ShopArticle[]): CartItem[] {
  const catalogueById = new Map(catalog.map(article => [article.id, article]));
  const result = new Map<string, CartItem>();

  for (const item of items) {
    const article = item?.article?.id ? catalogueById.get(item.article.id) : undefined;
    if (!article || stockLimit(article.stock_qty) < 1 || !hasPrice(article)) continue;
    const priorQuantity = result.get(article.id)?.qty ?? 0;
    const quantity = Math.max(1, stockLimit(Number(item.qty)));
    const qty = Math.min(priorQuantity + quantity, stockLimit(article.stock_qty));
    result.set(article.id, { article, qty, unit_price: article.sale_price });
  }
  return [...result.values()];
}

export function usePersistentCart(tenantId: string | null, siteId: string | null, resolve: CartResolver | null) {
  const key = tenantId && siteId ? PREFIX + tenantId + '_' + siteId : null;
  const [snapshot, setSnapshot] = useState<CartSnapshot | null>(null);
  const current = useRef<CartSnapshot | null>(null);
  const request = useRef<AbortController | null>(null);

  const commit = useCallback((next: CartSnapshot) => {
    current.current = next;
    setSnapshot(next);
    try {
      localStorage.setItem(next.key, JSON.stringify(next.items));
    } catch {
      // Storage can be disabled or full.
    }
  }, []);

  useEffect(() => {
    const loaded = key ? { key, items: readCart(key) } : null;
    current.current = loaded;
    setSnapshot(loaded);
    return () => request.current?.abort();
  }, [key]);

  const validate = useCallback(async () => {
    const before = current.current;
    if (!key || !resolve || before?.key !== key) return 'stale';
    if (!before.items.length) return 'unchanged';
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const catalogue = await resolve(before.items.map(item => item.article.id), controller.signal);
      if (controller.signal.aborted || current.current !== before) return 'stale';
      const items = pruneCart(before.items, catalogue);
      const changed = items.length !== before.items.length || items.some((item, index) => {
        const old = before.items[index];
        return item.article.id !== old.article.id || item.qty !== old.qty || item.unit_price !== old.unit_price;
      });
      commit({ key, items });
      return changed ? 'changed' : 'unchanged';
    } catch {
      return controller.signal.aborted || current.current !== before ? 'stale' : 'failed';
    } finally {
      if (request.current === controller) request.current = null;
    }
  }, [key, resolve, commit]);

  const updateCart = useCallback((update: (items: CartItem[]) => CartItem[]) => {
    const previous = current.current;
    if (!key || previous?.key !== key) return false;
    const items = update(previous.items);
    if (items === previous.items) return false;
    commit({ key, items });
    return true;
  }, [key, commit]);

  const addToCart = useCallback((article: ShopArticle, quantity = 1) => {
    return updateCart(items => {
      const limit = stockLimit(article.stock_qty);
      const increment = stockLimit(quantity);
      if (!limit || !increment || !hasPrice(article)) return items;
      const existing = items.find(item => item.article.id === article.id);
      if (!existing) return [...items, { article, qty: Math.min(limit, increment), unit_price: article.sale_price }];
      if (existing.qty >= limit) return items;
      return items.map(item => item.article.id === article.id ? { ...item, qty: Math.min(limit, item.qty + increment) } : item);
    });
  }, [updateCart]);

  const setCartQty = useCallback((articleId: string, quantity: number, maxStock: number) => {
    const qty = Math.min(stockLimit(quantity), stockLimit(maxStock));
    updateCart(items => qty < 1 ? items.filter(item => item.article.id !== articleId) : (
      items.map(item => item.article.id === articleId ? { ...item, qty } : item)
    ));
  }, [updateCart]);

  const removeFromCart = useCallback((articleId: string) => {
    updateCart(items => items.filter(item => item.article.id !== articleId));
  }, [updateCart]);

  const clearCart = useCallback(() => updateCart(() => EMPTY_CART), [updateCart]);

  const cart = key && snapshot?.key === key ? snapshot.items : EMPTY_CART;
  return { cart, addToCart, setCartQty, removeFromCart, clearCart, validate };
}
