type EdgeContext = { next(): Promise<Response> };
type ShopMetadata = {
  title: string;
  heading?: string;
  description: string;
  image_url: string | null;
  indexable?: boolean;
};
type ShopRoute = { slug: string; page: 'shop' | 'tracking' } | { slug: string; page: 'product'; articleId: string };

declare const Netlify: { env: { get(name: string): string | undefined } };

const SHOP_ORIGIN = 'https://app.waarwi.com';
const DEFAULT_SHARE_IMAGE = `${SHOP_ORIGIN}/waarwi-mark.png`;
const NO_INDEX = 'noindex, nofollow';
const VALID_SLUG = /^[A-Za-z0-9-]{1,120}$/;
const VALID_ARTICLE_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const HTML = 'text/html; charset=utf-8';
const XML = 'application/xml; charset=utf-8';

const ESCAPES: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
};

function escapeMarkup(value: string): string {
  return value.replace(/[&<>"']/g, character => ESCAPES[character]);
}

function shopUrl(slug: string, articleId?: string): string {
  const storefront = `${SHOP_ORIGIN}/shop/${encodeURIComponent(slug)}`;
  return articleId ? `${storefront}/produit/${articleId}` : storefront;
}

function readRoute(pathname: string): ShopRoute | null {
  const route = /^\/shop\/([^/]+)(?:\/(track|produit\/([^/]+)))?\/?$/.exec(pathname);
  if (!route) return null;
  try {
    const slug = decodeURIComponent(route[1]);
    if (!VALID_SLUG.test(slug)) return null;
    if (!route[2]) return { slug, page: 'shop' };
    if (route[2] === 'track') return { slug, page: 'tracking' };
    const articleId = decodeURIComponent(route[3]).toLowerCase();
    return VALID_ARTICLE_ID.test(articleId) ? { slug, articleId, page: 'product' } : null;
  } catch {
    return null;
  }
}

function isAnonymousKey(key: string): boolean {
  if (key.startsWith('sb_publishable_')) return true;
  try {
    const payload = key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).role === 'anon';
  } catch {
    return false;
  }
}

async function publicShopRpc(name: string, args: Record<string, string | number> = {}): Promise<unknown> {
  const base = Netlify.env.get('SUPABASE_URL') ?? Netlify.env.get('VITE_SUPABASE_URL');
  const key = Netlify.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Netlify.env.get('SUPABASE_ANON_KEY')
    ?? Netlify.env.get('VITE_SUPABASE_PUBLISHABLE_KEY') ?? Netlify.env.get('VITE_SUPABASE_ANON_KEY');
  if (!base || !key || !isAnonymousKey(key)) throw new Error('Shop SEO public API is not configured');

  const endpoint = new URL(`/rest/v1/rpc/${name}`, base);
  if (endpoint.protocol !== 'https:') throw new Error('Shop SEO requires HTTPS');
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(args),
    redirect: 'error',
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) throw new Error('Shop SEO public API is unavailable');
  return response.json();
}

async function readMetadata(route: ShopRoute): Promise<ShopMetadata | null> {
  const value = route.page === 'product'
    ? await publicShopRpc('get_public_shop_product_metadata', { p_slug: route.slug, p_article_id: route.articleId })
    : await publicShopRpc('get_public_shop_metadata', { p_slug: route.slug });
  if (value === null) return null;
  const metadata = value as Partial<ShopMetadata>;
  if (typeof metadata?.title !== 'string' || !metadata.title.trim()
    || typeof metadata.description !== 'string') {
    throw new Error('Invalid shop metadata');
  }
  return {
    title: metadata.title,
    heading: typeof metadata.heading === 'string' ? metadata.heading : undefined,
    description: metadata.description,
    image_url: typeof metadata.image_url === 'string' ? metadata.image_url : null,
    indexable: metadata.indexable === true,
  };
}

function shareImage(value: string | null): string {
  if (value) {
    try {
      const url = new URL(value, SHOP_ORIGIN);
      if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
    } catch {
      return DEFAULT_SHARE_IMAGE;
    }
  }
  return DEFAULT_SHARE_IMAGE;
}

