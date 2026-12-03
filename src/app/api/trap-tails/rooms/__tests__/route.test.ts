/** @jest-environment node */
import { newToken } from '@/features/rooms/codes';
import { MAX_SEATS } from '@/features/trap-tails/seats';

import { POST } from '../route';

const env = process.env;
beforeEach(() => {
  process.env = {
    ...env,
    VERCEL: undefined,
    UPSTASH_REDIS_REST_URL: undefined,
    UPSTASH_REDIS_REST_TOKEN: undefined,
    KV_REST_API_URL: undefined,
    KV_REST_API_TOKEN: undefined,
  };
  delete process.env.VERCEL;
});
afterEach(() => {
  process.env = env;
});

async function request(body: unknown, token?: string) {
  const response = await POST(
    new Request('http://localhost/api/trap-tails/rooms', {
      method: 'POST',
      headers: token ? { 'x-player-token': token } : {},
      body: JSON.stringify(body),
    }),
  );
  return {
    status: response.status,
    payload: await response.json(),
    commands: Number(response.headers.get('X-Trap-Tails-Commands')),
  };
}

test('a private room admits six unique seats, removes a disconnected seat, and closes for guests', async () => {
  const host = newToken();
  const room = await request({ type: 'create', name: 'Host', token: host });
  expect(room.status).toBe(200);
  expect(room.payload).toMatchObject({
    code: expect.stringMatching(/^[A-Z2-9]{6}$/),
    seat: 0,
    token: host,
  });
  expect(room.commands).toBe(2);
  const { code } = room.payload;
  const tokens = Array.from({ length: 6 }, () => newToken());
  const joins = await Promise.all(
    tokens.map((token, i) =>
      request({ type: 'join', name: `Guest ${i}`, code, token }),
    ),
  );
  expect(
    joins
      .filter((j) => j.status === 200)
      .map((j) => j.payload.seat)
      .sort(),
  ).toEqual([1, 2, 3, 4, 5]);
  expect(joins.filter((j) => j.status === 409)).toHaveLength(1);
  const guest = tokens[joins.findIndex((j) => j.status === 200)];
  expect((await request({ type: 'poll', code }, newToken())).status).toBe(403);
  expect((await request({ type: 'start', code, seats: 6 }, guest)).status).toBe(
    403,
  );
  expect((await request({ type: 'start', code, seats: 3 }, host)).status).toBe(
    409,
  );
  expect((await request({ type: 'start', code, seats: 6 }, host)).status).toBe(
    200,
  );
  expect(
    (await request({ type: 'join', name: 'Late', code, token: newToken() }))
      .status,
  ).toBe(409);
  expect((await request({ type: 'poll', code }, guest)).payload).toMatchObject({
    locked: true,
    members: expect.arrayContaining(['Host']),
  });
  const sixth = tokens[joins.findIndex((j) => j.payload.seat === 5)];
  expect((await request({ type: 'kick', code, seat: 5 }, guest)).status).toBe(
    403,
  );
  expect((await request({ type: 'kick', code, seat: 5 }, host)).status).toBe(
    200,
  );
  expect((await request({ type: 'poll', code }, sixth)).status).toBe(403);
  expect(
    (await request({ type: 'join', name: 'Returning', code, token: sixth }))
      .status,
  ).toBe(409);
  expect((await request({ type: 'poll', code }, guest)).status).toBe(200);
  expect((await request({ type: 'leave', code }, host)).status).toBe(200);
  expect((await request({ type: 'poll', code }, guest)).status).toBe(404);
});

test('offers only reach the host, answers only reach the corresponding guest', async () => {
  const host = newToken();
  const {
    payload: { code },
  } = await request({ type: 'create', name: 'Host', token: host });
  const guests = [newToken(), newToken()];
  const a = await request({
    type: 'join',
    name: 'One',
    code,
    token: guests[0],
  });
  await request({ type: 'join', name: 'Two', code, token: guests[1] });
  const attempt = newToken();
  const sdp = 'v=0\r\n';
  expect(
    (await request({ type: 'offer', code, attempt, sdp }, host)).status,
  ).toBe(403);
  expect(
    (await request({ type: 'offer', code, attempt, sdp }, guests[0])).status,
  ).toBe(200);
  const inbox = await request({ type: 'poll', code }, host);
  expect(inbox.commands).toBe(2);
  expect(inbox.payload.offers[a.payload.seat]).toEqual({ attempt, sdp });
  expect(
    (await request({ type: 'poll', code }, guests[1])).payload.offers,
  ).toEqual(Array(MAX_SEATS).fill(null));
  const answer = { type: 'answer', code, seat: a.payload.seat, attempt, sdp };
  expect((await request(answer, guests[1])).status).toBe(403);
  expect((await request(answer, host)).status).toBe(200);
  expect(
    (await request({ type: 'poll', code }, guests[0])).payload.answer,
  ).toEqual({ attempt, sdp });
  expect(
    (await request({ type: 'poll', code }, guests[1])).payload.answer,
  ).toBeNull();
});

