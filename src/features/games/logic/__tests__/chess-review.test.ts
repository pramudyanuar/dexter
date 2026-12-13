import {
  chessGame,
  type ChessView,
  previewChessMove,
} from '@/features/games/logic/chess';
import {
  moveAccuracy,
  replayChess,
  summarizeChess,
} from '@/features/games/logic/chess-review';

it('uses the winning chance lost from the moving side and excludes automatic moves', () => {
  expect(moveAccuracy(20)).toBeCloseTo(40, 1);
  expect(moveAccuracy(1)).toBeCloseTo(95.6, 1);
  const history = [
    { uci: 'e2e4', automatic: false },
    { uci: 'e7e5', automatic: true },
    { uci: 'g1f3', automatic: true },
    { uci: 'b8c6', automatic: true },
  ];
  const replay = replayChess(history);
  expect(replay.at(-1)?.board[2][2]).toBe('bN');
  expect(replayChess(history, replay.slice(0, 3))).toEqual(replay);
  const result = summarizeChess(history, [
    { cp: 0, best: 'e2e4' },
    { cp: -30, best: 'c7c5' },
    { cp: 300, best: 'd2d4' },
    { cp: 100, best: 'b8c6' },
    { cp: 20 },
  ]);
  expect(result.scores).toEqual([100, null]);
  expect(result.moves[1].category).toBe('Blunder');
});

it('previews only a legal move while keeping the approved board available', () => {
  const state = chessGame.start(2, undefined, { mode: 'rapid' }, 1000);
  const view = chessGame.view(state, 0, { host: 0, now: 1000 }) as ChessView;
  const move = { from: [6, 4], to: [4, 4] } as const;
  const chosen = view.legal.find(
    ({ from, to }) =>
      from.join() === move.from.join() && to.join() === move.to.join(),
  )!;
  expect(previewChessMove(view, chosen).board[4][4]).toBe('wP');
  expect(view.board[6][4]).toBe('wP');
  expect(previewChessMove(view, { from: [6, 4], to: [3, 4] })).toBe(view);
});
