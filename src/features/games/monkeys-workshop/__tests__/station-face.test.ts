import { panelFace } from '../panel-actions';
import { generate } from '../puzzles';
import { FAMILY_IDS } from '../shared';
import { stationFace, type StationProps } from '../station-face';

const state = { pulse: null, replayClue: jest.fn(), inspect: jest.fn() };
const props: StationProps = {
  role: 'blind',
  active: 0,
  labels: ['Panel 1', 'Panel 2'],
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
    const scene = stationFace({ ...props, panel }, state);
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
  expect(stationFace({ ...props, panel }, state).detents).toHaveLength(0);
  const face = stationFace(
    {
      ...props,
      panel: { ...panel, values: [0, 1, 2, 3, 0] },
    },
    state,
  );
  expect(
    face.detents.map(({ shape, count, value }) => [shape, count, value]),
  ).toEqual([
    ['slider', 4, 3],
    ['slider', 4, 0],
  ]);
  expect(face.buttons.find(({ shape }) => shape === 'confirm')).toBeDefined();
});

it('only lights the surface that can receive a role’s data', () => {
  const { panel, clue, rules } = generate('M18', 0, 3, () => 0.41);
  const data = { ...props, panel, clue, rules, timer: '1:23', bookOpen: true };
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
  expect(manual.text.map(({ text }) => text)).toEqual(rules);
});

it('opens the book by its cover and turns pages at their outside edges', () => {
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

it('keeps pending switch inputs in place and disables operation', () => {
  const { panel } = generate('M18', 0, 2, () => 0.41);
  const controls = (locked: boolean) =>
    stationFace({ ...props, panel, locked }, state)
      .buttons.filter(({ control }) => control)
      .map(({ id, x, z, disabled }) => ({ id, x, z, disabled }));
  const pending = controls(true);
  expect(pending).toEqual(
    controls(false).map((item) => ({ ...item, disabled: true })),
  );
});
