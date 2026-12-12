import { it, expect } from 'vitest';
import { normalizePage, normalizeDom, stripUnsafeKeys } from '../../packages/shared/src';
import { now, page, human, bot } from './fixtures';

it('separates the rating observation from inferred game times and respects opponent type', () => {
  const data = normalizePage(page, '1', now);
  expect(data.snapshot).toEqual({ accountId: '1', observedAt: now, elo: 800 });
  expect(data.hasMore).toBe(true);
  expect(data.matches[0]).toMatchObject({
    opponentKind: 'oscar',
    opponentElo: null,
    playedAt: '2026-01-01T00:00:01.000Z',
  });
  expect(data.matches[1]).toMatchObject({
    opponentKind: 'human',
    playedAtPrecision: 'inferred',
    opponentElo: 900,
    userEloAfter: null,
    userEloDelta: null,
    outcome: 'win',
  });
});
it('does not interpret summary requests as an empty history', () => {
  expect(
    normalizePage({ ...page, matchHistory: [], paginationToken: null }, '1', now, [], 0).hasMore,
  ).toBeNull();
  expect(normalizePage({ ...page, paginationToken: null }, '1', now).hasMore).toBe(false);
});
it.each(['opaque', 'pvp|4102444800|1|2', 'pvp|123|1|2', 'pvp|1767225600|1'])(
  'keeps unreliable ID %s undated',
  (matchId) => {
    expect(
      normalizePage({ matchHistory: [{ ...human, matchId }] }, '1', now).matches[0]?.playedAt,
    ).toBeNull();
  },
);
it('rejects contradictory outcomes, wrong accounts and malformed payloads', () => {
  for (const bad of [
    { ...human, result: 'loss' },
    { ...bot, userColor: 'red' },
    { ...human, matchId: 'pvp|1767225600|3|2' },
    { ...bot, opponentType: 'unknown' },
  ]) {
    expect(() => normalizePage({ matchHistory: [bad] }, '1', now)).toThrow();
  }
  expect(() => normalizePage({}, '1', now)).toThrow();
});
it('merges by identity, sanitizes names, and drops untrusted avatars', () => {
  const raw = {
    ...human,
    opponentName: null,
    opponentAvatarInfo: { avatarUrl: 'https://d3gq3s1iyyx31w.cloudfront.net.evil.example/a' },
  };
  const dom = {
    matchId: human.matchId,
    opponentId: '2',
    opponentName: 'A\u202eB\u0000',
    outcome: 'win',
    profile: true,
  };
  const m = normalizePage({ matchHistory: [raw] }, '1', now, [dom]).matches[0];
  expect(m).toMatchObject({ source: 'merged', opponentName: 'AB', opponentAvatarUrl: null });
  expect(
    normalizePage({ matchHistory: [raw] }, '1', now, [{ ...dom, matchId: 'other' }]).matches[0]
      ?.opponentName,
  ).toBeNull();
});
it('requires reliable fallback identity and never invents game time or piece color', () => {
  const row = { opponentName: 'Oscar', profile: false, adaptive: true, outcome: 'draw' };
  expect(() => normalizeDom(row, '1', now)).toThrow();
  expect(normalizeDom({ ...row, matchId: 'stable' }, '1', now)).toMatchObject({
    playerColor: 'unknown',
    playedAt: null,
    opponentKind: 'oscar',
  });
  const dated = { ...row, playedAt: now };
  expect(normalizeDom(dated, '1', now).matchId).toBe(normalizeDom(dated, '1', now).matchId);
});
it('strips nested prototype pollution keys', () => {
  expect(
    stripUnsafeKeys(
      JSON.parse('{"rows":[{"__proto__":1,"constructor":2,"prototype":3,"ok":true}]}'),
    ),
  ).toEqual({ rows: [{ ok: true }] });
});
it('uses a unique opponent and result to reconcile a real row without a match ID', () => {
  const raw = { ...human, opponentName: null };
  const dom = { profile: true, opponentId: '2', outcome: 'win', opponentName: 'Synthetic' };
  expect(normalizePage({ matchHistory: [raw] }, '1', now, [dom]).matches[0]?.opponentName).toBe(
    'Synthetic',
  );
  expect(
    normalizePage({ matchHistory: [raw, { ...raw, matchId: 'second' }] }, '1', now, [dom])
      .matches[0]?.opponentName,
  ).toBeNull();
  expect(
    normalizePage({ matchHistory: [raw] }, '1', now, [dom, dom]).matches[0]?.opponentName,
  ).toBeNull();
});
it('does not silently use inconsistent participant identities or unsupported URL authorities', () => {
  expect(() => normalizePage({ matchHistory: [{ ...human, opponentId: '3' }] }, '1', now)).toThrow(
    'SCHEMA_DRIFT',
  );
  for (const avatarUrl of [
    'https://d35aaqx5ub95lt.cloudfront.net@evil.example/a',
    'http://d35aaqx5ub95lt.cloudfront.net/a',
    'https://d35aaqx5ub95lt.cloudfront.net/a?token=x',
  ]) {
    expect(
      normalizePage({ matchHistory: [{ ...human, opponentAvatarInfo: { avatarUrl } }] }, '1', now)
        .matches[0]?.opponentAvatarUrl,
    ).toBeNull();
  }
});
it.each(['bot|1767225601', 'bot|1767225601|a_7.X:-'])(
  'infers plausible Oscar dates for %s',
  (matchId) => {
    expect(
      normalizePage({ matchHistory: [{ ...bot, matchId }] }, '1', now).matches[0],
    ).toMatchObject({ playedAt: '2026-01-01T00:00:01.000Z', playedAtPrecision: 'inferred' });
  },
);
it.each(['bot|4102444800', 'bot|1767225601|x|y', 'bot|1767225601|', 'bot|1000000000'])(
  'keeps unreliable Oscar ID %s undated',
  (matchId) => {
    expect(
      normalizePage({ matchHistory: [{ ...bot, matchId }] }, '1', now).matches[0]?.playedAt,
    ).toBeNull();
  },
);
it('separates adaptive Oscar games, named bots and a human named Oscar', () => {
  const games = normalizePage(
    {
      matchHistory: [
        { ...bot, opponentName: 'Adaptive Elo', opponentEloRating: 'Adaptive Elo' },
        { ...bot, matchId: 'bot|1767225602', opponentName: 'Oscar', opponentEloRating: 840 },
        { ...bot, matchId: 'bot|1767225603', opponentName: 'Another bot' },
        { ...human, opponentName: 'Oscar' },
      ],
    },
    '1',
    now,
  ).matches;
  expect(games).toMatchObject([
    { opponentKind: 'oscar', opponentName: 'Oscar', opponentElo: null },
    { opponentKind: 'oscar', opponentElo: 840 },
    { opponentKind: 'other_bot' },
    { opponentKind: 'human', opponentElo: 900 },
  ]);
});
