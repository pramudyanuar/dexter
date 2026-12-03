import { type Course, courseAt } from '../content';
import {
  assembledCourse,
  blastRadius,
  demolitionTargets,
  itemIds,
  ITEMS,
  type Part,
  partyBase,
  partyCourses,
  previewPlacement,
  startPositions,
  trapVisualTransform,
} from '../items';
import {
  CRATE_OPEN_TICK,
  dispatchMatch,
  type Match,
  newMatch,
  scoreRound,
  scoreTotal,
  tickParty,
} from '../match';
import {
  advanceBolts,
  CRUMBLE_DELAY,
  type Direction,
  fanForce,
  type Gadget,
  pistonReach,
  PORTAL_COOLDOWN,
  swingWeight,
  windup,
} from '../mechanisms';
import { type Input, newRun, stepRun, touchesCoin } from '../movement';

test('trapVisualTransform mirrors horizontal launchers and flips ceiling spikes cleanly', () => {
  expect(trapVisualTransform('arrow', 2)).toEqual({
    css: 'scaleX(-1)',
    angle: 0,
    scaleX: -1,
    scaleY: 1,
  });
  expect(trapVisualTransform('fan', 2).scaleX).toBe(-1);
  expect(trapVisualTransform('piston', 2).scaleX).toBe(-1);
  expect(trapVisualTransform('conveyor', 2).css).toBe('scaleX(-1)');
  expect(trapVisualTransform('spikes', 2)).toEqual({
    css: 'scaleY(-1)',
    angle: 0,
    scaleX: 1,
    scaleY: -1,
  });
  expect(trapVisualTransform('spring', 2).scaleY).toBe(-1);
  expect(trapVisualTransform('portal', 2).css).toBe('none');
  expect(trapVisualTransform('plank', 1).angle).toBeCloseTo(Math.PI / 2);
});

const rules = {
  seats: 2,
  rounds: 10,
  target: 600,
  doubleDraft: false,
} as const;

test('the yard wind housing stays clear of placed objects', () => {
  const location = { x: 19, y: 4, turn: 0 } as const;
  expect(
    previewPlacement([], 'coin', location, partyCourses.barrel).error,
  ).toBe('blocked');
});
test('the yard permits the 19th row and rejects placement past width 28', () => {
  expect(
    previewPlacement(
      [],
      'coin',
      { x: 14, y: 18.5, turn: 0 },
      partyCourses.barrel,
    ).error,
  ).toBeUndefined();
  expect(
    previewPlacement(
      [],
      'coin',
      { x: 28.5, y: 8, turn: 0 },
      partyCourses.barrel,
    ).error,
  ).toBe('bounds');
});
const neutral: Input = {
  direction: 0,
  sprint: false,
  jumpPressed: false,
  jumpHeld: false,
};
const open = (state: Match) => {
  let next = state;
  while (next.phase !== 'draft' || next.left > CRATE_OPEN_TICK)
    next = tickParty(next);
  return next;
};
const expire = (state: Match) => tickParty({ ...state, left: 1 });
const surface = { id: 'floor', x: 0, y: 1, w: 31, h: 1, type: 'wood' as const };
const course: Course = {
  start: { x: 5, y: 2 },
  goal: { x: 29, y: 2, w: 1, h: 2 },
  surfaces: [surface],
  saws: [],
};
const gadget = (
  kind: Gadget['kind'],
  x: number,
  y: number,
  turn: Direction = 0,
): Gadget => ({ id: kind, kind, x, y, turn, owner: 1 });

test('one shared seeded crate, atomic claim, stale or cloned duplicates are rejected', () => {
  const start = newMatch(rules, 321);
  const m = open(start);
  expect(m.offers).toEqual(open(newMatch(rules, 321)).offers);
  expect(new Set(m.offers.map((token) => token.id)).size).toBe(4);
  const action = {
    type: 'claim' as const,
    serial: m.serial,
    seat: 0,
    token: m.offers[0].id,
  };
  expect(
    dispatchMatch({ ...m, left: CRATE_OPEN_TICK + 1 }, action).picks[0],
  ).toBe('pending');
  const claimed = dispatchMatch(m, action);
  expect(claimed.picks[0]).toEqual(m.offers[0]);
  const clone = JSON.parse(JSON.stringify(claimed)) as Match;
  expect(dispatchMatch(clone, { ...action, seat: 1 })).toBe(clone);
  expect(dispatchMatch(claimed, { ...action, token: m.offers[1].id })).toBe(
    claimed,
  );
  expect(
    dispatchMatch(claimed, { ...action, serial: m.serial - 1, seat: 1 }),
  ).toBe(claimed);
});

