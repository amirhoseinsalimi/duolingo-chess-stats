import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { page } from '../phase2/fixtures';

type Sender = {
  id: string;
  url: string;
  frameId?: number;
  documentId?: string;
  tab?: { id: number };
};
type Handler = (message: unknown, sender: Sender, reply: (answer: unknown) => void) => boolean;
let handler: Handler,
  remove: (id: number) => void,
  navigation: (id: number, c: { url?: string; status?: string }) => void;
const ext = 'chrome-extension://example/';
const history = 'https://www.duolingo.com/chess-matches';
const popup = { id: 'example', url: ext + 'popup.html' };
const relay = { id: 'example', url: history, tab: { id: 7 }, frameId: 0, documentId: 'doc' };
const listeners = { addListener: vi.fn() };
let session: Record<string, unknown> = {};
const mock = {
  runtime: {
    id: 'example',
    getURL: (p: string) => ext + p,
    onMessage: { addListener: (h: Handler) => (handler = h) },
    sendMessage: vi.fn(async () => {}),
    getContexts: vi.fn(
      async () => [] as { documentUrl: string; tabId: number; windowId: number }[],
    ),
  },
  tabs: {
    get: vi.fn(async (): Promise<{ id: number; url: string; active?: boolean }> => ({
      id: 7,
      url: history,
      active: false,
    })),
    onRemoved: { addListener: (h: typeof remove) => (remove = h) },
    onUpdated: { addListener: (h: typeof navigation) => (navigation = h) },
    query: vi.fn(async () => [{ id: 7, windowId: 3, url: history }]),
    update: vi.fn(async () => ({})),
    reload: vi.fn(async () => {}),
    create: vi.fn(async () => ({ id: 9, windowId: 4 })),
    sendMessage: vi.fn(async () => {}),
  },
  windows: { create: vi.fn(async () => ({})), update: vi.fn(async () => ({})) },
  commands: { onCommand: listeners },
  omnibox: { onInputEntered: listeners },
  storage: {
    session: {
      get: async () => structuredClone(session),
      set: async (data: Record<string, unknown>) => {
        session = structuredClone(data);
      },
    },
  },
};
const load = async () => {
  vi.resetModules();
  await import('../../apps/extension/src/background/worker');
};
function send(message: unknown, sender: Sender = popup) {
  return new Promise<unknown>((resolve) => {
    if (!handler(message, sender, resolve)) resolve(undefined);
  });
}
const ui = (action: string) => send({ channel: 'ui', action });
beforeEach(async () => {
  vi.clearAllMocks();
  session = {};
  vi.stubGlobal('chrome', mock);
  await load();
});
afterEach(() => {
  vi.unstubAllGlobals();
});
it('focuses an existing dashboard including its query string or creates exactly one', async () => {
  mock.runtime.getContexts.mockResolvedValueOnce([
    { documentUrl: ext + 'app.html?view=games', tabId: 8, windowId: 4 },
  ]);
  await ui('open');
  expect(mock.tabs.update).toHaveBeenCalledWith(8, { active: true });
  expect(mock.windows.update).toHaveBeenCalledWith(4, { focused: true });
  expect(mock.tabs.create).not.toHaveBeenCalled();
  await ui('open');
  expect(mock.tabs.create).toHaveBeenCalledWith({ url: ext + 'app.html', active: true });
});
it('reuses the sync tab, excludes spoofed senders and continues after restarting the worker', async () => {
  await Promise.all([ui('new'), ui('full')]);
  expect(mock.tabs.create).not.toHaveBeenCalled();
  expect(await send({ channel: 'ui', action: 'stop' }, relay)).toBeUndefined();
  expect(await send({ channel: 'ready' }, { ...relay, tab: { id: 6 } })).toBeNull();
  const run = await send({ channel: 'ready' }, relay);
  expect(run).toEqual(expect.any(String));
  const data = {
    channel: 'capture',
    run,
    event: { type: 'page', accountId: '1', limit: 20, data: page, dom: [] },
  };
  expect(await send(data, { ...relay, documentId: 'stale' })).toBe(false);
  expect(await send(data, relay)).toBe(true);
  await load();
  expect(await ui('status')).toMatchObject({ phase: 'syncing', mode: 'new', stored: 2 });
  expect(await ui('stop')).toMatchObject({ phase: 'stopped', scanned: 2 });
  expect(await send(data, relay)).toBe(false);
});
it('opens a tab when needed and halts when it closes', async () => {
  mock.tabs.query.mockResolvedValueOnce([]);
  await ui('full');
  expect(mock.tabs.create).toHaveBeenCalledTimes(1);
  remove(9);
  expect(await ui('status')).toMatchObject({ reason: 'TAB_CLOSED' });
});
it('reports course redirects and navigation', async () => {
  await ui('new');
  navigation(7, { url: 'https://www.duolingo.com/learn' });
  expect(await ui('status')).toMatchObject({ reason: 'CHESS_NOT_ENROLLED' });
});
it('rejects a web page trying to start sync', async () => {
  expect(
    await send({ channel: 'ui', action: 'full' }, { ...popup, url: 'https://example.test/' }),
  ).toBeUndefined();
  expect(mock.tabs.update).not.toHaveBeenCalled();
});
it('preserves the cached match count on an early rate limit and refuses later pages', async () => {
  await ui('full');
  const first = await send({ channel: 'ready' }, relay);
  await send(
    {
      channel: 'capture',
      run: first,
      event: {
        type: 'page',
        accountId: '1',
        limit: 20,
        data: { ...page, paginationToken: null },
        dom: [],
      },
    },
    relay,
  );
  await ui('full');
  const run = await send({ channel: 'ready' }, relay);
  await send(
    { channel: 'capture', run, event: { type: 'failure', reason: 'RATE_LIMIT_429' } },
    relay,
  );
  expect(await ui('status')).toMatchObject({
    phase: 'halted',
    reason: 'RATE_LIMIT_429',
    stored: 2,
    elo: 800,
  });
  expect(
    await send(
      {
        channel: 'capture',
        run,
        event: { type: 'page', accountId: '1', limit: 20, data: page, dom: [] },
      },
      relay,
    ),
  ).toBe(false);
});
it('starts history in the background without switching tabs or windows', async () => {
  mock.tabs.query.mockResolvedValueOnce([]);
  await ui('full');
  expect(mock.tabs.create).toHaveBeenCalledWith({ url: 'about:blank', active: false });
  expect(mock.windows.update).not.toHaveBeenCalled();
  expect(mock.tabs.update).not.toHaveBeenCalledWith(9, { active: true });
});

