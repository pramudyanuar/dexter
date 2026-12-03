import {
  type Course,
  courses,
  DEFAULT_BOUNDS,
  type Rect,
  SAW_RADIUS,
  type Surface,
} from './content';
import {
  at,
  type Direction,
  distanceToRect,
  DROP_TRAVEL,
  footprint,
  GADGET_DIMENSIONS,
  type GadgetKind,
  GATE_TRAVEL,
  overlaps,
  type Point,
  PORTAL_DISTANCE,
  PORTAL_MAX_DISTANCE,
  PORTAL_MIN_DISTANCE,
  SWING_LENGTH,
  SWING_RADIUS,
  VECTOR,
  WHEEL_RADIUS,
} from './mechanisms';

const cardinal = [0, 1, 2, 3] as const;
const still = [0] as const;
export const ITEMS = {
  plank: { art: 'wood', w: 3, h: 0.5, turns: cardinal, group: 'path' },
  steel: { art: 'iron', w: 1, h: 1.5, turns: cardinal, group: 'path' },
  shelf: { art: 'wood', w: 2, h: 0.3, turns: still, group: 'path' },
  spikes: { art: 'spikes', w: 2, h: 0.5, turns: cardinal, group: 'hazard' },
  spikeBlock: {
    art: 'spikes',
    w: 0.86,
    h: 0.5,
    turns: cardinal,
    group: 'hazard',
  },
  saw: {
    art: 'saw',
    w: SAW_RADIUS * 2,
    h: SAW_RADIUS * 2,
    turns: still,
    group: 'hazard',
  },
  rail: {
    art: 'saw',
    w: SAW_RADIUS * 2,
    h: SAW_RADIUS * 2,
    turns: [0, 1],
    group: 'hazard',
  },
  arrow: { art: 'arrow', w: 1, h: 1, turns: cardinal, group: 'hazard' },
  spring: { art: 'spring', w: 1, h: 0.5, turns: cardinal, group: 'path' },
  conveyor: { art: 'belt', w: 2.5, h: 0.5, turns: [0, 2], group: 'path' },
  lift: { art: 'wood', w: 2, h: 0.5, turns: still, group: 'path' },
  bomb: { art: 'bomb', w: 0.9, h: 0.9, turns: still, group: 'utility' },
  largeBomb: { art: 'bomb', w: 1.25, h: 1.25, turns: still, group: 'utility' },
  coin: { art: 'coin', w: 0.5, h: 0.5, turns: still, group: 'utility' },
  fan: { art: 'fan', w: 1, h: 1, turns: cardinal, group: 'utility' },
  piston: { art: 'piston', w: 1.25, h: 0.85, turns: cardinal, group: 'hazard' },
  swing: { art: 'swing', w: 0.75, h: 0.75, turns: cardinal, group: 'hazard' },
  arm: { art: 'wheel', w: 0.75, h: 0.75, turns: cardinal, group: 'hazard' },
  gravity: { art: 'gravity', w: 0.8, h: 0.8, turns: still, group: 'hazard' },
  glider: { art: 'glider', w: 1, h: 1, turns: cardinal, group: 'hazard' },
  puck: { art: 'arrow', w: 1, h: 1, turns: cardinal, group: 'hazard' },
  bumper: { art: 'bumper', w: 1, h: 1, turns: still, group: 'path' },
  portal: { art: 'portal', w: 0.8, h: 1.4, turns: cardinal, group: 'path' },
  resin: { art: 'resin', w: 2, h: 0.32, turns: still, group: 'utility' },
  ice: { art: 'ice', w: 2, h: 0.32, turns: still, group: 'utility' },
  wheel: { art: 'wheel', w: 1.05, h: 1.05, turns: still, group: 'path' },
  crumble: { art: 'crumble', w: 2, h: 0.5, turns: still, group: 'path' },
  shortPlank: { art: 'wood', w: 1.5, h: 0.5, turns: cardinal, group: 'path' },
  longPlank: { art: 'wood', w: 4.5, h: 0.5, turns: cardinal, group: 'path' },
  cargoCrate: { art: 'iron', w: 1, h: 1, turns: still, group: 'path' },
  drop: { art: 'swing-head', w: 0.72, h: 0.72, turns: still, group: 'hazard' },
  gate: { art: 'iron', w: 0.75, h: 2.3, turns: still, group: 'path' },
} as const satisfies Record<
  string,
  {
    art: string;
    w: number;
    h: number;
    turns: readonly Direction[];
    group: 'path' | 'hazard' | 'utility';
  }
