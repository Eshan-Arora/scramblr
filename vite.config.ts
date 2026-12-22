import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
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
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const page = bundle['index.html'];
        const entry = Object.values(bundle).find(file => file.type === 'chunk' && file.isEntry);
        if (page?.type !== 'asset' || !entry) throw new Error('Missing offline entry point');

        // Include lazy pages and nested solver workers, even before their first use.
        const assets = Object.keys(bundle).filter(name => name.startsWith('assets/'));
        const icons = readdirSync('public').filter(name => /^icon.*\.(png|svg)$/.test(name)).sort();
        const metadata = ['manifest.webmanifest', ...icons];
        const files = [...assets, ...metadata].sort().map(name => '/' + name);
        const worker = readFileSync('sw.js', 'utf8');
        const hash = createHash('sha256').update(worker).update(page.source).update(JSON.stringify(files));
        for (const name of metadata) hash.update(readFileSync('public/' + name));
        const cache = 'scramblr-' + hash.digest('hex').slice(0, 16);
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: [
          `const CACHE = ${JSON.stringify(cache)};`,
          `const ENTRY = ${JSON.stringify('/' + entry.fileName)};`,
          `const FILES = ${JSON.stringify(files)};`,
          worker,
        ].join('\n') });
      },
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
