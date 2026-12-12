import { z } from 'zod';
import {
  identifier,
  instant,
  matchSchema,
  outcome,
  color,
  rating,
  snapshotSchema,
  type Match,
} from './model';
import { stripUnsafeKeys } from './prototype';
import { cleanText } from './unicode';
import { isAvatar } from './urls';

const adaptiveLabel = /^adaptive\s+elo$/i;
const name = z.string().max(256).transform(cleanText).nullish();
const avatar = z.string().max(2048).nullish().catch(null);
const row = z.object({
  matchId: identifier.optional(),
  playedAt: instant.optional(),
  profile: z.boolean(),
  adaptive: z.boolean().optional(),
  opponentName: name,
  opponentId: identifier.nullish(),
  opponentElo: rating.nullish(),
  avatarUrl: avatar,
  outcome,
  playerColor: color.optional(),
});
const raw = z.object({
  matchId: identifier,
  opponentType: z.enum(['pvp', 'bot']),
  userColor: z.enum(['white', 'black']),
  result: outcome,
  outcome: z.enum(['white', 'black', 'draw']),
  opponentId: identifier.nullish(),
  opponentName: name,
  opponentEloRating: z.union([rating, z.string().trim().regex(adaptiveLabel)]).nullish(),
  opponentAvatarInfo: z.object({ avatarUrl: avatar }).nullish().catch(null),
});
export const pageSchema = z.object({
  matchHistory: z.array(raw).max(500),
  paginationToken: z.string().min(1).max(4096).nullish(),
  eloRating: rating.nullish(),
});
const unavailable = {
  userEloAfter: null,
  userEloBefore: null,
  userEloDelta: null,
  moveCount: null,
  durationSeconds: null,
  terminationReason: null,
  matchUrl: null,
};
function safeAvatar(value: string | null | undefined) {
  return value && isAvatar(value) ? value : null;
}

// The second field is consistent with Unix seconds. Its exact event semantics are unknown.
function inferredTime(item: z.infer<typeof raw>, accountId: string, capturedAt: string) {
  if (item.opponentType === 'bot') return botTime(item.matchId, capturedAt);
  const [prefix, seconds, ...participants] = item.matchId.split('|');
  if (
    prefix !== item.opponentType ||
    !seconds ||
    !/^\d{10}$/.test(seconds) ||
    participants.length !== 2 ||
    !participants.every((v) => /^\d+$/.test(v))
  )
    return null;
  if (prefix === 'pvp' && /^\d+$/.test(accountId) && !participants.includes(accountId))
    throw new Error('ACCOUNT_MISMATCH');
  if (prefix === 'pvp' && item.opponentId && !participants.includes(item.opponentId))
    throw new Error('SCHEMA_DRIFT');
  return plausibleTime(seconds, capturedAt);
}

function plausibleTime(seconds: string, capturedAt: string) {
  const ms = Number(seconds) * 1000;
  return ms >= Date.UTC(2020, 0, 1) && ms <= Date.parse(capturedAt)
    ? new Date(ms).toISOString()
    : null;
}

function botTime(id: string, capturedAt: string) {
  const seconds = /^bot\|(\d{10})(?:\|[a-zA-Z0-9._:-]+)?$/.exec(id)?.[1];
  return seconds ? plausibleTime(seconds, capturedAt) : null;
}

// Repair old labels and dates on read, without rewriting the original records.
export function normalizeStoredBot(game: Match): Match {
  if (game.opponentKind === 'human') return game;
  if (game.opponentName && adaptiveLabel.test(game.opponentName)) {
    game = { ...game, opponentKind: 'oscar', opponentName: 'Oscar' };
  }
  if (game.opponentKind === 'oscar' && !game.opponentName)
    game = { ...game, opponentName: 'Oscar' };
  if (
    game.opponentKind !== 'oscar' ||
    game.playedAt !== null ||
    game.playedAtPrecision !== 'unknown'
  )
    return game;
  const playedAt = botTime(game.matchId, game.capturedAt);
  return playedAt ? { ...game, playedAt, playedAtPrecision: 'inferred' } : game;
}

