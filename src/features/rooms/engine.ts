import {
  skipMahjongDecision,
  type TableState,
} from '@/features/games/logic/hk-mahjong/game';
import type { ChatPolicy } from '@/features/rooms/game';
import { GAMES } from '@/features/rooms/games';
import { cleanName } from '@/features/rooms/player-name';
import type { GameId } from '@/features/rooms/types';
import {
  BOT_LEVELS,
  BotLevel,
  HOST_NOTICE_MS,
  LEAVE_GRACE_MS,
  MAX_STRIKES,
  OutWhy,
  Room,
  RoomError,
  RoomView,
  supportsBots,
} from '@/features/rooms/types';

export { cleanName, NAME_MAX } from '@/features/rooms/player-name';

const namesOf = (room: Room) =>
  room.names ?? Array<string | null>(room.tokens.length).fill(null);

export function newRoom(
  game: GameId,
  code: string,
  token: string,
  now = Date.now(),
  name?: unknown,
): Room {
  const tokens: (string | null)[] = Array(GAMES[game].maxPlayers).fill(null);
  tokens[0] = token;
  const names: (string | null)[] = Array(tokens.length).fill(null);
  names[0] = cleanName(name);
  return {
    code,
    game,
    tokens,
    names,
    status: 'waiting',
    state: null,
    version: 1,
    createdAt: now,
    host: 0,
  };
}

/** Which seat a token holds, or null. */
export function seatOf(room: Room, token: unknown): number | null {
  if (typeof token !== 'string' || !token) return null;
  const seat = room.tokens.indexOf(token);
  return seat === -1 ? null : seat;
}

const occupied = (room: Room, seat: number) =>
  Boolean(room.tokens[seat] || room.bots?.[seat]);

export const seated = (room: Room) =>
  room.tokens.filter((_, seat) => occupied(room, seat)).length;

export const takeoverEnabled = (room: Room) =>
  supportsBots(room.game) &&
  (room.options as { botTakeover?: unknown } | null)?.botTakeover === true;

const seenOf = (room: Room) =>
  room.seen ?? Array<number | null>(room.tokens.length).fill(null);
const botsOf = (room: Room): NonNullable<Room['bots']> =>
  room.bots ?? Array<null>(room.tokens.length).fill(null);

function initialPresence(room: Room, now: number) {
  return takeoverEnabled(room)
    ? room.tokens.map((token) => (token ? now : null))
    : undefined;
}

const outOf = (room: Room) =>
  room.out ?? Array<boolean>(room.tokens.length).fill(false);
const strikesOf = (room: Room) =>
  room.strikes ?? Array<number>(room.tokens.length).fill(0);
const leftOf = (room: Room) =>
  room.left ?? Array<number | null>(room.tokens.length).fill(null);
const whyOf = (room: Room) =>
  room.why ?? Array<OutWhy | null>(room.tokens.length).fill(null);
const stampOf = (room: Room) => room.stamp ?? room.createdAt;
export const hostOf = (room: Room) => room.host ?? 0;

const put = <T>(items: T[], at: number, value: T) =>
  items.map((v, i) => (i === at ? value : v));

/** Closes the gaps left by players who went away, so seats run 0..n-1 again. */
function compact(room: Room): Room {
  const keep = room.tokens.flatMap((_, i) => (occupied(room, i) ? [i] : []));
  if (keep.every((old, i) => old === i)) return room;
  const pad = <T>(items: T[], fill: T) => [
    ...keep.map((i) => items[i]),
    ...Array<T>(room.tokens.length - keep.length).fill(fill),
  ];
  return {
    ...room,
    tokens: pad(room.tokens, null),
    bots: room.bots && pad(room.bots, null),
    seen: room.seen && pad(room.seen, null),
    names: pad(namesOf(room), null),
    out: pad(outOf(room), false),
    strikes: pad(strikesOf(room), 0),
    left: pad(leftOf(room), null),
    why: pad(whyOf(room), null),
    // the admin keeps their role; their seat number may have moved up
    host: Math.max(0, keep.indexOf(hostOf(room))),
  };
}

