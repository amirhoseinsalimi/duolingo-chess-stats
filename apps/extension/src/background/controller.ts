import type { Reason, Status, Sample } from '@dcs/shared';
export const historyUrl = 'https://www.duolingo.com/chess-matches';
export const knownThreshold = 15;
export const settledTicks = 3;
export const jitter = (random: number) => 1200 + Math.floor(random * 1301);
export interface State {
  status: Status;
  run: string;
  tab: number;
  documentId: string | null;
  started: number;
  seen: string[];
  consecutive: number;
  attempts: number;
  morePages: boolean;
  triedSeparate: boolean;
  height: number;
  rows: number;
  waiting: number;
  lastActivity: number;
  sampled: boolean;
}
export function initial(): State {
  return {
    status: {
      phase: 'idle',
      reason: null,
      mode: null,
      accountId: null,
      username: null,
      elo: null,
      scanned: 0,
      added: 0,
      stored: 0,
      depth: 0,
      hidden: false,
      lastSyncAt: null,
    },
    run: '',
    tab: -1,
    documentId: null,
    started: 0,
    seen: [],
    consecutive: 0,
    attempts: 0,
    morePages: false,
    triedSeparate: false,
    height: 0,
    rows: 0,
    waiting: 0,
    lastActivity: 0,
    sampled: false,
  };
}
export function begin(mode: 'new' | 'full', run: string, tab: number, now: number): State {
  const s = initial();
  return {
    ...s,
    run,
    tab,
    started: now,
    lastActivity: now,
    status: { ...s.status, mode, phase: 'syncing' },
  };
}
export function finish(
  s: State,
  phase: 'complete' | 'empty' | 'stopped' | 'halted',
  reason: Reason | null = null,
): State {
  if (s.status.phase !== 'syncing') return s;
  return { ...s, seen: [], status: { ...s.status, phase, reason, hidden: false } };
}
export const halt = (s: State, reason: Reason) => finish(s, 'halted', reason);
export const stop = (s: State) => finish(s, 'stopped');

export function scan(s: State, ids: string[], known: string[]) {
  const seen = new Set(s.seen),
    existing = new Set(known);
  let { consecutive } = s;
  let { scanned, added } = s.status;
  let count = 0;
  for (const id of ids) {
    count++;
    if (seen.has(id)) continue;
    seen.add(id);
    scanned++;
    if (existing.has(id)) consecutive++;
    else {
      added++;
      consecutive = 0;
    }
    if (s.status.mode === 'new' && consecutive >= knownThreshold) break;
  }
  return { count, seen, scanned, added, consecutive };
}
export function acceptBatch(
  s: State,
  ids: string[],
  known: string[],
  stored: number,
  hasMore: boolean | null,
): State {
  if (s.status.phase !== 'syncing') return s;
  const { seen, scanned, added, consecutive } = scan(s, ids, known);
  const next = {
    ...s,
    seen: [...seen],
    morePages: hasMore === true,
    consecutive,
    waiting: 0,
    attempts: scanned === s.status.scanned ? s.attempts : 0,
    status: { ...s.status, stored, scanned, added },
  };
  if (!scanned && hasMore === false) return stored ? halt(next, 'SCHEMA_DRIFT') : finish(next, 'empty');
  if (hasMore === false || (s.status.mode === 'new' && consecutive >= knownThreshold))
    return finish(next, 'complete');
  return next;
}
export function advance(s: State, sample: Sample): State {
  if (s.status.phase !== 'syncing') return s;
  const { depth, hidden, pending, bottom, height, rows } = sample;
  const next = { ...s, status: { ...s.status, depth, hidden } };
  if (hidden && !s.morePages) return { ...next, attempts: 0 };
  if (pending || !s.status.scanned || !rows) {
    next.waiting++;
    if (next.waiting >= 15) return halt(next, pending ? 'STALLED' : 'SCHEMA_DRIFT');
    return { ...next, attempts: 0 };
  }
  const settled = bottom && height === s.height && rows === s.rows && hidden === s.status.hidden;
  const attempts = settled ? s.attempts + 1 : 0;
  const updated = { ...next, height, rows, attempts, waiting: 0 };
  if (s.morePages) return attempts >= 15 ? halt(updated, 'STALLED') : updated;
  return attempts >= settledTicks ? finish(updated, 'complete') : updated;
}
export function redirect(url: string, hasHistory: boolean): Reason | null {
  const u = new URL(url);
  if (u.origin !== 'https://www.duolingo.com') return 'TAB_NAVIGATED_AWAY';
  if (/^\/chess-matches(?:\/|$)/.test(u.pathname)) return null;
  if (/^\/(?:log-in|login|register|welcome)?\/?$/.test(u.pathname)) return 'NOT_LOGGED_IN';
  if (!hasHistory && /^\/(learn|courses)(\/|$)/.test(u.pathname)) return 'CHESS_NOT_ENROLLED';
  return 'TAB_NAVIGATED_AWAY';
}
