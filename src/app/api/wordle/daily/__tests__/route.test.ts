/** @jest-environment node */

import { randomUUID } from 'node:crypto';

import { GET, POST } from '@/app/api/wordle/daily/route';
import {
  indonesianWords,
  type WordleLang,
} from '@/features/games/logic/wordle';
import type { DailyWordleView } from '@/features/games/wordle/daily';

const url = 'http://localhost/api/wordle/daily';
const read = (token: string, lang: WordleLang = 'id') =>
  GET(
    new Request(url + '?lang=' + lang, {
      headers: { 'x-player-token': token },
    }),
  ).then(async (res) => (await res.json()) as DailyWordleView);

afterEach(() => jest.restoreAllMocks());

it('ranks verified daily wins by attempts and isolates languages, players and reset days', async () => {
  const clock = jest
    .spyOn(Date, 'now')
    .mockReturnValue(Date.parse('2026-12-10T16:59:59Z'));
  jest.spyOn(Math, 'random').mockReturnValue(0);
  const correct = indonesianWords.answers[0];
  const incorrect = indonesianWords.answers[1];
  const ayu = randomUUID();
  const bima = randomUUID();
  const first = await read(ayu);
  expect(first).toEqual({
    day: '2026-12-10',
    guesses: [],
    answer: null,
    won: false,
    entries: [],
  });

  const send = (player: string, name: string, guess: string, attempt: number) =>
    POST(
      new Request(url, {
        method: 'POST',
        headers: { 'x-player-token': player },
        body: JSON.stringify({
          lang: 'id',
          day: first.day,
          guess,
          attempt,
          name,
          score: 99,
        }),
      }),
    );

  expect((await send(ayu, 'Ayu', 'zzzzz', 0)).status).toBe(400);
  const [wrong, sameAttempt] = await Promise.all([
    send(ayu, 'Ayu', incorrect, 0).then((reply) => reply.json()),
    send(ayu, 'Ayu', incorrect, 0).then((reply) => reply.json()),
  ]);
  expect(wrong.answer).toBeNull();
  expect(wrong.guesses).toHaveLength(1);
  expect(sameAttempt).toEqual(wrong);
  expect((await read(bima)).guesses).toEqual([]);
  expect((await (await send(ayu, 'Ayu', correct, 1)).json()).won).toBe(true);
  expect((await (await send(bima, 'Bima', correct, 0)).json()).won).toBe(true);
  expect((await read(ayu)).entries).toEqual([
    { name: 'Bima', score: 1, yours: false },
    { name: 'Ayu', score: 2, yours: true },
  ]);
  expect(
    (await (await send(ayu, 'Ayu', correct, 2)).json()).guesses,
  ).toHaveLength(2);
  expect((await read(ayu, 'en')).entries).toEqual([]);

  clock.mockReturnValue(Date.parse('2026-12-10T17:00:00Z'));
  expect((await send(ayu, 'Ayu', correct, 0)).status).toBe(409);
  expect(await read(ayu)).toMatchObject({
    day: '2026-12-11',
    guesses: [],
    answer: null,
    entries: [],
  });
});

it('reveals the answer after the sixth miss without ranking the loss', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-15T12:00:00Z'));
  jest.spyOn(Math, 'random').mockReturnValue(0);
  const token = randomUUID();
  const day = (await read(token)).day;
  for (let attempt = 0; attempt < 6; attempt++) {
    const result = await POST(
      new Request(url, {
        method: 'POST',
        headers: { 'x-player-token': token },
        body: JSON.stringify({
          lang: 'id',
          day,
          attempt,
          name: 'Ayu',
          guess: indonesianWords.answers[1],
        }),
      }),
    );
    expect((await result.json()).answer).toBe(
      attempt === 5 ? indonesianWords.answers[0] : null,
    );
  }
  expect(await read(token)).toMatchObject({ won: false, entries: [] });
});
