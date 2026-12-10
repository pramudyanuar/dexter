import type { ChessState } from '@/features/games/logic/chess';
import { chooseMahjongMove } from '@/features/games/logic/hk-mahjong/bot';
import {
  type TableState,
  tableView,
} from '@/features/games/logic/hk-mahjong/game';
import { chooseChessMove } from '@/features/rooms/chess-bot';
import { applyBotMove } from '@/features/rooms/engine';
import { cryptoRng } from '@/features/rooms/rng';
import type { RoomStore } from '@/features/rooms/store';
import type { Room } from '@/features/rooms/types';

const chessJobs = new Map<string, Promise<Room | null>>();

export async function advanceBot(
  store: RoomStore,
  room: Room,
  now = Date.now(),
) {
  if (room.status !== 'playing' || !room.bots?.some(Boolean)) return room;
  const rng = cryptoRng();
  const ready = (seat: number, urgent = false) => {
    const bot = room.bots?.[seat];
    if (!bot || room.out?.[seat]) return false;
    const start = Math.max(bot.since, room.stamp ?? room.createdAt);
    const delay = 650 + (start % 900);
    return urgent || now - start >= delay;
  };
  async function commit(seat: number, move: unknown, at: number) {
    if (move == null) return room;
    const next = applyBotMove(room, seat, move, rng, at);
    if (next === room || (await store.saveIf(next, room.version))) return next;
    return store.get(room.code);
  }

  if (room.game === 'mahjong-hk') {
    const state = room.state as TableState;
    for (let seat = 0; seat < room.bots.length; seat++) {
      if (!ready(seat, Boolean(state.offer && state.offer.until - now < 1_500)))
        continue;
      const view = tableView(state, seat);
      const move = chooseMahjongMove(view, seat, room.bots[seat]!.level, rng);
      if (move) return commit(seat, move, Date.now());
    }
    return room;
  }
  if (room.game !== 'chess') return room;
  const state = room.state as ChessState;
  const seat = state.turn;
  const urgent =
    state.clock &&
    state.clock.remaining[seat] - (now - state.clock.startedAt) < 2_000;
  if (!ready(seat, urgent)) return room;

  // Polls in this instance share a search. The room version arbitrates across instances.
  const key = [room.code, room.createdAt, room.version].join(':');
  const existing = chessJobs.get(key);
  if (existing) return existing;
  if (chessJobs.size >= 4) return room;
  const job = chooseChessMove(state, room.bots[seat]!.level)
    .then((move) => commit(seat, move, Date.now()))
    .finally(() => chessJobs.delete(key));
  chessJobs.set(key, job);
  return job;
}
