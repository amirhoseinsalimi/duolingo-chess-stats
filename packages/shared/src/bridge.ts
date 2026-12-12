import { z } from 'zod';
import { identifier, instant, label, rating } from './model';
export const reasons = [
  'RATE_LIMIT_429',
  'AUTH_EXPIRED',
  'ACCOUNT_MISMATCH',
  'CHALLENGE_DETECTED',
  'NOT_LOGGED_IN',
  'CHESS_NOT_ENROLLED',
  'SCHEMA_DRIFT',
  'TAB_CLOSED',
  'TAB_NAVIGATED_AWAY',
  'STALLED',
  'STORAGE_ERROR',
  'NETWORK_ERROR',
] as const;
export type Reason = (typeof reasons)[number];
const count = z.int().nonnegative();
export const statusSchema = z.strictObject({
  phase: z.enum(['idle', 'syncing', 'stopped', 'complete', 'empty', 'halted']),
  mode: z.enum(['new', 'full']).nullable(),
  reason: z.enum(reasons).nullable(),
  accountId: identifier.nullable(),
  username: label.nullable(),
  elo: rating.nullable(),
  scanned: count,
  added: count,
  stored: count,
  depth: count.max(100),
  hidden: z.boolean(),
  lastSyncAt: instant.nullable(),
});
export type Status = z.infer<typeof statusSchema>;
export const commandSchema = z.enum([
  'status',
  'refresh',
  'new',
  'full',
  'stop',
  'open',
  'faq',
  'separate',
]);
export type Command = z.infer<typeof commandSchema>;
export interface DuolingoBridgePort {
  command(action: Command): Promise<Status>;
  subscribe(listener: (status: Status) => void): () => void;
}
export const sampleSchema = z.strictObject({
  depth: count.max(100),
  height: count,
  rows: count,
  bottom: z.boolean(),
  pending: z.boolean(),
  hidden: z.boolean(),
});
export type Sample = z.infer<typeof sampleSchema>;
export const wireSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('failure'), reason: z.enum(reasons) }),
  z.strictObject({ type: z.literal('identity'), accountId: identifier, username: label }),
  z.strictObject({
    type: z.literal('page'),
    accountId: identifier,
    username: label.optional(),
    limit: count.max(500),
    data: z.unknown(),
    dom: z.array(z.unknown()).max(500),
  }),
  z.strictObject({ type: z.literal('tick'), sample: sampleSchema }),
  z.strictObject({ type: z.literal('fallback'), rows: z.array(z.unknown()).min(1).max(500) }),
]);
export type Wire = z.infer<typeof wireSchema>;
