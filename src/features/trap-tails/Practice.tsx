'use client';

import {
  ArrowLeft,
  Camera,
  PackageOpen,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import styles from './stage.module.css';

import ConfirmDialog from '@/components/ConfirmDialog';

import useSfx from '@/features/games/components/sekata/useSfx';
import { shouldIgnoreGameKey } from '@/features/games/components/snake/controls';

import {
  type Course,
  type CourseId,
  courses,
  type StationId,
  workshopStations,
} from './content';
import { copy } from './copy';
import { getPads, idlePad, moveInput, readPad } from './gamepad';
import {
  blastRadius,
  galleryStarts,
  type ItemId,
  itemIds,
  ITEMS,
  trapGallery,
  trapSample,
} from './items';
import { newRun, STEP, stepRun, touchesCoin } from './movement';
import type { OnlineMatch } from './net/online-match';
import { itemCopy, partyCopy } from './party-copy';
import type { makeRenderer } from './render';
import Sprite from './Sprite';

type Ready = 'loading' | 'ready' | 'unavailable' | 'contextLost';
type Outcome = 'won' | 'dead' | null;
const stations = Object.keys(workshopStations) as StationId[];
type PracticeCourse = CourseId | 'gallery';
const stationCopy: Record<StationId, string> = {
  home: 'Game modes',
  online: 'Online Party',
  local: partyCopy.name,
  inventory: copy.inventory,
  cannery: copy.cannery,
  barrel: copy.barrel,
  gallery: copy.gallery,
};
const aliases: Record<string, 'left' | 'right' | 'jump' | 'sprint'> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'jump',
  Space: 'jump',
  KeyW: 'jump',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
};

