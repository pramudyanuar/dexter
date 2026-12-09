import type { Role } from '@/features/games/logic/monkeys-config';

import { initialValues } from './mechanics';
import { type Operate, type PanelAction, panelFace } from './panel-actions';
import {
  type Clue,
  FAMILIES,
  type Panel,
  type PanelProfile,
  rulebookInstruction,
  rulebookSpread,
  type Rules,
  type Signal,
} from './shared';

export type Surface = 'machine' | 'instrument' | 'book';
export type ControlShape =
  | 'key'
  | 'pad'
  | 'cable'
  | 'piano'
  | 'wheel'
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
  tint?: string;
  drag?: (value: number) => void;
  press: () => void;
}

export interface SceneText {
  text: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  style?:
    | 'title'
    | 'display'
    | 'paper'
    | 'indicator'
    | 'timer'
    | 'lamp'
    | 'tactile'
    | 'gauge';
  tint?: string;
  gauge?: { balance: boolean; value?: number };
  mazeDisplay?: {
    columns: number;
    marker?: number;
    destination?: number;
  };
  heading?: string;
  active?: boolean;
  diagram?: readonly DiagramPart[];
  diagramDetents?: readonly Pick<
    Detent,
    'shape' | 'vertical' | 'x' | 'z' | 'radius'
  >[];
  diagramKind?: PanelProfile['family'];
  maps?: string[];
  table?: ReturnType<typeof rulebookSpread>['table'];
}

