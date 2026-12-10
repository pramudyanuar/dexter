'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import * as React from 'react';

import styles from './monkey-lobby.module.css';

import useStoredState from '@/hooks/useStoredState';

import GameBugReport from '@/features/game-bugs/components/GameBugReport';
import { seatName } from '@/features/games/components/lang';
import { Stepper } from '@/features/games/components/LobbyControls';
import {
  CAMPAIGN,
  CAMPAIGN_KEY,
  MODE_INFO,
  MODES,
  MODULE_INFO,
  MODULE_KINDS,
  MONKEY_CUSTOM_LIMITS,
  type MonkeyConfig,
  type Role,
  ROLE_INFO,
  ROLES,
  sanitizeMonkeys,
  type Spec,
} from '@/features/games/logic/monkeys-config';
import {
  MISSIONS,
  WORKSHOP_PROGRESS,
  workshopOptions,
} from '@/features/games/monkeys-workshop/shared';
import type { stationFace } from '@/features/games/monkeys-workshop/station-face';
import WorkshopSettings from '@/features/games/monkeys-workshop/WorkshopSettings';
import WorkshopViewport from '@/features/games/monkeys-workshop/WorkshopViewport';
import { inviteLink, useCopy } from '@/features/rooms/components/RoomBar';
import { NameEditor } from '@/features/rooms/components/RoomGate';
import RoomInviteQr from '@/features/rooms/components/RoomInviteQr';
import type { useRoom } from '@/features/rooms/useRoom';

type Api = ReturnType<typeof useRoom>;

const seats = [0, 1, 2];
const emptyFace = {
  buttons: [],
  modules: [],
  text: [],
  station: { buttons: [], text: [] },
  surface: 'instrument',
  timer: undefined,
  book: false,
  status: '',
} satisfies ReturnType<typeof stationFace>;
const noop = () => undefined;
const instructions: Record<Role, string> = {
  blind: 'Feel the case and operate its controls.',
  deaf: 'Read the case and direct the crew.',
  mute: 'Read the manual and signal the crew.',
};

