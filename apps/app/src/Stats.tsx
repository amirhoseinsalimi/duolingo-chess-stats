import { Icon } from './Art';
import { date, days, human, record, sign, total, type Report } from './format';

export function ColorBalance({ r }: { r: Report }) {
  const white = r.byColor.white.total,
    black = r.byColor.black.total;
  const diff = Math.abs(white - black);
  const missing = r.summary.total - white - black;
  return (
    <section className="card balance">
      <div>
        <h2>Piece color</h2>
        <p>
          {!white && !black
            ? 'No recorded colors'
            : diff === 0
              ? 'You played equally often as White and Black.'
              : 'You played ' +
                diff.toLocaleString() +
                (diff === 1 ? ' more game' : ' more games') +
                ' as ' +
                (white > black ? 'White' : 'Black') +
                '.'}
        </p>
        {missing > 0 && <small>{total(missing)} with no recorded color</small>}
      </div>
      <div className="balance-counts">
        <strong>
          White · {white.toLocaleString()} <small>({r.facts.whitePercent}%)</small>
        </strong>
        <strong>
          Black · {black.toLocaleString()} <small>({r.facts.blackPercent}%)</small>
        </strong>
      </div>
    </section>
  );
}
export function SummaryCards({ r, count }: { r: Report; count: number }) {
  const s = r.summary,
    obs = r.observations;
  const elo = s.latestElo ?? obs.latest?.elo,
    peak = s.peakElo ?? obs.peak?.elo;
  const delta = s.netElo ?? obs.change;
  const values = [
    [
      'board',
      'Matches',
      s.total.toLocaleString(),
      s.total === count ? 'All games' : 'of ' + count + ' saved',
    ],
    [
      'trophy',
      'Latest Elo',
      elo ?? '—',
      elo == null
        ? 'No samples'
        : (s.latestElo === null ? 'At sync' : 'After game') +
          (delta == null ? '' : ' · ' + sign(delta)),
    ],
    [
      'target',
      'Peak Elo',
      peak ?? '—',
      peak == null ? 'No samples' : s.peakElo === null ? 'Observed at sync' : 'In selection',
    ],
    ['fire', 'Win streak', r.facts.currentWins, 'Best · ' + r.facts.win.length],
  ] as const;
  return (
    <div className="metrics">
      {values.map(([icon, title, value, desc]) => (
        <section className="card metric" key={title}>
          <Icon name={icon} size={38} />
          <div>
            <h2>{title}</h2>
            <strong>{value}</strong>
            <small>{desc}</small>
          </div>
        </section>
      ))}
    </div>
  );
}

export function Facts({ r }: { r: Report }) {
  const f = r.facts;
  function span(s: Pick<typeof f.win, 'start' | 'end'>) {
    return s.start === s.end && s.start
      ? date(s.start)
      : s.start && s.end
        ? date(s.start) + ' – ' + date(s.end)
        : 'No qualifying games';
  }
  const first = r.observations.lowest;
  const list = [
    ['fire', 'Longest win streak', total(f.win.length), span(f.win)],
    ['shield', 'Unbeaten run', total(f.unbeaten.length), span(f.unbeaten)],
    ['board', 'Longest losing streak', total(f.loss.length), span(f.loss)],
    [
      'star',
      'Daily streak',
      f.daily.length + (f.daily.length === 1 ? ' day' : ' days'),
      f.daily.length ? f.daily.start + ' – ' + f.daily.end : 'No dated games',
    ],
    ...(['white', 'black'] as const).map((color) => {
      const run = r.colorRuns[color];
      return [
        'pawn',
        'Longest streak as ' + (color === 'white' ? 'White' : 'Black'),
        total(run.longest),
        span(run),
      ] as const;
    }),
    [
      'pawn',
      'Better color',
      f.betterColor ?? (r.byColor.black.total && r.byColor.white.total ? 'Tie' : '—'),
      `White · ${r.byColor.white.total} (${f.whitePercent}%) · ${r.byColor.white.winRate}% wins\nBlack · ${r.byColor.black.total} (${f.blackPercent}%) · ${r.byColor.black.winRate}% wins`,
    ],
    [
      'target',
      'Adaptive bot rivalry',
      total(r.byOpponent.oscar.total),
      record(r.byOpponent.oscar) +
        '\nWin rate vs. Adaptive bot · ' +
        (r.byOpponent.oscar.total ? r.byOpponent.oscar.winRate + '%' : '—') +
        '\nvs. other players · ' +
        (r.byOpponent.human.total ? r.byOpponent.human.winRate + '%' : '—'),
    ],
    [
      'bars',
      'Most active day',
      f.mostActive?.key ?? '—',
      f.mostActive ? total(f.mostActive.total) + ' · ' + record(f.mostActive) : 'No dated games',
    ],
    [
      'trophy',
      'Best weekday',
      f.bestWeekday ? days[f.bestWeekday.weekday] : '—',
      f.bestWeekday
        ? f.bestWeekday.winRate + '% wins · ' + total(f.bestWeekday.total)
        : 'Requires 3 games on a weekday',
    ],
    [
      'board',
      'Most frequent rival',
      f.frequentHuman?.opponentName ?? f.frequentHuman?.opponentId ?? '—',
      f.frequentHuman ? record(f.frequentHuman) : 'No player matches',
    ],
    [
      'star',
      'Highest-rated rival beaten',
      f.highestBeaten ? human(f.highestBeaten) : '—',
      f.highestBeaten ? f.highestBeaten.opponentElo + ' Elo' : 'No rated wins',
    ],
    ...(f.peak || r.observations.peak
      ? ([
          [
            'trophy',
            'Peak Elo',
            f.peak?.userEloAfter ?? r.observations.peak?.elo,
            date(f.peak?.playedAt ?? r.observations.peak?.observedAt) +
              (f.peak ? '' : ' · Sync snapshot'),
          ],
          [
            'bars',
            'Lowest Elo',
            f.low?.userEloAfter ?? first?.elo,
            date(f.low?.playedAt ?? first?.observedAt) +
              (first && !f.low ? ' · Sync snapshot' : '') +
              ' · Recovery ' +
              sign(f.recovery ?? (r.observations.latest?.elo ?? 0) - (first?.elo ?? 0)),
          ],
        ] as const)
      : []),
    ...(
      [
        ['Largest game gain', f.biggestGain],
        ['Largest game swing', f.biggestSwing],
      ] as const
    ).flatMap(([title, g]) =>
      g
        ? [
            [
              'target',
              title,
              sign(g.userEloDelta!) + ' Elo',
              human(g) + ' · ' + date(g.playedAt),
            ] as const,
          ]
        : [],
    ),
    ...(
      [
        ['Largest daily gain', f.biggestDayGain],
        ['Largest daily swing', f.biggestDaySwing],
      ] as const
    ).flatMap(([title, d]) =>
      d ? [['bars', title, sign(d.netElo!) + ' Elo', d.key] as const] : [],
    ),
  ] as const;
  return (
    <div className="facts">
      {list.map(([icon, label, value, description]) => (
        <section className="card" key={label}>
          <Icon name={icon} size={42} />
          <h2>{label}</h2>
          <strong>{value}</strong>
          <p>{description}</p>
        </section>
      ))}
    </div>
  );
}
