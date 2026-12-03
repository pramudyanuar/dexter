/** @jest-environment node */
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { WebSocket, WebSocketServer } from 'ws';

import { POST as exchange } from '@/app/api/rooms/[code]/gelud/relay/route';
import { POST as roomAction } from '@/app/api/rooms/[code]/route';
import { POST as create } from '@/app/api/rooms/route';
import { runGeludSocket } from '@/features/games/components/gelud/relay-server';
import { createGeludState } from '@/features/games/logic/gelud';

const input = JSON.stringify({
  type: 'input',
  input: {
    left: true,
    right: false,
    jump: false,
    block: false,
    punch: false,
    kick: false,
    special: false,
  },
  sampledAt: 20,
});
const state = JSON.stringify({
  type: 'state',
  state: createGeludState('2p'),
  events: { hit: false, blocked: false, special: false, ko: false },
  sampledAt: 20,
});
const ctx = (code: string) => ({ params: Promise.resolve({ code }) });
const oldEnv = process.env;
let roomCount = 0;

beforeEach(() => {
  process.env = { ...oldEnv };
  for (const key of [
    'VERCEL',
    'SUPABASE_SECRET_KEY',
    'UPSTASH_REDIS_REST_URL',
    'UPSTASH_REDIS_REST_TOKEN',
    'KV_REST_API_URL',
    'KV_REST_API_TOKEN',
  ])
    delete process.env[key];
});
afterEach(() => {
  process.env = oldEnv;
});

async function duel(connection: string) {
  const host = await (
    await create(
      new Request('https://dexter.test/api/rooms', {
        method: 'POST',
        headers: { 'x-forwarded-for': `10.0.0.${++roomCount}` },
        body: JSON.stringify({ game: 'gelud', options: { connection } }),
      }),
    )
  ).json();
  const guest = await (
    await roomAction(
      new Request(`https://dexter.test/api/rooms/${host.code}`, {
        method: 'POST',
        body: JSON.stringify({ action: 'join' }),
      }),
      ctx(host.code),
    )
  ).json();
  return { code: host.code as string, host, guest };
}

it('persists the host choice for both seats and exchanges only their latest allowed HTTPS packets', async () => {
  const { code, host, guest } = await duel('https');
  expect(guest.room.options.connection).toBe('https');
  const poll = (token: string, body: unknown) =>
    exchange(
      new Request(`https://dexter.test/api/rooms/${code}/gelud/relay`, {
        method: 'POST',
        headers: { 'x-player-token': token },
        body: JSON.stringify({ match: 0, ...(body as object) }),
      }),
      ctx(code),
    );

  const waiting = poll(host.token, { packet: state });
  const response = await poll(guest.token, { packet: input });
  const incoming = (await (await waiting).json()).frame;
  expect(JSON.parse(incoming.packet)).toEqual(JSON.parse(input));
  expect(JSON.parse((await response.json()).frame.packet)).toEqual(
    JSON.parse(state),
  );
  expect(await (await poll(host.token, { after: incoming.id })).json()).toEqual(
    { frame: null },
  );
  expect((await poll('outsider', {})).status).toBe(403);
  expect((await poll(guest.token, { packet: state })).status).toBe(400);
  expect((await poll(host.token, { match: 1 })).status).toBe(409);
});

it('relays game packets through actual WebSocket connections and rejects an outsider', async () => {
  const { code, host, guest } = await duel('websocket');
  const server = new WebSocketServer({ port: 0 });
  server.on('connection', (socket) => runGeludSocket(socket, code));
  await once(server, 'listening');
  const url = `ws://localhost:${(server.address() as AddressInfo).port}`;
  const join = async (token: string) => {
    const socket = new WebSocket(url);
    await once(socket, 'open');
    socket.send(JSON.stringify({ token, match: 0 }));
    return socket;
  };

  try {
    const [a, b, outsider] = await Promise.all([
      join(host.token),
      join(guest.token),
      join('outsider'),
    ]);
    expect(
      (await once(outsider, 'close', { signal: AbortSignal.timeout(2000) }))[0],
    ).toBe(1008);
    const expectPacket = (socket: WebSocket) =>
      once(socket, 'message', { signal: AbortSignal.timeout(2000) }).then(
        ([message]) => JSON.parse(message.toString()),
      );
    const sentToGuest = expectPacket(b);
    const sentToHost = expectPacket(a);
    a.send(state);
    b.send(input);
    expect(await sentToGuest).toEqual(JSON.parse(state));
    expect(await sentToHost).toEqual(JSON.parse(input));
  } finally {
    for (const client of server.clients) client.terminate();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
