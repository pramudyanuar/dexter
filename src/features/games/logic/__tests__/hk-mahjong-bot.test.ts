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

it('keeps a live low-faan wait over an exhausted wait', () => {
  const table = hkMahjongGame.start(4, () => 0.4);
  const seat = table.turn;
  table.players[seat].hand = [0, 1, 2, 30, 33];
  table.players[seat].melds = [0, 9, 18].map((tile) => ({
    kind: 'chow',
    tile,
  }));
  table.players[seat].flowers = [35];
  table.players[(seat + 1) % 4].river = [33, 33, 33];
  const view = tableView(table, seat);
  expect(
    chooseMahjongMove(
      {
        ...view,
        actions: [
          { type: 'discard', tile: 30 },
          { type: 'discard', tile: 33 },
        ],
      },
      seat,
      'easy',
      () => 0,
    ),
  ).toEqual({ type: 'discard', tile: 33, revision: view.revision });
});
