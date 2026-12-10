import type { Play, TableView } from '@/features/games/logic/hk-mahjong/game';
import {
  type Meld,
  meldTiles,
  scoreHand,
} from '@/features/games/logic/hk-mahjong/score';
import type { BotLevel } from '@/features/rooms/types';

const removeTile = (hand: number[], tile: number) => {
  const index = hand.indexOf(tile);
  return index < 0 ? hand : [...hand.slice(0, index), ...hand.slice(index + 1)];
};

function tileCounts(tiles: number[]) {
  const counts = Array<number>(34).fill(0);
  for (const tile of tiles) if (tile < 34) counts[tile]++;
  return counts;
}

// Check competing uses of each tile, including incomplete runs and pairs.
function distance(hand: number[], open: number) {
  const counts = tileCounts(hand);
  let best = 8 - open * 2;
  if (!open) {
    const orphans = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
    const pairs = counts.filter((n) => n >= 2).length;
    best = Math.min(
      6 - pairs + Math.max(0, 7 - counts.filter(Boolean).length),
      13 -
        orphans.filter((tile) => counts[tile]).length -
        Number(orphans.some((tile) => counts[tile] >= 2)),
    );
  }
  function visit(tile: number, sets: number, pair: number, partial: number) {
    if (best === -1) return;
    while (tile < 34 && !counts[tile]) tile++;
    if (tile === 34) {
      best = Math.min(best, 8 - sets * 2 - pair - Math.min(partial, 4 - sets));
      return;
    }
    counts[tile]--;
    visit(tile, sets, pair, partial);
    if (sets < 4 && counts[tile] >= 2) {
      counts[tile] -= 2;
      visit(tile, sets + 1, pair, partial);
      counts[tile] += 2;
    }
    if (
      sets < 4 &&
      tile < 27 &&
      tile % 9 < 7 &&
      counts[tile + 1] &&
      counts[tile + 2]
    ) {
      counts[tile + 1]--;
      counts[tile + 2]--;
      visit(tile, sets + 1, pair, partial);
      counts[tile + 1]++;
      counts[tile + 2]++;
    }
    if (counts[tile]) {
      counts[tile]--;
      if (!pair) visit(tile, sets, 1, partial);
      if (partial < 4 - sets) visit(tile, sets, pair, partial + 1);
      counts[tile]++;
    }
    if (tile < 27 && partial < 4 - sets) {
      for (let gap = 1; gap <= 2 && (tile % 9) + gap < 9; gap++) {
        if (!counts[tile + gap]) continue;
        counts[tile + gap]--;
        visit(tile, sets, pair, partial + 1);
        counts[tile + gap]++;
      }
    }
    counts[tile]++;
  }
  visit(0, open, 0, 0);
  return best;
}

