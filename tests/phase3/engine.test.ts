import { beforeEach, afterEach, it, expect } from 'vitest';
import { openRepository } from '../../apps/app/src/storage/repository';
import { begin, stop } from '../../apps/extension/src/background/controller';
import { consume } from '../../apps/extension/src/background/engine';
import { page, human, now } from '../phase2/fixtures';

let db: Awaited<ReturnType<typeof openRepository>>;
const start = () => begin('full', 'run', 7, Date.parse(now));
const batch = { type: 'page', accountId: '1', limit: 20, data: page, dom: [] };
beforeEach(async () => {
  db = await openRepository();
});
afterEach(async () => {
  db.close();
  await new Promise<void>((resolve) => {
    indexedDB.deleteDatabase('duo-chess-local-db').onsuccess = () => resolve();
  });
});
it('saves before acknowledging, resumes from serializable state, and records only one Elo observation per run', async () => {
  const s = await consume(start(), batch, db, now);
  expect(s.status).toMatchObject({ phase: 'syncing', stored: 2, scanned: 2, added: 2, elo: 800 });
  expect((await db.read('1')).matches).toHaveLength(2);
  const end = await consume(
    structuredClone(s),
    { ...batch, data: { ...page, paginationToken: null } },
    db,
    '2026-03-30T12:01:00.000Z',
  );
  expect(end.status).toMatchObject({ phase: 'complete', scanned: 2, added: 2, stored: 2 });
  expect((await db.read('1')).snapshots).toHaveLength(1);
  expect((await db.read('1')).account.lastSyncAt).toBe(end.status.lastSyncAt);
});
it('rejects a switched account without touching the second partition or losing the first batch', async () => {
  const s = await consume(start(), batch, db, now);
  const end = await consume(s, { ...batch, accountId: '2' }, db, now);
  expect(end.status.reason).toBe('ACCOUNT_MISMATCH');
  expect(await db.accounts()).toHaveLength(1);
  expect(await consume(stop(s), { ...batch, accountId: '2' }, db, now)).toEqual(stop(s));
});
it('distinguishes a summary, empty history and missing history', async () => {
  const summary = await consume(
    start(),
    { ...batch, limit: 0, data: { ...page, matchHistory: [], paginationToken: null } },
    db,
    now,
  );
  expect(summary.status.phase).toBe('syncing');
  const empty = await consume(summary, { ...batch, data: { matchHistory: [] } }, db, now);
  expect(empty.status.phase).toBe('empty');
  const malformed = await consume(start(), { ...batch, data: { wrong: [] } }, db, now);
  expect(malformed.status.reason).toBe('SCHEMA_DRIFT');
});
it('normalizes DOM records only after account confirmation', async () => {
  const rows = [{ matchId: 'fallback', profile: true, opponentId: '2', outcome: 'draw' }];
  const event = { type: 'fallback', rows };
  expect((await consume(start(), event, db, now)).status.reason).toBe('SCHEMA_DRIFT');
  const state = await consume(start(), { ...batch, limit: 0, data: { matchHistory: [] } }, db, now);
  const result = await consume(state, event, db, now);
  expect(result.status.stored).toBe(1);
});
it('uses existing IDs to stop Sync New after 15 consecutive known matches', async () => {
  const data = {
    ...page,
    matchHistory: Array.from({ length: 16 }, (_, i) => ({ ...human, matchId: 'known' + i })),
  };
  await consume(start(), { ...batch, data }, db, now);
  const s = await consume(begin('new', 'other', 7, Date.parse(now)), { ...batch, data }, db, now);
  expect(s.status).toMatchObject({ phase: 'complete', added: 0, stored: 16, scanned: 15 });
});
it('validates wire messages before handling data', async () => {
  for (const bad of [
    { type: 'open' },
    null,
    { ...batch, accountId: ' ' },
    { type: 'failure', reason: 'fake' },
  ]) {
    expect((await consume(start(), bad, db, now)).status.reason).toBe('SCHEMA_DRIFT');
  }
  expect(await db.accounts()).toEqual([]);
});
it('does not import games beyond the quick sync stopping point', async () => {
  const matches = Array.from({ length: 15 }, (_, i) => ({ ...human, matchId: 'past' + i }));
  await consume(start(), { ...batch, data: { ...page, matchHistory: matches } }, db, now);
  const state = await consume(
    begin('new', 'other', 7, Date.parse(now)),
    { ...batch, data: { ...page, matchHistory: [...matches, human] } },
    db,
    now,
  );
  expect(state.status).toMatchObject({ phase: 'complete', stored: 15, added: 0, scanned: 15 });
  expect((await db.read('1')).matches).toHaveLength(15);
});
