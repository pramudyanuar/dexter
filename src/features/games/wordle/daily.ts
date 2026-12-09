import type { ScoredGuess } from '@/features/games/logic/wordle';

export type DailyWordleView = {
  day: string;
  guesses: ScoredGuess[];
  answer: string | null;
  won: boolean;
  entries: { name: string; score: number; yours: boolean }[];
};
