import { createHash } from 'node:crypto';

import { CODE_ALPHABET } from '@/features/rooms/code-format';
import { cleanName } from '@/features/rooms/player-name';
import { RoomError } from '@/features/rooms/types';
import {
  type Admission,
  type Description,
  idSchema,
  MAX_SEATS,
  type RoomView,
} from '@/features/trap-tails/net/admission';

import { getRedisConfig, redisCommand } from './upstash';

const ROOM_TTL = 7200;
const SIGNAL_TTL = 180;
const CAS = `
local current = redis.call('GET', KEYS[1])
if not current or cjson.decode(current).revision ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
return 1`;
const LIMIT = `
local value = redis.call('INCR', KEYS[1])
if value == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return value`;

type Member = { name: string; hash: string };
type Checkpoint = {
  match: string;
  epoch: number;
  serial: number;
  board: string;
  score: string;
};
type Room = {
  revision: number;
  locked: boolean;
  closed: boolean;
  members: (Member | null)[];
  checkpoint?: Checkpoint;
};
type MemoryEntry = { value: string; expires: number };
const globalMemory = globalThis as typeof globalThis & {
  trapTailsRooms?: Map<string, MemoryEntry>;
};
const memory = (globalMemory.trapTailsRooms ??= new Map());

const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');
const prefix = () =>
  `trap-tails:${process.env.VERCEL_ENV === 'preview' ? 'preview' : 'app'}`;
const roomKey = (code: string) => `${prefix()}:${code}:room`;
const signalKey = (code: string, member: Member, kind: 'offer' | 'answer') =>
  `${prefix()}:${code}:${member.hash}:${kind}`;

function cached(key: string) {
  const entry = memory.get(key);
  if (entry && entry.expires > Date.now()) return entry.value;
  if (entry) memory.delete(key);
  return null;
}
function writeMemory(key: string, value: string, ttl: number) {
  if (memory.size > 1000) for (const old of memory.keys()) cached(old);
  memory.set(key, { value, expires: Date.now() + ttl * 1000 });
}
const parse = <T>(data: string | null): T | null =>
  data === null ? null : (JSON.parse(data) as T);

function newCode() {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (value) => CODE_ALPHABET[value % CODE_ALPHABET.length],
  ).join('');
}