>;

export type ItemId = keyof typeof ITEMS;
export type Position = Point & { turn: Direction; portalDistance?: number };
export type Part = Position & {
  id: string;
  item: ItemId;
  owner: number;
  mount?: string;
};
export type PlacementError =
  'bounds' | 'protected' | 'blocked' | 'mount' | 'empty' | 'cap' | 'turn';
export type Preview = {
  point: Position;
  base: Rect;
  error?: PlacementError;
  targets: string[];
  baseTargets?: string[];
  mount?: string;
};
export const BLAST = 1.6;
export function blastRadius(item: ItemId) {
  return item === 'bomb' ? BLAST : item === 'largeBomb' ? 2.6 : 0;
}
export const RAIL_TRAVEL = 1.65;
export const LIFT_TRAVEL = 2.5;
export const BOARD_LIMIT = 64;
const HAZARD_LIMIT = 24;
const MOVING_LIMIT = 8;
export const itemIds = Object.keys(ITEMS) as ItemId[];

const HORIZONTAL_MIRROR_ITEMS = new Set<string>([
  'conveyor',
  'arrow',
  'puck',
  'glider',
  'fan',
  'piston',
]);
const VERTICAL_MIRROR_ITEMS = new Set<string>([
  'spikes',
  'spikeBlock',
  'spring',
]);

/**
 * Computes visual rotation and mirror signs for a trap at `turn` so flipped
 * horizontal launchers/conveyors mirror cleanly instead of drawing upside down,
 * and ceiling-mounted spikes/springs flip vertically.
 */
export function trapVisualTransform(item: string, turn: Direction) {
  if (item === 'portal') {
    return { css: 'none', angle: 0, scaleX: 1, scaleY: 1 };
  }
  if (turn === 2 && HORIZONTAL_MIRROR_ITEMS.has(item)) {
    return { css: 'scaleX(-1)', angle: 0, scaleX: -1, scaleY: 1 };
  }
  if (turn === 2 && VERTICAL_MIRROR_ITEMS.has(item)) {
    return { css: 'scaleY(-1)', angle: 0, scaleX: 1, scaleY: -1 };
  }
  return {
    css: `rotate(${-90 * turn}deg)`,
    angle: (turn * Math.PI) / 2,
    scaleX: 1,
    scaleY: 1,
  };
}

export const partyBase: Course = {
  ...courses.course,
  surfaces: courses.course.surfaces.filter(
    (s) => s.id !== 'bypass' && s.id !== 'crate',
  ),
  saws: [],
};

export const partyCourses = {
  orchard: partyBase,
  cannery: courses.cannery,
  barrel: courses.barrel,
  loft: courses.loft,
};

const terrain = {
  plank: 'wood',
  steel: 'iron',
  shelf: 'ledge',
  conveyor: 'conveyor',
  spring: 'spring',
  lift: 'lift',
  arrow: 'housing',
  fan: 'housing',
  swing: 'housing',
  piston: 'housing',
  arm: 'housing',
  glider: 'housing',
  puck: 'housing',
  crumble: 'crumble',
  shortPlank: 'wood',
  longPlank: 'wood',
  cargoCrate: 'iron',
  gate: 'gate',
} satisfies Partial<Record<ItemId, Surface['type']>>;

export function itemRect(item: ItemId, point: Position) {
  const data = ITEMS[item];
  return footprint(point, data.w, data.h, item === 'portal' ? 0 : point.turn);
}

export function itemFootprints(item: ItemId, point: Position) {
  const base = itemRect(item, point);
  if (item !== 'portal') return [base];
  const link = portalLink(point);
  return [base, footprint(link, base.w, base.h)];
}

function portalLink(point: Position) {
  return at(point, point.portalDistance ?? PORTAL_DISTANCE, 0, point.turn);
}