export default function Practice({
  onParty,
  onOnline,
  lobby,
  onBack,
  initialCourse = 'workshop',
}: {
  onParty: () => void;
  onOnline: () => void;
  lobby?: OnlineMatch;
  onBack?: () => void;
  initialCourse?: PracticeCourse;
}) {
  const router = useRouter();
  const sfx = useSfx('trap-tails-muted');
  const play = useRef(sfx.play);
  useEffect(() => {
    play.current = sfx.play;
  }, [sfx.play]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fieldRef = useRef<HTMLElement>(null);
  const inventory = useRef<HTMLDialogElement>(null);
  const [station, setStation] = useState<StationId | null>(null);
  const [status, setStatus] = useState<Ready>('loading');
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [hasCoin, setHasCoin] = useState(false);
  const [courseId, setCourseId] = useState<PracticeCourse>(initialCourse);
  const [sample, setSample] = useState<ItemId | null>(null);
  const [floor, setFloor] = useState(0);
  const [fixed, setFixed] = useState(false);
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const controls = useRef({
    courseId,
    floor,
    fixed,
    paused,
    leaving,
    revision: 0,
    sample: null as Course | null,
  });

  const changeCourse = useCallback((next: PracticeCourse) => {
    controls.current.courseId = next;
    controls.current.sample = null;
    controls.current.floor = 0;
    controls.current.revision++;
    setCourseId(next);
    setSample(null);
    setFloor(0);
    setOutcome(null);
    setHasCoin(false);
  }, []);

  const activateStation = useCallback(
    (id: StationId) => {
      if (id === 'home') (onBack ?? onParty)();
      else if (id === 'online') onOnline();
      else if (id === 'local') onParty();
      else if (id === 'inventory') {
        const dialog = inventory.current;
        if (dialog && !dialog.open) dialog.showModal();
      } else if (lobby && (id === 'cannery' || id === 'barrel')) {
        lobby.vote(id);
      } else if (!lobby) changeCourse(id);
    },
    [changeCourse, lobby, onBack, onOnline, onParty],
  );

  function changeFloor(next: number) {
    controls.current.floor = next;
    controls.current.revision++;
    setFloor(next);
    setOutcome(null);
    setHasCoin(false);
  }

  function sampleTrap(item: ItemId) {
    controls.current.sample = trapSample(item);
    controls.current.revision++;
    setSample(item);
    setOutcome(null);
    setHasCoin(false);
    inventory.current?.close();
    fieldRef.current?.focus({ preventScroll: true });
  }

  function reset() {
    controls.current.revision++;
    controls.current.paused = false;
    setOutcome(null);
    setHasCoin(false);
    setPaused(false);
    fieldRef.current?.focus({ preventScroll: true });
  }

  function togglePause(next: boolean) {
    controls.current.paused = next;
    setPaused(next);
    if (!next) fieldRef.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    const canvas = canvasRef.current!;
    const controller = new AbortController();
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let renderer: Awaited<ReturnType<typeof makeRenderer>>;
    let animation = 0;
    const keys = new Set<string>();
    let jumpPressed = false;
    let revision = -1;
    let course: Course = courses.workshop;
    const lobbyStart = lobby
      ? { ...course.start, x: course.start.x + lobby.session.seat * 0.73 }
      : undefined;
    let previous = newRun(course, lobbyStart);
    let current = previous;
    const lobbyRunner = previous.player;
    let last = 0;
    let accumulator = 0;
    let collected: Record<string, number> = {};
    let previousPad = idlePad;
    let nearby: StationId | null = null;

    const clearInput = () => {
      keys.clear();
      jumpPressed = false;
      last = 0;
    };
    const has = (action: (typeof aliases)[string]) =>
      [...keys].some((code) => aliases[code] === action);
    const down = (e: KeyboardEvent) => {
      if (
        controls.current.leaving ||
        inventory.current?.open ||
        shouldIgnoreGameKey(e) ||
        (e.target instanceof Element && e.target.closest('dialog[open]')) ||
        !renderer
      )
        return;
      if (
        e.code === 'KeyE' &&
        !e.repeat &&
        nearby &&
        !controls.current.paused
      ) {
        e.preventDefault();
        activateStation(nearby);
        return;
      }
      if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) {
        e.preventDefault();
        clearInput();
        togglePause(!controls.current.paused);
        return;
      }
      if (!e.repeat && e.code === 'KeyR') {
        e.preventDefault();
        clearInput();
        reset();
        return;
      }
      if (controls.current.paused || !aliases[e.code]) return;
      e.preventDefault();
      if (aliases[e.code] === 'jump' && !e.repeat && !has('jump')) {
        jumpPressed = true;
        if (current.player.ground) play.current('tap');
      }
      keys.add(e.code);
    };
    const up = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };

    const loop = (now: number) => {
      const state = controls.current;
      const pad = readPad(
        getPads().find(
          (device) => device?.connected && device.mapping === 'standard',
        ),
      );
      if (inventory.current?.open) {
        if (pad.back && !previousPad.back) inventory.current?.close();
      } else if (!state.leaving) {
        if (pad.alternate && !previousPad.alternate && nearby && !state.paused)
          activateStation(nearby);
        if (pad.pause && !previousPad.pause) togglePause(!state.paused);
        if (pad.back && !previousPad.back) reset();
        if (pad.jump && !previousPad.jump && !state.paused) jumpPressed = true;
      }
      previousPad = pad;
      const dt = last ? Math.min((now - last) / 1000, STEP * 5) : 0;
      last = now;

      if (revision !== state.revision) {
        revision = state.revision;
        course =
          state.sample ??
          (state.courseId === 'gallery'
            ? trapGallery
            : courses[state.courseId]);
        previous = newRun(
          course,
          state.sample
            ? undefined
            : (lobbyStart ??
                (state.courseId === 'gallery'
                  ? galleryStarts[state.floor]
                  : undefined)),
        );
        current = previous;
        collected = {};
        accumulator = 0;
      }

      if (state.paused || state.leaving || inventory.current?.open) {
        clearInput();
      } else {
        accumulator += dt;
        while (accumulator + 1e-9 >= STEP) {
          previous = current;
          current = stepRun(
            course,
            previous,
            moveInput(
              has('left'),
              has('right'),
              has('sprint'),
              has('jump'),
              jumpPressed,
              pad,
            ),
          );
          if (
            current.player.pose !== 'dead' &&
            previous.player.pose !== 'finish'
          ) {
            for (const coin of current.layout.gadgets) {
              if (
                coin.kind === 'coin' &&
                collected[coin.id] === undefined &&
                touchesCoin(previous.player, current.player, coin)
              ) {
                collected[coin.id] = 0;
                setHasCoin(true);
                play.current('ok');
              }
            }
          }
          jumpPressed = false;
          accumulator = Math.max(0, accumulator - STEP);
          if (current.player.pose !== previous.player.pose) {
            if (current.player.pose === 'dead') {
              setOutcome('dead');
              play.current('bad');
            }
            if (current.player.pose === 'finish') {
              setOutcome('won');
              play.current('win');
            }
          }
        }
      }

      const runner = current.player;
      const nextStation =
        course === courses.workshop &&
        runner.pose !== 'dead' &&
        runner.pose !== 'finish'
          ? (stations.find((id) => {
              if (lobby && id === 'gallery') return false;
              const target = workshopStations[id];
              return (
                Math.abs(runner.x - target.x) < 1 &&
                Math.abs(runner.y + 0.65 - target.y) < 1.1
              );
            }) ?? null)
          : null;
      if (nextStation !== nearby) {
        nearby = nextStation;
        setStation(nextStation);
      }
      if (canvas.dataset.pose !== current.player.pose)
        canvas.dataset.pose = current.player.pose;
      const peers = lobby?.displayLobby(now).map(({ player, seat }) => {
        const remote = { ...lobbyRunner, ...player };
        return { player: remote, before: remote, seat };
      });
      if (lobby) {
        lobby.sendLobbyPose(runner, now);
        canvas.dataset.roomRunners = String(1 + (peers?.length ?? 0));
      }
      renderer?.draw(
        course,
        previous,
        current,
        accumulator / STEP,
        dt,
        state.fixed,
        motion.matches,
        {
          collected,
          runners: lobby
            ? [
                {
                  player: runner,
                  before: previous.player,
                  seat: lobby.session.seat,
                },
                ...(peers ?? []),
              ]
            : undefined,
        },
      );
      animation = requestAnimationFrame(loop);
    };

    const loseContext = (event: Event) => {
      event.preventDefault();
      cancelAnimationFrame(animation);
      setStatus('contextLost');
    };
    canvas.addEventListener('webglcontextlost', loseContext);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clearInput);
    document.addEventListener('visibilitychange', clearInput);

    void import('./render')
      .then(({ makeRenderer }) => makeRenderer(canvas, controller.signal))
      .then((next) => {
        if (controller.signal.aborted) {
          next?.dispose();
          return;
        }
        renderer = next;
        setStatus('ready');
        animation = requestAnimationFrame(loop);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus('unavailable');
      });

    return () => {
      controller.abort();
      cancelAnimationFrame(animation);
      canvas.removeEventListener('webglcontextlost', loseContext);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clearInput);
      document.removeEventListener('visibilitychange', clearInput);
      renderer?.dispose();
    };
  }, [activateStation, loadAttempt, lobby]);

  const error = status === 'unavailable' || status === 'contextLost';
  const wideLabel = fixed ? copy.cameraFollow : copy.camera;
  return (
    <div className={styles.frame}>
      <section
        className={styles.stage}
        ref={fieldRef}
        tabIndex={-1}
        aria-label={copy.stage}
      >
        <canvas ref={canvasRef} key={loadAttempt} aria-hidden='true' />
        <header className={styles.header}>
          <div className={styles.masthead}>
            <p>
              {lobby
                ? `Room ${lobby.session.code}`
                : sample
                  ? `Trap Lab · ${itemCopy[sample][0]}`
                  : copy[courseId]}
            </p>
            <h1>{copy.title}</h1>
          </div>
          <div className={styles.tools}>
            {courseId !== 'workshop' && (
              <button
                type='button'
                aria-label={copy.inventory}
                title={copy.inventory}
                onClick={() => activateStation('inventory')}
              >
                <PackageOpen size={17} aria-hidden='true' />
              </button>
            )}
            <button
              type='button'
              aria-label={sfx.muted ? copy.unmute : copy.mute}
              title={sfx.muted ? copy.unmute : copy.mute}
              onClick={sfx.toggle}
            >
              {sfx.muted ? (
                <VolumeX aria-hidden='true' size={17} />
              ) : (
                <Volume2 aria-hidden='true' size={17} />
              )}
            </button>
            <button
              type='button'
              disabled={status !== 'ready'}
              aria-label={paused ? copy.resume : copy.pause}
              title={paused ? copy.resume : copy.pause}
              onClick={() => togglePause(!paused)}
            >
              {paused ? (
                <Play aria-hidden='true' size={17} />
              ) : (
                <Pause aria-hidden='true' size={17} />
              )}
            </button>
            <button
              type='button'
              disabled={status !== 'ready'}
              aria-label={copy.reset}
              title={copy.reset}
              onClick={reset}
            >
              <RotateCcw aria-hidden='true' size={17} />
            </button>
            {(courseId !== 'workshop' || status !== 'ready') && (
              <button
                type='button'
                aria-label={onBack ? 'Game modes' : copy.back}
                title={onBack ? 'Game modes' : copy.back}
                onClick={() => {
                  if (lobby) {
                    onParty();
                    return;
                  }
                  if (onBack) {
                    onBack();
                    return;
                  }
                  controls.current.leaving = true;
                  setLeaving(true);
                }}
              >
                <ArrowLeft aria-hidden='true' size={19} />
              </button>
            )}
          </div>
        </header>

        <div className={styles.status} role='status'>
          {status === 'loading' && <span>{copy.loading}</span>}
          {error && (
            <div className={styles.notice}>
              <p>{copy[status]}</p>
              <button
                type='button'
                onClick={() => {
                  setStatus('loading');
                  reset();
                  setLoadAttempt((value) => value + 1);
                }}
              >
                {copy.recover}
              </button>
            </div>
          )}
          {status === 'ready' && (paused || outcome) && (
            <div className={styles.notice}>
              <p>{paused ? copy.paused : copy[outcome!]}</p>
              <button
                type='button'
                onClick={paused ? () => togglePause(false) : reset}
              >
                {paused ? copy.resume : copy.reset}
              </button>
            </div>
          )}
        </div>

        {station && status === 'ready' && !paused && (
          <div className={styles.station}>
            <button type='button' onClick={() => activateStation(station)}>
              {stationCopy[station]} <kbd>E / X</kbd>
            </button>
          </div>
        )}
        <dialog
          ref={inventory}
          className={styles.inventory}
          aria-label={copy.inventory}
        >
          <header>
            <h2>{copy.inventory}</h2>
            <button type='button' onClick={() => inventory.current?.close()}>
              {copy.closeInventory}
            </button>
          </header>
          <ul>
            {itemIds.map((id) => (
              <li key={id}>
                <Sprite name={ITEMS[id].art} />
                <div>
                  <strong>{itemCopy[id][0]}</strong>
                  <p>{itemCopy[id][1]}</p>
                </div>
                {!lobby && !blastRadius(id) && (
                  <button
                    type='button'
                    aria-label={`Try ${itemCopy[id][0]}`}
                    onClick={() => sampleTrap(id)}
                  >
                    Try
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!lobby && (
            <button
              type='button'
              onClick={() => {
                inventory.current?.close();
                changeCourse('gallery');
              }}
            >
              {copy.gallery}
            </button>
          )}
        </dialog>
        <footer className={styles.footer}>
          <div className={styles.options}>
            {!lobby && courseId !== 'workshop' && (
              <button type='button' onClick={() => changeCourse('workshop')}>
                {copy.workshop}
              </button>
            )}
            {courseId === 'gallery' &&
              !sample &&
              galleryStarts.map((_, i) => (
                <button
                  key={i}
                  type='button'
                  aria-pressed={floor === i}
                  onClick={() => changeFloor(i)}
                >
                  Floor {i + 1}
                </button>
              ))}
            {sample && (
              <button type='button' onClick={() => changeCourse('gallery')}>
                {copy.gallery}
              </button>
            )}
            {hasCoin && (
              <span className={styles.keys} role='status'>
                {copy.leafCollected}
              </span>
            )}
            <button
              type='button'
              title={wideLabel}
              aria-label={copy.camera}
              aria-pressed={fixed}
              onClick={() => {
                controls.current.fixed = !fixed;
                setFixed(!fixed);
              }}
            >
              <Camera size={17} aria-hidden='true' />
            </button>
          </div>
          <div className={styles.keys} aria-label={copy.controls}>
            <span>
              <kbd>←</kbd> <kbd>→</kbd> {copy.movement}
            </span>
            <span>
              <kbd>Space</kbd> {copy.jump}
            </span>
            <span>
              <kbd>Shift</kbd> {copy.sprint}
            </span>
          </div>
        </footer>
      </section>
      {leaving && (
        <ConfirmDialog
          title={copy.leaveTitle}
          message={copy.leaveMessage}
          confirmLabel={copy.leave}
          cancelLabel={copy.stay}
          onConfirm={() => router.push('/games')}
          onCancel={() => {
            controls.current.leaving = false;
            setLeaving(false);
          }}
        />
      )}
    </div>
  );
}
