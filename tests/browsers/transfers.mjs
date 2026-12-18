import { chromium } from 'playwright-core';
import { launchFirefox } from './firefox.mjs';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import process from 'node:process';
import console from 'node:console';

const time = '2025-03-04T05:06:07.000Z';
const match = {
  schemaVersion: 1, accountId: '42', matchId: 'test-1', playedAt: time,
  playedAtPrecision: 'timestamp', capturedAt: time, source: 'network', playerColor: 'black',
  outcome: 'win', opponentKind: 'human', opponentId: '3', opponentName: '棋手, "Élo"',
  opponentElo: 820, opponentAvatarUrl: 'https://d3gq3s1iyyx31w.cloudfront.net/test.png',
  userEloAfter: null, userEloBefore: null, userEloDelta: null, terminationReason: null,
  moveCount: null, durationSeconds: null, matchUrl: null,
};
const sample = {
  version: 1, exportedAt: time,
  accounts: [{
    account: { accountId: '42', username: 'Synthetic', lastSyncAt: time,
      preferences: { theme: 'dark', granularity: 'weekly', returnAfterSync: true, filters: { color: 'black' } } },
    matches: [match, { ...match, matchId: 'test-2', opponentName: 'Filtered', playerColor: 'white' }],
    snapshots: [{ accountId: '42', observedAt: time, elo: 850 }],
  }, {
    account: { accountId: '84', username: 'Second' },
    matches: [{ ...match, accountId: '84', opponentAvatarUrl: null }],
    snapshots: [],
  }],
};

async function until(read, description) {
  for (let i = 0; i < 80; i++) {
    const value = await read();
    if (value) return value;
    await delay(100);
  }
  throw new Error('Timed out waiting for ' + description);
}

async function start(name, downloads) {
  if (name === 'firefox') {
    const fx = await launchFirefox(downloads);
    const { evaluate } = fx;
    try {
      await fx.navigate('app.html');
      await evaluate("localStorage.setItem('dcs-pictures', 'off')");
      await fx.navigate('app.html?test');
      const setFile = async path => {
        // BiDi input.setFiles cannot target an extension page in Firefox.
        const text = await readFile(path, 'utf8');
        await evaluate(`(() => {
          const input = document.querySelector('input[type=file]');
          const transfer = new DataTransfer();
          transfer.items.add(new File([${JSON.stringify(text)}], 'transfer.json', {type: 'application/json'}));
          input.files = transfer.files;
          input.dispatchEvent(new Event('change', { bubbles: true }));
        })()`);
      };
      return { ...fx, setFile };
    } catch (error) {
      await fx.close();
      throw error;
    }
  }
  const edge = name === 'edge';
  const chrome = !edge && process.env.CHROME_PATH;
  const root = resolve(edge ? 'dist/edge' : 'apps/extension/dist');
  const context = await chromium.launchPersistentContext('', {
    executablePath: edge ? process.env.EDGE_PATH : chrome || process.env.CHROMIUM_PATH || chromium.executablePath(),
    ignoreDefaultArgs: ['--disable-extensions'],
    args: chrome
      ? ['--enable-unsafe-extension-debugging', '--disable-background-networking']
      : ['--disable-extensions-except=' + root, '--load-extension=' + root, '--disable-background-networking'],
  });
  try {
    let url;
    if (chrome) {
      const session = await context.browser().newBrowserCDPSession();
      const { id } = await session.send('Extensions.loadUnpacked', { path: root });
      url = 'chrome-extension://' + id + '/app.html';
    } else {
      const worker = context.serviceWorkers()[0] ||
        await context.waitForEvent('serviceworker', { timeout: 10000 });
      url = worker.url().replace('worker.js', 'app.html');
    }
    const page = context.pages()[0];
    await context.route(/^https?:/, route => route.abort());
    await page.addInitScript(() => globalThis.localStorage.setItem('dcs-pictures', 'off'));
    page.on('download', d => d.saveAs(resolve(downloads, d.suggestedFilename())));
    await page.goto(url);
    return {
      evaluate: expression => page.evaluate(expression),
      setFile: path => page.locator('input[type=file]').setInputFiles(path),
      close: () => context.close(),
      version: context.browser().version(),
    };
  } catch (error) {
    await context.close();
    throw error;
  }
}

