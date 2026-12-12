import type { Reason } from '@dcs/shared';
export const reasons: Record<Reason, string> = {
  NOT_LOGGED_IN: 'Sign in to Duolingo, then start a sync.',
  AUTH_EXPIRED: 'Sign in to Duolingo again.',
  CHESS_NOT_ENROLLED: 'Open Duolingo and start the Chess course.',
  CHALLENGE_DETECTED: 'Complete verification in Duolingo.',
  RATE_LIMIT_429: 'Duolingo limited requests. Try again later.',
  TAB_CLOSED: 'The match history tab was closed.',
  TAB_NAVIGATED_AWAY: 'The tab left match history.',
  ACCOUNT_MISMATCH: 'The Duolingo account changed. Start a new sync.',
  SCHEMA_DRIFT: 'Match data could not be verified. Saved games are safe.',
  STORAGE_ERROR: 'Could not save this batch. Check local storage.',
  NETWORK_ERROR: 'Duolingo could not load match history.',
  STALLED: 'Match history stopped responding.',
};
