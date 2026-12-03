import { z } from 'zod';

import { idSchema, MAX_SEATS, seatSchema } from './admission';
import { arenaIds, type Course, courseAt, DEFAULT_BOUNDS } from '../content';
import {
  assembledCourse,
  BOARD_LIMIT,
  destructibleSurfaces,
  itemIds,
  partyCourses,
  removeTerrain,
} from '../items';
import {
  type Match,
  MAX_CATEGORY_POINTS,
  MAX_ITEM_WEIGHT,
  type Race,
  scoreCategories,
} from '../match';
import {
  PORTAL_COOLDOWN,
  PORTAL_MAX_DISTANCE,
  PORTAL_MIN_DISTANCE,
} from '../mechanisms';
import { CORPSE_LIMIT, type Input } from '../movement';

const integer = (max: number) => z.number().int().min(0).max(max);
const lastRaceTick = 60 * 60 + CORPSE_LIMIT + 1;
const sequence = integer(10_000_000);
const runner = z.object({ character: seatSchema, outfit: integer(3) });
const rosterSchema = z
  .array(runner)
  .min(4)
  .max(MAX_SEATS)
  .refine(
    (roster) =>
      new Set(roster.map(({ character }) => character)).size === roster.length,
  );
const angle = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);
const axis = z.union([z.literal(-1), z.literal(0), z.literal(1)]);
const x = z.number().min(-32).max(64);
const y = z.number().min(-32).max(64);
const point = z.object({ x, y });
const cursor = point.extend({
  turn: angle,
  portalDistance: z
    .number()
    .min(PORTAL_MIN_DISTANCE)
    .max(PORTAL_MAX_DISTANCE)
    .multipleOf(0.5)
    .optional(),
});
const item = z.enum(itemIds);
const shortId = z.string().min(1).max(48);
const token = z.object({ id: shortId, item });
const part = cursor.extend({
  id: shortId,
  item,
  mount: shortId.optional(),
  owner: seatSchema,
});
const award = z.object({
  category: z.enum(scoreCategories),
  points: integer(BOARD_LIMIT * MAX_CATEGORY_POINTS),
  round: integer(15),
});
const pose = z.enum([
  'idle',
  'run',
  'sprint',
  'rise',
  'apex',
  'fall',
  'wall',
  'kick',
  'land',
  'dead',
  'finish',
]);
const player = point.extend({
  vx: z.number().min(-24).max(24),
  vy: z.number().min(-24).max(24),
  facing: z.union([z.literal(-1), z.literal(1)]),
  ground: shortId.nullable(),
  wall: axis,
  coyote: integer(10),
  buffer: integer(12),
  lock: integer(10),
  land: integer(10),
  cuttable: z.boolean(),
  age: integer(lastRaceTick),
  pose,
  killer: seatSchema.optional(),
  portalCooldown: integer(PORTAL_COOLDOWN).optional(),
});
const bolt = point.extend({
  id: shortId,
  from: point,
  turn: angle,
  owner: seatSchema.optional(),
  life: integer(115),
  stopped: z.boolean().optional(),
  kind: z.enum(['glider', 'puck']).optional(),
});
const race = z
  .object({
    tick: integer(lastRaceTick),
    players: z.array(player).min(2).max(MAX_SEATS),
    active: z.array(seatSchema).min(1).max(MAX_SEATS),
    finished: z.array(integer(lastRaceTick).nullable()).min(2).max(MAX_SEATS),
    collected: z.record(z.string().regex(/^part-\d+$/), seatSchema),
    bolts: z.array(bolt).max(48),
    crumbles: z
      .record(z.string().regex(/^part-\d+$/), integer(lastRaceTick))
      .refine((entries) => Object.keys(entries).length <= BOARD_LIMIT)
      .optional(),
    corpses: z
      .array(
        player
          .pick({ x: true, y: true, vx: true, vy: true, ground: true })
          .extend({ life: integer(CORPSE_LIMIT).min(1) })
          .nullable(),
      )
      .min(2)
      .max(MAX_SEATS)
      .optional(),
    postmortem: z
      .array(integer(lastRaceTick).nullable())
      .min(2)
      .max(MAX_SEATS)
      .optional(),
  })
  .refine(
    (r) =>
      (!r.corpses || r.corpses.length === r.players.length) &&
      (!r.postmortem || r.postmortem.length === r.players.length),
  );
