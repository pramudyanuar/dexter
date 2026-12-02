'use client';

import { useEffect, useRef, useState } from 'react';

import style from './party.module.css';
import stage from './stage.module.css';

import { shouldIgnoreGameKey } from '@/features/games/components/snake/controls';

import { viewportToWorld, wideFrame, worldToViewport } from './camera';
import {
  type ArenaId,
  arenaIds,
  type Course,
  courseAt,
  courses,
  DEFAULT_BOUNDS,
} from './content';
import { copy } from './copy';
import {
  blankDraft,
  type Draft,
  editPiece,
  moveMarker,
  readDraft,
} from './free-play';
import { getPads, idlePad, moveInput, readPad } from './gamepad';
import {
  itemFootprints,
  type ItemId,
  itemIds,
  ITEMS,
  type Position,
  previewPlacement,
  startPositions,
  trapVisualTransform,
} from './items';
import {
  type Direction,
  type Point,
  PORTAL_DISTANCE,
  portalDistances,
} from './mechanisms';
import { newRun, startCrumbles, STEP, stepRun } from './movement';
import { errorCopy, itemCopy } from './party-copy';
import type { makeRenderer } from './render';
import Sprite from './Sprite';

const DRAFT_KEY = 'trap-tails-free-play-v1';
const initialPosition: Position = { x: 6, y: 6, turn: 0 };
const keyboard = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  jump: ['ArrowUp', 'KeyW', 'Space'],
  sprint: ['ShiftLeft', 'ShiftRight'],
};
const couchKeys = [
  {
    left: ['KeyA'],
    right: ['KeyD'],
    jump: ['KeyW', 'Space'],
    sprint: ['ShiftLeft'],
  },
  {
    left: ['ArrowLeft'],
    right: ['ArrowRight'],
    jump: ['ArrowUp'],
    sprint: ['ShiftRight'],
  },
  { left: ['KeyJ'], right: ['KeyL'], jump: ['KeyI'], sprint: ['KeyU'] },
  {
    left: ['Numpad4'],
    right: ['Numpad6'],
    jump: ['Numpad8'],
    sprint: ['Numpad5'],
  },
];
const raceControls = (seats: number) =>
  seats === 1 ? [keyboard] : couchKeys.slice(0, seats);
const raceStart = (course: Course, seats: number) =>
  startPositions(course, seats).map((start) => newRun(course, start));
type TrialResult = { pose: 'finish' | 'dead'; tick: number };
const formatTime = (ticks: number) => `${(ticks * STEP).toFixed(2)} s`;
const bestKey = (arena: ArenaId) => `trap-tails-trial-v1-${arena}`;

function bestTime(arena: ArenaId) {
  try {
    const saved = Number(localStorage.getItem(bestKey(arena)));
    return Number.isSafeInteger(saved) && saved > 0 ? saved : null;
  } catch {
    return null;
  }
}

