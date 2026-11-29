'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import style from '../party.module.css';
import stage from '../stage.module.css';

import usePlayerName from '@/features/games/hooks/usePlayerName';
import { newToken } from '@/features/rooms/codes';
import { NAME_MAX } from '@/features/rooms/player-name';

import { codeSchema, idSchema, type Session } from './admission';
import {
  type OnlineMatch,
  type OnlineView,
  openOnlineMatch,
} from './online-match';
import { roomCall } from './rtc';
import { type ArenaId, arenaIds } from '../content';
import { copy } from '../copy';
import DraftPool from '../DraftPool';
import type { Rules, ScoreRules } from '../match';
import Party from '../Party';
import Practice from '../Practice';
import ScoringRules from '../ScoringRules';

const key = 'trap-tails-online-seat';
const empty: OnlineView = {
  members: [],
  connected: [],
  locked: false,
  pending: true,
  error: '',
  paused: false,
  lost: false,
  latency: null,
  votes: [],
};
function restore(invite: string | null): Session | null {
  try {
    const current = JSON.parse(
      sessionStorage.getItem(key) ?? 'null',
    ) as Session | null;
    if (
      current &&
      codeSchema.safeParse(current.code).success &&
      idSchema.safeParse(current.token).success &&
      Number.isInteger(current.seat) &&
      current.seat >= 0 &&
      current.seat < 4 &&
      (!invite || invite === current.code)
    )
      return current;
  } catch {
    /* storage can be unavailable */
  }
  return null;
}

function persist(session: Session | null) {
  try {
    if (session) sessionStorage.setItem(key, JSON.stringify(session));
    else sessionStorage.removeItem(key);
  } catch {
    /* the current session can still play */
  }
  const url = new URL(window.location.href);
  if (session) url.searchParams.set('room', session.code);
  else url.searchParams.delete('room');
  history.replaceState(history.state, '', url);
}