test('a disabled item stays out of the crate and an empty pool advances to countdown', () => {
  const itemWeights = Object.fromEntries(itemIds.map((id) => [id, 0]));
  const match = newMatch({ ...rules, itemWeights, doubleDraft: true }, 3);
  const countdown = expire(match);
  expect(countdown).toMatchObject({ phase: 'countdown', box: 2, offers: [] });
  expect(
    open(
      newMatch({ ...rules, itemWeights: { ...itemWeights, glider: 8 } }, 3),
    ).offers.map((offer) => offer.item),
  ).toEqual(['glider']);
});

test('build commits once, persists to the next round, and leaves concurrent blocked picks available', () => {
  const m = open(newMatch(rules, 8));
  const build = {
    ...m,
    phase: 'build' as const,
    picks: [
      { id: 'a', item: 'plank' as const },
      { id: 'b', item: 'steel' as const },
    ],
    done: [false, false],
  };
  const action = {
    type: 'place' as const,
    serial: m.serial,
    seat: 0,
    position: { x: 12, y: 13, turn: 0 as const },
  };
  const placed = dispatchMatch(build, action);
  expect(placed.board[0]).toMatchObject({ item: 'plank', owner: 0 });
  expect(dispatchMatch(placed, action)).toBe(placed);
  expect(dispatchMatch(placed, { ...action, seat: 1 })).toBe(placed);
  const countdown = dispatchMatch(placed, {
    ...action,
    seat: 1,
    position: null,
  });
  expect(countdown.phase).toBe('countdown');
  const result = expire(expire(countdown));
  expect(result.phase).toBe('result');
  const next = expire(expire(result));
  expect(next.round).toBe(2);
  expect(next.board).toEqual(placed.board);
});

test('two-player double draft repeats once, all phase deadlines resolve, and tied games finish after two attempts', () => {
  let m = open(newMatch({ ...rules, doubleDraft: true, rounds: 1 }, 11));
  m = expire(m);
  expect([m.phase, m.box]).toEqual(['draft', 2]);
  m = expire(m);
  for (const expected of [
    'race',
    'result',
    'score',
    'countdown',
    'race',
    'countdown',
    'race',
    'victory',
  ]) {
    m = expire(m);
    expect(m.phase).toBe(expected);
  }
  expect(m.winners).toEqual([0, 1]);
  expect(newMatch(m.rules, 12).board).toEqual([]);
});

test.each([2, 3, 4, 5, 6] as const)(
  'finish and first-place points still count when all %i runners finish',
  (count) => {
    const runners = Array.from({ length: count }, (_, i) => ({
      finish: 22 - i,
      killer: 1,
      coins: 1,
    }));
    const all = scoreRound(runners, Array(count).fill(2), 3);
    expect(all.outcome).toBe('all');
    expect(all.awards.map(scoreTotal)).toEqual([
      ...Array(count - 1).fill(100),
      120,
    ]);

    const none = scoreRound(
      runners.map((runner) => ({ ...runner, finish: null })),
      Array(count).fill(2),
      3,
    );
    expect(none.outcome).toBe('none');
    expect(none.awards.map(scoreTotal)).toEqual(Array(count).fill(0));
  },
);

test('an explicit mixed-only scoring override still applies to an all-finish round', () => {
  const result = scoreRound(
    [
      { finish: 11, coins: 0 },
      { finish: 12, coins: 0 },
    ],
    [0, 0],
    1,
    { gates: { goal: 'mixedOnly', first: 'mixedOnly' } },
  );
  expect(result.awards).toEqual([[], []]);
});