function begin(room: Room, rng?: () => number, now = Date.now()): Room {
  const tidy = compact(room);
  const n = tidy.tokens.length;
  return {
    ...tidy,
    status: 'playing',
    seen: initialPresence(tidy, now),
    state: GAMES[room.game].start(seated(tidy), rng, room.options, now),
    out: Array<boolean>(n).fill(false),
    strikes: Array<number>(n).fill(0),
    left: Array<number | null>(n).fill(null),
    why: Array<OutWhy | null>(n).fill(null),
    stamp: now,
    version: room.version + 1,
  };
}

/** Passes the admin role to another player still in the room (the first one still in the game). */
function handOverHost(room: Room, now: number): Room {
  const out = outOf(room);
  const left = leftOf(room);
  const others = room.tokens.flatMap((t, i) =>
    t && i !== hostOf(room) && !room.bots?.[i] ? [i] : [],
  );
  const next =
    others.find((i) => !out[i] && left[i] === null) ??
    others.find((i) => left[i] === null) ??
    others[0];
  return next === undefined ? room : { ...room, host: next, hostAt: now };
}

/** Takes a seat out of the room altogether (it can be taken by someone else). */
function removeSeat(room: Room, seat: number, now: number): Room {
  if (!occupied(room, seat)) return room;
  const emptied: Room = {
    ...room,
    tokens: put(room.tokens, seat, null),
    bots: room.bots && put(room.bots, seat, null),
    seen: room.seen && put(room.seen, seat, null),
    names: put(namesOf(room), seat, null),
    out: put(outOf(room), seat, false),
    strikes: put(strikesOf(room), seat, 0),
    left: put(leftOf(room), seat, null),
    why: put(whyOf(room), seat, null),
    version: room.version + 1,
  };
  return seat === hostOf(room) ? handOverHost(emptied, now) : emptied;
}

/**
 * Takes a free seat with `newToken`. A player who already has a seat (same
 * token) just gets it back, so reloading the page does not lose the game, and
 * coming back after pressing "keluar" cancels the leaving.
 */
export function join(
  room: Room,
  existingToken: unknown,
  newToken: string,
  rng?: () => number,
  name?: unknown,
  now = Date.now(),
): { room: Room; token: string; you: number } {
  const seat = seatOf(room, existingToken);
  if (seat !== null) {
    return {
      room: revive(room, seat, now),
      token: existingToken as string,
      you: seat,
    };
  }

  if (room.status !== 'waiting')
    throw new RoomError('Permainan sudah dimulai', 409);
  const free = room.tokens.findIndex((_, seat) => !occupied(room, seat));
  if (free === -1 || free >= capacityOf(room))
    throw new RoomError('Room sudah penuh', 409);

  const tokens = [...room.tokens];
  tokens[free] = newToken;
  const names = [...namesOf(room)];
  names[free] = cleanName(name);
  let next: Room = { ...room, tokens, names, version: room.version + 1 };
  // an empty room (everyone left) has no admin: the newcomer becomes it
  if (!room.tokens[hostOf(room)]) next = { ...next, host: free, hostAt: now };
  if (GAMES[room.game].autoStart && seated(next) === next.tokens.length)
    next = begin(next, rng, now);
  return { room: next, token: newToken, you: free };
}

/** How many seats this room offers: all of them, or fewer if the game's settings say so. */
export function capacityOf(room: Room): number {
  const def = GAMES[room.game];
  const limit = def.capacity?.(room.options ?? def.defaultOptions);
  return limit === undefined
    ? room.tokens.length
    : Math.min(room.tokens.length, limit);
}

/** Lets a game's moderator run everything that has come due. */
function runClock(room: Room, now: number, rng?: () => number): Room {
  const def = GAMES[room.game];
  if (!def.tick || room.status !== 'playing' || room.state === null)
    return room;
  let next = room;
  for (let i = 0; i < 12; i++) {
    const away = leftOf(next).flatMap((at, seat) =>
      at !== null && next.tokens[seat] && !outOf(next)[seat] ? [seat] : [],
    );
    const state = def.tick(next.state, now, rng, away);
    if (!state) break;
    next = {
      ...next,
      state,
      status: def.isOver(state) ? 'over' : 'playing',
      stamp: now,
      version: next.version + 1,
    };
    if (next.status !== 'playing') break;
  }
  return next;
}

