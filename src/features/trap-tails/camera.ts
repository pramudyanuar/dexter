import { type Course, DEFAULT_BOUNDS, HEIGHT, WIDTH } from './content';

type Point = { x: number; y: number };
export type Framing = Point & { width: number };
export const WIDE: Framing = { x: WIDTH / 2, y: HEIGHT / 2, width: WIDTH };
export const ASPECT = WIDTH / HEIGHT;

export function wideFrame(bounds?: Course['bounds']): Framing {
  if (!bounds || bounds === DEFAULT_BOUNDS) return WIDE;
  return {
    x: bounds.width / 2,
    y: bounds.height / 2,
    width: Math.max(bounds.width, bounds.height * ASPECT),
  };
}

export function worldToViewport(point: Point, view: Framing): Point {
  return {
    x: (point.x - view.x) / view.width + 0.5,
    y: (view.y - point.y) / (view.width / ASPECT) + 0.5,
  };
}

export function viewportToWorld(point: Point, view: Framing): Point {
  return {
    x: view.x + (point.x - 0.5) * view.width,
    y: view.y - (point.y - 0.5) * (view.width / ASPECT),
  };
}

export function frameRunners(
  runners: Point[],
  fixed: boolean,
  bounds?: Course['bounds'],
): Framing {
  const wide = wideFrame(bounds);
  if (fixed || !runners.length) return wide;
  const left = Math.min(...runners.map((p) => p.x)) - 4;
  const right = Math.max(...runners.map((p) => p.x)) + 5;
  const bottom = Math.min(...runners.map((p) => p.y)) - 2;
  const top = Math.max(...runners.map((p) => p.y)) + 3.4;
  const width = Math.min(
    wide.width,
    Math.max(18, right - left, (top - bottom) * ASPECT),
  );
  const margin = (wide.width - width) / 2;
  return {
    x: Math.max(wide.x - margin, Math.min(wide.x + margin, (left + right) / 2)),
    y: Math.max(
      wide.y - margin / ASPECT,
      Math.min(wide.y + margin / ASPECT, (bottom + top) / 2),
    ),
    width,
  };
}
