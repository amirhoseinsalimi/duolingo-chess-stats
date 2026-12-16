import { TimeOfDay } from './Insights';
import { useEffect, useRef, useState } from 'react';

import { date, day, days, human, record, sign, type Report, type Summary } from './format';

const colors = ['var(--green)', 'var(--red)', 'var(--hare)'];
const labels = ['Wins', 'Losses', 'Draws'];
function Legend({ names = labels, palette = colors }: { names?: string[]; palette?: string[] }) {
  return (
    <div className="legend">
      {names.map((n, i) => (
        <span key={n}>
          <svg aria-hidden="true" width="12" height="12">
            <circle r="6" cx="6" cy="6" fill={palette[i]} />
          </svg>
          {n}
        </span>
      ))}
    </div>
  );
}
type Point = { label: string; detail: string; values: (number | null)[] };
function Plot({
  points,
  title,
  mode,
  palette = colors,
}: {
  points: Point[];
  title: string;
  mode: 'bars' | 'trend' | 'rating';
  palette?: string[];
}) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(520);
  const [index, setIndex] = useState<number | null>(null);
  const [focused, focus] = useState(false);
  useEffect(() => {
    if (!host.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(200, entry.contentRect.width));
    });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  const n = points.length;
  const bars = mode === 'bars';
  const values = points.flatMap((p) => p.values.filter((v) => v !== null));
  const highest = bars
    ? points.reduce(
        (max, p) =>
          Math.max(
            max,
            p.values.reduce<number>((a, b) => a + (b ?? 0), 0),
          ),
        0,
      )
    : values.reduce((max, v) => Math.max(max, v), 0);
  const lowest = values.reduce((min, v) => Math.min(min, v), highest);
  const step =
    mode === 'trend'
      ? 25
      : Math.max(1, Math.ceil((highest - (mode === 'rating' ? lowest : 0)) / 4));
  const base = mode === 'rating' ? Math.max(0, Math.floor((lowest + highest - 4 * step) / 2)) : 0;
  const left = 48,
    span = width - left - 20,
    top = 16,
    height = 174;
  const x = (i: number) => left + span * (bars || n === 1 ? (i + 0.5) / n : i / (n - 1));
  const y = (v: number) => top + height * (1 - (v - base) / (step * 4));
  const ticks =
    bars && n <= 6 && points.every((p) => p.label.length <= 2)
      ? n
      : Math.min(n, Math.max(2, Math.floor(span / 82)));
  const selected = Math.min(index ?? n - 1, n - 1);
  const current = points[selected];
  return (
    <div ref={host} className="plot">
      {!n ? (
        <p className="quiet">No dated games in this selection.</p>
      ) : (
        <>
          <svg
            viewBox={`0 0 ${width} 228`}
            role="img"
            aria-label={title + ' · ' + n + ' points. Use the slider to inspect each point.'}
          >
            {Array.from({ length: 5 }, (_, i) => (
              <g key={i}>
                <line
                  x1={left}
                  x2={width - 15}
                  y1={y(base + step * i)}
                  y2={y(base + step * i)}
                  stroke="var(--line)"
                  strokeWidth="2"
                />
                <text x={left - 9} y={y(base + step * i) + 5} textAnchor="end">
                  {base + i * step}
                  {mode === 'trend' ? '%' : ''}
                </text>
              </g>
            ))}
            {Array.from({ length: ticks }, (_, i) => {
              const j = ticks === 1 ? 0 : Math.round(((n - 1) * i) / (ticks - 1));
              return (
                <text
                  key={i}
                  x={Math.min(width - 32, Math.max(34, x(j)))}
                  y="218"
                  textAnchor="middle"
                >
                  {points[j]?.label}
                </text>
              );
            })}
            {bars
              ? points.map((p, i) => {
                  let total = 0;
                  const w = Math.min(48, (span / n) * 0.7);
                  return (
                    <g key={i}>
                      {p.values.map((v, k) => {
                        if (!v) return null;
                        const bottom = y(total);
                        total += v;
                        return (
                          v > 0 && (
                            <rect
                              key={k}
                              x={x(i) - w / 2}
                              y={y(total)}
                              width={w}
                              height={bottom - y(total)}
                              rx={Math.min(5, w / 5, (bottom - y(total)) / 4)}
                              fill={palette[k]}
                            />
                          )
                        );
                      })}
                    </g>
                  );
                })
              : palette.map((color, k) => {
                  const coords = points.flatMap((p, i) =>
                    Number.isFinite(p.values[k]) ? [{ i, v: p.values[k]! }] : [],
                  );
                  return (
                    <g key={color}>
                      <polyline
                        stroke={color}
                        fill="none"
                        strokeWidth="2"
                        points={coords.map(({ i, v }) => x(i) + ',' + y(v)).join(' ')}
                      />
                      {coords
                        .filter(({ i }) => n < 45 || i === selected)
                        .map(({ i, v }) => (
                          <circle
                            key={i}
                            cx={x(i)}
                            cy={y(v)}
                            r={index === i ? 5 : 3.75}
                            strokeWidth="2"
                            stroke={color}
                            fill={color}
                          />
                        ))}
                    </g>
                  );
                })}
            {index !== null && (
              <line
                x1={x(selected)}
                x2={x(selected)}
                y1={top}
                y2={top + height}
                stroke="var(--muted)"
                strokeDasharray="4 4"
              />
            )}
          </svg>
          <input
            aria-label={title + ' values'}
            type="range"
            min={0}
            max={n - 1}
            value={selected}
            aria-valuetext={current?.detail}
            onFocus={() => {
              focus(true);
              setIndex(selected);
            }}
            onBlur={() => {
              focus(false);
              setIndex(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setIndex(null);
            }}
            onChange={(e) => setIndex(Number(e.target.value))}
            onPointerLeave={() => {
              if (!focused) setIndex(null);
            }}
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = (e.clientX - rect.left) / rect.width;
              setIndex(
                Math.max(
                  0,
                  Math.min(n - 1, bars ? Math.floor(n * ratio) : Math.round((n - 1) * ratio)),
                ),
              );
            }}
          />
          {current && index !== null && (
            <div className={'tip ' + (selected < n / 2 ? 'right' : '')}>{current.detail}</div>
          )}
        </>
      )}
    </div>
  );
}
function counts(s: Summary) {
  return [s.wins, s.losses, s.draws];
}
export function Results({ r, filtered }: { r: Report; filtered: boolean }) {
  const s = r.rateScope;
  let start = 0;
  return (
    <section className="card results">
      <h2>Match results</h2>
      {filtered && <p>Rates for all {s.total} results before the outcome filter.</p>}
      <div className="donut">
        <svg viewBox="0 0 140 140" aria-hidden="true">
          {counts(s).map((count, i) => {
            const fraction = (count / s.total) * 100,
              offset = start;
            start += fraction;
            return (
              <circle
                key={i}
                cx="70"
                cy="70"
                r="58"
                pathLength="100"
                fill="none"
                stroke={colors[i]}
                strokeWidth="19"
                transform="rotate(-90 70 70)"
                strokeDasharray={fraction + ' ' + (100 - fraction)}
                strokeDashoffset={-offset}
              />
            );
          })}
        </svg>
        <div>
          <strong>{s.winRate}%</strong>Win rate
        </div>
      </div>
      <div className="split">
        {labels.map((v, i) => (
          <div key={v}>
            <b>{counts(s)[i]}</b>
            <span>{v}</span>
            <small>{[s.winRate, s.lossRate, s.drawRate][i]}%</small>
          </div>
        ))}
      </div>
    </section>
  );
}