/** A player is back: cancel their leaving. */
export function revive(room: Room, seat: number, now = Date.now()): Room {
  const left = leftOf(room);
  if (outOf(room)[seat]) return room;
  const covering = Boolean(room.bots?.[seat] && room.tokens[seat]);
  const seen = seenOf(room);
  const heartbeat =
    room.status === 'playing' &&
    takeoverEnabled(room) &&
    (seen[seat] === null ||
      now - seen[seat]! >= 5_000 ||
      left[seat] !== null ||
      covering);
  if (left[seat] === null && !covering && !heartbeat) return room;
  return {
    ...room,
    left: put(left, seat, null),
    seen: heartbeat ? put(seen, seat, now) : room.seen,
    bots: covering ? put(botsOf(room), seat, null) : room.bots,
    strikes: covering ? put(strikesOf(room), seat, 0) : room.strikes,
    version: room.version + 1,
  };
}

const requireHost = (room: Room, token: unknown, what: string) => {
  const seat = seatOf(room, token);
  if (seat === null || seat !== hostOf(room))
    throw new RoomError(`Hanya admin room yang bisa ${what}`, 403);
  return seat;
};

/** The admin starts games that wait for a variable number of players. */
export function start(
  room: Room,
  token: unknown,
  rng?: () => number,
  now = Date.now(),
): Room {
  requireHost(room, token, 'memulai');
  if (room.status !== 'waiting')
    throw new RoomError('Permainan sudah dimulai', 409);
  const { minPlayers } = GAMES[room.game];
  if (seated(room) < minPlayers) {
    throw new RoomError(`Butuh minimal ${minPlayers} pemain`, 409);
  }
  if (seated(room) > capacityOf(room))
    throw new RoomError('Jumlah pemain melebihi kapasitas room', 409);
  return begin(room, rng, now);
}

/** The admin changes the game's settings while everyone is still waiting. */
export function setOptions(
  room: Room,
  token: unknown,
  raw: unknown,
  now = Date.now(),
): Room {
  requireHost(room, token, 'mengubah pengaturan');
  if (room.status !== 'waiting')
    throw new RoomError('Pengaturan hanya bisa diubah sebelum mulai', 409);
  const def = GAMES[room.game];
  if (!def.sanitizeOptions && !supportsBots(room.game))
    throw new RoomError('Game ini tidak punya pengaturan', 400);
  const prev =
    room.options && typeof room.options === 'object'
      ? (room.options as Record<string, unknown>)
      : {};
  const sanitized = def.sanitizeOptions ? def.sanitizeOptions(raw) : prev;
  const nextOpts =
    sanitized && typeof sanitized === 'object'
      ? { ...(sanitized as Record<string, unknown>) }
      : sanitized;
  if (nextOpts && typeof nextOpts === 'object') {
    for (const key of [
      'maxStrikes',
      'leaveGraceSeconds',
      'turnSeconds',
    ] as const) {
      if (prev[key] !== undefined && !(key in nextOpts)) {
        (nextOpts as Record<string, unknown>)[key] = prev[key];
      }
    }
  }
  const next = {
    ...room,
    options: nextOpts,
    stamp: now,
    version: room.version + 1,
  };
  if (supportsBots(room.game)) {
    const requested = (raw as { botTakeover?: unknown } | null)?.botTakeover;
    const previous = (prev as { botTakeover?: unknown }).botTakeover;
    if (typeof requested === 'boolean' || typeof previous === 'boolean')
      next.options = {
        ...(nextOpts && typeof nextOpts === 'object' ? nextOpts : {}),
        botTakeover: typeof requested === 'boolean' ? requested : previous,
      };
  }
  if (seated(next) > capacityOf(next))
    throw new RoomError('Kapasitas tidak boleh kurang dari jumlah pemain', 409);
  return next;
}

