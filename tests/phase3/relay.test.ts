// @vitest-environment jsdom
import { it, expect, vi, afterEach } from 'vitest';
import { page } from '../phase2/fixtures';
let channel: string;
let cancel: (m: unknown) => void;
const send = vi.fn(async (m: { channel: string; event?: unknown }) =>
  m.channel === 'ready' ? 'test' : true,
);
function post(event: unknown, origin = location.origin) {
  window.dispatchEvent(
    new MessageEvent('message', {
      source: window,
      origin,
      data: { channel, event },
    }),
  );
}
async function start(settings: { slowSync?: boolean } = {}) {
  vi.useFakeTimers();
  vi.resetModules();
  send.mockClear();
  vi.stubGlobal('chrome', {
    storage: { local: { get: async () => settings } },
    runtime: {
      sendMessage: send,
      onMessage: { addListener: (h: typeof cancel) => (cancel = h), removeListener: vi.fn() },
    },
  });
  window.addEventListener('dcs:connect:v2', (e) => {
    channel = (e as CustomEvent<string>).detail;
  }, { once: true });
  await import('../../apps/extension/src/content/relay');
  await vi.advanceTimersByTimeAsync(0);
}
afterEach(() => {
  cancel({ channel: 'cancel', run: 'test' });
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it('rejects foreign origins and page commands, accepts only observations', async () => {
  await start();
  post({ type: 'page', accountId: '1', limit: 20, data: page }, 'https://example.test');
  post({ type: 'tick' });
  post({ type: 'open' });
  await vi.advanceTimersByTimeAsync(0);
  expect(send).toHaveBeenCalledTimes(1);
  post({ type: 'page', accountId: '1', limit: 20, data: page });
  await vi.advanceTimersByTimeAsync(0);
  expect(send).toHaveBeenLastCalledWith(
    expect.objectContaining({
      channel: 'capture',
      run: 'test',
      event: expect.objectContaining({ type: 'page' }),
    }),
  );
});
it('cancels the timer and late events when stopped', async () => {
  await start();
  await vi.advanceTimersByTimeAsync(1199);
  expect(send).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1301);
  const count = send.mock.calls.length;
  expect(count).toBeGreaterThan(1);
  cancel({ channel: 'cancel', run: 'test' });
  post({ type: 'failure', reason: 'AUTH_EXPIRED' });
  await vi.advanceTimersByTimeAsync(6000);
  expect(send).toHaveBeenCalledTimes(count);
});

function loadFivePages() {
  const panel = document.createElement('div');
  const row = document.createElement('div');
  row.dataset.test = 'chess-match-history-row';
  panel.append(row);
  Object.defineProperties(panel, { clientHeight: { value: 300 }, scrollHeight: { value: 1200 } });
  document.body.append(panel);
  for (let i = 0; i < 5; i++) post({ type: 'page', accountId: '1', limit: 20, data: page });
  return panel;
}
it('pauses after five pages by default without sending false completion ticks', async () => {
  await start();
  const panel = loadFivePages();
  await vi.advanceTimersByTimeAsync(4999);
  expect(panel.scrollTop).toBe(0);
  expect(send).toHaveBeenCalledTimes(6);
  await vi.advanceTimersByTimeAsync(2501);
  expect(panel.scrollTop).toBeGreaterThan(0);
});
it('stops during a pause without resuming scrolling', async () => {
  await start();
  const panel = loadFivePages();
  cancel({ channel: 'cancel', run: 'test' });
  await vi.advanceTimersByTimeAsync(8000);
  expect(panel.scrollTop).toBe(0);
});

it('uses normal scrolling when disabled', async () => {
  await start({ slowSync: false });
  const panel = loadFivePages();
  await vi.advanceTimersByTimeAsync(2500);
  expect(panel.scrollTop).toBeGreaterThan(0);
});
