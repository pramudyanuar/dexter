'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import style from '../party.module.css';

import usePlayerName from '@/features/games/hooks/usePlayerName';
import { newToken } from '@/features/rooms/codes';
import { cleanName, NAME_MAX } from '@/features/rooms/player-name';

import { codeSchema, idSchema, MAX_SEATS, type Session } from './admission';
import {
  type OnlineMatch,
  type OnlineView,
  openOnlineMatch,
} from './online-match';
import { roomCall } from './rtc';
import { seatsArt, wardrobe } from '../art';
import { type ArenaId, arenaIds } from '../content';
import { copy } from '../copy';
import DraftPool from '../DraftPool';
import { defaultRoster, type Rules, type ScoreRules } from '../match';
import MatchTempo, { type Tempo } from '../MatchTempo';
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
      current.seat < MAX_SEATS &&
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
  const [savedName, saveName] = usePlayerName();
  const [name, setName] = useState('');
  const [arena, setArena] = useState<ArenaId>('orchard');
  const [scoring, setScoring] = useState<ScoreRules>();
  const [itemWeights, setItemWeights] = useState<Rules['itemWeights']>();
  const [tempo, setTempo] = useState<Tempo>({});
  const [code, setCode] = useState(invite ?? '');
  const [session, setSession] = useState(() => restore(invite));
  const [connection, setConnection] = useState<OnlineMatch | null>(null);
  const [view, setView] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const [workshop, setWorkshop] = useState(false);
  const inviteField = useRef<HTMLInputElement>(null);
  const showRoomDetails = useCallback(() => setWorkshop(false), []);
  const task = useRef<AbortController | null>(null);
  const joinAttempt = useRef<{ code: string; token: string } | null>(null);
  const autoJoined = useRef<string | null>(null);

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

  const enter = useCallback(
    async (action: 'create' | 'join', roomCode: string, playerName: string) => {
      if (task.current) return;
      const parsed = codeSchema.safeParse(roomCode);
      if (!parsed.success && action === 'join') {
        setError('Enter a six-character room code.');
        return;
      }
      const chosenName = cleanName(playerName);
      const invited =
        action === 'join' && parsed.success && parsed.data === invite;
      if (!chosenName && !invited) {
        setError('Enter your player name.');
        return;
      }
      const controller = new AbortController();
      task.current = controller;
      setBusy(true);
      setError('');
      if (action === 'join' && parsed.data !== joinAttempt.current?.code)
        joinAttempt.current = { code: parsed.data!, token: newToken() };
      const token = action === 'join' ? joinAttempt.current!.token : newToken();
      const guestNumber = () =>
        crypto
          .getRandomValues(new Uint16Array(1))[0]
          .toString(16)
          .padStart(4, '0')
          .toUpperCase();
      const displayName = chosenName ?? `Guest ${guestNumber()}`;
      try {
        const response = (await roomCall(
          action === 'create'
            ? { type: 'create', name: displayName, token }
            : { type: 'join', code: parsed.data!, name: displayName, token },
          undefined,
          controller.signal,
        )) as Session;
        if (controller.signal.aborted) return;
        persist(response);
        if (chosenName) saveName(chosenName);
        setConnection(null);
        setView(empty);
        setSession(response);
      } catch (cause) {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error ? cause.message : 'Could not open the room.',
          );
      } finally {
        if (task.current === controller) task.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    },
    [invite, saveName],
  );

  useEffect(() => {
    if (!invite || session || autoJoined.current === invite) return;
    const timer = setTimeout(() => {
      if (task.current) return;
      autoJoined.current = invite;
      void enter('join', invite, savedName);
    }, 0);
    return () => clearTimeout(timer);
  }, [enter, invite, savedName, session]);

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
  const look = session ? (view.looks ?? defaultRoster)[session.seat] : null;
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
  const joining = Boolean(code.trim() || invite);
  const localInvite =
    session &&
    ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(link);
      setCopyStatus('Invite link copied.');
    } catch {
      inviteField.current?.focus();
      inviteField.current?.select();
      setCopyStatus('Copy the selected link to share it.');
    }
  }

  async function start() {
    if (!connection || !ready || staleHost || busy) return;
    setBusy(true);
    setError('');
    try {
      await connection.start({
        seats: count as Rules['seats'],
        arena,
        rounds: 10,
        target: 600,
        doubleDraft: true,
        scoring,
        itemWeights,
        ...tempo,
      });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not start the match.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={style.roomFrame}>
      <section
        className={`${style.party} ${style.paper} ${style.onlineForm}`}
        aria-label='Online Party'
      >
        <h2>Online Party</h2>
        {session ? (
          <>
            <p>
              Room code <strong>{session.code}</strong>
            </p>
            <input
              ref={inviteField}
              aria-label='Invite link'
              readOnly
              value={link}
              onFocus={(e) => e.currentTarget.select()}
            />
            {host && localInvite && (
              <p className='text-sm'>
                This link opens on this device only. Use a shared server link to
                invite another device.
              </p>
            )}
            <div className='my-2 flex flex-wrap gap-2'>
              <button type='button' onClick={() => void copyInvite()}>
                Copy link
              </button>
              <button
                type='button'
                disabled={!connection || staleHost || view.lost}
                onClick={() => setWorkshop(true)}
              >
                Explore workshop
              </button>
              {!host &&
                connection &&
                !view.connected.includes(0) &&
                !view.relayed?.includes(0) && (
                  <button type='button' onClick={() => connection.useRelay()}>
                    Use HTTPS relay
                  </button>
                )}
              {view.error && !staleHost && (
                <button type='button' onClick={() => connection?.retry()}>
                  Reconnect
                </button>
              )}
            </div>
            {copyStatus && <p role='status'>{copyStatus}</p>}
            {look && (
              <div className={style.roomFields}>
                <label className='grid gap-1'>
                  Character
                  <select
                    disabled={!connection || !view.looks || staleHost}
                    value={look.character}
                    onChange={(event) =>
                      connection?.chooseRunner({
                        ...look,
                        character: Number(event.target.value),
                      })
                    }
                  >
                    {seatsArt.map(({ name }, i) => (
                      <option value={i} key={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className='grid gap-1'>
                  Outfit
                  <select
                    disabled={!connection || !view.looks || staleHost}
                    value={look.outfit}
                    onChange={(event) =>
                      connection?.chooseRunner({
                        ...look,
                        outfit: Number(event.target.value),
                      })
                    }
                  >
                    {wardrobe.map(({ label }, i) => (
                      <option value={i} key={label}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <ul className='my-2 grid list-none grid-cols-2 gap-2 p-0'>
              {Array.from({ length: MAX_SEATS }, (_, i) => (
                <li
                  key={i}
                  className='rounded border border-[#ad8a73] px-2 py-1'
                >
                  <strong className='wrap-anywhere'>
                    {view.members[i] ?? `Seat ${i + 1}`}
                  </strong>
                  <span className='block text-xs'>
                    {view.connected.includes(i)
                      ? view.relayed?.includes(i)
                        ? 'Connected (HTTPS)'
                        : 'Connected'
                      : view.members[i]
                        ? 'Connecting…'
                        : 'Empty'}
                  </span>
                  {view.votes[i] && (
                    <span className='block text-xs'>
                      Voted arena · {copy[view.votes[i]]}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <p role={error || view.error || staleHost ? 'alert' : 'status'}>
              {error ||
                view.error ||
                (staleHost
                  ? 'The host reloaded. Create a new room to restart.'
                  : ready
                    ? view.relayed?.length
                      ? 'All players connected (HTTPS relay active).'
                      : 'All players connected.'
                    : host
                      ? 'Waiting for players to connect…'
                      : view.connected.includes(0)
                        ? 'Connected. Waiting for the match to start.'
                        : view.relayed?.includes(0)
                          ? 'Connecting over HTTPS relay…'
                          : 'Trying WebRTC. HTTPS relay is available for restricted networks.')}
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
                  <button type='button' onClick={() => setArena(popularArena)}>
                    Use vote result · {copy[popularArena]}
                  </button>
                )}
                <ScoringRules value={scoring} onChange={setScoring} />
                <DraftPool value={itemWeights} onChange={setItemWeights} />
                <MatchTempo value={tempo} onChange={setTempo} />
                <button
                  type='button'
                  className={style.primary}
                  disabled={!ready || staleHost || busy}
                  onClick={() => void start()}
                >
                  Start match
                </button>
              </>
            )}
          </>
        ) : (
          <>
            <p>
              {invite ? (
                <>
                  Invitation to room <strong>{invite}</strong>
                </>
              ) : (
                'Create a room or join friends with a room code.'
              )}
            </p>
            <form
              className={style.roomFields}
              onSubmit={(e) => {
                e.preventDefault();
                void enter(
                  joining ? 'join' : 'create',
                  code,
                  name.trim() || savedName,
                );
              }}
            >
              <label className='grid gap-1'>
                Player name
                <input
                  value={name}
                  placeholder={savedName || 'Your name'}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={NAME_MAX}
                  autoComplete='nickname'
                  disabled={busy}
                />
              </label>
              <label className='grid gap-1'>
                Room code
                <input
                  className='uppercase'
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  maxLength={20}
                  autoCapitalize='characters'
                  autoCorrect='off'
                  autoComplete='off'
                  spellCheck={false}
                  disabled={busy}
                />
              </label>
              <div className={style.roomActions}>
                <button
                  type={joining ? 'button' : 'submit'}
                  className={joining ? undefined : style.primary}
                  disabled={busy}
                  onClick={
                    joining
                      ? () =>
                          void enter('create', code, name.trim() || savedName)
                      : undefined
                  }
                >
                  Create room
                </button>
                <button
                  type={joining ? 'submit' : 'button'}
                  className={joining ? style.primary : undefined}
                  disabled={busy}
                  onClick={
                    joining
                      ? undefined
                      : () => void enter('join', code, name.trim() || savedName)
                  }
                >
                  Join room
                </button>
              </div>
              {error && (
                <p className={style.roomActions} role='alert'>
                  {error}
                </p>
              )}
              {busy && (
                <p className={style.roomActions} role='status'>
                  Connecting…
                </p>
              )}
            </form>
          </>
        )}
        <button className='mt-2' type='button' onClick={exit}>
          {session ? copy.leave : 'Game modes'}
        </button>
      </section>
    </div>
  );
}