function reservedBounds(item: ItemId, point: Position) {
  if (item === 'wheel') {
    return [footprint(point, 2 * WHEEL_RADIUS + 1.5, 2 * WHEEL_RADIUS + 0.28)];
  }
  return itemFootprints(item, point).map((rect) =>
    item === 'lift'
      ? { ...rect, h: rect.h + LIFT_TRAVEL }
      : item === 'gate'
        ? { ...rect, h: rect.h + GATE_TRAVEL }
        : item === 'drop'
          ? { ...rect, y: rect.y - DROP_TRAVEL, h: rect.h + DROP_TRAVEL }
          : rect,
  );
}

function moving(item: ItemId) {
  return [
    'rail',
    'lift',
    'swing',
    'piston',
    'wheel',
    'arm',
    'drop',
    'gate',
  ].includes(item);
}

export function assembledCourse(parts: Part[], base = partyBase): Course {
  const surfaces = [...base.surfaces];
  const saws = [...base.saws];
  const gadgets = [...(base.gadgets ?? [])];
  for (const part of parts) {
    const type = terrain[part.item as keyof typeof terrain];
    const travel =
      part.item === 'lift'
        ? LIFT_TRAVEL
        : part.item === 'gate'
          ? GATE_TRAVEL
          : surfaces.find((s) => s.id === part.mount)?.travel;
    if (type) {
      surfaces.push({
        ...itemRect(part.item, part),
        id: part.id,
        type,
        owner: part.owner,
        turn: part.turn,
        travel,
        ...(part.item === 'conveyor' ? { belt: part.turn === 2 ? -1 : 1 } : {}),
      });
    }
    if (part.item === 'saw' || part.item === 'rail') {
      saws.push({
        x: part.x,
        y: part.y,
        travel: part.item === 'rail' ? RAIL_TRAVEL : 0,
        vertical: part.turn === 1,
        owner: part.owner,
        period: 225,
      });
    }
    if (part.item === 'wheel') {
      for (let spoke = 0; spoke < 4; spoke++) {
        surfaces.push({
          ...footprint(part, 1.5, 0.28),
          id: `${part.id}-wheel${spoke}`,
          type: 'ledge',
          orbit: (spoke * Math.PI) / 2,
          owner: part.owner,
        });
      }
    }
    if (Object.hasOwn(GADGET_DIMENSIONS, part.item)) {
      gadgets.push({
        ...part,
        kind: part.item as GadgetKind,
        ...(part.item === 'portal' ? { link: portalLink(part) } : {}),
      });
    }
  }
  return { ...base, surfaces, saws, gadgets };
}

export function protectedZones(base = partyBase) {
  return [
    { x: base.start.x - 1.4, y: base.start.y - 0.35, w: 4.55, h: 2.2 },
    {
      x: base.goal.x - 0.45,
      y: base.goal.y - 0.36,
      w: base.goal.w + 0.9,
      h: base.goal.h + 0.77,
    },
  ];
}

export function destructibleSurfaces(course: Course) {
  return course.surfaces.filter(
    (surface, index) =>
      index > 0 &&
      !(
        surface.x < course.goal.x + course.goal.w &&
        surface.x + surface.w > course.goal.x &&
        surface.y <= course.goal.y &&
        surface.y + surface.h >= course.goal.y - 0.2
      ),
  );
}

export function removeTerrain(
  base: Course,
  removed: readonly string[],
): Course {
  if (!removed.length) return base;
  return {
    ...base,
    surfaces: base.surfaces.filter((s) => !removed.includes(s.id)),
    gadgets: base.gadgets?.filter(
      (g) => !g.mount || !removed.includes(g.mount),
    ),
  };
}

export function demolitionTargets(
  parts: Part[],
  center: Point,
  radius = BLAST,
  baseTargets: string[] = [],
) {
  const targets = new Set(
    parts
      .filter((part) =>
        itemFootprints(part.item, part).some(
          (rect) => distanceToRect(center, rect) <= radius,
        ),
      )
      .map((part) => part.id),
  );
  // Mounts point to earlier objects, so one pass reaches every descendant.
  for (const part of parts)
    if (
      part.mount &&
      (targets.has(part.mount) || baseTargets.includes(part.mount))
    )
      targets.add(part.id);
  return [...targets];
}