export function normalizeDom(input: unknown, accountId: string, capturedAt: string): Match {
  const d = row.parse(stripUnsafeKeys(input));
  if (!d.matchId && !d.playedAt) throw new Error('MISSING_MATCH_IDENTITY');
  const oscar = !d.profile && d.adaptive === true;
  if (!oscar && !d.profile && !d.opponentId) throw new Error('UNKNOWN_OPPONENT');
  if (!d.matchId && !oscar && !d.opponentId) throw new Error('MISSING_OPPONENT_ID');
  return matchSchema.parse({
    ...unavailable,
    schemaVersion: 1,
    accountId,
    capturedAt,
    source: 'dom',
    matchId:
      d.matchId ??
      [
        'dom',
        Date.parse(d.playedAt!),
        d.opponentId ?? 'bot',
        d.playerColor ?? 'unknown',
        d.outcome,
      ].join('|'),
    playedAt: d.playedAt ?? null,
    playedAtPrecision: d.playedAt ? 'timestamp' : 'unknown',
    playerColor: d.playerColor ?? 'unknown',
    outcome: d.outcome,
    opponentKind: oscar ? 'oscar' : 'human',
    opponentId: d.opponentId ?? null,
    opponentName: oscar ? 'Oscar' : d.opponentName || null,
    opponentElo: d.opponentElo ?? null,
    opponentAvatarUrl: safeAvatar(d.avatarUrl),
  });
}

export function normalizePage(
  input: unknown,
  accountId: string,
  capturedAt: string,
  dom: unknown[] = [],
  limit = 20,
) {
  identifier.parse(accountId);
  instant.parse(capturedAt);
  const data = pageSchema.parse(stripUnsafeKeys(input));
  const rows = z.array(row).max(500).parse(stripUnsafeKeys(dom));
  // A rendered row usually lacks a match ID. Join only unambiguous human pairs.
  const byId = new Map<string, z.infer<typeof row> | null>();
  const byPair = new Map<string, z.infer<typeof row> | null>();
  const pair = (id: string, result: string) => JSON.stringify([id, result]);
  for (const d of rows) {
    if (d.matchId) byId.set(d.matchId, byId.has(d.matchId) ? null : d);
    else if (d.profile && d.opponentId) {
      const key = pair(d.opponentId, d.outcome);
      byPair.set(key, byPair.has(key) ? null : d);
    }
  }
  const seen = new Set<string>();
  for (const m of data.matchHistory) {
    if (!m.opponentId) continue;
    const key = pair(m.opponentId, m.result);
    if (seen.has(key)) byPair.delete(key);
    seen.add(key);
  }
  const matches = data.matchHistory.map((item): Match => {
    const expected =
      item.outcome === 'draw' ? 'draw' : item.userColor === item.outcome ? 'win' : 'loss';
    if (item.result !== expected) throw new Error('SCHEMA_DRIFT');
    const bot = item.opponentType === 'bot';
    const candidate = byId.has(item.matchId)
      ? byId.get(item.matchId)
      : !bot && item.opponentId
        ? byPair.get(pair(item.opponentId, item.result))
        : undefined;
    const d =
      candidate &&
      candidate.outcome === item.result &&
      (!candidate.opponentId || !item.opponentId || candidate.opponentId === item.opponentId) &&
      (bot ? !candidate.profile : candidate.profile || !!candidate.opponentId)
        ? candidate
        : undefined;
    if (!bot && typeof item.opponentEloRating === 'string') throw new Error('SCHEMA_DRIFT');
    const botName = item.opponentName || d?.opponentName;
    const oscar =
      bot && (!botName || botName.toLowerCase() === 'oscar' || adaptiveLabel.test(botName));
    const inferred = inferredTime(item, accountId, capturedAt);
    const time = d?.playedAt ?? inferred;
    return matchSchema.parse({
      ...unavailable,
      schemaVersion: 1,
      accountId,
      capturedAt,
      matchId: item.matchId,
      source: d ? 'merged' : 'network',
      playedAt: time,
      playedAtPrecision: d?.playedAt ? 'timestamp' : time ? 'inferred' : 'unknown',
      outcome: item.result,
      playerColor: item.userColor,
      opponentKind: !bot ? 'human' : oscar ? 'oscar' : 'other_bot',
      opponentId: item.opponentId ?? d?.opponentId ?? null,
      opponentName: oscar ? 'Oscar' : botName || null,
      opponentElo:
        typeof item.opponentEloRating === 'string'
          ? null
          : (item.opponentEloRating ?? d?.opponentElo ?? null),
      opponentAvatarUrl: safeAvatar(item.opponentAvatarInfo?.avatarUrl) ?? safeAvatar(d?.avatarUrl),
    });
  });
  return {
    matches,
    hasMore: limit === 0 ? null : data.paginationToken != null,
    snapshot:
      data.eloRating == null
        ? null
        : snapshotSchema.parse({ accountId, elo: data.eloRating, observedAt: capturedAt }),
  };
}
