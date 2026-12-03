'use client';

import * as React from 'react';

import useMounted from '@/hooks/useMounted';

import Confetti from '@/features/games/components/Confetti';
import GameShell from '@/features/games/components/GameShell';
import { COLS, emptyBoard, ROWS } from '@/features/games/logic/connect4';
import type { Connect4State } from '@/features/games/logic/connect4-online';
import RoomBar from '@/features/rooms/components/RoomBar';
import RoomChat from '@/features/rooms/components/RoomChat';
import {
  PlayerStrip,
  Removed,
  WaitingRoom,
} from '@/features/rooms/components/RoomGate';
import RoomLobby from '@/features/rooms/components/RoomLobby';
import RoomNotice from '@/features/rooms/components/RoomNotice';
import { useRoom } from '@/features/rooms/useRoom';

// seat 0 created the room, seat 1 joined it
const DISC = ['bg-[#2BAA92]', 'bg-[#FFD666]'] as const;
const DISC_FX = [
  'radial-gradient(circle at 35% 30%, #76D6C2, #2BAA92 60%, #1A6E5E)',
  'radial-gradient(circle at 35% 30%, #FFF0B3, #FFD666 60%, #C99622)',
] as const;
const NAME = ['hijau', 'kuning'] as const;

function Connect4() {
  const r = useRoom<Connect4State>('connect4');

  if (!r.session) {
    return (
      <RoomLobby
        blurb='# Empat berjajar untuk dua pemain di device berbeda. Satu membuat room, yang lain memasukkan kodenya.'
        busy={r.busy}
        error={r.error}
        name={r.name}
        onName={r.setName}
        onCreate={r.create}
        onJoin={r.join}
      />
    );
  }

  // taken out of the room (disconnected, or too many missed turns)
  if (r.room && r.room.seat === null) return <Removed r={r} />;
  if (r.room?.status === 'waiting') return <WaitingRoom r={r} />;

  const { room } = r;
  const you = r.session.you;
  const state = room?.state ?? null;
  const board = state?.board ?? emptyBoard();
  const myTurn = room?.status === 'playing' && state?.turn === you;
  const winning = new Set(
    (state?.line ?? []).map(([row, col]) => `${row},${col}`),
  );

  let status: React.ReactNode = 'Menghubungkan…';
  if (room?.status === 'waiting') status = 'Menunggu lawan bergabung…';
  else if (room?.status === 'playing') {
    status = myTurn ? (
      <span className='text-accent'>Giliranmu</span>
    ) : (
      <span className='text-mute'>Giliran lawan…</span>
    );
  } else if (state?.status === 'won') {
    status =
      state.winner === you ? (
        <span className='text-accent'>Kamu menang!</span>
      ) : (
        <span className='text-err'>Kamu kalah.</span>
      );
  } else if (state?.status === 'draw') status = 'Seri.';

  return (
    <>
      <RoomBar
        code={r.session.code}
        share={false}
        onLeave={r.leave}
        right={
          <span className='text-mute'>
            kamu:{' '}
            <span
              className={`${DISC[you]} inline-block size-2.5 rounded-full align-middle`}
            />{' '}
            {NAME[you]}
          </span>
        }
      />

      {room && (
        <PlayerStrip names={room.names} joined={room.joined} you={you} />
      )}
      <RoomNotice
        room={room}
        you={you}
        receivedAt={r.receivedAt}
        onKick={r.kick}
        busy={r.busy}
      />

      {state?.status === 'won' && state.winner === you && <Confetti />}

      <p
        key={`${room?.status}-${state?.turn}-${state?.status}`}
        className='a-slide-up mb-3 text-center text-sm'
        aria-live='polite'
      >
        {status}
      </p>

      <div
        role='grid'
        aria-label='Papan Connect Four'
        className='grid grid-cols-7 gap-1.5 rounded-2xl border-3 border-ink bg-[#8B6A4A] p-2.5 shadow-[0_6px_0_#62472F,0_12px_20px_rgba(59,40,27,0.22)]'
      >
        {Array.from({ length: COLS }, (_, c) => (
          <button
            key={c}
            type='button'
            aria-label={`Kolom ${c + 1}`}
            disabled={!myTurn || r.busy}
            onClick={() => r.move({ col: c })}
            className={`group flex flex-col gap-1.5 rounded-md transition-colors ${
              myTurn && !r.busy
                ? 'cursor-pointer hover:bg-white/15'
                : 'cursor-default'
            }`}
          >
            {Array.from({ length: ROWS }, (_, row) => {
              const owner = board[row][c];
              return (
                <span
                  key={row}
                  role='gridcell'
                  data-owner={owner}
                  style={
                    {
                      '--from': `-${(row + 1) * 112}%`,
                      ...(owner ? { background: DISC_FX[owner - 1] } : {}),
                    } as React.CSSProperties
                  }
                  className={`aspect-square w-full rounded-full ${
                    owner
                      ? 'a-drop shadow-[inset_0_-3px_6px_rgb(0_0_0/0.35),0_1px_2px_rgb(0_0_0/0.3)]'
                      : 'bg-paper shadow-[inset_0_3px_6px_rgb(0_0_0/0.35)] group-enabled:group-hover:bg-paper/70'
                  } ${winning.has(`${row},${c}`) ? 'a-bob ring-4 ring-ink' : ''}`}
                />
              );
            })}
          </button>
        ))}
      </div>

      {room?.status === 'over' && (
        <button
          type='button'
          onClick={r.rematch}
          disabled={r.busy}
          className='mt-4 self-center text-xs text-info hover:underline'
        >
          main lagi
        </button>
      )}

      {r.error && <p className='mt-3 text-center text-err'>{r.error}</p>}

      <p className='mt-auto pt-4 text-center text-xs text-mute'>
        Satukan empat cakram dalam satu garis. Room hilang sendiri setelah 2
        jam.
      </p>
    </>
  );
}

export default function Connect4Page() {
  // the lobby reads the URL and localStorage, so wait for the browser
  const mounted = useMounted();

  return (
    <GameShell name='connect4' wide>
      {mounted ? (
        <>
          <Connect4 />
          <RoomChat game='connect4' />
        </>
      ) : null}
    </GameShell>
  );
}
