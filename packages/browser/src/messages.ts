import type { Reason } from '@dcs/shared';
export const reasons: Record<Reason, string> = {
  NOT_LOGGED_IN: 'Sign in on the chess site, then start a sync.',
  AUTH_EXPIRED: 'Sign in on the chess site again.',
  CHESS_NOT_ENROLLED: 'Open the site and start the Chess course.',
  CHALLENGE_DETECTED: 'Complete verification on the site.',
  RATE_LIMIT_429: 'The site limited requests. Try again later.',
  TAB_CLOSED: 'The match history tab was closed.',
  TAB_NAVIGATED_AWAY: 'The tab left match history.',
  ACCOUNT_MISMATCH: 'The signed-in account changed. Start a new sync.',
  SCHEMA_DRIFT: 'Match data could not be verified. Saved games are safe.',
  STORAGE_ERROR: 'Could not save this batch. Check local storage.',
  NETWORK_ERROR: 'The site could not load match history.',
  STALLED: 'Match history stopped loading. Keep the history tab visible and try syncing again.',
};
