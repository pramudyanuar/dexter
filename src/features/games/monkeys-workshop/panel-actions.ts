import { type Panel, PIANO_NOTES } from './shared';

export type Operate = (action: string, index?: number, value?: number) => void;

export interface PanelAction {
  label: string;
  name?: string;
  action: string;
  index?: number;
  value?: number;
  selected?: boolean;
  disabled?: boolean;
}

export interface PanelFace {
  title: string;
  rows: PanelAction[][];
  rowLabels?: string[];
  commands: PanelAction[];
  status?: string;
  grid?: { size: number; columns: number; position: number };
}

const indices = (length: number) => Array.from({ length }, (_, i) => i);

export function panelFace(panel: Panel): PanelFace {
  const { control, size, limit, values, selected } = panel;
  const ids = indices(size);
  const confirm: PanelAction = { label: 'Confirm', action: 'confirm' };
  const clear: PanelAction = { label: 'Clear', action: 'clear' };
  if (control === 'cables') {
    return {
      title: 'Cut the matching cables',
      rows: [
        ids.map((index) => {
          const cut = values.includes(index);
          return {
            label: String(index + 1),
            name: (cut ? 'Cut cable ' : 'Cut cable at position ') + (index + 1),
            action: 'cut',
            index,
            selected: cut,
            disabled: cut,
          };
        }),
      ],
      commands: [],
      status: values.length + ' / ' + limit + ' cut',
    };
  }
  if (control === 'piano') {
    return {
      title: 'Play the notes in order',
      rows: [
        PIANO_NOTES.map((note, index) => ({
          label: note,
          name: 'Play ' + note,
          action: 'tap',
          index,
        })),
      ],
      commands: [clear],
      status:
        values.map((index) => PIANO_NOTES[index]).join(' ') ||
        'No notes played',
    };
  }
  if (control === 'counters') {
    return {
      title: 'Advance each counter, then confirm',
      rows: [
        ids.map((index) => ({
          label: String(values[index] ?? 0),
          name: 'Advance counter ' + (index + 1) + ' · ' + (values[index] ?? 0),
          action: 'advance',
          index,
        })),
      ],
      commands: [confirm],
    };
  }
  const relaySliders = control === 'relay' && values.length >= limit;
  const colorSliders = panel.family === 'M30';
  if (
    ['dials', 'sliders', 'gears', 'rotor'].includes(control) ||
    relaySliders
  ) {
    const tracks = relaySliders ? [0, 1] : ids;
    const detents = indices(relaySliders ? 4 : limit);
    return {
      title:
        control === 'sliders' || relaySliders
          ? 'Set each slider'
          : 'Turn each wheel',
      rowLabels: tracks.map((i) => 'Track ' + (i + 1)),
      rows: tracks.map((i) =>
        detents.map((v) => ({
          label: colorSliders ? ['Up', 'Center', 'Down'][v] : String(v + 1),
          name:
            'Track ' +
            (i + 1) +
            ', ' +
            (colorSliders
              ? ['upper end', 'center', 'lower end'][v]
              : 'detent ' + (v + 1)),
          action: 'set',
          index: i,
          value: v,
          selected: values[(relaySliders ? limit : 0) + i] === v,
          disabled: colorSliders && (v === 1 || values[i] !== 1),
        })),
      ),
      commands: colorSliders ? [] : [confirm],
    };
  }
  if (control === 'maze' || control === 'cursor') {
    const position = values[0];
    return {
      title: control === 'maze' ? 'Move the courier' : 'Move the cursor',
      grid: { size, columns: limit, position },
      rows: [
        ['Up', 'Right', 'Down', 'Left'].map((label, index) => ({
          label,
          action: 'move',
          index,
        })),
      ],
      status:
        'Row ' +
        (Math.floor(position / limit) + 1) +
        ', column ' +
        ((position % limit) + 1),
      commands: control === 'cursor' ? [confirm] : [],
    };
  }
  if (control === 'sort') {
    return {
      title: 'Select a token, then place it in a slot',
      rows: [
        ids.map((i) => ({
          label: 'Token ' + (i + 1),
          name:
            values[i] >= 0
              ? 'Token ' + (i + 1) + ' in slot ' + (values[i] + 1)
              : undefined,
          action: 'select',
          index: i,
          selected: selected === i,
          disabled: values[i] >= 0,
        })),
        ids.map((i) => ({
          label: 'Slot ' + (i + 1),
          action: 'place',
          index: i,
          selected: values.includes(i),
          disabled: selected === null || values.includes(i),
        })),
      ],
      commands: [],
    };
  }
  if (control === 'switches' || control === 'balance') {
    const prefix = control === 'balance' ? 'Block' : 'Switch';
    const keys = ids.map((i) => ({
      label: prefix + ' ' + (i + 1),
      name: prefix + ' ' + (i + 1) + (values[i] ? ' · On' : ' · Off'),
      action: 'toggle',
      selected: Boolean(values[i]),
      index: i,
    }));
    return {
      title:
        control === 'balance'
          ? 'Place blocks on the platform'
          : 'Set the switch bank',
      rows: [keys.slice(0, 3), keys.slice(3)].filter((row) => row.length),
      commands: [confirm],
    };
  }
  const sequence = ['path', 'order', 'rhythm', 'code'].includes(control);
  const confirmation = sequence || control === 'digits' || control === 'swap';
  const columns =
    control === 'grid' || control === 'swap'
      ? limit
      : control === 'digits'
        ? 5
        : 3;
  const keys = ids.map((i) => {
    const label = String(
      control === 'digits' ? i : control === 'swap' ? values[i] + 1 : i + 1,
    );
    return {
      label,
      name:
        control === 'swap'
          ? 'Position ' + (i + 1) + ', tile ' + label
          : undefined,
      action: control === 'swap' ? 'select' : 'tap',
      index: i,
      selected: selected === i || (control === 'path' && values.includes(i)),
      disabled: control === 'order' && values.includes(i),
    };
  });
  const title =
    control === 'digits'
      ? 'Enter the number'
      : control === 'swap'
        ? 'Select two tiles to swap them'
        : control === 'path'
          ? 'Trace the route through adjacent nodes'
          : control === 'order'
            ? 'Select each token in order'
            : control === 'choice'
              ? 'Choose the missing tile'
              : 'Tap positions in order';
  const status =
    control === 'digits'
      ? values.join('') || 'No digits entered'
      : sequence
        ? values.map((v) => v + 1).join(' → ') || 'No entries'
        : control === 'swap'
          ? undefined
          : control === 'relay'
            ? 'Keypad stage'
            : values.length + ' accepted';
  const commands = ['relay', 'choice', 'swap'].includes(control) ? [] : [clear];
  if (confirmation)
    commands.push({
      ...confirm,
      disabled:
        control === 'swap'
          ? false
          : control === 'order'
            ? values.length !== size
            : control === 'path'
              ? values.length < 2
              : values.length === 0,
    });
  return {
    title,
    status,
    rows: indices(Math.ceil(size / columns)).map((i) =>
      keys.slice(i * columns, (i + 1) * columns),
    ),
    commands,
  };
}
