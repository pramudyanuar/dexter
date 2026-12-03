import * as React from 'react';

import { PAPER_CONFETTI_COLORS } from '@/features/games/papercraft/palette';

const SHAPES = [
  'polygon(0% 0%, 100% 6%, 94% 100%, 4% 92%)',
  'polygon(50% 0%, 100% 100%, 0% 94%)',
  'polygon(50% 0%, 64% 36%, 100% 38%, 72% 62%, 82% 100%, 50% 78%, 18% 100%, 28% 62%, 0% 38%, 36% 36%)',
  'polygon(0% 10%, 100% 0%, 88% 100%, 12% 90%)',
] as const;

/** Falling cut-paper confetti for a win. Pure CSS, decorative, never blocks clicks. */
export default function Confetti({ count = 42 }: { count?: number }) {
  const pieces = React.useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: (i * 97) % 100,
        dx: ((i * 53) % 140) - 70,
        dur: 2.3 + ((i * 7) % 15) / 10,
        delay: ((i * 13) % 10) / 10,
        color: PAPER_CONFETTI_COLORS[i % PAPER_CONFETTI_COLORS.length],
        shape: SHAPES[i % SHAPES.length],
        w: 8 + (i % 3) * 3,
      })),
    [count],
  );

  return (
    <div
      aria-hidden
      className='pointer-events-none fixed inset-0 z-50 overflow-hidden'
    >
      {pieces.map((p, i) => (
        <span
          key={i}
          className='a-confetti absolute top-0 block shadow-[0_1px_2px_rgba(59,40,27,0.28)]'
          style={
            {
              left: `${p.left}%`,
              width: p.w,
              height: p.w * 1.35,
              background: p.color,
              clipPath: p.shape,
              '--dx': `${p.dx}px`,
              '--dur': `${p.dur}s`,
              '--delay': `${p.delay}s`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
