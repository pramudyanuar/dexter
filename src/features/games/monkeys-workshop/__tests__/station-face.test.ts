import { drawCablePage } from '../cable-art';
import { panelFace } from '../panel-actions';
import { generate, operate } from '../puzzles';
import {
  AUTHORED_FAMILIES,
  FAMILY_IDS,
  HAZARD_FAMILIES,
  rulebookInstruction,
  rulebookSpread,
} from '../shared';
import { stationFace, type StationProps } from '../station-face';
import { worldText } from '../world-surface';

jest.mock('three/addons/geometries/RoundedBoxGeometry.js', () => ({
  RoundedBoxGeometry: jest.fn(),
}));

const state = { pulse: null, replayClue: jest.fn(), inspect: jest.fn() };
const props: StationProps = {
  role: 'blind',
  active: 0,
  labels: ['Panel 1', 'Panel 2'],
  layout: [],
  signals: [],
  bookOpen: false,
  setBookOpen: jest.fn(),
  focus: jest.fn(),
  operate: jest.fn(),
};

it.each(FAMILY_IDS)(
  'mounts every action for %s on the Hands machine',
  (family) => {
    const { panel } = generate(family, 0, 3, () => 0.41);
    const flat = panelFace(panel);
    const scene = stationFace(
      { ...props, layout: [panel], panels: [panel] },
      state,
    );
    const controls = scene.buttons.filter((button) => button.control);
    expect(
      controls.map(({ control, disabled, selected }) => ({
        action: control?.action,
        index: control?.index,
        value: control?.value,
        disabled: Boolean(disabled),
        selected,
      })),
    ).toEqual(
      [...flat.rows.flat(), ...flat.commands].map(
        ({ action, index, value, disabled, selected }) => ({
          action,
          index,
          value,
          disabled: Boolean(disabled),
          selected,
        }),
      ),
    );
    expect(
      controls.every(
        ({ surface, width, depth }) =>
          surface === 'machine' && width > 0 && depth > 0,
      ),
    ).toBe(true);
  },
);

it('moves a relay from raised keys to physical slider detents', () => {
  const { panel } = generate('M24', 0, 2, () => 0.41);
  expect(
    stationFace({ ...props, layout: [panel], panels: [panel] }, state)
      .modules[0].detents,
  ).toHaveLength(0);
  const face = stationFace(
    {
      ...props,
      layout: [panel],
      panels: [{ ...panel, values: [0, 1, 2, 3, 0] }],
    },
    state,
  );
  expect(
    face.modules[0].detents.map(({ shape, count, value }) => [
      shape,
      count,
      value,
    ]),
  ).toEqual([
    ['slider', 4, 3],
    ['slider', 4, 0],
  ]);
  expect(face.buttons.find(({ shape }) => shape === 'confirm')).toBeDefined();
});

it('only lights the surface that can receive a role’s data', () => {
  const { panel, clue, rules } = generate('M18', 0, 3, () => 0.41);
  const data = {
    ...props,
    layout: [panel],
    panels: [panel],
    clue,
    rules,
    timer: '1:23',
    bookOpen: true,
  };
  const hands = stationFace(data, state);
  expect(hands.timer).toBeUndefined();
  expect(
    hands.text.some(({ text }) => text === clue.prompt || rules.includes(text)),
  ).toBe(false);
  expect(hands.buttons.find(({ shape }) => shape === 'switch')).toBeDefined();
  const eyes = stationFace({ ...data, role: 'deaf' }, state);
  expect(eyes.timer).toBe('1:23');
  expect(eyes.text.some(({ text }) => text === clue.prompt)).toBe(true);
  expect(eyes.buttons.some(({ control }) => control)).toBe(false);
  const manual = stationFace({ ...data, role: 'mute' }, state);
  expect(manual.timer).toBeUndefined();
  const [instruction, diagram] = manual.text;
  expect(instruction.heading).toBe('Panel 1');
  expect(instruction.text).toBe(
    `When the panel shows Sun: ${rules[0]}\nWhen the panel shows Moon: ${rules[1]}`,
  );
  expect(diagram.heading).toBeUndefined();
  expect(diagram.text).toBe('');
  expect(diagram.diagram?.length).toBeGreaterThan(0);
});

