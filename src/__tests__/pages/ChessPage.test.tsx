import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';

import ChessPage from '@/app/games/chess/page';
import { act, join, newRoom, toView } from '@/features/rooms/engine';
import { useRoom } from '@/features/rooms/useRoom';

jest.mock('@/features/rooms/useRoom');
jest.mock('@/features/rooms/components/RoomChat', () => () => null);
jest.mock(
  '@/features/games/components/GameShell',
  () =>
    ({ children }: { children: ReactNode }) =>
      children,
);

it.each([
  ['w', 'a8', 'h1', 'a'],
  ['b', 'h1', 'a8', 'h'],
])(
  'keeps the board oriented for %s after a pawn moves',
  (hostColor, first, last, file) => {
    const waiting = newRoom('chess', 'ABCDE', 'host', Date.now(), 'Rani');
    waiting.options = { mode: 'rapid', hostColor };
    const { room } = join(waiting, null, 'guest', undefined, 'Candra');
    const moved = act(room, hostColor === 'w' ? 'host' : 'guest', {
      from: [6, 4],
      to: [4, 4],
    });
    jest.mocked(useRoom).mockReturnValue({
      session: { code: room.code, token: 'host', you: 0 },
      room: toView(moved, 'host'),
      receivedAt: Date.now(),
    } as ReturnType<typeof useRoom>);

    render(<ChessPage />);
    const board = screen.getByRole('grid', { name: 'Papan chess' });
    const cells = within(board).getAllByRole('gridcell');
    expect(cells).toHaveLength(64);
    expect(cells[0]).toHaveAccessibleName(new RegExp('^' + first));
    expect(cells[63]).toHaveAccessibleName(new RegExp('^' + last));
    expect(cells[0]).toHaveTextContent(first[1]);
    expect(cells[56]).toHaveTextContent(file);
    expect(within(board).getByLabelText('e4 putih pion')).toBeVisible();
    expect(screen.getAllByRole('timer')).toHaveLength(2);
    expect(screen.getByText('Rani (kamu)')).toBeVisible();
    expect(screen.getByText('Candra')).toBeVisible();

    const table = screen.getByRole('region', { name: 'Partai catur' });
    const draw = screen.getByRole('button', { name: 'Remis' });
    expect(table).not.toContainElement(draw);
    expect(
      within(table).getByRole('img', { name: /Keunggulan material/ }),
    ).toBeVisible();
    fireEvent.click(draw);
    expect(
      screen.getByRole('button', { name: 'Tawarkan remis' }),
    ).toBeVisible();
  },
);
