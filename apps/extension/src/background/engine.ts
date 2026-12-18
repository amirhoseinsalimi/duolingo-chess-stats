import {
  normalizePage,
  normalizeDom,
  wireSchema,
  type StoragePort,
  type Match,
  type Snapshot,
} from '@dcs/shared';
import { acceptBatch, advance, halt, scan, type State } from './controller';

export async function consume(
  state: State,
  message: unknown,
  db: StoragePort,
  now: string,
): Promise<State> {
  if (state.status.phase !== 'syncing') return state;
  const parsed = wireSchema.safeParse(message);
  if (!parsed.success) return halt(state, 'SCHEMA_DRIFT');
  const event = parsed.data;
  let s = { ...state, status: { ...state.status } };
  if (event.type === 'failure') return halt(s, event.reason);
  if (event.type === 'tick') {
    s = advance(s, event.sample);
    if (s.status.phase === 'complete' && s.status.accountId) {
      await db.save({ accountId: s.status.accountId, lastSyncAt: now }, []);
      s.status.lastSyncAt = now;
    }
    return s;
  }
  if (event.type === 'identity') {
    if (s.status.accountId !== event.accountId) return halt(s, 'ACCOUNT_MISMATCH');
    s.status.username = event.username;
    await db.save({ accountId: event.accountId, username: event.username }, []);
    return s;
  }
  const accountId = event.type === 'page' ? event.accountId : s.status.accountId;
  if (!accountId) return halt(s, 'SCHEMA_DRIFT');
  if (s.status.accountId && s.status.accountId !== accountId) return halt(s, 'ACCOUNT_MISMATCH');
  if (!s.status.accountId) {
    const previous = (await db.accounts()).find((a) => a.accountId === accountId);
    s.status.accountId = accountId;
    s.status.username = previous?.username ?? null;
    s.status.lastSyncAt = previous?.lastSyncAt ?? null;
  }
  let games: Match[],
    snapshot: Snapshot | null = null,
    hasMore: boolean | null = null;
  try {
    if (event.type === 'page') {
      const data = normalizePage(event.data, accountId, now, event.dom, event.limit);
      games = data.matches;
      hasMore = data.hasMore;
      snapshot = data.snapshot;
      if (event.limit === 0 && games.length) return halt(s, 'SCHEMA_DRIFT');
    } else games = event.rows.map((row) => normalizeDom(row, accountId, now));
  } catch (e) {
    return halt(
      s,
      e instanceof Error && e.message === 'ACCOUNT_MISMATCH' ? 'ACCOUNT_MISMATCH' : 'SCHEMA_DRIFT',
    );
  }
  if (event.type === 'page' && event.username) s.status.username = event.username;
  const first = games[0];
  const { known, stored, ids } = await db.save(
    {
      accountId,
      ...(s.status.username ? { username: s.status.username } : {}),
      ...(first ? { checkpoint: { lastMatchId: first.matchId, updatedAt: now } } : {}),
    },
    games,
    snapshot && !s.sampled ? [snapshot] : [],
    s.status.mode === 'new' ? (ids, known) => scan(s, ids, known).count : undefined,
  );
  if (snapshot && !s.sampled) {
    s.status.elo = snapshot.elo;
    s.sampled = true;
  }
  s.status.stored = stored;
  if (event.type === 'page' && hasMore === null) return s;
  s = acceptBatch(s, ids, known, stored, hasMore);
  if (s.status.phase === 'complete' || s.status.phase === 'empty') {
    await db.save({ accountId, lastSyncAt: now }, []);
    s.status.lastSyncAt = now;
  }
  return s;
}
