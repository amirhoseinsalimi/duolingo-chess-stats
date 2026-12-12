// @vitest-environment jsdom
import { it, expect, vi, afterEach } from 'vitest';
import { project, endpoint, observe, httpFailure } from '../../apps/extension/src/content/network';
import { detector, readRows, inspect, scrollPanel } from '../../apps/extension/src/content/dom';
import { page } from '../phase2/fixtures';
const url = 'https://www.duolingo.com/chess/1/1/matches?matchesLimit=20';
afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});
it('limits observation to the exact first-party response paths', () => {
  expect(endpoint(url)).toMatchObject({ accountId: '1', limit: 20 });
  for (const x of [
    url.replace('.com/', '.com.evil/'),
    url.replace('/matches?', '/matches/other?'),
    url.replace('https', 'http'),
  ])
    expect(endpoint(x)).toBeNull();
  expect(endpoint(url.replace('20', '0'))).toMatchObject({ limit: 0 });
  expect(
    project(endpoint('https://www.duolingo.com/2023-05-23/users/1')!, {
      id: 1,
      username: 'Synthetic',
      email: 'secret',
    }),
  ).toEqual({ type: 'identity', accountId: '1', username: 'Synthetic' });
});
it('excludes cursors, unrelated metadata and private profile fields', () => {
  const result = project(endpoint(url)!, { ...page, secret: 'hidden' });
  expect(JSON.stringify(result)).not.toMatch(/hidden|synthetic/i);
  expect(JSON.stringify(result)).toContain('d3gq3s1iyyx31w.cloudfront.net/a.png');
  expect(result).toMatchObject({ type: 'page', data: { paginationToken: 'more', eloRating: 800 } });
});
it.each([
  [401, 'AUTH_EXPIRED'],
  [403, 'AUTH_EXPIRED'],
  [404, 'CHESS_NOT_ENROLLED'],
  [429, 'RATE_LIMIT_429'],
  [500, 'NETWORK_ERROR'],
] as const)('maps HTTP %i with zero retries', (code, reason) =>
  expect(httpFailure(code)).toBe(reason),
);
it('preserves fetch response identity, contents and call count', async () => {
  const response = new Response(JSON.stringify(page));
  const request = vi.fn(async () => response);
  const original = window.fetch;
  window.fetch = request;
  const events: unknown[] = [];
  const uninstall = observe((e) => events.push(e));
  try {
    const result = await window.fetch(url);
    expect(result).toBe(response);
    expect(await result.json()).toEqual(page);
    await vi.waitFor(() => expect(events).toHaveLength(2));
    expect(request).toHaveBeenCalledTimes(1);
    expect(events[1]).toMatchObject({ type: 'page' });
  } finally {
    uninstall();
    window.fetch = original;
  }
});
it('targets the inner list and distinguishes a profile link from an adaptive row', () => {
  const panel = document.createElement('div');
  document.body.append(panel);
  Object.defineProperties(panel, { clientHeight: { value: 300 }, scrollHeight: { value: 1200 } });
  for (const tag of ['a', 'div']) {
    const e = document.createElement(tag);
    e.dataset.test = 'chess-match-history-row';
    if (tag === 'a') e.setAttribute('href', '/u/22?via=chess-matches');
    const info = document.createElement('div');
    for (const text of ['Oscar', tag === 'a' ? '801 Elo' : 'Adaptive Elo', 'Win']) {
      const child = document.createElement('div');
      child.textContent = text;
      info.append(child);
    }
    e.append(info);
    panel.append(e);
  }
  expect(readRows()).toMatchObject([
    { profile: true, opponentId: '22', opponentElo: 801 },
    { profile: false, adaptive: true },
  ]);
  expect(inspect(false).rows).toBe(2);
  scrollPanel();
  expect(panel.scrollTop).toBeGreaterThan(0);
});
it('ignores hidden verification widgets, detects visible challenges and sign-in forms', () => {
  const frame = document.createElement('iframe');
  frame.src = 'https://example.test/captcha';
  frame.hidden = true;
  document.body.append(frame);
  expect(detector()).toBeNull();
  frame.hidden = false;
  expect(detector()).toBe('CHALLENGE_DETECTED');
  frame.remove();
  const input = document.createElement('input');
  input.type = 'password';
  document.body.append(input);
  expect(detector()).toBe('NOT_LOGGED_IN');
});
it('does not overwrite a later site wrapper when observation ends', () => {
  const original = window.fetch;
  const cleanup = observe(() => {});
  const later = vi.fn();
  window.fetch = later;
  cleanup();
  try {
    expect(window.fetch).toBe(later);
  } finally {
    window.fetch = original;
  }
});
it('recognizes Elo and outcome labels with nested icon spans, even if a player is named Win', () => {
  const row = document.createElement('a');
  row.href = '/u/8';
  row.dataset.test = 'chess-match-history-row';
  const name = document.createElement('div');
  name.textContent = 'Win';
  row.append(name);
  for (const label of ['712 Elo', 'Loss']) {
    const info = document.createElement('span');
    info.append(document.createElement('span'), label);
    row.append(info);
  }
  document.body.append(row);
  expect(readRows()[0]).toMatchObject({ opponentName: 'Win', opponentElo: 712, outcome: 'loss' });
});
it('recognizes adaptive rating text even when the row has no name', () => {
  const row = document.createElement('div');
  row.dataset.test = 'chess-match-history-row';
  for (const text of ['Adaptive Elo', 'Draw']) {
    const label = document.createElement('span');
    label.textContent = text;
    row.append(label);
  }
  document.body.append(row);
  expect(readRows()).toMatchObject([{ adaptive: true, opponentElo: null, outcome: 'draw' }]);
});
it('forwards only the profile matching the history account', async () => {
  const original = window.fetch;
  window.fetch = vi.fn(async (url) => {
    const id = String(url).split('/').at(-1);
    return new Response(
      JSON.stringify(id === '1' || id === '2' ? { id, username: 'profile' + id } : page),
    );
  });
  const events: unknown[] = [];
  const uninstall = observe((e) => events.push(e));
  try {
    await window.fetch('https://www.duolingo.com/2023-05-23/users/2');
    await window.fetch('https://www.duolingo.com/2023-05-23/users/1');
    await window.fetch(url);
    await vi.waitFor(() =>
      expect(events).toContainEqual({ type: 'identity', accountId: '1', username: 'profile1' }),
    );
    expect(JSON.stringify(events)).not.toContain('profile2');
  } finally {
    uninstall();
    window.fetch = original;
  }
});
it('discards avatar URLs from other hosts or with query data before relaying them', () => {
  for (const avatarUrl of [
    'https://unrelated.example/avatar',
    'https://d3gq3s1iyyx31w.cloudfront.net/avatar.png?token=private',
  ]) {
    const result = project(endpoint(url)!, {
      matchHistory: [{ ...page.matchHistory[1], opponentAvatarInfo: { avatarUrl } }],
    });
    expect(JSON.stringify(result)).not.toContain('avatarUrl');
  }
});
