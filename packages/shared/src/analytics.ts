import { filterSchema, localDay, rangeFor, sortGames, type Filters } from './filters';
import { instant, type Match, type Snapshot } from './model';

const percent = (n: number, total: number) => (total ? Math.round((n * 1000) / total) / 10 : 0);
function rates(wins: number, losses: number, draws: number) {
  const total = wins + losses + draws;
  return {
    total,
    wins,
    losses,
    draws,
    winRate: percent(wins, total),
    lossRate: percent(losses, total),
    drawRate: percent(draws, total),
  };
}
function summary(games: Match[]) {
  let wins = 0,
    losses = 0,
    draws = 0,
    sum = 0,
    deltas = 0,
    ratings = 0;
  let first: number | null = null,
    latestElo: number | null = null,
    peakElo: number | null = null,
    lowestElo: number | null = null;
  for (const g of games) {
    if (g.outcome === 'win') wins++;
    else if (g.outcome === 'loss') losses++;
    else draws++;
    if (g.userEloDelta !== null) {
      sum += g.userEloDelta;
      deltas++;
    }
    const value = g.userEloAfter;
    if (value === null) continue;
    if (g.playedAt) {
      ratings++;
      first ??= value;
      latestElo = value;
    }
    peakElo = Math.max(peakElo ?? value, value);
    lowestElo = Math.min(lowestElo ?? value, value);
  }
  const netElo = deltas
    ? sum
    : first !== null && latestElo !== null && ratings >= 2
      ? latestElo - first
      : null;
  return {
    ...rates(wins, losses, draws),
    netElo,
    latestElo,
    peakElo,
    lowestElo,
    deltaCount: deltas,
  };
}
function group<T>(items: readonly T[], key: (item: T) => string | null) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    if (k === null) continue;
    const bucket = groups.get(k);
    if (bucket) bucket.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}
const buckets = (groups: Map<string, Match[]>) =>
  Array.from(groups, ([key, list]) => ({ key, ...summary(list) }));
function best<T>(items: readonly T[], score: (item: T) => number | null) {
  let found: T | null = null,
    max = -Infinity;
  for (const item of items) {
    const value = score(item);
    if (value !== null && value >= max) {
      found = item;
      max = value;
    }
  }
  return found;
}
function streak<T>(
  items: readonly T[],
  date: (item: T) => string | null,
  continues: (item: T, previous: T | undefined) => boolean,
  resetTo = 0,
) {
  let current = 0,
    length = 0,
    start: string | null = null,
    end: string | null = null;
  for (const [i, item] of items.entries()) {
    current = continues(item, items[i - 1]) ? current + 1 : resetTo;
    if (current > 0 && current >= length) {
      length = current;
      start = date(items[i - current + 1]!);
      end = date(item);
    }
  }
  return { length, start, end, current };
}
function rolling(games: Match[], window: number) {
  const counts = { win: 0, loss: 0, draw: 0 };
  return games.map((game, i) => {
    counts[game.outcome]++;
    if (i >= window) counts[games[i - window]!.outcome]--;
    return {
      matchId: game.matchId,
      playedAt: game.playedAt,
      ...rates(counts.win, counts.loss, counts.draw),
    };
  });
}
function series(games: Match[]) {
  return games.flatMap((g) =>
    !g.playedAt || g.userEloAfter === null
      ? []
      : [{ matchId: g.matchId, playedAt: g.playedAt, elo: g.userEloAfter, delta: g.userEloDelta }],
  );
}
function closing<T>(items: T[], key: (point: T) => string | null) {
  const last = new Map<string, T>();
  for (const p of items) {
    const day = key(p);
    if (day) last.set(day, p);
  }
  return Array.from(last, ([day, p]) => ({ ...p, day }));
}
function observations(series: Snapshot[]) {
  const latest = series.at(-1) ?? null;
  return {
    series,
    latest,
    daily: closing(series, (p) => localDay(new Date(p.observedAt))),
    peak: best(series, (p) => p.elo),
    lowest: best(series, (p) => -p.elo),
    change: latest && series.length > 1 ? latest.elo - series[0]!.elo : null,
  };
}
const absolute = (n: number | null) => (n === null ? null : Math.abs(n));

