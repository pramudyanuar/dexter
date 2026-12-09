'use client';

import * as React from 'react';

import useStoredState from '@/hooks/useStoredState';

import { MAX_GUESSES, type WordleLang } from '@/features/games/logic/wordle';

import type { DailyWordleView } from './daily';

export function DailyStats({
  lang,
  data,
}: {
  lang: WordleLang;
  data: DailyWordleView | null;
}) {
  const [history, setHistory] = useStoredState<Record<string, number>>(
    'wordle-daily-history-' + lang,
    {},
  );
  const day = data?.day;
  const result = data?.answer ? (data.won ? data.guesses.length : 0) : null;

  React.useEffect(() => {
    if (day && result !== null && history[day] === undefined)
      setHistory({ ...history, [day]: result });
  }, [day, result, history, setHistory]);

  const counts = Array<number>(MAX_GUESSES + 1).fill(0);
  for (const attempts of Object.values(history)) counts[attempts]++;
  const largest = Math.max(1, ...counts.slice(1));

  return (
    <section aria-label='Statistik pribadi'>
      <h2 className='text-base font-bold'>Sebaran tebakan</h2>
      <dl className='mt-2 space-y-1.5 text-sm tabular-nums'>
        {counts.slice(1).map((count, i) => (
          <div
            key={i}
            className='grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-2'
          >
            <dt>{i + 1} tebakan</dt>
            <dd className='grid grid-cols-[minmax(0,1fr)_2ch] items-center gap-2 text-right font-bold'>
              <span aria-hidden='true' className='h-2 rounded-full bg-surface'>
                <span
                  className='block h-full rounded-full bg-accent'
                  style={{ width: (100 * count) / largest + '%' }}
                />
              </span>
              {count}
            </dd>
          </div>
        ))}
        <div className='mt-2 flex justify-between border-t border-line pt-2'>
          <dt>Tidak tertebak</dt>
          <dd className='font-bold'>{counts[0]}</dd>
        </div>
      </dl>
    </section>
  );
}

export function DailyRankings({
  data,
  failed,
  saving,
  refresh,
}: {
  data: DailyWordleView | null;
  failed: boolean;
  saving: boolean;
  refresh: () => void;
}) {
  return (
    <section aria-labelledby='wordle-rankings'>
      <div className='flex items-center justify-between gap-2'>
        <h2 id='wordle-rankings' className='text-xl font-bold'>
          Peringkat harian
        </h2>
        {data && (
          <button
            type='button'
            disabled={saving}
            className='min-h-11 shrink-0 text-sm font-bold text-accent underline underline-offset-2 disabled:opacity-50'
            onClick={refresh}
          >
            Muat ulang
          </button>
        )}
      </div>
      {data && (
        <p className='text-xs text-mute'>
          <time dateTime={data.day}>
            {data.day.split('-').reverse().join('/')}
          </time>{' '}
          · Reset 00.00 WIB
        </p>
      )}
      {failed ? (
        <div className='mt-3 space-y-2'>
          <p role='status' className='text-sm text-err'>
            Wordle Harian sedang tidak tersedia.
          </p>
          <button
            type='button'
            onClick={refresh}
            className='paper-btn paper-btn-cream text-sm'
          >
            Coba lagi
          </button>
        </div>
      ) : !data ? (
        <p role='status' className='mt-3 text-sm text-mute'>
          Memuat Wordle Harian…
        </p>
      ) : data.entries.length ? (
        <ol className='mt-3 divide-y divide-line text-sm'>
          {data.entries.map(({ name, score, yours }, index) => (
            <li
              key={index}
              className='grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-baseline gap-2 py-2'
            >
              <span className='font-mono text-xs text-mute'>{index + 1}.</span>
              <span className='font-bold wrap-anywhere'>
                {name}
                {yours && (
                  <span className='ml-1 text-xs text-mute'>(kamu)</span>
                )}
              </span>
              <span className='font-semibold whitespace-nowrap text-accent'>
                {score} tebakan
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className='mt-3 text-sm text-mute'>
          Belum ada yang menang hari ini.
        </p>
      )}
    </section>
  );
}