export function chooseMahjongMove(
  view: TableView,
  seat: number,
  level: BotLevel,
  rng: () => number,
): (Play & { revision: number }) | null {
  if (!view.actions.length) return null;
  const ready = view.actions.find(
    ({ type }) => type === 'win' || type === 'next',
  );
  if (ready) return { ...ready, revision: view.revision };

  const own = view.players[seat];
  const wind = (seat - view.dealer + 4) % 4;
  const visible = tileCounts([
    ...view.hand,
    ...view.players.flatMap((player) => [
      ...player.river,
      ...player.melds.flatMap(meldTiles),
    ]),
  ]);
  const openThreats = view.players.reduce(
    (sum, player, i) =>
      i === seat ? sum : sum + Math.max(0, player.melds.length - 1),
    0,
  );

  function value(hand: number[], melds: Meld[]) {
    const away = distance(hand, melds.length);
    const counts = tileCounts(hand);
    const tiles = [...hand, ...melds.flatMap(meldTiles)];
    const suits = [0, 1, 2].map(
      (suit) => tiles.filter((tile) => Math.floor(tile / 9) === suit).length,
    );
    const honours = tiles.filter((tile) => tile >= 27).length;
    const mainSuit = suits.indexOf(Math.max(...suits));
    const canFlush = melds.every(
      ({ tile }) => tile >= 27 || Math.floor(tile / 9) === mainSuit,
    );
    const valueSets = [27, 27 + wind, 31, 32, 33].reduce(
      (total, tile) =>
        total +
        (melds.some((m) => m.tile === tile && m.kind !== 'chow') ||
        counts[tile] >= 3
          ? 1
          : counts[tile] === 2
            ? 0.45
            : 0),
      0,
    );
    let outs = 0;
    if (away === 0) {
      for (let tile = 0; tile < 34; tile++) {
        const remaining = 4 - visible[tile];
        if (remaining <= 0) continue;
        const drawn = [...hand, tile];
        const ctx = {
          wind,
          flowers: own.flowers,
          winningTile: tile,
          last: false,
        } as const;
        if (
          (scoreHand(drawn, melds, { ...ctx, source: 'discard' })?.faan ?? 0) >=
          3
        )
          outs += remaining;
        else if (
          (scoreHand(drawn, melds, { ...ctx, source: 'draw' })?.faan ?? 0) >= 3
        )
          outs += remaining * 0.4;
      }
    }
    const closed = melds.every((m) => m.concealed);
    return (
      -away * 12 +
      Math.min(outs, 24) * 0.6 -
      (away === 0 && outs === 0 ? 10 : 0) +
      valueSets * 1.8 +
      (canFlush
        ? Math.max(0, suits[mainSuit] + honours - tiles.length * 0.64) * 1.5
        : 0) +
      (closed ? 2 : 0) +
      (melds.every((m) => m.kind !== 'chow')
        ? counts.filter((n) => n > 1).length * 0.35
        : 0)
    );
  }

  function risk(tile: number) {
    if (level === 'easy') return 0;
    const middle = tile < 27 && tile % 9 > 1 && tile % 9 < 7 ? 1.3 : 0;
    return (
      (Math.max(0, 4 - visible[tile]) + middle) *
      Math.min(2.5, openThreats * 0.5 + (view.wall < 22 ? 0.9 : 0)) *
      (level === 'hard' ? 1 : 0.45)
    );
  }

  function evaluate(action: Play) {
    if (action.type === 'discard')
      return (
        value(removeTile(view.hand, action.tile), own.melds) - risk(action.tile)
      );
    if (action.type === 'pass') return value(view.hand, own.melds) + 1.8;
    if (action.type === 'add') {
      const added = action.tile;
      return (
        value(
          removeTile(view.hand, added),
          own.melds.map((m) =>
            m.tile === added && m.kind === 'pong' ? { ...m, kind: 'kong' } : m,
          ),
        ) -
        risk(added) * 0.5 +
        0.5
      );
    }
    if (
      action.type !== 'chow' &&
      action.type !== 'pong' &&
      action.type !== 'kong'
    )
      return -Infinity;
    const tile = 'tile' in action ? action.tile : view.offer?.tile;
    if (tile === undefined) return -Infinity;
    const meld: Meld = { kind: action.type, tile, concealed: !view.offer };
    const used = view.offer
      ? removeTile(meldTiles(meld), view.offer.tile)
      : meldTiles(meld);
    const rest = used.reduce(removeTile, view.hand);
    const melds = [...own.melds, meld];
    if (action.type === 'kong') return value(rest, melds) + 1;
    const discardValues = [...new Set(rest)].map(
      (tile) => value(removeTile(rest, tile), melds) - risk(tile),
    );
    return Math.max(...discardValues) - (action.type === 'chow' ? 2 : 0.5);
  }

  const variability = { easy: 5, medium: 1.8, hard: 0.6 }[level];
  const best = view.actions
    .map((action) => ({
      action,
      score: evaluate(action) + rng() * variability,
    }))
    .sort((a, b) => b.score - a.score)[0];
  return { ...best.action, revision: view.revision };
}
