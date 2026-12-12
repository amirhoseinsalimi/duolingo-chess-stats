import { it, expect } from 'vitest';
import { analyze } from '../../packages/shared/src';
import { openRepository } from '../../apps/app/src/storage/repository';
import { game, now } from './fixtures';

it('loads and analyzes 5,000 synthetic games with a complete calendar and opponent split', async () => {
  const base = game(0);
  const games = Array.from({ length: 5000 }, (_, i) => ({
    ...base,
    matchId: 'id-' + i,
    playedAt: new Date(Date.parse(now) - i * 7200000).toISOString(),
    opponentId: String((i % 300) + 10),
  }));
  const db = await openRepository();
  try {
    await db.save({ accountId: '1' }, games);
    const start = performance.now();
    const data = await db.read('1');
    const loaded = performance.now();
    const result = analyze(data.matches, {}, now);
    const end = performance.now();
    expect(result.summary.total).toBe(5000);
    expect(result.facts.daily.length).toBeGreaterThan(400);
    expect(result.rolling).toHaveLength(5000);
    expect(result.facts.frequentHuman?.total).toBe(17);
    // Timing is diagnostic. Browser paint and disk latency require real-browser verification.
    console.info('5k synthetic records (ms)', {
      read: Math.round(loaded - start),
      analytics: Math.round(end - loaded),
    });
  } finally {
    db.close();
  }
}, 15000);
