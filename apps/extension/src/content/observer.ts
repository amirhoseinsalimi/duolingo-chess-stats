import { observe } from './network';

// Capture early hydration during the worker handshake. Discard it on ordinary page visits.
const queue: unknown[] = [];
let active = false,
  closed = false;
function post(event: unknown) {
  if (closed) return;
  if (active) window.postMessage({ channel: 'dcs.history.v1', event }, location.origin);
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
  window.removeEventListener('dcs:observe', start);
  window.removeEventListener('dcs:release', close);
}
window.addEventListener('dcs:observe', start);
window.addEventListener('dcs:release', close);
setTimeout(() => {
  if (!active) close();
}, 15000);
