const CACHE = 'waarwi-v5';
const PRECACHE = ['/manifest.webmanifest', '/newlogo.png'];

function isValidAsset(response, pathname) {
  if (!response?.ok || response.type !== 'basic') return false;
  const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (pathname.endsWith('.js')) return /^(application|text)\/(javascript|ecmascript|x-javascript)$/.test(contentType);
  if (pathname.endsWith('.css')) return contentType === 'text/css';
  return contentType !== 'text/html';
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // La disponibilité de la boutique et son autorisation d'indexation sont vérifiées à chaque navigation.
  if (/^\/shop(?:\/|$)/.test(url.pathname) || /^\/(?:sitemap(?:-shops|-products-\d+)?\.xml|robots\.txt)$/.test(url.pathname)) return;

  const isNavigation = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  const isHashedAsset = /\/assets\/.+-[A-Za-z0-9_-]{6,}\.(js|css|woff2?|png|jpe?g|svg|webp)$/.test(url.pathname);

  // Network-first pour les navigations / HTML : on évite de servir un index.html
  // qui pointe vers des chunks JS obsolètes après un nouveau déploiement.
  if (isNavigation) {
    e.respondWith(
      fetch(req).then(res => {
        if (res.ok && (res.headers.get('content-type') || '').startsWith('text/html')) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}));
        }
        return res;
      }).catch(() => caches.match(req).then(c => c || caches.match('/')))
    );
    return;
  }

  // Netlify peut renvoyer le document HTML pour un ancien nom de fichier hashé.
  // Un tel contenu ne doit pas empêcher de récupérer le vrai fichier à son retour.
  if (isHashedAsset) {
    e.respondWith((async () => {
      const cached = await caches.match(req).catch(() => undefined);
      if (isValidAsset(cached, url.pathname)) return cached;
      const response = await fetch(req, { cache: 'no-cache' });
      if (isValidAsset(response, url.pathname)) {
        const copy = response.clone();
        e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}));
      }
      return response;
    })());
    return;
  }

  // Stale-while-revalidate pour le reste.
  e.respondWith(
    caches.match(req).then(cached => {
      const fetchPromise = fetch(req).then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
