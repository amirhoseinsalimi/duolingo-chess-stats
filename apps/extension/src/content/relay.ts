import { extensionApi } from '@dcs/browser/api';
import { pagesPerPause, pauseSeconds, readSlowSync } from '@dcs/browser/pacing';
import { jitter } from '../background/controller';
import { detector, inspect, readRows, scrollPanel } from './dom';
import { project } from './network';

const api = extensionApi();
const relayId = crypto.randomUUID();
const channel = 'dcs:history:' + crypto.randomUUID();
window.dispatchEvent(new CustomEvent('dcs:connect:v2', { detail: channel, cancelable: true }));

let slowSync = true;
let pages = 0;
let resumeAt = 0;
let run: string | undefined;
let closed = false,
  pending = 0,
  received = false,
  history = false;
let timer: ReturnType<typeof setTimeout>;
let account: string | undefined;
const names = new Map<string, string>();
const fallbackIds = new Set<string>();

function close() {
  if (closed) return;
  closed = true;
  clearTimeout(timer);
  window.dispatchEvent(new Event(channel + ':release'));
  window.removeEventListener('message', onMessage);
  api.runtime.onMessage.removeListener(cancel);
}
function cancel(message: { channel: string; run: string }) {
  if (message.channel === 'cancel' && message.run === run) close();
}
async function forward(event: unknown) {
  if (closed) return false;
  if (!run) return false;
  try {
    const active = await api.runtime.sendMessage({ channel: 'capture', relayId, run, event });
    if (active !== true) close();
  } catch {
    close();
  }
  return !closed;
}
function onMessage(message: MessageEvent) {
  if (
    !run ||
    closed ||
    message.source !== window ||
    message.origin !== location.origin ||
    message.data?.channel !== channel
  )
    return;
  const event = message.data.event;
  if (!event || typeof event !== 'object') return;
  if (event.type === 'pending') {
    pending++;
    return;
  }
  if (event.type === 'failure') {
    void forward({ type: 'failure', reason: event.reason });
    return;
  }
  if (typeof event.accountId !== 'string' || !/^\d{1,24}$/.test(event.accountId)) return;
  if (
    event.type === 'identity' &&
    typeof event.username === 'string' &&
    event.username.length <= 256
  ) {
    if (names.size < 20) names.set(event.accountId, event.username);
    if (account === event.accountId)
      void forward({ type: 'identity', accountId: account, username: event.username });
    return;
  }
  if (event.type !== 'page' || !Number.isInteger(event.limit)) return;
  pending = Math.max(0, pending - 1);
  const failure = detector();
  if (failure) {
    void forward({ type: 'failure', reason: failure });
    return;
  }
  // Project again in the isolated world. The website can also post messages.
  const result = project({ accountId: event.accountId, limit: event.limit }, event.data);
  if (!result || result.type !== 'page') {
    void forward({ type: 'failure', reason: 'SCHEMA_DRIFT' });
    return;
  }
  if (slowSync && event.limit > 0 && result.data.matchHistory.length > 0) {
    pages++;
    if (pages % pagesPerPause === 0 && result.data.paginationToken) {
      resumeAt = performance.now() + pauseSeconds * 1000;
    }
  }
  received = true;
  history ||= event.limit > 0;
  account = event.accountId;
  void forward({ ...result, dom: readRows(), username: names.get(event.accountId) });
}
function schedule(delay = jitter(Math.random())) {
  if (!closed) timer = setTimeout(() => void tick(), delay);
}
async function tick() {
  if (closed) return;
  const reason = detector();
  if (reason) {
    await forward({ type: 'failure', reason });
    return;
  }
  // A deliberate pause must not count as a stationary end-of-history tick.
  const remaining = resumeAt - performance.now();
  if (remaining > 0) {
    schedule(remaining);
    return;
  }
  const sample = inspect(pending > 0);
  if (!history && received && !sample.pending && sample.rows) {
    const rows = readRows().filter((r) => r.matchId && !fallbackIds.has(r.matchId));
    if (rows.length) {
      if (!(await forward({ type: 'fallback', rows }))) return;
      rows.forEach((r) => fallbackIds.add(r.matchId!));
    }
  }
  if (!(await forward({ type: 'tick', sample }))) return;
  if (
    performance.now() >= resumeAt &&
    received && !pending && sample.rows && (history || fallbackIds.size)
  ) scrollPanel();
  schedule();
}
api.runtime.onMessage.addListener(cancel);
window.addEventListener('message', onMessage);
void api.runtime.sendMessage({ channel: 'ready', relayId }).then(async (id: unknown) => {
  if (typeof id !== 'string' || closed) {
    close();
    return;
  }
  run = id;
  slowSync = await readSlowSync().catch(() => true);
  if (closed) return;
  window.dispatchEvent(new Event(channel + ':observe'));
  schedule();
}, close);