export function addBot(
  room: Room,
  token: unknown,
  level: unknown,
  rng?: () => number,
  now = Date.now(),
): Room {
  requireHost(room, token, 'menambah bot');
  if (!supportsBots(room.game) || room.status !== 'waiting')
    throw new RoomError(
      'Bot hanya bisa ditambah di lobby Mahjong atau catur.',
      409,
    );
  if (typeof level !== 'string' || !Object.hasOwn(BOT_LEVELS, level))
    throw new RoomError('Level bot tidak valid.');
  const seat = room.tokens.findIndex((_, i) => !occupied(room, i));
  if (seat < 0 || seat >= capacityOf(room))
    throw new RoomError('Room sudah penuh.', 409);
  const next = {
    ...room,
    bots: put(botsOf(room), seat, { level: level as BotLevel, since: now }),
    version: room.version + 1,
  };
  return seated(next) === capacityOf(next) ? begin(next, rng, now) : next;
}

export function act(
  room: Room,
  token: unknown,
  move: unknown,
  rng?: () => number,
  now = Date.now(),
): Room {
  return resolveMove(room, token, move, rng, now).room;
}

/** Advance the authoritative clock even if it makes the submitted move stale. */
export function resolveMove(
  room: Room,
  token: unknown,
  move: unknown,
  rng?: () => number,
  now = Date.now(),
): { room: Room; applied: boolean } {
  const seat = seatOf(room, token);
  if (seat === null) throw new RoomError('Kamu bukan pemain di room ini', 403);
  if (outOf(room)[seat])
    throw new RoomError('Kamu sudah dikeluarkan dari permainan', 403);
  if (room.status === 'waiting')
    throw new RoomError('Permainan belum dimulai', 409);
  if (room.status === 'over')
    throw new RoomError('Permainan sudah selesai', 409);

  const def = GAMES[room.game];
  // anything that came due while nobody was looking happens first
  const present = takeoverEnabled(room) ? revive(room, seat, now) : room;
  const clocked = runClock(present, now, rng);
  const timed = sweepSeats(clocked, now, rng);
  if (
    timed !== clocked ||
    (def.fixedTurnClock && timed !== present) ||
    timed.status !== 'playing'
  )
    return { room: timed, applied: false };
  const state = def.move(timed.state, seat, move, rng, {
    host: hostOf(room),
    now,
  });
  return {
    applied: true,
    room: {
      ...timed,
      state,
      status: def.isOver(state) ? 'over' : 'playing',
      // playing again means they are back
      left: put(leftOf(timed), seat, null),
      stamp: def.passive?.(move, timed.state, state) ? stampOf(timed) : now,
      version: timed.version + 1,
    },
  };
}

/** Changes the display name of the token's seat. */
export function rename(room: Room, token: unknown, name: unknown): Room {
  const seat = seatOf(room, token);
  if (seat === null) throw new RoomError('Kamu bukan pemain di room ini', 403);
  const names = [...namesOf(room)];
  const clean = cleanName(name);
  if (names[seat] === clean) return room;
  names[seat] = clean;
  return { ...room, names, version: room.version + 1 };
}

/**
 * The player pressed "keluar" (or closed the page). Before a game, or after it,
 * the seat is simply freed. In the middle of a game they get a short grace to
 * come back before they are taken out of it. Leaving twice changes nothing.
 */
export function leaveRoom(room: Room, token: unknown, now = Date.now()): Room {
  const seat = seatOf(room, token);
  if (seat === null) return room;
  if (room.status === 'playing' && !outOf(room)[seat]) {
    const left = leftOf(room);
    if (left[seat] !== null) return room;
    return { ...room, left: put(left, seat, now), version: room.version + 1 };
  }
  return removeSeat(room, seat, now);
}

/**
 * The admin removes another player. Before or after a game that frees the
 * seat; in the middle of one the player is taken out of the game and the others
 * carry on (or the last one wins).
 */
