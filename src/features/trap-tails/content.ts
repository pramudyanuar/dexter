import {
  advanceBolts,
  type Bolt,
  CRUMBLE_DELAY,
  type Direction,
  DROP_TRAVEL,
  DROP_WARNING,
  type Gadget,
  gateProgress,
  WHEEL_PERIOD,
  WHEEL_RADIUS,
} from './mechanisms';

export type Rect = { x: number; y: number; w: number; h: number };
export type Surface = Rect & {
  id: string;
  type:
    | 'wood'
    | 'iron'
    | 'conveyor'
    | 'spring'
    | 'lift'
    | 'ledge'
    | 'housing'
    | 'gate'
    | 'crumble';
  travel?: number;
  orbit?: number;
  gone?: boolean;
  belt?: -1 | 1;
  turn?: Direction;
  owner?: number;
};

export type Saw = {
  x: number;
  y: number;
  travel: number;
  period: number;
  phase?: number;
  vertical?: boolean;
  owner?: number;
};
export type Course = {
  theme?: 'cannery' | 'barrel' | 'loft';
  bounds?: { width: number; height: number };
  surfaces: Surface[];
  saws: Saw[];
  gadgets?: Gadget[];
  start: { x: number; y: number };
  goal: Rect;
};

export const WIDTH = 32;
export const HEIGHT = 18;
export const DEFAULT_BOUNDS = { width: WIDTH, height: HEIGHT };
export const SAW_RADIUS = 0.47;
export const workshopStations = {
  home: { x: 1.75, y: 3.82, sign: 'GAME MODES [E]' },
  online: { x: 3.85, y: 4.35, sign: 'ONLINE [E]' },
  local: { x: 6.15, y: 4.35, sign: 'PARTY [E]' },
  inventory: { x: 10.15, y: 4.53, sign: 'INVENTORY [E]' },
  cannery: { x: 15.85, y: 5.56, sign: 'CLOUD CANNERY [E]' },
  barrel: { x: 19.3, y: 6.18, sign: 'RAIN BARREL [E]' },
  gallery: { x: 23.3, y: 6.25, sign: 'TRAP LAB [E]' },
} as const;
export type StationId = keyof typeof workshopStations;
export type CrumbleStarts = Record<string, number>;

const surface = (
  id: string,
  x: number,
  y: number,
  w: number,
  h = 0.5,
  type: Surface['type'] = 'wood',
): Surface => ({
  id,
  x,
  y,
  w,
  h,
  type,
});

const foundry: Course = {
  start: { x: 2, y: 3 },
  goal: { x: 27.05, y: 10, w: 1.15, h: 1.7 },
  surfaces: [
    surface('start', 0.65, 2.4, 5.8, 0.6),
    surface('wall', 8.35, 2, 0.65, 2.65, 'iron'),
    surface('island', 11.3, 4.5, 3.1),
    surface('tower', 25.45, 9.4, 4.85, 0.6),
  ],
  saws: [],
};

const orchardPieces = [
  surface('step', 6.3, 3.75, 1.6, 0.32, 'ledge'),
  surface('approach', 9.2, 3.55, 1.95, 0.42),
  surface('spring', 12, 5, 1, 0.32, 'spring'),
  surface('starter-bridge', 14.7, 5.85, 2.55, 0.38),
  surface('belt', 16.75, 6.95, 2.6, 0.42, 'conveyor'),
  { ...surface('lift', 20.6, 7.35, 2.0, 0.4, 'lift'), travel: 2 },
  surface('exit-bridge', 23.15, 8.83, 1.95, 0.45),
  surface('crate', 19.9, 3.2, 1.2, 0.95, 'iron'),
  surface('bypass', 12.6, 8.4, 1.4, 0.22, 'ledge'),
];
const orchardSaws = [
  { x: 10.3, y: 6.6, travel: 1.25, period: 240 },
  { x: 18.1, y: 5.9, travel: 1.35, period: 200, phase: 2.3 },
  { x: 24.25, y: 10.2, travel: 0, period: 180 },
];

