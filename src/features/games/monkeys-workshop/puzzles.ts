import type {
  Clue,
  Family,
  Panel,
  Rules,
} from '@/features/games/monkeys-workshop/shared';

import { authoredPuzzles } from './authored-puzzles';
import { type Draft, expansion, range, shuffle } from './catalog';
import { type HazardProgress, hazardPuzzles, hazardStart } from './chaos';
import { initialValues, operateExtra } from './mechanics';

export interface Puzzle {
  panel: Panel;
  clue: Clue;
  rules: Rules;
  target: number[];
  extra?: Draft[5];
  hazard?: HazardProgress;
}

const reversed = (items: number[]) => [...items].reverse();
const patterns = ['Stripe', 'Dot', 'Wave', 'Cross', 'Ring', 'Zigzag'];
const symbols = ['Leaf', 'Star', 'Wave', 'Ring', 'Cross', 'Fruit'];
const shapes = ['Triangle', 'Circle', 'Square', 'Diamond', 'Star'];

const registry: Record<Family, (rng: () => number, d: number) => Draft> = {
  ...expansion,
  ...authoredPuzzles,
  ...hazardPuzzles,
  M01(rng, d) {
    const size = d + 3;
    const ribbons = shuffle(patterns.slice(0, size), rng);
    const order = patterns.slice(0, d + 1).map((name) => ribbons.indexOf(name));
    return [
      'ribbons',
      size,
      1,
      { prompt: 'Ribbon patterns from left to right', marks: ribbons },
      [
        [
          'Forward: Stripe, Dot, Wave, Cross. Use the first ' +
            order.length +
            ' patterns.',
          order,
        ],
        [
          'Reverse: take the first ' +
            order.length +
            ' of Stripe, Dot, Wave, Cross, then reverse.',
          reversed(order),
        ],
      ],
    ];
  },
  M02(rng, d) {
    const keys = shuffle(symbols, rng);
    const order = symbols
      .slice(0, d === 3 ? 6 : d + 2)
      .map((s) => keys.indexOf(s));
    const recipe = symbols.slice(0, order.length).join(', ');
    return [
      'keys',
      keys.length,
      1,
      { prompt: 'Key symbols in position order', marks: keys },
      [
        ['Forward: ' + recipe, order],
        ['Reverse: ' + recipe, reversed(order)],
      ],
    ];
  },
  M03(rng, d) {
    const marks = shuffle(symbols, rng).slice(0, d + 1);
    const order = marks.map((s) => symbols.indexOf(s) % 4);
    return [
      'dials',
      marks.length,
      4,
      { prompt: 'Dial markers from left to right', marks },
      [
        [
          'Set Leaf/Ring to detents 1/4. Set Star/Cross to 2/1. Set Wave/Fruit to 3/2.',
          order,
        ],
        [
          'Rotate right: Leaf/Ring to 2/1, Star/Cross to 3/2, Wave/Fruit to 4/3.',
          order.map((i) => (i + 1) % 4),
        ],
      ],
    ];
  },
  M04(rng, d) {
    const a = 4 + Math.floor(rng() * 7);
    const b = 1 + Math.floor(rng() * 3);
    const plus = rng() < 0.5;
    const sign = plus ? 1 : -1;
    const factor = d === 1 ? 1 : 2;
    const c = d === 3 ? 1 : 0;
    const digits = (n: number) => Array.from(String(n), Number);
    const suffix =
      (factor === 2 ? ', then double' : '') +
      (c ? ' (add the bonus to B before calculating)' : '');
    return [
      'digits',
      10,
      3,
      {
        prompt:
          'Use the displayed operation for Forward and its opposite for Reverse',
        marks: [
          String(a),
          plus ? 'Add' : 'Subtract',
          String(b),
          ...(c ? ['Bonus 1 on tile B'] : []),
        ],
      },
      [
        [
          'Forward: apply the pictured operation to A and B' + suffix,
          digits((a + sign * (b + c)) * factor),
        ],
        [
          'Reverse: swap Add/Subtract, then apply to A and B' + suffix,
          digits((a - sign * (b + c)) * factor),
        ],
      ],
    ];
  },
  M05(rng, d) {
    const order = [
      ...shuffle(range(4), rng).slice(0, 3),
      ...range(d - 1).map(() => Math.floor(rng() * 4)),
    ];
    if (order[0] === order.at(-1)) order[order.length - 1] = (order[0] + 1) % 4;
    return [
      'pads',
      4,
      1,
      {
        prompt: 'Flash pattern',
        marks: order.map((i) => String(i + 1)),
        replay: true,
      },
      [
        ['Reverse: read the pulses from last to first.', reversed(order)],
        ['Forward: repeat the pulse order.', order],
      ],
    ];
  },
  M06(rng, d) {
    const size = d + 2;
    const marks = shuffle(shapes.slice(0, size), rng);
    const order = marks.map((s) => shapes.indexOf(s));
    return [
      'sort',
      size,
      size,
      { prompt: 'Token shapes from left to right', marks },
      [
        [
          'Forward: slot order Triangle, Circle, Square, Diamond, Star. Use the first ' +
            size +
            '.',
          order,
        ],
        [
          'Rotate right: use that same order, but advance each slot by one, wrapping at the end.',
          order.map((i) => (i + 1) % size),
        ],
      ],
    ];
  },
  M07(rng, d) {
    const width = d === 3 ? 4 : 3;
    const size = width * width;
    const order = shuffle(
      range(size).filter((i) => width % 2 === 0 || i !== 4),
      rng,
    ).slice(0, d + 2);
    return [
      'grid',
      size,
      width,
      {
        prompt: 'Marked cells in display order',
        marks: order.map((i) => String(i + 1)),
        grid: width,
        replay: true,
      },
      [
        [
          'Mirror rows: swap top and bottom. Keep columns and the order of marks.',
          order.map(
            (i) => (width - 1 - Math.floor(i / width)) * width + (i % width),
          ),
        ],
        [
          'Mirror columns: swap left and right. Keep rows and the order of marks.',
          order.map(
            (i) => Math.floor(i / width) * width + width - 1 - (i % width),
          ),
        ],
      ],
    ];
  },
  M08(rng, d) {
    const limit = d + 2;
    const marks = shuffle(patterns.slice(0, limit), rng).slice(0, d + 1);
    const order = marks.map((s) => patterns.indexOf(s));
    return [
      'sliders',
      marks.length,
      limit,
      { prompt: 'Track markers from top to bottom', marks },
      [
        [
          'Forward: Stripe, Dot, Wave, Cross, Ring map to detents in ascending order starting at 1.',
          order,
        ],
        [
          'Rotate right: use the same map, but move one detent right and wrap at the end.',
          order.map((i) => (i + 1) % limit),
        ],
      ],
    ];
  },
};

