'use client';

import * as React from 'react';

import type { ChessHistoryEntry, Piece } from '@/features/games/logic/chess';
import { analyzeChess, replayChess } from '@/features/games/logic/chess-review';

type Review = Awaited<ReturnType<typeof analyzeChess>>;
const percent = new Intl.NumberFormat('id-ID', {
  style: 'percent',
  maximumFractionDigits: 1,
});

export default function ChessReview({
  history,
  renderPiece,
  pieceLabel,
}: {
  history: ChessHistoryEntry[];
  renderPiece: (piece: Piece) => React.ReactNode;
  pieceLabel: (piece: Piece) => string;
}) {
  const dialog = React.useRef<HTMLDialogElement>(null);
  const [open, setOpen] = React.useState(false);
  const [review, setReview] = React.useState<Review | null>(null);
  const [positions, setPositions] = React.useState<
    ReturnType<typeof replayChess>
  >([]);
  const [selected, setSelected] = React.useState(1);
  const [progress, setProgress] = React.useState(0);
  const [error, setError] = React.useState('');
  const title = React.useId();
  const analyzedHistory = React.useRef<ChessHistoryEntry[] | null>(null);

  React.useEffect(() => {
    if (!open || analyzedHistory.current === history) return;
    const controller = new AbortController();
    async function load() {
      try {
        const replay = replayChess(history);
        const result = await analyzeChess(
          history,
          replay,
          controller.signal,
          setProgress,
        );
        if (controller.signal.aborted) return;
        analyzedHistory.current = history;
        setReview(result);
        setPositions(replay);
        setSelected(
          result.moves.reduce((worst, current) =>
            current.loss > worst.loss ? current : worst,
          ).ply,
        );
      } catch (err) {
        if (!controller.signal.aborted)
          setError(err instanceof Error ? err.message : 'Review gagal.');
      }
    }
    void load();
    return () => controller.abort();
  }, [history, open]);

  const move = review?.moves[selected - 1];
  const position = positions[selected];
  const selectedState = selected - 1;
  function openReview() {
    if (analyzedHistory.current !== history) {
      setProgress(0);
      setError('');
      setReview(null);
    }
    dialog.current?.showModal();
    setOpen(true);
  }

  return (
    <>
      <button
        type='button'
        onClick={openReview}
        className='paper-btn paper-btn-teal mt-3 min-h-11'
      >
        Review permainan
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={title}
        onClose={() => setOpen(false)}
        className='m-auto max-h-[90dvh] w-[min(46rem,calc(100%-2rem))] overflow-y-auto rounded-2xl border-2 border-line-strong bg-card p-4 text-ink shadow-xl backdrop:bg-black/60 sm:p-6'
      >
        <header className='mb-4 flex items-center justify-between gap-3'>
          <h2 id={title} className='text-xl font-bold'>
            Review permainan
          </h2>
          <form method='dialog'>
            <button
              type='submit'
              className='min-h-11 rounded-lg border border-line-strong px-3 text-sm'
            >
              Tutup
            </button>
          </form>
        </header>
        {!review && !error && (
          <div role='status' className='space-y-2 text-sm text-mute'>
            <p>
              {progress
                ? 'Menganalisis langkah ' + progress + '/' + history.length
                : 'Memuat Stockfish…'}
            </p>
            <progress
              className='w-full accent-accent'
              value={progress}
              max={history.length}
              aria-label='Progres analisis'
            />
          </div>
        )}
        {error && (
          <p role='alert' className='text-sm text-err'>
            {error} Tutup lalu buka review untuk mencoba lagi.
          </p>
        )}
        {review && move && position && (
          <div className='space-y-4'>
            <div className='grid grid-cols-2 gap-2'>
              {review.scores.map((score, side) => (
                <div key={side} className='rounded-xl border border-line p-3'>
                  <div className='text-sm text-mute'>
                    {side === 0 ? 'Akurasi putih' : 'Akurasi hitam'}
                  </div>
                  <strong className='text-2xl tabular-nums'>
                    {score === null ? '—' : percent.format(score / 100)}
                  </strong>
                </div>
              ))}
            </div>
            <div className='grid gap-4 sm:grid-cols-2'>
              <div className='min-w-0 space-y-2'>
                <div
                  className='grid grid-cols-8 overflow-hidden rounded-lg border border-line-strong'
                  aria-label='Papan setelah langkah terpilih'
                >
                  {position.board.flatMap((rank, row) =>
                    rank.map((piece, column) => {
                      const sq = 'abcdefgh'[column] + (8 - row);
                      const marked =
                        move.uci.slice(0, 2) === sq ||
                        move.uci.slice(2, 4) === sq;
                      return (
                        <div
                          key={sq}
                          className={
                            'flex aspect-square items-center justify-center ' +
                            (marked
                              ? 'bg-[#ecc157]'
                              : (row + column) % 2
                                ? 'bg-[#9f7459]'
                                : 'bg-[#f5e4c7]')
                          }
                        >
                          {piece && (
                            <>
                              <span className='sr-only'>
                                {sq} {pieceLabel(piece)}
                              </span>
                              {renderPiece(piece)}
                            </>
                          )}
                        </div>
                      );
                    }),
                  )}
                </div>
                <div className='flex justify-between gap-2'>
                  <button
                    type='button'
                    disabled={selected <= 1}
                    onClick={() => setSelected(selected - 1)}
                    className='min-h-11 flex-1 rounded-lg border border-line px-2 text-sm disabled:opacity-40'
                  >
                    Sebelumnya
                  </button>
                  <button
                    type='button'
                    disabled={selected >= history.length}
                    onClick={() => setSelected(selected + 1)}
                    className='min-h-11 flex-1 rounded-lg border border-line px-2 text-sm disabled:opacity-40'
                  >
                    Berikutnya
                  </button>
                </div>
                <p className='text-sm' aria-live='polite'>
                  <strong>{move.category}</strong> ·{' '}
                  {percent.format(move.accuracy / 100)} · Pilihan engine{' '}
                  <code>{move.best ?? '—'}</code>
                </p>
              </div>
              <ol
                aria-label='Riwayat langkah'
                className='max-h-72 space-y-1 overflow-y-auto'
              >
                {review.moves.map((entry, i) => (
                  <li key={entry.ply}>
                    <button
                      type='button'
                      aria-current={selectedState === i ? 'step' : undefined}
                      className='flex min-h-11 w-full flex-wrap items-center justify-between gap-x-2 rounded-lg px-2 text-left text-sm hover:bg-surface aria-[current=step]:bg-surface aria-[current=step]:font-bold'
                      onClick={() => setSelected(entry.ply)}
                    >
                      <span>
                        <span className='text-mute'>
                          {Math.floor(i / 2) + 1}
                          {entry.color === 'w' ? '.' : '…'}
                        </span>{' '}
                        <code>{entry.uci}</code>
                        {entry.automatic ? ' · Otomatis' : ''}
                      </span>
                      <span>{entry.category}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
            <p className='text-xs text-mute'>
              Akurasi pemain dihitung dari langkah yang mereka mainkan sendiri.{' '}
              <a className='underline' href='https://lichess.org/page/accuracy'>
                Metode Lichess
              </a>
              {' · '}
              <a
                className='underline'
                href='https://github.com/nmrugg/stockfish.js/tree/v19.0.1'
              >
                Sumber Stockfish
              </a>
              {' · '}
              <a className='underline' href='/chess-engine/Copying.txt'>
                Lisensi GPL v3
              </a>
            </p>
          </div>
        )}
      </dialog>
    </>
  );
}