test('an all-finish round can reach the target and end the match early', () => {
  const initial = newMatch({ ...rules, target: 110 }, 11);
  const result = tickParty({
    ...initial,
    phase: 'race',
    left: 1,
    race: {
      ...initial.race,
      tick: 12,
      finished: [11, 12],
      players: initial.race.players.map((p) => ({ ...p, pose: 'finish' })),
    },
  });
  expect(result.phase).toBe('result');
  expect(result.scores.map(scoreTotal)).toEqual([120, 100]);
  const victory = expire(expire(result));
  expect(victory.phase).toBe('victory');
  expect(victory.winners).toEqual([0]);
});

test('mixed, first, solo, distinct trap victims, coin and comeback score as one ledger', () => {
  const mixed = scoreRound(
    [
      { finish: 10, coins: 0 },
      { finish: 12, coins: 0 },
      { finish: null, killer: 2, coins: 1 },
      { finish: null, killer: 2, coins: 0 },
    ],
    [0, 0, 0, 0],
    3,
  );
  expect(mixed.awards.map(scoreTotal)).toEqual([120, 100, 20, 0]);
  const solo = scoreRound(
    [
      { finish: 10, coins: 1 },
      { finish: null, killer: 0, coins: 1 },
    ],
    [2, 0],
    4,
  );
  expect(solo.awards.map(scoreTotal)).toEqual([240, 0]);
  expect(solo.streaks).toEqual([0, 1]);
});

test.each(
  itemIds.filter(
    (item) =>
      !blastRadius(item) &&
      !['spikes', 'spikeBlock', 'ice', 'resin'].includes(item),
  ),
)('%s commits its physical footprint when rotated as supported', (item) => {
  for (const turn of ITEMS[item].turns) {
    const placement = previewPlacement([], item, { x: 9.24, y: 12.16, turn });
    expect(placement.error).toBeUndefined();
    expect(placement.point).toEqual({ x: 9, y: 12, turn });
    const part = { ...placement.point, id: 'one', item, owner: 0 };
    const built = assembledCourse([part]);
    const added =
      built.surfaces.some((s) => s.id === 'one') ||
      built.saws.length > partyBase.saws.length ||
      built.gadgets?.some((g) => g.id === 'one');
    expect(added).toBe(true);
  }
});

test('resin follows its lift and a surface accepts only one coating', () => {
  const lift: Part = {
    id: 'part-1',
    item: 'lift',
    x: 10,
    y: 12,
    turn: 0,
    owner: 0,
  };
  const preview = previewPlacement([lift], 'resin', {
    x: 10,
    y: 12.5,
    turn: 0,
  });
  expect(preview).toMatchObject({ mount: lift.id, error: undefined });
  const resin: Part = {
    ...preview.point,
    mount: lift.id,
    id: 'resin',
    item: 'resin',
    owner: 1,
  };
  const built = assembledCourse([lift, resin]);
  expect(courseAt(built, 120).gadgets[0].y).toBeCloseTo(resin.y + 2.5);
  expect(
    previewPlacement([lift, resin], 'ice', { x: 10, y: 12.5, turn: 0 }).error,
  ).toBe('blocked');
  expect(previewPlacement([], 'ice', { x: 10, y: 12.5, turn: 0 }).error).toBe(
    'mount',
  );
});

test('ice preserves slide while a conveyor still adds displacement', () => {
  const ice = { ...gadget('ice', 5.2, 2.16), mount: surface.id };
  const still = { ...course, gadgets: [ice] };
  const moving: Course = {
    ...still,
    surfaces: [{ ...surface, type: 'conveyor' }],
  };
  const slide = (stage: Course) => {
    const frame = newRun(stage);
    return stepRun(
      stage,
      { ...frame, player: { ...frame.player, vx: 4 } },
      neutral,
    ).player;
  };
  expect(slide(still).vx).toBeGreaterThan(slide(course).vx);
  expect(slide(moving).x - slide(still).x).toBeCloseTo(2.2 / 60);
});

