// Vite supplies CACHE, FILES and ENTRY for this build. Wait for open tabs
// to close before activating so a solve never switches versions mid-session.
self.addEventListener('install', event => {
  event.waitUntil(install());
});

async function install() {
  // Cloudflare redirects /index.html to /. A redirected response cannot
  // satisfy an offline navigation. Keep the canonical document instead.
  const page = await fetch('/', { cache: 'reload', redirect: 'error' });
  if (!page.ok || !(await page.clone().text()).includes(ENTRY)) {
    throw new Error('The page and offline files belong to different releases');
  }
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(path => new Request(path, { cache: 'reload', redirect: 'error' })));
  await cache.put('/', page);
}

self.addEventListener('activate', event => {
  event.waitUntil(activate());
});

async function activate() {
  const names = await caches.keys();
  await Promise.all(names.filter(name => name.startsWith('scramblr-') && name !== CACHE)
    .map(name => caches.delete(name)));
  await self.clients.claim();
}

const assets = new Set(FILES);
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Leave account, sync, private images and other routes to the network.
  // Query strings for reset links stay in the window, outside the cache.
  const page = request.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/index.html');
  if (!page && !assets.has(url.pathname)) return;
  event.respondWith(fromCache(request, page ? '/' : url.pathname));
});

async function fromCache(request, path) {
  // Storage can become unavailable even while the service worker is active.
  const cached = await caches.match(path, { cacheName: CACHE, ignoreVary: true }).catch(() => undefined);
  return cached || fetch(request);
}