export function previewPlacement(
  parts: Part[],
  item: ItemId,
  position: Position,
  base = partyBase,
  board = assembledCourse(parts, base),
  demolishBase = false,
): Preview {
  const { width, height } = base.bounds ?? DEFAULT_BOUNDS;
  let point: Position = {
    x: Math.round(position.x * 2) / 2,
    y: Math.round(position.y * 2) / 2,
    turn: position.turn,
    ...(item === 'portal' && position.portalDistance !== undefined
      ? { portalDistance: position.portalDistance }
      : {}),
  };
  if (
    !Number.isFinite(point.x) ||
    !Number.isFinite(point.y) ||
    !ITEMS[item].turns.some((turn) => turn === point.turn) ||
    (point.portalDistance !== undefined &&
      (!Number.isInteger(point.portalDistance * 2) ||
        point.portalDistance < PORTAL_MIN_DISTANCE ||
        point.portalDistance > PORTAL_MAX_DISTANCE))
  ) {
    return {
      point,
      base: { x: 0, y: 0, w: 0, h: 0 },
      targets: [],
      error: 'turn',
    };
  }
  let rect = itemRect(item, point);
  const blast = blastRadius(item);
  const baseTargets =
    blast && demolishBase
      ? destructibleSurfaces(base)
          .filter(
            (surface) =>
              distanceToRect(
                point,
                board.surfaces.find((s) => s.id === surface.id) ?? surface,
              ) <= blast,
          )
          .map(({ id }) => id)
      : [];
  const targets = blast
    ? demolitionTargets(parts, point, blast, baseTargets)
    : [];
  let mount: string | undefined;
  const result = (error?: PlacementError): Preview => ({
    point,
    base: rect,
    targets,
    ...(baseTargets.length ? { baseTargets } : {}),
    mount,
    error,
  });
  if (blast) {
    if (point.x < 0 || point.y < 0 || point.x > width || point.y > height)
      return result('bounds');
    return result(targets.length || baseTargets.length ? undefined : 'empty');
  }
  const modifier = item === 'resin' || item === 'ice';
  const spikes = item === 'spikes' || item === 'spikeBlock';
  if (
    spikes ||
    item === 'arrow' ||
    item === 'glider' ||
    item === 'puck' ||
    item === 'portal' ||
    modifier
  ) {
    const normal =
      VECTOR[item === 'portal' || modifier ? 1 : (point.turn + 1) % 4];
    let best = 0.27;
    let offset = 0;
    for (const s of board.surfaces) {
      if (
        s.type === 'housing' ||
        s.type === 'gate' ||
        s.orbit !== undefined ||
        (s.type === 'crumble' && !modifier && item !== 'portal')
      )
        continue;
      const gap = normal.y
        ? normal.y > 0
          ? s.y + s.h - rect.y
          : s.y - rect.y - rect.h
        : normal.x > 0
          ? s.x + s.w - rect.x
          : s.x - rect.x - rect.w;
      const support = normal.y
        ? Math.min(rect.x + rect.w, s.x + s.w) - Math.max(rect.x, s.x)
        : Math.min(rect.y + rect.h, s.y + s.h) - Math.max(rect.y, s.y);
      if (support >= (modifier ? 1 : 0.24) && Math.abs(gap) < best) {
        mount = s.id;
        best = Math.abs(gap);
        offset = gap;
      }
    }
    if (mount) {
      point = normal.y
        ? { ...point, y: point.y + offset }
        : { ...point, x: point.x + offset };
      rect = itemRect(item, point);
    } else if (spikes || modifier) return result('mount');
  }
  const attachedLift = board.surfaces.find((s) => s.id === mount)?.travel ?? 0;
  const occupied = reservedBounds(item, point).map((rect) => ({
    ...rect,
    h: rect.h + attachedLift,
  }));
  if (
    occupied.some(
      (rect) =>
        rect.x < 0 ||
        rect.y < 0 ||
        rect.x + rect.w > width ||
        rect.y + rect.h > height,
    )
  )
    return result('bounds');
  const reach = item === 'arm' ? SWING_LENGTH + SWING_RADIUS : 0;
  const danger = reach
    ? [...occupied, footprint(point, 2 * reach, 2 * reach)]
    : occupied;
  if (
    protectedZones(base).some((zone) =>
      danger.some((rect) => overlaps(rect, zone)),
    )
  )
    return result('protected');
  if (
    parts.length >= BOARD_LIMIT ||
    (ITEMS[item].group === 'hazard' &&
      parts.filter((p) => ITEMS[p.item].group === 'hazard').length >=
        HAZARD_LIMIT) ||
    (moving(item) &&
      parts.filter((part) => moving(part.item)).length >= MOVING_LIMIT)
  )
    return result('cap');
  if (
    base.surfaces.some((surface) =>
      occupied.some(
        (rect, index) =>
          (index > 0 || surface.id !== mount) &&
          overlaps(rect, { ...surface, h: surface.h + (surface.travel ?? 0) }),
      ),
    ) ||
    base.gadgets?.some((gadget) => {
      const [w, h] = GADGET_DIMENSIONS[gadget.kind];
      return occupied.some((rect) =>
        overlaps(rect, footprint(gadget, w, h, gadget.turn)),
      );
    }) ||
    parts.some((part) => {
      if (
        modifier &&
        part.mount === mount &&
        (part.item === 'ice' || part.item === 'resin')
      )
        return true;
      const travel =
        board.surfaces.find((s) => s.id === part.mount)?.travel ?? 0;
      return reservedBounds(part.item, part).some((bounds) =>
        occupied.some(
          (rect, index) =>
            (index > 0 || part.id !== mount) &&
            overlaps(rect, { ...bounds, h: bounds.h + travel }),
        ),
      );
    })
  )
    return result('blocked');
  return result();
}