test('portal validates its partner against terrain and demolishes as one piece', () => {
  const point = { x: 10, y: 12, turn: 0 as const };
  const wall: Part = {
    id: 'wall',
    item: 'steel',
    x: 13.5,
    y: 12,
    turn: 0,
    owner: 0,
  };
  expect(previewPlacement([wall], 'portal', point).error).toBe('blocked');
  const portal: Part = { ...point, id: 'pair', item: 'portal', owner: 0 };
  expect(demolitionTargets([portal], { x: 13.5, y: 12 })).toEqual(['pair']);
  expect(
    previewPlacement([], 'portal', { x: 30.5, y: 12.5, turn: 0 }).error,
  ).toBe('bounds');

  const lift: Part = {
    id: 'part-1',
    item: 'lift',
    x: 10,
    y: 12,
    turn: 0,
    owner: 0,
  };
  const preview = previewPlacement([lift], 'portal', { x: 10, y: 13, turn: 0 });
  expect(preview).toMatchObject({ mount: lift.id, error: undefined });
  const mounted = assembledCourse([
    lift,
    { ...portal, ...preview.point, mount: lift.id },
  ]);
  expect(courseAt(mounted, 120).gadgets[0].link).toEqual({
    x: 13.5,
    y: preview.point.y + 2.5,
  });
});

test('portal moves through the linked sensor without collecting intervening coins or retriggering while idle', () => {
  const portal = { ...gadget('portal', 6, 2.41), link: { x: 9.5, y: 2.41 } };
  const coin = gadget('coin', 8, 2.41);
  const stage = {
    ...course,
    gadgets: [portal, coin],
    start: { x: 5.38, y: 2 },
  };
  const before = newRun(stage);
  const input = { ...neutral, direction: 1 as const };
  let frame = stepRun(
    stage,
    { ...before, player: { ...before.player, vx: 6 } },
    input,
  );
  expect(frame.player).toMatchObject({
    x: 9.5,
    portalCooldown: PORTAL_COOLDOWN,
  });
  expect(touchesCoin(before.player, frame.player, coin)).toBe(false);
  for (let i = 0; i < PORTAL_COOLDOWN * 2; i++) {
    frame = stepRun(stage, frame, neutral);
  }
  expect(frame.player.x).toBeGreaterThan(9);
});

test('crumble waits 33 ticks and drops before a fresh attempt restores it', () => {
  const stage: Course = {
    ...course,
    surfaces: [{ ...surface, type: 'crumble' }],
  };
  let frame = newRun(stage);
  for (let tick = 1; tick < CRUMBLE_DELAY; tick++)
    frame = stepRun(stage, frame, neutral);
  expect(frame.player.ground).toBe(surface.id);
  frame = stepRun(stage, frame, neutral);
  expect(frame.layout.surfaces[0].gone).toBe(true);
  expect(frame.player.ground).toBeNull();
  expect(newRun(stage).layout.surfaces[0].gone).toBeUndefined();
});

test('wheel ledges carry a rider horizontally and vertically', () => {
  const wheel: Part = {
    id: 'wheel',
    item: 'wheel',
    x: 12,
    y: 9,
    turn: 0,
    owner: 0,
  };
  const stage = assembledCourse([wheel], course);
  const platform = courseAt(stage, 0).surfaces.find(
    (s) => s.id === 'wheel-wheel0',
  )!;
  const frame = newRun(stage, {
    x: platform.x + platform.w / 2,
    y: platform.y + platform.h,
  });
  let moved = frame;
  for (let i = 0; i < 20; i++) moved = stepRun(stage, moved, neutral);
  expect(moved.player.ground).toBe(platform.id);
  expect(moved.player.x).toBeLessThan(frame.player.x);
  expect(moved.player.y).toBeGreaterThan(frame.player.y);
});

