import { extensionApi } from '@dcs/browser/api';
import { reasons } from '@dcs/browser/messages';
import { ExtensionBridgeClient } from '@dcs/browser/client';
import type { Command, DuolingoBridgePort, Status } from '@dcs/shared';
const api = extensionApi();
const bridge: DuolingoBridgePort = new ExtensionBridgeClient();
const titles = {
  idle: 'Ready to sync',
  syncing: 'Syncing',
  complete: 'Sync complete',
  empty: 'No games played',
  stopped: 'Sync stopped',
  halted: 'Sync halted',
};
const get = (id: string) => document.getElementById(id)!;
const button = (id: string) => get(id) as HTMLButtonElement;
const text = (id: string, value: string) => {
  get(id).textContent = value;
};
const depth = get('depth') as HTMLProgressElement;
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const number = new Intl.NumberFormat();
let revision = 0;
function render(s: Status) {
  const active = s.phase === 'syncing';
  document.body.dataset.phase = s.phase;
  const account =
    s.username ??
    (s.accountId ? 'Account ' + s.accountId : active ? 'Checking account…' : 'No account synced');
  text(
    'account',
    s.accountId && s.scanned === 0 && s.phase === 'halted' ? 'Saved · ' + account : account,
  );
  text('stored', number.format(s.stored));
  text('elo', s.elo === null ? '—' : number.format(s.elo));
  text('last', s.lastSyncAt ? date.format(new Date(s.lastSyncAt)) : 'Never');
  text('status', titles[s.phase]);
  text(
    'detail',
    s.reason
      ? reasons[s.reason]
      : s.phase === 'idle'
        ? 'Sync New checks your latest matches.'
        : s.phase === 'empty'
          ? 'Play your first chess match, then sync again.'
          : number.format(s.scanned) + ' scanned · ' + number.format(s.added) + ' new',
  );
  depth.hidden = !active;
  if (active) depth.removeAttribute('value');
  else depth.value = s.depth;
  for (const id of ['new', 'full']) {
    button(id).hidden = active;
    button(id).disabled = active;
  }
  button('stop').hidden = !active;
  button('stop').disabled = !active;
  button('open').disabled = false;
  button('faq').disabled = false;
}
async function request(action: Command) {
  const id = ++revision;
  if (action !== 'status') button(action).disabled = true;
  try {
    const state = await bridge.command(action);
    if (revision === id) render(state);
  } catch {
    if (revision === id) {
      text('status', 'Connection interrupted');
      text('detail', 'Reopen the popup to reconnect.');
    }
  }
}
text('version', 'v' + api.runtime.getManifest().version);
for (const action of ['new', 'full', 'stop', 'open', 'faq'] as const)
  button(action).addEventListener('click', () => void request(action));
bridge.subscribe((state) => {
  revision++;
  render(state);
});
void request('status');
