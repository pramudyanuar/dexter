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
    case 'Repeat':
    case 'Cut':
      return { kind: 'both' } as const;
    default:
      return { kind: 'wave' } as const;
  }
}

export function gestureWeight(age: number, reduced: boolean) {
  if (age < 0 || age >= 1) return 0;
  if (reduced) return 1;
  const amount = Math.min(1, age / 0.16, (1 - age) / 0.16);
  return amount * amount * (3 - 2 * amount);
}
