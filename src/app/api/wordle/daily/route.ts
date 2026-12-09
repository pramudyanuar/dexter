import { createHash } from 'node:crypto';
import { z } from 'zod';

import { readJson } from '@/lib/read-json';

import { dailyDate } from '@/features/games/logic/daily-date';
import {
  evaluate,
  loadWordList,
  MAX_GUESSES,
  WORD_LENGTH,
  type WordleLang,
} from '@/features/games/logic/wordle';
import type { DailyWordleView } from '@/features/games/wordle/daily';
import {
  type LeaderboardEntry,
  sortEntries,
} from '@/features/leaderboard/types';
import { cleanName } from '@/features/rooms/player-name';
import { createLimiter } from '@/features/rooms/rate-limit';
import { getSupabaseState } from '@/integrations/supabase/state';

const NO_STORE = { 'Cache-Control': 'no-store' };
const TTL_MS = 48 * 60 * 60 * 1000;
const limiter = createLimiter(90, 60_000);
const language = z.enum(['id', 'en']);
const player = z.uuid();
const guessInput = z.object({
  lang: language,
  day: z.iso.date(),
  attempt: z
    .number()
    .int()
    .min(0)
    .max(MAX_GUESSES - 1),
  guess: z
    .string()
    .length(WORD_LENGTH)
    .regex(/^[a-z]+$/),
  name: z.string().max(80),
});

type Records = [string | null, string[] | null, LeaderboardEntry[] | null];
const local = new Map<string, NonNullable<Records[number]>>();
let localDay = '';

function wordleKeys(day: string, lang: WordleLang, playerId: string) {
  const prefix = ['daily', day, lang].join(':');
  const id = createHash('sha256')
    .update([prefix, playerId.toLowerCase()].join(':'))
    .digest('hex');
  return {
    puzzle: prefix + ':answer',
    game: prefix + ':' + id,
    board: prefix + ':board',
    id,
  };
}

function view(
  day: string,
  id: string,
  [answer, guesses = [], entries = []]: [
    string,
    string[]?,
    LeaderboardEntry[]?,
  ],
): DailyWordleView {
  const won = guesses.at(-1) === answer;
  return {
    day,
    guesses: guesses.map((word) => ({ word, states: evaluate(word, answer) })),
    answer: won || guesses.length === MAX_GUESSES ? answer : null,
    won,
    entries: entries.map(({ id: entryId, name, score }) => ({
      name,
      score,
      yours: entryId === id,
    })),
  };
}

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: NO_STORE });
const invalid = () => json({ error: 'Data Wordle tidak valid.' }, 400);
const unavailable = () =>
  json({ error: 'Wordle Harian sedang tidak tersedia.' }, 503);

function readLocal(keys: string[]) {
  return keys.map((key) => local.get(key) ?? null) as Records;
}

export async function GET(request: Request) {
  const lang = language.safeParse(
    new URL(request.url).searchParams.get('lang'),
  );
  const token = player.safeParse(request.headers.get('x-player-token'));
  if (!lang.success || !token.success) return invalid();

  const day = dailyDate();
  const { puzzle, game, board, id } = wordleKeys(day, lang.data, token.data);
  try {
    const state = getSupabaseState('wordle');
    if (!state && process.env.NODE_ENV === 'production') return unavailable();
    const keys = [puzzle, game, board];
    const [answer, guesses, entries] = state
      ? ((await state.getMany<Records[number]>(keys)) as Records)
      : readLocal(keys);
    return json(view(day, id, [answer ?? '', guesses ?? [], entries ?? []]));
  } catch {
    return unavailable();
  }
}

export async function POST(request: Request) {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local';
  if (!limiter.allow(ip))
    return json({ error: 'Terlalu banyak tebakan. Coba lagi sebentar.' }, 429);
  const body = guessInput.safeParse(await readJson(request, 1024));
  const token = player.safeParse(request.headers.get('x-player-token'));
  if (!body.success || !token.success) return invalid();
  const { lang, day, attempt, guess } = body.data;
  const name = cleanName(body.data.name)?.toWellFormed();
  if (!name) return invalid();
  const now = Date.now();
  if (day !== dailyDate(now))
    return json({ error: 'Tantangan harian sudah berganti.' }, 409);

  try {
    const state = getSupabaseState('wordle');
    if (!state && process.env.NODE_ENV === 'production') return unavailable();
    const words = await loadWordList(lang);
    if (!words.isValid(guess))
      return json({ error: 'Bukan kata dalam kamus.' }, 400);
    const { puzzle, game, board, id } = wordleKeys(day, lang, token.data);
    const keys = [puzzle, game, board];

    function apply(
      [answer, savedGuesses, savedEntries]: Records,
      save: (key: string, value: NonNullable<Records[number]>) => void,
      playerName: string,
    ) {
      const guesses = savedGuesses ?? [];
      let entries = savedEntries ?? [];
      if (attempt !== guesses.length || guesses.at(-1) === answer) {
        return view(day, id, [answer ?? '', guesses, entries]);
      }
      if (!answer) {
        answer = words.pick();
        save(puzzle, answer);
      }
      const next = [...guesses, guess];
      save(game, next);
      if (guess === answer) {
        entries = sortEntries(
          [...entries, { id, name: playerName, score: next.length, at: now }],
          'wordle',
        );
        save(board, entries);
      }
      return view(day, id, [answer, next, entries]);
    }

    if (!state) {
      if (localDay !== day) {
        local.clear();
        localDay = day;
      }
      return json(
        apply(readLocal(keys), (key, value) => local.set(key, value), name),
      );
    }

    const result = await state.transact(keys, async (tx) =>
      apply(
        [
          (await tx.read<string>(puzzle))?.value ?? null,
          (await tx.read<string[]>(game))?.value ?? null,
          (await tx.read<LeaderboardEntry[]>(board))?.value ?? null,
        ],
        (key, value) => tx.set(key, value, now + TTL_MS),
        name,
      ),
    );
    return json(result);
  } catch {
    return unavailable();
  }
}
