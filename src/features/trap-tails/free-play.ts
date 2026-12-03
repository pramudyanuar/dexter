import { z } from 'zod';

import { type ArenaId, arenaIds, type Course, DEFAULT_BOUNDS } from './content';
import {
  assembledCourse,
  blastRadius,
  BOARD_LIMIT,
  type ItemId,
  itemIds,
  type Part,
  partyCourses,
  type Position,
  previewPlacement,
} from './items';
import { overlaps, type Point } from './mechanisms';
import { BODY_HEIGHT, HALF_WIDTH } from './movement';

const point = z.object({
  x: z.number().min(0).max(64),
  y: z.number().min(0).max(64),
});
const mapSchema = z.object({
  version: z.literal(1),
  arena: z.enum(arenaIds),
  start: point.optional(),
  finish: point.optional(),
  pieces: z
    .array(
      point.extend({
        item: z.enum(itemIds),
        turn: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
        portalDistance: z.number().optional(),
      }),
    )
    .max(BOARD_LIMIT),
});
type EditorMap = z.infer<typeof mapSchema>;
export type Draft = {
  map: EditorMap;
  course: Course;
  board: Part[];
  base: Course;
};

export function blankDraft(arena: ArenaId): Draft {
  const base = partyCourses[arena];
  return {
    map: { version: 1, arena, pieces: [] },
    base,
    course: base,
    board: [],
  };
}

function assembleDraft(map: EditorMap): Draft | null {
  const original: Course = partyCourses[map.arena];
  const { width, height } = original.bounds ?? DEFAULT_BOUNDS;
  const start = map.start ?? original.start;
  const goal = { ...original.goal, ...map.finish };
  const spawn = {
    x: start.x - HALF_WIDTH,
    y: start.y,
    w: HALF_WIDTH * 2,
    h: BODY_HEIGHT,
  };
  if (
    (map.start &&
      (start.x < 1.4 ||
        start.x > width - 2.75 ||
        start.y < 0.35 ||
        start.y + 1.85 > height ||
        original.surfaces.some((s) => overlaps(s, spawn)))) ||
    (map.finish &&
      (goal.x < 0.45 ||
        goal.x + goal.w + 0.45 > width ||
        goal.y < 0.36 ||
        goal.y + goal.h + 0.41 > height ||
        original.surfaces.some((s) => overlaps(s, goal)))) ||
    overlaps(spawn, goal)
  )
    return null;

  const base = { ...original, start, goal };
  const board: Part[] = [];
  let course = base;
  for (const piece of map.pieces) {
    if (blastRadius(piece.item)) return null;
    const { point, error, mount } = previewPlacement(
      board,
      piece.item,
      piece,
      base,
      course,
    );
    if (error) return null;
    board.push({
      ...point,
      item: piece.item,
      id: `editor-${board.length}`,
      owner: 0,
      mount,
    });
    course = assembledCourse(board, base);
  }
  return { map, board, course, base };
}

export function readDraft(raw: string): Draft | null {
  if (raw.length > 12_000) return null;
  try {
    const parsed = mapSchema.safeParse(JSON.parse(raw));
    return parsed.success ? assembleDraft(parsed.data) : null;
  } catch {
    return null;
  }
}

export function editPiece(
  draft: Draft,
  item: ItemId,
  position: Position,
): Draft | null {
  const preview = previewPlacement(
    draft.board,
    item,
    position,
    draft.base,
    draft.course,
  );
  if (preview.error) return null;
  const pieces = blastRadius(item)
    ? draft.map.pieces.filter(
        (_, i) => !preview.targets.includes(draft.board[i].id),
      )
    : [...draft.map.pieces, { ...position, item }];
  return assembleDraft({ ...draft.map, pieces });
}

export function moveMarker(
  draft: Draft,
  marker: 'start' | 'finish',
  point: Point,
) {
  return assembleDraft({
    ...draft.map,
    [marker]: {
      x: Math.round(point.x * 2) / 2,
      y: Math.round(point.y * 2) / 2,
    },
  });
}
