import type { Role } from '@/features/games/logic/monkeys-config';

import { initialValues } from './mechanics';
import { type Operate, type PanelAction, panelFace } from './panel-actions';
import {
  type Clue,
  FAMILIES,
  type Panel,
  type PanelProfile,
  rulebookInstruction,
  type Rules,
  type Signal,
} from './shared';

export type Surface = 'machine' | 'instrument' | 'book';
export type ControlShape =
  | 'key'
  | 'pad'
  | 'cable'
  | 'piano'
  | 'counter'
  | 'ribbon'
  | 'switch'
  | 'block'
  | 'token'
  | 'slot'
  | 'detent'
  | 'confirm'
  | 'clear'
  | 'nameplate'
  | 'cover'
  | 'edge'
  | 'latch'
  | 'glass';

export interface SceneButton {
  id: string;
  label: string;
  name?: string;
  surface: Surface;
  module?: number;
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
  diagram?: readonly DiagramPart[];
}

interface DiagramPart {
  x: number;
  z: number;
  width: number;
  depth: number;
  shape: ControlShape;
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
  layout: readonly PanelProfile[];
  panels?: readonly Panel[];
  clue?: Clue;
  rules?: Rules;
  bookOpen: boolean;
  setBookOpen: (open: boolean) => void;
  locked?: boolean;
  reduced?: boolean;
  timer?: string;
  signals: Signal[];
  channels?: Channel[];
  status?: string;
  maintenance?: () => void;
  resetPanel?: (module: number) => void;
  focus: (index: number) => void;
  operate: (module: number, ...action: Parameters<Operate>) => void;
}

export const stationNames: Record<Role, string> = {
  blind: 'Hands',
  deaf: 'Eyes & voice',
  mute: 'Manual',
};

interface Detent {
  shape: 'slider' | 'wheel' | 'gear' | 'rotor';
  vertical?: boolean;
  x: number;
  z: number;
  radius: number;
  count: number;
  index: number;
  value: number;
}

export function moduleName(profile: PanelProfile) {
  return (
    'Panel ' +
    (profile.id + 1) +
    ' · ' +
    profile.family +
    ' ' +
    FAMILIES[profile.family]
  );
}

