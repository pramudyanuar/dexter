import type { Outcome, Puzzle } from './puzzles';

export function initialValues(
  control: Puzzle['panel']['control'],
  size: number,
  origin = 0,
) {
  switch (control) {
    case 'sort':
      return Array<number>(size).fill(-1);
    case 'dials':
    case 'counters':
    case 'sliders':
    case 'gears':
    case 'rotor':
    case 'balance':
    case 'switches':
      return Array<number>(size).fill(0);
    case 'swap':
      return Array.from({ length: size }, (_, i) => i);
    case 'path':
    case 'cursor':
    case 'maze':
      return [origin];
    default:
      return [];
  }
}

export function cellAt(
  position: number,
  direction: number,
  width: number,
  size: number,
) {
  switch (direction) {
    case 0:
      return position >= width ? position - width : null;
    case 1:
      return position % width < width - 1 ? position + 1 : null;
    case 2:
      return position + width < size ? position + width : null;
    case 3:
      return position % width > 0 ? position - 1 : null;
    default:
      return null;
  }
}

type ExtraResult = Outcome | null | undefined;

export function operateExtra(
  puzzle: Puzzle,
  action: unknown,
  index: unknown,
  value: unknown,
  valid: (input: unknown, length: number) => input is number,
  update: (values: number[], solved?: boolean, strike?: boolean) => Outcome,
  equal: (a: number[], b: number[]) => boolean,
): ExtraResult {
  const { panel, target, extra } = puzzle;
  const { control, size, limit, values, selected } = panel;
  if (panel.family === 'M30') {
    if (
      action !== 'set' ||
      !valid(index, size) ||
      (value !== 0 && value !== 2) ||
      values[index] !== 1
    )
      return null;
    if (target[index] !== value) return update(values, false, true);
    const next = values.map((previous, i) => (i === index ? value : previous));
    return update(next, equal(next, target));
  }
  if (control === 'cables') {
    if (action !== 'cut' || !valid(index, size) || values.includes(index))
      return null;
    if (!target.includes(index)) return update(values, false, true);
    const next = [...values, index];
    return update(next, next.length === target.length);
  }
  if (control === 'counters') {
    if (action === 'advance' && valid(index, size))
      return update(
        values.map((digit, i) => (i === index ? (digit + 1) % limit : digit)),
      );
    if (action !== 'confirm') return null;
    const solved = equal(values, target);
    return update(values, solved, !solved);
  }
  if (control === 'switches' || control === 'balance') {
    if (action === 'toggle' && valid(index, size))
      return update(values.map((v, i) => (i === index ? 1 - v : v)));
    return action === 'confirm'
      ? update(values, equal(values, target), !equal(values, target))
      : null;
  }
  if (control === 'swap') {
    if (action === 'select' && valid(index, size)) {
      if (selected === null) return { panel: { ...panel, selected: index } };
      return update(
        values.map((v, i) =>
          i === selected ? values[index] : i === index ? values[selected] : v,
        ),
      );
    }
    return action === 'confirm'
      ? update(values, equal(values, target), !equal(values, target))
      : null;
  }
  if (control === 'maze' || control === 'cursor') {
    const position = values[0];
    if (control === 'cursor' && action === 'confirm')
      return update(values, position === target[0], position !== target[0]);
    if (action !== 'move' || !valid(index, 4)) return null;
    const next = cellAt(position, index, limit, size);
    if (next === null || extra?.walls?.includes(next)) return null;
    if (control === 'cursor') return update([next]);
    if (next === target[1])
      return values.slice(1).includes(target[0])
        ? update([next], true)
        : update([extra?.origin ?? 0], false, true);
    return update([next, ...new Set([...values.slice(1), next])]);
  }
  if (control === 'path') {
    if (action === 'clear') return update([extra?.origin ?? 0]);
    if (action === 'confirm' && values.length > 1)
      return equal(values, target)
        ? update(values, true)
        : update([extra?.origin ?? 0], false, true);
    if (
      action !== 'tap' ||
      !valid(index, size) ||
      !extra?.links?.some(
        ([from, to]) => from === values.at(-1) && to === index,
      )
    )
      return null;
    return update([...values, index]);
  }
  if (control === 'order' || control === 'rhythm' || control === 'code') {
    if (action === 'clear') return update([]);
    if (
      action === 'tap' &&
      valid(index, size) &&
      values.length < limit &&
      (control !== 'order' || !values.includes(index))
    )
      return update([...values, index]);
    if (
      action !== 'confirm' ||
      !values.length ||
      (control === 'order' && values.length !== size)
    )
      return null;
    return equal(values, target)
      ? update(values, true)
      : update(control === 'order' ? values : [], false, true);
  }
  if (control === 'relay') {
    if (values.length < limit) {
      if (action !== 'tap' || !valid(index, 4)) return null;
      if (target[values.length] !== index) return update([], false, true);
      const keys = [...values, index];
      return update(keys.length === limit ? [...keys, 0, 0] : keys);
    }
    if (action === 'set' && valid(index, 2) && valid(value, 4))
      return update(values.map((v, i) => (i === index + limit ? value : v)));
    return action === 'confirm'
      ? update(values, equal(values, target), !equal(values, target))
      : null;
  }
  return undefined;
}
