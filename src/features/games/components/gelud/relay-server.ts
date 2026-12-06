import { createHash, randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import type { WebSocket } from 'ws';
import { z } from 'zod';

import { readJson } from '@/lib/read-json';
import { getRedisConfig, redisCommand } from '@/lib/trap-tails/upstash';

import {
  type GeludConnection,
  geludConnection,
  geludPacket,
  MAX_GELUD_PACKET,
} from '@/features/games/components/gelud/network';
import type { GeludRoomState } from '@/features/games/logic/gelud';
import { CODE_PATTERN, normalizeCode } from '@/features/rooms/codes';
import { seatOf } from '@/features/rooms/engine';
import { createLimiter } from '@/features/rooms/rate-limit';
import { getRoomStore } from '@/features/rooms/store';
import { RoomError } from '@/features/rooms/types';

const TTL_SECONDS = 4;
const IP_REQUESTS = createLimiter(50, 1000);
const SEAT_REQUESTS = createLimiter(15, 1000);
const SOCKET_OPENS = createLimiter(20, 10_000);
const NO_STORE = { 'Cache-Control': 'no-store' };

type Frame = { id: string; packet: string };
const mailboxes = new Map<string, { frame: Frame; expires: number }>();
const localBus = new EventEmitter();

const exchangeScript = `
if ARGV[1] ~= '' then
  redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2])
end
return redis.call('GET', KEYS[2])
`;

async function authorize(
  code: string,
  token: string | null,
  match: number,
  connection: GeludConnection,
) {
  if (!CODE_PATTERN.test(code)) throw new RoomError('Kode room tidak valid.');
  if (!token || token.length > 128)
    throw new RoomError('Token pemain diperlukan.', 403);
  const store = getRoomStore();
  if (!store) throw new RoomError('Penyimpanan room belum tersedia.', 503);
  const room = await store.get(code);
  if (!room || room.game !== 'gelud')
    throw new RoomError('Room Gelud tidak ditemukan.', 404);
  const seat = seatOf(room, token);
  if (seat === null || room.out?.[seat] || room.left?.[seat] != null)
    throw new RoomError('Kursimu sudah tidak tersedia.', 403);
  const state = room.state as GeludRoomState | null;
  if (
    room.status !== 'playing' ||
    !state ||
    (state.match ?? 0) !== match ||
    !room.tokens[1 - seat] ||
    geludConnection(room.options) !== connection
  ) {
    throw new RoomError(
      'Pertandingan atau metode koneksi sudah berganti.',
      409,
    );
  }
  const roomId = createHash('sha256')
    .update(JSON.stringify([code, room.createdAt, match, room.tokens]))
    .digest('hex');
  const scope = process.env.VERCEL_ENV === 'preview' ? 'preview' : 'app';
  return { seat, key: `gelud:${scope}:${roomId}` };
}

function redis() {
  const config = getRedisConfig();
  if (!config && (process.env.VERCEL || process.env.NODE_ENV === 'production'))
    throw new RoomError('Relay Gelud belum dikonfigurasi.', 503);
  return config;
}

function ip(request: Request) {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local'
  );
}

export function relayError(error: unknown) {
  return Response.json(
    {
      error:
        error instanceof RoomError
          ? error.message
          : 'Relay Gelud sedang tidak tersedia.',
    },
    {
      status: error instanceof RoomError ? error.status : 503,
      headers: NO_STORE,
    },
  );
}

const matchNumber = z.number().int().nonnegative();
const exchangeRequest = z.object({
  match: matchNumber,
  after: z.string().max(36).optional(),
  packet: z.string().max(MAX_GELUD_PACKET).optional(),
});

