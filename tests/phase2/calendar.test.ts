import { it, expect } from 'vitest';
import { rangeFor, filterSchema } from '../../packages/shared/src';

it.each([
  ['week', '2025-12-29', '2026-01-02'],
  ['lastWeek', '2025-12-22', '2025-12-28'],
  ['month', '2026-01-01', '2026-01-02'],
  ['lastMonth', '2025-12-01', '2025-12-31'],
  ['lastYear', '2025-01-01', '2025-12-31'],
  ['year', '2026-01-01', '2026-01-02'],
])('resolves %s in local calendar time', (preset, start, end) => {
  const { date } = filterSchema.parse({ date: { preset } });
  expect(rangeFor(date, new Date(2026, 0, 2, 12))).toEqual({ start, end });
});
it('supports explicit years and leap months', () => {
  expect(
    rangeFor(filterSchema.parse({ date: { preset: 'calendarYear', year: 2024 } }).date, new Date()),
  ).toEqual({ start: '2024-01-01', end: '2024-12-31' });
  expect(
    rangeFor(filterSchema.parse({ date: { preset: 'lastMonth' } }).date, new Date(2024, 2, 1)),
  ).toEqual({ start: '2024-02-01', end: '2024-02-29' });
});