test('room validates payloads, guards checkpoints and ignores stale revisions', async () => {
  expect((await request({ type: 'poll', code: 'abc' })).status).toBe(400);
  expect(
    (await request({ type: 'create', token: 'x'.repeat(33_000) })).status,
  ).toBe(413);
  const host = newToken(),
    guest = newToken();
  const {
    payload: { code },
  } = await request({ type: 'create', name: 'Host', token: host });
  await request({ type: 'join', name: 'One', code, token: guest });
  const checkpoint = {
    type: 'checkpoint',
    code,
    match: newToken(),
    epoch: 1,
    serial: 10,
    board: '[]',
    score: '[]',
  };
  expect((await request(checkpoint, host)).status).toBe(403);
  await request({ type: 'start', code, seats: 2 }, host);
  expect((await request(checkpoint, guest)).status).toBe(403);
  expect((await request(checkpoint, host)).commands).toBe(2);
  expect((await request({ ...checkpoint, serial: 9 }, host)).commands).toBe(1);
  expect(
    (
      await request(
        { ...checkpoint, match: newToken(), epoch: 2, serial: 1 },
        host,
      )
    ).commands,
  ).toBe(2);
});

test('signaling expires in three minutes and the room expires in two hours', async () => {
  let now = Date.now();
  const clock = jest.spyOn(Date, 'now').mockImplementation(() => now);
  try {
    const host = newToken();
    const guest = newToken();
    const {
      payload: { code },
    } = await request({ type: 'create', name: 'Host', token: host });
    const joined = await request({
      type: 'join',
      name: 'Guest',
      code,
      token: guest,
    });
    expect(joined.status).toBe(200);
    const signal = { attempt: newToken(), sdp: 'v=0\r\n' };
    expect(
      (await request({ type: 'offer', code, ...signal }, guest)).status,
    ).toBe(200);
    now += 180_000;
    expect(
      (await request({ type: 'poll', code }, host)).payload.offers,
    ).toEqual(Array(MAX_SEATS).fill(null));
    now += 7_020_000;
    expect((await request({ type: 'poll', code }, host)).status).toBe(404);
  } finally {
    clock.mockRestore();
  }
});

test('HTTPS relay forwards packets between host and guests and advertises active relays on poll', async () => {
  const host = newToken();
  const guest = newToken();
  const {
    payload: { code },
  } = await request({ type: 'create', name: 'Host', token: host });
  const joined = await request({
    type: 'join',
    name: 'OfficeLaptop',
    code,
    token: guest,
  });
  const guestSeat = joined.payload.seat as number;

  const guestSend = await request(
    {
      type: 'relay',
      code,
      packets: [{ to: 0, raw: '{"type":"hello"}', reliable: true }],
    },
    guest,
  );
  expect(guestSend.status).toBe(200);
  expect(guestSend.commands).toBe(2);
  expect(guestSend.payload.packets).toEqual([]);

  const hostPoll = await request({ type: 'poll', code }, host);
  expect(hostPoll.commands).toBe(2);
  expect(hostPoll.payload.relays?.[guestSeat]).toBe(true);

  const hostRelay = await request(
    {
      type: 'relay',
      code,
      packets: [{ to: guestSeat, raw: '{"type":"sync"}', reliable: true }],
    },
    host,
  );
  expect(hostRelay.status).toBe(200);
  expect(hostRelay.commands).toBe(2);
  expect(hostRelay.payload.packets).toEqual([
    { from: guestSeat, raw: '{"type":"hello"}', reliable: true },
  ]);

  const guestReceive = await request(
    { type: 'relay', code, packets: [] },
    guest,
  );
  expect(guestReceive.status).toBe(200);
  expect(guestReceive.payload.packets).toEqual([
    { from: 0, raw: '{"type":"sync"}', reliable: true },
  ]);
});
