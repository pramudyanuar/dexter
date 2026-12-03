import type { MonkeyConfig, Role } from '@/features/games/logic/monkeys-config';
import { ROLES } from '@/features/games/logic/monkeys-config';
import {
  generate,
  operate,
  type Puzzle,
} from '@/features/games/monkeys-workshop/puzzles';
import {
  ACK,
  ASSIST,
  type Family,
  FAMILY_IDS,
  MISSIONS,
  QUERY,
  type Signal,
  SIGNS,
  type WorkshopOptions,
} from '@/features/games/monkeys-workshop/shared';
import { cryptoRng } from '@/features/rooms/rng';
import { RoomError } from '@/features/rooms/types';

import { shuffle } from './catalog';

export const WORKSHOP_GRACE = 30_000;
const START_DELAY = 3_000;
type Phase =
  'briefing' | 'countdown' | 'playing' | 'won' | 'lost' | 'abandoned';
type Cause = 'time' | 'strikes' | 'disconnected' | null;

export interface WorkshopState {
  version: 2;
  settings: WorkshopOptions;
  mode: MonkeyConfig['mode'];
  roles: Role[];
  phase: Phase;
  cause: Cause;
  ready: boolean[];
  training: number;
  rematch: boolean[];
  round: string;
  wave: number;
  revision: number;
  startsAt: number;
  endsAt: number;
  finishedAt: number;
  pausedAt: number | null;
  usedGrace: number;
  maintenanceDue: number;
  maintenanceWarned: boolean;
  strikes: number;
  strikeLimit: number;
  puzzles: Puzzle[];
  signals: Signal[];
  sentAt: number[];
  actionIds: string[];
  event: {
    seq: number;
    module: number;
    type: 'touch' | 'strike' | 'solved';
  } | null;
}

const fail = (message: string, status = 400): never => {
  throw new RoomError(message, status);
};
export const workshopOver = (s: WorkshopState) =>
  s.phase === 'won' || s.phase === 'lost' || s.phase === 'abandoned';

function choose(pool: Family[], count: number, rng: () => number) {
  let selected: Family[] = [];
  while (selected.length < count)
    selected = selected.concat(shuffle(pool, rng));
  return selected.slice(0, count);
}

function makeCase(
  mode: WorkshopState['mode'],
  settings: WorkshopOptions,
  wave: number,
  rng: () => number,
) {
  const mission = MISSIONS[settings.mission - 1];
  const endless = mode === 'endless';
  const campaign = mode === 'campaign';
  const kinds = campaign
    ? mission.kinds
    : endless
      ? choose(FAMILY_IDS, Math.min(6, 2 + Math.floor(wave / 2)), rng)
      : mode === 'practice'
        ? MISSIONS[0].kinds
        : choose(settings.kinds, settings.count, rng);
  const difficulty = campaign
    ? Math.min(3, Math.ceil(settings.mission / 4))
    : endless
      ? Math.min(3, 1 + Math.floor(wave / 2))
      : settings.difficulty;
  return {
    puzzles: kinds.map((kind, id) => generate(kind, id, difficulty, rng)),
    seconds: campaign ? mission.seconds : settings.seconds,
    strikeLimit: campaign ? mission.strikes : settings.strikes,
  };
}

export function beginWorkshop(
  players: number,
  config: MonkeyConfig,
  settings: WorkshopOptions,
  rng = cryptoRng(),
  now = Date.now(),
  wave = 0,
  roles?: Role[],
): WorkshopState {
  if (players !== 3) fail('The workshop requires exactly three players.', 409);
  const { puzzles, strikeLimit } = makeCase(config.mode, settings, wave, rng);
  return {
    version: 2,
    settings,
    mode: config.mode,
    roles:
      roles ?? (config.roles === 'host' ? config.assign : shuffle(ROLES, rng)),
    phase: 'briefing',
    cause: null,
    ready: [false, false, false],
    training: 0,
    rematch: [false, false, false],
    round: [
      now,
      wave,
      ...Array.from({ length: 4 }, () =>
        Math.floor(rng() * 2 ** 32).toString(36),
      ),
    ].join('-'),
    wave,
    revision: 0,
    startsAt: 0,
    endsAt: 0,
    finishedAt: 0,
    pausedAt: null,
    usedGrace: 0,
    maintenanceDue: 0,
    maintenanceWarned: false,
    strikes: 0,
    strikeLimit,
    puzzles,
    signals: [],
    sentAt: [-1, -1, -1],
    actionIds: [],
    event: null,
  };
}

export function restartWorkshop(
  s: WorkshopState,
  players: number,
  config: MonkeyConfig,
  rng?: () => number,
  now?: number,
) {
  const mission =
    s.phase === 'won' && s.mode === 'campaign'
      ? Math.min(MISSIONS.length, s.settings.mission + 1)
      : s.settings.mission;
  const wave = s.phase === 'won' && s.mode === 'endless' ? s.wave + 1 : 0;
  return beginWorkshop(
    players,
    config,
    { ...s.settings, mission },
    rng,
    now,
    wave,
    s.settings.rotate ? [...s.roles.slice(1), s.roles[0]] : s.roles,
  );
}

