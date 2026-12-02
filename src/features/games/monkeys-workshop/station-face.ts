import type { Role } from '@/features/games/logic/monkeys-config';

import { type Operate, type PanelAction, panelFace } from './panel-actions';
import type { Clue, Panel, Signal } from './shared';
import { signalGroups } from './signal-groups';

export interface SceneButton {
  id: string;
  label: string;
  name?: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  disabled?: boolean;
  selected?: boolean;
  expanded?: boolean;
  control?: { action: string; index?: number; value?: number };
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

export type Station = 'case' | 'signals' | 'gesture';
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
  signals: Signal[];
  channels?: Channel[];
  status?: string;
  maintenance?: () => void;
  resetPanel?: () => void;
  focus: (index: number) => void;
  operate: Operate;
}

interface StationState {
  station: Station;
  channel: number;
  category: string;
  page: number;
  choice?: string;
  pulse: number | null;
  selectedSignal?: Signal;
  setStation: (station: Station) => void;
  setChannel: (index: number) => void;
  setCategory: (category: string) => void;
  setPage: (page: number) => void;
  setChoice: (sign?: string) => void;
  replay: (signal: Signal) => void;
  replayClue: () => void;
}

type Button = Omit<SceneButton, 'x' | 'z' | 'width' | 'depth'>;
export const stationNames: Record<Role, string> = {
  blind: 'Hands',
  deaf: 'Eyes & voice',
  mute: 'Manual',
};

