import { useRef, useState } from 'react';
import {
  parseBackup,
  encodeBackup,
  localDay,
  type Match,
  type StoragePort,
  type Partition,
} from '@dcs/shared';
import { total } from './format';

function download(text: string, name: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function csv(games: Match[]) {
  const keys = [
    'matchId',
    'playedAt',
    'playedAtPrecision',
    'playerColor',
    'outcome',
    'opponentKind',
    'opponentName',
    'opponentElo',
    'userEloAfter',
    'userEloDelta',
    'terminationReason',
    'moveCount',
    'durationSeconds',
    'matchUrl',
  ] as const;
  return [
    keys.join(','),
    ...games.map((g) =>
      keys
        .map((k) => {
          const val = g[k];
          const safe =
            typeof val === 'string' && /^\s*[=+@-]/.test(val) ? "'" + val : String(val ?? '');
          return '"' + safe.replaceAll('"', '""') + '"';
        })
        .join(','),
    ),
  ].join('\r\n');
}
type Props = {
  db: StoragePort;
  data: Partition | null;
  games: Match[];
  reload: (id?: string) => Promise<void>;
  intro?: boolean;
  busy: boolean;
};
export function Transfer({ db, data, games, reload, intro, busy }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{
    text: string;
    names: string;
    count: number;
    id: string;
  }>();
  const [confirm, setConfirm] = useState(false);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const locked = busy || working;
  async function check(file?: File) {
    if (!file) return;
    setPreview(undefined);
    setConfirm(false);
    setWorking(true);
    setMessage('');
    try {
      if (file.size > 50000000) throw new Error();
      const text = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsText(file);
      });
      const { accounts } = parseBackup(text);
      if (!accounts[0]) throw new Error();
      setPreview({
        text,
        names: accounts.map((p) => p.account.username ?? p.account.accountId).join(', '),
        count: accounts.reduce((sum, p) => sum + p.matches.length, 0),
        id: accounts[0].account.accountId,
      });
    } catch {
      setMessage(
        'Invalid backup. Choose a Chess Statistics for Duolingo JSON file under 50 MB with up to 50,000 matches.',
      );
    } finally {
      setWorking(false);
    }
  }
  async function restore(mode: 'merge' | 'replace') {
    if (!preview || locked) return;
    setWorking(true);
    try {
      await db.restore(preview.text, mode);
      setPreview(undefined);
      setMessage('Backup imported.');
      await reload(preview.id);
    } catch {
      setMessage('Import failed. Your saved matches are unchanged.');
    } finally {
      setWorking(false);
    }
  }
  async function save(kind: 'backup' | 'csv' | 'json') {
    if (!data) return;
    setWorking(true);
    const now = new Date();
    try {
      const day = localDay(now);
      if (kind === 'backup') {
        const text = await db.exportBackup(now.toISOString());
        download(text, 'chess-statistics-for-duolingo-backup-' + day + '.json', 'application/json');
        await db.markExported(
          parseBackup(text).accounts.map((p) => p.account.accountId),
          now.toISOString(),
        );
        await reload();
      } else if (kind === 'csv')
        download(csv(games), 'chess-matches-' + day + '.csv', 'text/csv;charset=utf-8');
      else
        download(
          encodeBackup(
            [
              {
                ...data,
                matches: games.map((game) => ({ ...game, opponentAvatarUrl: null })),
                snapshots: [],
                account: {
                  accountId: data.account.accountId,
                  preferences: data.account.preferences,
                },
              },
            ],
            now.toISOString(),
          ),
          'chess-matches-' + day + '.json',
          'application/json',
        );
      setMessage('Download started. Check your downloads before removing the extension.');
    } catch {
      setMessage('Export failed. Check the backup size and try again.');
    } finally {
      setWorking(false);
    }
  }
  return (
    <div className="transfer">
      {!intro && data && (
        <>
          <h2>Back up your games</h2>
          <p>
            Uninstalling this extension removes local data. Save a full backup of all accounts to
            restore it later.
          </p>
          <div className="actions">
            <button disabled={locked} onClick={() => void save('backup')}>
              Export Backup JSON
            </button>
          </div>
          <h3>Filtered games · {total(games.length)}</h3>
          <div className="actions">
            {(['csv', 'json'] as const).map((k) => (
              <button key={k} disabled={locked || !games.length} onClick={() => void save(k)}>
                Export {k.toUpperCase()}
              </button>
            ))}
          </div>
        </>
      )}
      {!intro && <h2>Restore a backup</h2>}
      <input
        ref={input}
        hidden
        type="file"
        aria-label="Backup file"
        accept=".json,application/json"
        onChange={(e) => {
          void check(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <button disabled={locked} onClick={() => input.current?.click()}>
        Import Backup JSON
      </button>
      {preview && (
        <section className="preview" aria-label="Review backup">
          <h3>
            {total(preview.count)} · {preview.names}
          </h3>
          {confirm ? (
            <>
              <p>
                Replace all saved games, ratings and settings for the listed accounts? This cannot
                be undone.
              </p>
              <div className="actions">
                <button onClick={() => setConfirm(false)}>Cancel</button>
                <button
                  className="danger"
                  disabled={locked}
                  onClick={() => void restore('replace')}
                >
                  Confirm Replace
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                Merge keeps existing games and adds missing ones. Replace overwrites the listed
                accounts.
              </p>
              <div className="actions">
                <button disabled={locked} onClick={() => void restore('merge')}>
                  Merge
                </button>
                <button disabled={locked} onClick={() => setConfirm(true)}>
                  Replace
                </button>
                <button onClick={() => setPreview(undefined)}>Cancel</button>
              </div>
            </>
          )}
        </section>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