export async function exchangeGelud(request: Request, rawCode: string) {
  if (!IP_REQUESTS.allow(ip(request)))
    throw new RoomError('Terlalu cepat.', 429);
  const received = exchangeRequest.safeParse(
    await readJson(request, MAX_GELUD_PACKET * 2 + 1024),
  );
  if (!received.success) throw new RoomError('Paket koneksi tidak valid.');
  const { match, after, packet } = received.data;
  const { seat, key } = await authorize(
    normalizeCode(rawCode),
    request.headers.get('x-player-token'),
    match,
    'https',
  );
  const own = `${key}:http:${seat}`;
  const peer = `${key}:http:${1 - seat}`;
  if (!SEAT_REQUESTS.allow(own)) throw new RoomError('Terlalu cepat.', 429);
  const message = packet === undefined ? null : geludPacket(packet, seat);
  if (packet !== undefined && !message)
    throw new RoomError('Paket duel tidak valid.');
  const frame = message && {
    id: randomUUID(),
    packet: JSON.stringify(message),
  };
  const config = redis();

  let raw: string | null;
  if (config) {
    raw = await redisCommand<string | null>(config, [
      'EVAL',
      exchangeScript,
      2,
      own,
      peer,
      frame ? JSON.stringify(frame) : '',
      TTL_SECONDS,
    ]);
  } else {
    const now = Date.now();
    for (const [id, message] of mailboxes) {
      if (message.expires <= now) mailboxes.delete(id);
    }
    if (frame) mailboxes.set(own, { frame, expires: now + TTL_SECONDS * 1000 });
    const current = mailboxes.get(peer);
    raw = current ? JSON.stringify(current.frame) : null;
  }

  const until = Date.now() + 240;
  for (;;) {
    const incoming = raw ? (JSON.parse(raw) as Frame) : null;
    if (incoming && incoming.id !== after)
      return Response.json({ frame: incoming }, { headers: NO_STORE });
    if (Date.now() >= until)
      return Response.json({ frame: null }, { headers: NO_STORE });
    await delay(80, undefined, { signal: request.signal });
    if (config) raw = await redisCommand<string | null>(config, ['GET', peer]);
    else {
      const current = mailboxes.get(peer);
      raw =
        current && current.expires > Date.now()
          ? JSON.stringify(current.frame)
          : null;
    }
  }
}

async function subscribe(
  topic: string,
  signal: AbortSignal,
  onMessage: (packet: string) => void,
) {
  const config = redis();
  if (!config) {
    localBus.on(topic, onMessage);
    signal.addEventListener('abort', () => localBus.off(topic, onMessage), {
      once: true,
    });
    return;
  }
  const response = await fetch(
    `${config.url}/subscribe/${encodeURIComponent(topic)}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        Accept: 'text/event-stream',
      },
      cache: 'no-store',
      signal,
    },
  );
  if (!response.ok || !response.body)
    throw new Error('Redis subscription failed');
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const prefix = `data: message,${topic},`;
  let partial = '';
  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (done) throw new Error('Redis subscription closed');
      const lines = (partial + value).split('\n');
      partial = lines.pop() ?? '';
      for (const line of lines) {
        if (line.startsWith(prefix))
          onMessage(line.slice(prefix.length).trimEnd());
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

const socketAuth = z.object({ token: z.string().max(128), match: matchNumber });

export function geludSocketAllowed(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin)
    throw new RoomError('Origin WebSocket tidak valid.', 403);
  if (!SOCKET_OPENS.allow(ip(request)))
    throw new RoomError('Terlalu cepat.', 429);
  redis();
}

export function runGeludSocket(socket: WebSocket, rawCode: string) {
  const lifetime = new AbortController();
  const code = normalizeCode(rawCode);
  const authTimeout = setTimeout(() => socket.close(1008), 5000);
  socket.on('error', () => socket.terminate());
  socket.once('close', () => {
    clearTimeout(authTimeout);
    lifetime.abort();
  });
  socket.once('message', async (data, binary) => {
    try {
      const { token, match } = socketAuth.parse(
        binary ? null : JSON.parse(data.toString()),
      );
      const { seat, key } = await authorize(code, token, match, 'websocket');
      if (lifetime.signal.aborted) return;
      clearTimeout(authTimeout);
      const config = redis();
      const own = `${key}:ws:${seat}`;
      const peer = `${key}:ws:${1 - seat}`;
      const throttle = createLimiter(80, 1000);
      let pending: string | undefined;
      let publishing = false;
      let checkedAt = Date.now();

      void subscribe(peer, lifetime.signal, (message) => {
        if (
          socket.readyState === 1 &&
          socket.bufferedAmount < MAX_GELUD_PACKET * 2
        )
          socket.send(message);
      }).catch(() => {
        if (!lifetime.signal.aborted) socket.close(1011);
      });

      socket.on('message', async (data, binary) => {
        const packet = binary ? null : geludPacket(data.toString(), seat);
        if (!packet || !throttle.allow(own)) {
          socket.close(1008);
          return;
        }
        pending = JSON.stringify(packet);
        if (publishing) return;
        publishing = true;
        try {
          while (
            pending &&
            !lifetime.signal.aborted &&
            socket.readyState === 1
          ) {
            const raw = pending;
            pending = undefined;
            if (Date.now() - checkedAt > 5000) {
              const current = await authorize(code, token, match, 'websocket');
              if (current.key !== key || current.seat !== seat)
                throw new RoomError('Kursi berubah.', 403);
              checkedAt = Date.now();
            }
            if (config)
              await redisCommand<number>(config, ['PUBLISH', own, raw]);
            else localBus.emit(own, raw);
          }
        } catch (error) {
          socket.close(error instanceof RoomError ? 1008 : 1011);
        } finally {
          publishing = false;
        }
      });
    } catch (error) {
      socket.close(
        error instanceof RoomError && error.status >= 500 ? 1011 : 1008,
      );
    }
  });
}
