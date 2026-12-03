import {
  monkeysGame,
  type MonkeyState,
  sanitizeMonkeys,
} from '@/features/games/logic/monkeys';
import {
  beginWorkshop,
  moveWorkshop,
  restartWorkshop,
  tickWorkshop,
  viewWorkshop,
  WORKSHOP_GRACE,
  workshopOver,
  type WorkshopState,
  workshopVoice,
} from '@/features/games/monkeys-workshop/game';
import { workshopOptions } from '@/features/games/monkeys-workshop/shared';
import type { GameDef } from '@/features/rooms/game';

type State = WorkshopState | MonkeyState;
const enabledWorkshop = (raw: unknown) =>
  process.env.MONKEYS_WORKSHOP === 'off' ? null : workshopOptions(raw);
const isWorkshop = (state: State | null): state is WorkshopState =>
  state !== null && 'version' in state && state.version === 2;

export const monkeysRoom: GameDef<State> = {
  ...monkeysGame,
  get defaultOptions() {
    return { ...sanitizeMonkeys(undefined), workshop: enabledWorkshop({}) };
  },
  sanitizeOptions(raw) {
    const options = sanitizeMonkeys(raw);
    const settings =
      typeof raw === 'object' && raw !== null && 'workshop' in raw
        ? enabledWorkshop(raw.workshop)
        : null;
    return { ...options, workshop: settings };
  },
  start(players, rng, raw, now) {
    const settings =
      typeof raw === 'object' && raw !== null && 'workshop' in raw
        ? enabledWorkshop(raw.workshop)
        : null;
    return settings
      ? beginWorkshop(players, sanitizeMonkeys(raw), settings, rng, now)
      : monkeysGame.start(players, rng, raw, now);
  },
  restart(state, players, rng, raw, now) {
    return isWorkshop(state)
      ? restartWorkshop(state, players, sanitizeMonkeys(raw), rng, now)
      : monkeysGame.restart(state, players, rng, raw, now);
  },
  tick(state, now, rng, away = []) {
    return isWorkshop(state)
      ? tickWorkshop(state, now, away)
      : (monkeysGame.tick?.(state, now, rng, away) ?? null);
  },
  move(state, seat, input, rng, ctx) {
    return isWorkshop(state)
      ? moveWorkshop(state, seat, input, ctx?.now ?? Date.now())
      : monkeysGame.move(state, seat, input, rng, ctx);
  },
  view(state, seat, ctx) {
    return isWorkshop(state)
      ? viewWorkshop(state, seat, ctx?.now ?? Date.now())
      : monkeysGame.view(state, seat, ctx);
  },
  isOver(state) {
    return isWorkshop(state) ? workshopOver(state) : monkeysGame.isOver(state);
  },
  eliminate(state, seat, rng, now) {
    if (!isWorkshop(state))
      return monkeysGame.eliminate?.(state, seat, rng, now) ?? state;
    return workshopOver(state)
      ? state
      : {
          ...state,
          phase: 'abandoned',
          cause: 'disconnected',
          finishedAt: now ?? Date.now(),
        };
  },
  voice(state, seat) {
    return isWorkshop(state)
      ? workshopVoice(state, seat)
      : (monkeysGame.voice?.(state, seat) ?? null);
  },
  chat(state, seat) {
    return isWorkshop(state)
      ? { send: null, read: [] }
      : (monkeysGame.chat?.(state, seat) ?? { send: null, read: [] });
  },
  reconnectGraceMs(state) {
    return isWorkshop(state) ? WORKSHOP_GRACE : undefined;
  },
  rematchVote(state, seat) {
    if (!isWorkshop(state)) return { state, unanimous: true };
    const rematch = state.rematch.map((v, i) => v || i === seat);
    return { state: { ...state, rematch }, unanimous: rematch.every(Boolean) };
  },
};
