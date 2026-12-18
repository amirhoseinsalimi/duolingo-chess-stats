/* global document, window, chrome */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import process from 'node:process';
import console from 'node:console';
import { Buffer } from 'node:buffer';
import axe from 'axe-core';

const dist = process.cwd() + '/apps/extension/dist';
const context = await chromium.launchPersistentContext('', {
  headless: true,
  executablePath: process.env.CHROMIUM_PATH || chromium.executablePath(),
  args: [
    '--disable-extensions-except=' + dist,
    '--load-extension=' + dist,
    '--disable-background-networking',
  ],
  viewport: { width: 1366, height: 900 },
});
const errors = [];
const now = new Date().toISOString();
const ago = (n) => new Date(Date.parse(now) - n * 3600000).toISOString();
const accountId = '42';
const matches = Array.from({ length: 118 }, (_, i) => ({
  accountId,
  schemaVersion: 1,
  matchId: 'id' + i,
  playedAt: ago(i * 3 + Math.floor(i / 5) * 3),
  playedAtPrecision: 'inferred',
  capturedAt: now,
  source: 'network',
  playerColor: i % 10 < 3 || i % 10 === 5 || i % 10 === 9 ? 'black' : 'white',
  outcome: i % 7 === 4 ? 'draw' : i % 3 === 2 ? 'loss' : 'win',
  opponentKind: i % 4 ? 'human' : 'oscar',
  opponentId: i % 4 ? 'other' + (i % 8) : null,
  opponentName:
    i % 4 ? ['River', 'Mika', 'Luna', 'Quinn', 'Oliver', 'Avery', 'Emi', 'Roman'][i % 8] : null,
  opponentElo: i % 4 ? 815 + i : null,
  opponentAvatarUrl: null,
  userEloAfter: null,
  userEloBefore: null,
  userEloDelta: null,
  terminationReason: null,
  moveCount: null,
  durationSeconds: null,
  matchUrl: null,
}));
const snapshots = [
  712, 790, 768, 832, 861, 830, 825, 864, 899, 912, 899, 956, 964, 948, 1001, 1024,
].map((elo, i) => ({ elo, accountId, observedAt: ago((15 - i) * 24) }));
const backup = {
  version: 1,
  exportedAt: now,
  accounts: [{ account: { accountId, username: 'Marlow', lastSyncAt: now }, matches, snapshots }],
};
try {
  const p = context.pages()[0];
  p.setDefaultTimeout(5000);
  await context.route(/^https?:/, (route) => {
    errors.push('Network request');
    return route.abort();
  });
  p.on('pageerror', (err) => errors.push(err.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  await p.goto('chrome-extension://kbkcjjackbeopmhlaiemgfdeejkebknk/app.html');
  const click = (name) => p.getByRole('button', { name, exact: true }).click();
  async function check(name) {
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(140);
    if (process.env.DCS_SHOTS)
      await p.screenshot({ path: process.env.DCS_SHOTS + '/' + name + '.png', fullPage: true });
    const overflow = await p.evaluate(() => document.body.scrollWidth - window.innerWidth);
    assert(overflow <= 1, name + ' overflows by ' + overflow);
    await p.evaluate(axe.source);
    const issues = await p.evaluate(async () =>
      (
        await window.axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })
      ).violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
    );
    if (issues.length) errors.push([name, issues]);
  }
  await p.getByText('Sync My Chess Matches').waitFor();
  await check('welcome');
  await click('Settings');
  assert.equal(await p.getByRole('switch').count(), 2);
  const github = p.getByRole('link', { name: /View project on GitHub/ });
  assert.equal(await github.getAttribute('href'), 'https://github.com/amirhoseinsalimi/duolingo-chess-stats');
  assert.equal(await github.getAttribute('target'), '_blank');
  assert.equal(await github.getAttribute('rel'), 'noopener noreferrer');
  const slow = p.getByRole('switch', { name: 'Slow sync' });
  assert(await slow.isChecked());
  await click('Overview');
  await click('FAQ');
  const faq = p.getByRole('dialog', { name: 'FAQ' });
  await faq.getByText('Can you see my password or cookies?').click();
  assert.match(await faq.locator('details[open] p').innerText(), /^No\./);
  await faq.getByText('Has Google reviewed this extension?').click();
  for (const [name, path] of [
    ['Privacy Policy', '/blob/master/PRIVACY.md'],
    ['Security Guide', '/blob/master/SECURITY.md'],
    ['Chrome Web Store', '/cbngfoijldpimjigffioadeojhiodoac'],
  ]) {
    const link = faq.getByRole('link', { name, exact: true });
    assert((await link.getAttribute('href')).endsWith(path));
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
  }
  await p.getByText('Why does Chrome warn about site access?').click();
  await check('privacy');
  await p.keyboard.press('Escape');
  assert.equal(await p.getByRole('dialog').count(), 0);
  await p.locator('input[type=file]').setInputFiles({
    name: 'sample.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await click('Merge');
  await p.getByText('118 matches stored').waitFor();
  await check('overview');
  assert.equal(
    await p.locator('.rail-foot .version').innerText(),
    await p.evaluate(() => 'v' + chrome.runtime.getManifest().version),
  );
  assert.equal(
    await p
      .locator('nav button:last-child')
      .innerText()
      .then((s) => s.trim()),
    'FAQ',
  );
  assert.equal(await p.locator('.rail-foot bdi').textContent(), 'Marlow');
  assert.equal(await p.locator('.top').getByText('Marlow').count(), 0);
  assert.match(await p.locator('.balance').innerText(), /equally often/);
  const preset = p.locator('.filters select').first();
  for (const key of [
    'week',
    'lastWeek',
    'month',
    'lastMonth',
    'year',
    'lastYear',
    String(new Date(now).getFullYear()),
  ]) {
    await preset.selectOption(key);
    assert.equal(await preset.inputValue(), key);
  }
  await click('Reset');
  await p.getByRole('combobox', { name: 'Piece color' }).selectOption('white');
  await p.getByText('You played 59 more games as White.').waitFor();
  const count = p.getByRole('combobox', { name: 'Game count' });
  for (const n of [10, 20, 30]) {
    await count.selectOption(String(n));
    await p.getByText('You played ' + n + ' more games as White.').waitFor();
  }
  await count.selectOption('custom');
  const limit = p.getByRole('spinbutton', { name: 'Last games' });
  assert.equal(await limit.getAttribute('max'), '59');
  await limit.fill('999');
  assert.equal(await limit.inputValue(), '59');
  await limit.fill('0');
  await p.getByText('No matches found').waitFor();
  await limit.fill('17');
  await p.getByText('You played 17 more games as White.').waitFor();
  await check('custom-count');
  await p.getByRole('combobox', { name: 'Outcome', exact: true }).selectOption('draw');
  const draws = matches.filter((g) => g.playerColor === 'white' && g.outcome === 'draw');
  assert.equal(await limit.getAttribute('max'), String(draws.length));
  assert.equal(await limit.inputValue(), String(draws.length));
  await click('Reset');
  await click('Charts');
  await check('charts');
  await p.getByText('How are dates estimated?', { exact: false }).click();
  await p.getByText(/Unix timestamp/).waitFor();
  await p.getByRole('heading', { name: 'Time of day performance' }).waitFor();
  assert.equal(await p.locator('.period').count(), 4);
  const runs = p.getByLabel('Consecutive color streaks values');
  await runs.focus();
  await runs.press('Home');
  assert.match(await runs.getAttribute('aria-valuetext'), /White × 0 · Black × 12/);
  await p.getByRole('combobox', { name: 'Opponent', exact: true }).selectOption('oscar');
  await p.getByText('Overall account Elo.').waitFor();
  const slider = p.getByLabel('Elo progression values');
  await slider.focus();
  await slider.press('Home');
  await p.getByText(/712 Elo at sync/).waitFor();
  await check('filtered-elo');
  await click('Reset');
  await click('Fun Facts');
  for (const [color, length] of [['White', 3], ['Black', 4]]) {
    const card = p.locator('.facts section').filter({ hasText: 'Longest streak as ' + color });
    assert.equal(await card.locator('strong').textContent(), length + ' matches');
  }
  await check('facts');
  await click('Games');
  await click('Next');
  await p.locator('.game').first().click();
  await p.getByRole('dialog').waitFor();
  await check('detail');
  await p.keyboard.press('Escape');
  await p.getByRole('combobox', { name: 'Outcome', exact: true }).selectOption('draw');
  await click('Sync & Backup');
  await check('backup');
  const backupDownload = p.waitForEvent('download');
  await click('Export Backup JSON');
  assert.match(
    (await backupDownload).suggestedFilename(),
    /^chess-statistics-for-duolingo-backup-\d{4}-\d{2}-\d{2}\.json$/,
  );
  assert.equal(await p.getByRole('switch').count(), 0);
  await click('Settings');
  await check('settings');
  await slow.uncheck();
  await p.waitForFunction(async () => (await chrome.storage.local.get('slowSync')).slowSync === false);
  assert.equal(await p.locator('.filters, input[type=file]').count(), 0);
  await p.getByRole('switch', { name: /Return to Chess Statistics/ }).check();
  const pictures = p.getByRole('switch', { name: 'Show profile pictures' });
  assert(await pictures.isChecked());
  await pictures.press('Space');
  assert.equal(await pictures.isChecked(), false);
  await click('Sync & Backup');
  const download = p.waitForEvent('download');
  await click('Export CSV');
  const csv = await download;
  const text = await (await csv.createReadStream()).toArray();
  assert.equal(
    Buffer.concat(text).toString().split('\r\n').length,
    matches.filter((g) => g.outcome === 'draw').length + 1,
  );
  await click('Settings');
  await p.getByLabel('Theme').selectOption('dark');
  await p.reload();
  await p.getByText('118 matches stored').waitFor();
  assert.equal(await p.locator('html').getAttribute('data-theme'), 'dark');
  const popup = await context.newPage();
  await popup.goto('chrome-extension://kbkcjjackbeopmhlaiemgfdeejkebknk/popup.html');
  await popup.waitForSelector('#new:enabled');
  assert.equal(await popup.textContent('#stored'), '118');
  assert.equal(await popup.title(), 'Chess Statistics for Duolingo');
  assert(await popup.locator('header img').evaluate((img) => img.complete && img.naturalWidth === 48));
  assert(await popup.locator('#open').evaluate((button) => button.scrollHeight === button.clientHeight));
  assert.match(await popup.innerText('body'), /Free forever/);
  assert.match(await popup.innerText('body'), /Use at your own risk/);
  assert(await popup.evaluate(() => document.body.scrollHeight <= 600));
  assert.equal(await popup.locator('html').getAttribute('data-theme'), 'dark');
  await popup.click('#faq');
  await p.getByRole('dialog', { name: 'FAQ' }).waitFor();
  await click('Close');
  await popup.close();
  await click('Reset');
  await check('dark');
  await p.setViewportSize({ width: 390, height: 844 });
  await check('mobile');
  await click('Charts');
  await check('mobile-charts');
  await click('Games');
  await check('mobile-games');
  await click('Settings');
  await check('mobile-switches');
  assert.equal(await slow.isChecked(), false);
  await slow.check();
  await p.setViewportSize({ width: 320, height: 680 });
  await click('Overview');
  await count.selectOption('custom');
  await check('narrow');
  await click('Reset');
  await click('FAQ');
  await p.getByText('Are backups safe to share?').click();
  await check('mobile-privacy');
  await click('Close');
  await p.setViewportSize({ width: 820, height: 900 });
  await click('Overview');
  await check('tablet');
  await p.setViewportSize({ width: 1366, height: 900 });
  await click('Settings');
  assert(await p.getByRole('switch', { name: /Return to Chess Statistics/ }).isChecked());
  assert.equal(await pictures.isChecked(), false);
  await click('Sync & Backup');
  const big = Array.from({ length: 5000 }, (_, i) => ({
    ...matches[i % matches.length],
    matchId: 'id' + i,
    playedAt: ago(i * 2),
  }));
  await p.locator('input[type=file]').setInputFiles({
    name: 'large.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({ ...backup, accounts: [{ ...backup.accounts[0], matches: big }] }),
    ),
  });
  await click('Merge');
  await p.getByText(/5,000 matches stored/).waitFor();
  await p.addInitScript(() => {
    const watcher = new window.MutationObserver(() => {
      if (!document.querySelector('.balance') || !document.querySelector('.filters select:enabled'))
        return;
      watcher.disconnect();
      window.requestAnimationFrame(() => {
        window.dashboardReady = window.performance.now();
      });
    });
    watcher.observe(document, { subtree: true, childList: true });
  });
  const timings = [];
  for (let i = 0; i < 5; i++) {
    await p.reload();
    await p.waitForFunction(() => window.dashboardReady);
    timings.push(Math.round(await p.evaluate(() => window.dashboardReady)));
  }
  const filters = await p.evaluate(() => {
    const el = document.querySelectorAll('.filters select')[1];
    return ['white', 'black', '', 'white', ''].map((key) => {
      const start = window.performance.now();
      el.value = key;
      el.dispatchEvent(new window.Event('change', { bubbles: true }));
      if (!document.querySelector('.balance')) throw new Error('Missing results');
      return Math.round(window.performance.now() - start);
    });
  });
  await click('Games');
  await p.waitForSelector('.game');
  const fps = await p.evaluate(async () => {
    const frame = () => new Promise((resolve) => window.requestAnimationFrame(resolve));
    const start = await frame();
    let end = start;
    for (let i = 0; i < 60; i++) {
      window.scrollBy(0, 20);
      end = await frame();
    }
    return Math.round(60000 / (end - start));
  });
  console.log('5,000 games', { renderMs: timings, filterMs: filters, scrollFps: fps });
  assert.deepEqual(errors, []);
  console.log('Offline dashboard workflows and accessibility checks passed.');
} finally {
  if (errors.length) console.log(JSON.stringify(errors).slice(0, 2000));
  await context.close();
}