function responseHeaders(contentType: string, indexable = false, original?: Headers): Headers {
  const headers = new Headers(original);
  for (const header of ['Content-Length', 'Content-Encoding', 'Content-Range', 'ETag', 'Last-Modified']) {
    headers.delete(header);
  }
  headers.set('Content-Type', contentType);
  headers.set('Cache-Control', 'private, no-store');
  headers.set('Netlify-CDN-Cache-Control', 'no-store');
  headers.set('X-Robots-Tag', indexable ? 'index, follow' : NO_INDEX);
  return headers;
}

function simplePage(title: string, description: string): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="${NO_INDEX}"><title>${escapeMarkup(title)}</title></head><body><main><h1>${escapeMarkup(title)}</h1><p>${escapeMarkup(description)}</p></main></body></html>`;
}

function errorPage(status: 404 | 503, metadata: ShopMetadata, headOnly: boolean): Response {
  const headers = responseHeaders(HTML);
  if (status === 503) headers.set('Retry-After', '60');
  return new Response(headOnly ? null : simplePage(metadata.title, metadata.description), { status, headers });
}

function renderShell(html: string, metadata: ShopMetadata, indexable: boolean, canonical?: string): string {
  const name = escapeMarkup(metadata.title);
  const heading = escapeMarkup(metadata.heading || metadata.title);
  const description = escapeMarkup(metadata.description);
  const image = escapeMarkup(shareImage(metadata.image_url));
  const address = canonical ? escapeMarkup(canonical) : null;
  const head = [
    `<title>${name} — WAARWI</title>`,
    `<meta name="robots" content="${indexable ? 'index, follow' : NO_INDEX}">`,
    `<meta name="description" content="${description}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${name}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:image" content="${image}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${name}">`,
    `<meta name="twitter:description" content="${description}">`,
    `<meta name="twitter:image" content="${image}">`,
  ];
  if (address) head.push(`<link rel="canonical" href="${address}">`, `<meta property="og:url" content="${address}">`);

  return html
    .replace(/<title>[^<]*<\/title>/i, '')
    .replace(/<meta\s+(?:name|property)=["'](?:robots|description|og:[a-z_]+|twitter:[a-z_]+)["'][^>]*>/gi, '')
    .replace(/<\/head>/i, () => `${head.join('\n    ')}\n</head>`)
    .replace(/<div id="root"><\/div>/, () => `<div id="root"><main class="mx-auto max-w-xl px-4 py-12"><h1 class="text-2xl font-semibold">${heading}</h1><p class="mt-3">${description}</p></main></div>`);
}

const unavailable: ShopMetadata = {
  title: 'Boutique temporairement indisponible',
  description: 'Rechargez la page dans un instant.',
  image_url: null,
};
const notFound: ShopMetadata = {
  title: 'Boutique introuvable',
  description: 'Cette boutique n’existe pas ou n’est pas ouverte.',
  image_url: null,
};
const productNotFound: ShopMetadata = {
  title: 'Article introuvable',
  description: 'Cet article n’est pas disponible dans cette boutique.',
  image_url: null,
};
const tracking: ShopMetadata = {
  title: 'Suivre une commande',
  description: 'Consultez l’état de votre commande.',
  image_url: null,
};

function sitemapResponse(wrapper: 'urlset' | 'sitemapindex', tag: 'url' | 'sitemap', urls: string[], headOnly: boolean): Response {
  if (!urls.length) return new Response(null, { status: 404, headers: responseHeaders(XML) });
  const entries = urls.map(url => `  <${tag}><loc>${escapeMarkup(url)}</loc></${tag}>`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<${wrapper} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</${wrapper}>\n`;
  return new Response(headOnly ? null : xml, { headers: responseHeaders(XML) });
}

async function publicShopSlugs(limit = 50000): Promise<string[]> {
  const slugs = await publicShopRpc('get_public_shop_sitemap', { p_limit: limit });
  if (!Array.isArray(slugs) || slugs.length > limit
    || slugs.some(slug => typeof slug !== 'string' || !VALID_SLUG.test(slug))) {
    throw new Error('Invalid shop sitemap');
  }
  return slugs;
}

