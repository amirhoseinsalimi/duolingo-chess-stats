import { z } from 'zod';
import { color, kind, outcome, type Match } from './model';
import { cleanText } from './unicode';

const dateFilter = z
  .discriminatedUnion('preset', [
    z.strictObject({
      preset: z.enum([
        'all',
        'today',
        '7d',
        '30d',
        '90d',
        'week',
        'lastWeek',
        'month',
        'lastMonth',
        'year',
        'lastYear',
      ]),
    }),
    z.strictObject({ preset: z.literal('calendarYear'), year: z.int().min(1000).max(9999) }),
    z.strictObject({ preset: z.literal('single'), start: z.iso.date() }),
    z.strictObject({ preset: z.literal('custom'), start: z.iso.date(), end: z.iso.date() }),
  ])
  .refine((d) => d.preset !== 'custom' || d.start <= d.end);
export const gameCounts = [10, 20, 30] as const;
export const filterSchema = z.strictObject({
  date: dateFilter.default({ preset: 'all' }),
  lastGames: z.union([
    z.literal(gameCounts),
    z.strictObject({ custom: z.int().nonnegative() }),
  ]).optional(),
  color: color.optional(),
  opponent: kind.optional(),
  outcome: outcome.optional(),
  search: z.string().max(256).transform(cleanText).default(''),
});
export type Filters = z.input<typeof filterSchema>;
const pad = (n: number) => String(n).padStart(2, '0');
export function localDay(date: Date) {
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
}
export function rangeFor(date: z.output<typeof dateFilter>, now: Date) {
  if (date.preset === 'all') return null;
  if (date.preset === 'single') return { start: date.start, end: date.start };
  if (date.preset === 'custom') return { start: date.start, end: date.end };
  const y = now.getFullYear(),
    m = now.getMonth(),
    d = now.getDate();
  const range = (start: Date, end = now) => ({ start: localDay(start), end: localDay(end) });
  const monday = d - ((now.getDay() + 6) % 7);
  switch (date.preset) {
    case 'week':
      return range(new Date(y, m, monday));
    case 'lastWeek':
      return range(new Date(y, m, monday - 7), new Date(y, m, monday - 1));
    case 'month':
      return range(new Date(y, m, 1));
    case 'lastMonth':
      return range(new Date(y, m - 1, 1), new Date(y, m, 0));
    case 'lastYear':
      return range(new Date(y - 1, 0, 1), new Date(y, 0, 0));
    case 'calendarYear':
      return range(new Date(date.year, 0, 1), new Date(date.year, 11, 31));
  }
  const days = { today: 1, '7d': 7, '30d': 30, '90d': 90 };
  const start =
    date.preset === 'year'
      ? new Date(now.getFullYear(), 0, 1)
      : new Date(now.getFullYear(), now.getMonth(), now.getDate() - days[date.preset] + 1);
  return { start: localDay(start), end: localDay(now) };
}
type Order = 'newest' | 'oldest' | 'highest' | 'lowest' | 'gain' | 'loss';
export function sortGames(games: readonly Match[], order: Order) {
  const field =
    order === 'newest' || order === 'oldest'
      ? 'playedAt'
      : order === 'highest' || order === 'lowest'
        ? 'userEloAfter'
        : 'userEloDelta';
  const asc = order === 'oldest' || order === 'lowest' || order === 'loss';
  return [...games].sort((a, b) => {
    const x = a[field],
      y = b[field];
    if (x === y) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return (x < y ? -1 : 1) * (asc ? 1 : -1);
  });
}
