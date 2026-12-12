import { record, type Report } from './format';

export function DateHint() {
  return (
    <details className="date-hint">
      <summary>≈ How are dates estimated?</summary>
      <p>
        Duolingo includes a Unix timestamp in the match ID. We show it in your local time zone. We
        don’t know whether it marks the start or end of play, so a game near midnight or a time
        boundary may fall in the neighboring period. Games without a usable date stay in all-time
        totals.
      </p>
    </details>
  );
}
const periods = [
  ['Morning', '05–12'],
  ['Afternoon', '12–17'],
  ['Evening', '17–22'],
  ['Night', '22–05'],
] as const;
export function TimeOfDay({ r }: { r: Report }) {
  return (
    <section className="card insight">
      <h2>Time of day performance</h2>
      <p>Win rate by local time{r.inferred ? ' · Estimated times' : ''}</p>
      <div className="periods">
        {r.timeOfDay.map((s, i) => (
          <div key={i} className="period">
            <div>
              <strong>{periods[i]![0]}</strong>
              <small>{periods[i]![1]} h</small>
            </div>
            <div>
              <svg aria-hidden="true" width="100%" height="12">
                <rect width="100%" height="12" rx="6" fill="var(--line)" />
                <rect width={s.winRate + '%'} height="12" rx="6" fill="var(--green)" />
              </svg>
              <small>{s.total ? record(s) : 'No games'}</small>
            </div>
            <strong>{s.total ? s.winRate + '%' : '—'}</strong>
          </div>
        ))}
      </div>
      <small>Each period ends when the next begins. The night period spans midnight.</small>
    </section>
  );
}
