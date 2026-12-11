import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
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
});
