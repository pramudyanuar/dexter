import { type Draft, range, shuffle } from './catalog';
import edition from './example-v5-2048.json';
import type { Puzzle } from './puzzles';
import type { Clue, HazardFamily } from './shared';

const rules = edition.chaos;
const durations = {
  'rising-slider': 1000 * rules['rising-slider'].durationSeconds,
  pressure: 1000 * rules.pressure.durationSeconds,
  stabilizer: 1000 * rules.balance.durationSeconds,
};
const alarmWindow = 1000 * rules.alarm.responseSeconds;

export interface HazardProgress {
  at: number;
  value: number;
  cycle: number;
  hits: number[];
}

export const hazardStart: HazardProgress = {
  at: 0,
  value: 0,
  cycle: 0,
  hits: [],
};

export const hazardPuzzles: Record<HazardFamily, (rng: () => number) => Draft> =
  {
    M43() {
      return [
        'rising-slider',
        1,
        2,
        { prompt: 'Rising Slider', marks: [] },
        [
          [
            `Drag the handle down before it reaches the top. A drag must finish within ${rules['rising-slider'].maxHoldSeconds} seconds. Release and repeat as needed.`,
            [],
          ],
        ],
      ];
    },
    M44() {
      return [
        'pressure',
        1,
        1,
        { prompt: 'Pressure', marks: [] },
        [
          [
            `Tap the relief button. Each tap drops the gauge by ${rules.pressure.tapReductionFraction * 100} percentage points. Keep it below the limit.`,
            [],
          ],
        ],
      ];
    },
    M45(rng) {
      const [min, max] = rules.alarm.activePadCount;
      const count = min + Math.floor(rng() * (max - min + 1));
      return [
        'alarm',
        9,
        3,
        { prompt: 'Alarm', marks: [] },
        [
          [
            `Clear each active pad within ${alarmWindow / 1000} seconds. Number the grid left to right, top to bottom.`,
            shuffle(range(9), rng).slice(0, count),
          ],
        ],
      ];
    },
    M46(rng) {
      return [
        'stabilizer',
        2,
        1,
        { prompt: 'Balance', marks: [] },
        [
          [
            `Tap the opposite correction button to keep the pointer inside both limits. From center the pointer takes ${durations.stabilizer / 1000} seconds to reach a limit.`,
            [rng() < 0.5 ? -1 : 1],
          ],
        ],
      ];
    },
  };

const alarmAt = (state: HazardProgress) => 25_000 + state.cycle * 30_000;
const drift = (puzzle: Puzzle) =>
  puzzle.panel.control === 'stabilizer' ? puzzle.target[0] : 1;
const duration = (puzzle: Puzzle) =>
  durations[puzzle.panel.control as keyof typeof durations];

export function hazardDeadline(puzzle: Puzzle) {
  const progress = puzzle.hazard;
  if (!progress) return Infinity;
  if (Math.abs(progress.value) >= 1) return progress.at;
  return puzzle.panel.control === 'alarm'
    ? alarmAt(progress) + alarmWindow
    : progress.at + (1 - progress.value * drift(puzzle)) * duration(puzzle);
}

function hazardValue(puzzle: Puzzle, progress: HazardProgress, now: number) {
  return (
    progress.value +
    (drift(puzzle) * Math.max(0, now - progress.at)) / duration(puzzle)
  );
}

function alarmPads(puzzle: Puzzle, progress: HazardProgress) {
  return puzzle.target.map((index) => (index + progress.cycle) % 9);
}

export function hazardLevel(puzzle: Puzzle, now: number) {
  if (!puzzle.hazard || puzzle.panel.control === 'alarm') return undefined;
  return Math.min(1, Math.max(-1, hazardValue(puzzle, puzzle.hazard, now)));
}

export function viewHazard(puzzle: Puzzle, now: number): Clue {
  const progress = puzzle.hazard!;
  if (puzzle.panel.control === 'alarm') {
    const active = now >= alarmAt(progress);
    const left = Math.max(0, Math.ceil((hazardDeadline(puzzle) - now) / 1000));
    return {
      ...puzzle.clue,
      marks: active
        ? [
            left + ' s',
            ...alarmPads(puzzle, progress)
              .filter((index) => !progress.hits.includes(index))
              .map((index) => 'Pad ' + (index + 1)),
          ]
        : ['Idle'],
    };
  }
  const value = hazardValue(puzzle, progress, now);
  const magnitude = Math.round(Math.min(1, Math.abs(value)) * 100);
  return {
    ...puzzle.clue,
    marks: [
      puzzle.panel.control === 'stabilizer'
        ? (value < 0 ? 'Left ' : 'Right ') + magnitude + '%'
        : magnitude + '%',
    ],
  };
}

export function maintainHazard(
  puzzle: Puzzle,
  now: number,
  action: unknown,
  index: unknown,
  valueAtRelease?: unknown,
): Puzzle | null {
  const progress = puzzle.hazard;
  const sliderDrag =
    puzzle.panel.control === 'rising-slider' && action === 'drag';
  if (
    !progress ||
    (!sliderDrag && action !== 'maintain') ||
    now >= hazardDeadline(puzzle)
  )
    return null;
  if (puzzle.panel.control === 'alarm') {
    if (
      now < alarmAt(progress) ||
      typeof index !== 'number' ||
      progress.hits.includes(index)
    )
      return null;
    const pads = alarmPads(puzzle, progress);
    if (!pads.includes(index)) return null;
    const hits = [...progress.hits, index];
    const cleared = hits.length === pads.length;
    return {
      ...puzzle,
      hazard: {
        ...progress,
        hits: cleared ? [] : hits,
        cycle: progress.cycle + Number(cleared),
      },
    };
  }
  if (index !== 0 && !(index === 1 && puzzle.panel.control === 'stabilizer'))
    return null;
  const value = hazardValue(puzzle, progress, now);
  if (sliderDrag) {
    if (
      typeof valueAtRelease !== 'number' ||
      !Number.isFinite(valueAtRelease) ||
      valueAtRelease < 0 ||
      valueAtRelease >= value
    )
      return null;
    return {
      ...puzzle,
      hazard: { ...progress, value: valueAtRelease, at: now },
    };
  }
  const next =
    puzzle.panel.control === 'rising-slider'
      ? 0
      : puzzle.panel.control === 'pressure'
        ? Math.max(0, value - rules.pressure.tapReductionFraction)
        : Math.max(
            -1,
            Math.min(
              1,
              value +
                (index === 0 ? -1 : 1) * rules.balance.tapCorrectionFraction,
            ),
          );
  return { ...puzzle, hazard: { ...progress, value: next, at: now } };
}