async function roundTrip(name, input, mode) {
  const dir = await mkdtemp(resolve(tmpdir(), 'dcs-transfer-'));
  const browser = await start(name, dir);
  const { evaluate } = browser;
  const click = label => until(() => evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find(el => el.textContent.trim() === ${JSON.stringify(label)} && !el.disabled);
    if (!b) return false;
    b.click();
    return true;
  })()`), label);
  const download = async (label, pattern) => {
    await click(label);
    return until(async () => {
      const file = (await readdir(dir)).find(f => pattern.test(f));
      if (file) return readFile(resolve(dir, file), 'utf8');
    }, label + ' file');
  };
  try {
    console.log(name, browser.version, mode);
    const path = resolve(dir, 'transfer.json');
    await writeFile(path, input);
    await until(() => evaluate("!!document.querySelector('input[type=file]')"), 'file input');
    await browser.setFile(path);
    await click(mode);
    if (mode === 'Replace') await click('Confirm Replace');
    const count = JSON.parse(input).accounts[0].matches.length;
    await until(() => evaluate(`document.body.innerText.includes('${count} match')`), 'restored games');
    await click('Sync & Backup');
    const full = await download('Export Backup JSON', /^chess-statistics-for-duolingo-backup-.*\.json$/);
    const filtered = await download('Export JSON', /^chess-matches-.*\.json$/);
    const csv = await download('Export CSV', /^chess-matches-.*\.csv$/);
    return { full, filtered, csv };
  } catch (error) {
    console.error((await evaluate('document.body.innerText')).slice(-500));
    throw error;
  } finally {
    await browser.close();
    await rm(dir, { recursive: true, force: true });
  }
}

assert(process.env.EDGE_PATH, 'Set EDGE_PATH to the Edge executable');
let input = JSON.stringify(sample);
let expected, subset;
for (const name of ['chrome', 'firefox', 'edge', 'chrome']) {
  const result = await roundTrip(name, input, name === 'edge' ? 'Replace' : 'Merge');
  const { accounts, version } = JSON.parse(result.full);
  assert.equal(version, 1);
  assert.equal(accounts.length, 2);
  assert.deepEqual(accounts[1].matches, sample.accounts[1].matches);
  assert.deepEqual(accounts[0].matches, sample.accounts[0].matches);
  assert.deepEqual(accounts[0].snapshots, sample.accounts[0].snapshots);
  assert.equal(accounts[0].account.preferences.granularity, 'weekly');
  const filtered = JSON.parse(result.filtered).accounts;
  assert.equal(filtered.length, 1);
  assert.deepEqual(filtered[0].matches, [{ ...match, opponentAvatarUrl: null }]);
  assert.deepEqual(filtered[0].snapshots, []);
  assert(!result.csv.includes('Filtered'));
  assert(result.csv.includes('"棋手, ""Élo"""'));
  const comparable = { accounts, filtered, csv: result.csv };
  expected ??= comparable;
  assert.deepEqual(comparable, expected);
  input = result.full;
  subset = result.filtered;
}
for (const name of ['edge', 'firefox', 'chrome']) {
  const filtered = await roundTrip(name, subset, 'Merge');
  assert.deepEqual(JSON.parse(filtered.full).accounts[0].matches, expected.filtered[0].matches);
  assert.deepEqual(JSON.parse(filtered.full).accounts[0].snapshots, []);
  assert.equal(filtered.csv, expected.csv);
  subset = filtered.filtered;
}
console.log('Full JSON round trip, filtered JSON and CSV parity passed.');
