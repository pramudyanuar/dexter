'use client';

import * as React from 'react';

import styles from './board.module.css';

import useMounted from '@/hooks/useMounted';
import useStoredState from '@/hooks/useStoredState';

import Confetti from '@/features/games/components/Confetti';
import GameShell from '@/features/games/components/GameShell';
import { shouldIgnoreGameKey } from '@/features/games/components/snake/controls';
import {
  Action2048,
  maxTile,
  Move,
  play2048,
  start2048,
} from '@/features/games/logic/game2048';
import { CraftTape } from '@/features/games/papercraft/CraftDecor';
import SubmitScore from '@/features/leaderboard/components/SubmitScore';

interface Game {
  seed: number;
  moves: Action2048[];
  run: ReturnType<typeof start2048>;
}

const KEYS: Record<string, Move> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
};

function fresh(): Game {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  return { seed, moves: [], run: start2048(seed) };
}

function Game2048() {
  // the board is random, so it is only created on the client
  const [game, setGame] = React.useState<Game>(fresh);
  const latest = React.useRef(game);
  const [best, setBest] = useStoredState<number>('g2048-best', 0);
  const touchStart = React.useRef<{ x: number; y: number } | null>(null);
  const { board, score, over, previous } = game.run;
  const reached = maxTile(board);

  const restart = () => {
    latest.current = fresh();
    setGame(latest.current);
  };

  const play = (action: Action2048) => {
    const current = latest.current;
    const run = play2048(current.run, action);
    if (!run) return;
    latest.current = {
      ...current,
      run,
      moves: [...current.moves, action],
    };
    setGame(latest.current);
    if (run.score > best) setBest(run.score);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (shouldIgnoreGameKey(e)) return;
    const dir = KEYS[e.key] ?? KEYS[e.key.toLowerCase()];
    if (dir) {
      e.preventDefault(); // arrow keys would scroll the page
      play(dir);
    }
  };

  // re-bound on each render so it always sees the current board
  React.useEffect(() => {
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    const end = e.changedTouches[0];
    touchStart.current = null;
    if (!start) return;

    const dx = end.clientX - start.x;
    const dy = end.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    play(
      Math.abs(dx) > Math.abs(dy)
        ? dx > 0
          ? 'right'
          : 'left'
        : dy > 0
          ? 'down'
          : 'up',
    );
  };

  const ladder = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048];

  return (
    <div className='mx-auto my-auto grid w-full max-w-6xl items-start gap-3 sm:gap-6 lg:grid-cols-[260px_minmax(0,500px)_260px] lg:justify-center'>
      {/* Left craft panel: score, actions, status */}
      <aside className='paper-panel order-1 flex flex-col gap-2.5 p-3 sm:gap-4 sm:p-4'>
        <h1 className='text-2xl font-black tracking-tight text-ink sm:text-3xl'>
          2048
        </h1>

        <div className='grid grid-cols-2 gap-2.5'>
          <div className='rounded-xl border-2 border-line-strong bg-paper px-3 py-2'>
            <p className='text-[11px] font-bold tracking-wider text-mute uppercase'>
              skor
            </p>
            <p className='mt-0.5 font-mono text-2xl font-black text-accent'>
              {score}
            </p>
          </div>
          <div className='rounded-xl border-2 border-line-strong bg-paper px-3 py-2'>
            <p className='text-[11px] font-bold tracking-wider text-mute uppercase'>
              terbaik
            </p>
            <p className='mt-0.5 font-mono text-2xl font-black text-ink'>
              {best}
            </p>
          </div>
        </div>

        <div className='grid grid-cols-2 gap-2'>
          <button
            type='button'
            disabled={!previous}
            onClick={() => play('undo')}
            className='paper-btn paper-btn-cream'
          >
            Undo
          </button>
          <button
            type='button'
            onClick={restart}
            className='paper-btn paper-btn-yellow'
          >
            game baru
          </button>
        </div>

        <div className='rounded-xl border-2 border-dashed border-line-strong bg-surface/60 px-3 py-2.5 text-xs font-semibold text-ink'>
          {reached >= 2048
            ? `Sampai ${reached}! Lanjutkan kalau masih mau.`
            : `Ubin tertinggi saat ini: ${reached}`}
        </div>
      </aside>

      {/* Center stage: large corrugated cardboard 4x4 board */}
      <div className='order-2 w-full'>
        <div
          role='grid'
          aria-label='Papan 2048'
          onTouchStart={(e) => {
            touchStart.current = {
              x: e.touches[0].clientX,
              y: e.touches[0].clientY,
            };
          }}
          onTouchEnd={onTouchEnd}
          className={`${styles.board} relative grid touch-none grid-cols-4 gap-2.5 p-3 sm:gap-3 sm:p-4`}
        >
          {game.moves.at(-1) === 'undo' && (
            <span
              className='pointer-events-none absolute inset-0 z-10 rounded-2xl ring-3 ring-accent/70 motion-safe:animate-[g-fade_240ms_var(--ease)_both]'
              aria-hidden='true'
            />
          )}
          {board.flat().map((value, i) => (
            <div
              key={`${i}-${value}`}
              role='gridcell'
              data-value={value}
              className={`${styles.tile} flex aspect-square items-center justify-center rounded-xl font-black ${
                value ? 'a-pop' : ''
              } ${
                value >= 1000
                  ? 'text-xl sm:text-2xl'
                  : value >= 100
                    ? 'text-2xl sm:text-3xl'
                    : 'text-3xl sm:text-4xl'
              }`}
            >
              {value || ''}
            </div>
          ))}

          {over && (
            <div className='a-fade absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl bg-[#3B281B]/45 p-4'>
              <div className='paper-panel flex flex-col items-center gap-2.5 px-5 py-4 text-center'>
                <p className='font-bold text-err'>
                  Tidak ada gerakan lagi. Skor {score}.
                </p>
                <button
                  type='button'
                  onClick={restart}
                  className='text-info hover:underline'
                >
                  main lagi
                </button>
              </div>
            </div>
          )}
        </div>

        {reached >= 2048 && <Confetti count={24} />}
        {over && score > 0 && (
          <div className='mt-4'>
            <SubmitScore
              game='2048'
              score={score}
              replay={{ seed: game.seed, moves: game.moves }}
            />
          </div>
        )}
      </div>

      {/* Right craft panel: tile progression ladder & controls */}
      <aside className='paper-panel order-3 flex flex-col gap-4 p-4'>
        <div>
          <CraftTape tone='teal' className='text-xs'>
            Tangga Ubin
          </CraftTape>
        </div>

        <div className='grid grid-cols-4 gap-1.5'>
          {ladder.map((n) => {
            const unlocked = reached >= n;
            return (
              <span
                key={n}
                data-value={n}
                className={`flex h-9 items-center justify-center rounded-lg text-xs font-black ${
                  unlocked
                    ? styles.tile
                    : 'border border-dashed border-line-strong bg-paper text-mute'
                }`}
              >
                {n}
              </span>
            );
          })}
        </div>

        <div className='border-t-2 border-dashed border-line pt-3 text-xs text-mute'>
          <p className='mb-1.5 font-bold text-ink'>Kontrol</p>
          <p>Panah atau WASD, atau geser di papan.</p>
        </div>
      </aside>
    </div>
  );
}

export default function Page2048() {
  const mounted = useMounted();

  return (
    <GameShell name='2048' xwide fit fitSceneryWidth='6xl' bugReportFooter>
      {mounted ? <Game2048 /> : null}
    </GameShell>
  );
}
