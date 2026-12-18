/* global document, chrome */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import process from 'node:process';
import { URL } from 'node:url';
import console from 'node:console';
const root = process.cwd() + '/apps/extension/dist',
  ext = 'chrome-extension://kbkcjjackbeopmhlaiemgfdeejkebknk/';

const c = await chromium.launchPersistentContext('', {
  headless: !process.env.DCS_HEADED,
  ignoreDefaultArgs: [
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ],
  executablePath: process.env.CHROMIUM_PATH || chromium.executablePath(),
  args: [
    ...(process.env.DCS_HEADED ? ['--ozone-platform=x11'] : []),
    '--disable-extensions-except=' + root,
    '--load-extension=' + root,
    '--disable-background-networking',
  ],
});
let requests = 0,
  mode = 'ok';
try {
  c.setDefaultTimeout(10000);
  c.on('page', (p) => p.on('pageerror', (e) => console.log('error', e.message)));
  await c.route(/^https?:/, async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== 'https://www.duolingo.com') return route.abort();
    if (u.pathname === '/chess-matches')
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><div id="list" style="overflow:auto;height:200px"></div><script>
 window.dispatchEvent(new Event('dcs:release'));
 const listEl=document.getElementById('list');
 async function load(second){
 const path='/chess/1/1/matches?matchesLimit=20';
 let data;
 if(second){
 const xhr=new XMLHttpRequest();
 xhr.open('GET',path+'&paginationToken=second');
 xhr.responseType='json';
 const done=new Promise(resolve=>xhr.onload=resolve);
 xhr.send();await done;data=xhr.response;
 }else{
 const response=await fetch(path);
 if(!response.ok)return;
 data=await response.json();
 }
 for(const r of data.matchHistory){
 const row=document.createElement('a');row.dataset.test='chess-match-history-row';row.href='/u/2';row.style='display:block;height:30px';row.textContent='Synthetic'; listEl.append(row);
 }
 }
 fetch('/2023-05-23/users/1').then(r=>r.json()).then(()=>load(false));
 listEl.addEventListener('scroll',()=>load(true),{once:true});
 </script>`,
      });
    if (u.pathname === '/2023-05-23/users/1')
      return route.fulfill({ json: { id: 1, username: 'Synthetic' } });
    if (u.pathname === '/chess/1/1/matches') {
      requests++;
      if (mode === 'rate') return route.fulfill({ status: 429, body: '' });
      const second = u.searchParams.has('paginationToken');
      return route.fulfill({
        json: {
          matchHistory: Array.from({ length: second ? 3 : 20 }, (_, i) => ({
            matchId: 'pvp|' + (1767225600 - i - (second ? 20 : 0)) + '|1|2',
            userColor: 'white',
            outcome: 'white',
            result: 'win',
            opponentId: '2',
            opponentType: 'pvp',
            opponentName: 'Synthetic',
          })),
          eloRating: 800,
          paginationToken: second ? null : 'next',
        },
      });
    }
    return route.abort();
  });
  const p = c.pages()[0];
  p.on('pageerror', (e) => console.log(e.message));
  await p.goto(ext + 'popup.html');
  const waitFor = async (text) => p.locator('#status').getByText(text, { exact: true }).waitFor();
  await p.waitForSelector('#new:enabled');

  await p.click('#open');
  await p.waitForTimeout(500);
  const a = c.pages().find((q) => q.url() === ext + 'app.html');
  assert(a);
  await a.waitForSelector('h1');
  await p.click('#open');
  await p.waitForTimeout(250);
  assert.equal(c.pages().filter((q) => q.url() === ext + 'app.html').length, 1);
  await p.click('#full');
  await a.getByRole('progressbar', { name: 'Loading matches' }).waitFor();
  await a.getByRole('button', { name: 'Games', exact: true }).click();
  await a.getByRole('heading', { name: 'Games', exact: true }).waitFor();
  await waitFor('Sync complete');
  await a.getByText('Sync complete · 23 new games captured').waitFor();
  const historyTabs = await a.evaluate(async () =>
    (await chrome.tabs.query({ url: 'https://www.duolingo.com/chess-matches' })).map(
      (t) => t.active,
    ),
  );
  assert.deepEqual(historyTabs, [false]);
  assert.match(await a.locator('body').innerText(), /23 matches stored/);
  assert.equal(await p.textContent('#stored'), '23');
  assert.equal(requests, 2);
  await p.click('#new');
  await p.getByText('15 scanned · 0 new', { exact: true }).waitFor();
  await waitFor('Sync complete');
  await a.getByText('Sync complete · 0 new games captured').waitFor();
  assert.equal(requests, 3);
  assert.match(await p.textContent('#detail'), /^15 scanned/);
  await p.click('#full');
  await waitFor('Syncing');
  await p.waitForFunction(() =>
    document.getElementById('detail').textContent.startsWith('20 scanned'),
  );
  await p.bringToFront();
  await p.click('#stop');
  await waitFor('Sync stopped');
  await p.waitForTimeout(2700);
  assert.equal(requests, 4);
  assert.equal(await p.textContent('#stored'), '23');
  mode = 'rate';
  await p.click('#full');
  await waitFor('Sync halted');
  await p.waitForTimeout(2700);
  assert.equal(requests, 5);
  assert.equal(await p.textContent('#stored'), '23');
  assert.match(await p.textContent('#detail'), /limited/);
  console.log('Offline Chromium sync, Stop, 429 and single-tab checks passed.');
} finally {
  await c.close();
}
