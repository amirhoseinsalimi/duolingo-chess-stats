import { setTimeout, clearTimeout } from 'node:timers';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import process from 'node:process';

// WebDriver BiDi installs the built extension temporarily, with no user profile or signing key.
export async function launchFirefox(downloads) {
  const path = resolve('dist/firefox');
  const { id } = JSON.parse(await readFile(path + '/manifest.json')).browser_specific_settings.gecko;
  const uuid = randomUUID();
  const profile = await mkdtemp(resolve(tmpdir(), 'dcs-fx-'));
  const prefs = {
    'extensions.webextensions.uuids': JSON.stringify({ [id]: uuid }),
    'browser.download.folderList': 2,
    'browser.download.dir': downloads,
    'browser.download.useDownloadDir': true,
    'browser.helperApps.neverAsk.saveToDisk': 'application/json,text/csv',
    'browser.shell.checkDefaultBrowser': false,
    'browser.startup.page': 0,
  };
  await writeFile(resolve(profile, 'user.js'), Object.entries(prefs)
    .map(([k, v]) => 'user_pref(' + JSON.stringify(k) + ', ' + JSON.stringify(v) + ');').join('\n'));
  const child = spawn(process.env.FIREFOX_PATH || 'firefox',
    ['-no-remote', '-headless', '-profile', profile, '--remote-debugging-port', '0', 'about:blank'],
    { env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' } });
  let socket;
  async function close() {
    socket?.close();
    if (child.pid && child.exitCode === null && !child.signalCode) {
      child.kill();
      await once(child, 'exit');
    }
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  }
  try {
    const port = await new Promise((ok, fail) => {
      const timer = setTimeout(() => fail(new Error('Firefox startup timed out')), 15000);
      child.on('error', fail);
      child.stderr.on('data', chunk => {
        const match = /WebDriver BiDi listening on ws:\/\/[^:]+:(\d+)/.exec(chunk.toString());
        if (match) {
          clearTimeout(timer);
          ok(match[1]);
        }
      });
    });
    socket = new globalThis.WebSocket('ws://127.0.0.1:' + port + '/session');
    await once(socket, 'open');
    let seq = 0;
    const pending = new Map();
    const events = new Map();
    socket.onmessage = ({ data }) => {
      const msg = JSON.parse(data);
      if (msg.type === 'event') return events.get(msg.method)?.(msg.params);
      pending.get(msg.id)?.(msg);
      pending.delete(msg.id);
    };
    const call = (method, params = {}) => new Promise((ok, fail) => {
      const id = ++seq;
      const timer = setTimeout(() => fail(new Error(method + ' timed out')), 12000);
      pending.set(id, msg => {
        clearTimeout(timer);
        if (msg.error) fail(new Error(method + ': ' + msg.message));
        else ok(msg.result);
      });
      socket.send(JSON.stringify({ id, method, params }));
    });
    const { capabilities } = await call('session.new', { capabilities: {} });
    await call('webExtension.install', { extensionData: { type: 'path', path } });
    const { context } = await call('browsingContext.create', { type: 'tab' });
    const navigate = page => call('browsingContext.navigate', {
      context, url: 'moz-extension://' + uuid + '/' + page, wait: 'complete',
    });
    const evaluate = async expression => {
      const res = await call('script.evaluate', { expression, target: { context }, awaitPromise: true });
      if (res.type === 'exception') throw new Error(res.exceptionDetails.text);
      return res.result.value;
    };
    return { close, evaluate, navigate, events, call, context, version: capabilities.browserVersion };
  } catch (error) {
    await close();
    throw error;
  }
}
