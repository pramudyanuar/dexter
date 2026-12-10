'use client';

import * as React from 'react';

import useStoredState from '@/hooks/useStoredState';

import { dailyDate } from '@/features/games/logic/daily-date';
import type { WordleLang } from '@/features/games/logic/wordle';

import type { DailyWordleView } from './daily';

const URL = '/api/wordle/daily';

async function requestDaily(
  player: string,
  signal: AbortSignal,
  lang: WordleLang,
  body?: { day: string; attempt: number; guess: string; name: string },
): Promise<DailyWordleView> {
  const response = await fetch(body ? URL : URL + '?lang=' + lang, {
    signal,
    headers: { 'Content-Type': 'application/json', 'x-player-token': player },
    ...(body
      ? { method: 'POST', body: JSON.stringify({ ...body, lang }) }
      : {}),
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error ?? 'Wordle Harian sedang tidak tersedia.');
  return data;
}

export default function useWordleDaily(lang: WordleLang, enabled: boolean) {
  const [savedId, setSavedId] = useStoredState<string | null>(
    'wordle-daily-player',
    null,
  );
  const temporaryId = React.useRef<string | null>(null);
  const [date, setDate] = React.useState(dailyDate);
  const [revision, refresh] = React.useReducer((count: number) => count + 1, 0);
  const key = [lang, date, revision].join(':');
  const [loaded, setLoaded] = React.useState<{
    key: string;
    data: DailyWordleView | null;
  } | null>(null);
  const [saving, setSaving] = React.useState(false);
  const inFlight = React.useRef(false);
  const current = loaded?.key === key ? loaded : null;
  const data = current?.data ?? null;

  React.useEffect(() => {
    if (!enabled) return;
    const checkDay = () => setDate(dailyDate());
    const timer = setInterval(checkDay, 15_000);
    window.addEventListener('focus', checkDay);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', checkDay);
    };
  }, [enabled]);

  React.useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const id = savedId ?? (temporaryId.current ??= crypto.randomUUID());
    if (!savedId) setSavedId(id);
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(12_000),
    ]);
    void requestDaily(id, signal, lang)
      .catch(() => null)
      .then((data) => {
        if (!controller.signal.aborted) setLoaded({ key, data });
      });
    return () => controller.abort();
  }, [enabled, key, lang, savedId, setSavedId]);

  async function submit(guess: string, name: string) {
    const id = savedId ?? temporaryId.current;
    if (!data || !id || inFlight.current) return false;
    inFlight.current = true;
    setSaving(true);
    try {
      const result = await requestDaily(id, AbortSignal.timeout(12_000), lang, {
        day: data.day,
        attempt: data.guesses.length,
        guess,
        name,
      });
      setLoaded((previous) =>
        previous?.key === key ? { key, data: result } : previous,
      );
      return true;
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return { data, failed: current !== null && !data, refresh, saving, submit };
}
