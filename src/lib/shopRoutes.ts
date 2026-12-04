export const SHOP_ARTICLE_ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export type ShopRoute = { slug: string; tracking: boolean; articleId?: string };

export function readShopRoute(pathname: string): ShopRoute | null {
  const match = /^\/shop\/([^/]+)(?:(\/track)|\/produit\/([^/]+))?\/?$/.exec(pathname);
  if (!match) return null;
  try {
    const slug = decodeURIComponent(match[1]);
    const articleId = match[3];
    if (!/^[a-z0-9-]{1,120}$/i.test(slug) || (articleId && !SHOP_ARTICLE_ID.test(articleId))) return null;
    return { slug, tracking: Boolean(match[2]), articleId: articleId?.toLowerCase() };
  } catch {
    return null;
  }
}

export function shopPath(slug: string) {
  return '/shop/' + encodeURIComponent(slug);
}

export function shopProductPath(slug: string, articleId: string) {
  return SHOP_ARTICLE_ID.test(articleId) ? shopPath(slug) + '/produit/' + articleId.toLowerCase() : undefined;
}