it.each([
  ['M44', false, 0.5],
  ['M46', true, 0.75],
] as const)(
  'mounts the %s gauge in every seat and restricts the live needle',
  (family, balance, value) => {
    const { panel } = generate(family, 0, 3, () => 0.41);
    const live = { ...panel, hazardLevel: 0.75 };
    const room = {
      ...props,
      layout: [panel],
      panels: [live],
      observed: [live],
    };
    const gauge = (role: StationProps['role']) =>
      stationFace({ ...room, role }, state).modules[0].text.find(
        ({ style }) => style === 'gauge',
      );
    expect(gauge('blind')?.gauge).toEqual({ balance, value: undefined });
    expect(gauge('mute')?.gauge).toEqual({ balance, value: undefined });
    expect(gauge('deaf')?.gauge).toEqual({ balance, value });
  },
);

it('only charts the Maze marker and destination in the Eyes view', () => {
  const { panel } = generate('M42', 0, 3, () => 0.41);
  const clue = {
    prompt: 'Marker and destination',
    marks: ['Marker: row 5, column 1', 'Goal: row 1, column 6'],
  };
  const display = (role: StationProps['role']) =>
    stationFace(
      { ...props, role, layout: [panel], clues: [clue] },
      state,
    ).modules[0].text.find(({ mazeDisplay }) => mazeDisplay)?.mazeDisplay;
  expect(display('deaf')).toEqual({ columns: 6, marker: 24, destination: 5 });
  expect(display('blind')).toEqual({ columns: 6 });
  expect(display('mute')).toEqual({ columns: 6 });
});

it('opens the book by its cover and advances to the next panel at the outside edge', () => {
  const { rules } = generate('M01', 0, 3, () => 0.41);
  const manual: StationProps = { ...props, role: 'mute', rules };
  const cover = stationFace(manual, state).buttons.find(
    ({ shape }) => shape === 'cover',
  );
  expect(cover?.expanded).toBe(false);
  cover?.press();
  expect(state.inspect).toHaveBeenCalledWith('book');
  expect(props.setBookOpen).toHaveBeenCalledWith(true);
  const spread = stationFace({ ...manual, bookOpen: true }, state);
  const next = spread.buttons.find(({ id }) => id === 'book-next');
  expect(next).toMatchObject({
    shape: 'edge',
    x: expect.any(Number),
    disabled: false,
  });
  expect(next?.x).toBeGreaterThan(1);
  next?.press();
  expect(props.focus).toHaveBeenCalledWith(1);
});

it('illustrates the installed cable count and the reference slider track', () => {
  const cable = generate('M28', 0, 3, () => 0.41);
  const slider = generate('M43', 1, 3, () => 0.41);
  const manual: StationProps = {
    ...props,
    role: 'mute',
    layout: [cable.panel],
    bookSections: [cable.panel, slider.panel],
    bookOpen: true,
    rules: cable.rules,
  };

  expect(
    stationFace(manual, state).text[0].diagram?.filter(
      ({ shape }) => shape === 'cable',
    ),
  ).toHaveLength(cable.panel.size);
  const spread = stationFace(
    { ...manual, active: 1, rules: slider.rules },
    state,
  ).text[0];
  expect(spread.heading).toBe('Rising Slider');
  expect(spread.diagramDetents).toEqual([
    { shape: 'slider', vertical: true, x: 0, z: -0.1, radius: 0.34 },
  ]);
});

it('keeps visual labels out of Hands while making its private tactile digit a relief', () => {
  const direction = generate('M31', 0, 3, () => 0.41);
  const face = stationFace(
    { ...props, layout: [direction.panel], panels: [direction.panel] },
    state,
  );
  expect(face.buttons.find(({ id }) => id === 'panel-0')).toMatchObject({
    label: '',
    name: 'Panel 1',
  });
  const clue = face.modules[0].text.find(({ style }) => style === 'tactile');
  expect(clue?.text).toBe(direction.panel.tactile);
  expect(worldText(clue!, true).children.length).toBeGreaterThan(0);
  expect(
    worldText({ ...clue!, style: 'title', text: 'Panel 1' }, true).children,
  ).toHaveLength(0);
});