export default function OnlineRoom({
  onBack,
  invite,
}: {
  onBack: () => void;
  invite: string | null;
}) {
  const [savedName] = usePlayerName();
  const [name, setName] = useState('');
  const [arena, setArena] = useState<ArenaId>('orchard');
  const [scoring, setScoring] = useState<ScoreRules>();
  const [itemWeights, setItemWeights] = useState<Rules['itemWeights']>();
  const [code, setCode] = useState(invite ?? '');
  const [session, setSession] = useState(() => restore(invite));
  const [connection, setConnection] = useState<OnlineMatch | null>(null);
  const [view, setView] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [workshop, setWorkshop] = useState(false);
  const showRoomDetails = useCallback(() => setWorkshop(false), []);
  const task = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!session) return;
    const room = openOnlineMatch(session, setView);
    const timer = setTimeout(() => setConnection(room), 0);
    return () => {
      clearTimeout(timer);
      room.dispose();
    };
  }, [session]);
  useEffect(() => () => task.current?.abort(), []);

  function exit() {
    task.current?.abort();
    connection?.leave();
    persist(null);
    onBack();
  }

  async function enter(action: 'create' | 'join') {
    if (task.current || typeof RTCPeerConnection === 'undefined') {
      if (!task.current) setError('Browser ini belum mendukung WebRTC.');
      return;
    }
    const parsed = codeSchema.safeParse(code);
    if (action === 'join' && !parsed.success) {
      setError('Masukkan kode room enam karakter.');
      return;
    }
    const controller = new AbortController();
    task.current = controller;
    setBusy(true);
    setError('');
    const token = newToken();
    try {
      const displayName = name.trim() || savedName;
      const response = (await roomCall(
        action === 'create'
          ? { type: 'create', name: displayName, token }
          : { type: 'join', code: parsed.data!, name: displayName, token },
        undefined,
        controller.signal,
      )) as Session;
      if (controller.signal.aborted) return;
      persist(response);
      setConnection(null);
      setView(empty);
      setSession(response);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'Room gagal dibuka.');
    } finally {
      if (task.current === controller) task.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const current = connection?.current();
  if (current && connection)
    return <Party onBack={exit} online={connection} onlineView={view} />;
  if (workshop && connection && !view.lost)
    return (
      <Practice
        lobby={connection}
        onParty={showRoomDetails}
        onOnline={showRoomDetails}
      />
    );

  const host = session?.seat === 0;
  const count = view.members.filter(Boolean).length;
  const contiguous = count >= 2 && view.members.slice(0, count).every(Boolean);
  const ready =
    host &&
    contiguous &&
    view.connected.length === count &&
    view.members.every((label, i) => !label || view.connected.includes(i));
  const staleHost = host && view.locked && !busy;
  const rankings = arenaIds
    .map((id) => ({
      id,
      count: view.votes.filter(
        (vote, seat) => vote === id && view.connected.includes(seat),
      ).length,
    }))
    .sort((a, b) => b.count - a.count);
  const popularArena =
    rankings[0].count > rankings[1].count ? rankings[0].id : null;
  const link = session
    ? `${window.location.origin}/games/trap-tails?room=${session.code}`
    : '';
  async function start() {
    if (!connection || !ready || staleHost || busy) return;
    setBusy(true);
    setError('');
    try {
      await connection.start({
        seats: count as 2 | 3 | 4,
        arena,
        rounds: 10,
        target: 600,
        doubleDraft: true,
        scoring,
        itemWeights,
      });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Gagal memulai pertandingan.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={stage.frame}>
      <section
        className={`${stage.stage} ${style.party}`}
        aria-label='Party online'
      >
        <div className={style.center}>
          <div className={`${style.paper} ${style.setup} ${style.onlineForm}`}>
            <h2>Party online</h2>
            {session ? (
              <>
                <p>
                  Kode room <strong>{session.code}</strong>
                </p>
                <input
                  className='mb-2 w-full rounded border border-[#ad8a73] bg-[#fff2d7] px-2 py-1 text-sm text-[#332519]'
                  aria-label='Link undangan'
                  readOnly
                  value={link}
                  onFocus={(e) => e.currentTarget.select()}
                />
                <div className='my-2 flex flex-wrap gap-2'>
                  <button
                    type='button'
                    onClick={() => {
                      void navigator.clipboard
                        ?.writeText(link)
                        .then(() => setCopied(true))
                        .catch(() => setCopied(false));
                    }}
                  >
                    {copied ? 'Link disalin' : 'Salin link'}
                  </button>
                  <button
                    type='button'
                    disabled={!connection || staleHost || view.lost}
                    onClick={() => setWorkshop(true)}
                  >
                    Jelajahi bengkel
                  </button>
                  {view.error && !staleHost && (
                    <button type='button' onClick={() => connection?.retry()}>
                      Sambung ulang
                    </button>
                  )}
                </div>
                <ul className='my-2 grid list-none grid-cols-2 gap-2 p-0'>
                  {Array.from({ length: 4 }, (_, i) => (
                    <li
                      key={i}
                      className='rounded border border-[#ad8a73] px-2 py-1'
                    >
                      <strong>{view.members[i] ?? `Kursi ${i + 1}`}</strong>
                      <span className='block text-xs'>
                        {view.connected.includes(i)
                          ? 'Tersambung'
                          : view.members[i]
                            ? 'Menghubungkan…'
                            : 'Kosong'}
                      </span>
                      {view.votes[i] && (
                        <span className='block text-xs'>
                          Arena pilihan · {copy[view.votes[i]]}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                <p role={error || view.error || staleHost ? 'alert' : 'status'}>
                  {error ||
                    view.error ||
                    (staleHost
                      ? 'Browser host memuat ulang. Buat room baru untuk memulai kembali.'
                      : ready
                        ? 'Semua pemain tersambung.'
                        : 'Menunggu pemain dan koneksi WebRTC…')}
                </p>
                {host && (
                  <>
                    <label className={style.arenaChoice}>
                      {copy.arena}
                      <select
                        aria-label={copy.arena}
                        value={arena}
                        onChange={(event) =>
                          setArena(event.target.value as ArenaId)
                        }
                        disabled={busy || staleHost}
                      >
                        {arenaIds.map((id) => (
                          <option key={id} value={id}>
                            {copy[id]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {popularArena && popularArena !== arena && (
                      <button
                        type='button'
                        onClick={() => setArena(popularArena)}
                      >
                        Pakai hasil voting · {copy[popularArena]}
                      </button>
                    )}
                    <ScoringRules value={scoring} onChange={setScoring} />
                    <DraftPool value={itemWeights} onChange={setItemWeights} />
                    <button
                      type='button'
                      className={style.primary}
                      disabled={!ready || staleHost || busy}
                      onClick={() => void start()}
                    >
                      Mulai online
                    </button>
                  </>
                )}
              </>
            ) : (
              <>
                <p>Undang hingga tiga teman dengan kode room.</p>
                <form
                  className='grid gap-2'
                  onSubmit={(e) => {
                    e.preventDefault();
                    void enter('join');
                  }}
                >
                  <label className='grid gap-1'>
                    Nama
                    <input
                      className='rounded border border-[#ad8a73] bg-[#fff2d7] px-2 py-2 text-[#332519]'
                      value={name}
                      placeholder={savedName || 'Nama pemain'}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={NAME_MAX}
                      autoComplete='nickname'
                    />
                  </label>
                  <label className='grid gap-1'>
                    Kode room
                    <input
                      className='rounded border border-[#ad8a73] bg-[#fff2d7] px-2 py-2 text-[#332519] uppercase'
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      maxLength={10}
                      autoComplete='off'
                      spellCheck={false}
                    />
                  </label>
                  <div className='flex gap-2'>
                    <button
                      type='button'
                      className={style.primary}
                      disabled={busy}
                      onClick={() => void enter('create')}
                    >
                      Buat room
                    </button>
                    <button type='submit' disabled={busy}>
                      Gabung
                    </button>
                  </div>
                  {error && <p role='alert'>{error}</p>}
                </form>
              </>
            )}
            <button className='mt-2' type='button' onClick={exit}>
              {session ? copy.leave : 'Kembali ke latihan'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