export const courses = {
  contraptions: {
    ...foundry,
    goal: { x: 29.1, y: 4.9, w: 1.15, h: 1.7 },
    surfaces: [
      surface('start', 0.65, 2.4, 5.8, 0.6),
      surface('resin-bed', 6.45, 2.6, 2.5, 0.5),
      surface('ice-belt', 8.95, 2.6, 3.65, 0.5, 'conveyor'),
      surface('landing', 14.6, 2.6, 1.9, 0.5),
      surface('cracking-plank', 16.6, 2.9, 2, 0.5, 'crumble'),
      surface('bumper-floor', 18.85, 2.9, 3.25, 0.5),
      ...Array.from({ length: 4 }, (_, i): Surface => ({
        ...surface(`lab-wheel${i}`, 19.95, 5.2, 1.5, 0.28, 'ledge'),
        orbit: (i * Math.PI) / 2,
      })),
      surface('well-platform', 22.6, 3.6, 2.4, 0.5),
      surface('paper-shield', 23.7, 4.1, 0.48, 0.58, 'iron'),
      surface('tower', 25.5, 4.35, 5.35, 0.55),
    ],
    gadgets: [
      {
        id: 'lab-resin',
        kind: 'resin',
        x: 7.65,
        y: 3.26,
        turn: 0,
        mount: 'resin-bed',
      },
      {
        id: 'lab-ice',
        kind: 'ice',
        x: 10.1,
        y: 3.26,
        turn: 0,
        mount: 'ice-belt',
      },
      {
        id: 'lab-portal',
        kind: 'portal',
        x: 12,
        y: 3.82,
        turn: 0,
        link: { x: 15.5, y: 3.82 },
      },
      { id: 'lab-wheel', kind: 'wheel', x: 20.7, y: 5.34, turn: 0 },
      { id: 'lab-bumper', kind: 'bumper', x: 20.3, y: 3.83, turn: 0 },
      { id: 'lab-well', kind: 'gravity', x: 23.3, y: 6.2, turn: 0 },
      { id: 'lab-glider', kind: 'glider', x: 25.9, y: 5.4, turn: 2 },
      { id: 'lab-arm', kind: 'arm', x: 27.4, y: 8.15, turn: 0 },
    ],
  },
  lab: {
    ...foundry,
    goal: { x: 28, y: 6, w: 1.15, h: 1.7 },
    surfaces: [
      surface('start', 0.65, 2.4, 5.8, 0.6),
      surface('spike-floor', 6.45, 2.45, 4.25, 0.55),
      surface('arrow-floor', 10.7, 2.45, 4.25, 0.55),
      surface('shield', 12, 4.3, 0.45, 0.7, 'iron'),
      surface('fan-floor', 14.95, 3.05, 3.8, 0.5),
      surface('fan-spring', 15.8, 3.55, 1, 0.36, 'spring'),
      surface('piston-floor', 18.75, 3.8, 4.9, 0.5),
      surface('swing-floor', 23.65, 4.25, 3.6, 0.5),
      surface('tower', 26.2, 5.4, 4.5, 0.6),
    ],
    gadgets: [
      { id: 'lab-spikes', kind: 'spikes', x: 8.25, y: 3.25, turn: 0 },
      { id: 'lab-arrow', kind: 'arrow', x: 14.5, y: 4.72, turn: 2 },
      { id: 'lab-fan', kind: 'fan', x: 17.15, y: 3.05, turn: 1 },
      { id: 'lab-coin', kind: 'coin', x: 17.2, y: 6.25, turn: 0 },
      { id: 'lab-piston', kind: 'piston', x: 20, y: 4.75, turn: 0 },
      { id: 'lab-swing', kind: 'swing', x: 25.1, y: 7.65, turn: 0 },
    ],
  },
  workshop: {
    start: foundry.start,
    goal: { x: 28.5, y: 7.1, w: 1.15, h: 1.7 },
    surfaces: [
      surface('start', 0.65, 2.4, 7.55, 0.6),
      surface('runup', 8.8, 2.8, 2.8, 0.5),
      surface('shaft-left', 11.6, 3.3, 0.55, 1.1, 'iron'),
      surface('shaft-right', 13.8, 2.1, 0.64, 3.9, 'iron'),
      surface('shaft-floor', 11.45, 1.85, 3.0, 0.45),
      surface('spring', 12.45, 2.3, 0.95, 0.35, 'spring'),
      surface('belt', 15.05, 6.05, 3.25, 0.45, 'conveyor'),
      surface('bypass', 15.05, 4.35, 2.95, 0.36, 'ledge'),
      surface('low-road', 18.55, 4.75, 2.55, 0.35),
      { ...surface('lift', 21.5, 4.85, 2.45, 0.5, 'lift'), travel: 2.4 },
      surface('tower', 25, 6.55, 5.3, 0.55),
    ],
    saws: [{ x: 19.2, y: 5.95, travel: 0.96, period: 240, phase: 2.65 }],
  },
  sparse: foundry,
  cannery: {
    theme: 'cannery',
    start: { x: 2, y: 5.6 },
    goal: { x: 28.3, y: 11.6, w: 1.15, h: 1.7 },
    surfaces: [
      surface('start', 0.7, 5, 5.3, 0.6),
      surface('loading-dock', 6.9, 5.8, 3.2, 0.45, 'conveyor'),
      surface('vent', 10.9, 6.7, 2.9, 0.4),
      { ...surface('roof-lift', 14.6, 6.6, 2.2, 0.45, 'lift'), travel: 3.1 },
      surface('roof', 17.8, 9.9, 3.3, 0.5),
      surface('gutter', 18.9, 7.75, 3.4, 0.4, 'ledge'),
      surface('rain-spout', 22.1, 10.3, 2.8, 0.42, 'ledge'),
      surface('tower', 25.9, 11, 4.95, 0.6),
    ],
    saws: [],
  },
  barrel: {
    theme: 'barrel',
    bounds: { width: 28, height: 19 },
    start: { x: 2, y: 3.6 },
    goal: { x: 25.5, y: 6.2, w: 1.15, h: 1.7 },
    surfaces: [
      surface('start', 0.7, 3, 5.3, 0.6),
      surface('shed-roof', 6.8, 4.3, 2.7, 0.5),
      surface('rafter', 9.4, 7.2, 2.5, 0.42, 'iron'),
      surface('drain', 10.3, 3.25, 3, 0.45, 'ledge'),
      surface('barrel-wall', 13.3, 3.2, 0.58, 2.2, 'iron'),
      surface('hedge', 14.6, 5.1, 3.1, 0.5),
      surface('spillway', 16.7, 3.15, 3.3, 0.38, 'ledge'),
      surface('rain-shelf', 19.15, 6.1, 3.15, 0.48),
      surface('tower', 23.3, 5.6, 4.7, 0.6),
    ],
    saws: [],
    gadgets: [{ id: 'yard-wind', kind: 'fan', x: 18.8, y: 3.9, turn: 1 }],
  },
  loft: {
    theme: 'loft',
    start: { x: 2, y: 3 },
    goal: { x: 28, y: 7.7, w: 1.15, h: 1.7 },
    surfaces: [
      surface('start', 0.65, 2.4, 5.2, 0.6),
      surface('signal-step', 6.65, 3.5, 3.5),
      surface('switch-bench', 10.85, 4.4, 2.85, 0.45, 'iron'),
      surface('switch-rafter', 11.9, 6.2, 2.1, 0.35, 'ledge'),
      surface('counterweight-walk', 14.45, 5.35, 3.2, 0.4),
      surface('service-walk', 14.8, 3.4, 4, 0.35, 'ledge'),
      surface('signal-lift', 18.25, 5.2, 2.3, 0.45, 'lift'),
      surface('bell-landing', 21.5, 6.5, 3.4, 0.45, 'conveyor'),
      surface('tower', 25.65, 7.1, 5.65, 0.6),
    ].map((s) => (s.type === 'lift' ? { ...s, travel: 1.35 } : s)),
    saws: [],
  },
  course: {
    ...foundry,
    surfaces: [...foundry.surfaces, ...orchardPieces],
    saws: orchardSaws,
  },
  dense: {
    ...foundry,
    surfaces: [
      ...foundry.surfaces,
      ...orchardPieces,
      surface('high1', 3.35, 7.6, 2.25, 0.3, 'ledge'),
      surface('high2', 6.45, 8.65, 2.85, 0.5, 'conveyor'),
      surface('high3', 9.9, 9.85, 2.05, 0.42),
      surface('high4', 14.55, 10.65, 2.95, 0.54),
      surface('beam', 18.75, 9.4, 0.62, 3.3, 'iron'),
      surface('high5', 20.35, 11.55, 2.65, 0.4, 'ledge'),
      surface('high6', 25, 12.1, 1.95, 0.4),
      surface('low1', 5.65, 0.6, 1.7, 0.4),
      surface('low2', 10.15, 1.75, 2.65, 0.4),
      surface('low3', 16.9, 2.25, 2.25, 0.4),
    ],
    saws: [
      ...orchardSaws,
      { x: 5.95, y: 9.65, travel: 1.9, period: 215 },
      { x: 15.8, y: 11.7, travel: 1.4, period: 260, phase: 1.6 },
      { x: 21.45, y: 2, travel: 0, period: 180 },
    ],
  },
} satisfies Record<string, Course>;

