'use client';

import * as React from 'react';

import styles from './workshop.module.css';

import useStoredState from '@/hooks/useStoredState';

import { clockText, useClock } from '@/features/games/components/monkeys/parts';
import useVoice from '@/features/games/components/monkeys/useVoice';
import type { Role } from '@/features/games/logic/monkeys-config';
import type { WorkshopView } from '@/features/games/monkeys-workshop/game';
import PanelControls, {
  type Operate,
} from '@/features/games/monkeys-workshop/PanelControls';
import {
  ACK,
  ASSIST,
  type Clue,
  FAMILIES,
  MISSIONS,
  QUERY,
  SIGNS,
  WORKSHOP_PROGRESS,
} from '@/features/games/monkeys-workshop/shared';
import type { useRoom } from '@/features/rooms/useRoom';

import { type Channel, moduleName, stationNames } from './station-face';
import WorkshopStage from './WorkshopStage';
import { WorkshopBook, WorkshopSignals } from './WorkshopTools';

type Api = ReturnType<typeof useRoom>;
const GUIDE: Record<Role, string> = {
  blind:
    'Only you can operate the case. Choose a panel and follow the directions from Eyes & voice.',
  mute: 'Find the panel in your rulebook. When Eyes & voice signals Sun or Moon, send the matching rule steps.',
  deaf: 'Read the panel badge. Ask Manual for its rule, interpret the marks, then tell Hands what to do.',
};

