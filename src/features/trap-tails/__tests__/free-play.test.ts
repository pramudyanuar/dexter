import { courseAt, courses } from '../content';
import { blankDraft, editPiece, moveMarker, readDraft } from '../free-play';
import { assembledCourse, itemFootprints, previewPlacement } from '../items';
import { chooseRunner, defaultRoster } from '../match';
import { DROP_WARNING, gateWarning } from '../mechanisms';
import { newRun, stepRun } from '../movement';
import { boardHash } from '../net/protocol';

it('replays saved pieces and rejects invalid local maps', () => {
  const blank = blankDraft('orchard');
  const draft = editPiece(blank, 'longPlank', { x: 8, y: 8, turn: 1 })!;
  const edited = editPiece(draft, 'portal', {
    x: 13,
    y: 13,
    turn: 0,
    portalDistance: 5,
  })!;
  expect(readDraft(JSON.stringify(edited.map))).toEqual(edited);
  expect(readDraft(JSON.stringify({ ...edited.map, version: 2 }))).toBeNull();
  expect(moveMarker(edited, 'start', { x: 8, y: 8 })).toBeNull();
  const removed = editPiece(edited, 'bomb', { x: 8, y: 8, turn: 0 })!;
  expect(removed.board.map(({ item }) => item)).toEqual(['portal']);
});

it('uses custom portal reach for previews, the course and online board hashes', () => {
  const point = { x: 10, y: 13, turn: 2 as const, portalDistance: 6 };
  expect(previewPlacement([], 'portal', point).error).toBeUndefined();
  expect(
    previewPlacement([], 'portal', { ...point, portalDistance: 7.5 }).error,
  ).toBe('turn');
  expect(itemFootprints('portal', point)[1].x).toBeCloseTo(3.6);
  const part = { ...point, id: 'part-1', item: 'portal' as const, owner: 0 };
  expect(assembledCourse([part]).gadgets?.[0].link).toEqual({ x: 4, y: 13 });
  expect(boardHash([part])).not.toBe(
    boardHash([{ ...part, portalDistance: 5 }]),
  );
});

it('warns and drops a counterweight only after a runner enters its sensor', () => {
  const course = {
    ...blankDraft('orchard').course,
    gadgets: [
      { id: 'part-1', kind: 'drop' as const, x: 2, y: 5, turn: 0 as const },
    ],
  };
  const start = newRun(course);
  const input = {
    direction: 0 as const,
    sprint: false,
    jumpPressed: false,
    jumpHeld: false,
  };
  let current = start;
  for (let t = 0; t < DROP_WARNING; t++)
    current = stepRun(course, current, input);
  expect(current.layout.gadgets[0].y).toBe(5);
  current = stepRun(course, current, input);
  expect(current.layout.gadgets[0].y).toBeLessThan(5);
  expect(courseAt(course, 180).gadgets[0].y).toBe(5);
  for (let t = 0; t < 40; t++) current = stepRun(course, current, input);
  expect(current.player.pose).toBe('dead');
});

it('preserves unique characters when a seat changes its look', () => {
  const roster = chooseRunner(defaultRoster, 0, { character: 2, outfit: 3 });
  expect(roster.map(({ character }) => character)).toEqual([2, 1, 0, 3, 4, 5]);
  expect(roster[0].outfit).toBe(3);
  expect(defaultRoster[0]).toEqual({ character: 0, outfit: 0 });
});

it('moves a gate only along its reserved clearance and warns before closing', () => {
  const draft = editPiece(blankDraft('orchard'), 'gate', {
    x: 7.5,
    y: 12,
    turn: 0,
  })!;
  const gate = (tick: number) => courseAt(draft.course, tick).surfaces.at(-1)!;
  expect(gate(110).y).toBeGreaterThan(gate(0).y);
  expect(gateWarning(164)).toBe(true);
  expect(gate(215).y).toBe(gate(0).y);
});

it('applies movement settings to the same launch inputs without changing defaults', () => {
  const course = courses.loft;
  const frame = newRun(course);
  const neutral = {
    direction: 0 as const,
    sprint: false,
    jumpPressed: false,
    jumpHeld: false,
  };
  const grounded = stepRun(course, frame, neutral);
  const jumping = { ...neutral, jumpPressed: true, jumpHeld: true };
  const standard = stepRun(course, grounded, jumping);
  expect(
    stepRun(course, grounded, jumping, undefined, { jump: 1.2, gravity: 0.8 })
      .player.y,
  ).toBeGreaterThan(standard.player.y);
});

it('can finish Signal Loft using the normal sprint and jump simulation', () => {
  const course = courses.loft;
  let current = newRun(course);
  let held = false;
  for (
    let i = 0;
    i < 780 && !['dead', 'finish'].includes(current.player.pose);
    i++
  ) {
    const ground = current.layout.surfaces.find(
      ({ id }) => id === current.player.ground,
    );
    const jump = Boolean(
      ground && current.player.x >= ground.x + ground.w - 0.7,
    );
    if (ground) held = jump;
    current = stepRun(course, current, {
      direction: 1,
      sprint: true,
      jumpPressed: jump,
      jumpHeld: held,
    });
  }
  expect({
    pose: current.player.pose,
    x: Math.round(current.player.x),
  }).toEqual({ pose: 'finish', x: 28 });
});
