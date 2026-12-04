/** @jest-environment node */
import {
  generate,
  operate,
  type Puzzle,
} from '@/features/games/monkeys-workshop/puzzles';
import {
  AUTHORED_FAMILIES,
  FAMILY_IDS,
  PIANO_NOTES,
} from '@/features/games/monkeys-workshop/shared';
import {
  act,
  join,
  leaveRoom,
  newRoom,
  rematch,
  setOptions,
  start,
  sweep,
  toView,
} from '@/features/rooms/engine';

import edition from '../example-v5-2048.json';
import type { WorkshopState, WorkshopView } from '../game';
import { cellAt } from '../mechanics';

function rng(seed: number) {
  return () => (seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32;
}

function solution({
  target,
  panel,
  extra,
}: Puzzle): [string, number?, number?][] {
  switch (panel.control) {
    case 'cables':
      return [...target].reverse().map((index) => ['cut', index]);
    case 'counters':
      return [
        ...target.flatMap((digit, index): [string, number][] =>
          Array.from({ length: digit }, () => ['advance', index]),
        ),
        ['confirm'],
      ];
    case 'dials':
    case 'gears':
    case 'rotor':
    case 'sliders':
      return [
        ...target.map((value, i): [string, number, number] => [
          'set',
          i,
          value,
        ]),
        ...(panel.family === 'M30' ? [] : [['confirm'] as [string]]),
      ];
    case 'sort':
      return target.flatMap((slot, i): [string, number][] => [
        ['select', i],
        ['place', slot],
      ]);
    case 'digits':
      return [
        ...target.map((value): [string, number] => ['tap', value]),
        ['confirm'],
      ];
    case 'balance':
    case 'switches':
      return [
        ...target.flatMap((v, i): [string, number][] =>
          v ? [['toggle', i]] : [],
        ),
        ['confirm'],
      ];
    case 'order':
    case 'rhythm':
    case 'code':
      return [...target.map((v): [string, number] => ['tap', v]), ['confirm']];
    case 'path':
      return [
        ...target.slice(1).map((v): [string, number] => ['tap', v]),
        ['confirm'],
      ];
    case 'relay':
      return [
        ...target
          .slice(0, panel.limit)
          .map((v): [string, number] => ['tap', v]),
        ...target
          .slice(panel.limit)
          .map((v, i): [string, number, number] => ['set', i, v]),
        ['confirm'],
      ];
    case 'swap': {
      const arrangement = [...panel.values];
      const actions: [string, number?][] = [];
      for (const [i, v] of target.entries()) {
        const j = arrangement.indexOf(v);
        if (i === j) continue;
        [arrangement[i], arrangement[j]] = [arrangement[j], arrangement[i]];
        actions.push(['select', i], ['select', j]);
      }
      return [...actions, ['confirm']];
    }
    case 'maze':
    case 'cursor': {
      let from = panel.values[0];
      const actions: [string, number?][] = [];
      for (const to of target) {
        const queue: [number, number[]][] = [[from, []]];
        const visited = new Set([from]);
        while (queue.length) {
          const [next, route] = queue.shift()!;
          if (next === to) {
            actions.push(...route.map((d): [string, number] => ['move', d]));
            from = to;
            break;
          }
          for (const dir of [0, 1, 2, 3]) {
            const cell = cellAt(next, dir, panel.limit, panel.size);
            if (
              cell === null ||
              visited.has(cell) ||
              extra?.walls?.includes(cell) ||
              (panel.control === 'maze' &&
                to !== target[1] &&
                cell === target[1])
            )
              continue;
            visited.add(cell);
            queue.push([cell, [...route, dir]]);
          }
        }
        if (from !== to) throw new Error('Unreachable target');
      }
      if (panel.control === 'cursor') actions.push(['confirm']);
      return actions;
    }
    default:
      return target.map((value) => ['tap', value]);
  }
}

const seats = ['hands', 'manual', 'eyes'];
const now = 1_000_000;
const view = (room: ReturnType<typeof newRoom>, seat: number) =>
  toView(room, seats[seat], now).state as WorkshopView;
const state = (room: ReturnType<typeof newRoom>) => room.state as WorkshopState;

function briefingRoom(assist: boolean, kinds: typeof FAMILY_IDS) {
  let room = newRoom('monkeys', 'ABCDE', seats[0], now);
  for (const token of seats.slice(1)) room = join(room, null, token).room;
  room = setOptions(
    room,
    seats[0],
    {
      mode: 'custom',
      roles: 'host',
      workshop: { assist, kinds, count: kinds.length },
    },
    now,
  );
  return start(room, seats[0], rng(517), now);
}

function roomWith(...kinds: typeof FAMILY_IDS) {
  let room = briefingRoom(true, kinds);
  for (const [seat, token] of seats.entries())
    room = act(
      room,
      token,
      { t: 'ready', round: view(room, seat).round },
      undefined,
      now,
    );
  expect(view(room, 0).phase).toBe('countdown');
  return sweep(room, now + 3000);
}

it('starts a Strict round when all seats are ready without voice', () => {
  let room = briefingRoom(false, ['M01']);
  expect(view(room, 0).voice?.dir).toBe('receive');
  expect(view(room, 2).voice?.dir).toBe('send');
  const round = view(room, 0).round;
  for (const token of seats.slice(0, 2)) {
    room = act(room, token, { t: 'ready', round }, undefined, now);
    expect(view(room, 0).phase).toBe('briefing');
  }
  room = act(room, seats[2], { t: 'ready', round }, undefined, now);
  expect(view(room, 0).ready).toEqual([true, true, true]);
  expect(view(room, 0).phase).toBe('countdown');
  expect(view(sweep(room, now + 3000), 0).phase).toBe('playing');
});

it('keeps the authored edition instructions single and role-private', () => {
  const room = roomWith(...AUTHORED_FAMILIES);
  const hands = view(room, 0);
  const manual = view(room, 1);
  const eyes = view(room, 2);
  expect(hands.panels?.map(({ control }) => control)).toEqual(
    expect.arrayContaining(['cables', 'piano', 'sliders']),
  );
  expect(manual.manual?.every((rules) => rules.length === 1)).toBe(true);
  expect(eyes.clues?.every((clue) => clue.badge === undefined)).toBe(true);
  expect(hands.manual).toBeUndefined();
  expect(eyes.manual).toBeUndefined();
});

it('leaves a wrong cable intact and rejects duplicate cuts', () => {
  const cable = generate('M25', 0, 2, rng(38));
  expect(operate(cable, 'cut', -1, undefined)).toBeNull();
  const wrong = Array.from({ length: cable.panel.size }, (_, i) => i).find(
    (i) => !cable.target.includes(i),
  );
  expect(operate(cable, 'cut', wrong, undefined)).toMatchObject({
    panel: { values: [], solved: false },
    strike: true,
  });
  const first = cable.target[0];
  const cut = operate(cable, 'cut', first, undefined)!;
  expect(cut.panel.values).toEqual([first]);
  expect(
    operate({ ...cable, panel: cut.panel }, 'cut', first, undefined),
  ).toBeNull();
});

describe.each(FAMILY_IDS)('%s', (family) => {
  it('generates 100 reproducible, solvable seeds per difficulty', () => {
    for (const difficulty of [1, 2, 3]) {
      for (let seed = 0; seed < 100; seed++) {
        const puzzle = generate(family, 0, difficulty, rng(seed * 7919));
        expect(generate(family, 0, difficulty, rng(seed * 7919))).toEqual(
          puzzle,
        );
        let current = puzzle;
        for (const [action, index, value] of solution(puzzle)) {
          const next = operate(current, action, index, value);
          if (!next || next.strike)
            throw new Error(`Oracle failed for ${family}, seed ${seed}`);
          current = { ...current, panel: next.panel };
        }
        if (!current.panel.solved)
          throw new Error(`Unsolved ${family}, seed ${seed}`);
      }
    }
  });
});

describe.each(
  FAMILY_IDS.filter((family) => !AUTHORED_FAMILIES.some((id) => id === family)),
)('%s', (family) => {
  it('has an alternative answer for each isolated initial projection', () => {
    const entropy = rng(45781);
    const samples = Array.from({ length: 128 }, () =>
      generate(family, 0, 1, entropy),
    );
    for (const project of [
      (p: Puzzle) => p.panel,
      (p: Puzzle) => p.clue,
      (p: Puzzle) => p.rules,
    ]) {
      const groups = new Map<string, Set<string>>();
      for (const puzzle of samples) {
        const projection = JSON.stringify(project(puzzle));
        const targets = groups.get(projection) ?? new Set<string>();
        targets.add(JSON.stringify(puzzle.target));
        groups.set(projection, targets);
      }
      expect([...groups.values()].some((targets) => targets.size > 1)).toBe(
        true,
      );
    }
  });
});

it('derives targets from the authored tables and requires four physical slider endpoints', () => {
  const entropy = rng(907);
  for (let seed = 0; seed < 100; seed++) {
    const cable = generate('M28', 0, 1, entropy);
    const [lamp, ...wires] = cable.clue.marks;
    const cableRow =
      edition.cable[String(cable.panel.size) as keyof typeof edition.cable];
    expect(new Set(wires).size).toBe(wires.length);
    expect(wires[cable.target[0]]).toBe(
      cableRow[lamp.slice(6) as keyof typeof cableRow],
    );
    expect(cable.target).toHaveLength(1);

    const piano = generate('M29', 1, 1, entropy);
    const [row, pianoLamp] = piano.clue.marks;
    const pianoRow = edition.piano[row.slice(4) as keyof typeof edition.piano];
    expect(piano.target.map((key) => PIANO_NOTES[key])).toEqual(
      pianoRow[pianoLamp.slice(6) as keyof typeof pianoRow],
    );
    expect(piano.target).toHaveLength(4);

    const slider = generate('M30', 2, 1, entropy);
    const endpoint = (color: string) =>
      edition.colorSlider[color as keyof typeof edition.colorSlider] === 'up'
        ? 0
        : 2;
    expect(slider.panel.values).toEqual([1, 1, 1, 1]);
    expect(slider.target).toEqual(slider.clue.marks.map(endpoint));
    expect(operate(slider, 'confirm', undefined, undefined)).toBeNull();
    expect(operate(slider, 'set', 0, 2 - slider.target[0])).toMatchObject({
      strike: true,
      panel: { values: [1, 1, 1, 1] },
    });
    const updated = operate(slider, 'set', 0, slider.target[0])!;
    expect(updated.panel.solved).toBe(false);
    expect(
      operate({ ...slider, panel: updated.panel }, 'set', 0, slider.target[0]),
    ).toBeNull();
  }
});

it('projects only role-safe payloads and uses all case panels for victory', () => {
  let room = roomWith(...FAMILY_IDS.slice(0, 6));
  const hands = view(room, 0);
  expect(hands.layout).toHaveLength(6);
  expect(hands.remaining).toBeNull();
  expect(hands.panels).toHaveLength(6);
  expect(hands.clues).toBeUndefined();
  expect(hands.manual).toBeUndefined();
  expect(view(room, 1).manual).toHaveLength(6);
  expect(view(room, 1).clues).toBeUndefined();
  expect(view(room, 2).clues).toHaveLength(6);
  expect(view(room, 2).manual).toBeUndefined();
  const outsider = view(room, 3);
  expect(outsider.signals).toEqual([]);
  expect(outsider.layout).toEqual([]);
  for (const puzzle of state(room).puzzles) {
    for (const [action, index, value] of solution(puzzle)) {
      const { round, revision } = view(room, 0);
      room = act(
        room,
        seats[0],
        {
          t: 'panel',
          id: 'step-' + revision,
          round,
          revision,
          module: puzzle.panel.id,
          action,
          index,
          value,
        },
        undefined,
        now + 3010,
      );
    }
    if (puzzle.panel.id < 5) expect(view(room, 0).phase).toBe('playing');
  }
  expect(view(room, 0).phase).toBe('won');
  for (const seat of seats.slice(0, 2)) {
    room = rematch(room, seat, rng(5983), now + 4000);
    expect(room.status).toBe('over');
  }
  room = rematch(room, seats[2], rng(5983), now + 4000);
  expect(view(room, 0).phase).toBe('briefing');
  expect(view(room, 0).round).not.toBe(hands.round);
});

it('rejects wrong-role, malformed and stale moves and counts a duplicate wrong attempt once', () => {
  let room = roomWith('M01', 'M02');
  const puzzle = state(room).puzzles[0];
  const { round, revision } = view(room, 0);
  const move = {
    t: 'panel',
    round,
    revision,
    id: 'mistake',
    module: 0,
    action: 'tap',
    index: (puzzle.target[0] + 1) % puzzle.panel.size,
  };
  const play = (seat: number, packet: unknown) =>
    act(room, seats[seat], packet, undefined, now + 3100);
  expect(() => play(2, move)).toThrow('Only Hands');
  expect(() => play(0, { ...move, index: -1 })).toThrow('cannot be used');
  room = play(0, move);
  room = play(0, move);
  expect(view(room, 0).strikes).toBe(1);
  expect(() => play(0, { ...move, id: 'another' })).toThrow('case changed');
  expect(() => play(0, { ...move, round: 'old' })).toThrow('different round');
});

it('routes fixed queries and responses only to the permitted sender and receiver', () => {
  let room = roomWith('M01', 'M02');
  const { round } = view(room, 0);
  const ask = {
    t: 'signal',
    round,
    id: 'question',
    module: 0,
    to: 'mute',
    sign: 'Sun',
  };
  expect(() =>
    act(room, seats[2], { ...ask, sign: 'arbitrary' }, undefined, now + 3100),
  ).toThrow('unavailable');
  room = act(room, seats[2], ask, undefined, now + 3100);
  expect(view(room, 0).signals).toEqual([]);
  expect(view(room, 1).signals[0]?.sign).toBe('Sun');
  room = act(
    room,
    seats[1],
    { ...ask, to: 'deaf', id: 'answer', sign: 'Reverse' },
    undefined,
    now + 3200,
  );
  expect(view(room, 2).signals.map((s) => s.sign)).toEqual(['Sun', 'Reverse']);
  expect(view(room, 3).signals).toEqual([]);
});

it('treats the deadline as exclusive', () => {
  const room = roomWith('M01', 'M02');
  const expires = state(room).endsAt;
  expect(state(sweep(room, expires - 1)).phase).toBe('playing');
  expect(state(sweep(room, expires)).cause).toBe('time');
  expect(state(sweep(room, expires + 1)).phase).toBe('lost');
});

it('charges cumulative reconnect grace while keeping the same seat and panel progress', () => {
  let room = roomWith('M01', 'M02');
  const initial = state(room);
  const t1 = now + 4000;
  room = sweep(leaveRoom(room, seats[1], t1), t1);
  expect(view(room, 0).paused).toBe(true);
  room = join(room, seats[1], 'unused').room;
  room = sweep(room, t1 + 16_000);
  expect(view(room, 1).role).toBe('mute');
  expect(state(room).puzzles).toEqual(initial.puzzles);
  expect(state(room).endsAt).toBe(initial.endsAt + 16_000);
  const t2 = t1 + 17_000;
  room = sweep(leaveRoom(room, seats[1], t2), t2);
  expect(view(sweep(room, t2 + 13_999), 0).phase).toBe('playing');
  expect(view(sweep(room, t2 + 14_000), 0).phase).toBe('abandoned');
});

it('keeps the completed keypad stage after an incorrect relay slider confirmation', () => {
  let puzzle = generate('M24', 0, 3, rng(912));
  const keys = puzzle.target.slice(0, puzzle.panel.limit);
  for (const i of keys)
    puzzle = { ...puzzle, panel: operate(puzzle, 'tap', i, undefined)!.panel };
  expect(puzzle.panel.solved).toBe(false);
  const slider = (puzzle.target[keys.length] + 1) % 4;
  puzzle = { ...puzzle, panel: operate(puzzle, 'set', 0, slider)!.panel };
  const next = operate(puzzle, 'confirm', undefined, undefined)!;
  expect(next.strike).toBe(true);
  expect(next.panel.values.slice(0, keys.length)).toEqual(keys);
});
