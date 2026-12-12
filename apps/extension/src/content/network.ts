import { isAvatar } from '@dcs/shared/urls';
import type { Reason } from '@dcs/shared';

interface Target {
  accountId: string;
  limit: number | null;
}
export function endpoint(value: string): Target | null {
  try {
    const u = new URL(value, location.href);
    if (u.username || u.password || u.origin !== 'https://www.duolingo.com') return null;
    const history = /^\/chess\/1\/(\d+)\/matches$/.exec(u.pathname);
    if (history?.[1])
      return { accountId: history[1], limit: Number(u.searchParams.get('matchesLimit') ?? 20) };
    const profile = /^\/2023-05-23\/users\/(\d+)$/.exec(u.pathname);
    return profile?.[1] ? { accountId: profile[1], limit: null } : null;
  } catch {
    return null;
  }
}
function sameTarget(t: Target, url: string) {
  const other = endpoint(url);
  return other?.accountId === t.accountId && other.limit === t.limit;
}
export function httpFailure(code: number): Reason | null {
  if (code === 429) return 'RATE_LIMIT_429';
  if (code === 401 || code === 403) return 'AUTH_EXPIRED';
  if (code === 404) return 'CHESS_NOT_ENROLLED';
  return code >= 200 && code < 300 ? null : 'NETWORK_ERROR';
}
const drift = { type: 'failure', reason: 'SCHEMA_DRIFT' } as const;
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
const fields = [
  'matchId',
  'userColor',
  'opponentId',
  'opponentName',
  'opponentEloRating',
  'result',
  'outcome',
  'opponentType',
];
function scalar(v: unknown) {
  return v === null || typeof v === 'string' || typeof v === 'number' ? v : undefined;
}
export function project(target: Target, body: unknown) {
  const { accountId, limit } = target;
  if (limit === null) {
    if (
      record(body) &&
      String(body.id) === accountId &&
      typeof body.username === 'string' &&
      body.username.length <= 256
    )
      return { type: 'identity' as const, accountId, username: body.username };
    return null;
  }
  if (!record(body) || !Array.isArray(body.matchHistory) || body.matchHistory.length > 500)
    return drift;
  const matchHistory = body.matchHistory.map((m) => {
    if (!record(m)) return null;
    const data: Record<string, unknown> = Object.fromEntries(
      fields.map((key) => [key, scalar(m[key])]),
    );
    const picture = record(m.opponentAvatarInfo) ? m.opponentAvatarInfo.avatarUrl : null;
    if (typeof picture === 'string' && picture.length <= 2048 && isAvatar(picture))
      data.opponentAvatarInfo = { avatarUrl: picture };
    return data;
  });
  if (body.paginationToken != null && typeof body.paginationToken !== 'string') return drift;
  return {
    type: 'page' as const,
    accountId,
    limit,
    data: {
      matchHistory,
      eloRating: scalar(body.eloRating),
      paginationToken: body.paginationToken ? 'more' : null,
    },
  };
}

// Both hooks pass the original call and return value through unchanged.
export function observe(emit: (value: unknown) => void) {
  let stopped = false;
  const names = new Map<string, string>();
  let account: string | undefined;
  const original = window.fetch;
  const proto = XMLHttpRequest.prototype;
  const open = proto.open,
    send = proto.send;
  const targets = new WeakMap<XMLHttpRequest, Target>();
  const pending = (t: Target) => {
    if (t.limit !== null) emit({ type: 'pending' });
  };
  const error = (t: Target, reason: Reason) => {
    if (stopped) return;
    if (t.limit !== null || reason === 'AUTH_EXPIRED' || reason === 'RATE_LIMIT_429')
      emit({ type: 'failure', reason });
  };
  const deliver = (t: Target, data: unknown) => {
    if (stopped) return;
    const event = project(t, data);
    if (!event) return;
    if (event.type === 'identity') {
      if (account === t.accountId) emit(event);
      else if (!account && names.size < 20) names.set(t.accountId, event.username);
      return;
    }
    if (event.type === 'page' && !account) {
      account = t.accountId;
      const username = names.get(account);
      names.clear();
      if (username) emit({ type: 'identity', accountId: account, username });
    }
    emit(event);
  };
  window.fetch = function (...args) {
    const response = original.apply(this, args);
    if (stopped) return response;
    const [input, init] = args;
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const t = endpoint(url);
    if (
      !t ||
      (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase() !== 'GET'
    )
      return response;
    pending(t);
    void response.then(
      async (res) => {
        if (stopped) return;
        const failure = httpFailure(res.status);
        if (failure) return error(t, failure);
        if (res.redirected && !sameTarget(t, res.url)) return error(t, 'NOT_LOGGED_IN');
        if (Number(res.headers.get('content-length')) > 2000000) return error(t, 'SCHEMA_DRIFT');
        try {
          deliver(t, await res.clone().json());
        } catch {
          error(t, 'SCHEMA_DRIFT');
        }
      },
      () => error(t, 'NETWORK_ERROR'),
    );
    return response;
  };
  proto.open = function (this: XMLHttpRequest, ...args: Parameters<typeof open>) {
    targets.delete(this);
    const t = stopped ? null : endpoint(String(args[1]));
    if (t && args[0].toUpperCase() === 'GET') targets.set(this, t);
    return Reflect.apply(open, this, args);
  } as typeof open;
  proto.send = function (...args) {
    const t = stopped ? null : targets.get(this);
    if (t) {
      pending(t);
      this.addEventListener(
        'loadend',
        () => {
          if (stopped) return;
          const failure = httpFailure(this.status);
          if (failure) return error(t, failure);
          if (this.responseURL && !sameTarget(t, this.responseURL))
            return error(t, 'NOT_LOGGED_IN');
          try {
            deliver(
              t,
              this.responseType === 'json' ? this.response : JSON.parse(this.responseText),
            );
          } catch {
            error(t, 'SCHEMA_DRIFT');
          }
        },
        { once: true },
      );
    }
    return send.apply(this, args);
  };
  const wrappedFetch = window.fetch,
    wrappedOpen = proto.open,
    wrappedSend = proto.send;
  return () => {
    stopped = true;
    names.clear();
    if (window.fetch === wrappedFetch) window.fetch = original;
    if (proto.open === wrappedOpen) proto.open = open;
    if (proto.send === wrappedSend) proto.send = send;
  };
}
