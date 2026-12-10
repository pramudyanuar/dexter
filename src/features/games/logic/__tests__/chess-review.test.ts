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