test('bumper reverses approach and gravity pull is bounded with a lethal attributed core', () => {
  const bumper = { ...course, gadgets: [gadget('bumper', 6, 2.41)] };
  const frame = newRun(bumper, { x: 5.15, y: 2 });
  const bounced = stepRun(
    bumper,
    { ...frame, player: { ...frame.player, vx: 10 } },
    neutral,
  );
  expect(bounced.player.vx).toBeLessThan(0);
  expect(bounced.player.vy).toBeGreaterThan(0);
  const well = gadget('gravity', 5, 2.41);
  expect(fanForce(Array(12).fill(well), { x: 4.6, y: 2.41 })).toEqual({
    x: 28,
    y: 0,
  });
  const field = { ...course, gadgets: [well] };
  expect(stepRun(field, newRun(field), neutral).player).toMatchObject({
    pose: 'dead',
    killer: 1,
  });
});

test('arm saw completes a full orbit and a paper glider stops at a shield', () => {
  const arm = gadget('arm', 5, 4.66);
  expect(swingWeight(arm, 0).x).toBeCloseTo(swingWeight(arm, 210).x);
  expect(swingWeight(arm, 0).y).toBeCloseTo(swingWeight(arm, 210).y);
  const arena = { ...course, gadgets: [arm] };
  expect(stepRun(arena, newRun(arena), neutral).player.pose).toBe('dead');
  const launcher = gadget('glider', 5, 4);
  const [glider] = advanceBolts([launcher], [], 88, []);
  expect(windup(launcher, 80)).toBe(true);
  expect(glider.kind).toBe('glider');
  const shield = { ...surface, x: 5.75, y: 3.5, w: 0.5 };
  expect(advanceBolts([], [shield], 89, [glider])[0].stopped).toBe(true);
});

test('spawn and goal are protected, including all four spawn positions', () => {
  for (const point of [...startPositions(partyBase, 4), partyBase.goal]) {
    expect(previewPlacement([], 'saw', { ...point, turn: 0 }).error).toBe(
      'protected',
    );
  }
  expect(previewPlacement([], 'plank', { x: -1, y: 5, turn: 0 }).error).toBe(
    'bounds',
  );
  expect(previewPlacement([], 'shelf', { x: 10, y: 5, turn: 1 }).error).toBe(
    'turn',
  );
});

test('mounted spikes and launcher follow a lift, and demolition removes its children atomically', () => {
  const lift: Part = {
    id: 'part-lift',
    item: 'lift',
    x: 10,
    y: 12,
    turn: 0,
    owner: 0,
  };
  expect(previewPlacement([], 'spikes', { x: 10, y: 13, turn: 0 }).error).toBe(
    'mount',
  );
  const spikes = previewPlacement([lift], 'spikes', {
    x: 10,
    y: 12.5,
    turn: 0,
  });
  expect(spikes.mount).toBe('part-lift');
  expect(spikes.error).toBeUndefined();
  const rail: Part = {
    id: 'spikes',
    item: 'spikes',
    ...spikes.point,
    mount: spikes.mount,
    owner: 1,
  };
  const arrow: Part = {
    id: 'arrow',
    item: 'arrow',
    x: 10.95,
    y: 12.75,
    turn: 0,
    mount: 'part-lift',
    owner: 0,
  };
  const built = assembledCourse([lift, rail, arrow]);
  const high = courseAt(built, 120);
  expect(high.gadgets.find((g) => g.id === 'spikes')?.y).toBeCloseTo(
    spikes.point.y + 2.5,
  );
  expect(high.surfaces.find((s) => s.id === 'arrow')?.y).toBeCloseTo(14.75);
  expect(
    demolitionTargets([lift, rail, arrow], { x: 10, y: 10.4 }).sort(),
  ).toEqual(['arrow', 'part-lift', 'spikes']);
  expect(previewPlacement([], 'bomb', { x: 2, y: 3, turn: 0 }).error).toBe(
    'empty',
  );
});

test('moving saw overlap leaves its danger lane available while hard bodies block', () => {
  const saw: Part = {
    id: 'rail',
    item: 'rail',
    x: 10,
    y: 12,
    turn: 0,
    owner: 0,
  };
  expect(
    previewPlacement([saw], 'steel', { x: 11.5, y: 12, turn: 0 }).error,
  ).toBeUndefined();
  expect(
    previewPlacement([saw], 'steel', { x: 10, y: 12, turn: 0 }).error,
  ).toBe('blocked');
});

