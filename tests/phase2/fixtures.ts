import { normalizePage, type Match } from '../../packages/shared/src';
export const now = '2026-03-30T12:00:00.000Z';
export const human = {
  matchId: 'pvp|1767225600|1|2',
  userColor: 'white',
  result: 'win',
  outcome: 'white',
  opponentId: '2',
  opponentName: 'OscarFan',
  opponentType: 'pvp',
  opponentEloRating: 900,
  opponentAvatarInfo: { avatarUrl: 'https://d3gq3s1iyyx31w.cloudfront.net/a.png' },
};
export const bot = {
  matchId: 'bot|1767225601|1',
  userColor: 'black',
  result: 'draw',
  outcome: 'draw',
  opponentType: 'bot',
  opponentName: null,
  opponentId: null,
  opponentEloRating: null,
  opponentAvatarInfo: null,
};
export const page = { matchHistory: [bot, human], eloRating: 800, paginationToken: 'synthetic' };
export function game(id: number, overrides: Partial<Match> = {}): Match {
  const base = normalizePage(page, '1', now).matches[1]!;
  return {
    ...base,
    opponentAvatarUrl: null,
    matchId: 'game-' + id,
    playedAt: new Date(Date.UTC(2026, 2, 24 + id, 12)).toISOString(),
    playedAtPrecision: 'timestamp',
    ...overrides,
  };
}
