/** @jest-environment node */
import { GET, POST } from '@/app/api/rooms/[code]/route';
import { POST as create } from '@/app/api/rooms/route';
import { chooseChessMove } from '@/features/rooms/chess-bot';
import { LEAVE_GRACE_MS } from '@/features/rooms/types';

jest.mock('@/features/rooms/chess-bot', () => ({ chooseChessMove: jest.fn() }));
const search = jest.mocked(chooseChessMove);
const oldSecret = process.env.SUPABASE_SECRET_KEY;
let now: number;
let ip = 0;

beforeEach(() => {
  delete process.env.SUPABASE_SECRET_KEY;
  (globalThis as { __rooms?: unknown }).__rooms = undefined;
  now = 5_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  search.mockReset();
});
afterEach(() => {
  if (oldSecret !== undefined) process.env.SUPABASE_SECRET_KEY = oldSecret;
  jest.restoreAllMocks();
});

const ctx = (code: string) => ({ params: Promise.resolve({ code }) });
const base = 'http://test/api/rooms';
const post = (code: string, body: unknown) =>
  POST(
    new Request(base + '/' + code, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
    ctx(code),
  );
const poll = async (code: string, token: string) =>
  (
    await (
      await GET(
        new Request(base + '/' + code, {
          headers: { 'x-player-token': token },
        }),
        ctx(code),
      )
    ).json()
  ).room;
const make = async (game: string, options?: unknown) =>
  (
    await create(
      new Request(base, {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.98.0.' + ++ip },
        body: JSON.stringify({ game, options }),
      }),
    )
  ).json();

it('adds a chess bot from the lobby and commits a search only once across simultaneous polls', async () => {
  const { code, token } = await make('chess', { hostColor: 'b' });
  expect(
    (await post(code, { action: 'add_bot', token: 'other', level: 'medium' }))
      .status,
  ).toBe(403);
  expect(
    (await post(code, { action: 'add_bot', token, level: 'constructor' }))
      .status,
  ).toBe(400);
  const started = await (
    await post(code, { action: 'add_bot', token, level: 'medium' })
  ).json();
  expect(started.room).toMatchObject({
    status: 'playing',
    names: [null, 'Bot Menengah'],
    bots: [null, 'medium'],
  });
  search.mockResolvedValue({ from: [6, 4], to: [4, 4] });
  now += 2_000;
  const views = await Promise.all([poll(code, token), poll(code, token)]);
  expect(search).toHaveBeenCalledTimes(1);
  for (const view of views) {
    expect(view.state.turn).toBe(0);
    expect(view.state.last).toMatchObject({ from: [6, 4], to: [4, 4] });
    expect(view.practice).toBe(true);
    expect(view.state.history).toEqual([{ uci: 'e2e4', automatic: true }]);
  }
  const ended = await (
    await post(code, { action: 'move', token, move: { type: 'resign' } })
  ).json();
  expect(ended.room.state.history).toEqual([{ uci: 'e2e4', automatic: true }]);
});

it('covers a missing player and drops a chess search when the player reclaims first', async () => {
  const { code, token } = await make('chess', { botTakeover: true });
  const guest = await (await post(code, { action: 'join' })).json();
  await post(code, {
    action: 'move',
    token,
    move: { from: [6, 4], to: [4, 4] },
  });
  // The guest sends no leave request. Only the host keeps polling.
  for (let i = 0; i < 4; i++) {
    now += 5_000;
    await poll(code, token);
  }
  const covered = await poll(code, token);
  expect(covered.bots).toEqual([null, 'medium']);
  expect(covered.practice).toBeUndefined();
  expect(covered.state.history).toBeUndefined();
  now += 2_000;
  let release!: () => void;
  let searching!: () => void;
  const entered = new Promise<void>((resolve) => {
    searching = resolve;
  });
  search.mockImplementationOnce(() => {
    searching();
    return new Promise((resolve) => {
      release = () => resolve({ from: [1, 4], to: [3, 4] });
    });
  });
  const inFlight = poll(code, token);
  await entered;
  const back = await poll(code, guest.token);
  expect(back.bots).toBeUndefined();
  expect(back.state.turn).toBe(1);
  release();
  expect((await inFlight).state.turn).toBe(1);
  const moved = await post(code, {
    action: 'move',
    token: guest.token,
    move: { from: [1, 2], to: [3, 2] },
  });
  expect(moved.status).toBe(200);
  const ended = await (
    await post(code, { action: 'move', token, move: { type: 'resign' } })
  ).json();
  expect(ended.room.state.history).toEqual([
    { uci: 'e2e4', automatic: false },
    { uci: 'c7c5', automatic: false },
  ]);
});

it('keeps the Hong Kong table running with lobby bots and a replacement', async () => {
  const { code, token } = await make('mahjong-hk');
  expect(
    (
      await post(code, {
        action: 'options',
        token,
        options: { botTakeover: true },
      })
    ).status,
  ).toBe(200);
  const guest = await (await post(code, { action: 'join' })).json();
  for (const level of ['easy', 'hard']) {
    expect((await post(code, { action: 'add_bot', token, level })).status).toBe(
      200,
    );
  }
  await post(code, { action: 'leave', token: guest.token });
  now += LEAVE_GRACE_MS + 1;
  const covered = await poll(code, token);
  expect(covered).toMatchObject({
    bots: [null, 'medium', 'easy', 'hard'],
    status: 'playing',
  });
  expect(
    covered.state.players.every(
      (player: { revealed: number[] | null }) => player.revealed === null,
    ),
  ).toBe(true);
  const rejoined = await (
    await post(code, { action: 'join', token: guest.token })
  ).json();
  expect(rejoined).toMatchObject({
    you: 1,
    room: { bots: [null, null, 'easy', 'hard'] },
  });
  expect(rejoined.room.state.hand.length).toBeGreaterThanOrEqual(13);
});
