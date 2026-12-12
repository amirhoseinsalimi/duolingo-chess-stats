import { openDB, type DBSchema, type IDBPTransaction } from 'idb';
import {
  normalizeStoredBot,
  accountSchema,
  encodeBackup,
  identifier,
  identitySchema,
  instant,
  matchSchema,
  parseBackup,
  preferencesSchema,
  snapshotSchema,
  type Account,
  type Match,
  type Partition,
  type Snapshot,
  type StoragePort,
} from '@dcs/shared';

interface Database extends DBSchema {
  accounts: { key: string; value: Account };
  games: { key: [string, string]; value: Match; indexes: { account: string } };
  observations: { key: [string, string]; value: Snapshot; indexes: { account: string } };
}
const stores = ['accounts', 'games', 'observations'] as const;
type Transaction = IDBPTransaction<Database, typeof stores, 'readwrite'>;

function mergeMatch(previous: Match | undefined, next: Match): Match {
  if (!previous) return next;
  const preferOld =
    (previous.source !== 'dom' && next.source === 'dom') ||
    (previous.source === next.source && previous.capturedAt > next.capturedAt);
  const [primary, secondary] = preferOld ? [previous, next] : [next, previous];
  const combined = {
    ...secondary,
    ...Object.fromEntries(Object.entries(primary).filter(([, v]) => v !== null)),
  };
  if (primary.playedAt === null || secondary.playedAtPrecision === 'timestamp') {
    combined.playedAt = secondary.playedAt;
    combined.playedAtPrecision = secondary.playedAtPrecision;
  }
  if (primary.playerColor === 'unknown') combined.playerColor = secondary.playerColor;
  if (previous.source !== next.source) combined.source = 'merged';
  combined.capturedAt =
    previous.capturedAt < next.capturedAt ? previous.capturedAt : next.capturedAt;
  return matchSchema.parse(combined);
}
async function upsert(
  tx: Transaction,
  matches: Match[],
  snapshots: Snapshot[],
  selectCount?: Parameters<StoragePort['save']>[3],
) {
  const games = tx.objectStore('games'),
    observations = tx.objectStore('observations');
  const known: string[] = [];
  const unique = new Map<string, Match>();
  for (const match of matches)
    unique.set(match.matchId, mergeMatch(unique.get(match.matchId), match));
  // Check membership and apply the quick-sync cutoff inside the same transaction.
  const entries = await Promise.all(
    [...unique.values()].map(async (match) => {
      const existing = await games.get([match.accountId, match.matchId]);
      if (existing) known.push(match.matchId);
      return { match, existing };
    }),
  );
  const count = selectCount?.([...unique.keys()], known) ?? entries.length;
  const accepted = entries.slice(0, count);
  await Promise.all(accepted.map(({ match, existing }) => games.put(mergeMatch(existing, match))));
  await Promise.all(snapshots.map((s) => observations.put(s)));
  return { known, ids: accepted.map((e) => e.match.matchId) };
}

