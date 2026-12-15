import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  // Filesystem notifications can miss edits made through the agent workspace.
  server: { watch: { usePolling: true, interval: 250 }, proxy: { '/api': 'http://127.0.0.1:8787' } },
  // Keep solver worker URLs relative to cubing's original modules in development.
  optimizeDeps: { exclude: ['cubing'] },
  worker: { format: 'es' },
  plugins: [svelte(), {
    name: 'cubing-stylesheet-support',
    transform(code, id) {
      // Before Safari 16.4 CSSStyleSheet exists but can't be constructed.
      // Use cubing's own stub for viewer styles. SVG diagrams don't need them.
      if (!id.includes('/cubing/dist/lib/cubing/chunks/') || !code.includes('CSSStyleSheetStub')) return;
      return code.replace('if (globalThis.CSSStyleSheet)', 'if (globalThis.CSSStyleSheet?.prototype.replaceSync)');
    },
  }, {
    name: 'offline',
    apply: 'build',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle).filter(name => /\.(js|css|woff2)$/.test(name));
      const entry = assets.find(name => name.startsWith('assets/index-') && name.endsWith('.js')) ?? 'app';
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `
const CACHE = ${JSON.stringify('scramblr-')} + ${JSON.stringify(entry)};
const FILES = ${JSON.stringify(['/','/index.html', ...assets.map(name => '/' + name)])};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('scramblr-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.open(CACHE).then(cache => cache.match('/index.html', { ignoreVary: true }))));
  } else {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(event.request, { ignoreVary: true })).then(cached => cached || fetch(event.request)));
  }
});
` });
    },
  }],
  build: {
    // Solver workers cannot use DOM-based module preloading.
    modulePreload: false,
    rollupOptions: {
      output: {
        // Keep shared solver code independent of the DOM entry point.
        manualChunks(id) {
          if (id.includes('/cubing/dist/lib/cubing/chunks/chunk-')) return 'cubing';
        },
      },
    },
  },
});
