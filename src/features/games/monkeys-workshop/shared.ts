import campaign from './campaign-v8.json';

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
  M31: 'Direction',
  M32: 'Calculator',
  M33: 'Switch',
  M34: 'Rotation',
  M35: 'Combination Lock',
  M36: 'Button',
  M37: 'Hot Keys',
  M38: 'Monkey Says',
  M39: 'Symbol Wheel',
  M40: 'Soundboard',
  M41: 'Morse',
  M42: 'Maze',
  M43: 'Rising Slider',
  M44: 'Pressure',
  M45: 'Alarm',
  M46: 'Balance',
} as const;

export type Family = keyof typeof FAMILIES;
export const AUTHORED_FAMILIES = [
  'M28',
  'M29',
  'M30',
  'M31',
  'M32',
  'M33',
  'M34',
  'M35',
  'M36',
  'M37',
  'M38',
  'M39',
  'M40',
  'M41',
  'M42',
] as const;
export type AuthoredFamily = (typeof AUTHORED_FAMILIES)[number];
export const HAZARD_FAMILIES = ['M43', 'M44', 'M45', 'M46'] as const;
export type HazardFamily = (typeof HAZARD_FAMILIES)[number];
export const FAMILY_IDS = Object.keys(FAMILIES) as Family[];
export const WORKSHOP_PROGRESS = 'monkeys-workshop-v2';

export type StagePool = 'E' | 'M' | 'H';
export type Cabin = 'minivan' | 'plane';

export const MISSIONS = campaign as {
  id: string;
  map: Cabin;
  seconds: number;
  strikes: number;
  kinds: (AuthoredFamily | StagePool)[];
  hazards: HazardFamily[];
  reward: number;
}[];

export interface WorkshopOptions {
  assist: boolean;
  rotate: boolean;
  maintenance: boolean;
  mission: number;
  kinds: Family[];
  hazards?: HazardFamily[];
  cabin?: Cabin;
  roleSwap?: boolean;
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

export function workshopOptions(
  value: unknown,
  authoredOnly = false,
): WorkshopOptions | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const inputKinds = raw.kinds;
  const hazards = HAZARD_FAMILIES.filter(
    (id) => Array.isArray(raw.hazards) && raw.hazards.includes(id),
  ).slice(0, 2);
  const kinds = (authoredOnly ? AUTHORED_FAMILIES : FAMILY_IDS).filter(
    (id) =>
      !HAZARD_FAMILIES.some((hazard) => hazard === id) &&
      Array.isArray(inputKinds) &&
      inputKinds.includes(id),
  );
  return {
    assist: !authoredOnly && raw.assist === true,
    rotate: !authoredOnly && raw.rotate === true,
    maintenance: raw.maintenance === true,
    mission: bounded(raw.mission, 1, MISSIONS.length, 1),
    kinds: kinds.length ? kinds : [...AUTHORED_FAMILIES],
    hazards,
    cabin: raw.cabin === 'plane' ? 'plane' : 'minivan',
    roleSwap: raw.roleSwap === true,
    count: Math.min(bounded(raw.count, 1, 6, 3), 6 - hazards.length),
    seconds: bounded(raw.seconds, 90, 600, 300),
    difficulty: bounded(raw.difficulty, 1, 3, 1),
    strikes: bounded(raw.strikes, 1, 8, 4),
  };
}

export type Control =
  | 'arrows'
  | 'symbol-wheel'
  | 'soundboard'
  | 'morse'
  | 'rising-slider'
  | 'pressure'
  | 'alarm'
  | 'stabilizer'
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
export const DIRECTIONS = ['up', 'right', 'down', 'left'] as const;

export interface Panel {
  id: number;
  family: Family;
  solved: boolean;
  control: Control;
  size: number;
  limit: number;
  values: number[];
  selected: number | null;
  stage?: number;
  tactile?: string;
  tone?: string;
  hazardLevel?: number;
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

export function rulebookSpread(instruction: string) {
  const matches = [...instruction.matchAll(/^Maze \d+: ([0-9a-f]{30})$/gm)];
  const text = instruction.replace(/^Maze \d+: [0-9a-f]{30}$/gm, '').trimEnd();
  const lines = text.split('\n');
  const columnLine = lines.findIndex((line) => line.startsWith('Columns: '));
  const rows = lines.slice(columnLine + 1).map((line) => {
    const separator = line.indexOf(': ');
    if (separator < 0) return [];
    return [
      line.slice(0, separator),
      ...line.slice(separator + 2).split(' | '),
    ];
  });
  const headers =
    columnLine < 0 ? [] : ['', ...lines[columnLine].slice(9).split(', ')];
  const table =
    headers.length &&
    rows.length &&
    rows.every((row) => row.length === headers.length)
      ? { headers, rows }
      : undefined;
  const notes =
    !table &&
    !matches.length &&
    lines.length > 1 &&
    !text.startsWith('When the panel shows')
      ? lines.slice(1).join('\n')
      : '';
  return {
    text: table
      ? lines.slice(0, columnLine).join('\n')
      : notes
        ? lines[0]
        : text,
    maps: matches.map((match) => match[1]),
    table,
    notes,
  };
}

export function mazeWalls(mask: string) {
  const walls: [number, number, number, number][] = [];
  for (const [i, cell] of Array.from(mask).entries()) {
    const x = i % 6;
    const y = Math.floor(i / 6);
    const openings = parseInt(cell, 16);
    if (!(openings & 1)) walls.push([x, y, x + 1, y]);
    if (!(openings & 8)) walls.push([x, y, x, y + 1]);
    if (x === 5) walls.push([6, y, 6, y + 1]);
    if (y === 4) walls.push([x, 5, x + 1, 5]);
  }
  return walls;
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
  startedAt?: number;
}

export const REACTIONS = [
  'Quiet',
  'Middle finger',
  'Confused',
  'No',
  'Yes',
  'Repeat',
  'Point',
] as const;
export const EMOTES = [
  ...REACTIONS,
  ...Array.from({ length: 10 }, (_, i) => String(i + 1)),
];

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