export function generate(
  family: Family,
  id: number,
  difficulty: number,
  rng: () => number,
): Puzzle {
  const [control, size, limit, clue, variants, extra] = registry[family](
    rng,
    difficulty,
  );
  const badge = rng() < 0.5 ? 'Sun' : 'Moon';
  const [first, other] = variants;
  const [sun, moon] =
    other && rng() >= 0.5 ? [other, first] : [first, other ?? first];
  const [instruction, target] = badge === 'Sun' ? sun : moon;
  const singleRule =
    !other ||
    control === 'cables' ||
    control === 'piano' ||
    control === 'counters';
  return {
    panel: {
      id,
      family,
      control,
      size,
      limit,
      solved: false,
      selected: null,
      tactile:
        control === 'soundboard'
          ? undefined
          : (extra?.stages?.[0].tactile ?? extra?.tactile),
      stage: extra?.stages ? 0 : undefined,
      values:
        family === 'M30'
          ? Array<number>(size).fill(1)
          : initialValues(control, size, extra?.origin),
    },
    extra,
    hazard: Object.hasOwn(hazardPuzzles, family)
      ? { ...hazardStart }
      : undefined,
    clue: singleRule ? clue : { ...clue, badge },
    rules: singleRule ? [instruction] : [sun[0], moon[0]],
    target,
  };
}

export const equal = (a: number[], b: number[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

export type Outcome = { panel: Panel; strike?: boolean };

/** null means malformed/non-applicable input, rather than a failed puzzle attempt. */
export function operate(
  puzzle: Puzzle,
  action: unknown,
  index: unknown,
  value: unknown,
): Outcome | null {
  const { panel, extra } = puzzle;
  const current = panel.stage ?? 0;
  const stages = extra?.stages;
  const stage = stages?.[current];
  if (!stage || !stages) return operatePanel(puzzle, action, index, value);
  const result = operatePanel(
    { ...puzzle, target: stage.target },
    action,
    index,
    value,
  );
  if (!result) return null;
  if (!result.strike && (!result.panel.solved || current === stages.length - 1))
    return result;
  const next = result.strike ? (extra?.retryStage ? current : 0) : current + 1;
  return {
    ...result,
    panel: {
      ...result.panel,
      stage: next,
      tactile:
        panel.control === 'soundboard' ? undefined : stages[next].tactile,
      solved: false,
      values: initialValues(panel.control, panel.size),
    },
  };
}

function operatePanel(
  puzzle: Puzzle,
  action: unknown,
  index: unknown,
  value: unknown,
): Outcome | null {
  const { panel, target } = puzzle;
  const { values, control } = panel;
  if (panel.solved) return null;
  const inRange = (v: unknown, n: number): v is number =>
    typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n;
  const update = (next: number[], solved = false, strike = false): Outcome => ({
    panel: { ...panel, values: next, solved, selected: null, tone: undefined },
    strike,
  });

  const result = operateExtra(
    puzzle,
    action,
    index,
    value,
    inRange,
    update,
    equal,
  );
  if (result !== undefined) return result;
  if (
    control === 'dials' ||
    control === 'sliders' ||
    control === 'gears' ||
    control === 'rotor'
  ) {
    if (
      action === 'set' &&
      inRange(index, panel.size) &&
      inRange(value, panel.limit)
    )
      return update(values.map((v, i) => (i === index ? value : v)));
    if (action !== 'confirm') return null;
    return equal(values, target)
      ? update(values, true)
      : update(values, false, true);
  }
  if (control === 'sort') {
    if (
      action === 'select' &&
      inRange(index, panel.size) &&
      values[index] === -1
    )
      return { panel: { ...panel, selected: index } };
    if (
      action !== 'place' ||
      panel.selected === null ||
      !inRange(index, panel.size) ||
      values.includes(index)
    )
      return null;
    if (target[panel.selected] !== index) return update(values, false, true);
    const next = values.map((v, i) => (i === panel.selected ? index : v));
    return update(next, equal(next, target));
  }
  if (action === 'clear' && control !== 'arrows') return update([]);
  if (control === 'digits') {
    if (
      action === 'tap' &&
      inRange(index, panel.size) &&
      values.length < panel.limit
    )
      return update([...values, index]);
    if (action !== 'confirm' || !values.length) return null;
    return equal(values, target)
      ? update(values, true)
      : update([], false, true);
  }
  if (action !== 'tap' || !inRange(index, panel.size)) return null;
  if (target[values.length] !== index) return update([], false, true);
  const next = [...values, index];
  return update(next, equal(next, target));
}