export async function openRepository(): Promise<StoragePort> {
  const db = await openDB<Database>('duo-chess-local-db', 2, {
    upgrade(database, oldVersion, _, tx) {
      if (oldVersion === 1) {
        // The upgrade transaction atomically prunes obsolete private fields.
        const clean = async () => {
          for await (const cursor of tx.objectStore('games')) {
            if (cursor.value.opponentAvatarUrl)
              await cursor.update({ ...cursor.value, opponentAvatarUrl: null });
          }
          for await (const cursor of tx.objectStore('accounts')) {
            const account = cursor.value;
            if (account.preferences.filters?.search) {
              account.preferences.filters.search = '';
              await cursor.update(account);
            }
          }
        };
        void clean().catch(() => tx.abort());
        return;
      }
      database.createObjectStore('accounts', { keyPath: 'accountId' });
      database
        .createObjectStore('games', { keyPath: ['accountId', 'matchId'] })
        .createIndex('account', 'accountId');
      database
        .createObjectStore('observations', { keyPath: ['accountId', 'observedAt'] })
        .createIndex('account', 'accountId');
    },
    blocking() {
      db.close();
    },
  });
  async function write<T>(action: (tx: Transaction) => Promise<T>) {
    const tx = db.transaction(stores, 'readwrite');
    try {
      const result = await action(tx);
      await tx.done;
      return result;
    } catch (error) {
      try {
        tx.abort();
      } catch {
        /* Already aborted by IndexedDB. */
      }
      await tx.done.catch(() => undefined);
      throw error;
    }
  }
  async function readAll(id?: string): Promise<Partition[]> {
    const tx = db.transaction(stores, 'readonly');
    const accounts = await tx
      .objectStore('accounts')
      .getAll(id === undefined ? undefined : identifier.parse(id));
    if (id !== undefined && !accounts.length) throw new Error('UNKNOWN_ACCOUNT');
    const data = await Promise.all(
      accounts.map(async (account) => {
        const [matches, snapshots] = await Promise.all([
          tx.objectStore('games').index('account').getAll(account.accountId),
          tx.objectStore('observations').index('account').getAll(account.accountId),
        ]);
        return { account, matches: matches.map(normalizeStoredBot), snapshots };
      }),
    );
    await tx.done;
    return data;
  }
  async function update(ids: string[], change: (a: Account) => Account) {
    await write(async (tx) => {
      const accounts = tx.objectStore('accounts');
      for (const id of ids) {
        const account = await accounts.get(identifier.parse(id));
        if (!account) throw new Error('UNKNOWN_ACCOUNT');
        await accounts.put(accountSchema.parse(change(account)));
      }
    });
  }
  return {
    close: () => db.close(),
    accounts: () => db.getAll('accounts'),
    async read(id) {
      return (await readAll(identifier.parse(id)))[0]!;
    },
    async save(identity, matches, snapshots = [], selectCount) {
      const info = identitySchema.parse(identity);
      const games = matchSchema.array().parse(matches);
      const samples = snapshotSchema.array().parse(snapshots);
      if ([...games, ...samples].some((g) => g.accountId !== info.accountId))
        throw new Error('ACCOUNT_MISMATCH');
      return write(async (tx) => {
        const accounts = tx.objectStore('accounts');
        const previous = await accounts.get(info.accountId);
        const updated = accountSchema.parse({ ...previous, ...info });
        if (previous?.lastSyncAt && previous.lastSyncAt > (updated.lastSyncAt ?? ''))
          updated.lastSyncAt = previous.lastSyncAt;
        if (
          previous?.checkpoint &&
          previous.checkpoint.updatedAt > (updated.checkpoint?.updatedAt ?? '')
        )
          updated.checkpoint = previous.checkpoint;
        await accounts.put(updated);
        const { known, ids } = await upsert(tx, games, samples, selectCount);
        const stored = await tx.objectStore('games').index('account').count(info.accountId);
        return { known, stored, ids };
      });
    },
    preferences: (id, patch) =>
      update([id], (a) => ({
        ...a,
        preferences: preferencesSchema.parse({ ...a.preferences, ...patch }),
      })),
    dismiss: (id, now) => update([id], (a) => ({ ...a, dismissedAt: instant.parse(now) })),
    markExported: (ids, now) => update(ids, (a) => ({ ...a, lastExportAt: instant.parse(now) })),
    async exportBackup(now, id) {
      return encodeBackup(await readAll(id), now);
    },
    async restore(text, mode) {
      const data = parseBackup(text);
      if (mode !== 'merge' && mode !== 'replace') throw new Error('INVALID_IMPORT_MODE');
      await write(async (tx) => {
        const accounts = tx.objectStore('accounts');
        for (const { account, matches, snapshots } of data.accounts) {
          const id = account.accountId;
          // Replace only partitions explicitly named in the backup.
          if (mode === 'replace') {
            for (const store of ['games', 'observations'] as const) {
              const target = tx.objectStore(store);
              const keys = await target.index('account').getAllKeys(id);
              await Promise.all(keys.map((key) => target.delete(key)));
            }
          }
          const existing = mode === 'merge' ? await accounts.get(id) : undefined;
          await accounts.put({ ...account, ...existing });
          await upsert(tx, matches, snapshots);
        }
      });
    },
  };
}