export function kick(
  room: Room,
  token: unknown,
  seat: unknown,
  rng?: () => number,
  now = Date.now(),
): Room {
  const host = requireHost(room, token, 'mengeluarkan pemain');
  if (
    !Number.isInteger(seat) ||
    (seat as number) < 0 ||
    (seat as number) >= room.tokens.length
  ) {
    throw new RoomError('Pemain tidak ada', 400);
  }
  const target = seat as number;
  if (target === host)
    throw new RoomError('Admin tidak bisa mengeluarkan dirinya sendiri', 400);
  if (!occupied(room, target)) return room;
  if (room.status === 'playing' && room.bots?.[target] && !room.tokens[target])
    throw new RoomError('Bot hanya bisa dihapus dari lobby.', 409); // seat already empty

  if (room.status === 'playing' && !outOf(room)[target]) {
    if (room.game === 'mahjong-hk') {
      const replaced = {
        ...coverSeat(room, target, now),
        tokens: put(room.tokens, target, null),
        names: put(namesOf(room), target, null),
      };
      const state = skipMahjongDecision(
        room.state as TableState,
        target,
        rng,
        now,
      );
      return state === room.state
        ? replaced
        : withBotState(replaced, state, now);
    }
    return eliminate(room, target, rng, now, 'kicked');
  }
  return removeSeat(room, target, now);
}

/** Starts another round once one has ended. */
export function rematch(
  room: Room,
  token: unknown,
  rng?: () => number,
  now = Date.now(),
): Room {
  const seat = seatOf(room, token);
  if (seat === null) throw new RoomError('Kamu bukan pemain di room ini', 403);
  if (outOf(room)[seat])
    throw new RoomError('Kamu sudah dikeluarkan dari permainan', 403);
  // a second click after the first already restarted: nothing to do
  if (room.status !== 'over') return room;

  // players who were removed during the game do not come back for the next one
  const out = outOf(room);
  const def = GAMES[room.game];
  const fullTable = room.tokens.every((_, i) => occupied(room, i) && !out[i]);
  if (fullTable && def.rematchVote) {
    const botReady = room.bots?.reduce(
      (state, bot, i) => (bot ? def.rematchVote!(state, i).state : state),
      room.state,
    );
    const vote = def.rematchVote(botReady ?? room.state, seat);
    if (!vote.unanimous)
      return vote.state === room.state
        ? room
        : { ...room, state: vote.state, version: room.version + 1 };
  }
  const tidy = compact({
    ...room,
    tokens: room.tokens.map((t, i) => (out[i] ? null : t)),
    bots: room.bots?.map((bot, i) => (out[i] ? null : bot)),
  });
  const n0 = tidy.tokens.length;
  const next: Room = {
    ...tidy,
    seen: initialPresence(tidy, now),
    out: Array<boolean>(n0).fill(false),
    strikes: Array<number>(n0).fill(0),
    left: Array<number | null>(n0).fill(null),
    why: Array<OutWhy | null>(n0).fill(null),
    stamp: now,
    version: room.version + 1,
  };

  const n = seated(next);
  // too few left to play (or a fixed-size game missing someone): wait for more
  if (n < def.minPlayers || (def.autoStart && n < def.maxPlayers)) {
    return { ...next, status: 'waiting', state: null };
  }
  return {
    ...next,
    status: 'playing',
    state: def.restart(room.state, n, rng, room.options, now),
  };
}

/** Takes a player out of the running game; the others carry on, or win. */
export function eliminate(
  room: Room,
  seat: number,
  rng?: () => number,
  now = Date.now(),
  why: OutWhy = 'left',
): Room {
  const out = [...outOf(room)];
  if (room.status !== 'playing' || out[seat] || !room.tokens[seat]) return room;
  out[seat] = true;
  const def = GAMES[room.game];
  const state = def.eliminate
    ? def.eliminate(room.state, seat, rng, now)
    : room.state;
  const next: Room = {
    ...room,
    out,
    why: put(whyOf(room), seat, why),
    left: put(leftOf(room), seat, null),
    state,
    status: def.isOver(state) ? 'over' : 'playing',
    stamp: now,
    version: room.version + 1,
  };
  // someone who is out cannot be the admin
  return seat === hostOf(room) ? handOverHost(next, now) : next;
}

/** Plays for a seat until the game stops waiting for it (or nothing can be played). */
function autoplay(
  room: Room,
  seat: number,
  now: number,
  rng?: () => number,
): unknown {
  const def = GAMES[room.game];
  let state = room.state;
  for (let i = 0; i < 4; i++) {
    const waiting = def.waiting?.(state);
    if (!waiting || !waiting.seats.includes(seat)) break;
    const move = def.autoMove?.(state, seat, rng);
    if (move == null) break;
    try {
      state = def.move(state, seat, move, rng, {
        host: hostOf(room),
        now,
        automatic: true,
      });
    } catch {
      break;
    }
  }
  return state;
}

