/// <reference types="chrome" />
import { openRepository } from '@dcs/browser/repository';
import { commandSchema, type Command, type StoragePort } from '@dcs/shared';
import { begin, halt, historyUrl, initial, redirect, stop, type State } from './controller';
import { consume } from './engine';

const dashboardUrl = chrome.runtime.getURL('app.html');
const popupUrl = chrome.runtime.getURL('popup.html');
let current: State | undefined;
let repository: Promise<StoragePort> | undefined;
let queue = Promise.resolve();
let watchdog: ReturnType<typeof setTimeout> | undefined;
let opening: { id: number; windowId: number; at: number } | undefined;

function database() {
  return (repository ??= openRepository());
}
async function focus(id: number, windowId: number) {
  await chrome.tabs.update(id, { active: true });
  await chrome.windows.update(windowId, { focused: true });
}
async function openDashboard(faq = false) {
  const url = dashboardUrl + (faq ? '#faq' : '');
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['TAB'] });
  const tab = contexts.find((c) => c.documentUrl?.split(/[?#]/)[0] === dashboardUrl);
  const existing = tab
    ? { id: tab.tabId, windowId: tab.windowId }
    : opening && Date.now() - opening.at < 2000
      ? opening
      : null;
  if (existing) {
    if (faq) await chrome.tabs.update(existing.id, { url });
    return focus(existing.id, existing.windowId);
  }
  const created = await chrome.tabs.create({ url, active: true });
  if (created.id !== undefined)
    opening = { id: created.id, windowId: created.windowId, at: Date.now() };
}
async function returnToStats(id: string, tabId: number) {
  const account = (await (await database()).accounts()).find((a) => a.accountId === id);
  if (!account?.preferences.returnAfterSync) return;
  const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (active?.id === tabId && active.url && !redirect(active.url, true)) await openDashboard();
}
function expired(state: State) {
  return (
    state.status.phase === 'syncing' &&
    Date.now() - state.lastActivity > (state.status.hidden ? 150000 : 24000)
  );
}
function watch(s: State) {
  clearTimeout(watchdog);
  if (s.status.phase === 'syncing')
    watchdog = setTimeout(() => {
      void serial(async (state) => {
        if (state.status.phase === 'syncing') watch(state);
      });
    }, 25000);
}
async function cached(s: State) {
  const db = await database();
  const last = (await db.accounts()).sort((a, b) =>
    (b.lastSyncAt ?? '').localeCompare(a.lastSyncAt ?? ''),
  )[0];
  if (last) {
    const data = await db.read(last.accountId);
    s.status = {
      ...s.status,
      accountId: last.accountId,
      username: last.username ?? null,
      stored: data.matches.length,
      elo: data.snapshots.at(-1)?.elo ?? null,
      lastSyncAt: last.lastSyncAt ?? null,
    };
  }
}
async function publish(s: State) {
  if (
    !s.status.accountId &&
    ['halted', 'stopped'].includes(s.status.phase) &&
    s.status.reason !== 'STORAGE_ERROR'
  )
    await cached(s);
  current = { ...s, lastActivity: Date.now() };
  watch(current);
  await chrome.storage.session.set({ sync: current });
  void chrome.runtime
    .sendMessage({ channel: 'progress', status: current.status })
    .catch(() => undefined);
  if (s.status.phase !== 'syncing' && s.documentId) {
    void chrome.tabs
      .sendMessage(s.tab, { channel: 'cancel', run: s.run }, { documentId: s.documentId })
      .catch(() => undefined);
  }
  return current.status;
}
async function restore(): Promise<State> {
  if (!current) {
    const { sync } = (await chrome.storage.session.get('sync')) as { sync?: State };
    current = sync ?? initial();
    if (!sync) await cached(current);
    watch(current);
  }
  if (expired(current)) await publish(halt(current, 'STALLED'));
  return current;
}
// Serialize UI, tab lifecycle and capture events including the asynchronous IDB commit.
function serial<T>(task: (state: State) => Promise<T>) {
  const result = queue.then(restore).then(task);
  queue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}
async function command(state: State, action: Command) {
  if (action === 'status') return state.status;
  if (action === 'refresh') {
    if (state.status.phase === 'syncing') return state.status;
    const updated = initial();
    await cached(updated);
    return publish(updated);
  }
  if (action === 'open' || action === 'faq') {
    await openDashboard(action === 'faq');
    return state.status;
  }
  if (action === 'separate') {
    if (state.status.phase === 'syncing') {
      const tab = await chrome.tabs.get(state.tab);
      if (tab.url && !redirect(tab.url, true))
        await chrome.windows.create({ tabId: state.tab, focused: false, width: 780, height: 760 });
    }
    return state.status;
  }
  if (action === 'stop') return publish(stop(state));
  if (state.status.phase === 'syncing') return state.status;
  const [existing] = await chrome.tabs.query({ url: [historyUrl, historyUrl + '/*'] });
  const tab = existing ?? (await chrome.tabs.create({ url: 'about:blank', active: false }));
  if (tab.id === undefined) throw new Error('TAB_CLOSED');
  const next = begin(action, crypto.randomUUID(), tab.id, Date.now());
  await publish(next);
  try {
    // A fresh document replays Duolingo's own initial page load, never its private requests.
    if (existing?.url === historyUrl) await chrome.tabs.reload(tab.id);
    else await chrome.tabs.update(tab.id, { url: historyUrl });
  } catch {
    return publish(halt(next, 'TAB_CLOSED'));
  }
  return next.status;
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !sender.url || !message) return false;
  const page = sender.url.split(/[?#]/)[0];
  if (message.channel === 'ui' && (page === dashboardUrl || page === popupUrl)) {
    const action = commandSchema.safeParse(message.action);
    if (!action.success) return false;
    void serial((s) => command(s, action.data)).then(reply, () => reply(null));
    return true;
  }
  const tab = sender.tab?.id;
  if (
    tab === undefined ||
    sender.frameId !== 0 ||
    !sender.documentId ||
    redirect(sender.url, true) !== null
  )
    return false;
  if (message.channel !== 'ready' && message.channel !== 'capture') return false;
  const doc = sender.documentId;
  void serial(async (s) => {
    const active =
      s.tab === tab && s.status.phase === 'syncing' && (!s.documentId || doc === s.documentId);
    if (message.channel === 'ready') {
      // Chrome may deliver the initial loading event after document_start.
      // Only a different top-level document proves that history was reloaded.
      if (s.tab === tab && s.status.phase === 'syncing' && s.documentId && doc !== s.documentId)
        await publish(halt(s, 'TAB_NAVIGATED_AWAY'));
      if (!active) return null;
      await publish({ ...s, documentId: doc });
      return s.run;
    }
    if (!active || doc !== s.documentId || message.run !== s.run) return false;
    try {
      const next = await consume(s, message.event, await database(), new Date().toISOString());
      await publish(next);
      if (next.status.phase === 'complete' && next.status.accountId) {
        // A launcher failure must never turn a completed import into a storage error.
        void returnToStats(next.status.accountId, s.tab).catch(() => undefined);
      }
      return next.status.phase === 'syncing';
    } catch {
      await publish(halt(s, 'STORAGE_ERROR'));
      return false;
    }
  }).then(reply, () => reply(false));
  return true;
});
chrome.tabs.onRemoved.addListener((id) => {
  if (opening?.id === id) opening = undefined;
  if (current && current.tab !== id) return;
  void serial(async (s) => {
    if (s.tab === id && s.status.phase === 'syncing') await publish(halt(s, 'TAB_CLOSED'));
  });
});
chrome.tabs.onUpdated.addListener((id, change) => {
  if (current && current.tab !== id) return;
  if (!change.url && change.status !== 'loading') return;
  void serial(async (s) => {
    if (
      s.tab !== id ||
      s.status.phase !== 'syncing' ||
      (change.url === 'about:blank' && !s.documentId)
    )
      return;
    if (!change.url && !s.documentId) return;
    const url = change.url ?? (await chrome.tabs.get(id).catch(() => undefined))?.url;
    const reason = url ? redirect(url, !!s.status.scanned) : 'TAB_NAVIGATED_AWAY';
    if (reason) await publish(halt(s, reason));
  });
});
chrome.commands.onCommand.addListener((name) => {
  if (name === 'open-stats') void serial(() => openDashboard());
});
chrome.omnibox.onInputEntered.addListener(() => {
  void serial(() => openDashboard());
});
