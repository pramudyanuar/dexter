import { callRoom } from '@/features/rooms/room-request';

import { openOnlineMatch } from '../net/online-match';
import { connectRoom } from '../net/rtc';

jest.mock('@/features/rooms/room-request');

const token = 'a'.repeat(32);
const code = 'ABCDEF';

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  jest.mocked(callRoom).mockReset();
});

it('keeps gameplay and heartbeat packets separate and waits for a relay reply', async () => {
  jest.useFakeTimers();
  const view = jest.fn();
  jest.mocked(callRoom).mockResolvedValue({ packets: [] });
  const room = connectRoom(
    { token, code, seat: 1 },
    {
      view,
      packet: jest.fn(),
      connected: jest.fn(),
    },
  );

  try {
    room.useRelay();
    room.send(0, 'old input', false, 'input');
    room.send(0, 'new input', false, 'input');
    room.send(0, 'heartbeat', false, 'ping');
    await jest.advanceTimersByTimeAsync(20);
    expect(view.mock.lastCall?.[0].connected).toEqual([1]);
    expect(callRoom).toHaveBeenCalledWith(
      '/api/trap-tails/rooms',
      expect.objectContaining({
        body: {
          type: 'relay',
          code,
          packets: [
            { to: 0, raw: 'new input', reliable: false },
            { to: 0, raw: 'heartbeat', reliable: false },
          ],
        },
      }),
    );

    jest.mocked(callRoom).mockResolvedValueOnce({
      packets: [{ from: 0, raw: 'reply', reliable: false }],
    });
    await jest.advanceTimersByTimeAsync(75);
    expect(view.mock.lastCall?.[0].connected).toEqual([1, 0]);
  } finally {
    room.stop();
  }
});

it('advances the match while the host tab is hidden', async () => {
  jest.useFakeTimers();
  const hidden = jest.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  jest.mocked(callRoom).mockResolvedValue({
    members: ['Host', 'Guest', null, null, null, null],
    locked: false,
    offers: [],
  });
  const room = openOnlineMatch({ token, code, seat: 0 }, jest.fn());

  try {
    await room.start({ seats: 2, rounds: 3, target: 600, doubleDraft: false });
    const before = room.current()!.left;
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await jest.advanceTimersByTimeAsync(350);
    expect(room.current()!.left).toBeLessThan(before);
  } finally {
    room.dispose();
  }
});
