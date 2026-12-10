'use client';

import { Pause, Radio } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';

import styles from './workshop.module.css';

import useStoredState from '@/hooks/useStoredState';

import GameBugReport from '@/features/game-bugs/components/GameBugReport';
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
  EMOTES,
  FAMILIES,
  HAZARD_FAMILIES,
  MISSIONS,
  QUERY,
  SIGNS,
  WORKSHOP_PROGRESS,
} from '@/features/games/monkeys-workshop/shared';
import type { useRoom } from '@/features/rooms/useRoom';

import { type Channel, moduleName, stationNames } from './station-face';
import WorkshopStage from './WorkshopStage';
import { WorkshopBook, WorkshopSignals } from './WorkshopTools';
import type { Palette } from './world-surface';

type Api = ReturnType<typeof useRoom>;
const GUIDE: Record<Role, string> = {
  blind: 'Operate the case using the directions from Eyes & voice.',
  mute: 'Look up the panel in your rulebook and use gestures to share the rule.',
  deaf: 'Watch Manual?s hands, read the panel, and talk Hands through the next move.',
};

const pianoSemitones = [0, 2, 4, 5, 7, 9, 11];

function playPianoNote(context: AudioContext, index: number) {
  const pitch = pianoSemitones[index];
  if (pitch === undefined) return;
  const note = context.createOscillator();
  const envelope = context.createGain();
  const start = context.currentTime;
  note.type = 'triangle';
  note.frequency.value = 261.63 * 2 ** (pitch / 12);
  envelope.gain.setValueAtTime(0.001, start);
  envelope.gain.exponentialRampToValueAtTime(0.08, start + 0.008);
  envelope.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
  note.connect(envelope).connect(context.destination);
  note.start(start);
  note.stop(start + 0.3);
}

