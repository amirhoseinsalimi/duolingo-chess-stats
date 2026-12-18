import { collectNotices, writeNotices } from './notices.mjs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { URL, fileURLToPath } from 'node:url';
import tailwind from '@tailwindcss/vite';
import { build } from 'vite';

const extension = fileURLToPath(new URL('.', import.meta.url));
const app = join(extension, '../app');
const outDir = join(extension, 'dist');
// Zod 4.6 describes a purity marker in prose. Keep actual annotations and Rollup diagnostics intact.
const cleanDocs = {
  name: 'zod-comment-examples',
  transform(code, id) {
    // All extension pages run on the client. Remove the React Server Components directive.
    if (id.includes('/@radix-ui/')) return code.replace(/^"use client";/, '');
    if (!/\/zod\/v4\/core\/(util|regexes)\.js$/.test(id)) return null;
    return code.replaceAll('`@__PURE__`', '`PURE`');
  },
};
const common = {
  plugins: [collectNotices, cleanDocs],
  configFile: false,
  base: './',
  logLevel: 'warn',
};
const options = { outDir, emptyOutDir: false, target: 'chrome120', sourcemap: false };

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir);
for (const name of ['manifest.json', 'icons']) {
  await cp(join(extension, name), join(outDir, name), { recursive: true });
}
await cp(join(extension, 'icons/48.png'), join(outDir, 'popup-icon.png'));

for (const [name, entry, format] of [
  ['worker', 'background/worker', 'es'],
  ['observer', 'content/observer', 'iife'],
  ['relay', 'content/relay', 'iife'],
]) {
  await build({
    ...common,
    root: extension,
    publicDir: false,
    build: {
      ...options,
      rollupOptions: {
        input: join(extension, 'src', entry + '.ts'),
        preserveEntrySignatures: 'strict',
        output: { format, entryFileNames: name + '.js', inlineDynamicImports: true },
      },
    },
  });
}

for (const [root, name] of [
  [extension, 'popup'],
  [app, 'app'],
]) {
  await build({
    ...common,
    root,
    publicDir: join(app, 'public'),
    plugins: root === app ? [collectNotices, cleanDocs, tailwind()] : [collectNotices, cleanDocs],
    build: {
      ...options,
      copyPublicDir: root === app,
      rollupOptions: {
        input: join(root, name + '.html'),
        output: {
          entryFileNames: name + '.js',
          chunkFileNames: name + '/[name].js',
          assetFileNames: name + '/[name][extname]',
        },
      },
    },
  });
}

await writeNotices(extension, outDir);

const manifest = JSON.parse(await readFile(join(outDir, 'manifest.json'), 'utf8'));
delete manifest.key;
for (const target of ['edge', 'firefox']) {
  const dir = join(extension, '../../dist', target);
  await rm(dir, { recursive: true, force: true });
  await cp(outDir, dir, { recursive: true });
  const variant = { ...manifest };
  if (target === 'firefox') {
    delete variant.minimum_chrome_version;
    variant.background = { scripts: ['worker.js'], type: 'module' };
    variant.browser_specific_settings = {
      gecko: {
        id: 'duolingo-chess-stats@amirhoseinsalimi.github.io',
        strict_min_version: '142.0',
        data_collection_permissions: { required: ['websiteContent'] },
      },
    };
  }
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(variant, null, 2) + '\n');
}
