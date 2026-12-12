import type { Reason, Sample } from '@dcs/shared';

const selector = '[data-test="chess-match-history-row"]';
function panel() {
  return document.querySelector<HTMLElement>(selector)?.parentElement;
}
function visible(e: Element) {
  for (let node: Element | null = e; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (
      node.hasAttribute('hidden') ||
      style.visibility === 'hidden' ||
      style.display === 'none' ||
      style.opacity === '0'
    )
      return false;
  }
  return true;
}
export function detector(): Reason | null {
  if (
    [
      ...document.querySelectorAll(
        'iframe[src*="captcha"],iframe[src*="challenge"],[data-test="challenge"]',
      ),
    ].some(visible)
  )
    return 'CHALLENGE_DETECTED';
  if (
    [...document.querySelectorAll('input[type="password"],[data-test="login-form"]')].some(visible)
  )
    return 'NOT_LOGGED_IN';
  if ([...document.querySelectorAll('[data-test="chess-not-enrolled"]')].some(visible))
    return 'CHESS_NOT_ENROLLED';
  return null;
}

export function readRows() {
  const all = document.querySelectorAll<HTMLElement>(selector);
  const rows = [];
  for (let i = Math.max(0, all.length - 100); i < all.length; i++) {
    const e = all[i]!;
    const values = [...e.querySelectorAll('div,span')]
      .filter((n) => !n.children.length || n.tagName === 'SPAN')
      .map((n) => n.textContent?.trim() ?? '')
      .filter(Boolean);
    const [name, ...labels] = values;
    const result = labels.findLast((v) => /^(win|loss|draw)$/i.test(v))?.toLowerCase();
    if (!result) continue;
    const profile = e instanceof HTMLAnchorElement;
    const opponentId = profile ? /^\/u\/(\d+)$/.exec(e.pathname)?.[1] : undefined;
    const adaptive = !profile && values.some((v) => /^adaptive\s+elo$/i.test(v));
    const elo = labels.find((v) => /^\d+ elo$/i.test(v));
    const date = e.querySelector('time')?.dateTime;
    rows.push({
      profile,
      adaptive,
      opponentId,
      opponentName: name?.slice(0, 256),
      avatarUrl: e.querySelector('img')?.src,
      outcome: result,
      opponentElo: elo ? parseInt(elo, 10) : null,
      matchId: e.dataset.matchId,
      playedAt:
        date && /^\d{4}-\d\d-\d\dT.*Z$/.test(date) && Number.isFinite(Date.parse(date))
          ? new Date(date).toISOString()
          : undefined,
    });
  }
  return rows;
}
export function inspect(pending: boolean): Sample {
  const list = panel();
  const height = list?.scrollHeight ?? 0;
  const max = height - (list?.clientHeight ?? 0);
  const top = list?.scrollTop ?? 0;
  return {
    height,
    rows: document.querySelectorAll(selector).length,
    depth: max > 0 ? Math.min(100, Math.max(0, Math.round((100 * top) / max))) : list ? 100 : 0,
    bottom: !!list && top >= max - 2,
    hidden: document.hidden,
    pending,
  };
}
export function scrollPanel() {
  const list = panel();
  if (list)
    list.scrollTop = Math.min(
      list.scrollHeight,
      list.scrollTop + Math.max(300, list.clientHeight * 0.9),
    );
}
