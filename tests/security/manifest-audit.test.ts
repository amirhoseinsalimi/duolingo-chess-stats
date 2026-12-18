import { createHash, createPublicKey } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const base = 'apps/extension/';
const read = (file: string) => readFileSync(file, 'utf8');
const site = 'https://www.duolingo.com/chess-matches';

it('protects private exports, credentials and build products from Git', () => {
  const patterns = read('.gitignore').split('\n');
  for (const pattern of [
    '*duolingo*backup*.json',
    '*rook-ledger-backup*.json',
    '*chess-matches*.json',
    '*PRIVATE*.json',
    '.env*',
    '*.key',
    '*.pem',
    'dist/',
  ]) {
    expect(patterns).toContain(pattern);
  }
});

it.each(['', 'dist/'])('audits %smanifest.json and the pinned extension identity', (dir) => {
  const file = base + dir + 'manifest.json';
  expect(existsSync(file), file).toBe(true);
  const manifest = JSON.parse(read(file));
  expect(manifest.name).toBe('Chess Statistics for Duolingo');
  expect(manifest.manifest_version).toBe(3);
  expect(manifest.version).toBe(JSON.parse(read(base + 'package.json')).version);
  expect(manifest.permissions).toEqual(['storage']);
  expect(manifest.host_permissions).toEqual(['https://www.duolingo.com/*']);
  for (const key of [
    'optional_permissions',
    'optional_host_permissions',
    'externally_connectable',
    'web_accessible_resources',
    'sandbox',
    'update_url',
  ])
    expect(manifest).not.toHaveProperty(key);
  expect(manifest.content_scripts).toEqual(
    ['MAIN', 'ISOLATED'].map((world) => ({
      world,
      matches: [site, site + '/*'],
      run_at: 'document_start',
      js: [world === 'MAIN' ? 'observer.js' : 'relay.js'],
    })),
  );
  expect(manifest.content_security_policy).toEqual({
    extension_pages:
      "default-src 'none'; script-src 'self'; connect-src 'none'; object-src 'none'; style-src 'self'; font-src 'self'; img-src 'self' https://d35aaqx5ub95lt.cloudfront.net https://d3gq3s1iyyx31w.cloudfront.net; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  });
  const der = Buffer.from(manifest.key, 'base64');
  const publicKey = createPublicKey({ key: der, format: 'der', type: 'spki' });
  expect(publicKey.asymmetricKeyType).toBe('rsa');
  expect(publicKey.asymmetricKeyDetails?.modulusLength).toBe(2048);
  const id = createHash('sha256')
    .update(der)
    .digest('hex')
    .slice(0, 32)
    .replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)));
  expect(id).toBe('kbkcjjackbeopmhlaiemgfdeejkebknk');
});

it('ships the declared MV3 entry points, navigation shortcuts and PNG sizes', () => {
  const dist = base + 'dist/';
  const manifest = JSON.parse(read(dist + 'manifest.json'));
  expect(manifest.background).toEqual({ service_worker: 'worker.js', type: 'module' });
  expect(manifest.action.default_popup).toBe('popup.html');
  expect(manifest.commands['open-stats'].suggested_key.default).toBe('Alt+Shift+C');
  expect(manifest.omnibox.keyword).toBe('dchess');
  for (const file of [
    'worker.js',
    'observer.js',
    'relay.js',
    'popup.html',
    'app.html',
    'theme-init.js',
  ]) {
    expect(read(dist + file).trim(), file).not.toBe('');
  }
  for (const size of [16, 32, 48, 128]) {
    const png = readFileSync(dist + manifest.icons[size]);
    expect(png.toString('ascii', 1, 4)).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
  }
});

it.each(['edge', 'firefox'])('checks the %s build against the Chrome permission boundary', target => {
  const { key, minimum_chrome_version, background, ...shared } = JSON.parse(read(base + 'manifest.json'));
  expect(key).toBeTruthy();
  const dir = 'dist/' + target + '/';
  const manifest = JSON.parse(read(dir + 'manifest.json'));
  expect(manifest).toEqual(target === 'edge'
    ? { ...shared, minimum_chrome_version, background }
    : {
        ...shared,
        background: { scripts: ['worker.js'], type: 'module' },
        browser_specific_settings: {
          gecko: {
            id: 'duolingo-chess-stats@amirhoseinsalimi.github.io',
            strict_min_version: '142.0',
            data_collection_permissions: { required: ['websiteContent'] },
          },
        },
      });
  for (const file of ['app.js', 'popup.js', 'relay.js', 'worker.js', 'observer.js']) {
    expect(read(dir + file)).toBe(read(base + 'dist/' + file));
  }
});
