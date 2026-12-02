import type { Role } from '@/features/games/logic/monkeys-config';

import { type Operate, type PanelAction, panelFace } from './panel-actions';
import type { Clue, Panel, Signal } from './shared';

export type Surface = 'machine' | 'instrument' | 'book';
export type ControlShape =
  | 'key'
  | 'pad'
  | 'ribbon'
  | 'switch'
  | 'block'
  | 'token'
  | 'slot'
  | 'detent'
  | 'confirm'
  | 'clear'
  | 'selector'
  | 'cover'
  | 'edge'
  | 'latch'
  | 'glass';

export interface SceneButton {
  id: string;
  label: string;
  name?: string;
  surface: Surface;
  shape: ControlShape;
  x: number;
  z: number;
  width: number;
  depth: number;
  disabled?: boolean;
  selected?: boolean;
  expanded?: boolean;
  control?: Pick<PanelAction, 'action' | 'index' | 'value'>;
  press: () => void;
}

export interface SceneText {
  text: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  style?: 'title' | 'display' | 'paper' | 'indicator';
  heading?: string;
  active?: boolean;
}

export interface Channel {
  label: string;
  signs: readonly string[];
  send: (sign: string) => void;
}

export interface StationProps {
  demo?: boolean;
  role: Role;
  active: number;
  labels: string[];
  solved?: boolean[];
  panel?: Panel;
  clue?: Clue;
  rules?: readonly [string, string];
  bookOpen: boolean;
  setBookOpen: (open: boolean) => void;
  locked?: boolean;
  reduced?: boolean;
  timer?: string;
  signals: Signal[];
  channels?: Channel[];
  status?: string;
  maintenance?: () => void;
  resetPanel?: () => void;
  focus: (index: number) => void;
  operate: Operate;
}

export const stationNames: Record<Role, string> = {
  blind: 'Hands',
  deaf: 'Eyes & voice',
  mute: 'Manual',
};

interface Detent {
  shape: 'slider' | 'wheel' | 'gear' | 'rotor';
  x: number;
  z: number;
  radius: number;
  count: number;
  index: number;
  value: number;
}

