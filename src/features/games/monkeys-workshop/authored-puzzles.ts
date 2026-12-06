import { type Draft, type PuzzleStage, range, shuffle } from './catalog';
import edition from './example-v5-2048.json';
import {
  type AuthoredFamily,
  type Control,
  DIRECTIONS,
  PIANO_NOTES,
} from './shared';

const colors = ['red', 'green', 'blue', 'yellow'] as const;
const columnOrder = 'Columns: Red, Green, Blue, Yellow';
const draw = <T>(pool: readonly T[], rng: () => number) =>
  pool[Math.floor(rng() * pool.length)];
const digit = (max: number, rng: () => number) => 1 + Math.floor(rng() * max);
const arrow = (name: string) =>
  DIRECTIONS.findIndex((direction) => direction === name);
const table = (
  instruction: string,
  cells: Record<string, Record<(typeof colors)[number], string | number>>,
) =>
  [
    instruction,
    columnOrder,
    ...Object.entries(cells).map(
      ([key, row]) =>
        key + ': ' + colors.map((color) => row[color]).join(' | '),
    ),
  ].join('\n');
const directionPage = table(
  'Find the tactile digit and lamp. Press that arrow. Repeat for four stages.',
  edition.direction,
);
const rotationPage = table(
  'Use the tactile digits for the two dials and the shared lamp. Turn to both arrows and confirm. Repeat for two stages.',
  edition.direction,
);
const calculatorPage = table(
  'Enter the equation result and confirm. Then enter one digit from the parity and lamp table, and confirm again.',
  edition.calculator,
);
const switchPage = [
  'Match the lamp sequence. Test each tactile digit against its predicate. True means up. False means down. Set all four switches and confirm.',
  ...edition.switch.map(
    (preset) =>
      preset.lamp_order.join(' ') + ': ' + preset.predicates.join(' '),
  ),
].join('\n');
const lockPage = table(
  'Look up the glyph and lamp for each ring. Set each ring to its digit, then confirm.',
  edition.lock,
);
const buttonPage = [
  'Press each button exactly the number of times shown for its lamp color. Leave zero untouched.',
  ...colors.map((color) => color + ': ' + edition.button[color]),
].join('\n');
const hotKeysPage = table(
  'Find the displayed digit and the warm key color. Press the returned color. Repeat for four stages.',
  edition['hot-keys'],
);
const monkeySaysPage = table(
  'For each stage, find the response to its cue color. Replay the previous responses before pressing the new response.',
  edition['monkey-says'],
);
const symbolPage = [
  'Turn the wheel until it chimes. Find the visible glyph and the current stage. Press the returned color.',
  'Columns: Stage 1, Stage 2, Stage 3, Stage 4',
  ...Object.entries(edition.symbol).map(
    ([glyph, row]) =>
      glyph.replaceAll('_', ' ') + ': ' + Object.values(row).join(' | '),
  ),
].join('\n');
const soundboardPage = [
  'Probe until a pad chimes. Use its tactile digit and lamp. Select exactly those pads and confirm. Pad numbers run left to right, top to bottom.',
  columnOrder,
  ...Object.entries(edition.soundboard).map(
    ([number, row]) =>
      number + ': ' + colors.map((color) => row[color].join('')).join(' | '),
  ),
].join('\n');
const morsePage = [
  'Listen to each slot. Look up its five beats. Set each counter to the matching digit and confirm.',
  ...Object.entries(edition.morse).map(
    ([number, pattern]) => number + ': ' + pattern,
  ),
].join('\n');
const mazeMaps = Object.entries(edition.maze).map(([id, map]) => {
  const at = ([x, y]: number[]) => x + y * map.width;
  const links: [number, number][] = map.open_edges.map(([a, b]) => [
    at(a),
    at(b),
  ]);
  const openings = Array<number>(map.width * map.height).fill(0);
  for (const [a, b] of links) {
    const spine = Math.abs(a - b) === 1 ? 1 : map.width;
    openings[Math.min(a, b)] |= spine === 1 ? 2 : 4;
    openings[Math.max(a, b)] |= spine === 1 ? 8 : 1;
  }
  return {
    id,
    links,
    start: at(map.start),
    goal: at(map.goal),
    width: map.width,
    openings,
  };
});
const mazePage = [
  'Use the tactile map number. Follow the open paths from the start to the destination. Up is toward the top of the panel.',
  ...mazeMaps.map(
    (map) =>
      'Maze ' +
      map.id +
      ': ' +
      map.openings.map((n) => n.toString(16)).join(''),
  ),
].join('\n');

