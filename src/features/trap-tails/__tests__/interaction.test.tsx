import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import CourseSession from '../CourseSession';
import { type ItemId } from '../items';
import { CRATE_OPEN_TICK, newMatch } from '../match';
import OnlineRoom from '../net/OnlineRoom';
import { roomCall } from '../net/rtc';
import Party from '../Party';

jest.mock('../match', () => {
  const actual = jest.requireActual<typeof import('../match')>('../match');
  return { ...actual, newMatch: jest.fn(actual.newMatch) };
});
jest.mock('../net/rtc');
jest.mock('../net/online-match', () => ({
  openOnlineMatch: () => ({ current: () => null, dispose: jest.fn() }),
}));
jest.mock('../render', () => ({
  makeRenderer: async () => ({ draw: jest.fn(), dispose: jest.fn() }),
}));

const room = 'ABCDEF';
const session = { code: room, token: 'a'.repeat(32), seat: 1 };

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, '', '/games/trap-tails');
  jest.mocked(roomCall).mockReset();
});

it('can retry a failed invitation as a guest without typing a name', async () => {
  const rtc = Object.getOwnPropertyDescriptor(window, 'RTCPeerConnection');
  Object.defineProperty(window, 'RTCPeerConnection', {
    configurable: true,
    value: undefined,
  });
  try {
    jest
      .mocked(roomCall)
      .mockRejectedValueOnce(new Error('Room is temporarily unavailable.'))
      .mockResolvedValueOnce(session);
    render(<OnlineRoom invite={room} onBack={jest.fn()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Room is temporarily unavailable.',
    );
    expect(screen.getByRole('button', { name: 'Join room' })).toHaveAttribute(
      'type',
      'submit',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Join room' }));

    expect(
      await screen.findByRole('textbox', { name: 'Invite link' }),
    ).toHaveValue(`http://localhost/games/trap-tails?room=${room}`);
    const [first, second] = jest.mocked(roomCall).mock.calls;
    expect(first[0]).toMatchObject({ type: 'join', code: room });
    expect(second[0]).toMatchObject({
      type: 'join',
      code: room,
      token: expect.any(String),
    });
    expect(second[0]).toMatchObject({
      token: (first[0] as { token: string }).token,
    });
  } finally {
    if (rtc) Object.defineProperty(window, 'RTCPeerConnection', rtc);
    else Reflect.deleteProperty(window, 'RTCPeerConnection');
  }
});

it('selects the invite URL when a browser denies clipboard access', async () => {
  sessionStorage.setItem('trap-tails-online-seat', JSON.stringify(session));
  const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: jest.fn().mockRejectedValue(new Error('Denied')) },
  });
  try {
    render(<OnlineRoom invite={room} onBack={jest.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(
      await screen.findByText('Copy the selected link to share it.'),
    ).toBeVisible();
    const field = screen.getByRole<HTMLInputElement>('textbox', {
      name: 'Invite link',
    });
    expect(field).toHaveFocus();
    expect(field.selectionStart).toBe(0);
    expect(field.selectionEnd).toBe(field.value.length);
  } finally {
    if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard);
    else Reflect.deleteProperty(navigator, 'clipboard');
  }
});

it('places and saves a flipped editor piece through visible controls', async () => {
  const media = Object.getOwnPropertyDescriptor(window, 'matchMedia');
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: false }),
  });
  try {
    render(<CourseSession mode='editor' onBack={jest.fn()} />);
    await waitFor(() =>
      expect(screen.queryByText('Loading arena…')).not.toBeInTheDocument(),
    );
    const field = screen.getByRole('group', {
      name: 'Place pieces on the arena',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Flip' }));
    for (let step = 0; step < 4; step++) {
      fireEvent.keyDown(field, { code: 'ArrowRight', key: 'ArrowRight' });
      fireEvent.keyDown(field, { code: 'ArrowUp', key: 'ArrowUp' });
    }
    fireEvent.keyDown(field, { code: 'Enter', key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Save locally' }));

    const saved = JSON.parse(
      localStorage.getItem('trap-tails-free-play-v1') ?? 'null',
    );
    expect(saved.pieces).toEqual([{ item: 'plank', x: 8, y: 8, turn: 2 }]);
  } finally {
    if (media) Object.defineProperty(window, 'matchMedia', media);
    else Reflect.deleteProperty(window, 'matchMedia');
  }
});

it('routes four players through draft and build from their own keyboard keys', async () => {
  const media = Object.getOwnPropertyDescriptor(window, 'matchMedia');
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: false }),
  });
  try {
    const { container } = render(<Party onBack={jest.fn()} />);
    const start = await screen.findByRole('button', { name: 'Start Party' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Player' }), {
      target: { value: '4' },
    });
    const initial = newMatch(
      { seats: 4, rounds: 10, target: 600, doubleDraft: false },
      5,
    );
    const items: ItemId[] = ['plank', 'steel', 'spring', 'portal'];
    jest.mocked(newMatch).mockReturnValueOnce({
      ...initial,
      phase: 'draft',
      serial: 1,
      left: CRATE_OPEN_TICK,
      offers: items.map((item) => ({ id: item, item })),
      picks: items.map(() => 'pending'),
    });
    fireEvent.click(start);

    const arena = screen.getByRole('region', { name: 'Local Party' });
    const press = (code: string, count = 1) => {
      for (let i = 0; i < count; i++) fireEvent.keyDown(arena, { code });
    };
    press('ArrowRight');
    press('KeyL', 2);
    press('Digit6', 3);
    press('KeyE');
    press('Slash');
    press('KeyO');
    press('Digit9');

    expect(arena).toHaveAttribute('data-phase', 'build');
    expect(screen.getByRole('button', { name: /1 Wood plank/ })).toBeVisible();
    expect(screen.getByRole('button', { name: /2 Steel frame/ })).toBeVisible();
    expect(screen.getByRole('button', { name: /3 Spring/ })).toBeVisible();
    expect(screen.getByRole('button', { name: /4 .*Portal/i })).toBeVisible();

    const rotations = () =>
      Array.from(
        container.querySelectorAll<HTMLElement>('.ghost'),
        (ghost) => ghost.style.transform,
      );
    const before = rotations();
    expect(before).toHaveLength(4);
    press('ShiftRight');
    expect(rotations()).toEqual([
      before[0],
      'rotate(-90deg)',
      before[2],
      before[3],
    ]);
    press('ShiftLeft');
    press('KeyU');
    expect(rotations().slice(0, 3)).toEqual([
      'rotate(-90deg)',
      'rotate(-90deg)',
      'rotate(-90deg)',
    ]);
    press('Comma');
    expect(rotations()[1]).toBe('rotate(-270deg)');
    const portal = () =>
      container.querySelector<HTMLElement>('.portalGhost')?.style.cssText;
    const position = portal();
    expect(position).toBeTruthy();
    press('Digit0');
    expect(portal()).not.toBe(position);
    const farther = portal();
    press('Numpad5');
    expect(portal()).not.toBe(farther);

    press('KeyW', 10);
    press('KeyE');
    expect(screen.getByRole('button', { name: /1 Ready/ })).toBeDisabled();
    press('Period');
    press('KeyP');
    press('Numpad7');
    expect(arena).toHaveAttribute('data-phase', 'countdown');
  } finally {
    if (media) Object.defineProperty(window, 'matchMedia', media);
    else Reflect.deleteProperty(window, 'matchMedia');
  }
});