test('all four launcher orientations animate and destroy a bolt at shielding', () => {
  for (const turn of [0, 1, 2, 3] as const) {
    const launcher = gadget('arrow', 8, 5, turn);
    expect(windup(launcher, 50)).toBe(true);
    expect(advanceBolts([launcher], [], 59, [])).toEqual([]);
    const [bolt] = advanceBolts([launcher], [], 60, []);
    const moved = advanceBolts([], [], 61, [bolt])[0];
    expect(Math.hypot(moved.x - bolt.x, moved.y - bolt.y)).toBeCloseTo(0.2);
    const shield = {
      ...surface,
      x: (bolt.x + moved.x) / 2 - 0.06,
      y: (bolt.y + moved.y) / 2 - 0.06,
      w: 0.12,
      h: 0.12,
    };
    const stopped = advanceBolts([], [shield], 61, [bolt]);
    expect(stopped[0].stopped).toBe(true);
    expect(advanceBolts([], [shield], 62, stopped)).toEqual([]);
  }
});

test('piston only hits with its moving pad; spike teeth, a swing weight and a bolt attribute the owner', () => {
  const specs: [Gadget, number, { x: number; y: number }][] = [
    [gadget('piston', 4, 2.4), 64, { x: 6.1, y: 2 }],
    [gadget('spikes', 5, 2.25), 1, { x: 5, y: 2 }],
    [gadget('swing', 5, 4.7), 1, { x: 5, y: 2 }],
    [gadget('arrow', 4.3, 2.4), 61, { x: 5.1, y: 2 }],
  ];
  for (const [fixture, tick, start] of specs) {
    const stage = { ...course, gadgets: [fixture], start };
    const frame = newRun(stage);
    const before = courseAt(stage, tick - 1);
    const state = stepRun(
      stage,
      { ...frame, tick: tick - 1, layout: before },
      neutral,
    );
    expect([fixture.kind, state.player.pose, state.player.killer]).toEqual([
      fixture.kind,
      'dead',
      1,
    ]);
  }
  expect(pistonReach(41)).toBe(0);
  expect(swingWeight(specs[2][0], 1).x).not.toBe(
    swingWeight(specs[2][0], 65).x,
  );
});

test('fan force stacks with a spring and reverses with its orientation', () => {
  const left = gadget('fan', 6.5, 2.7, 2);
  expect(fanForce([left], { x: 5, y: 2.7 }).x).toBeLessThan(0);
  const plain: Course = {
    ...course,
    surfaces: [{ ...surface, type: 'spring' }],
  };
  const wind: Course = { ...plain, gadgets: [gadget('fan', 5, 1.7, 1)] };
  const arc = (stage: Course) => {
    let frame = newRun(stage);
    let highest = frame.player.y;
    for (let i = 0; i < 36; i++) {
      frame = stepRun(stage, frame, neutral);
      highest = Math.max(highest, frame.player.y);
    }
    return highest;
  };
  expect(arc(wind)).toBeGreaterThan(arc(plain) + 0.25);
});

test.each([
  {
    turn: 1,
    start: { x: 4.68, y: 2.3 },
    velocity: { vx: 8, vy: 0 },
    output: { vx: -15.5 },
  },
  {
    turn: 3,
    start: { x: 5.82, y: 2.3 },
    velocity: { vx: -8, vy: 0 },
    output: { vx: 15.5 },
  },
  {
    turn: 2,
    start: { x: 5.25, y: 2.15 },
    velocity: { vx: 0, vy: 9 },
    output: { vy: -15.5 },
  },
  {
    turn: 1,
    start: { x: 5.25, y: 4.03 },
    velocity: { vx: 0, vy: -9 },
    output: { vy: 0, ground: 'pad' },
  },
] as const)(
  'spring triggers only on its outward face ($turn)',
  ({ turn, start, velocity, output }) => {
    const field: Course = {
      ...course,
      start,
      surfaces: [
        surface,
        { id: 'pad', type: 'spring', x: 5, y: 3, w: 0.5, h: 1, turn },
      ],
    };
    const frame = newRun(field);
    const state = stepRun(
      field,
      { ...frame, player: { ...frame.player, ...velocity } },
      neutral,
    );
    expect(state.player).toMatchObject(output);
  },
);