function staged(
  control: Control,
  size: number,
  limit: number,
  page: string,
  stages: PuzzleStage[],
  retryStage = false,
): Draft {
  return [
    control,
    size,
    limit,
    stages[0].clue,
    [[page, stages[0].target]],
    { stages, retryStage },
  ];
}

function direction(digit: number, lamp: (typeof colors)[number]) {
  return arrow(
    edition.direction[String(digit) as keyof typeof edition.direction][lamp],
  );
}

const tests = {
  odd: (n: number) => n % 2 === 1,
  even: (n: number) => n % 2 === 0,
  '>=5': (n: number) => n >= 5,
  '<4': (n: number) => n < 4,
  '<=3': (n: number) => n <= 3,
  '>6': (n: number) => n > 6,
  '<5': (n: number) => n < 5,
  '>=7': (n: number) => n >= 7,
};

const cablePage = [
  'Count the cables. Read the lamp color and look up which cable color to cut. Cut that cable once.',
  columnOrder,
  ...Object.entries(edition.cable).map(
    ([count, row]) =>
      count + ': ' + colors.map((color) => row[color]).join(' | '),
  ),
].join('\n');
const pianoPage = [
  'Use the row number and lamp to find four notes. Play them in order. The keys run C D E F G A B from left to right.',
  columnOrder,
  ...Object.entries(edition.piano).map(
    ([number, row]) =>
      number + ': ' + colors.map((color) => row[color].join('')).join(' | '),
  ),
].join('\n');
const sliderPage = [
  'Use the color of each rail to choose an endpoint. Move each slider all the way to that end.',
  ...colors.map((color) => color + ' → ' + edition.colorSlider[color]),
].join('\n');

export const authoredPuzzles: Record<
  AuthoredFamily,
  (rng: () => number) => Draft
