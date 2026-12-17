import { version } from '../package.json';
import { Privacy, SyncNotice } from './Privacy';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  analyze,
  backupDue,
  type Account,
  type Filters,
  type Partition,
  type DuolingoBridgePort,
  type Status,
  type StoragePort,
  type Preferences,
} from '@dcs/shared';
import { pagesPerPause, pauseSeconds, readSlowSync, saveSlowSync } from '@dcs/browser/pacing';
import { reasons } from '@dcs/browser/messages';
import { DateHint } from './Insights';
import { Knight, Icon } from './Art';
import { Charts, Elo, Volume, Results, type Interval } from './Charts';
import { SummaryCards, Facts, ColorBalance } from './Stats';
import { Games } from './Games';
import { FilterBar } from './Filters';
import { Transfer } from './Transfer';
import { date, total } from './format';

const tabs = {
  Overview: 'home',
  Charts: 'bars',
  'Fun Facts': 'star',
  Games: 'board',
  'Sync & Backup': 'sync',
  Settings: 'settings',
} as const;
type View = keyof typeof tabs;
type Theme = NonNullable<Preferences['theme']>;
type Props = { db: StoragePort; bridge: DuolingoBridgePort };
function SyncPacing() {
  const [enabled, setEnabled] = useState<boolean>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    void readSlowSync().then(setEnabled, () => setError('Could not load the sync speed.'));
  }, []);
  async function change(value: boolean) {
    setSaving(true);
    setEnabled(value);
    setError('');
    try {
      await saveSlowSync(value);
    } catch {
      setEnabled(!value);
      setError('Could not save the sync speed. Try again.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="card settings">
      <h2>Sync speed</h2>
      <label className="switch-row">
        <input
          type="checkbox"
          role="switch"
          checked={enabled ?? true}
          disabled={enabled === undefined || saving}
          onChange={(e) => void change(e.target.checked)}
        />
        Slow sync
      </label>
      <p>
        Pause scrolling for {pauseSeconds} seconds every {pagesPerPause} pages of match history
        to spread out requests. This applies from the next sync. Account restrictions are still
        possible.
      </p>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function Dashboard({ db, bridge }: Props) {
  const [pictures, setPictures] = useState(() => localStorage.getItem('dcs-pictures') !== 'off');
  const [view, setView] = useState<View>('Overview');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [data, setData] = useState<Partition | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [captured, setCaptured] = useState<number>();
  useEffect(() => {
    if (captured === undefined) return;
    let timer: ReturnType<typeof setTimeout>;
    function scheduleDismissal() {
      clearTimeout(timer);
      if (!document.hidden) timer = setTimeout(() => setCaptured(undefined), 5000);
    }
    scheduleDismissal();
    document.addEventListener('visibilitychange', scheduleDismissal);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', scheduleDismissal);
    };
  }, [captured]);
  const [status, setStatus] = useState<Status>();
  const [filter, setFilter] = useState<Filters>({});
  const [windowSize, setWindow] = useState(10);
  const [interval, group] = useState<Interval>();
  const [theme, setTheme] = useState<Theme>(() => {
    const t = localStorage.getItem('dcs-theme');
    return t === 'light' || t === 'dark' ? t : 'auto';
  });
  const [now, setNow] = useState(() => new Date().toISOString());
  const selected = useRef<string>('');
  const generation = useRef(0);
  const lastEvent = useRef(0);
  const active = status?.phase === 'syncing';
  const account = data?.account;
  const games = data?.matches;
  const years = useMemo(
    () =>
      [
        ...new Set(
          (games ?? []).flatMap((g) => (g.playedAt ? [new Date(g.playedAt).getFullYear()] : [])),
        ),
      ].sort((a, b) => b - a),
    [games],
  );
  const r = useMemo(
    () => analyze(games ?? [], filter, now, data?.snapshots, windowSize),
    [games, filter, now, data?.snapshots, windowSize],
  );
  const load = useCallback(
    async (id?: string, reset = false) => {
      const token = ++generation.current;
      try {
        const list = await db.accounts();
        const preferred = id ?? (selected.current || localStorage.getItem('dcs-account'));
        const target = list.find((a) => a.accountId === preferred) ?? list[0];
        const d = target ? await db.read(target.accountId) : null;
        if (token !== generation.current) return;
        if (target && (reset || selected.current !== target.accountId)) {
          selected.current = target.accountId;
          localStorage.setItem('dcs-account', target.accountId);
          setFilter(target.preferences.filters ?? {});
          group(
            target.preferences.granularity === 'auto' ? undefined : target.preferences.granularity,
          );
        }
        setData(d);
        setAccounts(list);
        setReady(true);
      } catch {
        setError('Local history could not be opened. Reload to try again.');
        setReady(true);
      }
    },
    [db],
  );
  const lastBatch = useRef('');
  const update = useCallback(
    (s: Status) => {
      setStatus(s);
      setCaptured(s.phase === 'complete' || s.phase === 'empty' ? s.added : undefined);
      // A scroll tick updates progress without reading every game again.
      const batch =
        s.phase === 'syncing'
          ? JSON.stringify([s.accountId, s.username, s.scanned, s.stored, s.elo])
          : '';
      if (s.phase === 'syncing' && (!s.accountId || lastBatch.current === batch)) return;
      lastBatch.current = batch;
      setNow(new Date().toISOString());
      if (
        s.phase === 'syncing' ||
        s.phase === 'complete' ||
        s.phase === 'empty' ||
        s.phase === 'stopped' ||
        s.phase === 'halted'
      ) {
        void load(
          s.phase === 'syncing' || s.phase === 'complete' || s.phase === 'empty'
            ? (s.accountId ?? undefined)
            : undefined,
        );
      }
    },
    [load],
  );
  useEffect(() => {
    let alive = true;
    void load();
    const revision = lastEvent.current;
    const unsubscribe = bridge.subscribe((s) => {
      lastEvent.current++;
      update(s);
    });
    void bridge
      .command('status')
      .then((s) => {
        if (alive && lastEvent.current === revision) setStatus(s);
      })
      .catch(() => {
        if (alive) setError('Sync is unavailable. Reopen Chess Statistics to reconnect.');
      });
    const clock = setInterval(() => setNow(new Date().toISOString()), 60000);
    return () => {
      unsubscribe();
      alive = false;
      generation.current++;
      clearInterval(clock);
    };
  }, [bridge, update, load]);
  async function sync(action: 'full' | 'new' | 'stop') {
    setError('');
    const revision = lastEvent.current;
    try {
      const state = await bridge.command(action);
      if (lastEvent.current === revision) update(state);
    } catch {
      setError('Sync is unavailable. Reopen Chess Statistics to reconnect.');
    }
  }
  function preference(patch: Preferences) {
    if (account)
      void db
        .preferences(account.accountId, patch)
        .catch(() => setError('Unable to save preferences.'));
  }
  function change(f: Filters) {
    setFilter(f);
    preference({ filters: f });
  }
  function appearance(t: Theme) {
    setTheme(t);
    document.documentElement.dataset.theme = t;
    localStorage.setItem('dcs-theme', t);
    preference({ theme: t });
  }
  function go(to: View) {
    setView(to);
    document.documentElement.scrollTop = 0;
  }
  const reason = status?.reason;
  const login = reason === 'NOT_LOGGED_IN' || reason === 'AUTH_EXPIRED';
  const enroll = reason === 'CHESS_NOT_ENROLLED';
  const empty = status?.phase === 'empty' || (data && !data.matches.length);
  const intro = !games?.length && !empty && !reason && !active;
  const stored = games?.length ?? 0;
  const timeRange = Date.parse(r.daily.at(-1)?.key ?? '') - Date.parse(r.daily[0]?.key ?? '');
  const volume = {
    r,
    interval:
      interval ??
      (timeRange > 365 * 86400000 ? 'monthly' : timeRange > 90 * 86400000 ? 'weekly' : 'daily'),
    setInterval: (v: Interval) => {
      group(v);
      preference({ granularity: v });
    },
  };
  const transfer = {
    db,
    data,
    games: r.games,
    reload: async (id?: string) => {
      await load(id, !!id);
      if (id)
        await bridge
          .command('refresh')
          .catch(() => setError('Reopen the popup to refresh its saved match count.'));
    },
    busy: active,
  };
  const accountSelector = accounts.length > 1 && (
    <select
      aria-label="Account"
      disabled={active}
      value={account?.accountId}
      onChange={(e) => void load(e.target.value)}
    >
      {accounts.map((a) => (
        <option key={a.accountId} value={a.accountId}>
          {a.username ?? a.accountId}
        </option>
      ))}
    </select>
  );
  const controls = active ? (
    <button className="danger" onClick={() => void sync('stop')}>
      Stop
    </button>
  ) : (
    <>
      <button className="primary" onClick={() => void sync('new')}>
        <Icon name="refresh" size={20} />
        Sync New
      </button>
      <button onClick={() => void sync('full')}>Full Sync</button>
    </>
  );
  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <Icon name="rook" size={40} />
          Chess Statistics
        </div>
        <nav aria-label="Dashboard">
          {(Object.keys(tabs) as View[]).map((t) => (
            <button
              key={t}
              title={t}
              aria-current={view === t ? 'page' : undefined}
              onClick={() => go(t)}
            >
              <Icon name={tabs[t]} />
              <span>{t}</span>
            </button>
          ))}
          <Privacy />
        </nav>
        <div className="rail-foot">
          <Icon name="pawn" size={28} />
          <div>
            Stored locally <span className="version">v{version}</span>
            <small>
              <bdi>{account?.username ?? (account ? 'Account ' + account.accountId : '')}</bdi>
            </small>
          </div>
        </div>
      </aside>
      <main>
        <header className="top">
          <div>
            <h1>{view}</h1>
            {ready && data && <p>{total(stored)} stored</p>}
          </div>
          {stored > 0 && view !== 'Sync & Backup' && view !== 'Settings' && (
            <div className="actions">{controls}</div>
          )}
        </header>
        {captured !== undefined && (
          <div className="notice sync-toast" role="status">
            Sync complete · {captured.toLocaleString()} new {captured === 1 ? 'game' : 'games'} captured
          </div>
        )}
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        {active && status && (
          <div className="notice live" role="status">
            <div>
              <strong>
                <span className="spinner" aria-hidden="true" />
                {status.hidden ? 'Syncing in the background' : 'Syncing matches'}
              </strong>
              <p>
                {status.scanned} scanned · {status.added} new · {status.stored} stored ·{' '}
                {status.depth}% scrolled
              </p>
              <progress aria-label="Loading matches" />
              {status.hidden && (
                <p>
                  If importing slows down, keep match history visible in a{' '}
                  <button
                    className="link"
                    onClick={() =>
                      void bridge
                        .command('separate')
                        .catch(() => setError('Unable to move the history tab. Open it manually.'))
                    }
                  >
                    separate window
                  </button>
                  .
                </p>
              )}
            </div>
            {(!stored || view === 'Settings') && view !== 'Sync & Backup' && controls}
          </div>
        )}
        {!active && reason && (
          <section className="notice">
            <div>
              <h2>
                {login ? 'Sign in on the chess site' : enroll ? 'Start the Chess course' : 'Sync halted'}
              </h2>
              <p>{reasons[reason]}</p>
            </div>
            <div className="actions">
              {(login || enroll || reason === 'CHALLENGE_DETECTED') && (
                <a
                  className="button"
                  href={enroll ? 'https://www.duolingo.com/courses' : 'https://www.duolingo.com/'}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open chess site
                </a>
              )}
              <button onClick={() => void sync(stored ? 'new' : 'full')}>
                {enroll ? 'Re-check' : 'Retry Sync'}
              </button>
            </div>
          </section>
        )}
        {!ready ? (
          <p>Opening local history…</p>
        ) : (
          <>
            {stored > 0 && view !== 'Settings' && (
              <FilterBar
                years={years}
                value={filter}
                change={change}
                matchingCount={r.matchingCount}
              />
            )}
            {data && backupDue(data, now) && view === 'Overview' && (
              <div className="reminder">
                <Icon name="shield" size={24} />
                <span>Keep a copy of your games.</span>
                <button className="link" onClick={() => go('Sync & Backup')}>
                  Back up
                </button>
                <button
                  className="link"
                  aria-label="Dismiss reminder"
                  onClick={() =>
                    void db
                      .dismiss(data.account.accountId, new Date().toISOString())
                      .then(() => load())
                      .catch(() => setError('Unable to dismiss reminder.'))
                  }
                >
                  ×
                </button>
              </div>
            )}
            {view === 'Settings' ? (
              <>
                <section className="card settings">
                  <h2>Appearance</h2>
                  <label>
                    Theme
                    <select
                      value={theme}
                      onChange={(e) => appearance(e.target.value as Theme)}
                    >
                      <option value="auto">System default</option>
                      <option value="light">Light</option>
                      <option value="dark">Dark</option>
                    </select>
                  </label>
                </section>
                <section className="card settings">
                  <h2>Profile pictures</h2>
                  <label className="switch-row">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={pictures}
                      onChange={(e) => {
                        setPictures(e.target.checked);
                        localStorage.setItem('dcs-pictures', e.target.checked ? 'on' : 'off');
                      }}
                    />
                    Show profile pictures
                  </label>
                  <p>
                    Player pictures load from external image hosts. Turn this off to use initials. Run
                    Full Sync to restore missing pictures for older games.
                  </p>
                </section>
                <SyncPacing />
                {account && (
                  <section className="card settings">
                    <h2>After sync</h2>
                    {accountSelector}
                    <label className="switch-row">
                      <input
                        type="checkbox"
                        role="switch"
                        checked={!!account.preferences.returnAfterSync}
                        onChange={(e) => {
                          const returnAfterSync = e.target.checked;
                          setData(
                            (d) =>
                              d && {
                                ...d,
                                account: {
                                  ...d.account,
                                  preferences: { ...d.account.preferences, returnAfterSync },
                                },
                              },
                          );
                          void db.preferences(account.accountId, { returnAfterSync }).catch(() => {
                            setError('Unable to save preferences.');
                            void load();
                          });
                        }}
                      />
                      Return to Chess Statistics when sync finishes if I’m viewing match history
                    </label>
                  </section>
                )}
                <section className="card settings">
                  <h2>About</h2>
                  <p>Chess Statistics for Duolingo · v{version}</p>
                  <a
                    href="https://github.com/amirhoseinsalimi/duolingo-chess-stats"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    View project on GitHub ↗
                  </a>
                </section>
              </>
            ) : view === 'Sync & Backup' ? (
              <>
                <section className="card settings">
                  <h2>Sync matches</h2>
                  {accountSelector}
                  <p>Last sync · {account?.lastSyncAt ? date(account.lastSyncAt) : 'Never'}</p>
                  <p>
                    Sync New stops after 15 saved matches in a row. Full Sync checks your entire
                    history. Both use the signed-in account.
                  </p>
                  <SyncNotice />
                  <div className="actions">{controls}</div>
                </section>
                <section className="card settings">
                  <Transfer {...transfer} />
                </section>
              </>
            ) : !stored ? (
              <section className="welcome">
                <Knight />
                {intro ? (
                  <>
                    <h2>Welcome to Chess Statistics</h2>
                    <p>
                      See how you play, track your rating and uncover your best streaks with your
                      match history.
                    </p>
                    <SyncNotice />
                    <button className="primary" onClick={() => void sync('full')}>
                      <Icon name="refresh" size={22} />
                      Sync My Chess Matches
                    </button>
                  </>
                ) : active ? (
                  <>
                    <h2>Gathering your games</h2>
                    <p>Keep the history tab open. You can use other tabs while games load.</p>
                  </>
                ) : empty && !reason ? (
                  <>
                    <h2>No games played yet</h2>
                    <p>Your first match is the start of your stats.</p>
                    <div className="actions">
                      <a
                        className="button"
                        href="https://www.duolingo.com/chess-matches"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open Chess
                      </a>
                      <button onClick={() => void sync('full')}>Sync Again</button>
                    </div>
                  </>
                ) : null}
                {!active && <Transfer {...transfer} intro />}
                <div className="benefits">
                  <span>
                    <Icon name="bars" />
                    Win rates
                  </span>
                  <span>
                    <Icon name="fire" />
                    Streaks
                  </span>
                  <span>
                    <Icon name="trophy" />
                    Elo history
                  </span>
                </div>
              </section>
            ) : (
              <>
                {(view === 'Games' || filter.search) && (
                  <label className="search">
                    Search opponents
                    <input
                      type="search"
                      maxLength={256}
                      placeholder="Opponent name"
                      value={filter.search ?? ''}
                      onChange={(e) => setFilter({ ...filter, search: e.target.value })}
                    />
                  </label>
                )}
                {r.games.length === 0 ? (
                  <>
                    <section className="welcome">
                      <Icon name="target" size={72} />
                      <h2>No matches found</h2>
                      <p>
                        {r.matchingCount > 0
                          ? 'Increase the game count or select All games.'
                          : 'Try a wider date range or remove a filter.'}
                      </p>
                      <button onClick={() => change({})}>Reset All Filters</button>
                    </section>
                    {view === 'Charts' && <Elo r={r} />}
                  </>
                ) : (
                  <>
                    {filter.outcome && view !== 'Overview' && (
                      <small>
                        Showing {filter.outcome === 'loss' ? 'losses' : filter.outcome + 's'} only.
                        Before filtering by result · {r.rateScope.winRate}% wins,{' '}
                        {r.rateScope.lossRate}% losses, {r.rateScope.drawRate}% draws.
                      </small>
                    )}
                    {view === 'Overview' && (
                      <>
                        <SummaryCards r={r} count={stored} />
                        <ColorBalance r={r} />
                        <div className="overview">
                          <Volume {...volume} />
                          <Results r={r} filtered={!!filter.outcome} />
                        </div>
                        <section className="card">
                          <div className="row">
                            <h2>Recent games</h2>
                            <button className="link" onClick={() => go('Games')}>
                              View all
                            </button>
                          </div>
                          <Games pictures={pictures} recent games={r.games} />
                        </section>
                      </>
                    )}
                    {view === 'Charts' && (
                      <Charts {...volume} windowSize={windowSize} setWindow={setWindow} />
                    )}
                    {view === 'Fun Facts' && <Facts r={r} />}
                    {view === 'Games' && (
                      <section className="card">
                        <Games pictures={pictures} key={JSON.stringify(filter)} games={r.games} />
                      </section>
                    )}
                    {Boolean(r.inferred || r.undated) && (
                      <div className="footnote">
                        {r.inferred > 0 && <DateHint />}
                        {r.undated > 0 &&
                          total(r.undated) + ' without dates excluded from timelines.'}
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