test('a shared coin belongs to one seat even on simultaneous contact and restores on next countdown', () => {
  let state = expire(expire(open(newMatch(rules, 31))));
  const arena = { ...course, gadgets: [gadget('coin', 5, 2.55)] };
  const frame = newRun(arena);
  state = {
    ...state,
    course: arena,
    race: {
      ...state.race,
      players: [frame.player, { ...frame.player }],
      layout: frame.layout,
    },
  };
  const next = tickParty(state);
  expect(next.race.collected).toEqual({ coin: 0 });
  const score = expire(expire(expire(next)));
  const reset = expire(open(score));
  expect(reset.race.collected).toEqual({});
});

test('postmortem scoring waits for the physics proxy and commits one award without alive finish points', () => {
  const stage: Course = {
    ...course,
    goal: { x: 6.1, y: 2, w: 1.1, h: 1.8 },
    saws: [{ x: 5.25, y: 2.4, travel: 0, period: 180, owner: 1 }],
  };
  const frame = newRun(stage);
  const base = newMatch(rules, 7);
  let state: Match = {
    ...base,
    course: stage,
    phase: 'race',
    left: 2700,
    race: {
      ...base.race,
      layout: frame.layout,
      players: [
        { ...frame.player, vx: 9 },
        { ...frame.player, pose: 'finish' },
      ],
      finished: [null, 1],
    },
  };
  state = tickParty(state);
  expect(state.phase).toBe('race');
  expect(state.race.corpses[0]).toMatchObject({ life: 180 });
  expect(state.race.finished[0]).toBeNull();
  while (state.phase === 'race' && state.race.tick < 181) {
    state = tickParty(state, [
      { ...neutral, direction: -1, jumpHeld: true, jumpPressed: true },
    ]);
  }
  expect(state.phase).toBe('result');
  expect(state.race.players[0].pose).toBe('dead');
  expect(state.race.postmortem[0]).toBe(state.race.tick);
  expect(state.scores[0]).toEqual([
    { category: 'postmortem', points: 40, round: 1 },
  ]);
  expect(state.scores[1].map((event) => event.category)).toEqual([
    'goal',
    'solo',
    'trap',
  ]);
  expect(tickParty(state).scores).toEqual(state.scores);
});

test('postmortem points and carried coins follow independent outcome gates', () => {
  const results = [
    { finish: null, postmortem: 20, coins: 1 },
    { finish: null, coins: 0 },
  ];
  expect(scoreRound(results, [0, 0], 1).awards).toEqual([[], []]);
  const scoring = {
    gates: { postmortem: 'always', coin: 'always' },
    points: { postmortem: 75 },
  } as const;
  expect(
    scoreRound(results, [0, 0], 1, scoring).awards[0].map(
      (event) => event.points,
    ),
  ).toEqual([75]);
  expect(
    scoreRound(results, [0, 0], 1, {
      ...scoring,
      corpseCoins: true,
    }).awards[0].map((event) => event.points),
  ).toEqual([75, 30]);
  expect(
    scoreRound(results, [0, 0], 1, { ...scoring, postmortem: false }).awards[0],
  ).toEqual([]);
});

test('tiebreak respawns eliminated seats and awards only the first player to touch the goal', () => {
  const setup = expire({
    ...newMatch({ ...rules, rounds: 1 }, 37),
    phase: 'score',
    left: 1,
  });
  let state = expire(setup);
  const runners = [...state.race.players];
  runners[0] = { ...runners[0], pose: 'dead', age: 75 };
  state = tickParty({ ...state, race: { ...state.race, players: runners } });
  expect(state.race.players[0].pose).toBe('idle');
  runners[0] = {
    ...state.race.players[0],
    x: state.course.goal.x + 0.3,
    y: state.course.goal.y,
    pose: 'idle',
  };
  const victory = tickParty({
    ...state,
    race: { ...state.race, players: runners },
  });
  expect(victory.winners).toEqual([0]);
  expect(victory.phase).toBe('victory');
});
