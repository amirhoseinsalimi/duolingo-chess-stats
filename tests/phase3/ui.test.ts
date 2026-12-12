// @vitest-environment jsdom
import { it, expect, vi } from 'vitest';
import { initial } from '../../apps/extension/src/background/controller';
import { readFileSync } from 'node:fs';
it('renders progress safely and sends popup actions only through the bridge', async () => {
  const state = initial().status;
  const commands = vi.fn(async () => state);
  let listener: (data: unknown, sender: { id: string }) => void = () => {};
  vi.stubGlobal('chrome', {
    runtime: {
      id: 'local',
      getManifest: () => ({ version: '0.1.0' }),
      sendMessage: commands,
      onMessage: {
        addListener: (handler: typeof listener) => (listener = handler),
        removeListener: vi.fn(),
      },
    },
  });
  const html = readFileSync('apps/extension/popup.html', 'utf8');
  const page = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...page.body.children);
  await import('../../apps/extension/src/popup/main');
  const button = (id: string) => document.getElementById(id) as HTMLButtonElement;
  await vi.waitFor(() => expect(button('new')?.disabled).toBe(false));
  button('new').click();
  expect(commands).toHaveBeenCalledWith({ channel: 'ui', action: 'new' });
  await vi.waitFor(() => expect(button('new').disabled).toBe(false));
  listener(
    {
      channel: 'progress',
      status: {
        ...state,
        phase: 'syncing',
        username: '<img src=x>',
        stored: 42,
        scanned: 12,
        added: 4,
        depth: 65,
      },
    },
    { id: 'local' },
  );
  expect(button('stop').disabled).toBe(false);
  expect(button('full').disabled).toBe(true);
  expect(document.body.textContent).toContain('42');
  expect(document.querySelector('img[src=x]')).toBeNull();
  button('stop').click();
  expect(commands).toHaveBeenCalledWith({ channel: 'ui', action: 'stop' });
  vi.unstubAllGlobals();
});
