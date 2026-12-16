'use client';

import { GraduationCap, Lightbulb } from 'lucide-react';
import * as React from 'react';

import type { ChessHistoryEntry } from '@/features/games/logic/chess';
import {
  analyzeChess,
  type Evaluation,
  replayChess,
  winChance,
} from '@/features/games/logic/chess-review';

type Review = Awaited<ReturnType<typeof analyzeChess>>;
type Analysis = {
  key: string;
  review: Review;
  positions: ReturnType<typeof replayChess>;
};
const percent = new Intl.NumberFormat('id-ID', {
  style: 'percent',
  maximumFractionDigits: 1,
});

export function useChessAnalysis(history?: ChessHistoryEntry[]) {
  const key = history
    ?.map(({ uci, automatic }) => uci + (automatic ? '*' : ''))
    .join(' ');
  const cache = React.useRef<Analysis | null>(null);
  const [result, setResult] = React.useState<Analysis | null>(null);
  const [progress, setProgress] = React.useState<{
    key: string;
    count: number;
  } | null>(null);
  const [error, setError] = React.useState<{
    key: string;
    message: string;
  } | null>(null);
  const [attempt, retry] = React.useReducer((value: number) => value + 1, 0);
  React.useEffect(() => {
    if (key === undefined) return;
    const controller = new AbortController();
    const entries = key
      ? key.split(' ').map((encoded) => ({
          automatic: encoded.endsWith('*'),
          uci: encoded.replace(/\*$/, ''),
        }))
      : [];

    async function load() {
      try {
        const previous = cache.current;
        let common = 0;
        while (
          common < entries.length &&
          entries[common].uci === previous?.review.moves[common]?.uci
        )
          common++;
        const positions = replayChess(
          entries,
          previous?.positions.slice(0, common + 1),
        );
        const review = await analyzeChess(
          entries,
          positions,
          controller.signal,
          (count) => setProgress({ key: key!, count }),
          previous?.review.evaluations.slice(0, common + 1),
        );
        if (controller.signal.aborted) return;
        const next = { key: key!, review, positions };
        cache.current = next;
        setResult(next);
        setError(null);
      } catch (err) {
        if (!controller.signal.aborted)
          setError({
            key: key!,
            message: err instanceof Error ? err.message : 'Analisis gagal.',
          });
      }
    }
    void load();
    return () => controller.abort();
  }, [key, attempt]);
  return {
    result: result?.key === key ? result : null,
    progress: progress && progress.key === key ? progress.count : 0,
    error: error?.key === key ? error?.message : undefined,
    retry,
  };
}

function positionLabel(
  evaluation: Evaluation | undefined,
  whiteToMove: boolean,
  material: number,
) {
  if (evaluation?.mate === 0) return 'Skakmat';
  if (evaluation?.mate !== undefined) {
    return 'M' + (whiteToMove ? evaluation.mate : -evaluation.mate);
  }
  const score = evaluation
    ? (whiteToMove ? evaluation.cp : -evaluation.cp) / 100
    : material;
  return new Intl.NumberFormat('id-ID', {
    signDisplay: 'exceptZero',
    maximumFractionDigits: 1,
  }).format(score);
}

export function ChessEvalBar({
  evaluation,
  whiteToMove,
  whiteBottom,
  material,
}: {
  evaluation?: Evaluation;
  whiteToMove: boolean;
  whiteBottom: boolean;
  material: number;
}) {
  const white =
    evaluation?.mate !== undefined
      ? Number(evaluation.mate > 0 === whiteToMove) * 100
      : winChance(
          evaluation
            ? whiteToMove
              ? evaluation.cp
              : -evaluation.cp
            : material * 100,
        );
  const label = positionLabel(evaluation, whiteToMove, material);
  const metric = evaluation
    ? 'Evaluasi posisi Stockfish'
    : 'Keunggulan material';
  return (
    <div
      role='img'
      aria-label={metric + ' dari sisi putih ' + label}
      title={metric + ' · ' + label}
      className='relative mr-1 flex flex-col items-center text-ink sm:mr-2'
    >
      <div className='relative w-full flex-1 overflow-hidden rounded-md border border-line-strong bg-[#292722]'>
        <div
          className={
            'absolute inset-x-0 bg-[#f6ecd9] motion-safe:transition-[height] motion-safe:duration-300 ' +
            (whiteBottom ? 'bottom-0' : 'top-0')
          }
          style={{ height: white + '%' }}
        />
        <span className='absolute inset-x-0 top-1/2 h-px bg-[#c2a975]' />
      </div>
      <span
        aria-hidden
        className='absolute top-full mt-1 text-center text-[10px] font-bold tabular-nums sm:text-xs'
      >
        {label === 'Skakmat' ? '#' : label}
      </span>
    </div>
  );
}