export type CourseId = keyof typeof courses;
export const arenaIds = ['orchard', 'cannery', 'barrel', 'loft'] as const;
export type ArenaId = (typeof arenaIds)[number];

export function courseAt(
  course: Course,
  tick: number,
  previousBolts: Bolt[] = [],
  crumbles: CrumbleStarts = {},
) {
  const surfaces = course.surfaces.map((s) => {
    const started = crumbles[s.id];
    if (
      s.type === 'crumble' &&
      started !== undefined &&
      tick >= started + CRUMBLE_DELAY
    )
      return { ...s, gone: true };
    if (s.orbit !== undefined) {
      const angle = s.orbit + (tick * Math.PI * 2) / WHEEL_PERIOD;
      return {
        ...s,
        x: s.x + WHEEL_RADIUS * Math.cos(angle),
        y: s.y + WHEEL_RADIUS * Math.sin(angle),
      };
    }
    return s.travel
      ? {
          ...s,
          y:
            s.y +
            s.travel *
              (s.type === 'gate'
                ? gateProgress(tick)
                : (1 - Math.cos((tick * Math.PI) / 120)) / 2),
        }
      : s;
  });
  const gadgets = (course.gadgets ?? []).map((gadget) => {
    if (gadget.kind === 'drop') {
      const start = crumbles[gadget.id];
      if (start === undefined || tick <= start + DROP_WARNING) return gadget;
      const fall = Math.min(
        DROP_TRAVEL,
        ((tick - start - DROP_WARNING) / 18) ** 2,
      );
      return { ...gadget, y: gadget.y - fall };
    }
    if (!gadget.mount) return gadget;
    const i = surfaces.findIndex((s) => s.id === gadget.mount);
    if (i === -1) return gadget;
    const dx = surfaces[i].x - course.surfaces[i].x;
    const dy = surfaces[i].y - course.surfaces[i].y;
    return {
      ...gadget,
      x: gadget.x + dx,
      y: gadget.y + dy,
      ...(gadget.link
        ? { link: { x: gadget.link.x + dx, y: gadget.link.y + dy } }
        : {}),
      ...(surfaces[i].gone ? { disabled: true } : {}),
    };
  });
  return {
    surfaces,
    saws: course.saws.map((s) => {
      const offset =
        s.travel * Math.sin((tick * 2 * Math.PI) / s.period + (s.phase ?? 0));
      return {
        x: s.x + (s.vertical ? 0 : offset),
        y: s.y + (s.vertical ? offset : 0),
        owner: s.owner,
      };
    }),
    gadgets,
    bolts: advanceBolts(gadgets, surfaces, tick, previousBolts),
    crumbles,
  };
}
