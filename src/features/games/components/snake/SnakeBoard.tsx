'use client';

import * as React from 'react';

import styles from '@/features/games/components/snake/snake.module.css';

import { isInteractive } from '@/features/games/components/snake/controls';
import { slideSnake } from '@/features/games/components/snake/snake-motion';
import { DELTA, Dir, GRID, Point } from '@/features/games/logic/snake';
import {
  drawCutPaperRect,
  overlayPaperGrain,
  PAPER,
} from '@/features/games/papercraft/palette';

const CELL = 20;
const SIZE = GRID * CELL;
const INSET = 3;
const SEGMENT = CELL - INSET * 2;
const OPPONENT_BUFFER_MS = 33;

interface SnakeSlide {
  from: readonly Point[];
  to: readonly Point[];
  dir: Dir;
}

interface BoardSnake {
  snake: readonly Point[];
  dir: Dir;
  opponent?: boolean;
  slide?: SnakeSlide;
  catchUp?: SnakeSlide;
}

export default function SnakeBoard({
  snakes,
  food,
  boardRef,
  onSwipe,
  children,
  motion,
}: {
  snakes: readonly BoardSnake[];
  food: Point | null;
  boardRef: React.RefObject<HTMLDivElement | null>;
  onSwipe: (dir: Dir) => void;
  children?: React.ReactNode;
  motion?: { receivedAt: number; durationMs: number };
}) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const swipe = React.useRef<(Point & { id: number }) | null>(null);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const pixels = Math.round(SIZE * ratio);
    if (canvas.width !== pixels || canvas.height !== pixels) {
      canvas.width = pixels;
      canvas.height = pixels;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const style = getComputedStyle(canvas);
    const color = (name: string) => style.getPropertyValue(name).trim();
    const boardColor = color('--card');
    const gridColor = color('--snake-grid');
    const foodColor = color('--err');
    const playerColor = color('--accent');
    const opponentColor = color('--info');
    const bodyColor = color('--snake-body');
    const eyeColor = color('--paper');
    const animation = window.matchMedia('(prefers-reduced-motion: reduce)')
      .matches
      ? undefined
      : motion;
    const startedAt =
      performance.now() - (animation ? Date.now() - animation.receivedAt : 0);
    let request = 0;

    function paint(ctx: CanvasRenderingContext2D, now: number) {
      const progress = animation
        ? Math.max(0, Math.min(1, (now - startedAt) / animation.durationMs))
        : 1;
      ctx.fillStyle = boardColor || PAPER.sheet;
      ctx.fillRect(0, 0, SIZE, SIZE);
      // Warm alternating craft-paper quilt checkerboard
      ctx.fillStyle = gridColor || PAPER.cream;
      for (let gx = 0; gx < GRID; gx++) {
        for (let gy = 0; gy < GRID; gy++) {
          if ((gx + gy) % 2 === 1) {
            ctx.fillRect(gx * CELL, gy * CELL, CELL, CELL);
          }
        }
      }
      overlayPaperGrain(ctx, 0, 0, SIZE, SIZE, 0.55);

      // Cut-paper red apple with folded teal leaf & contact shadow
      if (food) {
        const x = (food.x + 0.5) * CELL;
        const y = (food.y + 0.5) * CELL;
        ctx.fillStyle = PAPER.shadow;
        ctx.beginPath();
        ctx.ellipse(x + 1, y + 6, 6.5, 3, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = foodColor || PAPER.red;
        ctx.strokeStyle = PAPER.ink;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(x, y + 0.5, 6.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Paper highlight & teal paper leaf
        ctx.fillStyle = 'rgba(255,248,234,0.45)';
        ctx.beginPath();
        ctx.arc(x - 2, y - 1.5, 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = PAPER.teal;
        ctx.beginPath();
        ctx.moveTo(x, y - 6);
        ctx.quadraticCurveTo(x + 5, y - 11, x + 7.5, y - 6.5);
        ctx.quadraticCurveTo(x + 3.5, y - 4, x, y - 6);
        ctx.fill();
        ctx.stroke();
      }

      for (const { snake, dir, opponent, slide, catchUp } of snakes) {
        // Give the opponent a short buffer for confirmed turns without adding a full tick of delay.
        const offset =
          animation && catchUp
            ? Math.min(1, OPPONENT_BUFFER_MS / animation.durationMs)
            : 0;
        const position = progress - offset;
        const move = animation && (position < 0 ? catchUp : slide);
        const path = move
          ? slideSnake(
              move.from,
              move.to,
              position < 0 ? 1 + position : position,
            )
          : snake;
        const [head] = path;
        if (!head) continue;
        const headColor = opponent
          ? opponentColor || PAPER.purple
          : playerColor || PAPER.teal;
        const segColor = opponent ? '#A984DE' : bodyColor || PAPER.green;

        for (let i = path.length - 1; i >= 1; i--) {
          const { x, y } = path[i];
          const previous = path[i - 1];
          drawCutPaperRect(
            ctx,
            Math.min(x, previous.x) * CELL + INSET,
            Math.min(y, previous.y) * CELL + INSET,
            Math.abs(x - previous.x) * CELL + SEGMENT,
            Math.abs(y - previous.y) * CELL + SEGMENT,
            4,
            i % 2 === 0 ? segColor : '#79AF4B',
            {
              stroke: PAPER.ink,
              lineWidth: 1.2,
              shadowOffset: 2,
            },
          );
        }

        // Oversized cute papercraft snake head
        drawCutPaperRect(
          ctx,
          head.x * CELL + INSET - 1.5,
          head.y * CELL + INSET - 1.5,
          SEGMENT + 3,
          SEGMENT + 3,
          5,
          headColor,
          {
            stroke: PAPER.ink,
            lineWidth: 1.5,
            shadowOffset: 2.5,
            crease: true,
          },
        );

        const { x: dx, y: dy } = DELTA[move ? move.dir : dir];
        for (const side of [-1, 1]) {
          const ex = (head.x + 0.5) * CELL + dx * 3.8 - dy * side * 3.8;
          const ey = (head.y + 0.5) * CELL + dy * 3.8 + dx * side * 3.8;
          ctx.fillStyle = eyeColor || PAPER.sheet;
          ctx.beginPath();
          ctx.arc(ex, ey, 2.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = PAPER.ink;
          ctx.beginPath();
          ctx.arc(ex + dx * 0.7, ey + dy * 0.7, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (animation && progress < 1)
        request = requestAnimationFrame((at) => paint(ctx, at));
    }

    paint(ctx, performance.now());
    return () => cancelAnimationFrame(request);
  }, [food, motion, snakes]);

  return (
    <div
      ref={boardRef}
      tabIndex={0}
      aria-label='Arena Snake'
      className={styles.board}
      onPointerDown={(event) => {
        if (event.pointerType === 'mouse' || isInteractive(event.target))
          return;
        swipe.current = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
        };
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }}
      onPointerCancel={() => {
        swipe.current = null;
      }}
      onPointerUp={(event) => {
        const start = swipe.current;
        if (start?.id !== event.pointerId) return;
        swipe.current = null;
        const x = event.clientX - start.x;
        const y = event.clientY - start.y;
        if (Math.max(Math.abs(x), Math.abs(y)) < 24) return;
        if (Math.abs(x) > Math.abs(y)) onSwipe(x > 0 ? 'right' : 'left');
        else onSwipe(y > 0 ? 'down' : 'up');
      }}
    >
      <canvas
        ref={canvasRef}
        width={SIZE}
        height={SIZE}
        role='img'
        aria-label='Papan permainan ular'
        className='block size-full'
      />
      {children}
    </div>
  );
}
