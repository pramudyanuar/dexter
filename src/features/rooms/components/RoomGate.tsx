'use client';

import * as React from 'react';

import RoomBar, {
  inviteLink,
  useCopy,
} from '@/features/rooms/components/RoomBar';
import RoomInviteQr from '@/features/rooms/components/RoomInviteQr';
import RoomLobby from '@/features/rooms/components/RoomLobby';
import RoomNotice from '@/features/rooms/components/RoomNotice';
import { NAME_MAX } from '@/features/rooms/player-name';
import {
  BOT_LEVELS,
  type BotLevel,
  type GameId,
  type RoomView,
  supportsBots,
} from '@/features/rooms/types';
import type { useRoom } from '@/features/rooms/useRoom';

/** "Kamu" for yourself, otherwise the player's name (or "Pemain N"). */
export const seatLabel = (
  seat: number,
  you: number,
  names?: (string | null)[],
) => (seat === you ? 'Kamu' : names?.[seat] || `Pemain ${seat + 1}`);

/** A name for the seat list: the player's name, with "(kamu)" on your own. */
export const seatTitle = (
  seat: number,
  you: number,
  names?: (string | null)[],
) => {
  const name = names?.[seat];
  if (seat === you) return name ? `${name} (kamu)` : 'Kamu';
  return name || `Pemain ${seat + 1}`;
};

/** Edit your name from the waiting room. Saves on blur or Enter. */
export function NameEditor({
  r,
}: {
  r: { name: string; busy: boolean; rename: (name: string) => unknown };
}) {
  const [draft, setDraft] = React.useState(r.name);
  const save = () => {
    if (draft.trim() !== r.name.trim()) r.rename(draft);
  };
  const changed = draft.trim() !== r.name.trim();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className='mt-5 flex items-center gap-2'
    >
      <label className='flex min-w-0 flex-1 items-center gap-3 text-sm'>
        <span className='shrink-0 text-[var(--mute)]'>Namamu</span>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, NAME_MAX))}
          onBlur={save}
          placeholder='username kamu'
          aria-label='Ganti username'
          maxLength={NAME_MAX}
          className='min-w-0 flex-1'
        />
      </label>
      {changed && (
        <button
          type='submit'
          disabled={r.busy}
          className='a-fade shrink-0 rounded-lg bg-ink px-3 py-2 text-sm font-medium text-paper disabled:opacity-40'
        >
          Simpan
        </button>
      )}
    </form>
  );
}

/**
 * Who is in the room, shown above a running game so two-player games (which
 * otherwise only say "lawan") show who you are up against.
 */
export function PlayerStrip({
  names,
  joined,
  you,
}: {
  names: (string | null)[];
  joined: boolean[];
  you: number;
}) {
  const seats = joined.flatMap((taken, seat) => (taken ? [seat] : []));
  if (!seats.some((seat) => names[seat])) return null;
  return (
    <p className='mb-3 text-center text-xs text-mute' aria-label='Pemain'>
      {seats.map((seat, i) => (
        <React.Fragment key={seat}>
          {i > 0 && (
            <span className='px-1.5'>{seats.length === 2 ? 'vs' : '·'}</span>
          )}
          <span className={seat === you ? 'text-accent' : 'text-ink'}>
            {seatTitle(seat, you, names)}
          </span>
        </React.Fragment>
      ))}
    </p>
  );
}

/** What the waiting room needs from a room hook. */
interface WaitingApi {
  session: { code: string; you: number } | null;
  room: {
    joined: boolean[];
    names: (string | null)[];
    capacity: number;
    game?: GameId;
    options?: unknown;
    minPlayers: number;
    /** Seat of the admin */
    host: number;
  } | null;
  name: string;
  busy: boolean;
  error: string;
  rename: (name: string) => unknown;
  kick: (seat: number) => unknown;
  start: () => unknown;
  addBot?: (level: BotLevel) => unknown;
  setOptions?: (options: unknown) => unknown;
  leave: () => void;
}

