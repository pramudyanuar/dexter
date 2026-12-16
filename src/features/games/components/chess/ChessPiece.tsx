import type { Kind, Piece } from '@/features/games/logic/chess';

// All six silhouettes share a baseline and scale with the square, including
// during drag and promotion. Browser chess fonts have different line metrics.
const silhouettes = {
  P: (
    <path d='M12 38v-2q0-4 6-6l1-6q-4-1-4-4h15q0 3-4 4l1 6q6 2 6 6v2z M16 13.5a6.5 6.5 0 1 1 13 0a6.5 6.5 0 1 1-13 0Z' />
  ),
  R: (
    <>
      <path d='M8 38v-5l5-4 1-12-5-4V6h6v4h5V6h5v4h5V6h6v7l-5 4 1 12 5 4v5z' />
      <path d='M10 13h25m-21 4h17M13 29h19M9 33h27' />
    </>
  ),
  N: (
    <>
      <path d='M8 38v-4q11-4 13-15l-5 4-5 4-6-4 7-12 5-2 1-5 6 4 4-3-1 5q12 5 10 24v4z' />
      <path d='M9 34h27M24 11q8 7 7 20M9 22l1-1' />
      <circle cx='16' cy='14.5' r='1.35' fill='currentColor' stroke='none' />
    </>
  ),
  B: (
    <>
      <circle cx='22.5' cy='6' r='2.8' />
      <path d='M7 38q0-5 9-8l2-5q-12-6 4.5-17 16.5 11 4.5 17l2 5q9 3 9 8z' />
      <path d='m27 12-6 7M17 25h11M16 30h13m-19 5h25' />
    </>
  ),
  Q: (
    <>
      <path d='M9 38v-4l3-4L5 14l10 8-2-12 7 11 2.5-14L25 21l7-11-2 12 10-8-7 16 3 4v4z' />
      <path d='M11 27q11.5-4 23 0M12 30h21M9 34h27' />
      {[
        [5, 13],
        [13, 9],
        [22.5, 6],
        [32, 9],
        [40, 13],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r='2.3' />
      ))}
    </>
  ),
  K: (
    <>
      <path d='M22.5 4v8M19 7h7' strokeWidth='2.8' />
      <path d='M10 38v-4l2-6C0 15 11 10 18 16q4.5-10 9 0c7-6 18-1 6 12l2 6v4z' />
      <path d='M18 16q3 3 4.5 9Q24 19 27 16M12 28q10.5-5 21 0M11 31q11.5-4 23 0M10 34h25' />
    </>
  ),
} satisfies Record<Kind, React.ReactNode>;

export default function ChessPiece({
  piece,
  className,
}: {
  piece: Piece;
  className?: string;
}) {
  const white = piece[0] === 'w';
  return (
    <svg
      aria-hidden
      viewBox='0 0 45 45'
      className={className}
      fill={white ? '#fffdf6' : '#383838'}
      stroke='#202023'
      color='#202023'
      strokeWidth='1.55'
      strokeLinejoin='round'
      strokeLinecap='round'
    >
      {silhouettes[piece[1] as Kind]}
    </svg>
  );
}
