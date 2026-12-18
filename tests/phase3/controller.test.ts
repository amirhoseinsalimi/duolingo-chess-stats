import { it, expect } from 'vitest';
import {
  begin,
  advance,
  acceptBatch,
  halt,
  redirect,
  jitter,
  initial,
  stop,
} from '../../apps/extension/src/background/controller';

const run = () => begin('new', 'run', 7, 100);
const ids = (n: number) => Array.from({ length: n }, (_, i) => String(i));
const sample = { depth: 100, height: 800, rows: 20, bottom: true, pending: false, hidden: false };
it('stops at 15 consecutive known distinct IDs across pages, resetting after a new match', () => {
  let s = acceptBatch(run(), ids(13), ids(13), 13, true);
  expect(s.status.phase).toBe('syncing');
  s = acceptBatch(s, ['12', 'new', '13', '14'], ['12', '13', '14'], 16, true);
  expect(s.status).toMatchObject({ scanned: 16, added: 1 });
  expect(s.consecutive).toBe(2);
  const more = ids(13).map((x) => 'k' + x);
  expect(acceptBatch(s, more, more, 29, true).status.phase).toBe('complete');
});
it('keeps full sync going until exhausted and protects empty history', () => {
  const full = begin('full', 'run', 7, 100);
  expect(acceptBatch(full, ids(20), ids(20), 20, true).status.phase).toBe('syncing');
  expect(acceptBatch(full, [], [], 0, false).status.phase).toBe('empty');
  expect(acceptBatch(full, [], [], 23, false).status.phase).toBe('halted');
  expect(acceptBatch(full, ['1'], [], 1, false).status.phase).toBe('complete');
});
it('uses settled bottom attempts only for DOM history without pagination data', () => {
  let s = acceptBatch(run(), ['1'], [], 1, null);
  for (let i = 0; i < 5; i++) s = advance(s, { ...sample, pending: true });
  expect(s.status.phase).toBe('syncing');
  s = advance(advance(s, sample), sample);
  const larger = { ...sample, height: 900 };
  s = advance(advance(advance(s, larger), larger), larger);
  expect(s.status.phase).toBe('syncing');
  expect(advance(s, larger).status.phase).toBe('complete');
  expect(advance(s, { ...larger, hidden: true }).status.phase).toBe('syncing');
});
it('never treats a missing history response as zero matches', () => {
  let s = run();
  for (let i = 0; i < 30; i++) s = advance(s, sample);
  expect(s.status).toMatchObject({ phase: 'halted', reason: 'SCHEMA_DRIFT' });
});
it.each([
  'RATE_LIMIT_429',
  'AUTH_EXPIRED',
  'ACCOUNT_MISMATCH',
  'CHALLENGE_DETECTED',
  'NOT_LOGGED_IN',
  'CHESS_NOT_ENROLLED',
  'SCHEMA_DRIFT',
  'TAB_CLOSED',
  'TAB_NAVIGATED_AWAY',
] as const)('halts once and ignores late pages after %s', (reason) => {
  const s = halt(run(), reason);
  expect(s.status).toMatchObject({ phase: 'halted', reason });
  expect(acceptBatch(s, ['1'], [], 1, false)).toEqual(s);
  expect(advance(s, sample)).toEqual(s);
  expect(stop(s)).toEqual(s);
});
it('stops without losing counters and bounds jitter', () => {
  const s = stop(acceptBatch(run(), ['1'], [], 1, true));
  expect(s.status).toMatchObject({ phase: 'stopped', added: 1 });
  expect(stop(initial())).toEqual(initial());
  expect(jitter(0)).toBe(1200);
  expect(jitter(0.99999)).toBe(2500);
});
it('distinguishes login, course redirects and user navigation', () => {
  expect(redirect('https://www.duolingo.com/log-in', false)).toBe('NOT_LOGGED_IN');
  expect(redirect('https://www.duolingo.com/learn', false)).toBe('CHESS_NOT_ENROLLED');
  expect(redirect('https://www.duolingo.com/learn', true)).toBe('TAB_NAVIGATED_AWAY');
  expect(redirect('https://www.duolingo.com/chess-matches', true)).toBeNull();
  expect(redirect('https://example.test/chess-matches', false)).toBe('TAB_NAVIGATED_AWAY');
});

it('never completes at a stationary bottom when Duolingo has another page', () => {
  let s = acceptBatch(begin('full', 'run', 7, 100), ids(20), [], 20, true);
  for (let i = 0; i < 6; i++) s = advance(s, sample);
  expect(s.status.phase).toBe('syncing');
  for (let i = 0; i < 15; i++) s = advance(s, sample);
  expect(s.status).toMatchObject({ phase: 'halted', reason: 'STALLED', stored: 20 });
});