const rules = z.object({
  seats: z.union([
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
    z.literal(6),
  ]),
  arena: z.enum(arenaIds).optional(),
  rounds: integer(15).min(5),
  target: integer(1200).min(300),
  doubleDraft: z.boolean(),
  buildSeconds: integer(45).min(10).optional(),
  raceSeconds: integer(60).min(15).optional(),
  movement: z
    .object({
      gravity: z.number().min(0.8).max(1.2).optional(),
      speed: z.number().min(0.8).max(1.2).optional(),
      jump: z.number().min(0.8).max(1.2).optional(),
      wallKicks: z.boolean().optional(),
    })
    .optional(),
  roster: rosterSchema.optional(),
  itemWeights: z.partialRecord(item, integer(MAX_ITEM_WEIGHT)).optional(),
  scoring: z
    .object({
      gates: z
        .partialRecord(z.enum(scoreCategories), z.enum(['mixedOnly', 'always']))
        .optional(),
      points: z
        .partialRecord(z.enum(scoreCategories), integer(MAX_CATEGORY_POINTS))
        .optional(),
      postmortem: z.boolean().optional(),
      corpseCoins: z.boolean().optional(),
      corpseBounce: z.boolean().optional(),
    })
    .optional(),
});
const lobbyPose = z.object({
  x: z
    .number()
    .min(-1)
    .max(DEFAULT_BOUNDS.width + 1),
  y: z
    .number()
    .min(-2)
    .max(DEFAULT_BOUNDS.height + 2),
  facing: z.union([z.literal(-1), z.literal(1)]),
  pose,
});
const ledger = z.array(z.array(award).max(120)).min(2).max(MAX_SEATS);
const match = z
  .object({
    rules,
    seed: integer(0xffffffff),
    round: integer(15).min(1),
    box: integer(2).min(1),
    phase: z.enum([
      'intro',
      'draft',
      'build',
      'countdown',
      'race',
      'result',
      'score',
      'victory',
    ]),
    serial: integer(250),
    left: integer(3600),
    board: z.array(part).max(64),
    removedTerrain: z.array(shortId).max(32).default([]),
    departed: z
      .array(seatSchema.min(1))
      .max(MAX_SEATS - 1)
      .default([]),
    nextPart: integer(256).min(1),
    offers: z.array(token).max(MAX_SEATS + 2),
    picks: z
      .array(z.union([z.literal('pending'), token, z.null()]))
      .max(MAX_SEATS),
    done: z.array(z.boolean()).max(MAX_SEATS),
    race,
    scores: ledger,
    streaks: z.array(integer(15)).min(2).max(MAX_SEATS),
    awards: ledger,
    allFailed: integer(15),
    outcome: z.enum(['all', 'none', 'mixed']),
    winners: z.array(seatSchema).max(MAX_SEATS),
    tieAttempt: integer(2),
  })
  .superRefine((m, ctx) => {
    const n = m.rules.seats;
    const terrain = destructibleSurfaces(
      partyCourses[m.rules.arena ?? 'orchard'],
    );
    const bad =
      [m.race.players, m.race.finished, m.scores, m.streaks, m.awards].some(
        (a) => a.length !== n,
      ) ||
      [...m.race.active, ...m.winners, ...m.departed].some(
        (seat) => seat >= n,
      ) ||
      m.removedTerrain.some(
        (id) => !terrain.some((surface) => surface.id === id),
      ) ||
      (['draft', 'build'].includes(m.phase) && m.picks.length !== n) ||
      (m.phase === 'build' && m.done.length !== n);
    if (bad) ctx.addIssue({ code: 'custom', message: 'Inconsistent roster' });
  });

const envelope = {
  v: z.literal(1),
  matchId: idSchema,
  epoch: integer(1000),
  roundId: integer(15),
  phaseSeq: integer(250),
  seq: sequence,
};
export const lobbyId = '00000000000000000000000000000000';
const guestAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('claim'), token: shortId.nullable() }),
  z.object({ type: z.literal('place'), position: cursor.nullable() }),
]);
const guest = z.discriminatedUnion('type', [
  z.object({ ...envelope, type: z.literal('hello') }),
  z.object({ ...envelope, type: z.literal('lobbyPose'), player: lobbyPose }),
  z.object({ ...envelope, type: z.literal('runner'), runner }),
  z.object({
    ...envelope,
    type: z.literal('lobbyVote'),
    arena: z.enum(arenaIds),
  }),
  z.object({ ...envelope, type: z.literal('action'), action: guestAction }),
  z.object({
    ...envelope,
    type: z.literal('input'),
    target: integer(3800),
    mask: integer(15),
    jump: sequence,
  }),
  z.object({ ...envelope, type: z.literal('preview'), cursor }),
  z.object({ ...envelope, type: z.literal('ping'), stamp: z.number().min(0) }),
]);
const host = z.discriminatedUnion('type', [
  z.object({
    ...envelope,
    type: z.literal('room'),
    members: z.array(z.string().max(40).nullable()).min(4).max(MAX_SEATS),
    connected: z.array(seatSchema).max(MAX_SEATS),
    votes: z
      .array(z.enum(arenaIds).nullable())
      .min(4)
      .max(MAX_SEATS)
      .optional(),
    looks: rosterSchema.optional(),
  }),
  z.object({
    ...envelope,
    type: z.literal('lobbyPose'),
    seat: seatSchema,
    player: lobbyPose,
  }),
  z.object({
    ...envelope,
    type: z.literal('sync'),
    state: match,
    paused: z.boolean(),
  }),
  z.object({
    ...envelope,
    type: z.literal('snapshot'),
    race,
    ack: z.array(sequence).min(2).max(MAX_SEATS),
    left: integer(3600),
    revision: integer(256),
    boardHash: integer(0xffffffff),
  }),
  z.object({
    ...envelope,
    type: z.literal('cursor'),
    seat: seatSchema,
    cursor,
  }),
  z.object({ ...envelope, type: z.literal('pong'), stamp: z.number().min(0) }),
  z.object({ ...envelope, type: z.literal('closed') }),
]);
export type GuestPacket = z.infer<typeof guest>;
export type HostPacket = z.infer<typeof host>;
export type WireRace = z.infer<typeof race>;
export type WireMatch = z.infer<typeof match>;
export type Cursor = z.infer<typeof cursor>;
export type LobbyPose = z.infer<typeof lobbyPose>;