export async function runRoom(
  op: Admission,
  supplied: string | null,
  ip: string,
) {
  const config = getRedisConfig();
  if (
    !config &&
    (process.env.VERCEL || process.env.NODE_ENV === 'production')
  ) {
    throw new RoomError('Online Party storage is unavailable.', 503);
  }
  let commands = 0;
  async function command<T>(args: (number | string)[], fallback: () => T) {
    commands++;
    return config ? redisCommand<T>(config, args) : fallback();
  }
  async function combine(keys: string[]) {
    return command<(string | null)[]>(['MGET', ...keys], () =>
      keys.map(cached),
    );
  }
  async function limit(key: string, max: number, seconds: number) {
    const limitKey = `${prefix()}:limit:${key}`;
    const hits = await command<number>(
      ['EVAL', LIMIT, 1, limitKey, seconds],
      () => {
        const old = cached(limitKey);
        if (old === null) writeMemory(limitKey, '1', seconds);
        else memory.get(limitKey)!.value = String(Number(old) + 1);
        return Number(memory.get(limitKey)!.value);
      },
    );
    if (hits > max)
      throw new RoomError('Too many requests. Try again shortly.', 429);
  }
  const wrap = <T>(value: T) => ({
    value,
    commands,
    backing: config ? 'redis' : 'memory',
  });
  if (op.type === 'create' || op.type === 'join') await limit(hash(ip), 30, 60);
  if (op.type === 'create') {
    const member = { name: cleanName(op.name) ?? 'Host', hash: hash(op.token) };
    for (let i = 0; i < 6; i++) {
      const code = newCode();
      const key = roomKey(code);
      const room: Room = {
        revision: 0,
        locked: false,
        closed: false,
        members: Array.from({ length: MAX_SEATS }, (_, seat) =>
          seat === 0 ? member : null,
        ),
      };
      const value = JSON.stringify(room);
      const saved = await command<string | null>(
        ['SET', key, value, 'EX', ROOM_TTL, 'NX'],
        () => {
          if (cached(key)) return null;
          writeMemory(key, value, ROOM_TTL);
          return 'OK';
        },
      );
      if (saved === 'OK') return wrap({ code, seat: 0, token: op.token });
    }
    throw new RoomError('Could not generate a room code.', 503);
  }

  const token = op.type === 'join' ? op.token : supplied;
  if (!idSchema.safeParse(token).success)
    throw new RoomError('Invalid seat token.', 403);
  const tokenHash = hash(token!);
  if (op.type === 'offer' || op.type === 'answer')
    await limit(tokenHash, 24, 60);
  const code = op.code;
  const key = roomKey(code);
  for (let retry = 0; retry < 5; retry++) {
    const [raw] = await combine([key]);
    const room = parse<Room>(raw);
    if (!room || room.closed)
      throw new RoomError('The room has closed or expired.', 404);
    while (room.members.length < MAX_SEATS) room.members.push(null);
    const seat = room.members.findIndex((m) => m?.hash === tokenHash);
    if (op.type !== 'join' && seat < 0)
      throw new RoomError('This seat is no longer in the room.', 403);
    if (op.type === 'poll') {
      const guests = room.members
        .map((m, i) => (i > 0 && m ? { member: m, seat: i } : null))
        .filter((m) => m !== null);
      const view: RoomView = {
        code,
        seat,
        locked: room.locked,
        members: room.members.map((m) => m?.name ?? null),
        offers: Array(MAX_SEATS).fill(null),
        answer: null,
      };
      if (seat === 0 && guests.length) {
        const signals = await combine(
          guests.map((g) => signalKey(code, g.member, 'offer')),
        );
        guests.forEach((guest, i) => {
          view.offers[guest.seat] = parse<Description>(signals[i]);
        });
      } else if (seat > 0) {
        const [answer] = await combine([
          signalKey(code, room.members[seat]!, 'answer'),
        ]);
        view.answer = parse<Description>(answer);
      }
      return wrap(view);
    }
    if (op.type === 'offer' || op.type === 'answer') {
      if (
        (op.type === 'offer' && seat === 0) ||
        (op.type === 'answer' && (seat !== 0 || op.seat === 0))
      ) {
        throw new RoomError('Invalid connection direction.', 403);
      }
      const peer = room.members[op.type === 'offer' ? seat : op.seat];
      if (!peer) throw new RoomError('This seat is unavailable.', 409);
      const signal = signalKey(code, peer, op.type);
      const desc = JSON.stringify({ attempt: op.attempt, sdp: op.sdp });
      await command(['SET', signal, desc, 'EX', SIGNAL_TTL], () => {
        writeMemory(signal, desc, SIGNAL_TTL);
        return 'OK';
      });
      return wrap({ ok: true });
    }
    let result: unknown = { ok: true };
    const revision = room.revision;
    if (op.type === 'join') {
      if (seat >= 0) return wrap({ code, seat, token });
      if (room.locked)
        throw new RoomError('The match has already started.', 409);
      const free = room.members.findIndex((m) => m === null);
      if (free < 0) throw new RoomError('The room is full.', 409);
      room.members[free] = {
        hash: tokenHash,
        name: cleanName(op.name) ?? `Player ${free + 1}`,
      };
      result = { code, seat: free, token };
    } else if (op.type === 'start') {
      if (seat !== 0)
        throw new RoomError('Only the host can start the match.', 403);
      if (room.locked) {
        if (room.members.filter(Boolean).length === op.seats)
          return wrap(result);
        throw new RoomError('The roster changed.', 409);
      }
      if (
        room.members.filter(Boolean).length !== op.seats ||
        room.members.slice(0, op.seats).some((m) => m === null)
      ) {
        throw new RoomError(
          'The roster changed. Wait for all players to connect.',
          409,
        );
      }
      room.locked = true;
    } else if (op.type === 'checkpoint') {
      if (seat !== 0 || !room.locked)
        throw new RoomError(
          'Only the active host can save match progress.',
          403,
        );
      const last = room.checkpoint;
      if (
        last &&
        (op.epoch < last.epoch ||
          (op.epoch === last.epoch &&
            (op.match !== last.match || op.serial <= last.serial)))
      )
        return wrap(result);
      room.checkpoint = {
        match: op.match,
        epoch: op.epoch,
        serial: op.serial,
        board: op.board,
        score: op.score,
      };
    } else if (op.type === 'kick') {
      if (seat !== 0)
        throw new RoomError('Only the host can remove players.', 403);
      if (!room.locked || !room.members[op.seat]) return wrap(result);
      room.members[op.seat] = null;
    } else if (op.type === 'leave') {
      if (seat === 0) room.closed = true;
      else room.members[seat] = null;
    }
    room.revision++;
    const value = JSON.stringify(room);
    const saved = await command<number>(
      ['EVAL', CAS, 1, key, revision, value, ROOM_TTL],
      () => {
        if (parse<Room>(cached(key))?.revision !== revision) return 0;
        writeMemory(key, value, ROOM_TTL);
        return 1;
      },
    );
    if (saved === 1) return wrap(result);
  }
  throw new RoomError('The room changed. Try again.', 409);
}
