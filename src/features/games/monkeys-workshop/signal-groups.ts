const groups = [
  {
    id: 'quick',
    label: 'Quick',
    signs: [
      'Sun',
      'Moon',
      'Point',
      'Yes',
      'No',
      'Repeat',
      'Leaf',
      'Star',
      'Wave',
      'Quiet',
      'Middle finger',
      'Confused',
    ],
  },
  {
    id: 'direction',
    label: 'Direction',
    signs: [
      'Up',
      'Down',
      'Left',
      'Right',
      'Forward',
      'Reverse',
      'Rotate left',
      'Rotate right',
      'Mirror rows',
      'Mirror columns',
    ],
  },
  {
    id: 'action',
    label: 'Action',
    signs: [
      'Set',
      'Tap',
      'Cut',
      'Place',
      'Confirm',
      'Clear',
      'On',
      'Off',
      'Add',
      'Subtract',
      'Double',
      'Oldest',
      'Smallest',
      'Largest',
    ],
  },
] as const;

export function signalGroups(signs: readonly string[]) {
  return [
    ...groups.map((group) => ({
      ...group,
      signs: signs.filter((sign) => group.signs.some((item) => item === sign)),
    })),
    {
      id: 'number',
      label: 'Number',
      signs: signs.filter((sign) => /^\d+$/.test(sign)),
    },
  ].filter((group) => group.signs.length);
}
