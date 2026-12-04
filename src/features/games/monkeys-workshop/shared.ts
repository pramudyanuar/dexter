export const FAMILIES = {
  M01: 'Ribbon routes',
  M02: 'Symbol keypad',
  M03: 'Dial alignment',
  M04: 'Arithmetic tiles',
  M05: 'Flash echo',
  M06: 'Shape sorter',
  M07: 'Memory matrix',
  M08: 'Slider bands',
  M09: 'Tile mosaic',
  M10: 'Maze courier',
  M11: 'Rhythm pad',
  M12: 'Gear glyphs',
  M13: 'Code wheel',
  M14: 'Sequence logic',
  M15: 'Balance blocks',
  M16: 'Circuit-art path',
  M17: 'Coordinate grid',
  M18: 'Pattern switches',
  M19: 'Token ordering',
  M20: 'Match pairs',
  M21: 'Rotor maze',
  M22: 'Logic gates',
  M23: 'Mixed memory',
  M24: 'Relay lock',
  M25: 'Cable bank',
  M26: 'Tone keys',
  M27: 'Counter bank',
  M28: 'Cable',
  M29: 'Piano',
  M30: 'Color Slider',
} as const;

export type Family = keyof typeof FAMILIES;
export const AUTHORED_FAMILIES = ['M28', 'M29', 'M30'] as const;
export type AuthoredFamily = (typeof AUTHORED_FAMILIES)[number];
export const FAMILY_IDS = Object.keys(FAMILIES) as Family[];
export const WORKSHOP_PROGRESS = 'monkeys-workshop-v2';

export const MISSIONS: { kinds: Family[]; seconds: number; strikes: number }[] =
  [
    { kinds: [...AUTHORED_FAMILIES], seconds: 300, strikes: 4 },
    { kinds: ['M03', 'M04'], seconds: 240, strikes: 4 },
    { kinds: ['M05', 'M06', 'M07'], seconds: 270, strikes: 4 },
    { kinds: ['M08', 'M09', 'M10'], seconds: 300, strikes: 4 },
    { kinds: ['M11', 'M12', 'M13'], seconds: 300, strikes: 4 },
    { kinds: ['M14', 'M15', 'M16'], seconds: 330, strikes: 4 },
    { kinds: ['M17', 'M18', 'M19'], seconds: 330, strikes: 4 },
    { kinds: ['M20', 'M21', 'M22'], seconds: 360, strikes: 4 },
    { kinds: ['M23', 'M24', 'M05'], seconds: 360, strikes: 4 },
    { kinds: ['M03', 'M09', 'M15', 'M19'], seconds: 360, strikes: 3 },
    { kinds: ['M04', 'M07', 'M11', 'M16', 'M20'], seconds: 420, strikes: 3 },
    {
      kinds: ['M02', 'M08', 'M10', 'M14', 'M21', 'M24'],
      seconds: 480,
      strikes: 3,
    },
  ];

export interface WorkshopOptions {
  assist: boolean;
  rotate: boolean;
  maintenance: boolean;
  mission: number;
  kinds: Family[];
  count: number;
  seconds: number;
  difficulty: number;
  strikes: number;
}

function bounded(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === 'number' && Number.isInteger(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

export function workshopOptions(value: unknown): WorkshopOptions | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const inputKinds = raw.kinds;
  const kinds = FAMILY_IDS.filter(
    (id) => Array.isArray(inputKinds) && inputKinds.includes(id),
  );
  return {
    assist: raw.assist === true,
    rotate: raw.rotate === true,
    maintenance: raw.maintenance === true,
    mission: bounded(raw.mission, 1, MISSIONS.length, 1),
    kinds: kinds.length ? kinds : FAMILY_IDS,
    count: bounded(raw.count, 1, 6, 3),
    seconds: bounded(raw.seconds, 90, 600, 300),
    difficulty: bounded(raw.difficulty, 1, 3, 1),
    strikes: bounded(raw.strikes, 1, 8, 4),
  };
}

export type Control =
  | 'cables'
  | 'piano'
  | 'counters'
  | 'ribbons'
  | 'keys'
  | 'dials'
  | 'digits'
  | 'pads'
  | 'sort'
  | 'grid'
  | 'sliders'
  | 'swap'
  | 'maze'
  | 'rhythm'
  | 'code'
  | 'gears'
  | 'choice'
  | 'balance'
  | 'path'
  | 'cursor'
  | 'switches'
  | 'order'
  | 'rotor'
  | 'relay';

export const PIANO_NOTES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;

export interface Panel {
  id: number;
  family: Family;
  solved: boolean;
  control: Control;
  size: number;
  limit: number;
  values: number[];
  selected: number | null;
}

export type PanelProfile = Pick<
  Panel,
  'id' | 'family' | 'solved' | 'control' | 'size' | 'limit'
>;

export interface Clue {
  badge?: 'Sun' | 'Moon';
  prompt: string;
  marks: string[];
  grid?: number;
  key?: string[];
  replay?: boolean;
}

export type Rules = readonly [string, string?];

export function rulebookInstruction([sun, moon]: Rules) {
  return moon
    ? `When the panel shows Sun: ${sun}\nWhen the panel shows Moon: ${moon}`
    : sun;
}

export const SIGNS = [
  'Sun',
  'Moon',
  'Forward',
  'Reverse',
  'Rotate left',
  'Rotate right',
  'Mirror rows',
  'Mirror columns',
  'Add',
  'Subtract',
  'Double',
  'Set',
  'Tap',
  'Cut',
  'Place',
  'Confirm',
  'Clear',
  'Point',
  'Leaf',
  'Star',
  'Wave',
  'On',
  'Off',
  'Up',
  'Down',
  'Left',
  'Right',
  'Oldest',
  'Smallest',
  'Largest',
  'Yes',
  'No',
  'Repeat',
  ...Array.from({ length: 16 }, (_, i) => String(i + 1)),
  '0',
] as const;

export interface Signal {
  seq: number;
  from: 'blind' | 'deaf' | 'mute';
  to: 'blind' | 'deaf' | 'mute';
  sign: string;
  module: number;
}

export const QUERY = ['Sun', 'Moon', 'Point', 'Repeat'] as const;
export const ACK = ['Point', 'Yes', 'No', 'Repeat'] as const;
export const ASSIST = [
  'Set',
  'Tap',
  'Cut',
  'Place',
  'Confirm',
  'Clear',
  'Point',
  'Leaf',
  'Star',
  'Wave',
  'On',
  'Off',
  'Up',
  'Down',
  'Left',
  'Right',
  'Oldest',
  'Smallest',
  ...SIGNS.filter((s) => /^\d+$/.test(s)),
];