export type Interval = 'daily' | 'weekly' | 'monthly';
export function Volume({
  r,
  interval,
  setInterval,
}: {
  r: Report;
  interval: Interval;
  setInterval: (k: Interval) => void;
}) {
  const list = r[interval];
  return (
    <section className="card volume">
      <div className="row">
        <h2>Games played</h2>
        <select
          aria-label="Group games by"
          value={interval}
          onChange={(e) => setInterval(e.target.value as Interval)}
        >
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
      </div>
      <Legend />
      <Plot
        mode="bars"
        title="Games played"
        points={list.map((s) => ({
          label: interval === 'monthly' ? s.key : day(s.key),
          detail: s.key + ' · ' + s.total + ' games · ' + record(s) + ' · ' + s.winRate + '% wins',
          values: counts(s),
        }))}
      />
      <small>
        {interval === 'weekly' ? 'Weeks start on Monday. ' : ''}Only periods with games are shown.
      </small>
    </section>
  );
}
export function Elo({ r }: { r: Report }) {
  const [daily, setDaily] = useState(false);
  const [split, setSplit] = useState('overall');
  const observed = !r.elo.series.length;
  const colorsBy = ['var(--macaw)', 'var(--purple)'];
  const name = split === 'color' ? ['White', 'Black'] : ['Adaptive bot', 'Other players'];
  const matchById = new Map(r.games.map((g) => [g.matchId, g]));
  const points: Point[] = observed
    ? (daily ? r.accountRatings.daily : r.accountRatings.series).map((p) => ({
        label: day(p.observedAt),
        detail: date(p.observedAt) + ' · ' + p.elo + ' Elo at sync',
        values: [p.elo],
      }))
    : (daily ? r.elo.daily : r.elo.series).map((p) => {
        const g = matchById.get(p.matchId)!;
        const k =
          split === 'color'
            ? g.playerColor === 'white'
              ? 0
              : g.playerColor === 'black'
                ? 1
                : -1
            : g.opponentKind === 'oscar'
              ? 0
              : g.opponentKind === 'human'
                ? 1
                : -1;
        return {
          label: day(g.playedAt!),
          detail: [
            date(g.playedAt),
            p.elo + ' Elo',
            p.delta === null ? null : sign(p.delta),
            g.playerColor,
            human(g),
            g.outcome,
          ]
            .filter(Boolean)
            .join(' · '),
          values: split === 'overall' ? [p.elo] : [k === 0 ? p.elo : null, k === 1 ? p.elo : null],
        };
      });
  return (
    <section className="card">
      <div className="row">
        <h2>Elo progression</h2>
        <div className="actions">
          {!observed && !daily && (
            <select
              aria-label="Compare Elo"
              value={split}
              onChange={(e) => setSplit(e.target.value)}
            >
              <option value="overall">Overall</option>
              <option value="color">White vs. Black</option>
              <option value="opponent">Adaptive bot vs. Players</option>
            </select>
          )}
          <select
            aria-label="Elo frequency"
            value={daily ? 'daily' : 'each'}
            onChange={(e) => {
              setDaily(e.target.value === 'daily');
              setSplit('overall');
            }}
          >
            <option value="each">{observed ? 'By sync' : 'By match'}</option>
            <option value="daily">Daily closing</option>
          </select>
        </div>
      </div>
      {observed ? (
        <p>
          <strong>Overall account Elo.</strong> Each sync records one rating for your whole account.
          Only the date filter applies here, using the sync date. You can’t isolate Elo changes
          by opponent, piece color, result or number of games.
        </p>
      ) : (
        split !== 'overall' && <Legend names={name} palette={colorsBy} />
      )}
      {points.length ? (
        <Plot
          title="Elo progression"
          mode="rating"
          palette={observed || split === 'overall' ? colorsBy.slice(0, 1) : colorsBy}
          points={points}
        />
      ) : (
        <p className="quiet">
          {r.hasRatingsOutsideRange
            ? 'No ratings were recorded during these dates. Choose All time to see your Elo history.'
            : 'No ratings recorded yet. Sync to start tracking your Elo.'}
        </p>
      )}
    </section>
  );
}
function Comparison({ title, rows }: { title: string; rows: [string, Summary][] }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {rows.map(([label, s]) => (
        <div key={label} className="comparison">
          <div className="row">
            <strong>
              {label} · {s.total}
            </strong>
            <b>{s.total ? s.winRate + '% wins' : '—'}</b>
          </div>
          <svg viewBox="0 0 300 12" aria-hidden="true">
            <rect width="300" height="12" fill="var(--line)" />
            {counts(s).map(
              (v, i) =>
                s.total > 0 && (
                  <rect
                    key={i}
                    x={
                      (counts(s)
                        .slice(0, i)
                        .reduce((a, b) => a + b, 0) *
                        300) /
                      s.total
                    }
                    width={(v * 300) / s.total}
                    height="12"
                    fill={colors[i]}
                  />
                ),
            )}
          </svg>
          <small>
            {record(s)}
            {s.total > 0 && (
              <>
                {' '}
                · {s.lossRate}% losses · {s.drawRate}% draws
              </>
            )}
            {s.netElo !== null ? ' · ' + sign(s.netElo) + ' Elo' : ''}
          </small>
        </div>
      ))}
    </section>
  );
}
function Calendar({ r }: { r: Report }) {
  const [offset, setOffset] = useState(0);
  const last = r.daily.at(-1)?.key;
  const first = r.daily[0]?.key;
  const [hover, setHover] = useState('');
  if (!last || !first) return null;
  const ms = 86400000;
  const byDay = new Map(r.daily.map((s) => [s.key, s]));
  const max = Math.max(1, ...r.daily.map((d) => d.total));
  const lastSunday = Date.parse(last) + ((7 - new Date(last).getUTCDay()) % 7) * ms;
  const page = Math.min(offset, Math.floor((lastSunday - Date.parse(first)) / (182 * ms)));
  const end = lastSunday - page * 182 * ms;
  return (
    <section className="card">
      <div className="row">
        <h2>Activity calendar</h2>
        <div className="actions">
          <button
            className="link"
            disabled={end - 181 * ms <= Date.parse(first)}
            onClick={() => {
              setHover('');
              setOffset(page + 1);
            }}
          >
            Earlier
          </button>
          <button
            className="link"
            disabled={!page}
            onClick={() => {
              setHover('');
              setOffset(page - 1);
            }}
          >
            Later
          </button>
        </div>
      </div>
      <p>
        {new Date(end - 181 * ms).toISOString().slice(0, 10)} –{' '}
        {new Date(end).toISOString().slice(0, 10)}
      </p>
      <div className="calendar">
        {Array.from({ length: 182 }, (_, i) => {
          const key = new Date(end - (181 - i) * ms).toISOString().slice(0, 10);
          const s = byDay.get(key);
          const label = key + ' · ' + (s ? record(s) : 'No games');
          const level = s ? Math.ceil((4 * s.total) / max) : 0;
          return (
            <span key={key} className={'level' + level} title={label}>
              {s ? (
                <button
                  aria-label={label}
                  onFocus={() => setHover(label)}
                  onMouseEnter={() => setHover(label)}
                  onClick={() => setHover(label)}
                />
              ) : null}
            </span>
          );
        })}
      </div>
      <small>{hover || 'Monday through Sunday · Darker squares show more games.'}</small>
    </section>
  );
}
function ColorRuns({ r }: { r: Report }) {
  const { white, black } = r.colorRuns;
  const palette = ['var(--macaw)', 'var(--purple)'];
  return (
    <section className="card insight">
      <h2>Consecutive color streaks</h2>
      <p>
        Longest run · White {white.longest || '—'} · Black {black.longest || '—'}
      </p>
      <Legend names={['White', 'Black']} palette={palette} />
      <Plot
        title="Consecutive color streaks"
        mode="bars"
        palette={palette}
        points={
          !white.longest && !black.longest
            ? []
            : white.counts.map((w, i) => {
                const label = i === 5 ? '6+' : String(i + 1);
                const b = black.counts[i]!;
                return {
                  label,
                  values: [w, b],
                  detail:
                    label +
                    (i === 0 ? ' game' : ' games') +
                    ' in a row · White × ' +
                    w +
                    ' · Black × ' +
                    b,
                };
              })
        }
      />
      <small>
        Bars count runs by length in games. A color change, unknown color or filtered-out game
        breaks a run. Only dated games are ordered.
      </small>
    </section>
  );
}
export function Charts({
  r,
  interval,
  setInterval,
  windowSize,
  setWindow,
}: {
  r: Report;
  interval: Interval;
  setInterval: (v: Interval) => void;
  windowSize: number;
  setWindow: (v: number) => void;
}) {
  return (
    <>
      <Volume {...{ r, interval, setInterval }} />
      <Elo r={r} />
      <section className="card">
        <div className="row">
          <h2>Rolling results</h2>
          <select
            aria-label="Rolling window"
            value={windowSize}
            onChange={(e) => setWindow(Number(e.target.value))}
          >
            <option value="10">10 games</option>
            <option value="20">20 games</option>
          </select>
        </div>
        <Legend />
        <Plot
          title="Rolling results"
          mode="trend"
          points={r.rolling.map((g, i) => ({
            label: '#' + (i + 1),
            values: [g.winRate, g.lossRate, g.drawRate],
            detail:
              date(g.playedAt) +
              ' · ' +
              g.winRate +
              '% wins · ' +
              g.lossRate +
              '% losses · ' +
              g.drawRate +
              '% draws',
          }))}
        />
      </section>
      <div className="two">
        <Comparison
          title="By piece color"
          rows={[
            ['White', r.byColor.white],
            ['Black', r.byColor.black],
          ]}
        />
        <Comparison
          title="By opponent"
          rows={[
            ['Adaptive bot', r.byOpponent.oscar],
            ['Other players', r.byOpponent.human],
          ]}
        />
      </div>
      <div className="two">
        <ColorRuns r={r} />
        <TimeOfDay r={r} />
      </div>
      <div className="two">
        <section className="card">
          <h2>Games by weekday</h2>
          <Legend />
          <Plot
            mode="bars"
            title="Games by weekday"
            points={r.weekdays.map((s, i) => ({
              label: days[i]!,
              values: counts(s),
              detail: days[i] + ' · ' + record(s) + ' · ' + s.winRate + '% wins',
            }))}
          />
        </section>
        <Calendar key={r.daily[0]?.key} r={r} />
      </div>
    </>
  );
}