function moduleFace(p: StationProps, panel: Panel, live: boolean) {
  const buttons: SceneButton[] = [];
  const text: SceneText[] = [];
  const detents: Detent[] = [];
  const add = (button: Omit<SceneButton, 'surface' | 'module'>) =>
    buttons.push({ ...button, surface: 'machine', module: panel.id });
  const label = (textValue: string, z: number, width: number, depth: number) =>
    text.push({ text: textValue, x: 0, z, width, depth });
  const operate: Operate = (action, index, value) => {
    p.focus(panel.id);
    p.operate(panel.id, action, index, value);
  };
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
      id: [
        'module',
        panel.id,
        'control',
        entry.action,
        entry.index,
        entry.value,
      ].join('-'),
      label: name ?? entry.label,
      name: 'Panel ' + (panel.id + 1) + ' · ' + (entry.name ?? entry.label),
      shape,
      x,
      z,
      width,
      depth,
      selected: live ? entry.selected : undefined,
      control: {
        action: entry.action,
        index: entry.index,
        value: entry.value,
      },
      disabled: !live || entry.disabled || p.locked || panel.solved,
      press: () => operate(entry.action, entry.index, entry.value),
    });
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
      const vertical = panel.family === 'M30';
      const compact = face.rows.length === 4 && !slider;
      const x = vertical
        ? (index - (face.rows.length - 1) / 2) * 0.5
        : slider
          ? 0
          : compact
            ? ((index % 2) - 0.5) * 0.91 + (index < 2 ? -0.09 : 0.09)
            : (index - (face.rows.length - 1) / 2) * 0.72;
      const z = vertical
        ? -0.04
        : slider
          ? (index - (face.rows.length - 1) / 2) * 0.215 - 0.035
          : compact
            ? index < 2
              ? -0.24
              : 0.2
            : -0.025;
      const radius = vertical ? 0.37 : slider ? 0.74 : compact ? 0.177 : 0.267;
      detents.push({
        shape,
        vertical,
        x,
        z,
        radius,
        count: items.length,
        index,
        value: items.findIndex((item) => item.selected),
      });
      items.forEach((item, i) => {
        const angle = (2 * Math.PI * i) / items.length;
        const offset = radius * ((2 * i) / (items.length - 1) - 1);
        action(
          item,
          'detent',
          x + (vertical ? 0 : slider ? offset : Math.sin(angle) * radius),
          z + (vertical ? offset : slider ? 0 : -Math.cos(angle) * radius),
          slider ? 0.26 : 0.15,
          slider ? 0.18 : 0.15,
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
        active: live && i === position,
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
              : kind === 'cables'
                ? 'cable'
                : kind === 'piano'
                  ? 'piano'
                  : kind === 'counters'
                    ? 'counter'
                    : ['pads', 'rhythm', 'path'].includes(kind)
                      ? 'pad'
                      : 'key';
    const rows = ['switches', 'balance', 'ribbons'].includes(kind)
      ? [face.rows.flat()]
      : face.rows;
    const height =
      shape === 'ribbon' || shape === 'cable' || shape === 'piano'
        ? 0.56
        : Math.min(0.27, 0.65 / rows.length);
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
    face.commands.forEach((item) =>
      action(
        item,
        item.action === 'confirm' ? 'confirm' : 'clear',
        item.action === 'confirm' ? 0.77 : -0.77,
        0.49,
        0.42,
        0.21,
      ),
    );
  const status = live && !panel.solved ? face.status : undefined;
  if (status) label(status, 0.34, 2.11, 0.115);
  return { buttons, text, detents, status, panel: live ? panel : undefined };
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
  const clue = p.role === 'deaf' ? p.clue : undefined;
  const rules = p.role === 'mute' ? p.rules : undefined;
  const profile = p.layout[p.active];

  const modules = p.layout.map((profile, index) => {
    const operable = p.role === 'blind' && p.panels?.[index];
    const template = {
      ...profile,
      selected: null,
      values: initialValues(profile.control, profile.size),
    };
    const mount = moduleFace(p, operable || template, Boolean(operable));
    const name = moduleName(profile);
    const current = p.active === index;
    mount.buttons.push({
      id: 'panel-' + index,
      module: index,
      surface: 'machine',
      name:
        (p.role === 'blind' ? 'Panel ' + (index + 1) : name) +
        (profile.solved ? ' · Solved' : ''),
      label:
        (p.role === 'blind'
          ? 'Panel ' + (index + 1)
          : 'Panel ' + (index + 1) + ' · ' + profile.family) +
        (profile.solved ? '  ✓' : current ? '  •' : ''),
      shape: 'nameplate',
      x: 0,
      z: -0.565,
      width: 2.13,
      depth: 0.2,
      selected: current,
      press: () => {
        p.focus(index);
        state.inspect(p.role === 'blind' ? 'machine' : surface);
      },
    });
    if (
      p.role === 'blind' &&
      current &&
      (p.maintenance || (p.resetPanel && profile.solved))
    ) {
      mount.buttons.push({
        id: p.maintenance ? 'service' : 'reset-panel',
        module: index,
        surface: 'machine',
        label: p.maintenance ? 'Service' : 'Reset panel',
        name: p.maintenance ? 'Service case' : 'Reset panel',
        shape: 'clear',
        x: 0,
        z: 0.51,
        width: 0.55,
        depth: 0.19,
        disabled: p.locked,
        press: p.maintenance ?? (() => p.resetPanel?.(index)),
      });
    }
    return mount;
  });

  if (clue) {
    add({
      id: 'inspect-instrument',
      label: 'Inspect instrument',
      shape: 'glass',
      x: 1.11,
      z: -0.55,
      width: 0.24,
      depth: 0.23,
      press: () => state.inspect('instrument'),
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
      text.push(
        {
          x: -0.587,
          z: 0,
          width: 1.116,
          depth: 1.45,
          heading: p.labels[p.active],
          text: rulebookInstruction(rules),
          style: 'paper',
        },
        {
          x: 0.587,
          z: 0,
          width: 1.116,
          depth: 1.45,
          diagram: modules[p.active]?.buttons.filter(({ control }) => control),
          text: '',
          style: 'paper',
        },
      );
      for (const side of [-1, 1]) {
        add({
          id: side === -1 ? 'book-prev' : 'book-next',
          label: side === -1 ? 'Previous page' : 'Next page',
          shape: 'edge',
          x: side * 1.075,
          z: 0.25,
          width: 0.18,
          depth: 0.94,
          disabled: p.active + side < 0 || p.active + side >= p.labels.length,
          press: () => p.focus(p.active + side),
        });
      }
    }
  }

  if (clue) {
    label(
      (clue.badge ? clue.badge + ' · ' : '') +
        'Panel ' +
        (p.active + 1) +
        (profile ? ' · ' + profile.family : ''),
      -0.52,
      1.92,
      0.18,
      'title',
    );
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
    buttons: [
      ...modules.flatMap((mount) =>
        mount.buttons.filter(
          ({ control }) => (p.role === 'blind' && p.panels) || !control,
        ),
      ),
      ...buttons,
    ],
    station: { buttons, text },
    modules,
    text,
    surface,
    timer: p.role === 'deaf' ? p.timer : undefined,
    book: Boolean(rules),
    status: [p.status, receipt].filter(Boolean).join('  |  '),
  };
}