export function startPositions(course: Course, seats: number) {
  return Array.from({ length: seats }, (_, seat) => ({
    x: course.start.x + seat * (seats > 4 ? 0.57 : 0.73),
    y: course.start.y,
  }));
}

export const galleryStarts = Array.from(
  { length: Math.ceil(itemIds.length / 8) },
  (_, floor) => ({ x: 2, y: 1.6 + floor * 7 }),
);
export const galleryPieces = itemIds.map((item, i): Part => ({
  id: `gallery-${i}`,
  item,
  owner: 0,
  turn: item === 'arrow' || item === 'puck' || item === 'glider' ? 1 : 0,
  x: 5 + (i % 8) * 5.5,
  y: galleryStarts[Math.floor(i / 8)].y + (item === 'drop' ? 4.3 : 2.65),
}));
export const trapGallery = assembledCourse(galleryPieces, {
  bounds: { width: 48, height: galleryStarts.length * 7 + 1 },
  start: galleryStarts[0],
  goal: { x: 45.8, y: galleryStarts.at(-1)!.y, w: 1.15, h: 1.7 },
  surfaces: galleryStarts.map(({ y }, floor) => ({
    id: `lab-floor-${floor}`,
    x: 0.5,
    y: y - 0.5,
    w: 47,
    h: 0.5,
    type: 'wood',
  })),
  saws: [],
});

export function trapSample(item: ItemId): Course {
  const floor: Surface = {
    id: 'lab-floor',
    x: 6.45,
    y: 2.4,
    w: 24.2,
    h: 0.6,
    type: 'wood',
  };
  const base: Course = {
    start: { x: 7, y: 3 },
    goal: { x: 20, y: 3, w: 1.15, h: 1.7 },
    surfaces: [{ ...floor, id: 'start', x: 0.65, w: 5.8 }, floor],
    saws: [],
  };
  const turn =
    item === 'arrow' ||
    item === 'glider' ||
    item === 'piston' ||
    item === 'puck'
      ? 2
      : 0;
  const center =
    item === 'drop'
      ? 6.5
      : item === 'wheel' || item === 'swing' || item === 'arm'
        ? 5.45
        : 3 + ITEMS[item].h / 2;
  return assembledCourse(
    [
      {
        item,
        id: 'lab-sample',
        x: 11,
        y: center,
        turn,
        owner: 0,
        ...(item === 'ice' ||
        item === 'resin' ||
        item === 'spikes' ||
        item === 'spikeBlock'
          ? { mount: floor.id }
          : {}),
      },
    ],
    base,
  );
}
