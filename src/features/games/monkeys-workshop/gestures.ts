export function handPose(sign: string) {
  if (/^\d+$/.test(sign)) {
    const count = Number(sign);
    return { kind: 'count', count } as const;
  }
  switch (sign) {
    case 'Quiet':
      return { kind: 'quiet' } as const;
    case 'Middle finger':
      return { kind: 'middle' } as const;
    case 'Confused':
      return { kind: 'confused' } as const;
    case 'Repeat':
      return { kind: 'repeat' } as const;
    case 'Yes':
    case 'On':
    case 'Confirm':
      return { kind: 'thumbs-up' } as const;
    case 'No':
    case 'Off':
    case 'Clear':
      return { kind: 'thumbs-down' } as const;
    case 'Left':
    case 'Rotate left':
      return { kind: 'left' } as const;
    case 'Right':
    case 'Rotate right':
      return { kind: 'right' } as const;
    case 'Up':
    case 'Add':
    case 'Star':
    case 'Largest':
      return { kind: 'up' } as const;
    case 'Down':
    case 'Subtract':
    case 'Smallest':
      return { kind: 'down' } as const;
    case 'Point':
    case 'Tap':
    case 'Set':
    case 'Place':
    case 'Forward':
      return { kind: 'point' } as const;
    case 'Sun':
      return { kind: 'sun' } as const;
    case 'Moon':
      return { kind: 'moon' } as const;
    case 'Reverse':
    case 'Mirror rows':
    case 'Mirror columns':
    case 'Double':
    case 'Cut':
      return { kind: 'both' } as const;
    default:
      return { kind: 'wave' } as const;
  }
}

const countTiming = [100, 240, 1150, 260] as const;
const reactionTiming = new Map<
  string,
  readonly [number, number, number, number]
>([
  ['Quiet', [100, 270, 950, 260]],
  ['Middle finger', [90, 230, 900, 260]],
  ['Confused', [120, 300, 1000, 300]],
  ['Yes', [100, 270, 1000, 260]],
  ['No', [100, 270, 1000, 260]],
  ['Repeat', [100, 260, 1200, 260]],
  ['Point', [80, 220, 1250, 250]],
]);

export function emoteDuration(sign: string) {
  const [anticipation, raise, hold, lower] =
    reactionTiming.get(sign) ?? countTiming;
  return anticipation + raise + hold + lower;
}

export function emoteWeight(sign: string, elapsed: number, reduced: boolean) {
  const [anticipation, raise, hold, lower] =
    reactionTiming.get(sign) ?? countTiming;
  const peak = anticipation + raise;
  const end = peak + hold + lower;
  if (elapsed < 0 || elapsed >= end) return 0;
  if (reduced) return 1;
  const amount = Math.max(
    0,
    Math.min(1, (elapsed - anticipation) / raise, (end - elapsed) / lower),
  );
  return amount * amount * (3 - 2 * amount);
}

export function actorEmote(
  signals: readonly Signal[],
  actor: Signal['from'],
  now: number,
  reduced: boolean,
) {
  const signal = signals.findLast(
    (entry) => entry.from === actor && entry.startedAt !== undefined,
  );
  if (signal?.startedAt === undefined) return undefined;
  const elapsed = Math.max(0, now - signal.startedAt);
  if (elapsed >= emoteDuration(signal.sign)) return undefined;
  return {
    signal,
    age: elapsed / 1000,
    weight: emoteWeight(signal.sign, elapsed, reduced),
    pose: handPose(signal.sign),
  };
}

export function gestureWeight(age: number, reduced: boolean) {
  if (age < 0 || age >= 1) return 0;
  if (reduced) return 1;
  const amount = Math.min(1, age / 0.16, (1 - age) / 0.16);
  return amount * amount * (3 - 2 * amount);
}
import type { Signal } from './shared';