it.each([...AUTHORED_FAMILIES, ...HAZARD_FAMILIES])(
  'passes both %s pages to the illustrated renderer and preserves the canonical payload',
  (family) => {
    const puzzle = generate(family, 0, 3, () => 0.41);
    const spread = rulebookSpread(rulebookInstruction(puzzle.rules));
    const face = stationFace(
      {
        ...props,
        role: 'mute',
        layout: [puzzle.panel],
        rules: puzzle.rules,
        bookOpen: true,
      },
      state,
    );
    expect(face.text).toHaveLength(2);
    expect(face.text[0]).toMatchObject({
      diagramKind: family,
      text: spread.text,
    });
    expect(face.text[1]).toMatchObject({
      diagramKind: family,
      text: spread.notes,
      table: spread.table,
    });
    expect(face.text[1].maps).toEqual(spread.maps);
  },
);

it('paints all eight Cable cells in authored order and agrees with the validator', () => {
  const lamps = ['red', 'green', 'blue', 'yellow'];
  const expected = [
    ['blue', 'yellow', 'yellow', 'blue'],
    ['green', 'blue', 'red', 'red'],
  ];
  const colors = {
    red: '#a00000',
    green: '#00a000',
    blue: '#0000a0',
    yellow: '#a0a000',
  };
  const strokes: string[] = [];
  const draw = () => undefined;
  const ctx = {
    save: draw,
    restore: draw,
    scale: draw,
    translate: draw,
    rotate: draw,
    beginPath: draw,
    closePath: draw,
    roundRect: draw,
    arc: draw,
    ellipse: draw,
    moveTo: draw,
    lineTo: draw,
    bezierCurveTo: draw,
    fill: draw,
    fillText: draw,
    strokeStyle: '',
    stroke() {
      strokes.push(this.strokeStyle);
    },
  };
  const reference = generate('M28', 0, 3, () => 0.41);
  const { table } = rulebookSpread(rulebookInstruction(reference.rules));
  drawCablePage(
    ctx as unknown as CanvasRenderingContext2D,
    828,
    1074,
    {
      x: 0,
      z: 0,
      width: 1.116,
      depth: 1.45,
      text: '',
      table,
    },
    colors,
  );
  const color = (name: string) => colors[name as keyof typeof colors];
  expect(
    strokes.filter((stroke) => Object.values(colors).includes(stroke)),
  ).toEqual(expected.flat().map(color));

  for (const [row, targets] of expected.entries()) {
    for (const [col, target] of targets.entries()) {
      const seed = [row / 2 + 0.22, (col + 0.2) / lamps.length];
      const puzzle = generate('M28', 0, 3, () => seed.shift() ?? 0.41);
      const index = puzzle.clue.marks.slice(1).indexOf(target);
      expect(puzzle.clue.marks[0]).toBe('Lamp: ' + lamps[col]);
      expect(puzzle.panel.size).toBe(row + 3);
      expect(operate(puzzle, 'cut', index, undefined)).toMatchObject({
        panel: { solved: true },
      });
    }
  }
});

it('keeps pending switch inputs in place and disables operation', () => {
  const { panel } = generate('M18', 0, 2, () => 0.41);
  const controls = (locked: boolean) =>
    stationFace({ ...props, layout: [panel], panels: [panel], locked }, state)
      .buttons.filter(({ control }) => control)
      .map(({ id, x, z, disabled }) => ({ id, x, z, disabled }));
  const pending = controls(true);
  expect(pending).toEqual(
    controls(false).map((item) => ({ ...item, disabled: true })),
  );
});

it.each([1, 2, 3, 4, 5, 6])(
  'mounts %s separate sets of state and hit targets',
  (count) => {
    const layout = Array.from({ length: count }, (_, id) => ({
      ...generate('M18', id, 2, () => 0.41).panel,
      solved: id === 0 && count > 1,
    }));
    const operate = jest.fn();
    const focus = jest.fn();
    const face = stationFace(
      { ...props, layout, panels: layout, operate, focus },
      state,
    );
    const ids = face.buttons.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(face.modules).toHaveLength(count);
    expect(face.modules[0].buttons.at(-1)).toMatchObject({
      label: '',
      name: count > 1 ? 'Panel 1 · Solved' : 'Panel 1',
      selected: true,
    });
    const last = face.modules
      .at(-1)
      ?.buttons.find(({ control }) => control?.action === 'toggle');
    expect(last?.disabled).toBe(false);
    last?.press();
    expect(focus).toHaveBeenCalledWith(count - 1);
    expect(operate).toHaveBeenCalledWith(count - 1, 'toggle', 0, undefined);
  },
);
