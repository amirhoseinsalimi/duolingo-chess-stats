import { describe, it, expect } from 'vitest';
import { analyze, filterSchema, sortGames, type Match } from '../../packages/shared/src';
import { game, now } from './fixtures';
const rows = [
  game(0, { userEloAfter: 810, userEloDelta: 10 }),
  game(1, { outcome: 'draw', playerColor: 'black', userEloAfter: 810, userEloDelta: 0 }),
  game(2, { outcome: 'loss', userEloAfter: 790, userEloDelta: -20 }),
  game(3, { playerColor: 'black', opponentKind: 'oscar', opponentId: null, opponentName: null }),
  game(4, { opponentElo: 1000 }),
];
const run = (games: Match[] = rows, filters = {}, window = 2) =>
  analyze(games, filters, now, [], window);
describe('filtered analytics', () => {
  it('takes the newest games after filtering and keeps chronological order', () => {
    const report = run([...rows].reverse(), {
      color: 'white',
      outcome: 'win',
      lastGames: { custom: 1 },
    });
    expect(report.matchingCount).toBe(2);
    expect(report.games.map((g) => g.matchId)).toEqual(['game-4']);
    expect(run(rows, { lastGames: { custom: 0 } }).games).toEqual([]);
    expect(run(rows, { lastGames: { custom: 99 } }).games).toHaveLength(5);
    expect(run(rows, { lastGames: { custom: 2 } }).games.map((g) => g.matchId)).toEqual([
      'game-3', 'game-4',
    ]);
    for (const custom of [-1, 1.5])
      expect(() => filterSchema.parse({ lastGames: { custom } })).toThrow();
  });
  it('prefers dated games and uses undated games only to fill the limit', () => {
    const history = [...rows, game(5, { playedAt: null }), game(6, { playedAt: null })];
    expect(run(history, { lastGames: { custom: 1 } }).games[0]?.matchId).toBe('game-4');
    expect(run(history, { lastGames: { custom: 6 } }).undated).toBe(1);
  });
  it('shows underlying rates when filtering results and recomputes other stats', () => {
    const a = run(rows, { outcome: 'win' });
    expect(a.summary.total).toBe(3);
    expect(a.rateScope).toMatchObject({ total: 5, winRate: 60, drawRate: 20, lossRate: 20 });
    expect(a.daily).toHaveLength(3);
    expect(a.facts.win.length).toBe(3);
  });
  it('searches and combines inclusive local dates, opponent and color', () => {
    const a = run(rows, {
      date: { preset: 'custom', start: '2026-03-25', end: '2026-03-26' },
      opponent: 'human',
      search: 'oscAR',
      color: 'white',
    });
    expect(a.games.map((m) => m.matchId)).toEqual(['game-2']);
    expect(run(rows, { opponent: 'oscar', search: 'Adaptive bot' }).summary.total).toBe(1);
    expect(run(rows, { date: { preset: 'single', start: '2026-03-24' } }).summary.total).toBe(1);
    expect(() =>
      filterSchema.parse({ date: { preset: 'custom', start: '2026-02-01', end: '2026-01-01' } }),
    ).toThrow();
  });
  it.each([
    ['today', 1],
    ['7d', 6],
    ['30d', 7],
    ['90d', 7],
    ['year', 7],
    ['all', 8],
  ])('handles %s across DST and excludes undated games except All Time', (preset, total) => {
    const list = [
      ...rows,
      game(6),
      game(-1),
      game(1, { playedAt: null, playedAtPrecision: 'unknown' }),
    ];
    expect(run(list, { date: { preset } }).summary.total).toBe(total);
  });
  it('respects local midnight and calendar-day streaks across a DST change', () => {
    const dates = [28, 29, 30].map((day) => new Date(2026, 2, day, 0, 1).toISOString());
    const a = run(dates.map((playedAt, i) => game(i, { playedAt })));
    expect(a.daily.map((d) => d.key)).toEqual(['2026-03-28', '2026-03-29', '2026-03-30']);
    expect(a.facts.daily.length).toBe(3);
  });
  it('computes streaks, rivals, Elo and rolling windows chronologically', () => {
    const a = run([...rows].reverse());
    expect(a.facts).toMatchObject({
      win: { length: 2 },
      loss: { length: 1 },
      unbeaten: { length: 2, start: rows[3]?.playedAt },
      currentWins: 2,
      daily: { length: 5 },
      frequentHuman: { total: 4, wins: 2 },
      highestBeaten: { opponentElo: 1000 },
      betterColor: 'white',
      biggestGain: { userEloDelta: 10 },
      biggestSwing: { userEloDelta: -20 },
    });
    expect(a.summary).toMatchObject({ netElo: -10, peakElo: 810, lowestElo: 790 });
    expect(a.byColor.black).toMatchObject({ total: 2, drawRate: 50 });
    expect(a.byOpponent.oscar.wins).toBe(1);
    expect(a.rolling.map((p) => p.winRate)).toEqual([100, 50, 0, 50, 100]);
    expect(a.elo.daily).toHaveLength(3);
    expect(a.elo.byColor.black).toHaveLength(1);
    expect(a.elo.byOpponent.human).toHaveLength(3);
    expect(a.monthly[0]).toMatchObject({ wins: 3, losses: 1, draws: 1 });
    expect(a.weekly).toHaveLength(1);
    expect(a.facts.bestWeekday).toBeNull();
  });
  it('uses last daily rating and at least three games per best weekday', () => {
    const a = run([
      game(0, { userEloAfter: 700 }),
      game(1, { playedAt: '2026-03-24T13:00:00.000Z', userEloAfter: 720 }),
      game(2, { playedAt: '2026-03-24T14:00:00.000Z', userEloAfter: 735 }),
    ]);
    expect(a.elo.daily[0]?.elo).toBe(735);
    expect(a.summary.netElo).toBe(35);
    expect(a.facts.bestWeekday?.total).toBe(3);
    expect(a.facts.mostActive?.total).toBe(3);
  });
  it('keeps global sync observations separate from match-specific filters', () => {
    const snaps = [
      { accountId: '1', observedAt: now, elo: 810 },
      { accountId: '1', observedAt: '2026-03-29T12:00:00.000Z', elo: 800 },
    ];
    const a = analyze([game(0)], {}, now, snaps);
    expect(a.observations.latest?.elo).toBe(810);
    expect(a.observations.change).toBe(10);
    expect(a.elo.series).toEqual([]);
    expect(a.summary.netElo).toBeNull();
    for (const filters of [
      { color: 'black' },
      { opponent: 'oscar' },
      { outcome: 'loss' },
      { search: 'rival' },
      { lastGames: { custom: 0 } },
    ] as const) {
      const report = analyze([game(0)], filters, now, snaps);
      expect(report.observations.series).toEqual([]);
      expect(report.accountRatings.series).toEqual(a.observations.series);
    }
    const daily = analyze([game(0)], { date: { preset: 'today' }, color: 'white' }, now, snaps);
    expect(daily.accountRatings.daily.map((p) => p.elo)).toEqual([810]);
    expect(daily.hasRatingsOutsideRange).toBe(true);
    expect(() => analyze(rows, {}, now, [{ ...snaps[0]!, accountId: '2' }])).toThrow();
  });
  it('handles sparse records and sorts missing Elo last', () => {
    expect(run([]).summary).toMatchObject({ total: 0, winRate: 0, peakElo: null });
    expect(run([game(1)]).facts.betterColor).toBeNull();
    expect(sortGames(rows, 'lowest')[0]?.userEloAfter).toBe(790);
    expect(sortGames(rows, 'loss')[0]?.userEloDelta).toBe(-20);
    expect(sortGames(rows, 'gain')[0]?.userEloDelta).toBe(10);
    expect(() => run(rows, {}, 0)).toThrow();
  });
});
it('keeps unknown dates out of streaks, rolling series and inferred calendar totals', () => {
  const undated = game(0, { playedAt: null, playedAtPrecision: 'unknown', outcome: 'loss' });
  const a = run([game(1), undated]);
  expect(a.undated).toBe(1);
  expect(a.summary.total).toBe(2);
  expect(a.facts.currentWins).toBe(1);
  expect(a.rolling).toHaveLength(1);
  expect(a.daily).toHaveLength(1);
});
it('calculates deltas only when the same game has both ratings', () => {
  const a = run([
    game(1, { userEloAfter: 830 }),
    game(2, { userEloBefore: 830, userEloAfter: 855 }),
    game(3, { userEloAfter: 845 }),
  ]);
  expect(a.facts.biggestDayGain?.netElo).toBe(25);
  expect(a.facts.biggestGain?.userEloDelta).toBe(25);
  expect(a.games[2]?.userEloDelta).toBeNull();
});
it('counts maximal color runs and never joins across filtered games or unknown colors', () => {
  const colors = [
    'white',
    'white',
    'black',
    'white',
    'unknown',
    'white',
    'black',
    'black',
  ] as const;
  const games = colors.map((playerColor, i) =>
    game(i, { playerColor, outcome: i === 2 ? 'loss' : 'win' }),
  );
  const a = run(games);
  expect(a.colorRuns.white).toMatchObject({
    longest: 2,
    start: games[0]?.playedAt,
    end: games[1]?.playedAt,
    counts: [2, 1, 0, 0, 0, 0],
  });
  expect(a.colorRuns.black).toMatchObject({
    longest: 2,
    start: games[6]?.playedAt,
    end: games[7]?.playedAt,
    counts: [1, 1, 0, 0, 0, 0],
  });
  expect(run(games, { color: 'white' }).colorRuns.white.longest).toBe(2);
  expect(run(games, { outcome: 'win' }).colorRuns.white.longest).toBe(2);
  expect(run(Array.from({ length: 9 }, (_, i) => game(i))).colorRuns.white).toMatchObject({
    longest: 9,
    counts: [0, 0, 0, 0, 0, 1],
  });
});
it('groups dated results by local hour at every time-of-day boundary', () => {
  const games = [0, 4, 5, 11, 12, 16, 17, 21, 22, 23].map((h, i) =>
    game(i, { playedAt: new Date(2026, 1, 2, h).toISOString(), outcome: i % 2 ? 'loss' : 'win' }),
  );
  games.push(game(10, { playedAt: null, playedAtPrecision: 'unknown' }));
  const r = run(games);
  expect(r.timeOfDay.map((s) => s.total)).toEqual([2, 2, 2, 4]);
  expect(r.timeOfDay.every((s) => s.winRate === 50)).toBe(true);
  expect(run([]).colorRuns.black.longest).toBe(0);
});
