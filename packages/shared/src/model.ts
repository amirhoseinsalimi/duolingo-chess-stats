import { z } from 'zod';
import { cleanText } from './unicode';
import { isAvatar, isMatchLink } from './urls';

export const identifier = z.string().regex(/^[A-Za-z0-9._|:-]{1,256}$/);
export const label = z.string().max(256).transform(cleanText).pipe(z.string().min(1));
export const instant = z.iso.datetime({ precision: 3 });
export const rating = z.int().nonnegative();
export const outcome = z.enum(['win', 'loss', 'draw']);
export const color = z.enum(['white', 'black', 'unknown']);
export const kind = z.enum(['human', 'oscar', 'other_bot']);
export const snapshotSchema = z.strictObject({
  accountId: identifier,
  observedAt: instant,
  elo: rating,
});
export type Snapshot = z.infer<typeof snapshotSchema>;
export const matchSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    accountId: identifier,
    matchId: identifier,
    playedAt: instant.nullable(),
    playedAtPrecision: z.enum(['timestamp', 'inferred', 'unknown']),
    capturedAt: instant,
    source: z.enum(['network', 'dom', 'merged']),
    playerColor: color,
    outcome,
    opponentKind: kind,
    opponentId: identifier.nullable(),
    opponentName: label.nullable(),
    opponentElo: rating.nullable(),
    opponentAvatarUrl: z
      .string()
      .max(2048)
      .refine(isAvatar)
      .nullable()
      .transform((): string | null => null),
    userEloBefore: rating.nullable(),
    userEloAfter: rating.nullable(),
    userEloDelta: z.int().nullable(),
    terminationReason: label.nullable(),
    moveCount: z.int().nonnegative().nullable(),
    durationSeconds: z.int().nonnegative().nullable(),
    matchUrl: z.string().max(2048).refine(isMatchLink).nullable(),
  })
  .refine(
    (m) =>
      (m.playedAt === null) === (m.playedAtPrecision === 'unknown') &&
      (!m.playedAt || m.playedAt <= m.capturedAt),
    'Invalid game time',
  );
export type Match = z.infer<typeof matchSchema>;
export type Outcome = Match['outcome'];