export function stationFace(
  p: StationProps,
  state: {
    pulse: number | null;
    replayClue: () => void;
    inspect: (surface: Surface) => void;
  },
) {
  const buttons: SceneButton[] = [];
  const text: SceneText[] = [];
  const detents: Detent[] = [];
  const surface: Surface =
    p.role === 'blind' ? 'machine' : p.role === 'deaf' ? 'instrument' : 'book';
  const add = (button: Omit<SceneButton, 'surface'>): void => {
    buttons.push({ ...button, surface });
  };
  const label = (
    textValue: string,
    z: number,
    width = 2.15,
    depth = 0.15,
    style: SceneText['style'] = 'display',
  ) => text.push({ text: textValue, x: 0, z, width, depth, style });
  const panel = p.role === 'blind' ? p.panel : undefined;
  const clue = p.role === 'deaf' ? p.clue : undefined;
  const rules = p.role === 'mute' ? p.rules : undefined;
  let panelStatus: string | undefined;

  if (surface !== 'book') {
    const count = p.labels.length;
    const pitch = Math.min(0.35, 2.36 / count);
    p.labels.forEach((name, index) =>
      add({
        id: 'panel-' + index,
        name: name + (p.solved?.[index] ? ' · Solved' : ''),
        label: String(index + 1) + (p.solved?.[index] ? ' ✓' : ''),
        shape: 'selector',
        x: pitch * (index - (count - 1) / 2),
        z: 0.76,
        width: pitch - 0.024,
        depth: 0.19,
        selected: p.active === index,
        press: () => p.focus(index),
      }),
    );
    if (count)
      add({
        id: 'inspect-' + surface,
        label:
          surface === 'machine' ? 'Inspect mechanism' : 'Inspect instrument',
        shape: 'glass',
        x: 1.11,
        z: -0.55,
        width: 0.24,
        depth: 0.23,
        press: () => state.inspect(surface),
      });
  }

  if (rules) {
    add({
      id: 'book-toggle',
      label: p.bookOpen ? 'Close rulebook' : 'Open rulebook',
      shape: p.bookOpen ? 'latch' : 'cover',
      expanded: p.bookOpen,
      x: p.bookOpen ? 0 : 0.58,
      z: p.bookOpen ? 0.78 : 0,
      width: p.bookOpen ? 0.23 : 1.17,
      depth: p.bookOpen ? 0.16 : 1.44,
      press: () => {
        if (!p.bookOpen) state.inspect('book');
        p.setBookOpen(!p.bookOpen);
      },
    });
    if (p.bookOpen) {
      rules.forEach((rule, index) => {
        const side = index === 0 ? -1 : 1;
        text.push({
          x: side * 0.587,
          z: 0,
          width: 1.116,
          depth: 1.45,
          heading: (index === 0 ? 'Sun' : 'Moon') + ' · ' + p.labels[p.active],
          text: rule,
          style: 'paper',
        });
        add({
          id: index === 0 ? 'book-prev' : 'book-next',
          label: index === 0 ? 'Previous page' : 'Next page',
          shape: 'edge',
          x: side * 1.075,
          z: 0.25,
          width: 0.18,
          depth: 0.94,
          disabled:
            index === 0 ? p.active === 0 : p.active >= p.labels.length - 1,
          press: () => p.focus(p.active + side),
        });
      });
    }
  }

  if (panel) {
    const face = panelFace(panel);
    const action = (
      entry: PanelAction,
      shape: ControlShape,
      x: number,
      z: number,
      width: number,
      depth: number,
      name?: string,
    ) =>
      add({
        id: ['control', entry.action, entry.index, entry.value].join('-'),
        label: name ?? entry.label,
        name: entry.name ?? entry.label,
        shape,
        x,
        z,
        width,
        depth,
        selected: entry.selected,
        control: {
          action: entry.action,
          index: entry.index,
          value: entry.value,
        },
        disabled: entry.disabled || p.locked || panel.solved,
        press: () => p.operate(entry.action, entry.index, entry.value),
      });
    label(
      panel.solved ? 'Panel ' + (p.active + 1) + ' · Solved' : face.title,
      -0.59,
      1.84,
      0.12,
      'title',
    );
    const kind = panel.control;
    if (face.rowLabels) {
      const shape =
        kind === 'sliders' || kind === 'relay'
          ? 'slider'
          : kind === 'gears'
            ? 'gear'
            : kind === 'rotor'
              ? 'rotor'
              : 'wheel';
      face.rows.forEach((items, index) => {
        const slider = shape === 'slider';
        const x = slider ? 0 : (index - (face.rows.length - 1) / 2) * 0.72;
        const z = slider ? -0.21 + index * 0.27 : -0.025;
        const radius = slider ? 0.74 : 0.29;
        detents.push({
          shape,
          x,
          z,
          radius,
          count: items.length,
          index,
          value: items.findIndex((item) => item.selected),
        });
        items.forEach((item, i) => {
          const angle = (2 * Math.PI * i) / items.length;
          action(
            item,
            'detent',
            x +
              (slider
                ? radius * ((2 * i) / (items.length - 1) - 1)
                : Math.sin(angle) * radius),
            z + (slider ? 0 : -Math.cos(angle) * radius),
            slider ? 0.26 : 0.166,
            slider ? 0.18 : 0.166,
          );
        });
      });
    } else if (face.grid) {
      const { columns, size, position } = face.grid;
      const cell = Math.min(0.23, 0.72 / columns);
      for (let i = 0; i < size; i++) {
        text.push({
          text: String(i + 1),
          x: -0.57 + ((i % columns) + 0.5 - columns / 2) * cell,
          z: -0.42 + (Math.floor(i / columns) + 0.5) * cell,
          width: cell - 0.012,
          depth: cell - 0.012,
          style: 'indicator',
          active: i === position,
        });
      }
      face.rows[0].forEach((item, index) =>
        action(
          item,
          'key',
          0.58 + [0, 0.21, 0, -0.21][index],
          -0.07 + [-0.22, 0, 0.22, 0][index],
          0.19,
          0.19,
          ['↑', '→', '↓', '←'][index],
        ),
      );
    } else {
      const shape: ControlShape =
        kind === 'switches'
          ? 'switch'
          : kind === 'balance'
            ? 'block'
            : kind === 'sort' || kind === 'order'
              ? 'token'
              : kind === 'ribbons'
                ? 'ribbon'
                : ['pads', 'rhythm', 'path'].includes(kind)
                  ? 'pad'
                  : 'key';
      const rows = ['switches', 'balance', 'ribbons'].includes(kind)
        ? [face.rows.flat()]
        : face.rows;
      const height =
        shape === 'ribbon' ? 0.56 : Math.min(0.27, 0.65 / rows.length);
      rows.forEach((items, row) => {
        const width = Math.min(0.48, 2.12 / items.length);
        items.forEach((item, column) => {
          const form = item.action === 'place' ? 'slot' : shape;
          action(
            item,
            form,
            width * (column - (items.length - 1) / 2),
            (row - (rows.length - 1) / 2) * (height + 0.022) - 0.055,
            width - 0.038,
            height - 0.018,
            form === 'token' ||
              form === 'slot' ||
              form === 'switch' ||
              form === 'block'
              ? String((item.index ?? 0) + 1)
              : item.label,
          );
        });
      });
    }

    if (!p.demo)
      face.commands.forEach((item, i) =>
        action(
          item,
          item.action === 'confirm' ? 'confirm' : 'clear',
          i === 0 ? 0.81 : 0.31,
          0.48,
          0.42,
          0.21,
        ),
      );
    if (p.maintenance || (p.resetPanel && panel.solved))
      add({
        id: p.maintenance ? 'service' : 'reset-panel',
        label: p.maintenance ? 'Service case' : 'Reset panel',
        shape: 'clear',
        x: -0.77,
        z: 0.48,
        width: 0.48,
        depth: 0.21,
        disabled: p.locked,
        press: p.maintenance ?? p.resetPanel!,
      });
    panelStatus = face.status;
    if (panelStatus) label(panelStatus, 0.37, 1.33, 0.1);
  }

  if (clue) {
    label(clue.badge + ' · ' + p.labels[p.active], -0.52, 1.92, 0.18, 'title');
    label(clue.prompt, -0.34, 2.04, 0.16);
    const grid = clue.grid && clue.replay ? clue.grid : undefined;
    const items = grid
      ? Array.from({ length: grid ** 2 }, (_, i) => String(i + 1))
      : clue.marks;
    const columns = grid ?? (items.length > 10 ? 5 : items.length > 4 ? 3 : 2);
    const cell = grid ? Math.min(0.24, 0.68 / grid) : 2.05 / columns;
    const height = Math.min(0.16, 0.55 / Math.ceil(items.length / columns));
    items.forEach((item, index) =>
      text.push({
        text: grid ? item : index + 1 + ' · ' + item,
        x: cell * ((index % columns) + 0.5 - columns / 2),
        z: -0.19 + (Math.floor(index / columns) + 0.5) * height,
        width: cell - 0.022,
        depth: height - 0.018,
        style: 'indicator',
        active:
          state.pulse !== null &&
          (grid ? item === clue.marks[state.pulse] : index === state.pulse),
      }),
    );
    if (clue.key) label(clue.key.join(' / '), 0.41, 2.02, 0.11);
    if (clue.replay) {
      text.push({
        text: 'Order · ' + clue.marks.join(' → '),
        x: 0.25,
        z: 0.53,
        width: 1.6,
        depth: 0.13,
      });
      if (!p.reduced)
        add({
          id: 'clue-replay',
          label: 'Replay marks',
          shape: 'clear',
          x: -0.83,
          z: 0.52,
          width: 0.42,
          depth: 0.17,
          press: state.replayClue,
        });
    }
  }
  const latest = p.signals.at(-1);
  const receipt = latest
    ? stationNames[latest.from] +
      ' · ' +
      latest.sign +
      ' · Panel ' +
      (latest.module + 1)
    : '';
  return {
    buttons,
    text,
    surface,
    solved: p.solved,
    detents,
    panel,
    timer: p.role === 'deaf' ? p.timer : undefined,
    book: Boolean(rules),
    status: [p.status ?? panelStatus, receipt].filter(Boolean).join('  |  '),
  };
}
