'use client';

import * as React from 'react';

import useWide from '@/hooks/useWide';

import { seatName, useLang, useText } from '@/features/games/components/lang';
import type { RoomView } from '@/features/rooms/types';

/**
 * Who is at the table, always visible beside the board on wide screens: whose
 * turn it is, who is the admin, who is out, and anything the game adds per
 * player (like cards left).
 */
export default function PlayersPanel({
  room,
  you,
  turn,
  detail,
}: {
  room: RoomView;
  you: number;
  /** The seat whose turn it is, if the game has turns */
  turn?: number | null;
  /** Game-specific text for a seat, shown on the right */
  detail?: (seat: number) => React.ReactNode;
}) {
  const wide = useWide();
  const t = useText();
  const lang = useLang();
  if (!wide) return null;
  const seats = room.joined.flatMap((taken, seat) => (taken ? [seat] : []));

  return (
    <aside
      aria-label={t.players}
      className='paper-panel fixed top-16 left-4 z-30 flex w-64 flex-col overflow-hidden'
    >
      <h2 className='border-b-2 border-line bg-surface px-3 py-2 text-sm font-bold text-ink'>
        {t.players}
        <span className='ml-2 rounded-md border border-line-strong bg-card px-1.5 py-0.5 text-xs font-bold text-mute'>
          {seats.length}
        </span>
      </h2>
      <ul className='divide-y divide-line'>
        {seats.map((seat) => {
          const out = room.out[seat];
          const mine = turn === seat && !out && room.status === 'playing';
          const strikes = room.strikes[seat] ?? 0;
          return (
            <li
              key={seat}
              className={`flex items-center gap-2 px-3 py-2 text-sm transition-colors ${
                mine ? 'bg-[#FFD666]/25 font-bold text-ink' : ''
              } ${out ? 'opacity-45' : ''}`}
            >
              <span
                aria-hidden
                className={`size-2.5 shrink-0 rounded-full border border-[#3B281B] ${
                  mine ? 'bg-[#2BAA92]' : 'bg-surface'
                }`}
              />
              <span className='min-w-0 flex-1 truncate'>
                {seatName(lang, seat, you, room.names)}
                {room.host === seat && (
                  <span className='ml-1.5 rounded bg-surface px-1 py-0.5 text-[10px] font-bold tracking-wide text-mute uppercase'>
                    {t.admin}
                  </span>
                )}
              </span>
              {strikes > 0 && !out && (
                <span
                  className='text-[11px] font-bold text-err'
                  title={`${strikes}/${room.maxStrikes}`}
                >
                  {'!'.repeat(strikes)}
                </span>
              )}
              {out ? (
                <span className='text-[11px] text-mute'>{t.out}</span>
              ) : (
                detail?.(seat)
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
