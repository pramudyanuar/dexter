import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import CourseSession from '../CourseSession';
import OnlineRoom from '../net/OnlineRoom';
import { roomCall } from '../net/rtc';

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