function colorStreaks(history: readonly Match[], selected: readonly Match[]) {
  const distribution = () => ({
    longest: 0,
    start: null as string | null,
    end: null as string | null,
    counts: Array<number>(6).fill(0),
  });
  const runs = { white: distribution(), black: distribution() };
  const ids = new Set(selected.map((g) => g.matchId));
  let color: Match['playerColor'] = 'unknown',
    length = 0;
  function finish(endExclusive: number) {
    if (color === 'unknown' || !length) return;
    const bucket = runs[color];
    if (length >= bucket.longest) {
      bucket.longest = length;
      bucket.start = history[endExclusive - length]!.playedAt;
      bucket.end = history[endExclusive - 1]!.playedAt;
    }
    const index = Math.min(length, 6) - 1;
    bucket.counts[index] = (bucket.counts[index] ?? 0) + 1;
  }
  // Filtered-out games interrupt a run, even when only one color is selected.
  for (const [i, g] of history.entries()) {
    const next = g.playedAt && ids.has(g.matchId) ? g.playerColor : 'unknown';
    if (color !== next) {
      finish(i);
      color = next;
      length = 0;
    }
    length++;
  }
  finish(history.length);
  return runs;
}

export function analyze(
  input: readonly Match[],
  filters: Filters,
  now: string,
  snapshots: readonly Snapshot[] = [],
  window = 10,
) {
  if (!Number.isSafeInteger(window) || window < 1) throw new RangeError('INVALID_WINDOW');
  const account = input[0]?.accountId ?? snapshots[0]?.accountId;
  if (input.some((g) => g.accountId !== account) || snapshots.some((s) => s.accountId !== account))
    throw new Error('ACCOUNT_MISMATCH');
  const f = filterSchema.parse(filters);
  const range = rangeFor(f.date, new Date(instant.parse(now)));
  const search = f.search.toLowerCase();
  const dates = new Map<string, string>();
  function day(time: string | null) {
    if (!time) return null;
    let key = dates.get(time);
    if (!key) {
      key = localDay(new Date(time));
      dates.set(time, key);
    }
    return key;
  }
  const inRange = (time: string | null) => {
    if (!range) return true;
    const d = day(time);
    return !!d && d >= range.start && d <= range.end;
  };
  const scope = sortGames(
    input.filter(
      (g) =>
        (!f.color || g.playerColor === f.color) &&
        (!f.opponent || g.opponentKind === f.opponent) &&
        (!search ||
          (g.opponentKind === 'oscar' && 'adaptive bot'.includes(search)) ||
          (g.opponentName ?? (g.opponentKind === 'oscar' ? 'Oscar' : ''))
            .toLowerCase()
            .includes(search)) &&
        inRange(g.playedAt),
    ),
    'oldest',
  ).map((g) =>
    g.userEloDelta === null && g.userEloBefore !== null && g.userEloAfter !== null
      ? { ...g, userEloDelta: g.userEloAfter - g.userEloBefore }
      : g,
  );
  const matching = f.outcome ? scope.filter((g) => g.outcome === f.outcome) : scope;
  const limit = typeof f.lastGames === 'object' ? f.lastGames.custom : f.lastGames;
  function latest(rows: Match[]) {
    if (limit === undefined || limit >= rows.length) return rows;
    if (limit === 0) return [];
    // Oldest-first sorting puts undated games last. Prefer known dates for recency.
    const firstUndated = rows.findIndex((g) => !g.playedAt);
    const datedCount = firstUndated < 0 ? rows.length : firstUndated;
    return rows.slice(Math.max(0, datedCount - limit), Math.max(datedCount, limit));
  }
  const games = latest(matching);
  const dated = games.filter((g) => g.playedAt);
  const times = group(dated, (g) => {
    const hour = new Date(g.playedAt!).getHours();
    return hour < 5 || hour >= 22
      ? 'night'
      : hour < 12
        ? 'morning'
        : hour < 17
          ? 'afternoon'
          : 'evening';
  });
  const timeOfDay = ['morning', 'afternoon', 'evening', 'night'].map((key) =>
    summary(times.get(key) ?? []),
  );
  const colorRuns = colorStreaks(
    input.length === games.length ? games : sortGames(input, 'oldest'),
    dated,
  );
  const byDay = group(dated, (g) => day(g.playedAt));
  const daily = buckets(byDay);
  const weekday = (d: string) => (new Date(d).getUTCDay() + 6) % 7;
  const monday = (d: string) =>
    new Date(Date.parse(d) - weekday(d) * 86400000).toISOString().slice(0, 10);
  const weekly = buckets(group(dated, (g) => monday(day(g.playedAt)!)));
  const monthly = buckets(group(dated, (g) => day(g.playedAt)!.slice(0, 7)));
  const days = group(dated, (g) => String(weekday(day(g.playedAt)!)));
  const weekdays = Array.from({ length: 7 }, (_, i) => ({
    weekday: i,
    ...summary(days.get(String(i)) ?? []),
  }));
  const white = games.filter((g) => g.playerColor === 'white'),
    black = games.filter((g) => g.playerColor === 'black');
  const human = games.filter((g) => g.opponentKind === 'human'),
    oscar = games.filter((g) => g.opponentKind === 'oscar');
  const byColor = { white: summary(white), black: summary(black) };
  const byOpponent = {
    human: summary(human),
    oscar: summary(oscar),
    otherBot: summary(games.filter((g) => g.opponentKind === 'other_bot')),
  };
  const difference = byColor.white.wins * black.length - byColor.black.wins * white.length;
  const frequent = best(
    Array.from(
      group(
        human,
        (g) => g.opponentId ?? (g.opponentName ? 'name:' + g.opponentName : null),
      ).values(),
    ),
    (list) => list.length,
  );
  const line = series(dated);
  const win = streak(
    dated,
    (g) => g.playedAt,
    (g) => g.outcome === 'win',
  );
  const peak = best(games, (g) => g.userEloAfter),
    low = best(games, (g) => (g.userEloAfter === null ? null : -g.userEloAfter));
  const overall = summary(games);
  // The account chart follows sync dates. Match statistics must never attribute
  // a change in the account rating to a subset of games.
  const accountRatings = observations(
    snapshots
      .filter((p) => inRange(p.observedAt))
      .sort((a, b) => a.observedAt.localeCompare(b.observedAt)),
  );
  const filteredGames = games.length < matching.length || f.color || f.opponent || f.outcome || search;
  return {
    games,
    summary: overall,
    matchingCount: matching.length,
    rateScope: f.outcome ? summary(latest(scope)) : overall,
    undated: games.length - dated.length,
    inferred: games.filter((g) => g.playedAtPrecision === 'inferred').length,
    daily,
    weekly,
    monthly,
    weekdays,
    timeOfDay,
    colorRuns,
    byColor,
    byOpponent,
    rolling: rolling(dated, window),
    accountRatings,
    hasRatingsOutsideRange: accountRatings.series.length < snapshots.length,
    observations: filteredGames ? observations([]) : accountRatings,
    elo: {
      series: line,
      daily: closing(line, (p) => day(p.playedAt)),
      byColor: { white: series(white), black: series(black) },
      byOpponent: { oscar: series(oscar), human: series(human) },
    },
    facts: {
      win,
      currentWins: win.current,
      loss: streak(
        dated,
        (g) => g.playedAt,
        (g) => g.outcome === 'loss',
      ),
      unbeaten: streak(
        dated,
        (g) => g.playedAt,
        (g) => g.outcome !== 'loss',
      ),
      daily: streak(
        daily,
        (d) => d.key,
        (d, prev) => !prev || Date.parse(d.key) - Date.parse(prev.key) === 86400000,
        1,
      ),
      betterColor:
        !white.length || !black.length || !difference ? null : difference > 0 ? 'white' : 'black',
      whitePercent: percent(white.length, white.length + black.length),
      blackPercent: percent(black.length, white.length + black.length),
      peak,
      low,
      recovery: low && overall.latestElo !== null ? overall.latestElo - low.userEloAfter! : null,
      mostActive: best(daily, (d) => d.total),
      bestWeekday: best(weekdays, (d) => (d.total >= 3 ? d.wins / d.total : null)),
      biggestSwing: best(games, (g) => absolute(g.userEloDelta)),
      biggestDaySwing: best(daily, (d) => absolute(d.netElo)),
      biggestGain: best(games, (g) =>
        g.userEloDelta !== null && g.userEloDelta > 0 ? g.userEloDelta : null,
      ),
      biggestDayGain: best(daily, (d) => (d.netElo !== null && d.netElo > 0 ? d.netElo : null)),
      frequentHuman: frequent
        ? {
            opponentId: frequent[0]!.opponentId,
            opponentName: frequent.at(-1)!.opponentName,
            ...summary(frequent),
          }
        : null,
      highestBeaten: best(human, (g) => (g.outcome === 'win' ? g.opponentElo : null)),
    },
  };
}
