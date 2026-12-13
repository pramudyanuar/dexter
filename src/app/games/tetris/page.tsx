'use client';

import * as React from 'react';

import useStoredState from '@/hooks/useStoredState';

import GameShell from '@/features/games/components/GameShell';
import { shouldIgnoreGameKey } from '@/features/games/components/snake/controls';
import { seededRandom } from '@/features/games/logic/seeded-random';
import {
  colorIndex,
  COLS,
  delayFor,
  landingY,
  newGame,
  PieceType,
  playTetris,
  ROWS,
  spawn,
  TetrisAction,
  TetrisState,
} from '@/features/games/logic/tetris';
import { CraftTape } from '@/features/games/papercraft/CraftDecor';
import { overlayPaperGrain, PAPER } from '@/features/games/papercraft/palette';
import SubmitScore from '@/features/leaderboard/components/SubmitScore';

const CELL = 24;
const W = COLS * CELL;
const H = ROWS * CELL;
const PREVIEW = 4 * 18;

// Handcrafted Papercraft Style Guide palette in PIECE_TYPES order: I O T S Z J L
const COLORS = [
  PAPER.teal,
  PAPER.yellow,
  PAPER.purple,
  PAPER.green,
  PAPER.red,
  PAPER.brown,
  PAPER.coral,
];

type Status = 'ready' | 'running' | 'paused' | 'over';
type Replay = { seed: number; moves: TetrisAction[] };

function newRun() {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const rng = seededRandom(seed);
  return {
    rng,
    game: newGame(rng),
    replay: { seed, moves: [] as TetrisAction[] },
  };
}

function PadButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <button
      type='button'
      aria-label={label}
      onClick={onPress}
      className='paper-btn paper-btn-cream h-12 flex-1 px-2 text-lg'
    >
      {label}
    </button>
  );
}

