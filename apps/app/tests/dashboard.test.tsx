// @vitest-environment jsdom
import { csv } from '../src/Transfer';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { cleanup, render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import type { StoragePort, Status, Reason, DuolingoBridgePort } from '@dcs/shared';
import { openRepository } from '../src/storage/repository';
import { Dashboard } from '../src/Dashboard';
import { game, now } from '../../../tests/phase2/fixtures';

let db: StoragePort;
const idle: Status = {
  phase: 'idle',
  mode: null,
  reason: null,
  accountId: null,
  username: null,
  elo: null,
  scanned: 0,
  added: 0,
  stored: 0,
  depth: 0,
  hidden: false,
  lastSyncAt: null,
};
let progress: (status: Status) => void;
const command = vi.fn<DuolingoBridgePort['command']>(async () => idle);
const bridge: DuolingoBridgePort = {
  command,
  subscribe(fn) {
    progress = fn;
    return () => {};
  },
};
const user = userEvent.setup();
const button = (name: string) => screen.getByRole('button', { name });
const show = () => render(<Dashboard db={db} bridge={bridge} />);
async function seed() {
  await db.save(
    { accountId: '1', username: 'Synthetic' },
    [
      game(0),
      game(1, { outcome: 'loss', playerColor: 'black' }),
      game(2, { outcome: 'draw', opponentKind: 'oscar', opponentName: null, opponentId: null }),
    ],
    [{ accountId: '1', observedAt: now, elo: 810 }],
  );
}
async function audit() {
  const result = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } });
  expect(result.violations.map((v) => [v.id, v.nodes[0]?.target])).toEqual([]);
}
beforeEach(async () => {
  command.mockClear();
  db = await openRepository();
  localStorage.clear();
  location.hash = '';
});
afterEach(async () => {
  cleanup();
  db.close();
  await new Promise<void>((resolve) => {
    indexedDB.deleteDatabase('duo-chess-local-db').onsuccess = () => resolve();
  });
});
it('offers a full sync and backup import on first launch, announces progress and stops', async () => {
  show();
  await screen.findByText('Sync My Chess Matches');
  expect(button('Import Backup JSON')).toBeTruthy();
  await audit();
  await user.click(button('Sync My Chess Matches'));
  expect(command).toHaveBeenCalledWith('full');
  act(() =>
    progress({
      ...idle,
      phase: 'syncing',
      mode: 'full',
      scanned: 23,
      added: 7,
      stored: 23,
      depth: 50,
    }),
  );
  expect((await screen.findByText(/23 scanned/)).textContent).toBe(
    '23 scanned · 7 new · 23 stored',
  );
  await user.click(button('Stop'));
  expect(command).toHaveBeenCalledWith('stop');
});
it.each<[Reason, string]>([
  ['NOT_LOGGED_IN', 'Sign in on the chess site'],
  ['CHESS_NOT_ENROLLED', 'Start the Chess course'],
  ['SCHEMA_DRIFT', 'Sync halted'],
  ['RATE_LIMIT_429', 'Sync halted'],
])('shows recovery for %s', async (reason, title) => {
  command.mockResolvedValueOnce({ ...idle, phase: 'halted', reason });
  show();
  expect(await screen.findByRole('heading', { name: title })).toBeTruthy();
});
it('distinguishes an empty account from empty filters', async () => {
  command.mockResolvedValueOnce({ ...idle, phase: 'empty' });
  show();
  expect(await screen.findByText('No games played yet')).toBeTruthy();
});
it('persists filters across views, scopes rates and resets empty results', async () => {
  await seed();
  show();
  await screen.findByText('3 matches stored');
  await user.selectOptions(screen.getByLabelText('Outcome'), 'win');
  expect(await screen.findByText(/rates for all 3/i)).toBeTruthy();
  await user.click(button('Charts'));
  expect((screen.getByLabelText('Outcome') as HTMLSelectElement).value).toBe('win');
  await user.selectOptions(screen.getByLabelText('Piece color'), 'black');
  expect(await screen.findByText('No matches found')).toBeTruthy();
  await user.click(button('Reset All Filters'));
  await screen.findByText('Games played');
  await waitFor(async () =>
    expect((await db.read('1')).account.preferences.filters?.outcome).toBeUndefined(),
  );
  await audit();
});
it('switches accounts and themes, opens game details and dismisses a backup reminder', async () => {
  await seed();
  await db.save({ accountId: '2', username: 'Second' }, [game(3, { accountId: '2' })]);
  show();
  await screen.findByText('3 matches stored');
  await user.click(button('Dismiss reminder'));
  await waitFor(async () => expect((await db.read('1')).account.dismissedAt).toBeTruthy());
  await user.click(button('Settings'));
  await user.selectOptions(screen.getByLabelText('Theme'), 'dark');
  expect(document.documentElement.dataset.theme).toBe('dark');
  await user.click(button('Games'));
  await user.type(screen.getByLabelText('Search opponents'), 'OscarFan');
  await user.click(screen.getAllByRole('button', { name: /OscarFan/ })[0]!);
  expect(screen.getByRole('dialog')).toBeTruthy();
  await user.keyboard('{Escape}');
  expect(screen.queryByLabelText('Account')).toBeNull();
  await user.click(button('Sync & Backup'));
  await user.selectOptions(screen.getByLabelText('Account'), '2');
  expect(await screen.findByText('1 match stored')).toBeTruthy();
});
it('previews imports and requires confirmation before replacing local games', async () => {
  await seed();
  const backup = await db.exportBackup(now);
  await db.save({ accountId: '1' }, [game(3)]);
  show();
  await screen.findByText('4 matches stored');
  await user.click(button('Sync & Backup'));
  await user.upload(
    screen.getByLabelText('Backup file'),
    new File([backup], 'backup.json', { type: 'application/json' }),
  );
  await user.click(await screen.findByRole('button', { name: 'Replace' }));
  expect((await db.read('1')).matches.length).toBe(4);
  await user.click(button('Confirm Replace'));
  expect(await screen.findByText('3 matches stored')).toBeTruthy();
});
it('protects formula-like opponent names without changing numeric Elo losses', () => {
  const text = csv([game(0, { opponentName: '=SUM(1,2)"', userEloDelta: -12 })]);
  expect(text).toContain(`"'=SUM(1,2)"""`);
  expect(text).toContain('"-12"');
});
it('keeps saved games visible after a failed sync and never presents the account rating as filtered Elo', async () => {
  await seed();
  command.mockResolvedValueOnce({ ...idle, phase: 'halted', reason: 'ACCOUNT_MISMATCH' });
  show();
  await screen.findByText('3 matches stored');
  await screen.findByText('Sync halted');
  expect(screen.getAllByText('810')).toHaveLength(2);
  await user.selectOptions(screen.getByLabelText('Opponent'), 'oscar');
  expect(screen.queryAllByText('810')).toHaveLength(0);
  expect(screen.getAllByText('No samples')).toHaveLength(2);
});
it('keeps account Elo visible for filtered and empty match lists', async () => {
  await seed();
  show();
  await screen.findByText('3 matches stored');
  await user.click(button('Charts'));
  await user.selectOptions(screen.getByLabelText('Opponent'), 'oscar');
  expect(screen.getByText('Overall account Elo.')).toBeTruthy();
  const chart = () => screen.getByRole('img', { name: /Elo progression/ });
  expect(chart()).toBeTruthy();
  await user.selectOptions(screen.getByLabelText('Outcome'), 'loss');
  expect(screen.getByText('No matches found')).toBeTruthy();
  expect(chart()).toBeTruthy();
  await user.selectOptions(screen.getByLabelText('Elo frequency'), 'daily');
  expect(chart()).toBeTruthy();
  await user.selectOptions(screen.getByLabelText('Date'), 'single');
  await user.clear(screen.getByLabelText('Day'));
  await user.type(screen.getByLabelText('Day'), '2026-03-24');
  expect(screen.getByText(/No ratings were recorded during these dates/)).toBeTruthy();
});
it('rejects invalid files without offering destructive actions', async () => {
  await seed();
  show();
  await screen.findByText('3 matches stored');
  await user.click(button('Sync & Backup'));
  await user.upload(
    screen.getByLabelText('Backup file'),
    new File(['{}'], 'bad.json', { type: 'application/json' }),
  );
  await screen.findByText(/Invalid backup/);
  expect(screen.queryByRole('button', { name: 'Replace' })).toBeNull();
  expect((await db.read('1')).matches.length).toBe(3);
});
it('plots both colors and opponent splits without invalid coordinates', async () => {
  await db.save({ accountId: '1' }, [
    game(0, { userEloAfter: 712 }),
    game(1, { playerColor: 'black', opponentKind: 'oscar', userEloAfter: 730 }),
  ]);
  show();
  await screen.findByText('2 matches stored');
  await user.click(button('Charts'));
  for (const value of ['color', 'opponent']) {
    await user.selectOptions(screen.getByLabelText('Compare Elo'), value);
    const chart = screen.getByRole('img', { name: /Elo progression/ });
    expect(chart.querySelectorAll('circle')).toHaveLength(2);
    expect(chart.textContent).not.toContain('NaN');
    for (const marker of chart.querySelectorAll('circle'))
      expect(Number.isFinite(Number(marker.getAttribute('cy')))).toBe(true);
  }
});
it('keeps an explicit daily grouping for long histories after reopening', async () => {
  await db.save({ accountId: '1' }, [game(-200), game(1)]);
  show();
  await screen.findByText('2 matches stored');
  const group = () => screen.getByLabelText('Group games by') as HTMLSelectElement;
  expect(group().value).toBe('weekly');
  await user.selectOptions(group(), 'daily');
  await waitFor(async () =>
    expect((await db.read('1')).account.preferences.granularity).toBe('daily'),
  );
  cleanup();
  show();
  await screen.findByText('2 matches stored');
  expect(group().value).toBe('daily');
});
it('uses a neutral bot label and preserves human names and ratings', async () => {
  await db.save({ accountId: '1' }, [
    game(0, {
      opponentKind: 'oscar',
      opponentName: 'Oscar',
      opponentId: null,
      opponentElo: null,
      opponentAvatarUrl: 'https://d3gq3s1iyyx31w.cloudfront.net/bot.png',
    }),
    game(1, { opponentName: 'Oscar', opponentElo: 777 }),
  ]);
  show();
  await screen.findByText('2 matches stored');
  expect(screen.getByRole('button', { name: /Oscar.*777 Elo/ })).toBeTruthy();
  await user.selectOptions(screen.getByLabelText('Opponent'), 'oscar');
  expect(screen.queryByRole('button', { name: /777 Elo/ })).toBeNull();
  const bot = screen.getByRole('button', { name: /Adaptive bot.*Adaptive Elo/ });
  expect(bot.textContent).not.toContain('Oscar');
  expect(bot.querySelector('img')).toBeNull();
  await user.click(bot);
  expect(screen.getByRole('dialog').textContent).toContain('Adaptive Elo');
});
it('explains sync and privacy before the first import and restores focus on Escape', async () => {
  show();
  await screen.findByText('Sync My Chess Matches');
  expect(screen.getByText(/Independent and free forever/)).toBeTruthy();
  expect(screen.getByText(/Use at your own risk/)).toBeTruthy();
  const faq = button('FAQ');
  await user.click(faq);
  const dialog = await screen.findByRole('dialog', { name: 'FAQ' });
  const disclosure = screen.getByText('Can you see my password or cookies?');
  await user.click(disclosure);
  expect(disclosure.closest('details')?.open).toBe(true);
  expect(dialog.textContent).toContain('Anyone with the file can read it.');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(faq);
});
it('displays allowed pictures, supports initials and falls back on a failed image', async () => {
  const avatar = 'https://d3gq3s1iyyx31w.cloudfront.net/avatar.png';
  await db.save({ accountId: '1' }, [game(0, { opponentAvatarUrl: avatar })]);
  show();
  await screen.findByText('1 match stored');
  const picture = () => document.querySelector<HTMLImageElement>('.game img');
  expect(picture()?.src).toBe(avatar);
  expect(picture()?.getAttribute('referrerpolicy')).toBe('no-referrer');
  await user.click(button('Settings'));
  await user.click(screen.getByLabelText('Show profile pictures'));
  await user.click(button('Games'));
  expect(picture()).toBeNull();
  await user.click(button('Settings'));
  await user.click(screen.getByLabelText('Show profile pictures'));
  await user.click(button('Games'));
  await act(async () => {
    picture()?.dispatchEvent(new Event('error'));
  });
  expect(picture()).toBeNull();
  expect(document.querySelector('.avatar')?.textContent).toBe('O');
});