interface DiagramPart {
  label: string;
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
  bookSections?: readonly PanelProfile[];
  panels?: readonly Panel[];
  observed?: readonly Panel[];
  clue?: Clue;
  clues?: readonly Clue[];
  rules?: Rules;
  bookOpen: boolean;
  setBookOpen: (open: boolean) => void;
  bookIndex?: boolean;
  setBookIndex?: (open: boolean) => void;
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
  if (live && panel.tactile) {
    text.push({
      text: panel.tactile,
      x: 0,
      z: 0.47,
      width: 1.37,
      depth: 0.14,
      style: 'tactile',
    });
  }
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
      disabled:
        p.role !== 'blind' ||
        !live ||
        entry.disabled ||
        p.locked ||
        panel.solved,
      press: () => operate(entry.action, entry.index, entry.value),
    });
  const kind = panel.control;
  if (kind === 'rising-slider') {
    const z = -0.1;
    const radius = 0.34;
    const value = 1 - (panel.hazardLevel ?? 0);
    detents.push({
      shape: 'slider',
      vertical: true,
      x: 0,
      z,
      radius,
      count: 2,
      index: 0,
      value,
    });
    action(
      face.rows[0][0],
      'detent',
      0,
      z + (2 * value - 1) * radius,
      0.36,
      0.22,
    );
    buttons[buttons.length - 1].drag = (value) => operate('drag', 0, value);
  } else if (kind === 'arrows' || panel.family === 'M42') {
    const positions = [
      [0, -0.33],
      [0.6, -0.04],
      [0, 0.25],
      [-0.6, -0.04],
    ];
    face.rows[0].forEach((entry, index) => {
      const [x, z] = positions[index];
      action(entry, 'key', x, z, 0.39, 0.22);
    });
  } else if (kind === 'symbol-wheel') {
    face.rows[0].forEach((entry, i) =>
      action(entry, 'pad', (i - 1) * 0.54, 0.33, 0.3, 0.24),
    );
    action(face.commands[0], 'wheel', 0, -0.17, 0.59, 0.52);
  } else if (face.rowLabels) {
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
                    : [
                          'pads',
                          'rhythm',
                          'path',
                          'soundboard',
                          'alarm',
                          'pressure',
                          'stabilizer',
                        ].includes(kind)
                      ? 'pad'
                      : 'key';
    const rows = ['switches', 'balance', 'ribbons'].includes(kind)
      ? [face.rows.flat()]
      : face.rows;
    const height =
      shape === 'cable'
        ? 0.78
        : shape === 'ribbon' || shape === 'piano'
          ? 0.56
          : Math.min(0.27, 0.65 / rows.length);
    rows.forEach((items, row) => {
      const width = Math.min(0.48, 2.12 / items.length);
      items.forEach((item, column) => {
        const form = item.action === 'place' ? 'slot' : shape;
        action(
          item,
          form,
          width * (column - (items.length - 1) / 2) -
            (shape === 'cable' ? 0.14 : 0),
          (row - (rows.length - 1) / 2) * (height + 0.022) - 0.055,
          width - 0.038,
          height - 0.018,
          form === 'token' ||
            form === 'slot' ||
            form === 'switch' ||
            form === 'block'
            ? String((item.index ?? 0) + 1)
            : shape === 'cable' && panel.family === 'M28'
              ? String(column + 1)
              : item.label,
        );
      });
    });
  }

  if (!p.demo && kind !== 'symbol-wheel')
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
  return {
    family: panel.family,
    buttons,
    text,
    detents,
    status,
    panel: live ? panel : undefined,
  };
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
    const panel =
      p.role === 'blind'
        ? p.panels?.[index]
        : p.role === 'deaf'
          ? p.observed?.[index]
          : undefined;
    const template = {
      ...profile,
      selected: null,
      values: initialValues(profile.control, profile.size),
    };
    const mount = moduleFace(p, panel ?? template, Boolean(panel));
    const localClue = p.role === 'deaf' ? p.clues?.[index] : undefined;
    if (localClue && profile.family === 'M28') {
      for (const button of mount.buttons) {
        if (button.shape === 'cable' && button.control?.index !== undefined)
          button.tint = localClue.marks[button.control.index + 1];
      }
    }
    const balance = profile.family === 'M46';
    const hasGauge = balance || profile.family === 'M44';
    if (hasGauge) {
      const level = p.role === 'deaf' ? panel?.hazardLevel : undefined;
      mount.text.push({
        x: 0,
        z: -0.346,
        width: 1.12,
        depth: 0.32,
        text: localClue?.marks[0] ?? '',
        style: 'gauge',
        gauge: {
          balance,
          value: level === undefined || balance ? level : level * 2 - 1,
        },
      });
    }
    if (profile.family === 'M28') {
      const lamp = localClue?.marks[0]?.split(' ').at(-1);
      mount.text.push({
        text: lamp ?? '',
        x: 0.9,
        z: -0.11,
        width: 0.29,
        depth: 0.29,
        style: 'lamp',
        tint: lamp,
      });
    }
    const maze = profile.family === 'M42';
    if (maze) {
      const columns = profile.limit;
      const coordinate = (mark?: string) => {
        const cell = mark?.match(/row (\d+), column (\d+)/);
        if (cell) return (Number(cell[1]) - 1) * columns + Number(cell[2]) - 1;
      };
      mount.text.push({
        x: -0.89,
        z: -0.318,
        width: 0.385,
        depth: 0.27,
        text: '',
        mazeDisplay: {
          columns,
          marker: coordinate(localClue?.marks[0]),
          destination: coordinate(localClue?.marks[1]),
        },
      });
    }
    if (
      localClue &&
      !localClue.replay &&
      profile.family !== 'M28' &&
      !hasGauge &&
      !maze
    ) {
      const marks = localClue.marks;
      const perRow = Math.min(4, marks.length);
      marks.forEach((mark, item) => {
        const width = 2.12 / perRow;
        const lastColor = mark.split(' ').at(-1)?.toLowerCase();
        mount.text.push({
          text: mark,
          x: ((item % perRow) + 0.5 - perRow / 2) * width,
          z: -0.445 + Math.floor(item / perRow) * 0.112,
          width: width - 0.025,
          depth: 0.105,
          style: 'indicator',
          tint: lastColor,
        });
      });
    }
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
        p.role === 'blind'
          ? ''
          : FAMILIES[profile.family] +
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
    const sections = p.bookSections ?? p.layout;
    const section = sections[p.active];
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
        p.setBookIndex?.(false);
        p.setBookOpen(!p.bookOpen);
      },
    });
    if (p.bookOpen) {
      const book = rulebookSpread(rulebookInstruction(rules));
      const authored = section && Number(section.family.slice(1)) >= 28;
      const template = section && {
        ...section,
        values: initialValues(section.control, section.size),
        selected: null,
      };
      const schematic =
        modules[p.active] ?? (template && moduleFace(p, template, false));
      const diagram = schematic?.buttons.filter(
        ({ control, shape }) => control && shape !== 'detent',
      );
      const diagramDetents = schematic?.detents.map(
        ({ shape, vertical, x, z, radius }) => ({
          shape,
          vertical,
          x,
          z,
          radius,
        }),
      );
      text.push(
        {
          x: -0.587,
          z: 0,
          width: 1.116,
          depth: 1.45,
          heading: p.bookIndex
            ? 'Case index'
            : authored
              ? FAMILIES[section.family]
              : p.labels[p.active],
          text: p.bookIndex
            ? 'Use a numbered tab to open its module.'
            : book.text,
          diagram: authored && !p.bookIndex ? diagram : undefined,
          diagramDetents: authored && !p.bookIndex ? diagramDetents : undefined,
          diagramKind: p.bookIndex ? undefined : section?.family,
          style: 'paper',
        },
        {
          x: 0.587,
          z: 0,
          width: 1.116,
          depth: 1.45,
          diagram: authored || p.bookIndex ? undefined : diagram,
          diagramDetents: authored || p.bookIndex ? undefined : diagramDetents,
          maps: p.bookIndex ? undefined : book.maps,
          table: p.bookIndex ? undefined : book.table,
          diagramKind: !p.bookIndex && authored ? section.family : undefined,
          heading: p.bookIndex
            ? 'All modules'
            : book.notes
              ? 'Reference'
              : undefined,
          text: p.bookIndex
            ? sections
                .map(
                  ({ family }, index) => index + 1 + ' · ' + FAMILIES[family],
                )
                .join('\n')
            : book.notes,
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
          press: () => {
            p.setBookIndex?.(false);
            p.focus(p.active + side);
          },
        });
      }
      if (authored && p.setBookIndex) {
        add({
          id: 'book-index',
          label: p.bookIndex ? 'Close index' : 'Index',
          expanded: p.bookIndex,
          shape: 'nameplate',
          x: -0.76,
          z: 0.75,
          width: 0.43,
          depth: 0.15,
          press: () => p.setBookIndex?.(!p.bookIndex),
        });
        const groupStart = Math.floor(p.active / 6) * 6;
        sections
          .slice(groupStart, groupStart + 6)
          .forEach(({ family }, offset) => {
            const index = groupStart + offset;
            add({
              id: 'book-tab-' + index,
              label: String(index + 1),
              name: 'Open ' + FAMILIES[family],
              shape: 'nameplate',
              x: 1.27,
              z: -0.59 + offset * 0.22,
              width: 0.23,
              depth: 0.15,
              selected: !p.bookIndex && p.active === index,
              press: () => {
                p.setBookIndex?.(false);
                p.focus(index);
              },
            });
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
  const latest = p.signals
    .filter((signal) => signal.startedAt === undefined)
    .at(-1);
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