const outline =
  'rounded-lg border-2 border-line-strong border-b-3 bg-card px-2.5 py-1 text-xs font-bold text-ink transition-colors hover:border-ink hover:bg-[#FFD666] hover:text-[#3B281B] active:translate-y-0.5 disabled:opacity-40';

/**
 * The room before the game starts: a big code to read out or copy, who has
 * joined, and for the host a start button (or, for fixed-size games, a note
 * that it begins by itself).
 */
export function WaitingRoom({
  r,
  guide,
}: {
  r: WaitingApi;
  guide?: React.ReactNode;
}) {
  const { copied, copy } = useCopy();
  const [level, setLevel] = React.useState<BotLevel>('medium');
  if (!r.session || !r.room) return null;
  const { code, you } = r.session;
  const { room } = r;
  const seats = room.joined.flatMap((taken, seat) => (taken ? [seat] : []));
  const empty = room.capacity - seats.length;
  const flexible = room.minPlayers < room.capacity;
  const host = room.host;

  return (
    <div className='relative left-1/2 my-auto w-[min(60rem,calc(100vw-2rem))] -translate-x-1/2 py-4 pb-6'>
      <div className='mb-4 flex items-center justify-between gap-3'>
        <span className='text-xs font-medium tracking-wider text-[var(--mute)] uppercase'>
          Menunggu pemain · {seats.length}/{room.capacity}
        </span>
        <div className='flex items-center gap-3'>
          {guide}
          <button
            type='button'
            onClick={r.leave}
            className='rounded-lg border-2 border-b-3 border-line-strong bg-card px-2.5 py-1 text-xs font-bold text-ink transition-colors hover:border-err hover:bg-surface hover:text-err active:translate-y-0.5 disabled:opacity-40'
          >
            Keluar
          </button>
        </div>
      </div>

      <div className='grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]'>
        <section className='paper-panel p-5 text-center'>
          <p className='text-xs font-bold text-mute'>
            Bagikan kode ini ke temanmu
          </p>
          <button
            type='button'
            onClick={() => copy('code', code)}
            aria-label={`Salin kode room ${code}`}
            className='mt-2 rounded-xl border-2 border-[#3B281B] bg-[#FFD666] px-4 py-1.5 font-mono text-4xl font-black tracking-[0.25em] text-[#3B281B] shadow-[0_3px_0_var(--craft-brown-deep)] transition-colors hover:bg-[#FFE085] active:translate-y-0.5'
          >
            {code}
          </button>
          <p
            className='mt-2 h-4 text-xs font-semibold text-mute'
            aria-live='polite'
          >
            {copied === 'code' ? 'Kode tersalin' : 'Ketuk kode untuk menyalin'}
          </p>
          <button
            type='button'
            onClick={() => copy('link', inviteLink(code))}
            className={`${outline} mt-3`}
          >
            {copied === 'link' ? 'Link tersalin' : 'Salin link undangan'}
          </button>
          <RoomInviteQr code={code} />
        </section>

        <section className='paper-panel p-5'>
          <div className='flex items-baseline justify-between'>
            <h2 className='text-sm font-black'>Pemain</h2>
            <span className='text-xs font-bold text-mute' aria-live='polite'>
              {seats.length} dari {room.capacity}
            </span>
          </div>

          <ul className='mt-3 space-y-2'>
            {seats.map((seat) => {
              const label = room.names[seat] || `Pemain ${seat + 1}`;
              return (
                <li
                  key={seat}
                  data-seat={seat}
                  className='a-pop flex items-center gap-3 rounded-xl border-2 border-line bg-paper px-3 py-2'
                >
                  <span
                    aria-hidden
                    className='flex size-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#3B281B] bg-[#FFD666] text-sm font-black text-[#3B281B] uppercase'
                  >
                    {label.charAt(0)}
                  </span>
                  <span className='min-w-0 flex-1 truncate text-sm'>
                    {label}
                    {seat === you && (
                      <span className='ml-1.5 text-xs text-[var(--mute)]'>
                        (kamu)
                      </span>
                    )}
                  </span>
                  {seat === host ? (
                    <span className='shrink-0 rounded border border-line-strong px-1.5 py-px text-[11px] text-[var(--mute)]'>
                      admin
                    </span>
                  ) : (
                    you === host && (
                      <button
                        type='button'
                        onClick={() => r.kick(seat)}
                        disabled={r.busy}
                        className='rounded-lg border-2 border-b-3 border-line-strong bg-card px-2.5 py-1 text-xs font-bold text-ink transition-colors hover:border-err hover:bg-surface hover:text-err active:translate-y-0.5 disabled:opacity-40'
                      >
                        Keluarkan
                      </button>
                    )
                  )}
                </li>
              );
            })}
            {empty > 0 && (
              <li className='flex items-center gap-3 rounded-lg border border-dashed border-line-strong px-3 py-2 text-sm text-[var(--mute)]'>
                <span
                  aria-hidden
                  className='flex size-8 shrink-0 items-center justify-center rounded-full border border-dashed border-line-strong'
                >
                  +
                </span>
                <span className='a-bob-soft'>
                  {empty === 1
                    ? 'Menunggu satu pemain lagi…'
                    : `Menunggu pemain… (${empty} kursi kosong)`}
                </span>
              </li>
            )}
          </ul>

          <div className='mt-5 text-center'>
            {flexible ? (
              you === host ? (
                <>
                  <button
                    type='button'
                    onClick={r.start}
                    disabled={r.busy || seats.length < room.minPlayers}
                    className='w-full rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-paper transition-[transform,opacity] hover:opacity-90 active:scale-[0.99] disabled:opacity-40'
                  >
                    Mulai main · {seats.length} pemain
                  </button>
                  {seats.length < room.minPlayers && (
                    <p className='mt-1.5 text-xs text-[var(--mute)]'>
                      Butuh minimal {room.minPlayers} pemain untuk mulai.
                    </p>
                  )}
                </>
              ) : (
                <p className='text-sm text-[var(--mute)]'>
                  Menunggu admin room memulai…
                </p>
              )
            ) : (
              <p className='text-sm text-[var(--mute)]'>
                Game mulai otomatis begitu semua pemain masuk.
              </p>
            )}
          </div>

          {you === host &&
            empty > 0 &&
            room.game &&
            supportsBots(room.game) && (
              <fieldset className='mt-5 space-y-3 border-t border-line pt-4'>
                <div className='flex flex-wrap items-end gap-2'>
                  <label className='flex min-w-36 flex-1 flex-col gap-1 text-sm text-ink'>
                    Level bot
                    <select
                      value={level}
                      onChange={(event) =>
                        setLevel(event.target.value as BotLevel)
                      }
                      disabled={r.busy}
                      className='min-h-11 rounded-lg border border-line-strong bg-card px-3 text-ink'
                    >
                      {Object.entries(BOT_LEVELS).map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type='button'
                    disabled={r.busy}
                    onClick={() => r.addBot?.(level)}
                    className={outline + ' min-h-11'}
                  >
                    Tambah bot
                  </button>
                </div>
                <label className='flex min-h-11 items-center gap-2 text-sm text-ink'>
                  <input
                    type='checkbox'
                    checked={
                      (room.options as { botTakeover?: boolean } | null)
                        ?.botTakeover === true
                    }
                    disabled={r.busy}
                    onChange={(event) =>
                      r.setOptions?.({
                        ...(room.options as Record<string, unknown> | null),
                        botTakeover: event.target.checked,
                      })
                    }
                  />
                  Bot lanjutkan permainan saat pemain keluar atau putus koneksi
                </label>
              </fieldset>
            )}
          <NameEditor r={r} />
          {r.error && (
            <p
              role='alert'
              className='mt-4 rounded-lg border border-err/50 bg-err/10 px-3 py-2 text-center text-sm text-err'
            >
              {r.error}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

type Room<V> = ReturnType<typeof useRoom<V>>;

/** Shown to a player whose seat was taken away because they disconnected or kept missing turns. */
export function Removed({
  r,
}: {
  r: { session: { code: string } | null; leave: () => void };
}) {
  if (!r.session) return null;
  return (
    <>
      <RoomBar code={r.session.code} share={false} onLeave={r.leave} />
      <p
        className='mx-auto mt-6 max-w-sm text-center text-sm text-err'
        role='alert'
      >
        Kamu sudah tidak ada di room ini. Kamu bisa keluar dan masuk lagi dengan
        kode room kalau masih ada kursi.
      </p>
    </>
  );
}

/**
 * Everything around a game that is the same for every online game: the lobby,
 * the waiting room (with a start button for games with a flexible player
 * count), a "connecting" state, and the room bar. The game itself is rendered
 * by `children` once it is running.
 */
export default function RoomGate<V>({
  r,
  blurb,
  barRight,
  guide,
  createSettings,
  lobbyHeading,
  inlineNotice,
  showPlayerStrip = true,
  children,
}: {
  r: Room<V>;
  blurb: string;
  barRight?: React.ReactNode;
  guide?: React.ReactNode;
  createSettings?: { fields: React.ReactNode; options: unknown };
  lobbyHeading?: string;
  inlineNotice?: boolean;
  /** Games with player names beside the board can omit the duplicate row. */
  showPlayerStrip?: boolean;
  children: (ctx: {
    room: RoomView<V> & { state: V };
    you: number;
    r: Room<V>;
  }) => React.ReactNode;
}) {
  if (!r.session) {
    return (
      <RoomLobby
        blurb={blurb}
        busy={r.busy}
        error={r.error}
        name={r.name}
        onName={r.setName}
        onCreate={
          createSettings
            ? (isPublic) => r.create(isPublic, createSettings.options)
            : r.create
        }
        onJoin={r.join}
        createFields={createSettings?.fields}
        guide={guide}
        compact={Boolean(lobbyHeading)}
        heading={lobbyHeading}
      />
    );
  }

  const { room } = r;
  const you = r.session.you;

  // taken out of the room (left for too long): nothing more to do here
  if (room && room.seat === null) return <Removed r={r} />;

  if (room && room.status === 'waiting')
    return <WaitingRoom r={r} guide={guide} />;

  if (!room || room.state === null) {
    return (
      <>
        <RoomBar code={r.session.code} share={false} onLeave={r.leave} />
        <p className='text-center text-sm text-mute'>Menghubungkan…</p>
        {r.error && <p className='mt-3 text-center text-err'>{r.error}</p>}
      </>
    );
  }

  const notice = (
    <RoomNotice
      room={room}
      you={you}
      receivedAt={r.receivedAt}
      onKick={r.kick}
      busy={r.busy}
      inline={inlineNotice}
    />
  );

  return (
    <>
      <RoomBar
        code={r.session.code}
        share={false}
        onLeave={r.leave}
        right={
          inlineNotice ? (
            <div className='flex items-center gap-2'>
              {barRight ?? guide}
              {notice}
            </div>
          ) : (
            (barRight ?? guide)
          )
        }
      />
      {/* games for more players list everyone with their names already */}
      {showPlayerStrip && room.capacity === 2 && (
        <PlayerStrip names={room.names} joined={room.joined} you={you} />
      )}
      {!inlineNotice && notice}
      {children({
        room: room as RoomView<V> & { state: V },
        you,
        r,
      })}
      {r.error && <p className='mt-3 text-center text-err'>{r.error}</p>}
    </>
  );
}

/** "[main lagi]" once a game is over. */
export function Rematch({
  r,
}: {
  r: {
    busy: boolean;
    rematch: () => void;
    room?: { out: boolean[] } | null;
    session?: { you: number } | null;
  };
}) {
  // someone who was removed from the game cannot start the next round
  if (r.session && r.room?.out[r.session.you]) return null;
  return (
    <button
      type='button'
      onClick={r.rematch}
      disabled={r.busy}
      className='a-slide-up mt-4 self-center text-xs text-info hover:underline'
    >
      main lagi
    </button>
  );
}
