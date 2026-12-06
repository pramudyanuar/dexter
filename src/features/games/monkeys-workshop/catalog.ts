import {
  type AuthoredFamily,
  type Clue,
  type Control,
  type Family,
  type HazardFamily,
  PIANO_NOTES,
} from './shared';

type Variant = [rule: string, target: number[]];
export interface PuzzleStage {
  clue: Clue;
  target: number[];
  tactile?: string;
  probe?: number;
  glyphs?: string[];
}
export type Draft = [
  control: Control,
  size: number,
  limit: number,
  clue: Omit<Clue, 'badge'>,
  alternatives: [Variant, Variant?],
  extra?: {
    walls?: number[];
    links?: [number, number][];
    origin?: number;
    stages?: PuzzleStage[];
    tactile?: string;
    retryStage?: boolean;
    codes?: string[];
  },
];

export const range = (n: number) => Array.from({ length: n }, (_, i) => i);

export function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

const glyphs = [
  'Leaf',
  'Star',
  'Wave',
  'Ring',
  'Cross',
  'Fruit',
  'Shell',
  'Cloud',
  'Acorn',
];
const reverse = <T>(items: T[]) => [...items].reverse();
const names = (items: number[]) => items.map((i) => glyphs[i]);
const numbers = (items: number[]) => items.map((i) => String(i + 1));

type Expansion = Exclude<
  Family,
  | AuthoredFamily
  | HazardFamily
  | 'M01'
  | 'M02'
  | 'M03'
  | 'M04'
  | 'M05'
  | 'M06'
  | 'M07'
  | 'M08'
>;

export const expansion: Record<
  Expansion,
  (rng: () => number, d: number) => Draft
