import { observe } from './network';

// Capture early hydration during the worker handshake. Discard it on ordinary page visits.
const queue: unknown[] = [];
let channel: string | undefined;
let active = false,
  closed = false;
function post(event: unknown) {
  if (closed) return;
  if (active) window.postMessage({ channel, event }, location.origin);
  else if (queue.length < 30) queue.push(event);
}
const uninstall = observe(post);
function start() {
  if (closed) return;
  active = true;
  for (const event of queue) post(event);
  queue.length = 0;
}
function close() {
  if (closed) return;
  closed = true;
  queue.length = 0;
  uninstall();
  window.removeEventListener('dcs:connect:v2', connect);
  if (channel) {
    window.removeEventListener(channel + ':observe', start);
    window.removeEventListener(channel + ':release', close);
  }
}

// Pair one main-world observer with each isolated relay, even with multiple installations.
function connect(event: Event) {
  if (event.defaultPrevented || !(event instanceof CustomEvent)) return;
  const id = event.detail;
  if (typeof id !== 'string' || !/^dcs:history:[a-f0-9-]{36}$/.test(id)) return;
  event.preventDefault();
  window.removeEventListener('dcs:connect:v2', connect);
  channel = id;
  window.addEventListener(channel + ':observe', start);
  window.addEventListener(channel + ':release', close);
}
window.addEventListener('dcs:connect:v2', connect);
setTimeout(() => {
  if (!active) close();
}, 15000);