/** A missed turn: a strike and a forced move, and out after the last strike. */
function roomTuning(room: Room) {
  const opts = (
    room.options && typeof room.options === 'object' ? room.options : {}
  ) as {
    turnSeconds?: number;
    maxStrikes?: number;
    leaveGraceSeconds?: number;
  };
  return {
    turnSeconds:
      !GAMES[room.game].fixedTurnClock &&
      typeof opts.turnSeconds === 'number' &&
      opts.turnSeconds >= 10
        ? Math.round(opts.turnSeconds)
        : 0,
    maxStrikes:
      typeof opts.maxStrikes === 'number' && opts.maxStrikes >= 1
        ? Math.round(opts.maxStrikes)
        : MAX_STRIKES,
    leaveGraceMs:
      GAMES[room.game].reconnectGraceMs?.(room.state) ??
      (typeof opts.leaveGraceSeconds === 'number' && opts.leaveGraceSeconds >= 3
        ? Math.round(opts.leaveGraceSeconds) * 1000
        : LEAVE_GRACE_MS),
  };
}

function penalize(
  room: Room,
  seat: number,
  rng: (() => number) | undefined,
  now: number,
): Room {
  const strikes = [...strikesOf(room)];
  strikes[seat] += 1;
  const marked = { ...room, strikes };
  if (strikes[seat] >= roomTuning(room).maxStrikes)
    return eliminate(marked, seat, rng, now, 'idle');

  const def = GAMES[room.game];
  const state = autoplay(room, seat, now, rng);
  return {
    ...marked,
    state,
    status: def.isOver(state) ? 'over' : 'playing',
    stamp: now,
    version: room.version + 1,
  };
}

/**
 * Applies what time has done to a running game, with no one having to report
 * it: players who pressed "keluar" and did not come back within the grace are
 * taken out, and a player who sat on their turn too long gets a strike and a
 * forced move. Returns `room` itself when nothing has to change, so it is cheap
 * to ask on every poll.
 */
export function sweep(room: Room, now = Date.now(), rng?: () => number): Room {
  return sweepSeats(runClock(room, now, rng), now, rng);
}

function sweepSeats(room: Room, now: number, rng?: () => number): Room {
  let next = room;
  if (next.status !== 'playing') return next;
  const tuning = roomTuning(next);
  const left = leftOf(room);
  for (let seat = 0; seat < room.tokens.length; seat++) {
    if (next.status !== 'playing') break;
    if (next.bots?.[seat] || outOf(next)[seat] || !next.tokens[seat]) continue;
    const at = left[seat];
    const seen = next.seen?.[seat];
    const leftExpired = at !== null && now - at > tuning.leaveGraceMs;
    const canCover = takeoverEnabled(next);
    const lostConnection =
      canCover &&
      seen != null &&
      now - seen >= Math.max(20_000, tuning.leaveGraceMs);
    if (leftExpired || lostConnection) {
      next = canCover
        ? coverSeat(next, seat, now)
        : eliminate(next, seat, rng, now, 'left');
    }
  }
  if (next.status !== 'playing') return next;

  const waiting = GAMES[next.game].waiting?.(next.state);
  const waitSec =
    waiting && tuning.turnSeconds > 0 ? tuning.turnSeconds : waiting?.seconds;
  const deadline = stampOf(next) + (waitSec ?? 0) * 1000;
  if (waiting && waitSec && now >= deadline) {
    const def = GAMES[next.game];
    if (def.timeout) {
      const state = def.timeout(next.state);
      return {
        ...next,
        state,
        status: def.isOver(state) ? 'over' : 'playing',
        stamp: now,
        version: next.version + 1,
      };
    }
    for (const seat of waiting.seats) {
      if (next.status !== 'playing') break;
      if (next.bots?.[seat]) {
        const state = autoplay(next, seat, now, rng);
        if (state !== next.state) next = withBotState(next, state, now);
      } else if (!outOf(next)[seat]) {
        next = penalize(next, seat, rng, now);
      }
    }
  }
  return next;
}

