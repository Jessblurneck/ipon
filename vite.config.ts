import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Writes the built file list and a version hash into dist/sw.js (the offline service
 * worker for the web / home-screen app), replacing its `const BUILD = ...` line.
 */
function swPrecache(): Plugin {
  let outDir = 'dist';
  let files: string[] = [];
  return {
    name: 'ipon-sw-precache',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    generateBundle(_options, bundle) {
      files = Object.keys(bundle).filter((f) => f.startsWith('assets/')).sort();
    },
    closeBundle() {
      // Precache only what the app itself (index.html) reaches. Files used only by other pages,
      // such as the font preview (font-preview.html), stay out of the app's offline cache.
      const reached = new Set<string>();
      const queue = ['index.html'];
      while (queue.length) {
        const text = readFileSync(resolve(outDir, queue.shift()!), 'utf8');
        for (const f of files) {
          if (reached.has(f) || !text.includes(f.slice('assets/'.length))) continue;
          reached.add(f);
          if (/\.(js|css)$/.test(f)) queue.push(f);
        }
      }
      files = files.filter((f) => reached.has(f));
      const swPath = resolve(outDir, 'sw.js');
      const sw = readFileSync(swPath, 'utf8');
      const version = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12);
      const line = "const BUILD = { version: 'dev', files: [] };";
      if (!sw.includes(line)) throw new Error('ipon-sw-precache: BUILD line not found in sw.js');
      writeFileSync(swPath, sw.replace(line, `const BUILD = ${JSON.stringify({ version, files })};`));
    },
  };
}

// Relative base so the built app works inside Capacitor (Android/iOS) and Tauri.
export default defineConfig({
  plugins: [react(), tailwindcss(), swPrecache()],
  base: './',
  server: { port: 5173 },
  build: {
    rollupOptions: {
      // the app, plus a standalone font preview page with its own fonts (see font-preview.html)
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        'font-preview': fileURLToPath(new URL('./font-preview.html', import.meta.url)),
      },
    },
  },
});