> = {
  M28(rng) {
    const size = rng() < 0.5 ? 3 : 4;
    const lamp = colors[Math.floor(rng() * colors.length)];
    const target = edition.cable[size][lamp];
    const wires = shuffle(
      [
        target,
        ...shuffle(
          colors.filter((color) => color !== target),
          rng,
        ).slice(0, size - 1),
      ],
      rng,
    );
    return [
      'cables',
      size,
      1,
      {
        prompt: 'Lamp and cable colors, left to right',
        marks: ['Lamp: ' + lamp, ...wires],
      },
      [[cablePage, [wires.indexOf(target)]]],
    ];
  },
  M29(rng) {
    const rows = Object.values(edition.piano);
    const row = Math.floor(rng() * rows.length);
    const lamp = colors[Math.floor(rng() * colors.length)];
    const notes = rows[row][lamp];
    return [
      'piano',
      PIANO_NOTES.length,
      notes.length,
      { prompt: 'Piano lamp', marks: ['Lamp: ' + lamp] },
      [
        [
          pianoPage,
          notes.map((key) => PIANO_NOTES.findIndex((note) => note === key)),
        ],
      ],
      { tactile: 'Piano row ' + (row + 1) },
    ];
  },
  M30(rng) {
    const rails = shuffle(colors, rng);
    return [
      'sliders',
      rails.length,
      3,
      { prompt: 'Rail colors, left to right', marks: rails },
      [
        [
          sliderPage,
          rails.map((color) => (edition.colorSlider[color] === 'up' ? 0 : 2)),
        ],
      ],
    ];
  },
  M31(rng) {
    return staged(
      'arrows',
      4,
      1,
      directionPage,
      range(4).map(() => {
        const number = digit(9, rng);
        const lamp = draw(colors, rng);
        return {
          clue: { prompt: 'Direction lamp', marks: [lamp] },
          tactile: 'Digit ' + number,
          target: [direction(number, lamp)],
        };
      }),
    );
  },
  M32(rng) {
    const left = digit(19, rng);
    const right = digit(10, rng);
    const sum = left + right;
    const parity = sum % 2 ? 'odd' : 'even';
    const lamp = draw(colors, rng);
    return staged(
      'digits',
      10,
      2,
      calculatorPage,
      [
        {
          clue: { prompt: 'Enter the result', marks: [left + ' + ' + right] },
          target: Array.from(String(sum), Number),
        },
        {
          clue: {
            prompt: 'Look up the parity and lamp',
            marks: [parity, lamp],
          },
          target: [edition.calculator[parity][lamp]],
        },
      ],
      true,
    );
  },
  M33(rng) {
    const preset = draw(edition.switch, rng);
    const digits = range(4).map(() => digit(9, rng));
    const predicates = preset.predicates as (keyof typeof tests)[];
    return [
      'switches',
      4,
      2,
      {
        prompt: 'Switch lamps from left to right',
        marks: preset.lamp_order,
      },
      [
        [
          switchPage,
          digits.map((number, i) => Number(tests[predicates[i]](number))),
        ],
      ],
      { tactile: 'Switch digits: ' + digits.join(' · ') },
    ];
  },
  M34(rng) {
    return staged(
      'dials',
      2,
      4,
      rotationPage,
      range(2).map(() => {
        const digits = [digit(9, rng), digit(9, rng)];
        const lamp = draw(colors, rng);
        return {
          clue: { prompt: 'Shared rotation lamp', marks: [lamp] },
          tactile: 'Dial digits: ' + digits.join(' · '),
          target: digits.map((number) => direction(number, lamp)),
        };
      }),
    );
  },
  M35(rng) {
    const glyphs = Object.keys(edition.lock) as (keyof typeof edition.lock)[];
    const pairs = range(4).map(() => ({
      glyph: draw(glyphs, rng),
      lamp: draw(colors, rng),
    }));
    return [
      'dials',
      4,
      9,
      {
        prompt: 'Ring glyphs and lamps from left to right',
        marks: pairs.map(
          ({ glyph, lamp }) => glyph.replaceAll('_', ' ') + ' · ' + lamp,
        ),
      },
      [
        [
          lockPage,
          pairs.map(({ glyph, lamp }) => edition.lock[glyph][lamp] - 1),
        ],
      ],
    ];
  },
  M36(rng) {
    const lamps = shuffle(colors, rng);
    return [
      'counters',
      4,
      10,
      { prompt: 'Button lamp colors from left to right', marks: lamps },
      [[buttonPage, lamps.map((color) => edition.button[color])]],
    ];
  },
  M37(rng) {
    return staged(
      'pads',
      4,
      1,
      hotKeysPage,
      range(4).map(() => {
        const number = digit(9, rng);
        const warm = draw(colors, rng);
        const keys = shuffle(colors, rng);
        const output =
          edition['hot-keys'][
            String(number) as keyof (typeof edition)['hot-keys']
          ][warm];
        return {
          clue: {
            prompt: 'Digit / warm key / keys in position order',
            marks: [String(number), warm, ...keys],
          },
          target: [keys.findIndex((color) => color === output)],
        };
      }),
    );
  },
  M38(rng) {
    const keys = shuffle(colors, rng);
    const responses: number[] = [];
    return staged(
      'pads',
      4,
      4,
      monkeySaysPage,
      Object.values(edition['monkey-says']).map((row) => {
        const cue = draw(colors, rng);
        responses.push(keys.findIndex((color) => color === row[cue]));
        return {
          clue: {
            prompt: 'Cue color, then key colors in position order',
            marks: [cue, ...keys],
          },
          target: [...responses],
        };
      }),
      true,
    );
  },
  M39(rng) {
    const glyphs = Object.keys(
      edition.symbol,
    ) as (keyof typeof edition.symbol)[];
    return staged(
      'symbol-wheel',
      3,
      5,
      symbolPage,
      range(4).map((stage) => {
        const order = shuffle(glyphs, rng).slice(0, 5);
        const probe = digit(4, rng);
        const keys = shuffle(['red', 'green', 'yellow'], rng);
        const output = Object.values(edition.symbol[order[probe]])[stage];
        return {
          clue: { prompt: 'Wheel glyph and button colors', marks: keys },
          glyphs: order.map((glyph) => glyph.replaceAll('_', ' ')),
          probe,
          target: [keys.indexOf(output)],
        };
      }),
    );
  },
  M40(rng) {
    const rows = Object.values(edition.soundboard);
    const number = digit(rows.length, rng);
    const lamp = draw(colors, rng);
    return staged('soundboard', 9, 9, soundboardPage, [
      {
        clue: { prompt: 'Source lamp', marks: [lamp] },
        tactile: 'Source digit ' + number,
        probe: digit(9, rng) - 1,
        target: rows[number - 1][lamp].map((n) => n - 1),
      },
    ]);
  },
  M41(rng) {
    const target = range(4).map(() => Math.floor(rng() * 10));
    return [
      'morse',
      4,
      10,
      { prompt: 'The visible counters', marks: [] },
      [[morsePage, target]],
      {
        codes: target.map(
          (n) => edition.morse[String(n) as keyof typeof edition.morse],
        ),
      },
    ];
  },
  M42(rng) {
    const map = draw(mazeMaps, rng);
    return [
      'maze',
      map.openings.length,
      map.width,
      { prompt: 'Marker and destination', marks: [] },
      [[mazePage, [map.goal]]],
      { origin: map.start, links: map.links, tactile: 'Map ' + map.id },
    ];
  },
};
