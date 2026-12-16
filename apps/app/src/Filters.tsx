import { useState } from 'react';
import { gameCounts, localDay, type Filters } from '@dcs/shared';
export function FilterBar({
  value: f,
  change,
  years,
  matchingCount,
}: {
  years: number[];
  matchingCount: number;
  value: Filters;
  change: (f: Filters) => void;
}) {
  const [blank, setBlank] = useState(false);
  const custom = typeof f.lastGames === 'object' ? f.lastGames.custom : undefined;
  const day = f.date ?? { preset: 'all' };
  const today = localDay(new Date());
  function setPreset(key: string) {
    const preset = key as NonNullable<Filters['date']>['preset'];
    if (/^\d{4}$/.test(key)) {
      change({ ...f, date: { preset: 'calendarYear', year: Number(key) } });
      return;
    }
    if (preset === 'calendarYear') return;
    change({
      ...f,
      date:
        preset === 'custom'
          ? { preset, start: today, end: today }
          : preset === 'single'
            ? { preset, start: today }
            : { preset },
    });
  }
  return (
    <section className="filters" aria-label="Filter games">
      <label>
        Date
        <select
          value={day.preset === 'calendarYear' ? day.year : day.preset}
          onChange={(e) => setPreset(e.target.value)}
        >
          {Object.entries({
            all: 'All time',
            today: 'Today',
            '7d': 'Last 7 days',
            '30d': 'Last 30 days',
            '90d': 'Last 90 days',
            week: 'This week',
            lastWeek: 'Last week',
            month: 'This month',
            lastMonth: 'Last month',
            year: 'This year',
            lastYear: 'Last year',
            single: 'Single day',
            custom: 'Date range',
          }).map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
          <optgroup label="Calendar year">
            {[...new Set([...years, ...(day.preset === 'calendarYear' ? [day.year] : [])])].map(
              (year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ),
            )}
          </optgroup>
        </select>
      </label>
      {(['color', 'opponent', 'outcome'] as const).map((key) => (
        <label key={key}>
          {{ color: 'Piece color', opponent: 'Opponent', outcome: 'Outcome' }[key]}
          <select
            value={f[key] ?? ''}
            onChange={(e) => change({ ...f, [key]: e.target.value || undefined })}
          >
            {Object.entries(
              {
                color: { '': 'Both colors', white: 'White', black: 'Black' },
                opponent: { '': 'Everyone', oscar: 'Adaptive bot', human: 'Other players' },
                outcome: { '': 'All results', win: 'Win', loss: 'Loss', draw: 'Draw' },
              }[key],
            ).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      ))}
      <label>
        Game count
        <select
          value={custom === undefined ? String(f.lastGames ?? '') : 'custom'}
          onChange={(e) => {
            const value = e.target.value;
            setBlank(false);
            if (value === 'custom') {
              const current = typeof f.lastGames === 'number' ? f.lastGames : matchingCount;
              change({ ...f, lastGames: { custom: Math.min(current, matchingCount) } });
            } else {
              change({ ...f, lastGames: gameCounts.find((n) => String(n) === value) });
            }
          }}
        >
          <option value="">All games</option>
          {gameCounts.map((n) => (
            <option key={n} value={n} disabled={n > matchingCount}>
              Last {n}{f.lastGames === n && n > matchingCount ? ' (' + matchingCount + ')' : ''}
            </option>
          ))}
          <option value="custom">Custom</option>
        </select>
      </label>
      <button className="link" onClick={() => change({})}>
        Reset
      </button>
      {custom !== undefined && (
        <div className="game-limit">
          <label>
            Last
            <input
              aria-label="Last games"
              type="number"
              inputMode="numeric"
              min={0}
              max={matchingCount}
              step={1}
              value={blank ? '' : Math.min(custom, matchingCount)}
              onFocus={(e) => e.target.select()}
              onBlur={() => setBlank(false)}
              onChange={(e) => {
                const n = e.target.valueAsNumber;
                setBlank(Number.isNaN(n));
                if (Number.isNaN(n)) return;
                const count = Math.max(0, Math.min(Math.trunc(n), matchingCount));
                change({ ...f, lastGames: { custom: count } });
              }}
            />
          </label>
          <span>of {matchingCount.toLocaleString()} matching {matchingCount === 1 ? 'game' : 'games'}</span>
        </div>
      )}
      {'start' in day && (
        <div className="range">
          <label>
            {day.preset === 'single' ? 'Day' : 'From'}
            <input
              type="date"
              value={day.start}
              onChange={(e) => {
                const start = e.target.value;
                if (!start) return;
                change({
                  ...f,
                  date:
                    day.preset === 'single'
                      ? { ...day, start }
                      : { ...day, start, end: start > day.end ? start : day.end },
                });
              }}
            />
          </label>
          {day.preset === 'custom' && (
            <label>
              To
              <input
                type="date"
                value={day.end}
                min={day.start}
                onChange={(e) => {
                  if (e.target.value >= day.start)
                    change({ ...f, date: { ...day, end: e.target.value } });
                }}
              />
            </label>
          )}
        </div>
      )}
    </section>
  );
}