export default function CourseSession({
  mode,
  onBack,
}: {
  mode: 'editor' | 'challenge';
  onBack: () => void;
}) {
  const editor = mode === 'editor';
  const [arena, setArena] = useState<ArenaId>('orchard');
  const [draft, setDraft] = useState(() => blankDraft('orchard'));
  const [past, setPast] = useState<Draft[]>([]);
  const [future, setFuture] = useState<Draft[]>([]);
  const [tool, setTool] = useState<ItemId | 'start' | 'finish'>('plank');
  const [position, setPosition] = useState(initialPosition);
  const [running, setRunning] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [renderAttempt, retryRenderer] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [time, setTime] = useState(0);
  const [seats, setSeats] = useState(1);
  const [best, setBest] = useState<number | null>(null);
  const [results, setResults] = useState<(TrialResult | null)[]>([]);
  const [notice, setNotice] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const course: Course = editor
    ? draft.course
    : arena === 'orchard'
      ? courses.course
      : courses[arena];
  const editing = editor && !running;
  const frame = wideFrame(course.bounds);
  const preview =
    editing && tool !== 'start' && tool !== 'finish'
      ? previewPlacement(draft.board, tool, position, draft.base, draft.course)
      : null;
  const screen = worldToViewport(preview?.point ?? position, frame);
  const portalPartner =
    preview && tool === 'portal'
      ? itemFootprints(tool, preview.point)[1]
      : null;
  const partnerScreen =
    portalPartner &&
    worldToViewport(
      {
        x: portalPartner.x + portalPartner.w / 2,
        y: portalPartner.y + portalPartner.h / 2,
      },
      frame,
    );
  const live = useRef({ course, attempt, running, editor, arena, seats });

  useEffect(() => {
    live.current = { course, attempt, running, editor, arena, seats };
  }, [course, attempt, running, editor, arena, seats]);

  useEffect(() => {
    const surface = canvas.current!;
    const abort = new AbortController();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const keys = new Set<string>();
    let renderer: Awaited<ReturnType<typeof makeRenderer>>;
    let animation = 0;
    let active = live.current;
    let current = raceStart(active.course, active.seats);
    let previous = current;
    let controls = raceControls(active.seats);
    let results: (TrialResult | null)[] = current.map(() => null);
    let last = 0;
    let lag = 0;
    const jumps = new Set<number>();
    let previousPads = current.map(() => idlePad);
    const has = (codes: string[]) => codes.some((code) => keys.has(code));
    const clear = () => {
      keys.clear();
      jumps.clear();
      last = 0;
      lag = 0;
    };
    const down = (event: KeyboardEvent) => {
      if (!live.current.running || shouldIgnoreGameKey(event)) return;
      const i = controls.findIndex((keys) =>
        Object.values(keys).some((group) => group.includes(event.code)),
      );
      if (i < 0) return;
      event.preventDefault();
      if (
        !event.repeat &&
        controls[i].jump.includes(event.code) &&
        !has(controls[i].jump)
      )
        jumps.add(i);
      keys.add(event.code);
    };
    const up = (event: KeyboardEvent) => keys.delete(event.code);
    const contextLost = (event: Event) => {
      event.preventDefault();
      cancelAnimationFrame(animation);
      setStatus('error');
    };
    const loop = (now: number) => {
      const next = live.current;
      if (
        active.course !== next.course ||
        active.attempt !== next.attempt ||
        active.running !== next.running ||
        active.seats !== next.seats
      ) {
        current = previous = raceStart(next.course, next.seats);
        controls = raceControls(next.seats);
        results = current.map(() => null);
        clear();
      }
      active = next;
      const delta = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      const devices = Array.from(getPads()).filter(
        (pad) => pad?.connected && pad.mapping === 'standard',
      );
      const pads = current.map((_, i) => readPad(devices[i]));
      pads.forEach((pad, i) => {
        if (pad.jump && !previousPads[i]?.jump) jumps.add(i);
      });
      previousPads = pads;
      if (active.running && !document.hidden && results.includes(null)) {
        lag += delta;
        while (lag >= STEP) {
          previous = current;
          const tick = previous[0].tick + 1;
          const layout = previous[0].layout;
          const step = courseAt(
            active.course,
            tick,
            layout.bolts,
            startCrumbles(
              layout,
              previous.map(({ player }) => player),
              tick - 1,
            ),
          );
          current = previous.map((runner, i) => {
            const keys = controls[i];
            return stepRun(
              active.course,
              runner,
              moveInput(
                has(keys.left),
                has(keys.right),
                has(keys.sprint),
                has(keys.jump),
                jumps.has(i),
                pads[i],
              ),
              step,
            );
          });
          jumps.clear();
          lag -= STEP;
          const finished = current.map(({ player }, i): TrialResult | null => {
            const pose = player.pose;
            return (
              results[i] ??
              (pose === 'finish' || pose === 'dead' ? { pose, tick } : null)
            );
          });
          if (finished.some((result, i) => result !== results[i])) {
            results = finished;
            setResults([...results]);
          }
          if (!results.includes(null)) {
            previous = current;
            setTime(tick);
            if (
              !active.editor &&
              active.seats === 1 &&
              results[0]?.pose === 'finish'
            ) {
              const ticks = results[0].tick;
              const saved = bestTime(active.arena);
              const record = Math.min(saved ?? ticks, ticks);
              setBest((old) => Math.min(old ?? record, record));
              try {
                localStorage.setItem(bestKey(active.arena), String(record));
              } catch {
                /* The run still counts for this session. */
              }
            }
            lag = 0;
            break;
          }
          if (tick % 6 === 0) setTime(tick);
        }
      }
      renderer?.draw(
        active.course,
        previous[0],
        current[0],
        active.running ? lag / STEP : 1,
        delta,
        !active.running,
        reduced.matches,
        active.running && active.seats > 1
          ? {
              runners: current.map(({ player }, seat) => ({
                seat,
                player,
                before: previous[seat].player,
              })),
            }
          : undefined,
      );
      animation = requestAnimationFrame(loop);
    };

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    surface.addEventListener('webglcontextlost', contextLost);
    void import('./render')
      .then(({ makeRenderer }) => makeRenderer(surface, abort.signal))
      .then((ready) => {
        if (!ready) return;
        if (abort.signal.aborted) {
          ready.dispose();
          return;
        }
        renderer = ready;
        setStatus('ready');
        animation = requestAnimationFrame(loop);
      })
      .catch(() => {
        if (!abort.signal.aborted) setStatus('error');
      });
    return () => {
      abort.abort();
      cancelAnimationFrame(animation);
      surface.removeEventListener('webglcontextlost', contextLost);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
      renderer?.dispose();
    };
  }, [renderAttempt]);

  function run(next: boolean) {
    setTime(0);
    setResults([]);
    setAttempt((n) => n + 1);
    setRunning(next);
    if (next) field.current?.focus({ preventScroll: true });
  }

  function change(next: Draft) {
    setPast([...past.slice(-39), draft]);
    setFuture([]);
    setDraft(next);
    setNotice('');
  }

  function place(point: Point) {
    const next =
      tool === 'start' || tool === 'finish'
        ? moveMarker(draft, tool, point)
        : editPiece(draft, tool, { ...position, ...point });
    if (next) change(next);
    else setNotice('Choose a clear, valid location.');
  }

  const angles: readonly Direction[] =
    tool === 'start' || tool === 'finish' ? [] : ITEMS[tool].turns;
  const opposite = ((position.turn + 2) % 4) as Direction;
  const canFlip = angles.includes(opposite);

  function turn(flip: boolean) {
    if (flip ? !canFlip : angles.length < 2) return;
    setPosition({
      ...position,
      turn: flip
        ? opposite
        : angles[(angles.indexOf(position.turn) + 1) % angles.length],
    });
  }

  return (
    <section
      className={`${style.party} ${style.courseSession}`}
      aria-label={editor ? 'Free Play Editor' : 'Challenge Time Trials'}
    >
      <header className={style.sessionHeader}>
        <div>
          <button type='button' onClick={onBack}>
            Game modes
          </button>
          <h1>{editor ? 'Free Play Editor' : 'Challenge Time Trials'}</h1>
        </div>
        <label>
          Arena{' '}
          <select
            aria-label='Arena'
            value={editor ? draft.map.arena : arena}
            onChange={(event) => {
              const next = event.target.value as ArenaId;
              if (editor) change(blankDraft(next));
              else {
                setArena(next);
                setBest(bestTime(next));
              }
              run(false);
            }}
          >
            {arenaIds.map((id) => (
              <option key={id} value={id}>
                {copy[id]}
              </option>
            ))}
          </select>
        </label>
      </header>
      <div className={style.sessionBody}>
        <div>
          <div
            ref={field}
            tabIndex={0}
            role='group'
            className={`${stage.stage} ${style.sessionField}`}
            aria-label={editing ? 'Place pieces on the arena' : 'Race arena'}
            onKeyDown={(event) => {
              if (
                !editing ||
                status !== 'ready' ||
                event.target !== field.current ||
                shouldIgnoreGameKey(event.nativeEvent)
              )
                return;
              const dx =
                Number(event.code === 'ArrowRight') -
                Number(event.code === 'ArrowLeft');
              const dy =
                Number(event.code === 'ArrowUp') -
                Number(event.code === 'ArrowDown');
              if (dx || dy) {
                event.preventDefault();
                const { width, height } = course.bounds ?? DEFAULT_BOUNDS;
                setPosition((current) => ({
                  ...current,
                  x: Math.max(0, Math.min(width, current.x + dx * 0.5)),
                  y: Math.max(0, Math.min(height, current.y + dy * 0.5)),
                }));
              } else if (event.repeat) return;
              else if (event.code === 'KeyR') turn(false);
              else if (event.code === 'KeyF') turn(true);
              else if (event.code === 'Enter') {
                event.preventDefault();
                place(position);
              }
            }}
          >
            <canvas key={renderAttempt} ref={canvas} aria-hidden='true' />
            {editing && status === 'ready' && (
              <div
                className={style.editorGrid}
                onPointerMove={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  setPosition((old) => ({
                    ...old,
                    ...viewportToWorld(
                      {
                        x: (event.clientX - rect.left) / rect.width,
                        y: (event.clientY - rect.top) / rect.height,
                      },
                      frame,
                    ),
                  }));
                }}
                onClick={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  place(
                    viewportToWorld(
                      {
                        x: (event.clientX - rect.left) / rect.width,
                        y: (event.clientY - rect.top) / rect.height,
                      },
                      frame,
                    ),
                  );
                  field.current?.focus({ preventScroll: true });
                }}
              >
                <span
                  aria-hidden='true'
                  className={style.editorGhost}
                  data-valid={!preview?.error}
                  style={{
                    left: `${screen.x * 100}%`,
                    top: `${screen.y * 100}%`,
                  }}
                >
                  {tool === 'start' || tool === 'finish' ? (
                    tool === 'start' ? (
                      'Start'
                    ) : (
                      'Finish'
                    )
                  ) : (
                    <span
                      style={{
                        transform: trapVisualTransform(tool, position.turn).css,
                      }}
                    >
                      <Sprite name={ITEMS[tool].art} />
                    </span>
                  )}
                </span>
                {partnerScreen && (
                  <span
                    aria-hidden='true'
                    className={style.editorGhost}
                    data-valid={!preview?.error}
                    style={{
                      left: `${partnerScreen.x * 100}%`,
                      top: `${partnerScreen.y * 100}%`,
                    }}
                  >
                    <span>
                      <Sprite name={ITEMS.portal.art} />
                    </span>
                  </span>
                )}
              </div>
            )}
            {status === 'loading' && (
              <p className={style.sessionNotice} role='status'>
                Loading arena…
              </p>
            )}
            {status === 'error' && (
              <p className={style.sessionNotice} role='alert'>
                The arena could not render.{' '}
                <button
                  type='button'
                  onClick={() => {
                    setStatus('loading');
                    run(false);
                    retryRenderer((n) => n + 1);
                  }}
                >
                  Reload arena
                </button>
              </p>
            )}
          </div>
          <div className={style.sessionFooter}>
            <label>
              Runners{' '}
              <select
                aria-label='Runners'
                value={seats}
                onChange={(event) => {
                  setSeats(Number(event.target.value));
                  run(false);
                }}
              >
                {[1, 2, 3, 4].map((count) => (
                  <option key={count}>{count}</option>
                ))}
              </select>
            </label>
            <button
              type='button'
              className={style.primary}
              disabled={status !== 'ready'}
              onClick={() => {
                if (!editor && !running) setBest(bestTime(arena));
                run(true);
              }}
            >
              {running ? 'Retry' : editor ? 'Test course' : 'Start trial'}
            </button>
            {editor && running && (
              <button type='button' onClick={() => run(false)}>
                Back to build
              </button>
            )}
            {!editing && (
              <span>
                Time <strong>{formatTime(time)}</strong>
                {!editor && seats === 1 && (
                  <span> · Best {best === null ? '—' : formatTime(best)}</span>
                )}
              </span>
            )}
            <span role='status'>
              {results.map(
                (result, i) =>
                  result && (
                    <strong className={style.trialResult} key={i}>
                      {seats > 1 && `Player ${i + 1} · `}
                      {result.pose === 'finish'
                        ? `Finished in ${formatTime(result.tick)}`
                        : 'Runner fell'}
                    </strong>
                  ),
              )}
            </span>
          </div>
          <p className={style.sessionHelp}>
            {editing
              ? 'Click the grid to place. Keyboard: arrows move, Enter places, R rotates, F flips.'
              : seats === 1
                ? 'Move with A/D or arrows. Jump with W, Up, or Space. Hold Shift to sprint.'
                : 'Keyboard controls: P1 A/D, W, Left Shift · P2 arrows, Right Shift · P3 J/L, I, U · P4 numpad 4/6, 8, 5. Standard gamepads also work.'}
          </p>
        </div>
        {editing && (
          <aside className={style.editorTools} aria-label='Editor tools'>
            <div className={style.sessionFooter}>
              <button
                type='button'
                disabled={!past.length}
                onClick={() => {
                  setFuture([draft, ...future]);
                  setDraft(past[past.length - 1]);
                  setPast(past.slice(0, -1));
                  setNotice('');
                }}
              >
                Undo
              </button>
              <button
                type='button'
                disabled={!future.length}
                onClick={() => {
                  setPast([...past, draft]);
                  setDraft(future[0]);
                  setFuture(future.slice(1));
                  setNotice('');
                }}
              >
                Redo
              </button>
              <button
                type='button'
                onClick={() => change(blankDraft(draft.map.arena))}
              >
                Reset
              </button>
              <button
                type='button'
                onClick={() => {
                  try {
                    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft.map));
                    setNotice('Course saved on this device.');
                  } catch {
                    setNotice('This browser could not save the course.');
                  }
                }}
              >
                Save locally
              </button>
              <button
                type='button'
                onClick={() => {
                  try {
                    const saved = readDraft(
                      localStorage.getItem(DRAFT_KEY) ?? '',
                    );
                    if (saved) {
                      change(saved);
                      setNotice('Saved course loaded.');
                    } else setNotice('No valid saved course was found.');
                  } catch {
                    setNotice('This browser could not load the saved course.');
                  }
                }}
              >
                Load save
              </button>
            </div>
            <div className={style.sessionFooter}>
              <button
                type='button'
                aria-pressed={tool === 'start'}
                onClick={() => setTool('start')}
              >
                Move start
              </button>
              <button
                type='button'
                aria-pressed={tool === 'finish'}
                onClick={() => setTool('finish')}
              >
                Move finish
              </button>
              <button
                type='button'
                disabled={angles.length < 2}
                onClick={() => turn(false)}
              >
                Rotate
              </button>
              <button
                type='button'
                disabled={!canFlip}
                onClick={() => turn(true)}
              >
                Flip
              </button>
            </div>
            <div role='status' className={style.editorStatus}>
              {notice ||
                (preview?.error
                  ? errorCopy[preview.error]
                  : tool === 'start' || tool === 'finish'
                    ? 'Choose a new marker position.'
                    : itemCopy[tool][1])}
            </div>
            {tool === 'portal' && (
              <label className={style.portalDistance}>
                Portal reach{' '}
                <select
                  aria-label='Portal reach'
                  value={position.portalDistance ?? PORTAL_DISTANCE}
                  onChange={(event) =>
                    setPosition({
                      ...position,
                      portalDistance: Number(event.target.value),
                    })
                  }
                >
                  {portalDistances.map((distance) => (
                    <option key={distance}>{distance}</option>
                  ))}
                </select>
              </label>
            )}
            <div className={style.editorPalette}>
              {itemIds.map((item) => (
                <button
                  key={item}
                  type='button'
                  aria-pressed={tool === item}
                  title={itemCopy[item][1]}
                  onClick={() => {
                    setTool(item);
                    setNotice('');
                    setPosition({ ...position, turn: 0 });
                  }}
                >
                  <Sprite name={ITEMS[item].art} />
                  {itemCopy[item][0]}
                </button>
              ))}
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
