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
  AUTHORED_FAMILIES,
  EMOTES,
  type Family,
  HAZARD_FAMILIES,
  MISSIONS,
  QUERY,
  type Signal,
  SIGNS,
  type WorkshopOptions,
} from '@/features/games/monkeys-workshop/shared';
import { cryptoRng } from '@/features/rooms/rng';
import { RoomError } from '@/features/rooms/types';

import { shuffle } from './catalog';
import {
  hazardDeadline,
  hazardLevel,
  maintainHazard,
  viewHazard,
} from './chaos';

export const WORKSHOP_GRACE = 30_000;
const START_DELAY = 3_000;
type Phase =
  'briefing' | 'countdown' | 'playing' | 'won' | 'lost' | 'abandoned';
type Cause = 'time' | 'strikes' | 'hazard' | 'disconnected' | null;

export interface WorkshopState {
  version: 2;
  settings: WorkshopOptions;
  mode: MonkeyConfig['mode'];
  roles: Role[];
  phase: Phase;
  cause: Cause;
  ready: boolean[];
  lobbyStarted?: boolean;
  training: number;
  rematch: boolean[];
  round: string;
  match?: string;
  roleEpoch?: number;
  swapAt?: number;
  swapStep?: 1 | 2;
  wave: number;
  timeCarry?: number;
  revision: number;
  startsAt: number;
  endsAt: number;
  finishedAt: number;
  pausedAt: number | null;
  usedGrace: number;
  maintenanceDue: number;
  maintenanceWarned: boolean;
  disruption?: 'lamp' | 'radio';
  reconnectSince?: number;
  strikes: number;
  strikeLimit: number;
  hazardSample?: number;
  puzzles: Puzzle[];
  signals: Signal[];
  activeEmotes?: Signal[];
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

function choose(pool: readonly Family[], count: number, rng: () => number) {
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
  const hazardCount = endless ? Math.min(2, Math.floor(wave / 3)) : 0;
  const hazards = campaign
    ? mission.hazards
    : endless
      ? shuffle(HAZARD_FAMILIES, rng).slice(0, hazardCount)
      : mode === 'custom'
        ? (settings.hazards ?? [])
        : [];
  const pools =
    mission.map === 'plane'
      ? ({
          E: ['M32', 'M31', 'M36'],
          M: ['M34', 'M35', 'M37'],
        } as const)
      : ({
          E: ['M28', 'M30', 'M32', 'M31'],
          M: ['M33', 'M29', 'M39'],
        } as const);
  const used = new Set<Family>();
  const kinds: Family[] = campaign
    ? mission.kinds.map((slot) => {
        const eligible =
          slot === 'H'
            ? (['M40', 'M42', 'M41', 'M38'] as const)
            : slot === 'M' || slot === 'E'
              ? pools[slot]
              : [slot];
        const fresh = eligible.filter((family) => !used.has(family));
        const family = choose(fresh.length ? fresh : eligible, 1, rng)[0];
        used.add(family);
        return family;
      })
    : endless
      ? choose(
          AUTHORED_FAMILIES,
          Math.min(6 - hazardCount, 2 + Math.floor(wave / 2)),
          rng,
        )
      : mode === 'practice'
        ? ['M28', 'M29', 'M30']
        : choose(
            settings.kinds,
            Math.min(6 - hazards.length, settings.count),
            rng,
          );
  const difficulty = campaign
    ? Math.min(3, Math.ceil(settings.mission / 4))
    : endless
      ? Math.min(3, 1 + Math.floor(wave / 2))
      : settings.difficulty;
  return {
    puzzles: [...kinds, ...hazards].map((kind, id) =>
      generate(kind, id, difficulty, rng),
    ),
    strikeLimit: campaign ? mission.strikes : endless ? 3 : settings.strikes,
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
  const round = [
    now,
    wave,
    ...Array.from({ length: 4 }, () =>
      Math.floor(rng() * 2 ** 32).toString(36),
    ),
  ].join('-');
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
    round,
    match: round,
    roleEpoch: 0,
    // V8 leaves swap timing open. Each enabled Custom case schedules one.
    swapAt:
      config.mode === 'custom' && settings.roleSwap
        ? Math.round(settings.seconds * 1000 * (0.4 + rng() * 0.2))
        : undefined,
    swapStep:
      config.mode === 'custom' && settings.roleSwap
        ? rng() < 0.5
          ? 1
          : 2
        : undefined,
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
  const next = beginWorkshop(
    players,
    config,
    { ...s.settings, mission },
    rng,
    now,
    wave,
    s.settings.rotate ? [...s.roles.slice(1), s.roles[0]] : s.roles,
  );
  const nextCase =
    wave > 0
      ? { ...next, timeCarry: Math.max(0, s.endsAt - s.finishedAt) }
      : next;
  return s.lobbyStarted
    ? armWorkshop({ ...nextCase, lobbyStarted: true }, now ?? Date.now())
    : nextCase;
}

export function armWorkshop(s: WorkshopState, now: number): WorkshopState {
  const seconds =
    s.mode === 'campaign'
      ? MISSIONS[s.settings.mission - 1].seconds
      : s.mode === 'endless'
        ? 150
        : s.settings.seconds;
  return {
    ...s,
    ready: [true, true, true],
    phase: 'countdown',
    startsAt: now + START_DELAY,
    maintenanceDue:
      s.settings.maintenance && !s.settings.assist && s.mode !== 'practice'
        ? now +
          START_DELAY +
          (s.lobbyStarted && s.settings.mission >= 16 ? 38_000 : 45_000)
        : 0,
    endsAt: now + START_DELAY + (s.timeCarry ?? seconds * 1000),
  };
}

function workshopCalls(s: WorkshopState, seat: number) {
  if (s.settings.assist || workshopOver(s)) return [];
  const role = s.roles[seat];
  const peer = (name: Role, dir: 'send' | 'receive') => ({
    peer: s.roles.indexOf(name),
    dir,
  });
  if (role === 'deaf') return [peer('blind', 'send'), peer('mute', 'send')];
  if (role === 'blind') return [peer('deaf', 'receive'), peer('mute', 'send')];
  return role === 'mute'
    ? [peer('deaf', 'receive'), peer('blind', 'receive')]
    : [];
}

export function workshopVoice(
  s: WorkshopState,
  seat: number,
  recipient?: number,
) {
  const calls = workshopCalls(s, seat);
  if (recipient !== undefined)
    return calls.find((call) => call.peer === recipient) ?? null;
  return s.roles[seat] === 'mute' ? null : (calls[0] ?? null);
}

export function tickWorkshop(
  s: WorkshopState,
  now: number,
  away: number[],
): WorkshopState | null {
  if (workshopOver(s)) return null;
  const initial = s;
  if (
    s.activeEmotes?.some(({ from }) => away.includes(s.roles.indexOf(from)))
  ) {
    s = {
      ...s,
      activeEmotes: s.activeEmotes.filter(
        ({ from }) => !away.includes(s.roles.indexOf(from)),
      ),
    };
  }
  const lost = workshopTimeout(s, now);
  if (lost) return lost;
  if (s.lobbyStarted) {
    if (away.length && s.reconnectSince === undefined)
      return { ...s, reconnectSince: now };
    if (
      away.length &&
      s.reconnectSince !== undefined &&
      now >= s.reconnectSince + WORKSHOP_GRACE
    )
      return {
        ...s,
        phase: 'abandoned',
        cause: 'disconnected',
        finishedAt: now,
      };
    if (!away.length && s.reconnectSince !== undefined)
      return { ...s, reconnectSince: undefined };
  }
  if (!s.lobbyStarted && (away.length || s.pausedAt !== null)) {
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
  if (
    s.lobbyStarted &&
    s.phase === 'playing' &&
    s.maintenanceDue &&
    now >= s.maintenanceDue
  ) {
    const later = s.settings.mission >= 16;
    if (s.maintenanceWarned) {
      return {
        ...s,
        maintenanceDue: now + (later ? 38_000 : 45_000),
        maintenanceWarned: false,
      };
    }
    return {
      ...s,
      disruption: s.disruption === 'lamp' ? 'radio' : 'lamp',
      maintenanceDue: now + (later ? 15_000 : 10_000),
      maintenanceWarned: true,
    };
  }
  if (
    !s.lobbyStarted &&
    s.phase === 'playing' &&
    s.maintenanceDue &&
    now >= s.maintenanceDue
  ) {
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
    !s.lobbyStarted &&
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
  if (
    s.phase === 'playing' &&
    s.swapAt !== undefined &&
    s.swapStep &&
    now >= s.startsAt + s.swapAt
  ) {
    const roleEpoch = (s.roleEpoch ?? 0) + 1;
    const step = s.swapStep;
    return {
      ...s,
      roles: [...s.roles.slice(step), ...s.roles.slice(0, step)],
      round: s.round + '-swap-' + roleEpoch,
      roleEpoch,
      swapAt: undefined,
      revision: s.revision + 1,
      signals: [],
      activeEmotes: [],
      sentAt: [-1, -1, -1],
      event: null,
    };
  }
  const sample = Math.floor((now - s.startsAt) / 1000);
  if (
    s.phase === 'playing' &&
    s.puzzles.some((p) => p.hazard) &&
    sample !== s.hazardSample
  )
    return { ...s, hazardSample: sample };
  return s === initial ? null : s;
}

function workshopTimeout(s: WorkshopState, now: number): WorkshopState | null {
  if (s.phase !== 'playing' || s.pausedAt !== null || s.mode === 'practice')
    return null;
  const hazardEnd = s.startsAt + Math.min(...s.puzzles.map(hazardDeadline));
  const finishedAt = Math.min(s.endsAt, hazardEnd);
  return now >= finishedAt
    ? {
        ...s,
        phase: 'lost',
        cause: hazardEnd < s.endsAt ? 'hazard' : 'time',
        finishedAt,
      }
    : null;
}

export function moveWorkshop(
  s: WorkshopState,
  seat: number,
  input: unknown,
  now: number,
  rng = cryptoRng(),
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
    if (s.ready[seat]) return s;
    const ready = s.ready.map((v, i) => v || i === seat);
    if (!ready.every(Boolean)) return { ...s, ready };
    return armWorkshop(s, now);
  }
  const id = move.id;
  if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id))
    return fail('Missing or invalid action ID.');
  const key = seat + ':' + id;
  if (s.actionIds.includes(key)) return s;
  const expired = workshopTimeout(s, now);
  if (expired) return expired;
  if (s.phase !== 'playing' || (s.mode !== 'practice' && now >= s.endsAt))
    return fail('The case is not active.', 409);
  if (move.t === 'maintenance') {
    if (role !== 'blind' || !s.maintenanceDue)
      return fail('This control is unavailable.', 403);
    if (s.lobbyStarted ? !s.maintenanceWarned : s.maintenanceDue - now > 12_000)
      return s;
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
    if (!s.settings.assist) return fail('Use an in-world emote.', 403);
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
  if (move.t === 'emote') {
    const sign = move.sign;
    if (sign !== null && (typeof sign !== 'string' || !EMOTES.includes(sign)))
      return fail('Unknown emote.');
    const activeEmotes = (s.activeEmotes ?? []).filter(
      ({ from }) => from !== role,
    );
    if (sign !== null) {
      activeEmotes.push({
        seq: now,
        from: role,
        to: role === 'deaf' ? 'mute' : 'deaf',
        sign,
        module: panelId,
        startedAt: now,
      });
    }
    return {
      ...s,
      actionIds: [...s.actionIds, key].slice(-64),
      activeEmotes,
    };
  }
  if (move.t !== 'panel' || role !== 'blind')
    return fail('Only Hands may operate the case.', 403);
  if (move.revision !== s.revision)
    return fail('The case changed. Check the panel and try again.', 409);
  const puzzle = s.puzzles[panelId];
  const hazard = puzzle.hazard
    ? maintainHazard(
        puzzle,
        now - s.startsAt,
        move.action,
        move.index,
        move.value,
      )
    : null;
  const result = hazard
    ? { panel: hazard.panel, strike: false }
    : puzzle.hazard
      ? null
      : operate(puzzle, move.action, move.index, move.value);
  if (!result) return fail('That control cannot be used now.');
  const puzzles = s.puzzles.map((p, index) =>
    index === panelId ? (hazard ?? { ...p, panel: result.panel }) : p,
  );
  const strikes = s.strikes + Number(!!result.strike && s.mode !== 'practice');
  const hazardFailed =
    hazard !== null && hazardDeadline(hazard) <= now - s.startsAt;
  const lost = hazardFailed || strikes >= s.strikeLimit;
  const won = puzzles.every((p) => p.hazard || p.panel.solved);
  const endsAt =
    s.mode === 'endless' && result.panel.solved && !puzzle.panel.solved
      ? s.endsAt + [25_000, 40_000, 55_000][Math.min(2, Math.floor(s.wave / 2))]
      : s.endsAt;
  if (won && !lost && s.mode === 'endless') {
    const wave = s.wave + 1;
    const next = makeCase(s.mode, s.settings, wave, rng);
    return {
      ...s,
      ...next,
      round: (s.match ?? s.round) + '-wave-' + wave,
      wave,
      phase: 'countdown',
      startsAt: now + START_DELAY,
      endsAt,
      strikes: 0,
      signals: [],
      activeEmotes: [],
      sentAt: [-1, -1, -1],
      actionIds: [],
      event: null,
      hazardSample: undefined,
      maintenanceDue: s.maintenanceDue ? now + START_DELAY + 45_000 : 0,
      maintenanceWarned: false,
      revision: s.revision + 1,
    };
  }
  return {
    ...s,
    puzzles,
    revision: s.revision + 1,
    actionIds: [...s.actionIds, key].slice(-64),
    strikes,
    endsAt,
    event: {
      seq: s.revision + 1,
      module: panelId,
      type: result.strike ? 'strike' : result.panel.solved ? 'solved' : 'touch',
    },
    phase: lost ? 'lost' : won ? 'won' : 'playing',
    cause: hazardFailed ? 'hazard' : lost ? 'strikes' : null,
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
  const readTime = role === 'deaf' || (role !== null && over);
  const readStrikes = readTime || (role !== null && s.settings.assist);
  return {
    version: 2 as const,
    role,
    roles: s.roles,
    phase: s.phase,
    cause: s.cause,
    assist: s.settings.assist,
    mode: s.mode,
    cabin:
      s.mode === 'campaign'
        ? MISSIONS[s.settings.mission - 1].map
        : (s.settings.cabin ?? 'minivan'),
    mission: s.settings.mission,
    wave: s.wave,
    round: s.round,
    match: s.match ?? s.round,
    roleEpoch: s.roleEpoch ?? 0,
    revision: s.revision,
    ready: s.ready,
    training: s.training,
    rematch: s.rematch,
    maintenance: s.maintenanceDue > 0,
    maintenanceWarning:
      role === 'deaf' && s.phase === 'playing' && s.maintenanceWarned,
    powerInterrupted:
      role !== null &&
      role !== 'blind' &&
      s.phase === 'playing' &&
      s.maintenanceWarned &&
      s.disruption !== 'radio',
    radioInterrupted:
      role !== null &&
      role !== 'deaf' &&
      s.phase === 'playing' &&
      s.maintenanceWarned &&
      s.disruption === 'radio',
    alarmAudible:
      role === 'blind' &&
      s.phase === 'playing' &&
      s.puzzles.some(
        (puzzle) =>
          puzzle.panel.control === 'alarm' &&
          puzzle.hazard &&
          viewHazard(puzzle, Math.max(0, now - s.startsAt)).marks[0] !== 'Idle',
      ),
    strikes: readStrikes ? s.strikes : null,
    strikeLimit: readStrikes ? s.strikeLimit : null,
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
      role === 'blind' && !over
        ? s.puzzles.map((p) => {
            if (p.panel.family === 'M42') return { ...p.panel, values: [] };
            if (p.panel.family === 'M43') {
              return {
                ...p.panel,
                hazardLevel: hazardLevel(p, Math.max(0, now - s.startsAt)),
              };
            }
            return p.panel;
          })
        : undefined,
    observed:
      role === 'deaf' && !over
        ? s.puzzles.map((puzzle) => ({
            ...puzzle.panel,
            tactile: undefined,
            tone: undefined,
            selected:
              puzzle.panel.control === 'soundboard'
                ? null
                : puzzle.panel.selected,
            values:
              puzzle.panel.control === 'soundboard' ? [] : puzzle.panel.values,
            hazardLevel: hazardLevel(puzzle, Math.max(0, now - s.startsAt)),
          }))
        : undefined,
    clues:
      role === 'deaf' && !over
        ? s.puzzles.map((p) => {
            if (p.hazard)
              return viewHazard(
                p,
                s.phase === 'playing' ? (s.pausedAt ?? now) - s.startsAt : 0,
              );
            const stage = p.panel.stage ?? 0;
            const active = p.extra?.stages?.[stage];
            const { values, limit, control, selected } = p.panel;
            if (control === 'morse')
              return { ...p.clue, marks: values.map(String) };
            if (p.panel.family === 'M42') {
              const cell = (n: number) =>
                'row ' +
                (Math.floor(n / limit) + 1) +
                ', column ' +
                ((n % limit) + 1);
              return {
                ...p.clue,
                marks: [
                  'Marker: ' + cell(values[0]),
                  'Goal: ' + cell(p.target[0]),
                ],
              };
            }
            if (control === 'soundboard' && selected === null)
              return {
                prompt: 'Waiting for Hands to locate the chime',
                marks: [],
              };
            return active
              ? {
                  ...active.clue,
                  marks: active.glyphs
                    ? [active.glyphs[values[0]], ...active.clue.marks]
                    : active.clue.marks,
                  prompt: 'Stage ' + (stage + 1) + ' · ' + active.clue.prompt,
                }
              : p.clue;
          })
        : undefined,
    manual:
      role === 'mute' && !over ? s.puzzles.map((p) => p.rules) : undefined,
    reference:
      role === 'mute' && !over && s.lobbyStarted
        ? authoredReference.filter(
            ({ profile }) =>
              !s.puzzles.some(({ panel }) => panel.family === profile.family),
          )
        : undefined,
    signals: [
      ...s.signals.filter(
        (sig) =>
          sig.startedAt === undefined && (sig.to === role || sig.from === role),
      ),
      ...(s.phase === 'playing' && s.pausedAt === null
        ? (s.activeEmotes ?? []).filter(
            ({ from }) => role === 'deaf' || role === 'mute' || from === role,
          )
        : []),
    ],
    event: role ? s.event : null,
    voice: seat === null ? null : workshopVoice(s, seat),
    calls: seat === null ? [] : workshopCalls(s, seat),
  };
}

export type WorkshopView = ReturnType<typeof viewWorkshop>;

const authoredReference = [...AUTHORED_FAMILIES, ...HAZARD_FAMILIES].map(
  (family) => {
    const { panel, rules } = generate(family, 0, 1, () => 0.4);
    const { id, control, size, limit } = panel;
    return {
      profile: { id, family, control, size, limit, solved: false },
      rules,
    };
  },
);