function ClueDisplay({ clue, reduced }: { clue: Clue; reduced: boolean }) {
  const [pulse, setPulse] = React.useState<number | null>(null);
  const timer = React.useRef<ReturnType<typeof setInterval> | undefined>(
    undefined,
  );
  React.useEffect(() => () => clearInterval(timer.current), []);
  const replay = () => {
    clearInterval(timer.current);
    let i = 0;
    setPulse(0);
    timer.current = setInterval(() => {
      i++;
      setPulse(i < clue.marks.length ? i : null);
      if (i >= clue.marks.length) clearInterval(timer.current);
    }, 600);
  };
  if (clue.grid && clue.replay) {
    return (
      <>
        <p>{clue.prompt}</p>
        <div
          className={styles.marks}
          style={{
            gridTemplateColumns: `repeat(${clue.grid}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: clue.grid ** 2 }, (_, i) => {
            const rank = clue.marks.indexOf(String(i + 1));
            return (
              <span key={i} data-pulse={rank !== -1 && rank === pulse}>
                {i + 1}
              </span>
            );
          })}
        </div>
        {!reduced && (
          <button onClick={replay} disabled={pulse !== null}>
            Replay marks
          </button>
        )}
        <details>
          <summary>Read the marks instead</summary>
          <p>{clue.marks.join(' → ')}</p>
        </details>
      </>
    );
  }
  return (
    <>
      <p>{clue.prompt}</p>
      <ol
        className={styles.marks}
        style={
          clue.grid
            ? {
                gridTemplateColumns:
                  'repeat(' + clue.grid + ', minmax(0, 1fr))',
              }
            : undefined
        }
      >
        {clue.marks.map((mark, i) => (
          <li key={i} data-pulse={i === pulse}>
            {i + 1}. {mark}
          </li>
        ))}
      </ol>
      {clue.key && <p>Key · {clue.key.join(' / ')}</p>}
      {clue.replay && !reduced && (
        <button onClick={replay} disabled={pulse !== null}>
          Replay pattern
        </button>
      )}
    </>
  );
}

export default function WorkshopTable({
  r,
  view,
}: {
  r: Api;
  view: WorkshopView;
}) {
  const [selection, setActive] = React.useState(0);
  const active = Math.min(selection, Math.max(0, view.layout.length - 1));
  const [bookOpen, setBookOpen] = React.useState(false);
  const [volume, setVolume] = useStoredState('monkeys-workshop-volume', 1);
  const [flat, setFlat] = useStoredState('monkeys-workshop-flat', false);
  const [fallback, setFallback] = React.useState(false);
  const [reduced, setReduced] = useStoredState(
    'monkeys-workshop-reduced',
    false,
  );
  const [motionPreference, setMotionPreference] = React.useState(false);
  const [consent, setConsent] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState('');
  const inFlight = React.useRef(false);
  const [progress, setProgress] = useStoredState(WORKSHOP_PROGRESS, {
    cleared: 0,
    endless: 0,
  });
  React.useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setMotionPreference(media.matches);
    change();
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  React.useEffect(() => {
    if (view.phase !== 'won') return;
    const cleared =
      view.mode === 'campaign'
        ? Math.max(progress.cleared, view.mission)
        : progress.cleared;
    const endless =
      view.mode === 'endless'
        ? Math.max(progress.endless, view.wave + 1)
        : progress.endless;
    if (cleared !== progress.cleared || endless !== progress.endless)
      setProgress({ cleared, endless });
  }, [progress, setProgress, view.mission, view.mode, view.phase, view.wave]);

  const role = view.role;
  const voice = useVoice(r.session, consent ? view.voice : null, volume);
  const playing = view.phase === 'playing';
  const hasScene = !flat && !fallback;
  const over =
    view.phase === 'won' || view.phase === 'lost' || view.phase === 'abandoned';
  const clock = useClock(
    view.remaining ?? 0,
    r.receivedAt,
    view.paused || over || view.remaining === null,
  );
  const countdown = useClock(
    view.countdown,
    r.receivedAt,
    view.paused || view.phase !== 'countdown',
  );
  const layout = view.layout[active];
  const panel = view.panels?.[active];
  const clue = view.clues?.[active];
  const manual = view.manual?.[active];
  const disabled = pending || view.paused || !playing;
  const lastSent = (to: Role) =>
    view.signals.findLast(
      (item) => item.from === role && item.to === to && item.module === active,
    )?.sign;
  const modulesSolved = view.layout.filter((m) => m.solved).length;
  const audioReady =
    !view.voice ||
    (voice.status === 'live' &&
      !voice.blocked &&
      !voice.muted &&
      !voice.deafened);

  const send = async (packet: Record<string, unknown>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError('');
    try {
      await r.moveOrThrow({
        ...packet,
        id: crypto.randomUUID(),
        round: view.round,
        revision: view.revision,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Action could not be confirmed.',
      );
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  const operateModule = (
    module: number,
    ...[action, index, value]: Parameters<Operate>
  ) => {
    if (!disabled && !inFlight.current) {
      void send({ t: 'panel', module, action, index, value });
    }
  };
  const operate: Operate = (...action) => operateModule(active, ...action);
  const sign = (sign: string, to?: Role) =>
    void send({ t: 'signal', module: active, sign, to });

  if (!role)
    return (
      <p role='status'>Only seated teammates can see the live workshop.</p>
    );
  const channels: Channel[] =
    role === 'mute'
      ? [{ label: 'Signal to Eyes & voice', signs: SIGNS, send: sign }]
      : role === 'blind'
        ? [{ label: 'Acknowledge Eyes & voice', signs: ACK, send: sign }]
        : [
            { label: 'Ask Manual', signs: QUERY, send: (s) => sign(s, 'mute') },
            ...(view.assist
              ? [
                  {
                    label: 'Direct Hands',
                    signs: ASSIST,
                    send: (s: string) => sign(s, 'blind'),
                  },
                ]
              : []),
          ];
  const panelLabels = view.layout.map((item) =>
    role === 'blind' ? 'Panel ' + (item.id + 1) : moduleName(item),
  );
  const eventStatus =
    view.event && view.event.type !== 'touch'
      ? 'Panel ' +
        (view.event.module + 1) +
        ' · ' +
        (view.event.type === 'solved' ? 'Solved' : 'Try again')
      : undefined;
  return (
    <section
      className={
        hasScene ? styles.workshop + ' ' + styles.room : styles.workshop
      }
      data-silhouette={hasScene && role === 'blind'}
      aria-label='Three Monkeys Workshop'
    >
      <header className={styles.hud}>
        <div>
          <p className={styles.station}>
            {stationNames[role]} · {view.assist ? 'Assist' : 'Strict'}
          </p>
          <h1>
            {view.mode === 'campaign'
              ? `Mission ${view.mission}`
              : view.mode === 'endless'
                ? `Case ${view.wave + 1}`
                : view.mode === 'practice'
                  ? 'Training'
                  : 'Custom case'}
          </h1>
        </div>
        <p>
          {modulesSolved}/{view.layout.length} panels
        </p>
        {view.mode !== 'practice' && (
          <p>
            {view.strikes}/{view.strikeLimit} strikes
          </p>
        )}
        {view.remaining !== null && (!hasScene || over) && (
          <time className={styles.clock}>{clockText(clock)}</time>
        )}
        <details className={styles.settings}>
          <summary>Settings</summary>
          {view.voice?.dir === 'receive' && (
            <label>
              Voice volume{' '}
              <input
                type='range'
                min='0'
                max='1'
                step='.05'
                value={volume}
                onChange={(event) => setVolume(Number(event.target.value))}
              />
            </label>
          )}
          <label>
            <input
              type='checkbox'
              checked={flat}
              onChange={(e) => setFlat(e.target.checked)}
            />{' '}
            2D view
          </label>
          <label>
            <input
              type='checkbox'
              checked={reduced || motionPreference}
              disabled={motionPreference}
              onChange={(e) => setReduced(e.target.checked)}
            />{' '}
            Reduced motion
          </label>
        </details>
      </header>

      {fallback && (
        <p className='px-4 pt-2 text-sm' role='status'>
          3D unavailable. The case is open in 2D.
        </p>
      )}
      {view.paused && (
        <p className={styles.notice} role='status'>
          Paused while a teammate reconnects.
        </p>
      )}
      {error && (
        <p className={styles.notice} role='alert'>
          {error}
        </p>
      )}

      {view.voice && !over && (
        <div className={styles.voice}>
          {!consent ? (
            <button onClick={() => setConsent(true)}>
              {view.voice.dir === 'send'
                ? 'Enable microphone'
                : 'Enable incoming voice'}
            </button>
          ) : (
            <>
              <span role='status'>
                {view.voice.dir === 'send' ? 'Microphone' : 'Incoming voice'} ·{' '}
                {voice.status}
              </span>
              {voice.status !== 'live' || voice.blocked ? (
                <button onClick={voice.retry}>
                  {voice.blocked ? 'Play incoming audio' : 'Retry voice'}
                </button>
              ) : null}
              {view.voice.dir === 'send' ? (
                <button aria-pressed={voice.muted} onClick={voice.toggleMute}>
                  {voice.muted ? 'Unmute microphone' : 'Mute microphone'}
                </button>
              ) : (
                <button
                  aria-pressed={voice.deafened}
                  onClick={voice.toggleDeafen}
                >
                  {voice.deafened
                    ? 'Unmute incoming audio'
                    : 'Mute incoming audio'}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {hasScene && (
        <div className={styles.scene}>
          <WorkshopStage
            key={role + '-' + view.round}
            role={role}
            active={active}
            labels={panelLabels}
            layout={view.layout}
            clue={role === 'deaf' && playing ? clue : undefined}
            panels={role === 'blind' && playing ? view.panels : undefined}
            rules={role === 'mute' && playing ? manual : undefined}
            timer={
              role === 'deaf' && view.remaining !== null
                ? clockText(clock)
                : undefined
            }
            locked={disabled}
            signals={view.signals}
            channels={playing ? channels : undefined}
            bookOpen={Boolean(playing && bookOpen)}
            setBookOpen={setBookOpen}
            status={pending ? 'Waiting for confirmation…' : eventStatus}
            maintenance={
              playing && role === 'blind' && view.maintenance
                ? () => void send({ t: 'maintenance' })
                : undefined
            }
            event={view.event}
            phase={view.phase}
            talking={voice.level > 0.1 && !voice.muted}
            reduced={reduced || motionPreference}
            onUnavailable={() => setFallback(true)}
            focus={setActive}
            operate={operateModule}
          />
          {view.phase === 'countdown' && (
            <p className={styles.countdown} aria-live='polite'>
              {Math.max(1, Math.ceil(countdown / 1000))}
            </p>
          )}
        </div>
      )}
      {over ? (
        <div className={styles.workbench}>
          <h2>{view.phase === 'won' ? 'Case stabilized' : 'Shift ended'}</h2>
          <p>
            {view.cause === 'time'
              ? 'Time ran out.'
              : view.cause === 'strikes'
                ? 'Strike limit reached.'
                : view.cause === 'disconnected'
                  ? 'Reconnect time ran out.'
                  : 'Every panel is solved.'}
          </p>
          <p>
            {view.rematch.filter(Boolean).length}/3 ready for the next round
          </p>
          <button
            disabled={view.rematch[r.session?.you ?? -1] || r.busy}
            onClick={r.rematch}
          >
            {view.phase === 'won' &&
            (view.mode === 'endless' ||
              (view.mode === 'campaign' && view.mission < MISSIONS.length))
              ? 'Ready for next case'
              : 'Ready for rematch'}
          </button>
        </div>
      ) : !playing ? (
        <div className={styles.workbench}>
          <h2>{view.phase === 'countdown' ? 'Get ready' : 'Briefing'}</h2>
          {view.phase === 'countdown' ? (
            <p role='status'>
              Case opens in {Math.max(1, Math.ceil(countdown / 1000))}.
            </p>
          ) : (
            <>
              <p>{GUIDE[role]}</p>
              {view.training === 5 ? (
                <p role='status'>Practice exchange complete.</p>
              ) : (
                <div aria-live='polite'>
                  {role === 'deaf' && view.training === 0 && (
                    <p>Practice badge: Moon.</p>
                  )}
                  {role === 'deaf' && view.training === 0 && (
                    <button
                      disabled={pending || view.paused}
                      onClick={() => void send({ t: 'training', step: 0 })}
                    >
                      Ask Manual about Moon
                    </button>
                  )}
                  {role === 'mute' && view.training === 1 && (
                    <p>
                      Eyes & voice asked about Moon. Moon rule: second, then
                      first.
                    </p>
                  )}
                  {role === 'mute' && view.training === 1 && (
                    <button
                      disabled={pending || view.paused}
                      onClick={() => void send({ t: 'training', step: 1 })}
                    >
                      Signal Two, then One
                    </button>
                  )}
                  {role === 'deaf' && view.training === 2 && (
                    <p>
                      Manual signaled Two, then One.{' '}
                      {view.assist
                        ? 'Send the order to Hands.'
                        : 'Say “second, then first” into your microphone.'}
                    </p>
                  )}
                  {role === 'deaf' && view.training === 2 && (
                    <button
                      disabled={pending || view.paused || !audioReady}
                      onClick={() => void send({ t: 'training', step: 2 })}
                    >
                      {view.assist ? 'Send directions' : 'Directions spoken'}
                    </button>
                  )}
                  {role === 'blind' && view.training >= 3 && (
                    <>
                      <p>
                        {view.assist
                          ? 'Directions from Eyes & voice: second, then first.'
                          : 'Follow the directions you heard.'}
                      </p>
                      <div className='flex gap-2'>
                        {[0, 1].map((index) => (
                          <button
                            key={index}
                            disabled={pending || view.paused || !audioReady}
                            onClick={() =>
                              void send({
                                t: 'training',
                                step: view.training,
                                index,
                              })
                            }
                          >
                            Position {index + 1}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  {((role === 'deaf' &&
                    view.training !== 0 &&
                    view.training !== 2) ||
                    (role === 'mute' && view.training !== 1) ||
                    (role === 'blind' && view.training < 3)) && (
                    <p>Waiting for your teammate.</p>
                  )}
                </div>
              )}
              <p>{view.ready.filter(Boolean).length}/3 ready</p>
              <button
                disabled={
                  !audioReady ||
                  view.training !== 5 ||
                  pending ||
                  view.paused ||
                  view.ready[r.session?.you ?? -1]
                }
                onClick={() => void send({ t: 'ready', audioReady })}
              >
                Ready
              </button>
            </>
          )}
        </div>
      ) : !hasScene ? (
        <div className={styles.workbench}>
          {role !== 'mute' && (
            <nav className={styles.tabs} aria-label='Case panels'>
              {view.layout.map((m, i) => (
                <button
                  key={m.id}
                  aria-current={i === active ? 'true' : undefined}
                  onClick={() => setActive(i)}
                >
                  Panel {i + 1}
                  {role !== 'blind' ? ` · ${FAMILIES[m.family]}` : ''}
                  {m.solved ? ' · Solved' : ''}
                </button>
              ))}
            </nav>
          )}
          {layout && (
            <h2>
              Panel {active + 1}
              {role !== 'blind' ? ` · ${FAMILIES[layout.family]}` : ''}
            </h2>
          )}
          {view.maintenanceWarning && (
            <p role='status'>
              Maintenance due. Tell Hands to tap the service button.
            </p>
          )}
          {view.maintenance && role === 'blind' && (
            <button
              disabled={disabled}
              onClick={() => void send({ t: 'maintenance' })}
            >
              Service case
            </button>
          )}
          {panel && (
            <div className={styles.controls}>
              <PanelControls panel={panel} busy={disabled} operate={operate} />
            </div>
          )}
          {clue && (
            <div className={styles.clue}>
              <strong>{clue.badge} badge</strong>
              <ClueDisplay
                key={active}
                clue={clue}
                reduced={reduced || motionPreference}
              />
            </div>
          )}
          {manual && (
            <WorkshopBook
              active={active}
              titles={panelLabels}
              rules={manual}
              open={bookOpen}
              setOpen={setBookOpen}
              turnTo={setActive}
              reduced={reduced || motionPreference}
            />
          )}
          {role === 'mute' && (
            <WorkshopSignals
              title='Signal to Eyes & voice'
              signs={SIGNS}
              last={lastSent('deaf')}
              disabled={disabled}
              send={sign}
            />
          )}
          {role === 'deaf' && (
            <>
              <WorkshopSignals
                title='Ask Manual'
                signs={QUERY}
                last={lastSent('mute')}
                disabled={disabled}
                send={(s) => sign(s, 'mute')}
              />
              {view.assist && (
                <WorkshopSignals
                  title='Send directions to Hands'
                  signs={ASSIST}
                  last={lastSent('blind')}
                  disabled={disabled}
                  send={(s) => sign(s, 'blind')}
                />
              )}
            </>
          )}
          {role === 'blind' && (
            <WorkshopSignals
              title='Acknowledge Eyes & voice'
              signs={ACK}
              last={lastSent('deaf')}
              disabled={disabled}
              send={sign}
            />
          )}
          <div className={styles.radio} role='log' aria-label='Recent signals'>
            {view.signals.slice(-8).map((s) => (
              <p key={s.seq}>
                {stationNames[s.from]} · Panel {s.module + 1} ·{' '}
                <strong>{s.sign}</strong>
              </p>
            ))}
          </div>
          {pending && <p role='status'>Waiting for confirmation…</p>}
          {view.event && view.event.type !== 'touch' && (
            <p role='status'>
              Panel {view.event.module + 1} ·{' '}
              {view.event.type === 'solved' ? 'Solved' : 'Try again'}
            </p>
          )}
        </div>
      ) : null}
      {playing && hasScene && view.maintenanceWarning && (
        <p className={styles.notice} role='status'>
          Maintenance due. Tell Hands to tap the service button.
        </p>
      )}
    </section>
  );
}