> = {
  M25(rng, d) {
    const size = d + 3;
    const ratings = shuffle(range(size), rng);
    return [
      'cables',
      size,
      2,
      {
        prompt: 'Cable ratings in order from left to right',
        marks: numbers(ratings),
      },
      [
        [
          'Cut both cables with the lowest ratings. Either order works.',
          [ratings.indexOf(0), ratings.indexOf(1)],
        ],
        [
          'Cut both cables with the highest ratings. Either order works.',
          [ratings.indexOf(size - 1), ratings.indexOf(size - 2)],
        ],
      ],
    ];
  },
  M26(rng, d) {
    const size = PIANO_NOTES.length;
    const melody = shuffle(range(size), rng).slice(0, d + 2);
    return [
      'piano',
      size,
      melody.length,
      {
        prompt: 'Read the reference notes from left to right',
        marks: melody.map((index) => PIANO_NOTES[index]),
      },
      [
        [
          'Play the key immediately to the right of each reference note, from left to right. Wrap from B to C.',
          melody.map((index) => (index + 1) % size),
        ],
        [
          'Play the key immediately to the left of each reference note, from left to right. Wrap from C to B.',
          melody.map((index) => (index + size - 1) % size),
        ],
      ],
    ];
  },
  M27(rng, d) {
    const size = 4;
    const limit = d * 2 + 4;
    const references = shuffle(range(limit), rng).slice(0, size);
    return [
      'counters',
      size,
      limit,
      {
        prompt: 'Reference digits for counters 1–4, left to right',
        marks: references.map(String),
      },
      [
        [
          `Set each counter to its reference digit plus one. Wrap from ${limit - 1} to 0, then confirm.`,
          references.map((digit) => (digit + 1) % limit),
        ],
        [
          `Set each counter to its reference digit minus one. Wrap from 0 to ${limit - 1}, then confirm.`,
          references.map((digit) => (digit + limit - 1) % limit),
        ],
      ],
    ];
  },
  M09(rng, d) {
    const w = d === 1 ? 2 : 3;
    const size = w * w;
    const sample = shuffle(range(size), rng);
    const mirror = (i: number, rows: boolean) =>
      rows
        ? (w - 1 - Math.floor(i / w)) * w + (i % w)
        : Math.floor(i / w) * w + w - 1 - (i % w);
    return [
      'swap',
      size,
      w,
      {
        prompt:
          'Sample mosaic in row order. Starting token marks follow the key below.',
        marks: names(sample),
        grid: w,
        key: names(range(size)),
      },
      [
        [
          'Mirror rows: rebuild the sample upside down, keeping each row in the same order.',
          range(size).map((i) => sample[mirror(i, true)]),
        ],
        [
          'Mirror columns: rebuild the sample with each row reversed.',
          range(size).map((i) => sample[mirror(i, false)]),
        ],
      ],
    ];
  },
  M10(rng, d) {
    const w = d + 3;
    const size = w * w;
    const row = 1 + Math.floor(rng() * (w - 2));
    const left = row * w;
    const right = row * w + w - 1;
    const wall = shuffle(range(w - 2), rng)
      .slice(0, d)
      .map((i) => (i + 1) * w + 1);
    return [
      'maze',
      size,
      w,
      {
        prompt:
          'Guide the courier from the top-left cell to the lower-right exit. Visit the badge checkpoint first.',
        marks: range(size).map((i) =>
          i === 0
            ? 'Start'
            : i === size - 1
              ? 'Exit'
              : wall.includes(i)
                ? 'Wall'
                : i === left
                  ? 'Leaf'
                  : i === right
                    ? 'Star'
                    : 'Open',
        ),
        grid: w,
      },
      [
        [
          'Leaf checkpoint: visit Leaf before going to the exit.',
          [left, size - 1],
        ],
        [
          'Star checkpoint: visit Star before going to the exit.',
          [right, size - 1],
        ],
      ],
      { walls: wall, origin: 0 },
    ];
  },
  M11(rng, d) {
    const beats = [
      ...shuffle(range(4), rng),
      ...range(d - 1).map(() => Math.floor(rng() * 4)),
    ].slice(0, d + 2);
    return [
      'rhythm',
      4,
      8,
      {
        prompt: 'Beat pads; enter the pattern at your own pace',
        marks: numbers(beats),
        replay: true,
      },
      [
        ['Forward: keep beat order, then confirm the group.', beats],
        [
          'Reverse: play the beat order backward, then confirm the group.',
          reverse(beats),
        ],
      ],
    ];
  },
  M12(rng, d) {
    const size = d === 1 ? 2 : 3;
    const indices = shuffle(range(6), rng).slice(0, size);
    return [
      'gears',
      size,
      6,
      {
        prompt: 'Reference glyph on each gear',
        marks: names(indices),
        key: glyphs.slice(0, 6),
      },
      [
        [
          'Rotate right: for each glyph, set its gear to the next glyph on the ring, wrapping after Fruit.',
          indices.map((i) => (i + 1) % 6),
        ],
        [
          'Rotate left: for each glyph, set its gear to the previous glyph on the ring, wrapping before Leaf.',
          indices.map((i) => (i + 5) % 6),
        ],
      ],
    ];
  },
  M13(rng, d) {
    const word = shuffle(range(6), rng).slice(0, d + 2);
    return [
      'code',
      6,
      5,
      {
        prompt: 'Word on the code wheel',
        marks: names(word),
        key: glyphs.slice(0, 6),
      },
      [
        [
          'Rotate right: use the alphabet Leaf, Star, Wave, Ring, Cross, Fruit. Replace each glyph with the next alphabet position (wrap).',
          word.map((i) => (i + 1) % 6),
        ],
        [
          'Rotate left: use the same alphabet and replace each glyph with the previous position (wrap).',
          word.map((i) => (i + 5) % 6),
        ],
      ],
    ];
  },
  M14(rng, d) {
    const start = 2 + Math.floor(rng() * 5);
    const step = d + 1;
    const length = d + 3;
    const last = start + (length - 1) * step;
    const candidates = shuffle(
      range(d + 2).map((i) => last + (i + 1) * step),
      rng,
    );
    return [
      'choice',
      candidates.length,
      1,
      {
        prompt:
          'Sequence ' +
          range(length)
            .map((i) => start + i * step)
            .join(' · ') +
          ' · ?. Tiles in position order:',
        marks: candidates.map(String),
      },
      [
        [
          'Forward: extend the constant difference by one term.',
          [candidates.indexOf(last + step)],
        ],
        [
          'Forward Two: skip one term, then select the following term.',
          [candidates.indexOf(last + 2 * step)],
        ],
      ],
    ];
  },
  M15(rng, d) {
    const weights = shuffle(
      range(d + 3).map((i) => 2 ** i),
      rng,
    );
    return [
      'balance',
      weights.length,
      2,
      {
        prompt: 'Weight dots and shapes on the blocks',
        marks: weights.map(
          (weight) =>
            weight +
            ' dots · ' +
            (weight === 2 ? 'Circle' : weight === 1 ? 'Triangle' : 'Square'),
        ),
      },
      [
        [
          'Set weight 6, including the circle. Put the matching blocks on the platform.',
          weights.map((w) => Number(w === 2 || w === 4)),
        ],
        [
          'Set weight 9, including the triangle. Put the matching blocks on the platform.',
          weights.map((w) => Number(w === 1 || w === 8)),
        ],
      ],
    ];
  },
  M16(rng, d) {
    const size = d + 5;
    const nodes = shuffle(range(size), rng);
    const [start, split, upper, lower, merge, exit, ...extras] = nodes;
    const branchA = [start, split, upper, ...extras, merge, exit];
    const branchB = [start, split, lower, merge, exit];
    const edges = (nodes: number[]) =>
      nodes.slice(1).map((n, i): [number, number] => [nodes[i], n]);
    const links = [...edges(branchA), ...edges(branchB)];
    return [
      'path',
      size,
      size,
      {
        prompt: `Start at ${start + 1}. Exit at ${exit + 1}. Paths run from left to right in each pair.`,
        marks: [
          ...links.map(([a, b]) => `${a + 1} → ${b + 1}`),
          `Leaf at ${upper + 1}`,
          `Star at ${lower + 1}`,
        ],
      },
      [
        ['Leaf path: trace the route through Leaf, then confirm.', branchA],
        ['Star path: trace the route through Star, then confirm.', branchB],
      ],
      { links, origin: start },
    ];
  },
  M17(rng, d) {
    const w = d === 3 ? 5 : 3;
    const middle = Math.floor(w / 2);
    const origin = middle * w + middle;
    const mark = Math.floor(rng() * 3);
    const word = ['Leaf', 'Star', 'Wave'][mark];
    const offset = [1, w, w + 1][mark];
    return [
      'cursor',
      w * w,
      w,
      {
        prompt: 'Origin is the center. Apply the displacement for this symbol.',
        marks: [word],
        grid: w,
        key: ['Horizontal: left/right', 'Vertical: up/down'],
      },
      [
        [
          'Move right for Leaf, down for Star, or right then down for Wave. Confirm.',
          [origin + offset],
        ],
        [
          'Move left for Leaf, up for Star, or left then up for Wave. Confirm.',
          [origin - offset],
        ],
      ],
      { origin },
    ];
  },
  M18(rng, d) {
    const size = d + 3;
    const marks = shuffle(glyphs.slice(0, size), rng);
    const state = marks.map((s) => glyphs.indexOf(s) % 2);
    return [
      'switches',
      size,
      2,
      { prompt: 'Switch glyphs in bank order', marks },
      [
        ['Set ON for Star, Ring, Fruit. Set the others OFF. Confirm.', state],
        [
          'Set OFF for Star, Ring, Fruit. Set the others ON. Confirm.',
          state.map((i) => 1 - i),
        ],
      ],
    ];
  },
  M19(rng, d) {
    const size = d + 3;
    const marks = shuffle(range(size), rng);
    const ages = shuffle(range(size), rng);
    if (marks.every((m, i) => m === size - 1 - ages[i]))
      [ages[0], ages[1]] = [ages[1], ages[0]];
    return [
      'order',
      size,
      size,
      {
        prompt: 'Token size and age marks in position order',
        marks: marks.map((s, i) => `Size ${s + 1} · age ${ages[i] + 1}`),
      },
      [
        [
          'Sort by size, smallest to largest. Confirm.',
          range(size).map((i) => marks.indexOf(i)),
        ],
        [
          'Sort by age, oldest (highest) to youngest. Confirm.',
          reverse(range(size)).map((i) => ages.indexOf(i)),
        ],
      ],
    ];
  },
  M20(rng, d) {
    const size = d + 2;
    const left = shuffle(range(size), rng);
    const right = shuffle(range(size), rng);
    return [
      'sort',
      size,
      size,
      {
        prompt: 'Read the token and slot marks side by side',
        marks: left.map(
          (l, i) =>
            `Token ${i + 1}: ${glyphs[l]} · Slot ${i + 1}: ${glyphs[right[i]]}`,
        ),
        key: names(range(size)),
      },
      [
        [
          'Pair each token with the slot carrying the same glyph.',
          left.map((i) => right.indexOf(i)),
        ],
        [
          'Pair each token with the next glyph from the visible key, wrapping to the first glyph.',
          left.map((i) => right.indexOf((i + 1) % size)),
        ],
      ],
    ];
  },
  M21(rng, d) {
    const size = d === 3 ? 3 : 2;
    const entries = shuffle(range(4), rng).slice(0, size);
    return [
      'rotor',
      size,
      4,
      {
        prompt: 'Passage entrances on the rings, from inner to outer',
        marks: numbers(entries),
        key: ['Four detents per ring', 'Exit 2 or 4'],
      },
      [
        [
          'Set each ring to reach exit 2. Subtract entrance from 2, wrap to 0–3, then add 1 for the detent.',
          entries.map((i) => (5 - i) % 4),
        ],
        [
          'Set each ring to reach exit 4. Subtract entrance from 4, wrap to 0–3, then add 1 for the detent.',
          entries.map((i) => (7 - i) % 4),
        ],
      ],
    ];
  },
  M22(rng, d) {
    const size = d + 1;
    const output = range(size).map(() => Number(rng() > 0.5));
    return [
      'switches',
      size,
      2,
      {
        prompt: 'Target tiles on the logic toy',
        marks: output.map((i) => (i ? 'Raised' : 'Flat')),
      },
      [
        [
          'Forward gate: OFF gives flat, ON gives raised. Match every tile.',
          output,
        ],
        [
          'Reverse gate: OFF gives raised, ON gives flat. Match every tile.',
          output.map((i) => 1 - i),
        ],
      ],
    ];
  },
  M23(rng, d) {
    const a = shuffle(range(5), rng).slice(0, d + 1);
    const b = shuffle(
      range(5).filter((v) => v !== a[0]),
      rng,
    ).slice(0, d + 1);
    return [
      'pads',
      5,
      1,
      {
        prompt: 'Two pulses per pair: first display / second display',
        marks: a.map((i, index) => `${i + 1} / ${b[index] + 1}`),
        replay: true,
      },
      [
        [
          'Alternate the two displays, taking the first display before the second in each pair.',
          a.flatMap((n, i) => [n, b[i]]),
        ],
        [
          'Alternate the two displays, taking the second display before the first in each pair.',
          a.flatMap((n, i) => [b[i], n]),
        ],
      ],
    ];
  },
  M24(rng, d) {
    const keys = shuffle(range(4), rng).slice(0, d + 1);
    const bars = shuffle(range(4), rng).slice(0, 2);
    const cross = rng() < 0.5;
    const detents = (reverse: boolean) =>
      bars.map((i) => (i + (reverse ? 1 : 0)) % 4);
    return [
      'relay',
      4,
      keys.length,
      {
        prompt:
          'First badge controls keypad order. Second badge controls the slider offset. For second badge, Match means it equals the first.',
        marks: [
          'Keys: ' + numbers(keys).join(' → '),
          'Tracks: ' + numbers(bars).join(' · '),
          cross ? 'Second badge: Opposite' : 'Second badge: Match',
        ],
      },
      [
        [
          'Keys: Forward. Tracks: use marks as detents if the second badge is this one. Otherwise rotate right by one.',
          [...keys, ...detents(cross)],
        ],
        [
          'Keys: Reverse. Tracks: rotate marks right by one if the second badge is this one. Otherwise use marks as detents.',
          [...reverse(keys), ...detents(!cross)],
        ],
      ],
    ];
  },
};
