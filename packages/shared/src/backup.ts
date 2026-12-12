import { z } from 'zod';
import {
  identifier,
  instant,
  label,
  matchSchema,
  snapshotSchema,
  type Match,
  type Snapshot,
} from './model';
import { filterSchema } from './filters';
import { stripUnsafeKeys } from './prototype';

export const preferencesSchema = z.strictObject({
  theme: z.enum(['auto', 'light', 'dark']).default('auto'),
  granularity: z.enum(['auto', 'daily', 'weekly', 'monthly']).default('auto'),
  filters: filterSchema.transform((f) => ({ ...f, search: '' })).optional(),
  returnAfterSync: z.boolean().optional(),
});
export const identitySchema = z.strictObject({
  accountId: identifier,
  username: label.optional(),
  lastSyncAt: instant.optional(),
  checkpoint: z.strictObject({ lastMatchId: identifier, updatedAt: instant }).optional(),
});
export const accountSchema = identitySchema.extend({
  preferences: preferencesSchema.prefault({}),
  lastExportAt: instant.optional(),
  dismissedAt: instant.optional(),
});
export type Account = z.output<typeof accountSchema>;
export type Identity = z.input<typeof identitySchema>;
export type Preferences = z.input<typeof preferencesSchema>;
const partition = z
  .strictObject({
    account: accountSchema,
    matches: z.array(
      matchSchema.transform((g) => ({ ...g, opponentAvatarUrl: null as string | null })),
    ),
    snapshots: z.array(snapshotSchema),
  })
  .superRefine(({ account, matches, snapshots }, ctx) => {
    if (
      matches.some((m) => m.accountId !== account.accountId) ||
      snapshots.some((s) => s.accountId !== account.accountId)
    )
      ctx.addIssue({ code: 'custom', message: 'ACCOUNT_MISMATCH' });
    if (
      new Set(matches.map((m) => m.matchId)).size !== matches.length ||
      new Set(snapshots.map((s) => s.observedAt)).size !== snapshots.length
    )
      ctx.addIssue({ code: 'custom', message: 'DUPLICATE_RECORD' });
  });
export type Partition = z.output<typeof partition>;
const backupSchema = z
  .strictObject({ version: z.literal(1), exportedAt: instant, accounts: z.array(partition) })
  .refine(
    (b) => new Set(b.accounts.map((a) => a.account.accountId)).size === b.accounts.length,
    'DUPLICATE_ACCOUNT',
  );

const maxBytes = 50_000_000;
function checkSize(text: string) {
  if (text.length > maxBytes) throw new Error('BACKUP_TOO_LARGE');
  if (text.length <= maxBytes / 3) return;
  let bytes = 0;
  for (const c of text) {
    const n = c.codePointAt(0)!;
    bytes += n < 128 ? 1 : n < 2048 ? 2 : n < 65536 ? 3 : 4;
    if (bytes > maxBytes) throw new Error('BACKUP_TOO_LARGE');
  }
}
function validate(value: unknown) {
  // Count across accounts before recursively copying or parsing individual records.
  if (value && typeof value === 'object' && 'accounts' in value && Array.isArray(value.accounts)) {
    let count = 0;
    for (const entry of value.accounts) {
      if (Array.isArray(entry?.matches)) count += entry.matches.length;
      if (count > 50000) throw new Error('TOO_MANY_MATCHES');
    }
  }
  return backupSchema.parse(stripUnsafeKeys(value));
}
export function parseBackup(text: string) {
  checkSize(text);
  return validate(JSON.parse(text));
}
export function encodeBackup(accounts: Partition[], exportedAt: string) {
  const text = JSON.stringify(validate({ version: 1, exportedAt, accounts }));
  checkSize(text);
  return text;
}
export function backupDue({ account, matches }: Partition, now: string) {
  if (!matches.length) return false;
  const last = Math.max(
    Date.parse(account.lastExportAt ?? '') || 0,
    Date.parse(account.dismissedAt ?? '') || 0,
  );
  return Date.parse(instant.parse(now)) - last > 14 * 86400000;
}

export interface StoragePort {
  accounts(): Promise<Account[]>;
  read(accountId: string): Promise<Partition>;
  save(
    identity: Identity,
    matches: Match[],
    snapshots?: Snapshot[],
    selectCount?: (ids: string[], known: string[]) => number,
  ): Promise<{ known: string[]; stored: number; ids: string[] }>;
  preferences(accountId: string, patch: Preferences): Promise<void>;
  exportBackup(now: string, accountId?: string): Promise<string>;
  restore(text: string, mode: 'merge' | 'replace'): Promise<void>;
  markExported(ids: string[], now: string): Promise<void>;
  dismiss(id: string, now: string): Promise<void>;
  close(): void;
}