export function workshopVoice(s: WorkshopState, seat: number) {
  if (s.settings.assist || workshopOver(s)) return null;
  const role = s.roles[seat];
  if (role === 'deaf')
    return { peer: s.roles.indexOf('blind'), dir: 'send' as const };
  if (role === 'blind')
    return { peer: s.roles.indexOf('deaf'), dir: 'receive' as const };
  return null;
}

export function tickWorkshop(
  s: WorkshopState,
  now: number,
  away: number[],
): WorkshopState | null {
  if (workshopOver(s)) return null;
  if (
    s.phase === 'playing' &&
    s.pausedAt === null &&
    s.mode !== 'practice' &&
    now >= s.endsAt
  )
    return { ...s, phase: 'lost', cause: 'time', finishedAt: s.endsAt };
  if (away.length || s.pausedAt !== null) {
    const elapsed = s.pausedAt === null ? 0 : now - s.pausedAt;
    if (s.usedGrace + elapsed >= WORKSHOP_GRACE)
      return {
        ...s,
        phase: 'abandoned',
        cause: 'disconnected',
        finishedAt: now,
        pausedAt: null,
      };
    if (away.length)
      return s.pausedAt === null ? { ...s, pausedAt: now } : null;
    return {
      ...s,
      pausedAt: null,
      usedGrace: s.usedGrace + elapsed,
      startsAt: s.startsAt + elapsed,
      endsAt: s.endsAt + elapsed,
      maintenanceDue: s.maintenanceDue ? s.maintenanceDue + elapsed : 0,
    };
  }
  if (s.phase === 'playing' && s.maintenanceDue && now >= s.maintenanceDue) {
    const strikes = s.strikes + 1;
    return strikes >= s.strikeLimit
      ? { ...s, strikes, phase: 'lost', cause: 'strikes', finishedAt: now }
      : {
          ...s,
          strikes,
          maintenanceDue: now + 45_000,
          maintenanceWarned: false,
        };
  }
  if (
    s.phase === 'playing' &&
    s.maintenanceDue &&
    !s.maintenanceWarned &&
    now >= s.maintenanceDue - 12_000
  )
    return { ...s, maintenanceWarned: true };
  if (s.phase === 'countdown' && now >= s.startsAt)
    return now >= s.endsAt && s.mode !== 'practice'
      ? { ...s, phase: 'lost', cause: 'time', finishedAt: s.endsAt }
      : { ...s, phase: 'playing' };
  return null;
}