it('only detaches the running history tab on request and keeps focus elsewhere', async () => {
  await ui('separate');
  expect(mock.windows.create).not.toHaveBeenCalled();
  await ui('full');
  mock.tabs.get.mockResolvedValueOnce({ id: 7, url: 'https://www.duolingo.com/learn' });
  await ui('separate');
  expect(mock.windows.create).not.toHaveBeenCalled();
  await ui('separate');
  expect(mock.windows.create).toHaveBeenCalledWith(
    expect.objectContaining({ tabId: 7, focused: false }),
  );
  await ui('stop');
  await ui('separate');
  expect(mock.windows.create).toHaveBeenCalledTimes(1);
});
it('returns from a focused history tab only when requested by the synced account', async () => {
  const { openRepository } = await import('../../packages/browser/src/repository');
  const repo = await openRepository();
  try {
    await repo.save({ accountId: '1' }, []);
    await repo.preferences('1', { returnAfterSync: true });
    mock.runtime.getContexts.mockResolvedValueOnce([
      { documentUrl: ext + 'app.html', tabId: 8, windowId: 4 },
    ]);
    await ui('full');
    const run = await send({ channel: 'ready' }, relay);
    await send(
      {
        channel: 'capture',
        run,
        event: {
          type: 'page',
          accountId: '1',
          limit: 20,
          data: { ...page, paginationToken: null },
          dom: [],
        },
      },
      relay,
    );
    await vi.waitFor(() => expect(mock.tabs.update).toHaveBeenCalledWith(8, { active: true }));
  } finally {
    repo.close();
  }
});
it('accepts a delayed loading event but halts on a replacement history document', async () => {
  await ui('full');
  await send({ channel: 'ready' }, relay);
  navigation(7, { status: 'loading', url: history });
  navigation(7, { status: 'loading' });
  expect(await ui('status')).toMatchObject({ phase: 'syncing' });
  expect(await send({ channel: 'ready' }, { ...relay, documentId: 'replacement' })).toBeNull();
  expect(await ui('status')).toMatchObject({ reason: 'TAB_NAVIGATED_AWAY' });
});

it('binds Firefox messages to one isolated relay when documentId is unavailable', async () => {
  const origin = 'moz-extension://example/';
  const firefox = {
    ...mock,
    runtime: { ...mock.runtime, getURL: (file: string) => origin + file },
  };
  vi.stubGlobal('browser', firefox);
  await load();
  const source = { id: 'example', url: history, tab: { id: 7 }, frameId: 0 };
  const sender = { id: 'example', url: origin + 'popup.html' };
  const relayId = 'c3559074-6018-4bec-9d22-43caaee72ed1';
  await send({ channel: 'ui', action: 'new' }, sender);
  expect(await send({ channel: 'ready' }, source)).toBeUndefined();
  const run = await send({ channel: 'ready', relayId }, source);
  expect(run).toEqual(expect.any(String));
  const data = {
    channel: 'capture', run, relayId,
    event: { type: 'page', accountId: '1', limit: 20, data: page, dom: [] },
  };
  expect(await send({ ...data, relayId: relayId.replace('c', 'b') }, source)).toBe(false);
  expect(await send(data, source)).toBe(true);
  await send({ channel: 'ui', action: 'stop' }, sender);
  expect(mock.tabs.sendMessage).toHaveBeenCalledWith(7, { channel: 'cancel', run }, { frameId: 0 });
});

it('moves a hidden stalled history tab once and continues the same full sync', async () => {
  await ui('full');
  const run = await send({ channel: 'ready' }, relay);
  const capture = (event: unknown) => send({ channel: 'capture', run, event }, relay);
  const batch = { type: 'page', accountId: '1', limit: 20, data: page, dom: [] };
  const sample = { hidden: true, rows: 20, height: 900, bottom: true, pending: false, depth: 100 };
  await capture(batch);
  for (let i = 0; i < 5; i++) {
    await capture({ type: 'tick', sample: { ...sample, pending: true } });
    await capture({ type: 'tick', sample: { ...sample, bottom: false } });
  }
  expect(mock.windows.create).not.toHaveBeenCalled();
  mock.tabs.get.mockResolvedValueOnce({ id: 7, url: history, active: true });
  for (let i = 0; i < 7; i++) await capture({ type: 'tick', sample });
  expect(mock.windows.create).toHaveBeenCalledTimes(1);
  expect(mock.windows.create).toHaveBeenCalledWith(expect.objectContaining({ tabId: 7, focused: false }));
  expect(mock.tabs.reload).toHaveBeenCalledTimes(1);
  expect(await ui('status')).toMatchObject({ phase: 'syncing', stored: 2 });
  await capture({ ...batch, data: { ...page, paginationToken: null } });
  expect(await ui('status')).toMatchObject({ phase: 'complete', stored: 2 });
});