export function readPacket(raw: unknown, from: 'guest'): GuestPacket | null;
export function readPacket(raw: unknown, from: 'host'): HostPacket | null;
export function readPacket(
  raw: unknown,
  from: 'guest' | 'host',
): GuestPacket | HostPacket | null {
  if (
    typeof raw !== 'string' ||
    raw.length > (from === 'guest' ? 2048 : 65_536)
  )
    return null;
  try {
    const validated = (from === 'guest' ? guest : host).safeParse(
      JSON.parse(raw),
    );
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

export function packRace({
  layout,
  corpses,
  postmortem,
  ...r
}: Race): WireRace {
  return {
    ...r,
    bolts: layout.bolts,
    ...(corpses.some(Boolean) ? { corpses } : {}),
    ...(postmortem.some((finish) => finish !== null) ? { postmortem } : {}),
    ...(Object.keys(layout.crumbles).length
      ? { crumbles: layout.crumbles }
      : {}),
  };
}
export function packMatch({ course: _, race, ...state }: Match): WireMatch {
  return { ...state, race: packRace(race) };
}
export function buildRace(wire: WireRace, course: Course): Race {
  const { bolts, crumbles, corpses, postmortem, ...r } = wire;
  const layout = courseAt(course, r.tick, [], crumbles);
  return {
    ...r,
    layout: { ...layout, bolts },
    corpses: corpses ?? r.players.map(() => null),
    postmortem: postmortem ?? r.players.map(() => null),
  };
}
export function buildMatch(
  wire: WireMatch,
  old: Match | null,
  reuse: boolean,
): Match {
  const course =
    reuse &&
    old?.nextPart === wire.nextPart &&
    old.rules.arena === wire.rules.arena &&
    boardHash(old.board, old.removedTerrain) ===
      boardHash(wire.board, wire.removedTerrain)
      ? old.course
      : assembledCourse(
          wire.board,
          removeTerrain(
            partyCourses[wire.rules.arena ?? 'orchard'],
            wire.removedTerrain,
          ),
        );
  return { ...wire, course, race: buildRace(wire.race, course) };
}

export function boardHash(
  board: Match['board'],
  removedTerrain: readonly string[] = [],
) {
  let hash = 0x811c9dc5;
  const bytes = JSON.stringify(
    board.map(({ id, item, x, y, turn, owner, mount, portalDistance }) => [
      id,
      item,
      x,
      y,
      turn,
      owner,
      mount ?? null,
      ...(portalDistance === undefined ? [] : [portalDistance]),
    ]),
  );
  const payload = removedTerrain.length
    ? bytes + JSON.stringify(removedTerrain)
    : bytes;
  for (let i = 0; i < payload.length; i++)
    hash = Math.imul(hash ^ payload.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

export function inputMask(input: Input) {
  return (
    (input.direction === -1 ? 1 : input.direction === 1 ? 2 : 0) +
    (input.sprint ? 4 : 0) +
    (input.jumpHeld ? 8 : 0)
  );
}
export function fromMask(mask: number, jumpPressed = false): Input {
  return {
    direction: (Number(Boolean(mask & 2)) -
      Number(Boolean(mask & 1))) as Input['direction'],
    sprint: Boolean(mask & 4),
    jumpHeld: Boolean(mask & 8),
    jumpPressed,
  };
}

export function inArena(cursor: Cursor, bounds = DEFAULT_BOUNDS) {
  return (
    cursor.x >= 0 &&
    cursor.x <= bounds.width &&
    cursor.y >= 0 &&
    cursor.y <= bounds.height
  );
}