function Tetris() {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const previewRef = React.useRef<HTMLCanvasElement>(null);
  const game = React.useRef<TetrisState | null>(null);
  const run = React.useRef<ReturnType<typeof newRun> | null>(null);
  const [replay, setReplay] = React.useState<Replay | null>(null);
  const [status, setStatus] = React.useState<Status>('ready');
  const [stats, setStats] = React.useState({ score: 0, lines: 0, level: 1 });
  const [best, setBest] = useStoredState<number>('tetris-best', 0);

  /** Folded origami papercraft tile with diagonal crease and cocoa ink seam. */
  const drawBlock = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    color: string,
    alpha = 1,
  ) => {
    const px = x * size + 1.5;
    const py = y * size + 1.5;
    const w = size - 3;
    ctx.save();
    ctx.globalAlpha = alpha;
    // Contact shadow
    ctx.fillStyle = PAPER.shadowSoft;
    ctx.fillRect(px + 1.5, py + 2, w, w);

    // Base cut-paper square
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(px, py, w, w, 3);
    ctx.fill();

    // Origami diagonal light/shadow fold crease
    ctx.fillStyle = 'rgba(255, 248, 234, 0.28)';
    ctx.beginPath();
    ctx.moveTo(px + 1, py + 1);
    ctx.lineTo(px + w - 1, py + 1);
    ctx.lineTo(px + 1, py + w - 1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(59, 40, 27, 0.14)';
    ctx.beginPath();
    ctx.moveTo(px + w - 1, py + 1);
    ctx.lineTo(px + w - 1, py + w - 1);
    ctx.lineTo(px + 1, py + w - 1);
    ctx.closePath();
    ctx.fill();

    // Crisp hand-cut outline
    ctx.strokeStyle = PAPER.ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(px, py, w, w, 3);
    ctx.stroke();
    ctx.restore();
  };

  const draw = React.useCallback(() => {
    const state = game.current;
    const ctx = canvasRef.current?.getContext('2d');
    if (!state || !ctx) return;

    ctx.fillStyle = PAPER.sheet;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = PAPER.kraft;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < COLS; x++) {
      ctx.moveTo(x * CELL + 0.5, 0);
      ctx.lineTo(x * CELL + 0.5, H);
    }
    for (let y = 1; y < ROWS; y++) {
      ctx.moveTo(0, y * CELL + 0.5);
      ctx.lineTo(W, y * CELL + 0.5);
    }
    ctx.stroke();
    overlayPaperGrain(ctx, 0, 0, W, H, 0.45);

    state.board.forEach((row, y) =>
      row.forEach((cell, x) => {
        if (cell) drawBlock(ctx, x, y, CELL, COLORS[cell - 1]);
      }),
    );

    if (!state.over) {
      const { piece } = state;
      const color = COLORS[colorIndex(piece.type) - 1];
      const ghostY = landingY(state);
      piece.matrix.forEach((row, r) =>
        row.forEach((cell, c) => {
          if (!cell) return;
          drawBlock(ctx, piece.x + c, ghostY + r, CELL, color, 0.22);
          drawBlock(ctx, piece.x + c, piece.y + r, CELL, color);
        }),
      );
    }

    const preview = previewRef.current?.getContext('2d');
    if (preview) {
      preview.fillStyle = PAPER.sheet;
      preview.fillRect(0, 0, PREVIEW, PREVIEW);
      const next = spawn(state.queue[0] as PieceType);
      const offset = (4 - next.matrix.length) / 2;
      next.matrix.forEach((row, r) =>
        row.forEach((cell, c) => {
          if (cell) {
            drawBlock(
              preview,
              c + offset,
              r + offset,
              18,
              COLORS[colorIndex(next.type) - 1],
            );
          }
        }),
      );
    }
  }, []);

  const commit = React.useCallback(
    (next: TetrisState) => {
      const before = game.current;
      game.current = next;
      draw();
      if (
        !before ||
        before.score !== next.score ||
        before.lines !== next.lines ||
        before.level !== next.level
      ) {
        setStats({ score: next.score, lines: next.lines, level: next.level });
      }
      if (next.over) {
        if (run.current) setReplay(run.current.replay);
        setStatus('over');
        if (next.score > best) setBest(next.score);
      }
    },
    [draw, best, setBest],
  );

  const resetBoard = React.useCallback(() => {
    run.current = newRun();
    game.current = run.current.game;
    draw();
  }, [draw]);

  React.useEffect(resetBoard, [resetBoard]);

  const apply = React.useCallback(
    (action: TetrisAction) => {
      if (!game.current || game.current.over || !run.current) return;
      const next = playTetris(game.current, action, run.current.rng);
      if (next === game.current) return;
      run.current.replay.moves.push(action);
      commit(next);
    },
    [commit],
  );

  // gravity: one tick at a time so the delay can shrink with the level
  React.useEffect(() => {
    if (status !== 'running') return;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      apply('gravity');
      if (!game.current!.over) {
        timer = setTimeout(step, delayFor(game.current!.level));
      }
    };
    timer = setTimeout(step, delayFor(game.current!.level));
    return () => clearTimeout(timer);
  }, [status, apply]);

  const restart = () => {
    resetBoard();
    setReplay(null);
    setStats({ score: 0, lines: 0, level: 1 });
    setStatus('ready');
  };

  const act = (action: TetrisAction) => {
    if (!game.current || status === 'over') return;
    if (status === 'ready' || status === 'paused') setStatus('running');
    apply(action);
  };

  const togglePause = () => {
    if (status === 'running') setStatus('paused');
    else if (status === 'paused' || status === 'ready') setStatus('running');
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (shouldIgnoreGameKey(e)) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => act('left'),
      a: () => act('left'),
      ArrowRight: () => act('right'),
      d: () => act('right'),
      ArrowUp: () => act('rotate'),
      w: () => act('rotate'),
      x: () => act('rotate'),
      z: () => act('reverse'),
      ArrowDown: () => act('soft'),
      s: () => act('soft'),
      ' ': () => act('hard'),
      p: togglePause,
    };
    if (key === 'Enter' && status === 'over') {
      e.preventDefault();
      restart();
    } else if (actions[key]) {
      e.preventDefault(); // arrow keys and space would scroll the page
      actions[key]();
    }
  };

  // re-bound on each render so it always sees the current status
  React.useEffect(() => {
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className='mx-auto my-auto grid w-full max-w-5xl items-start gap-6 lg:grid-cols-[240px_minmax(0,340px)_240px] lg:justify-center'>
      {/* Left panel: score, level, lines, best & quick actions */}
      <aside className='paper-panel order-2 flex flex-col gap-3.5 p-4 lg:order-1'>
        <div>
          <CraftTape tone='coral' className='text-xs'>
            Balok Origami
          </CraftTape>
          <h1 className='mt-2 text-3xl font-black tracking-tight text-ink'>
            Tetris
          </h1>
        </div>

        <div className='grid grid-cols-2 gap-2.5'>
          <div className='rounded-xl border-2 border-line-strong bg-paper px-3 py-2'>
            <p className='text-[11px] font-bold tracking-wider text-mute uppercase'>
              skor
            </p>
            <p
              key={stats.score}
              className='a-pop mt-0.5 font-mono text-xl font-black text-accent'
            >
              {stats.score}
            </p>
          </div>
          <div className='rounded-xl border-2 border-line-strong bg-paper px-3 py-2'>
            <p className='text-[11px] font-bold tracking-wider text-mute uppercase'>
              terbaik
            </p>
            <p className='mt-0.5 font-mono text-xl font-black text-ink'>
              {best}
            </p>
          </div>
          <div className='rounded-xl border-2 border-line-strong bg-paper px-3 py-2'>
            <p className='text-[11px] font-bold tracking-wider text-mute uppercase'>
              baris
            </p>
            <p className='mt-0.5 font-mono text-xl font-black text-ink'>
              {stats.lines}
            </p>
          </div>
          <div className='rounded-xl border-2 border-line-strong bg-paper px-3 py-2'>
            <p className='text-[11px] font-bold tracking-wider text-mute uppercase'>
              level
            </p>
            <p className='mt-0.5 font-mono text-xl font-black text-ink'>
              {stats.level}
            </p>
          </div>
        </div>

        <div className='grid grid-cols-2 gap-2'>
          <button
            type='button'
            onClick={togglePause}
            disabled={status === 'ready' || status === 'over'}
            className='paper-btn paper-btn-cream px-3 text-xs'
          >
            {status === 'paused' ? 'Lanjut' : 'Jeda'}
          </button>
          <button
            type='button'
            onClick={restart}
            className='paper-btn paper-btn-yellow px-3 text-xs'
          >
            Mulai ulang
          </button>
        </div>
      </aside>

      {/* Center stage: large corrugated cardboard Tetris board */}
      <div className='order-1 mx-auto w-full max-w-[340px] lg:order-2'>
        <div className='relative'>
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            aria-label='Papan Tetris'
            className='aspect-[1/2] w-full rounded-xl border-3 border-line-strong shadow-[0_6px_0_#62472F,0_12px_22px_rgba(59,40,27,0.2)]'
          />
          {status !== 'running' && (
            <div className='a-fade absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-[#3B281B]/25 px-4 text-center'>
              <div className='paper-panel flex flex-col items-center gap-2.5 px-5 py-4'>
                {status === 'over' ? (
                  <>
                    <p className='a-pop font-bold text-err'>
                      Game over. Skor {stats.score}.
                    </p>
                    {stats.score > 0 && replay && (
                      <SubmitScore
                        game='tetris'
                        score={stats.score}
                        replay={replay}
                      />
                    )}
                    <button
                      type='button'
                      onClick={restart}
                      className='text-info hover:underline'
                    >
                      main lagi
                    </button>
                  </>
                ) : (
                  <>
                    <p className='text-sm font-bold text-ink'>
                      {status === 'paused'
                        ? 'Jeda. Tekan P atau gerakkan bidak untuk lanjut.'
                        : 'Tekan panah atau spasi untuk mulai.'}
                    </p>
                    <button
                      type='button'
                      onClick={() => act('soft')}
                      className='paper-btn paper-btn-teal text-xs'
                    >
                      {status === 'paused' ? 'Lanjut main' : 'Mulai main'}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        <div className='mt-3 flex w-full gap-1.5 lg:hidden'>
          <PadButton label='◀' onPress={() => act('left')} />
          <PadButton label='⟳' onPress={() => act('rotate')} />
          <PadButton label='▶' onPress={() => act('right')} />
          <PadButton label='▼' onPress={() => act('soft')} />
          <PadButton label='⤓' onPress={() => act('hard')} />
        </div>
      </div>

      {/* Right panel: next piece & controls */}
      <aside className='paper-panel order-3 flex flex-col gap-4 p-4'>
        <div>
          <CraftTape tone='yellow' className='text-xs'>
            Bidak Berikutnya
          </CraftTape>
          <div className='mt-3 flex justify-center rounded-xl border-2 border-line-strong bg-paper p-3'>
            <canvas
              ref={previewRef}
              width={PREVIEW}
              height={PREVIEW}
              aria-label='Bidak berikutnya'
              className='size-28 rounded-lg border-2 border-line'
            />
          </div>
        </div>

        <div className='space-y-1.5 border-t-2 border-dashed border-line pt-3 text-xs text-mute'>
          <p className='font-bold text-ink'>Kontrol Keyboard</p>
          <p>
            <strong className='text-ink'>← →</strong> Geser balok
          </p>
          <p>
            <strong className='text-ink'>↑</strong> Putar balok
          </p>
          <p>
            <strong className='text-ink'>↓</strong> Turun cepat
          </p>
          <p>
            <strong className='text-ink'>Spasi</strong> Jatuhkan langsung
          </p>
          <p>
            <strong className='text-ink'>P</strong> Jeda permainan
          </p>
        </div>
      </aside>
    </div>
  );
}

export default function TetrisPage() {
  return (
    <GameShell name='tetris' xwide fit fitSceneryWidth='5xl'>
      <Tetris />
    </GameShell>
  );
}
