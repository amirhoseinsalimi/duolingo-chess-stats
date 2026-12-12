import { useState, useMemo } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { isAvatar, sortGames, type Match } from '@dcs/shared';
import { date, human, pretty, sign, total } from './format';
import { Icon } from './Art';

function opponentRating(g: Match) {
  if (g.opponentElo !== null) return g.opponentElo + ' Elo';
  return g.opponentKind === 'oscar' ? 'Adaptive Elo' : null;
}

function Avatar({ game: g, pictures }: { game: Match; pictures: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = g.opponentAvatarUrl;
  return (
    <span aria-hidden="true" className={'avatar ' + g.opponentKind}>
      {pictures && url && url !== failed && isAvatar(url) ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(url)}
        />
      ) : (
        human(g).slice(0, 1).toUpperCase()
      )}
    </span>
  );
}
function Detail({ game: g }: { game: Match }) {
  const fields = [
    ['Result', pretty(g.outcome)],
    ['Piece color', pretty(g.playerColor)],
    ['Time', date(g.playedAt)],
    [
      'Time source',
      g.playedAtPrecision === 'inferred' ? 'Estimated from match ID' : g.playedAtPrecision,
    ],
    ['Opponent', human(g)],
    [
      'Opponent type',
      g.opponentKind === 'oscar' ? 'Oscar (bot)' : g.opponentKind === 'human' ? 'Player' : 'Bot',
    ],
    ['Opponent ID', g.opponentId],
    ['Opponent rating', opponentRating(g)],
    ['Starting Elo', g.userEloBefore],
    ['Final Elo', g.userEloAfter],
    ['Elo change', g.userEloDelta === null ? null : sign(g.userEloDelta)],
    ['Termination', g.terminationReason],
    ['Moves', g.moveCount],
    ['Seconds', g.durationSeconds],
    ['Match ID', g.matchId],
    ['Captured', date(g.capturedAt)],
    ['Source', g.source],
  ];
  return (
    <Dialog.Portal>
      <div aria-hidden="true" className="overlay" />
      <Dialog.Content className="modal card">
        <div className="row">
          <Dialog.Title>Game details</Dialog.Title>
          <Dialog.Close className="link">Close</Dialog.Close>
        </div>
        <Dialog.Description>Against {human(g)}</Dialog.Description>
        <dl>
          {fields.map(
            ([label, value]) =>
              value != null && (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ),
          )}
        </dl>
        {g.matchUrl && (
          <a href={g.matchUrl} target="_blank" rel="noopener noreferrer">
            Open match
          </a>
        )}
      </Dialog.Content>
    </Dialog.Portal>
  );
}
export function Games({
  games,
  recent = false,
  pictures,
}: {
  games: Match[];
  recent?: boolean;
  pictures: boolean;
}) {
  const [order, setOrder] = useState<Parameters<typeof sortGames>[1]>('newest');
  const [page, setPage] = useState(0);
  const index = Math.max(0, Math.min(page, Math.ceil(games.length / 25) - 1));
  const list = useMemo(() => sortGames(games, order), [games, order]);
  return (
    <>
      {!recent && (
        <div className="row">
          <h2>{total(games.length)}</h2>
          <label>
            Sort by
            <select
              value={order}
              onChange={(e) => {
                setOrder(e.target.value as typeof order);
                setPage(0);
              }}
            >
              {Object.entries({
                newest: 'Newest first',
                oldest: 'Oldest first',
                highest: 'Highest Elo',
                lowest: 'Lowest Elo',
                gain: 'Biggest gain',
                loss: 'Biggest loss',
              }).map(([v, t]) => (
                <option
                  value={v}
                  key={v}
                  disabled={
                    !['newest', 'oldest'].includes(v) &&
                    !games.some(
                      (g) =>
                        (v === 'gain' || v === 'loss' ? g.userEloDelta : g.userEloAfter) !== null,
                    )
                  }
                >
                  {t}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {list.slice(index * 25, index * 25 + (recent ? 4 : 25)).map((g) => (
        <Dialog.Root key={g.matchId}>
          <Dialog.Trigger className="game">
            <Avatar game={g} pictures={pictures} />
            <span className="opponent">
              <bdi>{human(g)}</bdi>
              {g.opponentKind === 'oscar' && <small className="badge">Bot</small>}
              <small>
                {opponentRating(g) && opponentRating(g) + ' · '}
                <time title={g.playedAt ?? ''}>
                  {g.playedAtPrecision === 'inferred' ? '≈ ' : ''}
                  {date(g.playedAt)}
                </time>
              </small>
            </span>
            <span className={'piece ' + g.playerColor}>
              <Icon name="pawn" size={20} />
              {pretty(g.playerColor)}
            </span>
            {g.userEloAfter != null && (
              <span>
                {g.userEloAfter}
                {g.userEloDelta !== null ? ' (' + sign(g.userEloDelta) + ')' : ''}
              </span>
            )}
            <span className={'outcome ' + g.outcome}>{pretty(g.outcome)}</span>
            <span aria-hidden="true">›</span>
          </Dialog.Trigger>
          <Detail game={g} />
        </Dialog.Root>
      ))}
      {!recent && games.length > 25 && (
        <div className="row pager">
          <button disabled={!index} onClick={() => setPage(index - 1)}>
            Previous
          </button>
          Page {index + 1} of {Math.ceil(games.length / 25)}
          <button disabled={(index + 1) * 25 >= games.length} onClick={() => setPage(index + 1)}>
            Next
          </button>
        </div>
      )}
    </>
  );
}