export default function MonkeyLobby({ r }: { r: Api }) {
  const { copied, copy } = useCopy();
  const [unavailable, setUnavailable] = React.useState(false);
  const onUnavailable = React.useCallback(() => setUnavailable(true), []);
  const [progress] = useStoredState(CAMPAIGN_KEY, { cleared: 0, endless: 0 });
  const [workshopProgress] = useStoredState(WORKSHOP_PROGRESS, {
    cleared: 0,
    endless: 0,
  });
  if (!r.session || !r.room) return null;
  const { code, you } = r.session;
  const room = r.room;
  const cfg = sanitizeMonkeys(room.options);
  const workshop = workshopOptions(
    (room.options as { workshop?: unknown } | null)?.workshop,
  );
  const isHost = room.host === you;
  const locked = !isHost || r.busy;
  const taken = room.joined.filter(Boolean).length;
  const full = taken === seats.length;
  const ready = (room.options as { lobbyReady?: boolean[] }).lobbyReady;
  const crewReady = !ready || (full && ready.every(Boolean));

  const set = (patch: Partial<MonkeyConfig>) =>
    void r.setOptions({ ...cfg, workshop, ...patch });
  const setSpec = (patch: Partial<Spec>) =>
    set({ custom: { ...cfg.custom, ...patch } });
  const setWorkshop = (patch: Partial<NonNullable<typeof workshop>>) =>
    void r.setOptions({ ...cfg, workshop: { ...workshop, ...patch } });
  const level = workshop?.mission ?? cfg.level;
  const levelCount = workshop ? MISSIONS.length : CAMPAIGN.length;
  const cleared = workshop ? workshopProgress.cleared : progress.cleared;
  const unlocked = Math.min(levelCount, cleared + 1);
  const levelLabel = workshop ? 'Mission' : 'Level';
  const setLevel = (next: number) =>
    workshop ? setWorkshop({ mission: next }) : set({ level: next });
  const spec = cfg.mode === 'campaign' ? CAMPAIGN[cfg.level - 1] : cfg.custom;

  const setRole = (seat: number, role: Role) => {
    // Swap with whoever has it, so the three roles stay one each.
    const next = [...cfg.assign];
    const other = next.indexOf(role);
    next[other] = next[seat];
    next[seat] = role;
    set({ assign: next });
  };

  return (
    <section className={styles.lobby} aria-labelledby='monkeys-lobby-title'>
      <header className={styles.header}>
        <div>
          <h1 id='monkeys-lobby-title'>Three Monkeys</h1>
          <p aria-live='polite'>{taken} of 3 seats filled</p>
        </div>
        <div className={styles.headerActions}>
          <details className={styles.invite}>
            <summary>Invite</summary>
            <div className={styles.invitePanel}>
              <button
                type='button'
                onClick={() => copy('code', code)}
                aria-label={`Copy room code ${code}`}
              >
                {code}
              </button>
              <button
                type='button'
                onClick={() => copy('link', inviteLink(code))}
              >
                {copied === 'link' ? 'Link copied' : 'Copy invite link'}
              </button>
              <span className='sr-only' aria-live='polite'>
                {copied === 'code' ? 'Room code copied' : ''}
              </span>
              <RoomInviteQr code={code} />
            </div>
          </details>
          <button type='button' onClick={r.leave}>
            Leave
          </button>
        </div>
      </header>

      <div className={styles.lineup}>
        {!unavailable && (
          <div className={styles.crewScene} aria-hidden='true' inert>
            <WorkshopViewport
              role='deaf'
              active={0}
              inspectModule={0}
              bookOpen={false}
              signals={[]}
              face={emptyFace}
              view='seat'
              onLook={noop}
              phase='waiting'
              talking={false}
              reduced
              lobby={{ roles: cfg.assign, joined: room.joined }}
              onUnavailable={onUnavailable}
            />
          </div>
        )}
        <ul className={styles.seats} aria-label='Crew seats'>
          {seats.map((seat) => {
            const label = room.joined[seat]
              ? seatName('en', seat, you, room.names)
              : 'Open seat';
            return (
              <li
                key={seat}
                className={styles.seat}
                data-joined={room.joined[seat]}
              >
                <strong>{label}</strong>
                <span>
                  {!room.joined[seat]
                    ? 'Waiting for player'
                    : ready
                      ? ready[seat]
                        ? 'Ready'
                        : 'Getting ready'
                      : room.host === seat
                        ? 'Host'
                        : 'Joined'}
                </span>
                {cfg.roles === 'host' && room.joined[seat] ? (
                  <select
                    aria-label={`Role for ${label}`}
                    value={cfg.assign[seat]}
                    disabled={locked}
                    onChange={(event) =>
                      setRole(seat, event.target.value as Role)
                    }
                  >
                    {ROLES.map((role) => (
                      <option key={role} value={role}>
                        {ROLE_INFO[role].title}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className={styles.role}>
                    {cfg.roles === 'random'
                      ? 'Random role'
                      : ROLE_INFO[cfg.assign[seat]].title}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className={styles.controls}>
        <div className={styles.mode} aria-label='Game mode'>
          {MODES.map((mode) => (
            <button
              key={mode}
              type='button'
              disabled={locked}
              aria-pressed={cfg.mode === mode}
              onClick={() => set({ mode })}
            >
              {MODE_INFO[mode].title}
            </button>
          ))}
        </div>
        <div className={styles.actions}>
          {cfg.mode === 'campaign' ? (
            <div className={styles.level}>
              <button
                type='button'
                aria-label={`Previous ${levelLabel.toLowerCase()}`}
                disabled={locked || level <= 1}
                onClick={() => setLevel(Math.min(level - 1, unlocked))}
              >
                <ChevronLeft aria-hidden />
              </button>
              <div aria-live='polite'>
                <span>{levelLabel}</span>
                <strong>
                  {level}
                  <small> / {levelCount}</small>
                </strong>
              </div>
              <button
                type='button'
                aria-label={`Next ${levelLabel.toLowerCase()}`}
                disabled={locked || level >= unlocked}
                onClick={() => setLevel(level + 1)}
              >
                <ChevronRight aria-hidden />
              </button>
            </div>
          ) : (
            <p className={styles.modeDescription}>
              {MODE_INFO[cfg.mode].blurb}
            </p>
          )}
          {ready && (
            <div className={styles.ready}>
              <p>
                {cfg.roles === 'host'
                  ? instructions[cfg.assign[you]]
                  : 'Find your role at the table when the case opens.'}
              </p>
              <button
                type='button'
                aria-pressed={ready[you]}
                disabled={r.busy}
                onClick={() => void r.setLobbyReady(!ready[you])}
              >
                {ready[you] ? 'Ready' : 'I’m ready'}
              </button>
            </div>
          )}
          {isHost ? (
            <button
              type='button'
              onClick={r.start}
              disabled={r.busy || !full || !crewReady}
              className={styles.start}
            >
              {full ? 'Start' : `Need ${seats.length - taken} more`}
            </button>
          ) : (
            <p className={styles.modeDescription} role='status'>
              {crewReady && full ? 'Waiting for host' : 'Waiting for crew'}
            </p>
          )}
        </div>
        {r.error && <p role='alert'>{r.error}</p>}
      </div>

      <details className={styles.options}>
        <summary>{isHost ? 'Room settings' : 'View room settings'}</summary>
        <div className={styles.settings}>
          <section aria-labelledby='monkeys-lobby-roles'>
            <h2 id='monkeys-lobby-roles'>Crew</h2>
            <div className={styles.mode} aria-label='Role assignment'>
              {(['random', 'host'] as const).map((assignment) => (
                <button
                  key={assignment}
                  type='button'
                  disabled={locked}
                  aria-pressed={cfg.roles === assignment}
                  onClick={() => set({ roles: assignment })}
                >
                  {assignment === 'random' ? 'Random roles' : 'Host chooses'}
                </button>
              ))}
            </div>
            <ul className='my-3 grid gap-2 text-sm'>
              {ROLES.map((role) => (
                <li key={role}>
                  <strong>{ROLE_INFO[role].title}</strong> ·{' '}
                  {ROLE_INFO[role].can}
                </li>
              ))}
            </ul>
            <NameEditor r={r} />
            <GameBugReport game='monkeys' inline />
            {isHost &&
              seats
                .filter((seat) => seat !== you && room.joined[seat])
                .map((seat) => (
                  <button
                    key={seat}
                    type='button'
                    disabled={r.busy}
                    onClick={() => r.kick(seat)}
                  >
                    Remove {seatName('en', seat, you, room.names)}
                  </button>
                ))}
          </section>

          <section aria-labelledby='monkeys-lobby-case'>
            <h2 id='monkeys-lobby-case'>Case</h2>
            {!ready && (
              <label className='flex min-h-11 items-center gap-2'>
                <input
                  type='checkbox'
                  checked={!!workshop}
                  disabled={locked}
                  onChange={(event) =>
                    void r.setOptions({
                      ...cfg,
                      workshop: event.target.checked
                        ? workshopOptions({})
                        : null,
                    })
                  }
                />
                Workshop 2.0
              </label>
            )}
            {workshop && (
              <WorkshopSettings
                value={workshop}
                mode={cfg.mode}
                v8={Boolean(ready)}
                disabled={locked}
                onChange={setWorkshop}
              />
            )}
            {!workshop && cfg.mode === 'endless' && (
              <p>Your best on this device: {progress.endless} bombs.</p>
            )}
            {!workshop &&
              (cfg.mode === 'campaign' || cfg.mode === 'custom') &&
              spec && (
                <p>
                  {spec.modules} modules · {Math.floor(spec.seconds / 60)}:
                  {String(spec.seconds % 60).padStart(2, '0')} · {spec.mistakes}{' '}
                  mistakes allowed
                </p>
              )}
            {!workshop && cfg.mode === 'custom' && (
              <div className='mt-2 divide-y divide-line'>
                <Stepper
                  label='Seconds on the clock'
                  value={cfg.custom.seconds}
                  {...MONKEY_CUSTOM_LIMITS.seconds}
                  step={30}
                  disabled={locked}
                  onChange={(v) => setSpec({ seconds: v })}
                />
                <Stepper
                  label='Modules'
                  value={cfg.custom.modules}
                  {...MONKEY_CUSTOM_LIMITS.modules}
                  disabled={locked}
                  onChange={(v) => setSpec({ modules: v })}
                />
                <Stepper
                  label='Difficulty'
                  value={cfg.custom.difficulty}
                  min={1}
                  max={3}
                  disabled={locked}
                  onChange={(v) => setSpec({ difficulty: v as 1 | 2 | 3 })}
                />
                <Stepper
                  label='Mistakes allowed'
                  value={cfg.custom.mistakes}
                  {...MONKEY_CUSTOM_LIMITS.mistakes}
                  disabled={locked}
                  onChange={(v) => setSpec({ mistakes: v })}
                />
                <Stepper
                  label='Seconds lost per mistake'
                  value={cfg.custom.penalty}
                  min={0}
                  max={60}
                  step={5}
                  disabled={locked}
                  onChange={(v) => setSpec({ penalty: v })}
                />
                <div className='py-2'>
                  <p className='mb-1.5 text-sm'>Puzzles</p>
                  <div className='flex flex-wrap gap-1.5'>
                    {MODULE_KINDS.map((k) => {
                      const on = cfg.custom.kinds.includes(k);
                      return (
                        <button
                          key={k}
                          type='button'
                          disabled={
                            locked || (on && cfg.custom.kinds.length === 1)
                          }
                          aria-pressed={on}
                          onClick={() =>
                            setSpec({
                              kinds: on
                                ? cfg.custom.kinds.filter((x) => x !== k)
                                : [...cfg.custom.kinds, k],
                            })
                          }
                          className={`rounded-full border px-3 py-1 text-xs font-semibold disabled:opacity-60 ${
                            on
                              ? 'border-[#e0b84c] bg-[#e0b84c]/10'
                              : 'border-line text-[var(--mute)]'
                          }`}
                        >
                          {MODULE_INFO[k].glyph} {MODULE_INFO[k].title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      </details>
    </section>
  );
}
