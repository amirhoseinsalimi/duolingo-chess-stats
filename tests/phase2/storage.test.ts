import { beforeEach, afterEach, it, expect } from 'vitest';
import { openRepository } from '../../apps/app/src/storage/repository';
import { backupDue, parseBackup, normalizePage, analyze } from '../../packages/shared/src';
import { game, now, page } from './fixtures';
let db: Awaited<ReturnType<typeof openRepository>>;
const snapshot = { accountId: '1', observedAt: now, elo: 810 };
const later = '2026-04-15T12:00:00.000Z';
const one = { accountId: '1', username: 'Synthetic', lastSyncAt: now };
const two = { accountId: '2', username: 'Fixture' };
beforeEach(async () => {
  db = await openRepository();
});
afterEach(async () => {
  db.close();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase('duo-chess-local-db');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
});
it('upserts per account, keeps the first capture and preserves partial history across reopen', async () => {
  await db.save(one, [game(0), game(1)], [snapshot]);
  await db.save(one, [game(0, { capturedAt: later, opponentElo: null })], [snapshot]);
  await db.save(two, [game(0, { accountId: '2' })]);
  await db.preferences('1', { theme: 'dark', granularity: 'weekly', filters: { outcome: 'draw' } });
  db.close();
  db = await openRepository();
  const data = await db.read('1');
  expect(data.matches).toHaveLength(2);
  expect(data.matches.find((g) => g.matchId === 'game-0')).toMatchObject({
    capturedAt: now,
    opponentElo: 900,
  });
  expect(data.account).toMatchObject({
    ...one,
    preferences: { theme: 'dark', granularity: 'weekly', filters: { outcome: 'draw' } },
  });
  expect(data.snapshots).toEqual([snapshot]);
  expect((await db.accounts()).length).toBe(2);
  expect((await db.read('2')).matches).toHaveLength(1);
});
it('rejects mixed batches before writing even one game', async () => {
  await expect(db.save(one, [game(0), game(1, { accountId: '2' })])).rejects.toThrow();
  await expect(db.save(one, [], [{ ...snapshot, accountId: '2' }])).rejects.toThrow();
  expect(await db.accounts()).toEqual([]);
});
it('serializes overlapping batches without losing games or preferences', async () => {
  await db.save(one, []);
  await Promise.all([
    db.save(one, [game(0)]),
    db.save(one, [game(1)]),
    db.preferences('1', { theme: 'light' }),
  ]);
  const data = await db.read('1');
  expect(data.matches).toHaveLength(2);
  expect(data.account.preferences.theme).toBe('light');
});
it('round trips a full backup, merges without duplicates and replaces only the selected account', async () => {
  await db.save(one, [game(0)], [snapshot]);
  await db.save(two, [game(0, { accountId: '2' })]);
  const all = await db.exportBackup(now);
  expect(parseBackup(all).accounts).toHaveLength(2);
  const single = await db.exportBackup(now, '1');
  await db.save(one, [game(1)], [{ ...snapshot, observedAt: later }]);
  await db.restore(single, 'merge');
  expect((await db.read('1')).matches).toHaveLength(2);
  await db.restore(single, 'replace');
  expect((await db.read('1')).matches).toEqual([game(0)]);
  expect((await db.read('1')).snapshots).toEqual([snapshot]);
  expect((await db.read('2')).matches).toHaveLength(1);
  await db.restore(all, 'replace');
  expect(parseBackup(await db.exportBackup(now))).toEqual(parseBackup(all));
});
it('validates the entire backup before destructive replacement', async () => {
  await db.save(one, [game(0)]);
  const text = await db.exportBackup(now);
  for (const invalid of [
    '{',
    text.replace('"version":1', '"version":2'),
    text.replace('"accountId":"1"', '"accountId":"2"'),
    text.replace('"opponentAvatarUrl":null', '"opponentAvatarUrl":"javascript:bad"'),
    text.replace('"username"', '"token":"bad","username"'),
  ]) {
    await expect(db.restore(invalid, 'replace')).rejects.toThrow();
    expect(await db.exportBackup(now)).toEqual(text);
  }
  expect(parseBackup(text.replace('{"version"', '{"__proto__":{},"version"'))).toEqual(
    parseBackup(text),
  );
});
it('enforces total match count and UTF-8 byte limit before decoding records', () => {
  expect(() => parseBackup('é'.repeat(25000001))).toThrow('BACKUP_TOO_LARGE');
  expect(() =>
    parseBackup(
      JSON.stringify({
        version: 1,
        exportedAt: now,
        accounts: [{ matches: Array(25000).fill(null) }, { matches: Array(25001).fill(null) }],
      }),
    ),
  ).toThrow('TOO_MANY_MATCHES');
});
it('tracks completed exports separately from preparing JSON and respects dismissal', async () => {
  await db.save(one, [game(0)]);
  await db.exportBackup(now);
  expect(backupDue(await db.read('1'), later)).toBe(true);
  await db.markExported(['1'], now);
  expect(backupDue(await db.read('1'), '2026-04-13T12:00:00.000Z')).toBe(false);
  expect(backupDue(await db.read('1'), later)).toBe(true);
  await db.dismiss('1', later);
  expect(backupDue(await db.read('1'), later)).toBe(false);
  await db.save(two, []);
  expect(backupDue(await db.read('2'), later)).toBe(false);
});
it('rolls back earlier writes if a later account update fails', async () => {
  await db.save(one, [game(0)]);
  await expect(db.markExported(['1', 'absent'], later)).rejects.toThrow('UNKNOWN_ACCOUNT');
  expect((await db.read('1')).account.lastExportAt).toBeUndefined();
});
it('keeps new checkpoints and sync times when an older batch arrives late', async () => {
  const checkpoint = { lastMatchId: 'game-1', updatedAt: later };
  await db.save({ ...one, lastSyncAt: later, checkpoint }, [game(1)]);
  await db.save({ ...one, checkpoint: { lastMatchId: 'game-0', updatedAt: now } }, [game(0)]);
  expect((await db.read('1')).account).toMatchObject({ lastSyncAt: later, checkpoint });
});
it('restores inferred history and observed Elo without persisting pagination or arbitrary response metadata', async () => {
  const batch = normalizePage(
    { ...page, session: 'untrusted', paginationToken: 'untrusted' },
    '1',
    now,
  );
  await db.save(one, batch.matches, [batch.snapshot!]);
  const backup = await db.exportBackup(now);
  expect(backup).not.toContain('untrusted');
  expect(backup).not.toContain('paginationToken');
  await db.restore(backup, 'replace');
  const data = await db.read('1');
  const report = analyze(data.matches, {}, now, data.snapshots);
  expect(report.inferred).toBe(2);
  expect(report.summary).toMatchObject({ total: 2, netElo: null, latestElo: null });
  expect(report.observations.latest?.elo).toBe(800);
  expect(report.elo.series).toEqual([]);
});
it('recovers unknown Oscar dates on read and export while preserving explicit dates', async () => {
  const oscar = normalizePage(page, '1', now).matches[0]!;
  const old = {
    ...oscar,
    matchId: 'bot|1767225601',
    playedAt: null,
    playedAtPrecision: 'unknown' as const,
  };
  const explicit = {
    ...oscar,
    matchId: 'bot|1767225601|X',
    playedAt: now,
    playedAtPrecision: 'timestamp' as const,
  };
  await db.save(one, [old, explicit]);
  expect(parseBackup(await db.exportBackup(now)).accounts[0]?.matches).toEqual(
    expect.arrayContaining([{ ...oscar, matchId: old.matchId }, explicit]),
  );
  expect((await db.read('1')).matches).toEqual(
    expect.arrayContaining([{ ...oscar, matchId: old.matchId }, explicit]),
  );
});
it('recovers adaptive bot labels in older games without changing human outcomes', async () => {
  await db.save(one, [
    game(0, {
      matchId: 'bot|1767225601',
      opponentKind: 'other_bot',
      opponentName: 'Adaptive Elo',
      opponentElo: null,
      opponentId: null,
    }),
    game(1, { opponentName: 'Oscar', outcome: 'loss' }),
    game(2, {
      opponentKind: 'oscar',
      opponentName: null,
      opponentElo: null,
      opponentId: null,
      outcome: 'draw',
    }),
  ]);
  const { matches } = await db.read('1');
  const r = analyze(matches, {}, now);
  expect(r.byOpponent.oscar).toMatchObject({ total: 2, wins: 1, losses: 0, draws: 1, winRate: 50 });
  expect(r.byOpponent.human).toMatchObject({ total: 1, losses: 1 });
  expect(analyze(matches, { opponent: 'oscar', search: 'Oscar' }, now).games).toHaveLength(2);
  expect(r.facts.highestBeaten).toBeFalsy();
});
it('restores validated picture URLs from backups and discards typed searches', async () => {
  const avatar = 'https://d3gq3s1iyyx31w.cloudfront.net/avatar.png';
  await db.save(one, [game(0, { opponentAvatarUrl: avatar })]);
  expect((await db.read('1')).matches[0]?.opponentAvatarUrl).toBe(avatar);
  await db.preferences('1', { filters: { search: 'private query', color: 'black' } });
  const text = await db.exportBackup(now);
  expect(text).not.toContain('private query');
  expect(text).toContain(avatar);
  await expect(db.restore(text.replace(avatar, avatar + '?token=private'), 'replace')).rejects.toThrow();
  await db.restore(text.replace('"search":""', '"search":"private query"'), 'replace');
  expect((await db.read('1')).matches[0]?.opponentAvatarUrl).toBe(avatar);
  expect((await db.read('1')).account.preferences.filters).toMatchObject({
    search: '',
    color: 'black',
  });
});
it('prunes old search text and preserves valid images on direct upgrade', async () => {
  db.close();
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase('duo-chess-local-db');
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('duo-chess-local-db', 1);
    req.onupgradeneeded = () => {
      const old = req.result;
      const people = old.createObjectStore('accounts', { keyPath: 'accountId' });
      people.put({ ...one, preferences: { filters: { search: 'old query' } } });
      const games = old.createObjectStore('games', { keyPath: ['accountId', 'matchId'] });
      games.createIndex('account', 'accountId');
      games.put(game(1, { opponentAvatarUrl: 'https://d3gq3s1iyyx31w.cloudfront.net/a.png' }));
      old
        .createObjectStore('observations', { keyPath: ['accountId', 'observedAt'] })
        .createIndex('account', 'accountId');
    };
    req.onsuccess = () => {
      req.result.close();
      resolve();
    };
    req.onerror = () => reject(req.error);
  });
  db = await openRepository();
  const data = await db.read('1');
  expect(data.matches).toEqual([
    game(1, { opponentAvatarUrl: 'https://d3gq3s1iyyx31w.cloudfront.net/a.png' }),
  ]);
  expect(data.account.preferences.filters?.search).toBe('');
});