async function sitemapIndex(headOnly: boolean): Promise<Response> {
  const storefronts = await publicShopSlugs(1);
  if (!storefronts.length) return new Response(null, { status: 404, headers: responseHeaders(XML) });
  const overview = await publicShopRpc('get_public_shop_product_sitemap', { p_page: 0 }) as { page_count?: number } | null;
  const pages = overview?.page_count;
  if (typeof pages !== 'number' || !Number.isInteger(pages) || pages < 0 || pages > 49999) {
    throw new Error('Invalid product sitemap index');
  }
  const productFiles = Array.from({ length: pages }, (_, offset) => `${SHOP_ORIGIN}/sitemap-products-${offset + 1}.xml`);
  return sitemapResponse('sitemapindex', 'sitemap', [`${SHOP_ORIGIN}/sitemap-shops.xml`, ...productFiles], headOnly);
}

async function shopSitemap(headOnly: boolean): Promise<Response> {
  const slugs = await publicShopSlugs();
  const urls = slugs.map(slug => shopUrl(slug));
  return sitemapResponse('urlset', 'url', urls, headOnly);
}

async function productSitemap(page: number, headOnly: boolean): Promise<Response> {
  const data = await publicShopRpc('get_public_shop_product_sitemap', { p_page: page }) as { products?: unknown[] } | null;
  if (!Array.isArray(data?.products) || data.products.length > 5000) throw new Error('Invalid product sitemap');
  const urls = data.products.map(product => {
    const item = product as { slug?: string; article_id?: string } | null;
    if (typeof item?.slug !== 'string' || !VALID_SLUG.test(item.slug)
      || typeof item.article_id !== 'string' || !VALID_ARTICLE_ID.test(item.article_id)) {
      throw new Error('Invalid product sitemap URL');
    }
    return shopUrl(item.slug, item.article_id);
  });
  return sitemapResponse('urlset', 'url', urls, headOnly);
}

export default async function shopSeo(request: Request, context: EdgeContext): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return context.next();
  const url = new URL(request.url);
  const productionHost = url.origin === SHOP_ORIGIN;
  const headOnly = request.method === 'HEAD';

  if (url.pathname === '/robots.txt') {
    const indexableShops = productionHost ? await publicShopSlugs(1).catch(() => []) : [];
    const rules = `User-agent: *\nAllow: /\n${indexableShops.length ? `Sitemap: ${SHOP_ORIGIN}/sitemap.xml\n` : ''}`;
    return new Response(headOnly ? null : rules, { headers: responseHeaders('text/plain; charset=utf-8') });
  }

  const productPage = /^\/sitemap-products-([1-9][0-9]{0,4})\.xml$/.exec(url.pathname);
  const productPageNumber = productPage ? Number(productPage[1]) : 0;
  if (productionHost) {
    try {
      if (url.pathname === '/sitemap.xml') return await sitemapIndex(headOnly);
      if (url.pathname === '/sitemap-shops.xml') return await shopSitemap(headOnly);
      if (productPageNumber > 0 && productPageNumber <= 49999) return await productSitemap(productPageNumber, headOnly);
    } catch {
      return errorPage(503, unavailable, headOnly);
    }
  }

  const route = readRoute(url.pathname);
  if (!route) return errorPage(404, notFound, headOnly);

  const shellPromise = context.next().catch(() => null);
  let status = 200;
  let metadata = tracking;
  try {
    if (route.page !== 'tracking') {
      const publicMetadata = await readMetadata(route);
      metadata = publicMetadata ?? (route.page === 'product' ? productNotFound : notFound);
      if (!publicMetadata) status = 404;
    }
  } catch {
    status = 503;
    metadata = unavailable;
  }

  const publicPage = status === 200 && route.page !== 'tracking';
  const indexable = publicPage && productionHost && !url.search && metadata.indexable === true;
  const canonical = publicPage ? shopUrl(route.slug, route.page === 'product' ? route.articleId : undefined) : undefined;
  const shell = await shellPromise;
  const usableShell = shell?.ok && shell.headers.get('Content-Type')?.includes('text/html');
  if (!usableShell || !shell) return errorPage(503, unavailable, headOnly);

  const headers = responseHeaders(HTML, indexable, shell.headers);
  if (status === 503) headers.set('Retry-After', '60');
  try {
    const body = headOnly ? null : renderShell(await shell.text(), metadata, indexable, canonical);
    return new Response(body, { status, headers });
  } catch {
    return errorPage(503, unavailable, headOnly);
  }
}

export const config = { path: ['/shop', '/shop/*', '/sitemap.xml', '/sitemap-shops.xml', '/sitemap-products-*.xml', '/robots.txt'] };
