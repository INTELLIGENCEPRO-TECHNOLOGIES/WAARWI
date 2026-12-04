import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import shopSeo from '../netlify/edge-functions/shop-seo.ts';

const shell = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const origin = 'https://app.waarwi.com';
const article = '40000000-0000-4000-8000-00000000000a';
const anonymous = `fixture.${Buffer.from(JSON.stringify({ role: 'anon' })).toString('base64url')}.fixture`;
const metadata = {
  title: 'Commerce & pièces « Extra »',
  description: 'Pièces et accessoires',
  image_url: 'https://media.example.test/logo.png?x=1&y=2',
  indexable: true,
};

function setup(t, { result = () => metadata, environment, downstream } = {}) {
  const calls = [];
  const vars = environment ?? { SUPABASE_URL: 'https://data.example.test', SUPABASE_ANON_KEY: anonymous };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const action = url.pathname.split('/').at(-1);
    assert.equal(url.origin, vars.SUPABASE_URL);
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.apikey, vars.SUPABASE_ANON_KEY ?? vars.SUPABASE_PUBLISHABLE_KEY);
    assert.equal(options.headers.Authorization, undefined);
    const args = JSON.parse(options.body);
    calls.push({ action, args });
    return Response.json(result(action, args));
  });
  const restore = globalThis.Netlify;
  globalThis.Netlify = { env: { get: (key) => vars[key] } };
  t.after(() => { if (restore) globalThis.Netlify = restore; else delete globalThis.Netlify; });
  const context = {
    next: downstream ?? (async () => new Response(shell, {
      headers: {
        'Content-Type': 'text/html',
        'Content-Length': '105',
        'ETag': 'shared-spa-etag',
        'Cache-Control': 'public, max-age=86400',
      },
    })),
  };
  const request = (path, { host = origin, ...options } = {}) => shopSeo(new Request(host + path, options), context);
  return { request, calls };
}