function EvalChart({ white, selected }: { white: number[]; selected: number }) {
  if (white.length < 2) return null;
  const x = (i: number) => (i / (white.length - 1)) * 240;
  const y = (value: number) => 54 - value * 0.54;
  const points = white.map((n, i) => x(i) + ',' + y(n)).join(' ');
  return (
    <svg
      viewBox='0 0 240 54'
      role='img'
      aria-label='Perubahan evaluasi putih sepanjang partai'
      preserveAspectRatio='none'
      className='h-14 w-full overflow-visible rounded-md bg-surface p-1 text-accent'
    >
      <path
        d='M0 27H240'
        stroke='currentColor'
        opacity='.32'
        strokeDasharray='3 3'
      />
      <polygon
        points={`0,27 ${points} 240,27`}
        fill='currentColor'
        opacity='.2'
      />
      <polyline
        points={points}
        fill='none'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinejoin='round'
      />
      <path
        d={`M${x(selected)} ${y(white[selected])}h.01`}
        stroke='currentColor'
        strokeLinecap='round'
        strokeWidth='7'
        vectorEffect='non-scaling-stroke'
      />
    </svg>
  );
}

const displayMove = (uci: string) => uci.slice(0, 2) + '–' + uci.slice(2);

export default function ChessReview({
  analysis,
  enabled,
  moveCount,
  ply,
  onSelect,
}: {
  analysis: ReturnType<typeof useChessAnalysis>;
  enabled: boolean;
  moveCount: number;
  ply: number;
  onSelect?: (ply: number) => void;
}) {
  const { result, progress, error, retry } = analysis;
  const move = result?.review.moves[ply - 1];
  const current = result?.review.evaluations[ply];
  const line = move?.line?.length
    ? move.line
    : move?.best
      ? [move.best]
      : undefined;

  return (
    <aside
      className='min-w-0 space-y-3 rounded-xl border border-line bg-card p-4'
      aria-label='Pelatih catur'
      data-enabled={enabled}
    >
      <h2 className='flex items-center gap-2 text-lg font-bold text-ink'>
        <GraduationCap aria-hidden className='size-6 text-accent' />
        Pelatih catur
      </h2>
      {!enabled ? (
        <p className='text-sm leading-relaxed text-mute'>
          {onSelect
            ? 'Riwayat lengkap diperlukan untuk review.'
            : 'Bar kiri menunjukkan material. Penilaian Stockfish tersedia setelah partai.'}
        </p>
      ) : error && !result ? (
        <div className='space-y-2 text-sm'>
          <p role='alert' className='text-err'>
            {error}
          </p>
          <button
            type='button'
            className='min-h-11 rounded-lg border border-line px-3'
            onClick={retry}
          >
            Coba lagi
          </button>
        </div>
      ) : !result ? (
        <p role='status' className='text-sm text-mute'>
          {progress
            ? 'Menganalisis posisi ' + progress + '/' + moveCount + '…'
            : 'Menyiapkan analisis…'}
        </p>
      ) : (
        <>
          <dl className='grid grid-cols-2 divide-x divide-line border-y border-line py-2 text-sm'>
            {result.review.scores.map((score, side) => (
              <div key={side} className='px-3 first:pl-0'>
                <dt className='text-xs text-mute'>
                  {side === 0 ? 'Akurasi putih' : 'Akurasi hitam'}
                </dt>
                <dd className='text-lg font-bold tabular-nums'>
                  {score === null ? '—' : percent.format(score / 100)}
                </dd>
              </div>
            ))}
          </dl>
          <EvalChart white={result.review.white} selected={ply} />
          <div className='text-sm leading-relaxed'>
            {move ? (
              <>
                <p className='flex flex-wrap items-center justify-between gap-1 font-bold text-ink'>
                  <span>
                    {displayMove(move.uci)} · {move.category}
                  </span>
                  <span
                    className={`tabular-nums ${move.loss >= 10 ? 'text-err' : 'text-accent'}`}
                  >
                    {percent.format(move.accuracy / 100)}
                  </span>
                </p>
                <p className='mt-1 text-mute'>
                  {move.automatic ? 'Langkah otomatis. ' : ''}
                  {move.loss >= 0.25
                    ? 'Estimasi peluang menang turun ' +
                      move.loss.toFixed(1).replace('.', ',') +
                      ' poin persentase.'
                    : 'Langkah ini mempertahankan peluang menang menurut engine.'}
                </p>
                {line && (
                  <details key={ply} className='mt-2 border-t border-line pt-2'>
                    <summary className='min-h-8 cursor-pointer font-semibold text-ink'>
                      Variasi rekomendasi
                    </summary>
                    <p className='mt-1 font-mono text-xs text-mute'>
                      {line.map(displayMove).join(' · ')}
                    </p>
                  </details>
                )}
              </>
            ) : (
              <p className='text-mute'>
                Geser bidak atau ketuk bidak lalu petak tujuan. Titik menandai
                langkah yang sah.
              </p>
            )}
            {!onSelect && current?.best && (
              <p className='mt-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-accent/10 p-2 font-semibold text-accent'>
                <Lightbulb aria-hidden className='size-4' /> Saran posisi
                sekarang{' '}
                <code className='ml-auto'>{displayMove(current.best)}</code>
              </p>
            )}
          </div>
          {onSelect && moveCount > 0 && (
            <>
              <div className='flex gap-2'>
                <button
                  type='button'
                  onClick={() => onSelect(ply - 1)}
                  disabled={ply === 0}
                  className='min-h-11 flex-1 rounded-lg border border-line px-2 text-xs font-semibold disabled:opacity-40'
                >
                  Sebelumnya
                </button>
                <button
                  type='button'
                  onClick={() => onSelect(ply + 1)}
                  disabled={ply === moveCount}
                  className='min-h-11 flex-1 rounded-lg border border-line px-2 text-xs font-semibold disabled:opacity-40'
                >
                  Berikutnya
                </button>
              </div>
              <ol
                aria-label='Riwayat langkah'
                className='max-h-52 space-y-1 overflow-y-auto text-sm'
              >
                {result.review.moves.map((entry, i) => (
                  <li key={entry.ply}>
                    <button
                      type='button'
                      aria-current={ply === entry.ply ? 'step' : undefined}
                      className='flex min-h-10 w-full flex-wrap justify-between gap-2 rounded-md px-2 py-1 text-left hover:bg-surface aria-[current=step]:bg-surface aria-[current=step]:font-bold'
                      onClick={() => onSelect(entry.ply)}
                    >
                      <span className='font-mono'>
                        {Math.floor(i / 2) + 1}
                        {entry.color === 'w' ? '.' : '…'}{' '}
                        {displayMove(entry.uci)}
                      </span>
                      <span>{entry.category}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </>
          )}
          <p className='border-t border-line pt-2 text-xs leading-relaxed text-mute'>
            <a className='underline' href='https://lichess.org/page/accuracy'>
              Metode Lichess
            </a>
            {' · '}
            <a
              className='underline'
              href='https://github.com/nmrugg/stockfish.js/tree/v19.0.1'
            >
              Stockfish
            </a>
            {' · '}
            <a className='underline' href='/chess-engine/Copying.txt'>
              GPL v3
            </a>
          </p>
        </>
      )}
    </aside>
  );
}
