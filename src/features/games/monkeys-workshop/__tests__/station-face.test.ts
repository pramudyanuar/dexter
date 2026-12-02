import { type Channel, stationFace, type StationProps } from '../station-face';

const channel: Channel = {
  label: 'Ask Manual',
  signs: ['Sun', 'Moon'],
  send: jest.fn(),
};
const props: StationProps = {
  role: 'deaf',
  active: 0,
  labels: ['Panel 1', 'Panel 2'],
  signals: [],
  channels: [channel],
  bookOpen: false,
  setBookOpen: jest.fn(),
  focus: jest.fn(),
  operate: jest.fn(),
};
const state: Parameters<typeof stationFace>[1] = {
  station: 'signals',
  channel: 0,
  category: '',
  page: 0,
  pulse: null,
  setStation: jest.fn(),
  setChannel: jest.fn(),
  setCategory: jest.fn(),
  setPage: jest.fn(),
  setChoice: jest.fn(),
  replay: jest.fn(),
  replayClue: jest.fn(),
};

it('keeps radio targets in place when an incoming signal unlocks replay', () => {
  const before = stationFace(props, state).buttons.slice(0, 3);
  const after = stationFace(
    {
      ...props,
      signals: [{ seq: 1, from: 'mute', to: 'deaf', sign: 'Yes', module: 0 }],
    },
    state,
  ).buttons.slice(0, 3);
  expect(after.map(({ id, x, z, width }) => ({ id, x, z, width }))).toEqual(
    before.map(({ id, x, z, width }) => ({ id, x, z, width })),
  );
  expect(before[2].disabled).toBe(true);
  expect(after[2].disabled).toBe(false);
});

it('selects a permitted gesture before sending it and respects a pending move', () => {
  const choice = stationFace(props, { ...state, choice: 'Moon' }).buttons;
  expect(choice.find(({ id }) => id === 'sign-Moon')?.selected).toBe(true);
  expect(choice.some(({ id }) => id === 'sign-Yes')).toBe(false);
  expect(
    stationFace(
      { ...props, locked: true },
      { ...state, choice: 'Moon' },
    ).buttons.find(({ id }) => id === 'send')?.disabled,
  ).toBe(true);
  choice.find(({ id }) => id === 'send')?.press();
  expect(channel.send).toHaveBeenCalledWith('Moon');
});
