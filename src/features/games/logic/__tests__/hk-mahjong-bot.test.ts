import { chooseMahjongMove } from '@/features/games/logic/hk-mahjong/bot';
import {
  hkMahjongGame,
  tableView,
} from '@/features/games/logic/hk-mahjong/game';

it('takes a legal win and otherwise preserves a high-value wait', () => {
  const table = hkMahjongGame.start(4, () => 0.4);
  const view = tableView(table, table.turn);
  const hand = [0, 1, 2, 3, 4, 5, 6, 7, 8, 27, 27, 27, 31, 17];
  const actions = [...new Set(hand)].map((tile) => ({
    type: 'discard' as const,
    tile,
  }));
  const position = { ...view, hand, actions };
  expect(chooseMahjongMove(position, table.turn, 'hard', () => 0)).toEqual({
    type: 'discard',
    tile: 17,
    revision: view.revision,
  });
  expect(
    chooseMahjongMove(
      { ...position, actions: [...actions, { type: 'win' }] },
      table.turn,
      'easy',
      () => 0,
    ),
  ).toEqual({
    type: 'win',
    revision: view.revision,
  });
});
