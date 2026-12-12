import type { analyze, Match } from '@dcs/shared';
export type Report = ReturnType<typeof analyze>;
export type Summary = Report['summary'];
export const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const sign = (value: number) => (value > 0 ? '+' + value : String(value));
export const human = (m: Match) =>
  m.opponentName ??
  (m.opponentKind === 'oscar'
    ? 'Oscar'
    : m.opponentKind === 'other_bot'
      ? 'Bot'
      : 'Unknown player');
export const pretty = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const full = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const short = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });
export const date = (v?: string | null) => (v ? full.format(new Date(v)) : 'Unknown date');
export const day = (v: string) => short.format(new Date(v.length === 10 ? v + 'T12:00:00' : v));
export const record = (s: Summary) => s.wins + 'W · ' + s.losses + 'L · ' + s.draws + 'D';
export const total = (n: number) => n.toLocaleString() + (n === 1 ? ' match' : ' matches');