function playBeats(context: AudioContext, pattern: string) {
  let start = context.currentTime;
  for (const beat of pattern) {
    const sound = context.createOscillator();
    const volume = context.createGain();
    const length = beat === '-' ? 0.3 : 0.1;
    sound.frequency.value = 520;
    volume.gain.setValueAtTime(0.001, start);
    volume.gain.exponentialRampToValueAtTime(0.08, start + 0.01);
    volume.gain.exponentialRampToValueAtTime(0.001, start + length);
    sound.connect(volume).connect(context.destination);
    sound.start(start);
    sound.stop(start + length);
    start += length + 0.12;
  }
}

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
  live,
  onLeave,
  roomAdmin,
  consent,
  enableVoice,
}: {
  r: Api;
  view: WorkshopView;
  live: boolean;
  onLeave: () => void;
  roomAdmin: React.ReactNode;
  consent: boolean;
  enableVoice: () => void;
}) {
  const [selection, setActive] = React.useState(0);
  const bookSections = view.reference
    ? [...view.layout, ...view.reference.map(({ profile }) => profile)]
    : view.layout;
  const active = Math.min(selection, Math.max(0, bookSections.length - 1));
  const currentModule = Math.min(active, Math.max(0, view.layout.length - 1));
  const [bookOpen, setBookOpen] = React.useState(view.role === 'mute');
  const [volume, setVolume] = useStoredState('monkeys-workshop-volume', 1);
  const [flat, setFlat] = useStoredState('monkeys-workshop-flat', false);
  const [palette, setPalette] = useStoredState<Palette>(
    'monkeys-workshop-palette',
    'standard',
  );
  const [fallback, setFallback] = React.useState(false);
  const [reduced, setReduced] = useStoredState(
    'monkeys-workshop-reduced',
    false,
  );
  const [motionPreference, setMotionPreference] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState('');
  const inFlight = React.useRef(false);
  const pianoAudio = React.useRef<AudioContext | null>(null);
  const lastTone = React.useRef(view.event?.seq);
  React.useEffect(() => {
    if (!view.alarmAudible) return;
    const alarm = () => {
      const audio = pianoAudio.current;
      if (audio)
        void audio
          .resume()
          .then(() => playBeats(audio, '..'))
          .catch(() => {});
    };
    alarm();
    const interval = setInterval(alarm, 1250);
    return () => clearInterval(interval);
  }, [view.alarmAudible]);
  React.useEffect(() => {
    const event = view.event;
    if (!event || event.seq === lastTone.current) return;
    lastTone.current = event.seq;
    const tone = view.panels?.[event.module]?.tone;
    const audio = pianoAudio.current;
    if (tone && audio && view.phase === 'playing')
      void audio
        .resume()
        .then(() => playBeats(audio, tone))
        .catch(() => {});
  }, [view.event, view.panels, view.phase]);
  React.useEffect(
    () => () => {
      void pianoAudio.current?.close().catch(() => {});
      pianoAudio.current = null;
    },
    [],
  );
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
    const cleared =
      view.mode === 'campaign' && view.phase === 'won'
        ? Math.max(progress.cleared, view.mission)
        : progress.cleared;
    const endless =
      view.mode === 'endless'
        ? Math.max(progress.endless, view.wave + Number(view.phase === 'won'))
        : progress.endless;
    if (cleared !== progress.cleared || endless !== progress.endless)
      setProgress({ cleared, endless });
  }, [progress, setProgress, view.mission, view.mode, view.phase, view.wave]);

  const role = view.role;
  const [lead, secondary] = view.calls;
  const audioVolume = view.radioInterrupted ? volume * 0.2 : volume;
  const voice = useVoice(
    r.session,
    consent && lead ? { ...lead, round: view.round } : null,
    audioVolume,
  );
  const otherVoice = useVoice(
    r.session,
    consent && secondary ? { ...secondary, round: view.round } : null,
    audioVolume,
  );
  const links = [voice, otherVoice];
  const speakers =
    role === 'blind'
      ? []
      : view.calls.flatMap((call, index) =>
          call.dir === 'receive' &&
          links[index].status === 'live' &&
          links[index].level > 0.1 &&
          !links[index].deafened
            ? [view.roles[call.peer]]
            : [],
        );
  const preparing = view.phase === 'briefing';
  const ready = view.ready[r.session?.you ?? -1];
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
  const manual =
    view.manual?.[active] ??
    view.reference?.[active - view.layout.length]?.rules;
  const disabled = pending || view.paused || !playing;
  const assistSignals = view.signals.filter(
    ({ startedAt }) => startedAt === undefined,
  );
  const holdingEmote = view.signals.some(
    ({ from, startedAt }) => from === role && startedAt !== undefined,
  );
  const lastSent = (to: Role) =>
    assistSignals.findLast(
      (item) => item.from === role && item.to === to && item.module === active,
    )?.sign;
  const standardModules = view.layout.filter(
    (m) => !HAZARD_FAMILIES.some((kind) => kind === m.family),
  );
  const modulesSolved = standardModules.filter((m) => m.solved).length;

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
      const piano =
        action === 'tap' &&
        view.panels?.[module]?.control === 'piano' &&
        index !== undefined;
      if (
        typeof AudioContext !== 'undefined' &&
        (piano || view.role === 'blind')
      ) {
        try {
          const audio = (pianoAudio.current ??= new AudioContext());
          void audio
            .resume()
            .then(() => {
              if (piano) playPianoNote(audio, index);
            })
            .catch(() => {});
        } catch {
          // Audio is optional, so the key still plays in the case.
        }
      }
      void send({ t: 'panel', module, action, index, value });
    }
  };
  const operate: Operate = (...action) => operateModule(active, ...action);
  const sign = (sign: string, to?: Role) =>
    void send({ t: 'signal', module: active, sign, to });
  const emote = (sign: string | null) =>
    void send({ t: 'emote', module: currentModule, sign });

  if (!role)
    return (
      <p role='status'>Only seated teammates can see the live workshop.</p>
    );
  const assistChannels: Channel[] = !view.assist
    ? []
    : role === 'mute'
      ? [{ label: 'Signal to Eyes & voice', signs: SIGNS, send: sign }]
      : role === 'blind'
        ? [{ label: 'Acknowledge Eyes & voice', signs: ACK, send: sign }]
        : [
            { label: 'Ask Manual', signs: QUERY, send: (s) => sign(s, 'mute') },
            {
              label: 'Direct Hands',
              signs: ASSIST,
              send: (s) => sign(s, 'blind'),
            },
          ];
  const channels: Channel[] = [
    { label: 'Emotes', signs: EMOTES, send: emote },
    ...assistChannels,
  ];
  const panelLabels = bookSections.map((item, index) =>
    index >= view.layout.length
      ? FAMILIES[item.family]
      : role === 'blind'
        ? 'Panel ' + (item.id + 1)
        : moduleName(item),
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
      data-live={live}
      data-immersive={live && hasScene}
      data-playing={playing}
      aria-label='Three Monkeys Workshop'
    >
      <header className={styles.hud}>
        <div>
          <p className={playing && hasScene ? 'sr-only' : styles.station}>
            {stationNames[role]} · {view.assist ? 'Assist' : 'Strict'}
          </p>
          <h1 className={live && hasScene ? 'sr-only' : undefined}>
            {view.mode === 'campaign'
              ? `Mission ${view.mission}`
              : view.mode === 'endless'
                ? `Case ${view.wave + 1}`
                : view.mode === 'practice'
                  ? 'Training'
                  : 'Custom case'}
          </h1>
        </div>
        <p className={live && hasScene ? 'sr-only' : undefined}>
          {modulesSolved}/{standardModules.length} panels
        </p>
        {view.mode !== 'practice' && view.strikes !== null && (
          <p className={live && hasScene ? 'sr-only' : undefined}>
            {view.strikes}/{view.strikeLimit} strikes
          </p>
        )}
        {view.remaining !== null && (!hasScene || over) && (
          <time className={styles.clock}>{clockText(clock)}</time>
        )}
        <details className={styles.settings + ' ' + styles.menu}>
          <summary aria-label={live ? 'Pause menu' : undefined}>
            {live ? <Pause size={18} aria-hidden='true' /> : 'Settings'}
          </summary>
          <div>
            {view.calls.some((call) => call.dir === 'receive') && (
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
            {role !== 'blind' && (
              <label>
                Color display{' '}
                <select
                  value={palette}
                  onChange={(event) =>
                    setPalette(event.target.value as Palette)
                  }
                >
                  <option value='standard'>Standard</option>
                  <option value='red-green'>Red-green</option>
                  <option value='blue-yellow'>Blue-yellow</option>
                </select>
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
            {live && <GameBugReport game='monkeys' inline />}
            {roomAdmin}
            {live && (
              <details className={styles.exit}>
                <summary>Leave round</summary>
                <p>Leaving ends this round.</p>
                <button type='button' onClick={onLeave} disabled={r.busy}>
                  Confirm leave
                </button>
              </details>
            )}
            {live && !playing && <Link href='/games'>Back to games</Link>}
          </div>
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

      {!!view.calls.length && playing && (
        <div className={styles.voice}>
          {!consent ? (
            <button type='button' onClick={enableVoice}>
              {view.calls.some((call) => call.dir === 'send')
                ? 'Enable microphone'
                : 'Enable incoming voice'}
            </button>
          ) : (
            <details className={styles.voiceMenu}>
              <summary aria-label='Voice controls'>
                <Radio size={18} aria-hidden='true' />
              </summary>
              <div>
                {view.calls.map((call, i) => {
                  const link = links[i];
                  const sends = call.dir === 'send';
                  const name = stationNames[view.roles[call.peer]];
                  const quiet = sends ? link.muted : link.deafened;
                  return (
                    <div
                      key={call.peer}
                      className='flex flex-wrap items-center gap-2'
                    >
                      <span role='status'>
                        {sends ? 'To ' : 'From '}
                        {name} · {link.status}
                      </span>
                      <button
                        type='button'
                        aria-label={(quiet ? 'Unmute ' : 'Mute ') + name}
                        aria-pressed={quiet}
                        onClick={sends ? link.toggleMute : link.toggleDeafen}
                      >
                        {quiet ? 'Unmute' : 'Mute'}
                      </button>
                      {link.status !== 'live' || link.blocked ? (
                        <button
                          type='button'
                          aria-label={'Reconnect voice with ' + name}
                          onClick={link.retry}
                        >
                          {link.blocked ? 'Play audio' : 'Retry'}
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </details>
          )}
        </div>
      )}

      {hasScene && !preparing && (
        <div className={styles.scene}>
          <WorkshopStage
            key={role + '-' + view.round}
            role={role}
            active={active}
            cabin={view.cabin}
            labels={panelLabels}
            layout={view.layout}
            bookSections={bookSections}
            clue={role === 'deaf' && playing ? clue : undefined}
            clues={role === 'deaf' && playing ? view.clues : undefined}
            observed={role === 'deaf' && playing ? view.observed : undefined}
            panels={role === 'blind' && playing ? view.panels : undefined}
            rules={role === 'mute' && playing ? manual : undefined}
            timer={
              role === 'deaf' && view.remaining !== null
                ? clockText(clock) +
                  (view.strikes !== null && view.strikeLimit !== null
                    ? ` · ${Math.max(0, view.strikeLimit - view.strikes)} HP`
                    : '')
                : undefined
            }
            locked={disabled}
            signals={view.signals}
            channels={playing ? channels : undefined}
            lowerEmote={holdingEmote ? () => emote(null) : undefined}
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
            talking={false}
            speakers={speakers}
            powerInterrupted={view.powerInterrupted}
            palette={role === 'blind' ? undefined : palette}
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
                : view.cause === 'hazard'
                  ? 'A CHAOS module crossed its limit.'
                  : view.cause === 'disconnected'
                    ? 'Reconnect time ran out.'
                    : 'All standard panels are solved.'}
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
          {preparing ? (
            <>
              <p>{GUIDE[role]}</p>
              <p role='status'>{view.ready.filter(Boolean).length}/3 ready</p>
              <button
                disabled={ready || pending || view.paused}
                onClick={() => void send({ t: 'ready' })}
              >
                {ready ? 'Waiting for teammates?' : 'I?m ready'}
              </button>
            </>
          ) : (
            <p role='status'>
              Case opens in {Math.max(1, Math.ceil(countdown / 1000))}.
            </p>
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
              {clue.badge && <strong>{clue.badge} badge</strong>}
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
          <WorkshopSignals
            title='Emotes'
            signs={EMOTES}
            disabled={disabled}
            send={emote}
          />
          {holdingEmote && (
            <button
              type='button'
              disabled={disabled}
              onClick={() => emote(null)}
            >
              Lower hands
            </button>
          )}
          {view.assist &&
            (role === 'deaf' ? (
              <>
                <WorkshopSignals
                  title='Ask Manual'
                  signs={QUERY}
                  last={lastSent('mute')}
                  disabled={disabled}
                  send={(s) => sign(s, 'mute')}
                />
                <WorkshopSignals
                  title='Direct Hands'
                  signs={ASSIST}
                  last={lastSent('blind')}
                  disabled={disabled}
                  send={(s) => sign(s, 'blind')}
                />
              </>
            ) : (
              <WorkshopSignals
                title={
                  role === 'mute'
                    ? 'Signal to Eyes & voice'
                    : 'Acknowledge Eyes & voice'
                }
                signs={role === 'mute' ? SIGNS : ACK}
                last={lastSent('deaf')}
                disabled={disabled}
                send={sign}
              />
            ))}
          {view.assist && (
            <div
              className={styles.radio}
              role='log'
              aria-label='Recent signals'
            >
              {assistSignals.slice(-8).map((s) => (
                <p key={s.seq}>
                  {stationNames[s.from]} · Panel {s.module + 1} ·{' '}
                  <strong>{s.sign}</strong>
                </p>
              ))}
            </div>
          )}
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
