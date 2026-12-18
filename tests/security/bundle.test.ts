import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

const dist = 'apps/extension/dist/';
const site = 'https://www.duolingo.com';
const history = site + '/chess-matches';
const schema = [
  'http://json-schema.org/draft-04/schema#',
  'http://json-schema.org/draft-07/schema#',
  'https://json-schema.org/draft/2020-12/schema',
  'http://[IPv6]',
];
const reviewed: Record<string, string[]> = {
  'worker.js': [...schema, site, history],
  'observer.js': [site],
  'app.js': [
    ...schema,
    site + '/',
    history,
    site + '/courses',
    'http://www.w3.org/1998/Math/MathML',
    'http://www.w3.org/1999/xlink',
    'http://www.w3.org/2000/svg',
    'http://www.w3.org/XML/1998/namespace',
    'https://react.dev/errors/',
    'https://github.com/amirhoseinsalimi/duolingo-chess-stats',
    'https://chromewebstore.google.com/detail/chess-statistics-for-duol/cbngfoijldpimjigffioadeojhiodoac',
    'https://developer.chrome.com/docs/webstore/review-process',
    'https://www.duolingo.com/terms',
  ],
  'popup.js': schema,
  'manifest.json': [
    'https://d35aaqx5ub95lt.cloudfront.net',
    'https://d3gq3s1iyyx31w.cloudfront.net',
    site + '/*',
    history,
    history + '/*',
  ],
  'Nunito-OFL.txt': ['http://scripts.sil.org/OFL', 'https://github.com/googlefonts/nunito'],
};

it('limits bundle URL literals to reviewed file-specific references', () => {
  for (const file of readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (!file.isFile() || /\.(png|woff2)$/.test(file.name)) continue;
    const source = readFileSync(file.parentPath + '/' + file.name, 'utf8');
    const urls = (source.match(/https?:\/\/[^\s"'`<>)]*/gi) ?? []).map((url) =>
      url.replace(/;$/, '').replace(/^http:\/\/\[\$\{\w+\}\]$/, 'http://[IPv6]'),
    );
    expect([...new Set(urls)].sort(), file.name).toEqual([...(reviewed[file.name] ?? [])].sort());
  }
});
it('keeps the manifest and workspace releases in lockstep', () => {
  const version = JSON.parse(readFileSync(dist + 'manifest.json', 'utf8')).version;
  expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  for (const dir of ['.', 'packages/browser', 'packages/shared', 'apps/app', 'apps/extension']) {
    expect(JSON.parse(readFileSync(dir + '/package.json', 'utf8')).version, dir).toBe(version);
  }
});
it('distributes project, font and bundled dependency licenses', () => {
  expect(readFileSync(dist + 'LICENSE', 'utf8')).toEqual(readFileSync('LICENSE', 'utf8'));
  expect(readFileSync(dist + 'Nunito-OFL.txt', 'utf8')).toContain('SIL OPEN FONT LICENSE');
  const licenses = readFileSync(dist + 'THIRD-PARTY-NOTICES.txt', 'utf8');
  for (const name of ['react', 'react-dom', 'idb', 'zod', '@radix-ui/react-dialog', 'tailwindcss'])
    expect(licenses).toContain(name + '@');
});