function coverSeat(room: Room, seat: number, now: number): Room {
  const next = {
    ...room,
    bots: put(botsOf(room), seat, { level: 'medium', since: now }),
    left: put(leftOf(room), seat, null),
    version: room.version + 1,
  } satisfies Room;
  return seat === hostOf(room) ? handOverHost(next, now) : next;
}

function withBotState(room: Room, state: unknown, now: number): Room {
  return {
    ...room,
    state,
    status: GAMES[room.game].isOver(state) ? 'over' : 'playing',
    stamp: now,
    version: room.version + 1,
  };
}

export function applyBotMove(
  room: Room,
  seat: number,
  move: unknown,
  rng: () => number,
  now: number,
): Room {
  if (room.status !== 'playing' || !room.bots?.[seat]) return room;
  const ticked = sweep(room, now, rng);
  if (ticked !== room) return ticked;
  const state = GAMES[room.game].move(room.state, seat, move, rng, {
    host: hostOf(room),
    now,
    automatic: true,
  });
  return withBotState(room, state, now);
}

/** The only way a room reaches a client: shaped for one viewer. */
export function toView(
  room: Room,
  token?: unknown,
  now = Date.now(),
): RoomView {
  const seat = seatOf(room, token);
  const def = GAMES[room.game];
  const waiting =
    room.status === 'playing' && room.state !== null
      ? def.waiting?.(room.state)
      : null;
  const tuning = roomTuning(room);
  const waitSec =
    waiting && tuning.turnSeconds > 0 ? tuning.turnSeconds : waiting?.seconds;
  const out = outOf(room);
  const practice =
    room.game === 'chess' &&
    room.bots?.some((bot, i) => Boolean(bot) && !room.tokens[i]) === true;
  return {
    code: room.code,
    game: room.game,
    status: room.status,
    seat,
    joined: room.tokens.map((_, i) => occupied(room, i)),
    ...(practice && { practice }),
    ...(room.bots?.some(Boolean) && {
      bots: room.bots.map((bot) => bot?.level ?? null),
    }),
    names: namesOf(room).map((name, i) => {
      const bot = room.bots?.[i];
      if (!bot) return name;
      if (room.tokens[i]) return `${name || `Pemain ${i + 1}`} (Bot)`;
      return `Bot ${BOT_LEVELS[bot.level]}`;
    }),
    capacity: capacityOf(room),
    minPlayers: def.minPlayers,
    version: room.version,
    state:
      room.state === null
        ? null
        : def.view(room.state, seat, { host: hostOf(room), now, practice }),
    options: room.options ?? def.defaultOptions ?? null,
    out,
    outWhy: whyOf(room),
    strikes: strikesOf(room),
    maxStrikes: tuning.maxStrikes,
    host: hostOf(room),
    hostNotice: room.hostAt
      ? Math.max(0, Math.ceil((room.hostAt + HOST_NOTICE_MS - now) / 1000))
      : 0,
    leaving: leftOf(room).flatMap((at, s) =>
      at !== null && room.tokens[s] && !out[s]
        ? [
            {
              seat: s,
              goneIn: Math.max(
                0,
                Math.ceil((tuning.leaveGraceMs - (now - at)) / 1000),
              ),
            },
          ]
        : [],
    ),
    waiting:
      waiting && waitSec
        ? {
            seats: waiting.seats,
            seconds: waitSec,
            remaining: Math.max(
              0,
              Math.ceil((stampOf(room) + waitSec * 1000 - now) / 1000),
            ),
          }
        : null,
  };
}

/** What a seat may say and read in this room's chat. Everyone talks to everyone unless the game says otherwise. */
export function chatPolicy(room: Room, seat: number | null): ChatPolicy {
  const def = GAMES[room.game];
  if (def.chat && room.status !== 'waiting' && room.state !== null) {
    return def.chat(room.state, seat);
  }
  return { send: seat === null ? null : 'all', read: ['all'] };
}

/** The seat `seat` may open an audio call with, if the game has voice. */
export function voiceOf(
  room: Room,
  seat: number | null,
): { peer: number; dir: 'send' | 'receive' } | null {
  const def = GAMES[room.game];
  if (seat === null || !def.voice || room.status === 'waiting') return null;
  if (room.state === null) return null;
  return def.voice(room.state, seat);
}