export function stationFace(p: StationProps, state: StationState) {
  const buttons: SceneButton[] = [];
  const text: SceneText[] = [];
  let panelStatus: string | undefined;
  const latest = p.signals.at(-1);
  const station =
    (state.station === 'gesture' && !latest) ||
    (state.station === 'signals' && !p.channels?.length)
      ? 'case'
      : state.station;
  const book = Boolean(station === 'case' && p.rules);
  const phrase = (en: string, id: string) => (p.demo ? id : en);
  const row = (
    items: Button[],
    z: number,
    depth = 0.38,
    span = 3.84,
    x = 0,
  ) => {
    const cell = span / items.length;
    items.forEach((item, index) =>
      buttons.push({
        ...item,
        x: x + (index + 0.5) * cell - span / 2,
        z,
        width: cell - 0.055,
        depth,
      }),
    );
  };
  const label = (
    value: string,
    z: number,
    style: SceneText['style'] = 'display',
    depth = 0.26,
  ) => text.push({ text: value, x: 0, z, width: 3.78, depth, style });

  if (p.labels.length || p.channels?.length || latest) {
    const tabs: Button[] = [
      {
        id: 'station-case',
        label: p.rules
          ? phrase('Rulebook', 'Buku aturan')
          : phrase('Case', 'Panel'),
        selected: station === 'case',
        press: () => state.setStation('case'),
      },
    ];
    if (p.channels?.length)
      tabs.push({
        id: 'station-signals',
        label: phrase('Gestures', 'Gestur'),
        selected: station === 'signals',
        press: () => state.setStation('signals'),
      });
    tabs.push({
      id: 'station-gesture',
      label: phrase('Replay', 'Ulangi gestur'),
      name:
        phrase('Replay last gesture', 'Ulangi gestur terakhir') +
        (latest ? ' · ' + latest.sign : ''),
      selected: station === 'gesture',
      disabled: !latest,
      press: () => {
        if (latest) state.replay(latest);
      },
    });
    row(tabs, -1.35);
  }

  if (station === 'gesture' && latest) {
    const selected = state.selectedSignal ?? latest;
    label(selected.sign, -0.88, 'title', 0.33);
    label(
      stationNames[selected.from] +
        ' → ' +
        stationNames[selected.to] +
        ' · ' +
        phrase('Panel ', 'Panel ') +
        (selected.module + 1),
      -0.55,
    );
    row(
      p.signals.slice(-3).map((signal) => ({
        id: 'history-' + signal.seq,
        label: signal.sign,
        name:
          'Replay ' +
          signal.sign +
          ' from ' +
          stationNames[signal.from] +
          ', panel ' +
          (signal.module + 1),
        selected: signal.seq === selected.seq,
        press: () => state.replay(signal),
      })),
      1.4,
      0.44,
    );
  } else if (station === 'signals') {
    const channels = p.channels ?? [];
    const channel = channels[state.channel] ?? channels[0];
    const sections = signalGroups(channel.signs);
    const section =
      sections.find((group) => group.id === state.category) ?? sections[0];
    const pageCount = Math.ceil(section.signs.length / 8);
    const page = Math.min(state.page, pageCount - 1);
    const visible = section.signs.slice(page * 8, page * 8 + 8);
    if (channels.length > 1)
      row(
        channels.map((item, index) => ({
          id: 'channel-' + index,
          label: item.label,
          selected: item === channel,
          press: () => state.setChannel(index),
        })),
        -0.88,
      );
    else label(channel.label, -0.88, 'title', 0.31);
    row(
      sections.map((group) => ({
        id: 'category-' + group.id,
        label: group.label,
        selected: group.id === section.id,
        press: () => state.setCategory(group.id),
      })),
      -0.43,
    );
    for (let offset = 0; offset < visible.length; offset += 4) {
      row(
        visible.slice(offset, offset + 4).map((sign) => ({
          id: 'sign-' + sign,
          label: sign,
          selected: state.choice === sign,
          press: () => state.setChoice(sign),
        })),
        0.05 + offset * 0.115,
        0.4,
      );
    }
    if (pageCount > 1)
      row(
        [
          {
            id: 'sign-prev',
            label: '‹ ' + phrase('More', 'Sebelumnya'),
            name: 'Previous gestures',
            disabled: page === 0,
            press: () => state.setPage(page - 1),
          },
          {
            id: 'sign-next',
            label: phrase('More', 'Berikutnya') + ' ›',
            name: 'Next gestures',
            disabled: page === pageCount - 1,
            press: () => state.setPage(page + 1),
          },
        ],
        0.97,
        0.36,
      );
    row(
      [
        {
          id: 'send',
          label: state.choice
            ? phrase('Send ', 'Kirim ') + state.choice
            : phrase('Send gesture', 'Kirim gestur'),
          disabled:
            p.locked || !state.choice || !channel.signs.includes(state.choice),
          press: () => {
            if (state.choice) channel.send(state.choice);
          },
        },
      ],
      1.4,
      0.44,
      2.5,
    );
  } else if (book && p.rules) {
    if (!p.bookOpen) {
      row(
        [
          {
            id: 'book-toggle',
            label: phrase('Open rulebook', 'Buka buku aturan'),
            expanded: false,
            press: () => p.setBookOpen(true),
          },
        ],
        0.39,
        1.72,
        2.48,
      );
    } else {
      label(p.labels[p.active], -0.86, 'title', 0.33);
      p.rules.forEach((rule, index) =>
        text.push({
          x: index === 0 ? -0.94 : 0.94,
          z: 0.21,
          width: 1.82,
          depth: 1.67,
          heading: index === 0 ? 'Sun' : 'Moon',
          text: rule,
          style: 'paper',
        }),
      );
      row(
        [
          {
            id: 'book-prev',
            label: '‹ ' + phrase('Back', 'Kembali'),
            name: phrase('Previous page', 'Halaman sebelumnya'),
            disabled: p.active === 0,
            press: () => p.focus(p.active - 1),
          },
          {
            id: 'book-toggle',
            label: phrase('Close book', 'Tutup buku'),
            name: phrase('Close rulebook', 'Tutup buku aturan'),
            expanded: true,
            press: () => p.setBookOpen(false),
          },
          {
            id: 'book-next',
            label: phrase('Next', 'Lanjut') + ' ›',
            name: phrase('Next page', 'Halaman berikutnya'),
            disabled: p.active >= p.labels.length - 1,
            press: () => p.focus(p.active + 1),
          },
        ],
        1.35,
        0.42,
      );
    }
  } else {
    const panelTabs = p.labels.map((name, index) => ({
      id: 'panel-' + index,
      label: String(index + 1) + (p.solved?.[index] ? ' ✓' : ''),
      name,
      selected: p.active === index,
      press: () => p.focus(index),
    }));
    if (panelTabs.length) row(panelTabs, -0.88, 0.37);
    if (p.panel) {
      const face = panelFace(p.panel);
      const action = ({
        label,
        name,
        action,
        index,
        value,
        selected,
        disabled,
      }: PanelAction): Button => ({
        id: ['control', action, index, value].join('-'),
        label,
        name,
        selected,
        control: { action, index, value },
        disabled: disabled || p.locked || p.panel?.solved,
        press: () => p.operate(action, index, value),
      });
      label(
        p.labels[p.active] +
          ' · ' +
          (p.panel.solved ? phrase('Solved', 'Selesai') : face.title),
        -0.52,
        'title',
      );
      if (face.grid) {
        const cell = Math.min(
          0.25,
          0.95 / Math.ceil(face.grid.size / face.grid.columns),
        );
        for (let i = 0; i < face.grid.size; i++)
          text.push({
            text: String(i + 1),
            x: ((i % face.grid.columns) + 0.5 - face.grid.columns / 2) * cell,
            z: -0.27 + (Math.floor(i / face.grid.columns) + 0.5) * cell,
            width: cell - 0.025,
            depth: cell - 0.025,
            style: 'indicator',
            active: i === face.grid.position,
          });
      }
      face.rows.forEach((items, index) => {
        const interval = Math.min(0.52, 1.49 / face.rows.length);
        const z = face.grid ? 0.91 : -0.18 + index * interval;
        const track = face.rowLabels?.[index];
        if (track)
          text.push({
            text: track,
            x: -1.52,
            z,
            width: 0.76,
            depth: 0.27,
            style: 'display',
          });
        row(
          items.map(action),
          z,
          Math.min(0.43, interval - 0.045),
          track ? 3.05 : 3.84,
          track ? 0.4 : 0,
        );
      });
      const commands = p.demo ? [] : face.commands.map(action);
      if (p.resetPanel && p.panel.solved)
        commands.push({
          id: 'reset-panel',
          label: phrase('Reset panel', 'Ulangi panel'),
          press: p.resetPanel,
        });
      if (p.maintenance)
        commands.push({
          id: 'service',
          label: 'Service case',
          disabled: p.locked,
          press: p.maintenance,
        });
      if (commands.length) row(commands, 1.38, 0.42);
      if (!p.demo) panelStatus = face.status;
    } else if (p.clue) {
      const { clue } = p;
      label(clue.badge + ' · ' + p.labels[p.active], -0.51, 'title', 0.28);
      label(clue.prompt, -0.21, 'display', 0.26);
      const grid = clue.grid && clue.replay ? clue.grid : undefined;
      const items = grid
        ? Array.from({ length: grid ** 2 }, (_, i) => String(i + 1))
        : clue.marks;
      const columns = grid ?? (items.length > 4 ? 3 : 2);
      const cell = 3.78 / columns;
      const height = Math.min(0.32, 1.12 / Math.ceil(items.length / columns));
      items.forEach((item, index) =>
        text.push({
          text: grid ? item : index + 1 + ' · ' + item,
          x: cell * ((index % columns) + 0.5 - columns / 2),
          z: 0.04 + Math.floor(index / columns) * height,
          width: cell - 0.055,
          depth: height - 0.025,
          style: 'indicator',
          active:
            state.pulse !== null &&
            (grid ? item === clue.marks[state.pulse] : index === state.pulse),
        }),
      );
      if (clue.key) label(clue.key.join(' / '), 1.18);
      if (clue.replay && !p.reduced)
        row(
          [
            {
              id: 'clue-replay',
              label: 'Replay marks',
              press: state.replayClue,
            },
          ],
          1.4,
          0.4,
          1.9,
          -0.95,
        );
      if (clue.replay)
        text.push({
          text: 'Order · ' + clue.marks.join(' → '),
          x: 0.97,
          z: 1.4,
          width: 1.76,
          depth: 0.31,
          style: 'display',
        });
    }
  }

  const receipt = latest
    ? stationNames[latest.from] +
      ' · ' +
      latest.sign +
      ' · ' +
      phrase('Panel ', 'Panel ') +
      (latest.module + 1)
    : '';
  const status = [p.status ?? panelStatus, receipt]
    .filter(Boolean)
    .join('  |  ');
  if (status) label(status, 1.73);
  return { station, book, buttons, text, status };
}
