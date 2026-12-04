import { type Draft, shuffle } from './catalog';
import edition from './example-v5-2048.json';
import { type AuthoredFamily, PIANO_NOTES } from './shared';

const colors = ['red', 'green', 'blue', 'yellow'] as const;
const columnOrder = 'Columns: Red, Green, Blue, Yellow';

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
      { prompt: 'Row and lamp', marks: ['Row ' + (row + 1), 'Lamp: ' + lamp] },
      [
        [
          pianoPage,
          notes.map((key) => PIANO_NOTES.findIndex((note) => note === key)),
        ],
      ],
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
};
