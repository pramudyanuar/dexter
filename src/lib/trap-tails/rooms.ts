import { createHash } from 'node:crypto';

import { CODE_ALPHABET } from '@/features/rooms/code-format';
import { cleanName } from '@/features/rooms/player-name';
import { RoomError } from '@/features/rooms/types';
import {
  type Admission,
  type Description,
  idSchema,
  MAX_SEATS,
  type RelayIn,
  type RoomView,
} from '@/features/trap-tails/net/admission';

import { getRedisConfig, redisCommand } from './upstash';

const ROOM_TTL = 7200;
const SIGNAL_TTL = 180;
const RELAY_TTL = 60;
const RELAY_CAP = 64;
const CAS = `
local current = redis.call('GET', KEYS[1])
if not current or cjson.decode(current).revision ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
return 1`;
const LIMIT = `
local value = redis.call('INCR', KEYS[1])
if value == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return value`;
const EXCHANGE_RELAY = `
if ARGV[1] == '1' then redis.call('SET', KEYS[2], '1', 'EX', ARGV[2]) end
for i = 3, #KEYS do
  local messages = cjson.decode(ARGV[i])
  redis.call('RPUSH', KEYS[i], unpack(messages))
  redis.call('LTRIM', KEYS[i], -${RELAY_CAP}, -1)
  redis.call('EXPIRE', KEYS[i], ARGV[2])
end
local items = redis.call('LRANGE', KEYS[1], 0, -1)
if #items > 0 then redis.call('DEL', KEYS[1]) end
return items`;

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
type RelayEntry = { items: string[]; expires: number };
const globalMemory = globalThis as typeof globalThis & {
  trapTailsRooms?: Map<string, MemoryEntry>;
  trapTailsRelays?: Map<string, RelayEntry>;
};
const memory = (globalMemory.trapTailsRooms ??= new Map());
const relayMemory = (globalMemory.trapTailsRelays ??= new Map());

const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');
const prefix = () =>
  `trap-tails:${process.env.VERCEL_ENV === 'preview' ? 'preview' : 'app'}`;
const roomKey = (code: string) => `${prefix()}:${code}:room`;
const signalKey = (code: string, member: Member, kind: 'offer' | 'answer') =>
  `${prefix()}:${code}:${member.hash}:${kind}`;
const relayActiveKey = (code: string, member: Member) =>
  `${prefix()}:${code}:${member.hash}:relay-on`;
const relayInboxKey = (code: string, member: Member) =>
  `${prefix()}:${code}:${member.hash}:relay-box`;

function pushRelayMemory(key: string, payload: string) {
  const now = Date.now();
  const entry = relayMemory.get(key);
  const items = entry && entry.expires > now ? entry.items : [];
  items.push(payload);
  if (items.length > RELAY_CAP) items.splice(0, items.length - RELAY_CAP);
  relayMemory.set(key, { items, expires: now + RELAY_TTL * 1000 });
}

function drainRelayMemory(key: string): string[] {
  const entry = relayMemory.get(key);
  relayMemory.delete(key);
  if (!entry || entry.expires <= Date.now()) return [];
  return entry.items;
}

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
        const keys = [
          ...guests.map((g) => signalKey(code, g.member, 'offer')),
          ...guests.map((g) => relayActiveKey(code, g.member)),
        ];
        const signals = await combine(keys);
        const relays = Array(MAX_SEATS).fill(false) as boolean[];
        let anyRelay = false;
        guests.forEach((guest, i) => {
          view.offers[guest.seat] = parse<Description>(signals[i]);
          if (signals[guests.length + i] !== null) {
            relays[guest.seat] = true;
            anyRelay = true;
          }
        });
        if (anyRelay) view.relays = relays;
      } else if (seat > 0) {
        const [answer] = await combine([
          signalKey(code, room.members[seat]!, 'answer'),
        ]);
        view.answer = parse<Description>(answer);
      }
      return wrap(view);
    }
    if (op.type === 'relay') {
      const me = room.members[seat]!;
      const activeKey = relayActiveKey(code, me);
      const outgoing = new Map<string, string[]>();
      for (const pkt of op.packets) {
        const targets: Member[] = [];
        if (seat === 0) {
          if (pkt.to === null) {
            for (let i = 1; i < room.members.length; i++) {
              if (room.members[i]) targets.push(room.members[i]!);
            }
          } else if (pkt.to > 0 && room.members[pkt.to]) {
            targets.push(room.members[pkt.to]!);
          }
        } else if (room.members[0]) {
          targets.push(room.members[0]);
        }
        const entry: RelayIn = {
          from: seat,
          raw: pkt.raw,
          reliable: pkt.reliable,
        };
        const encoded = JSON.stringify(entry);
        for (const target of targets) {
          const boxKey = relayInboxKey(code, target);
          const messages = outgoing.get(boxKey);
          if (messages) messages.push(encoded);
          else outgoing.set(boxKey, [encoded]);
        }
      }
      const myBox = relayInboxKey(code, me);
      const keys = [myBox, activeKey, ...outgoing.keys()];
      const rawItems = await command<string[]>(
        [
          'EVAL',
          EXCHANGE_RELAY,
          keys.length,
          ...keys,
          seat > 0 ? 1 : 0,
          RELAY_TTL,
          ...Array.from(outgoing.values(), (messages) =>
            JSON.stringify(messages),
          ),
        ],
        () => {
          if (seat > 0) writeMemory(activeKey, '1', RELAY_TTL);
          for (const [key, messages] of outgoing)
            for (const message of messages) pushRelayMemory(key, message);
          return drainRelayMemory(myBox);
        },
      );
      const packets: RelayIn[] = [];
      for (const rawItem of rawItems ?? []) {
        try {
          packets.push(JSON.parse(rawItem) as RelayIn);
        } catch {
          // Ignore malformed entry.
        }
      }
      return wrap({ packets });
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
