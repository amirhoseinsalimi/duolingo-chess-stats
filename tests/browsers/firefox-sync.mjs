import { launchFirefox } from './firefox.mjs';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import console from 'node:console';

const fx = await launchFirefox(tmpdir());
const { call, events, evaluate } = fx;
try {
  await call('session.subscribe', { events: ['network.beforeRequestSent'] });
  await call('network.addIntercept', {
    phases: ['beforeRequestSent'], urlPatterns: [{ type: 'pattern', hostname: 'www.duolingo.com' }],
  });
  const html = `<!doctype html><div data-test="chess-match-history-row">Test</div>
    <script>fetch('/chess/1/1/matches?matchesLimit=20').then(r => r.json())</script>`;
  const json = JSON.stringify({
    matchHistory: [{
      matchId: 'pvp|1767225600|1|2', userColor: 'white', outcome: 'white', result: 'win',
      opponentId: '2', opponentType: 'pvp', opponentName: 'Synthetic',
    }],
    eloRating: 800, paginationToken: null,
  });
  events.set('network.beforeRequestSent', async ({ isBlocked, request }) => {
    if (!isBlocked) return;
    const history = request.url.endsWith('/chess-matches');
    await call('network.provideResponse', {
      request: request.request, statusCode: 200,
      headers: [{ name: 'Content-Type', value: { type: 'string', value: history ? 'text/html' : 'application/json' } }],
      body: { type: 'string', value: history ? html : json },
    });
  });
  await fx.navigate('popup.html');
  for (const [mode, added] of [['full', 1], ['new', 0]]) {
    for (let i = 0; i < 50 && !await evaluate("!!document.querySelector('#new:enabled')"); i++)
      await delay(100);
    await evaluate(`document.getElementById('${mode}').click()`);
    let detail;
    for (let i = 0; i < 70; i++) {
      await delay(100);
      detail = await evaluate("document.getElementById('detail').textContent");
      if (detail === '1 scanned · ' + added + ' new') break;
    }
    assert.equal(detail, '1 scanned · ' + added + ' new');
    assert.equal(await evaluate("document.getElementById('status').textContent"), 'Sync complete');
  }
  console.log('Firefox full sync and incremental deduplication passed.');
} finally {
  await fx.close();
}
