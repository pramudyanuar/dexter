import type { Role } from '@/features/games/logic/monkeys-config';

// V8 scene_geometry uses meters. The renderer uses five units per meter
// with the table surface as its vertical origin.
const unit = 5;
const tabletop = 0.72;
function at(x: number, y: number, z: number): [number, number, number] {
  return [x * unit, (y - tabletop) * unit, z * unit];
}

export const stageLayout = {
  floor: -tabletop * unit,
  table: { width: 1.4 * unit, depth: 1.52 * unit },
  suitcase: {
    base: at(0, 0.79, 0.2),
    hinge: at(0, 0.86, -0.14),
    width: 0.86 * unit,
    depth: 0.68 * unit,
    lidHeight: 0.58 * unit,
    lidThickness: 0.052 * unit,
    wall: 0.045 * unit,
    radius: 0.055 * unit,
    inset: 0.035 * unit,
    lidOpening: (96 * Math.PI) / 180,
  },
  book: { center: at(0, 0.91, -0.48), scale: (0.52 * unit) / 2.48 },
  seats: {
    blind: { eye: at(0, 1.23, 1.04), look: at(0, 0.79, 0.3), yaw: 55 },
    deaf: { eye: at(-1.03, 1.29, 0.3), look: at(0, 1.02, -0.05), yaw: 80 },
    mute: { eye: at(0, 1.23, -1.06), look: at(0, 0.89, -0.46), yaw: 80 },
  } satisfies Record<Role, { eye: number[]; look: number[]; yaw: number }>,
} as const;

export function caseSlots(count: number) {
  const columns = count === 4 ? 2 : Math.min(3, Math.max(1, count));
  const rows = Math.ceil(count / columns);
  const scale = Math.min(
    0.82,
    (stageLayout.suitcase.width - 0.22) / (2.48 * columns),
    (stageLayout.suitcase.depth - 0.32) / (1.49 * Math.max(1, rows)),
  );
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, count - row * columns);
    return {
      x: ((index % columns) - (inRow - 1) / 2) * 2.48 * scale,
      z: (row - (rows - 1) / 2) * 1.49 * scale,
      scale,
    };
  });
}
