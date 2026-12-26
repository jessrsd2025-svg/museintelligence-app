// AI Studio adaptation of the on-disk post-build script.
// The AI Studio app uses a ROOT base, so its bundles live at '/assets/index-*.js' / '*.css'
// and its SHELL_ASSETS are root-relative ('/', '/index.html', ...).
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = join(root, 'dist');
const assetsDir = join(distDir, 'assets');

if (!existsSync(distDir)) {
  throw new Error('generate-sw-precache: dist/ does not exist — run `vite build` first.');
}

const template = readFileSync(join(root, 'public', 'sw.js'), 'utf8');
const marker = '  // __MUSE_PRECACHED_BUNDLES__';
if (!template.includes(marker)) {
  throw new Error(
    'generate-sw-precache: marker __MUSE_PRECACHED_BUNDLES__ not found in public/sw.js.'
  );
}

const bundles = existsSync(assetsDir)
  ? readdirSync(assetsDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.(js|css)$/.test(entry.name))
      .map((entry) => entry.name)
      .sort()
  : [];

const lines = bundles
  .map((file) => `  '/assets/${file}',`)
  .join('\n');

writeFileSync(join(distDir, 'sw.js'), template.replace(marker, lines));
console.log(
  `generate-sw-precache: precached ${bundles.length} bundle(s) in dist/sw.js: ${bundles.join(', ') || '(none)'}`
);