test('published, opted-in storefront sends the same crawlable HTML to visitors and crawlers', async (t) => {
  const { request, calls } = setup(t);
  const visitor = await request('/shop/essai');
  const crawler = await request('/shop/essai', { headers: { 'User-Agent': 'Googlebot' } });
  const social = await request('/shop/essai', { headers: { 'User-Agent': 'facebookexternalhit' } });
  const html = await visitor.text();
  assert.equal(visitor.status, 200);
  assert.equal(await crawler.text(), html);
  assert.equal(await social.text(), html);
  assert.equal(visitor.headers.get('X-Robots-Tag'), 'index, follow');
  assert.equal(visitor.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(visitor.headers.get('ETag'), null);
  assert.equal(visitor.headers.get('Content-Length'), null);
  assert.match(html, /<title>Commerce &amp; pièces « Extra » — WAARWI<\/title>/);
  assert.match(html, /<h1[^>]*>Commerce &amp; pièces « Extra »<\/h1>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/app\.waarwi\.com\/shop\/essai">/);
  assert.match(html, /og:image" content="https:\/\/media\.example\.test\/logo\.png\?x=1&amp;y=2"/);
  assert.doesNotMatch(html, /noindex/);
  assert.equal((html.match(/name="robots"/g) ?? []).length, 1);
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[0], { action: 'get_public_shop_metadata', args: { p_slug: 'essai' } });
});

test('recently closed, unknown and opted-out storefronts receive separate statuses with no stale content', async (t) => {
  let state = metadata;
  const { request } = setup(t, { result: () => state });
  assert.equal((await request('/shop/essai')).headers.get('X-Robots-Tag'), 'index, follow');
  state = { ...metadata, indexable: false };
  const optedOut = await request('/shop/essai');
  assert.equal(optedOut.status, 200);
  assert.equal(optedOut.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.match(await optedOut.text(), /og:title" content="Commerce/);
  state = null;
  for (const slug of ['essai', 'inconnu']) {
    const closed = await request(`/shop/${slug}`, { headers: { Authorization: 'Bearer visitor-fixture' } });
    const html = await closed.text();
    assert.equal(closed.status, 404);
    assert.equal(closed.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.match(html, /<h1[^>]*>Boutique introuvable<\/h1>/);
    assert.match(html, /<script type="module" src="\/src\/main\.tsx"><\/script>/);
    assert.doesNotMatch(html, /canonical|Commerce &amp; pièces/);
  }
});

test('tracking, request parameters and deployment previews are excluded', async (t) => {
  const { request, calls } = setup(t);
  const tracking = await request('/shop/essai/track?code=do-not-expose');
  assert.equal(tracking.status, 200);
  assert.equal(tracking.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  const trackingHtml = await tracking.text();
  assert.match(trackingHtml, /Suivre une commande/);
  assert.doesNotMatch(trackingHtml, /canonical|do-not-expose|Commerce/);
  assert.deepEqual(calls, []);

  for (const route of [
    ['/shop/essai?preview=1', {}],
    ['/shop/essai?utm_source=share', {}],
    ['/shop/essai', { host: 'https://preview.example.test' }],
  ]) {
    const preview = await request(...route);
    assert.equal(preview.status, 200);
    assert.equal(preview.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.match(await preview.text(), /rel="canonical" href="https:\/\/app\.waarwi\.com\/shop\/essai"/);
  }
});

test('tenant markup cannot escape the initial HTML', async (t) => {
  const { request } = setup(t, {
    result: () => ({ ...metadata, title: '</title>$&<script>bad()</script>', description: '"><img src=x>', image_url: 'javascript:bad()' }),
  });
  const html = await (await request('/shop/essai')).text();
  assert.match(html, /&lt;\/title&gt;\$&amp;&lt;script&gt;bad\(\)&lt;\/script&gt;/);
  assert.match(html, /&quot;&gt;&lt;img src=x&gt;/);
  assert.match(html, /og:image" content="https:\/\/app\.waarwi\.com\/waarwi-mark\.png"/);
  assert.doesNotMatch(html, /<script>bad|<img src=x>|javascript:bad/);
});

test('published product routes use their own canonical metadata and reject absent products', async (t) => {
  const { request, calls } = setup(t, {
    result: (action, args) => action === 'get_public_shop_product_metadata' && args.p_slug === 'essai'
      ? { ...metadata, title: 'Batterie | Essai', heading: 'Batterie' }
      : null,
  });
  const product = await request(`/shop/essai/produit/${article.toUpperCase()}`);
  const html = await product.text();
  assert.equal(product.status, 200);
  assert.equal(product.headers.get('X-Robots-Tag'), 'index, follow');
  assert.match(html, /<h1[^>]*>Batterie<\/h1>/);
  assert.match(html, /<title>Batterie \| Essai — WAARWI<\/title>/);
  assert.ok(html.includes(`rel="canonical" href="${origin}/shop/essai/produit/${article}"`));
  assert.deepEqual(calls[0], { action: 'get_public_shop_product_metadata', args: { p_slug: 'essai', p_article_id: article } });
  const missingProduct = await request(`/shop/autre/produit/${article}`);
  assert.equal(missingProduct.status, 404);
  assert.equal(missingProduct.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.match(await missingProduct.text(), /Article introuvable/);
  assert.equal((await request('/shop/essai/produit/non-valide')).status, 404);
  assert.equal(calls.length, 2);
});

test('sitemap uses the eligible RPC, robots points to it, and HEAD keeps response semantics', async (t) => {
  const { request, calls } = setup(t, {
    result: (action, args) => {
      if (action === 'get_public_shop_sitemap') return ['essai', 'pieces-auto'].slice(0, args.p_limit);
      if (action !== 'get_public_shop_product_sitemap') return metadata;
      if (args.p_page === 0) return { page_count: 1 };
      return { products: args.p_page === 1 ? [{ slug: 'essai', article_id: article }] : [] };
    },
  });
  const response = await request('/sitemap.xml');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Content-Type'), /^application\/xml/);
  const sitemapIndex = await response.text();
  assert.match(sitemapIndex, /<sitemapindex/);
  assert.match(sitemapIndex, /<loc>https:\/\/app\.waarwi\.com\/sitemap-shops\.xml<\/loc>/);
  assert.match(sitemapIndex, /<loc>https:\/\/app\.waarwi\.com\/sitemap-products-1\.xml<\/loc>/);
  assert.deepEqual(calls[0], { action: 'get_public_shop_sitemap', args: { p_limit: 1 } });
  assert.deepEqual(calls[1], { action: 'get_public_shop_product_sitemap', args: { p_page: 0 } });
  const shops = await request('/sitemap-shops.xml');
  assert.match(await shops.text(), /<loc>https:\/\/app\.waarwi\.com\/shop\/essai<\/loc>/);
  assert.deepEqual(calls[2], { action: 'get_public_shop_sitemap', args: { p_limit: 50000 } });
  const products = await request('/sitemap-products-1.xml');
  assert.ok((await products.text()).includes(`<loc>${origin}/shop/essai/produit/${article}</loc>`));
  assert.equal((await request('/sitemap-products-2.xml')).status, 404);
  const robots = await request('/robots.txt');
  assert.match(await robots.text(), /Sitemap: https:\/\/app\.waarwi\.com\/sitemap\.xml/);
  const previewRobots = await request('/robots.txt', { host: 'https://preview.example.test' });
  assert.doesNotMatch(await previewRobots.text(), /Sitemap/);
  const head = await request('/shop/essai', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('X-Robots-Tag'), 'index, follow');
  assert.equal(await head.text(), '');
});

test('robots and sitemap handle zero opted-in storefronts without advertising empty XML', async (t) => {
  const { request, calls } = setup(t, { result: () => [] });
  const robots = await request('/robots.txt');
  assert.equal(robots.status, 200);
  assert.doesNotMatch(await robots.text(), /Sitemap/);
  assert.equal((await request('/sitemap.xml')).status, 404);
  assert.equal((await request('/sitemap-shops.xml')).status, 404);
  assert.ok(calls.every(({ action }) => action === 'get_public_shop_sitemap'));
});

test('upstream failures return a retryable noindex and invalid routes skip Supabase', async (t) => {
  const { request, calls } = setup(t, { result: () => { throw new Error('fixture outage'); } });
  for (const path of ['/shop/%ZZ', '/shop/essai%2Fother', '/shop/essai/autre']) {
    assert.equal((await request(path)).status, 404);
  }
  assert.deepEqual(calls, []);
  for (const path of ['/shop/essai', '/sitemap.xml']) {
    const error = await request(path);
    assert.equal(error.status, 503);
    assert.equal(error.headers.get('Retry-After'), '60');
    assert.equal(error.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  }
  const robots = await request('/robots.txt');
  assert.equal(robots.status, 200);
  assert.doesNotMatch(await robots.text(), /Sitemap/);
});

test('a missing application shell returns a retryable noindex without indexing a partial response', async (t) => {
  const { request } = setup(t, { downstream: async () => new Response(null, { status: 404 }) });
  const error = await request('/shop/essai');
  assert.equal(error.status, 503);
  assert.equal(error.headers.get('Retry-After'), '60');
  assert.match(await error.text(), /Boutique temporairement indisponible/);
  assert.equal(error.headers.get('X-Robots-Tag'), 'noindex, nofollow');
});

test('a privileged key is rejected before any upstream request', async (t) => {
  const { request, calls } = setup(t, {
    environment: { SUPABASE_URL: 'https://data.example.test', SUPABASE_ANON_KEY: 'sb_secret_should-never-be-used' },
  });
  assert.equal((await request('/shop/essai')).status, 503);
  assert.deepEqual(calls, []);
});

test('the service worker leaves storefront, product, tracking and SEO responses to the network', async () => {
  const worker = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');
  const listeners = new Map();
  runInNewContext(worker, {
    self: { addEventListener: (name, listener) => listeners.set(name, listener) },
    location: { origin },
    URL,
  });
  const event = (path) => ({
    request: new Request(origin + path, { headers: { Accept: 'text/html' } }),
    respondWith() { assert.fail(`Service worker intercepted ${path}`); },
  });
  for (const path of ['/shop', '/shop/essai', `/shop/essai/produit/${article}`, '/shop/essai/track',
    '/robots.txt', '/sitemap.xml', '/sitemap-shops.xml', '/sitemap-products-1.xml']) {
    listeners.get('fetch')(event(path));
  }
});
