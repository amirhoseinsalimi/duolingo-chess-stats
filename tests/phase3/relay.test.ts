// @vitest-environment jsdom
import { it, expect, vi, afterEach, beforeEach } from 'vitest';
import { page } from '../phase2/fixtures';
let cancel: (m: unknown) => void;
const send = vi.fn(async (m: { channel: string; event?: unknown }) =>
  m.channel === 'ready' ? 'test' : true,
);
function post(event: unknown, origin = location.origin) {
  window.dispatchEvent(
    new MessageEvent('message', {
      source: window,
      origin,
      data: { channel: 'dcs.history.v1', event },
    }),
  );
}
beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  send.mockClear();
  vi.stubGlobal('chrome', {
    runtime: {
      sendMessage: send,
      onMessage: { addListener: (h: typeof cancel) => (cancel = h), removeListener: vi.fn() },
    },
  });
  await import('../../apps/extension/src/content/relay');
  await vi.advanceTimersByTimeAsync(0);
});
afterEach(() => {
  cancel({ channel: 'cancel', run: 'test' });
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it('rejects foreign origins and page commands, accepts only observations', async () => {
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