export function moveWorkshop(
  s: WorkshopState,
  seat: number,
  input: unknown,
  now: number,
): WorkshopState {
  if (!input || typeof input !== 'object')
    return fail('Invalid workshop action.');
  const move = input as Record<string, unknown>;
  const role = s.roles[seat];
  if (!role) return fail('Only seated players can interact.', 403);
  if (move.round !== s.round)
    return fail(
      'This action belongs to a different round. Refresh your view.',
      409,
    );
  if (move.t === 'leave-case' && !workshopOver(s))
    return {
      ...s,
      phase: 'abandoned',
      cause: 'disconnected',
      finishedAt: now,
      pausedAt: null,
    };
  if (s.pausedAt !== null)
    return fail('Waiting for a teammate to reconnect.', 409);
  if (s.phase === 'briefing' && move.t === 'training') {
    const step = s.training;
    if (
      move.step !== step ||
      role !== (['deaf', 'mute', 'deaf', 'blind', 'blind'] as const)[step]
    )
      return fail('Wait for your teammate to complete their step.', 409);
    if ((step === 3 && move.index !== 1) || (step === 4 && move.index !== 0))
      return fail('Try the other position.');
    return { ...s, training: step + 1 };
  }
  if (s.phase === 'briefing' && move.t === 'ready') {
    if (s.training !== 5)
      return fail('Finish the practice exchange first.', 409);
    if (s.ready[seat]) return s;
    if (!s.settings.assist && role !== 'mute' && move.audioReady !== true)
      return fail('Test voice before starting strict mode.');
    const ready = s.ready.map((v, i) => v || i === seat);
    if (!ready.every(Boolean)) return { ...s, ready };
    const seconds =
      s.mode === 'campaign'
        ? MISSIONS[s.settings.mission - 1].seconds
        : s.settings.seconds;
    return {
      ...s,
      ready,
      phase: 'countdown',
      startsAt: now + START_DELAY,
      maintenanceDue:
        s.settings.maintenance && !s.settings.assist && s.mode !== 'practice'
          ? now + START_DELAY + 45_000
          : 0,
      endsAt: now + START_DELAY + seconds * 1000,
    };
  }
  const id = move.id;
  if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id))
    return fail('Missing or invalid action ID.');
  const key = seat + ':' + id;
  if (s.actionIds.includes(key)) return s;
  if (s.phase !== 'playing' || (s.mode !== 'practice' && now >= s.endsAt))
    return fail('The case is not active.', 409);
  if (move.t === 'maintenance') {
    if (role !== 'blind' || !s.maintenanceDue)
      return fail('This control is unavailable.', 403);
    if (s.maintenanceDue - now > 12_000) return s;
    return {
      ...s,
      maintenanceDue: now + 45_000,
      maintenanceWarned: false,
      actionIds: [...s.actionIds, key].slice(-64),
    };
  }
  const panelId = move.module;
  if (
    typeof panelId !== 'number' ||
    !Number.isInteger(panelId) ||
    !s.puzzles[panelId]
  )
    return fail('Unknown panel.');

  if (move.t === 'signal') {
    const to = role === 'mute' || role === 'blind' ? 'deaf' : move.to;
    if (move.to !== undefined && move.to !== to)
      return fail('This recipient is unavailable to your role.', 403);
    const allowed: readonly string[] =
      role === 'mute'
        ? SIGNS
        : role === 'blind'
          ? ACK
          : to === 'mute'
            ? QUERY
            : to === 'blind' && s.settings.assist
              ? ASSIST
              : [];
    if (
      typeof move.sign !== 'string' ||
      !allowed.includes(move.sign) ||
      (to !== 'blind' && to !== 'deaf' && to !== 'mute')
    )
      return fail('This signal is unavailable to your role.', 403);
    if (s.sentAt[seat] >= 0 && now - s.sentAt[seat] < 150)
      return fail('Wait before sending the next signal.', 429);
    return {
      ...s,
      actionIds: [...s.actionIds, key].slice(-64),
      sentAt: s.sentAt.map((v, i) => (i === seat ? now : v)),
      signals: [
        ...s.signals,
        {
          seq: (s.signals.at(-1)?.seq ?? 0) + 1,
          from: role,
          to: to as Role,
          sign: move.sign,
          module: panelId,
        },
      ].slice(-32),
    };
  }
  if (move.t !== 'panel' || role !== 'blind')
    return fail('Only Hands may operate the case.', 403);
  if (move.revision !== s.revision)
    return fail('The case changed. Check the panel and try again.', 409);
  const puzzle = s.puzzles[panelId];
  const result = operate(puzzle, move.action, move.index, move.value);
  if (!result) return fail('That control cannot be used now.');
  const puzzles = s.puzzles.map((p, index) =>
    index === panelId ? { ...p, panel: result.panel } : p,
  );
  const strikes = s.strikes + Number(!!result.strike && s.mode !== 'practice');
  const lost = strikes >= s.strikeLimit;
  const won = puzzles.every((p) => p.panel.solved);
  return {
    ...s,
    puzzles,
    revision: s.revision + 1,
    actionIds: [...s.actionIds, key].slice(-64),
    strikes,
    event: {
      seq: s.revision + 1,
      module: panelId,
      type: result.strike ? 'strike' : result.panel.solved ? 'solved' : 'touch',
    },
    phase: lost ? 'lost' : won ? 'won' : 'playing',
    cause: lost ? 'strikes' : null,
    finishedAt: lost || won ? now : 0,
  };
}

export function viewWorkshop(
  s: WorkshopState,
  seat: number | null,
  now: number,
) {
  const role = seat === null ? null : s.roles[seat];
  const over = workshopOver(s);
  const readTime = role === 'deaf' || over;
  return {
    version: 2 as const,
    role,
    roles: s.roles,
    phase: s.phase,
    cause: s.cause,
    assist: s.settings.assist,
    mode: s.mode,
    mission: s.settings.mission,
    wave: s.wave,
    round: s.round,
    revision: s.revision,
    ready: s.ready,
    training: s.training,
    rematch: s.rematch,
    maintenance: s.maintenanceDue > 0,
    maintenanceWarning:
      role === 'deaf' && s.phase === 'playing' && s.maintenanceWarned,
    strikes: s.strikes,
    strikeLimit: s.strikeLimit,
    paused: s.pausedAt !== null,
    countdown:
      s.phase === 'countdown'
        ? Math.max(0, s.startsAt - (s.pausedAt ?? now))
        : 0,
    remaining:
      readTime && s.phase !== 'briefing' && s.mode !== 'practice'
        ? Math.max(0, s.endsAt - (s.finishedAt || (s.pausedAt ?? now)))
        : null,
    layout:
      role || over
        ? s.puzzles.map(
            ({ panel: { id, family, solved, control, size, limit } }) => ({
              id,
              family,
              solved,
              control,
              size,
              limit,
            }),
          )
        : [],
    panels:
      role === 'blind' && !over ? s.puzzles.map((p) => p.panel) : undefined,
    clues: role === 'deaf' && !over ? s.puzzles.map((p) => p.clue) : undefined,
    manual:
      role === 'mute' && !over ? s.puzzles.map((p) => p.rules) : undefined,
    signals: s.signals.filter((sig) => sig.to === role || sig.from === role),
    event: role ? s.event : null,
    voice: seat === null ? null : workshopVoice(s, seat),
  };
}

export type WorkshopView = ReturnType<typeof viewWorkshop>;
