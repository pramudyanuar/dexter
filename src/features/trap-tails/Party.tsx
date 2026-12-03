'use client';

import { ArrowLeft, Camera, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import {
  Fragment,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import style from './party.module.css';
import stage from './stage.module.css';

import ConfirmDialog from '@/components/ConfirmDialog';

import useSfx from '@/features/games/components/sekata/useSfx';
import { shouldIgnoreGameKey } from '@/features/games/components/snake/controls';

import { seatsArt, wardrobe } from './art';
import { ASPECT, viewportToWorld, wideFrame, worldToViewport } from './camera';
import { type ArenaId, arenaIds, DEFAULT_BOUNDS } from './content';
import { copy } from './copy';
import DraftPool from './DraftPool';
import { getPads, idlePad, moveInput, readPad } from './gamepad';
import {
  blastRadius,
  itemFootprints,
  type ItemId,
  ITEMS,
  LIFT_TRAVEL,
  type Part,
  partyCourses,
  type Position,
  previewPlacement,
  protectedZones,
  RAIL_TRAVEL,
  removeTerrain,
  trapVisualTransform,
} from './items';
import {
  type Action,
  chooseRunner,
  CRATE_OPEN_TICK,
  defaultRoster,
  dispatchMatch,
  isClaimed,
  type Match,
  newMatch,
  type Rules,
  SCORE,
  scoreTotal,
  tickParty,
} from './match';
import MatchTempo from './MatchTempo';
import {
  type Direction,
  GATE_TRAVEL,
  GRAVITY_RANGE,
  type Point,
  PORTAL_DISTANCE,
  portalDistances,
  SWING_LENGTH,
  WHEEL_RADIUS,
} from './mechanisms';
import { type Frame, newRun, STEP } from './movement';
import type { OnlineMatch, OnlineView } from './net/online-match';
import {
  categoryColor,
  categoryCopy,
  errorCopy,
  itemCopy,
  outcomeCopy,
  partyCopy as t,
  phaseCopy,
} from './party-copy';
import type { makeRenderer } from './render';
import ScoringRules from './ScoringRules';
import Sprite from './Sprite';

const defaultRules: Rules = {
  seats: 2,
  rounds: 10,
  target: 600,
  doubleDraft: true,
};
const controls = [
  {
    left: 'KeyA',
    right: 'KeyD',
    up: 'KeyW',
    down: 'KeyS',
    sprint: 'ShiftLeft',
    confirm: 'KeyE',
    pass: 'KeyQ',
    flip: 'KeyF',
    reach: 'KeyR',
  },
  {
    left: 'ArrowLeft',
    right: 'ArrowRight',
    up: 'ArrowUp',
    down: 'ArrowDown',
    sprint: 'ShiftRight',
    confirm: 'Slash',
    pass: 'Period',
    flip: 'Comma',
    reach: 'Semicolon',
  },
  {
    left: 'KeyJ',
    right: 'KeyL',
    up: 'KeyI',
    down: 'KeyK',
    sprint: 'KeyU',
    confirm: 'KeyO',
    pass: 'KeyP',
    flip: 'KeyH',
    reach: 'KeyY',
  },
  {
    left: 'Digit4',
    right: 'Digit6',
    up: 'Digit8',
    down: 'Digit2',
    sprint: 'Digit5',
    confirm: 'Digit9',
    pass: 'Digit7',
    flip: 'Digit1',
    reach: 'Digit0',
  },
];
const numpadKeys: Record<string, string> = Object.fromEntries(
  Object.values(controls[3]).map((code) => [
    code.replace('Digit', 'Numpad'),
    code,
  ]),
);
numpadKeys.NumpadEnter = controls[3].confirm;

const keyNames: Record<string, string> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ShiftLeft: 'Left Shift',
  ShiftRight: 'Right Shift',
  Slash: '/',
  Period: '.',
  Comma: ',',
  Semicolon: ';',
};
const keyName = (code: string) =>
  keyNames[code] ?? code.replace(/^(Key|Digit)/, '');
const raceKeyLabel = ({ left, right, up, sprint }: (typeof controls)[number]) =>
  [keyName(left) + ' ' + keyName(right), keyName(up), keyName(sprint)].join(
    ' · ',
  );

function KeyboardControls({
  seats,
  phase,
}: {
  seats: number;
  phase?: 'draft' | 'build';
}) {
  return (
    <details className={style.keyboardControls}>
      <summary>Keyboard controls</summary>
      <ul>
        {controls
          .slice(0, seats)
          .map(
            (
              { left, right, up, down, sprint, confirm, flip, pass, reach },
              i,
            ) => (
              <li key={i}>
                <b>P{i + 1}</b>{' '}
                {(phase === 'draft' ? [left, right] : [left, right, up, down])
                  .map(keyName)
                  .join(' / ')}
                {phase === 'draft' ? ' Select' : ' Move'}
                {' · '}
                {keyName(confirm)}{' '}
                {phase === 'draft'
                  ? 'Claim'
                  : phase === 'build'
                    ? 'Place'
                    : 'Claim / place'}
                {' · '}
                {keyName(pass)} Pass
                {phase !== 'draft' && (
                  <>
                    {' '}
                    · {keyName(sprint)} Rotate · {keyName(flip)} Flip ·{' '}
                    {keyName(reach)} Portal reach
                  </>
                )}
              </li>
            ),
          )}
      </ul>
      {!phase && (
        <p>
          In races, Up jumps and Rotate becomes sprint. P4 can also use the
          numpad.
        </p>
      )}
    </details>
  );
}

const onlineKeys: Record<string, string> = {
  ArrowLeft: 'KeyA',
  ArrowRight: 'KeyD',
  ArrowUp: 'KeyW',
  ArrowDown: 'KeyS',
  Space: 'KeyW',
  ShiftRight: 'ShiftLeft',
};
const second = (value: number) => Math.ceil(value / 60);
const initialCursors = (): Position[] =>
  seatsArt.map((_, i) => ({ x: 8 + i * 2.5, y: 7 + i, turn: 0 as Direction }));
const initialFocus = () => seatsArt.map(() => 0);
const visibleDraft = (m: Match) =>
  m.offers.filter((offer) => !isClaimed(m.picks, offer.id));
function DraftSprite({ item }: { item: ItemId }) {
  if (item === 'rail')
    return (
      <span aria-hidden='true' className={style.railToken}>
        <Sprite name='wood' />
        <Sprite name='saw' />
      </span>
    );
  if (item === 'lift')
    return (
      <span aria-hidden='true' className={style.liftToken}>
        <Sprite name='iron' />
        <Sprite name='wood' />
      </span>
    );
  return <Sprite name={ITEMS[item].art} />;
}

export default function Party({
  onBack,
  online,
  onlineView,
}: {
  onBack: () => void;
  online?: OnlineMatch;
  onlineView?: OnlineView;
}) {
  const sfx = useSfx('trap-tails-muted');
  const play = useRef(sfx.play);
  useEffect(() => {
    play.current = sfx.play;
  }, [sfx.play]);
  const [rules, setRules] = useState(
    () => online?.current()?.rules ?? defaultRules,
  );
  const [match, setMatch] = useState<Match | null>(null);
  const [cursors, setCursors] = useState(initialCursors);
  const [seat, setSeat] = useState(online?.session.seat ?? 0);
  const [focus, setFocus] = useState(initialFocus);
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [fixed, setFixed] = useState(false);
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'unavailable' | 'contextLost'
  >('loading');
  const [attempt, setAttempt] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const field = useRef<HTMLElement>(null);
  const live = useRef<{
    match: Match | null;
    arena: ArenaId;
    paused: boolean;
    leaving: boolean;
    fixed: boolean;
  }>({
    match: null,
    arena: 'orchard',
    paused: false,
    leaving: false,
    fixed: false,
  });
  const pointer = useRef({ cursors: initialCursors(), focus: initialFocus() });
  const roster = match?.rules.roster ?? rules.roster ?? defaultRoster;
  const portraits = roster.map(({ character }) => seatsArt[character]);
  const names = portraits.map(
    ({ name }, i) => onlineView?.members[i] ?? `${name} ${i + 1}`,
  );
  const isPaused = !online && paused;

  function updateCursors(next: typeof cursors) {
    pointer.current.cursors = next;
    setCursors(next);
    if (online) online.cursor(next[online.session.seat]);
  }

  function updateChoice(next: number[]) {
    pointer.current.focus = next;
    setFocus(next);
  }

  const write = useCallback(
    (next: Match, notify: boolean) => {
      if (live.current.match?.serial !== next.serial) {
        setSeat(
          online?.session.seat ??
            (next.round + next.box - 2) % next.rules.seats,
        );
        pointer.current = { cursors: initialCursors(), focus: initialFocus() };
        setCursors(pointer.current.cursors);
        setFocus(pointer.current.focus);
      }
      live.current.match = next;
      if (notify) setMatch(next);
    },
    [online],
  );

  function begin() {
    play.current('tap');
    if (online) {
      void online.start(rules);
      return;
    }
    live.current.paused = false;
    setPaused(false);
    field.current?.focus();
    write(newMatch(rules, Math.floor(Math.random() * 0x100000000)), true);
  }

  function dispatch(action: Action) {
    const state = live.current.match;
    if (!state || live.current.paused || live.current.leaving) return;
    if (online) {
      online.action(action);
      return;
    }
    const next = dispatchMatch(state, action);
    if (next === state) return;
    write(next, true);
    if (next.serial === state.serial) {
      if (state.phase === 'draft') {
        const before = visibleDraft(state);
        const after = visibleDraft(next);
        updateChoice(
          pointer.current.focus.map((n) => {
            const selected = before[n % before.length]?.id;
            const index = after.findIndex((offer) => offer.id === selected);
            return index >= 0
              ? index
              : Math.min(n, Math.max(0, after.length - 1));
          }),
        );
      }
      const eligible =
        state.phase === 'draft'
          ? next.picks.map((p) => p === 'pending')
          : next.done.map((done) => !done);
      const after = eligible.findIndex(
        (_, i) => eligible[(action.seat + i + 1) % eligible.length],
      );
      if (after >= 0) setSeat((action.seat + after + 1) % eligible.length);
    }
  }

  function moveCursor(i: number, dx: number, dy: number) {
    const { width, height } =
      live.current.match?.course.bounds ?? DEFAULT_BOUNDS;
    updateCursors(
      pointer.current.cursors.map((c, index) =>
        i === index
          ? {
              ...c,
              x: Math.max(0, Math.min(width, c.x + dx)),
              y: Math.max(0, Math.min(height, c.y + dy)),
            }
          : c,
      ),
    );
  }

  function rotate(i: number, flip = false) {
    const m = live.current.match;
    const token = m?.picks[i];
    if (!token || token === 'pending' || m?.done[i]) return;
    const directions = ITEMS[token.item].turns;
    updateCursors(
      pointer.current.cursors.map((c, index) => {
        if (i !== index) return c;
        const position = directions.findIndex((d) => d === c.turn);
        const opposite = ((c.turn + 2) % 4) as Direction;
        if (flip && !directions.some((d) => d === opposite)) return c;
        return {
          ...c,
          turn: flip
            ? opposite
            : directions[(position + 1) % directions.length],
        };
      }),
    );
  }

  const onKey = useRef<
    (event: Pick<KeyboardEvent, 'code' | 'repeat'>, i: number) => void
  >(() => {});
  useEffect(() => {
    onKey.current = (event, i) => {
      const state = live.current.match;
      const c = controls[online ? 0 : i];
      if (
        event.code === 'GamepadStart' &&
        (!state || state.phase === 'victory') &&
        !live.current.leaving
      ) {
        begin();
        return;
      }
      if (!state || live.current.paused || live.current.leaving) return;
      const { code } = event;
      if (
        state.phase === 'draft' &&
        state.picks[i] === 'pending' &&
        state.left <= CRATE_OPEN_TICK
      ) {
        const options = visibleDraft(state);
        if (
          (code === c.up || (!online && code === c.confirm)) &&
          !event.repeat
        ) {
          const choice = options[pointer.current.focus[i] % options.length];
          if (choice)
            dispatch({
              type: 'claim',
              serial: state.serial,
              seat: i,
              token: choice.id,
            });
        } else if (
          (code === c.down || (!online && code === c.pass)) &&
          !event.repeat
        )
          dispatch({
            type: 'claim',
            serial: state.serial,
            seat: i,
            token: null,
          });
        else if ((code === c.left || code === c.right) && options.length) {
          updateChoice(
            pointer.current.focus.map((n, index) =>
              index === i
                ? (n + options.length + (code === c.right ? 1 : -1)) %
                  options.length
                : n,
            ),
          );
        }
      } else if (state.phase === 'build' && !state.done[i]) {
        if (
          (code === 'GamepadCancel' || (!online && code === c.pass)) &&
          !event.repeat
        ) {
          dispatch({
            type: 'place',
            serial: state.serial,
            seat: i,
            position: null,
          });
        } else if (code === c.confirm && !event.repeat)
          dispatch({
            type: 'place',
            serial: state.serial,
            seat: i,
            position: pointer.current.cursors[i],
          });
        else if (
          (code === c.sprint || (online && code === 'KeyR')) &&
          !event.repeat
        )
          rotate(i);
        else if (code === c.flip && !event.repeat) rotate(i, true);
        else if (!online && code === c.reach && !event.repeat) {
          const pick = state.picks[i];
          if (pick && pick !== 'pending' && pick.item === 'portal')
            updateCursors(
              pointer.current.cursors.map((cursor, index) => {
                if (index !== i) return cursor;
                const current = portalDistances.indexOf(
                  cursor.portalDistance ?? PORTAL_DISTANCE,
                );
                return {
                  ...cursor,
                  portalDistance:
                    portalDistances[(current + 1) % portalDistances.length],
                };
              }),
            );
        } else if (
          code === c.left ||
          code === c.right ||
          code === c.up ||
          code === c.down
        )
          moveCursor(
            i,
            code === c.right ? 0.5 : code === c.left ? -0.5 : 0,
            code === c.up ? 0.5 : code === c.down ? -0.5 : 0,
          );
      }
    };
  });

  useEffect(() => {
    const surface = canvas.current!;
    const abort = new AbortController();
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let renderer: Awaited<ReturnType<typeof makeRenderer>>;
    let raf = 0;
    let last = 0;
    let accumulator = 0;
    const keys = new Set<string>();
    const jumps = new Set<number>();
    let previousPads = controls.map(() => idlePad);
    const repeatAt = controls.map(() => 0);
    const idle = newMatch(defaultRules, 0);
    const clear = () => {
      keys.clear();
      jumps.clear();
      last = 0;
    };
    const pause = (value: boolean) => {
      live.current.paused = value;
      setPaused(value);
      clear();
    };
    const keyCode = (code: string) =>
      (online ? onlineKeys : numpadKeys)[code] ?? code;
    function keyDown(event: KeyboardEvent) {
      if (
        shouldIgnoreGameKey(event) ||
        live.current.leaving ||
        (event.target instanceof Element &&
          event.target.closest('dialog[open]'))
      )
        return;
      const m = live.current.match;
      if (!m) return;
      if (event.code === 'Escape' && !event.repeat && !online) {
        event.preventDefault();
        pause(!live.current.paused);
        return;
      }
      if (live.current.paused) return;
      const code = keyCode(event.code);
      if (
        online &&
        m.phase === 'build' &&
        (code === 'KeyR' || code === 'KeyF')
      ) {
        event.preventDefault();
        onKey.current({ code, repeat: event.repeat }, online.session.seat);
        return;
      }
      const keySeat = controls
        .slice(0, online ? 1 : m.rules.seats)
        .findIndex(
          (c) =>
            [c.left, c.right, c.up, c.down, c.sprint, c.confirm].includes(
              code,
            ) ||
            (!online &&
              m.phase !== 'race' &&
              [c.pass, c.flip, c.reach].includes(code)),
        );
      if (keySeat < 0) return;
      const i = online?.session.seat ?? keySeat;
      event.preventDefault();
      if (m.phase === 'race') {
        if (code === controls[keySeat].up && !event.repeat) jumps.add(i);
        keys.add(code);
      } else onKey.current({ code, repeat: event.repeat }, i);
    }
    const keyUp = (event: KeyboardEvent) => keys.delete(keyCode(event.code));
    const lose = (event: Event) => {
      event.preventDefault();
      cancelAnimationFrame(raf);
      setStatus('contextLost');
    };
    surface.addEventListener('webglcontextlost', lose);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);

    let stillCourse = idle.course;
    let stillFrame: Frame = newRun(stillCourse);
    let previousRace = idle.race;
    let animationAge = 0;
    function present(next: Match, previous: Match | null) {
      previousRace =
        previous && next.race.tick === previous.race.tick + 1
          ? previous.race
          : next.race;
      const changed = next.race.players.some(
        (p, i) =>
          p.pose !== previous?.race.players[i]?.pose &&
          (p.pose === 'dead' ||
            p.pose === 'finish' ||
            previous?.race.players[i]?.pose === 'dead'),
      );
      if (
        previous &&
        next.phase === 'countdown' &&
        second(next.left) !== second(previous.left)
      )
        play.current('tick');
      if (
        next.phase === 'draft' &&
        next.left <= CRATE_OPEN_TICK &&
        (previous?.left ?? 0) > CRATE_OPEN_TICK
      )
        play.current('draw');
      if (previous && next.phase === 'victory' && previous.phase !== 'victory')
        play.current('win');
      write(
        next,
        !previous ||
          next.serial !== previous.serial ||
          next.board !== previous.board ||
          next.picks !== previous.picks ||
          next.done !== previous.done ||
          second(next.left) !== second(previous.left) ||
          changed ||
          (next.phase === 'draft' &&
            next.left <= CRATE_OPEN_TICK &&
            previous.left > CRATE_OPEN_TICK) ||
          Object.keys(next.race.collected).length !==
            Object.keys(previous.race.collected).length,
      );
    }
    function animate(now: number) {
      const dt = last ? Math.min((now - last) / 1000, STEP * 5) : 0;
      last = now;
      const current = live.current;
      const devices = getPads();
      const pads = online
        ? [
            readPad(
              devices.find(
                (device) => device?.connected && device.mapping === 'standard',
              ),
            ),
          ]
        : controls.map((_, i) => readPad(devices[i]));
      if (!current.leaving) {
        const phase = current.match?.phase;
        pads
          .slice(0, online ? 1 : (current.match?.rules.seats ?? 1))
          .forEach((pad, index) => {
            const prior = previousPads[index];
            const seat = online?.session.seat ?? index;
            const control = controls[index];
            const send = (code: string) =>
              onKey.current({ code, repeat: false }, seat);
            if (index === 0 && pad.pause && !prior.pause && !online) {
              if (!phase || phase === 'victory') send('GamepadStart');
              else pause(!current.paused);
            }
            if (current.paused) return;
            const confirm = pad.jump && !prior.jump;
            const cancel = pad.back && !prior.back;
            if (phase === 'race' && confirm) jumps.add(seat);
            if (phase === 'draft' || phase === 'build') {
              const changed = pad.x !== prior.x || pad.y !== prior.y;
              if ((pad.x || pad.y) && (changed || now >= repeatAt[index])) {
                if (pad.x) send(pad.x > 0 ? control.right : control.left);
                if (phase === 'build' && pad.y)
                  send(pad.y > 0 ? control.up : control.down);
                repeatAt[index] = now + (changed ? 180 : 110);
              }
              if (confirm)
                send(phase === 'draft' ? control.up : control.confirm);
              if (cancel)
                send(phase === 'draft' ? control.down : 'GamepadCancel');
              if (phase === 'build' && pad.alternate && !prior.alternate)
                send(control.sprint);
            }
          });
      }
      previousPads = pads;
      animationAge += dt;
      if (online) {
        if (current.leaving) {
          keys.clear();
          jumps.clear();
        }
        accumulator += dt;
        const { left, right, up, sprint } = controls[0];
        while (accumulator + 1e-9 >= STEP) {
          online.tick(
            moveInput(
              keys.has(left),
              keys.has(right),
              keys.has(sprint),
              keys.has(up),
              jumps.has(online.session.seat),
              current.leaving ? idlePad : pads[0],
            ),
          );
          jumps.clear();
          accumulator = Math.max(0, accumulator - STEP);
        }
        const next = online.current();
        if (next && next !== current.match) {
          if (
            next.serial !== current.match?.serial ||
            (current.match?.phase === 'victory' && next.phase === 'intro')
          )
            keys.clear();
          present(next, current.match);
        }
        if (next?.phase === 'build') {
          const cursors = pointer.current.cursors.map((c, i) =>
            i === online.session.seat ? c : (online.cursors().get(i) ?? c),
          );
          if (cursors.some((c, i) => c !== pointer.current.cursors[i])) {
            pointer.current.cursors = cursors;
            setCursors(cursors);
          }
        }
      } else if (current.match && !current.paused && !current.leaving) {
        accumulator += dt;
        while (accumulator + 1e-9 >= STEP) {
          const previous = live.current.match!;
          const input = controls
            .slice(0, previous.rules.seats)
            .map(({ left, right, up, sprint }, i) =>
              moveInput(
                keys.has(left),
                keys.has(right),
                keys.has(sprint),
                keys.has(up),
                jumps.has(i),
                pads[i],
              ),
            );
          const next = tickParty(previous, input);
          jumps.clear();
          if (next.serial !== previous.serial) keys.clear();
          present(next, previous);
          accumulator = Math.max(0, accumulator - STEP);
        }
      } else if (current.paused || current.leaving) {
        clear();
      }
      const authoritative = live.current.match ?? idle;
      const display =
        online && !online.authority ? online.display(now, dt) : null;
      const m = display ? { ...authoritative, race: display } : authoritative;
      const course = current.match?.course ?? partyCourses[current.arena];
      const isRace = [
        'countdown',
        'race',
        'result',
        'score',
        'victory',
      ].includes(m.phase);
      if (stillCourse !== course) {
        stillCourse = course;
        stillFrame = newRun(stillCourse);
      }
      const before =
        isRace &&
        !display &&
        previousRace.layout.surfaces.length === m.race.layout.surfaces.length &&
        previousRace.tick <= m.race.tick &&
        m.race.tick - previousRace.tick <= 1
          ? previousRace
          : m.race;
      const from = isRace
        ? {
            ...stillFrame,
            tick: before.tick,
            layout: before.layout,
            player: before.players[0],
          }
        : stillFrame;
      const to = isRace
        ? {
            ...stillFrame,
            tick: m.race.tick,
            layout: m.race.layout,
            player: m.race.players[0],
          }
        : stillFrame;
      const showWide =
        current.fixed || (m.phase !== 'race' && m.phase !== 'victory');
      renderer?.draw(
        course,
        from,
        to,
        accumulator / STEP,
        dt,
        showWide,
        motion.matches,
        {
          runners: isRace
            ? m.race.active.map((i) => {
                const player = m.race.players[i];
                const body = m.race.corpses[i];
                const pastBody = before.corpses[i] ?? body;
                const previous = before.players[i] ?? player;
                return {
                  before: pastBody
                    ? { ...previous, x: pastBody.x, y: pastBody.y }
                    : previous,
                  player: body
                    ? {
                        ...player,
                        x: body.x,
                        y: body.y,
                        age: Math.min(player.age, 43),
                      }
                    : m.race.postmortem[i] !== null
                      ? { ...player, age: Math.max(player.age, 45) }
                      : m.phase === 'victory' && m.winners.includes(i)
                        ? {
                            ...player,
                            pose: 'finish',
                            age: Math.floor(animationAge * 60),
                          }
                        : player,
                  seat: i,
                  ...(m.rules.roster ?? defaultRoster)[i],
                };
              })
            : [],
          collected: m.race.collected,
        },
      );
      raf = requestAnimationFrame(animate);
    }
    void import('./render')
      .then(({ makeRenderer }) => makeRenderer(surface, abort.signal))
      .then((value) => {
        if (abort.signal.aborted) {
          value?.dispose();
          return;
        }
        renderer = value;
        setStatus('ready');
        raf = requestAnimationFrame(animate);
      })
      .catch(() => {
        if (!abort.signal.aborted) setStatus('unavailable');
      });
    return () => {
      abort.abort();
      cancelAnimationFrame(raf);
      surface.removeEventListener('webglcontextlost', lose);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
      renderer?.dispose();
    };
  }, [attempt, online, write]);

  const m = match;
  const bounds = m?.course.bounds ?? DEFAULT_BOUNDS;
  const viewport = wideFrame(bounds);
  const viewHeight = viewport.width / ASPECT;
  const unitX = 100 / viewport.width;
  const unitY = 100 / viewHeight;
  const gridOrigin = worldToViewport({ x: 0, y: 0 }, viewport);
  const percent = (point: Point) => {
    const screen = worldToViewport(point, viewport);
    return { left: `${screen.x * 100}%`, top: `${screen.y * 100}%` };
  };
  const area = (rect: Point & { w: number; h: number }) => ({
    ...percent({ x: rect.x, y: rect.y + rect.h }),
    width: `${rect.w * unitX}%`,
    height: `${rect.h * unitY}%`,
  });
  const canDraft = (i: number) =>
    m?.phase === 'draft' && m.picks[i] === 'pending';
  const canBuild = (i: number) => m?.phase === 'build' && !m.done[i];
  const selected = m?.picks[seat];
  const selectedPart =
    selected && selected !== 'pending' ? selected.item : null;
  const blast = selectedPart ? blastRadius(selectedPart) : 0;
  const previews =
    m?.phase === 'build'
      ? cursors.slice(0, m.rules.seats).map((point, i) => {
          const token = m.picks[i];
          return token && token !== 'pending' && canBuild(i)
            ? previewPlacement(
                m.board,
                token.item,
                point,
                removeTerrain(
                  partyCourses[m.rules.arena ?? 'orchard'],
                  m.removedTerrain,
                ),
                m.course,
                true,
              )
            : null;
        })
      : [];
  const activePreview = previews[seat];
  const activeControls = controls[online ? 0 : seat];
  const mySeat = (i: number) => !online || i === online.session.seat;
  const isCrateOpen = (m?.left ?? 600) <= CRATE_OPEN_TICK;
  const timer = second(m?.left ?? 0);

  function pointAt(event: PointerEvent<HTMLDivElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return viewportToWorld(
      {
        x: (event.clientX - rect.left) / rect.width,
        y: (event.clientY - rect.top) / rect.height,
      },
      viewport,
    );
  }
  function choose(i: number, token: string | null) {
    if (m && isCrateOpen)
      dispatch({ type: 'claim', serial: m.serial, seat: i, token });
  }
  function place(i: number, position: Position | null) {
    if (m) dispatch({ type: 'place', serial: m.serial, seat: i, position });
  }
  function togglePause() {
    live.current.paused = !live.current.paused;
    setPaused(live.current.paused);
    field.current?.focus();
  }

  return (
    <div className={stage.frame}>
      <section
        ref={field}
        tabIndex={-1}
        className={`${stage.stage} ${style.party}`}
        data-phase={m?.phase ?? 'setup'}
        aria-label={t.name}
      >
        <canvas key={attempt} ref={canvas} aria-hidden='true' />
        <header className={style.hud}>
          <h1>{online ? 'Online Party' : t.name}</h1>
          {m && (
            <div className={style.phase}>
              <span>
                {m.tieAttempt
                  ? t.tiebreak
                  : `${t.round} ${m.round} / ${rules.rounds}`}
              </span>
              <strong>{phaseCopy[m.phase]}</strong>
              {(m.phase === 'draft' ||
                m.phase === 'build' ||
                m.phase === 'race') && <time>{timer}s</time>}
            </div>
          )}
          <div className={stage.tools}>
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
            {m && (
              <>
                <button
                  type='button'
                  title={copy.camera}
                  aria-label={copy.camera}
                  aria-pressed={fixed}
                  onClick={() => {
                    live.current.fixed = !fixed;
                    setFixed(!fixed);
                  }}
                >
                  <Camera size={17} />
                </button>
                {!online && (
                  <button
                    type='button'
                    aria-label={isPaused ? copy.resume : copy.pause}
                    title={isPaused ? copy.resume : copy.pause}
                    onClick={togglePause}
                  >
                    {isPaused ? <Play size={17} /> : <Pause size={17} />}
                  </button>
                )}
              </>
            )}
            <button
              type='button'
              aria-label={t.practice}
              title={t.practice}
              onClick={() => {
                if (!m || m.phase === 'victory') {
                  onBack();
                  return;
                }
                live.current.leaving = true;
                setLeaving(true);
              }}
            >
              <ArrowLeft size={17} />
            </button>
          </div>
        </header>

        {status !== 'ready' && (
          <div className={style.center} role='status'>
            <div className={style.paper}>
              <p>{status === 'loading' ? copy.loading : copy[status]}</p>
              {status !== 'loading' && (
                <button
                  type='button'
                  onClick={() => {
                    setStatus('loading');
                    setAttempt((n) => n + 1);
                  }}
                >
                  {copy.recover}
                </button>
              )}
            </div>
          </div>
        )}
        {status === 'ready' && !m && !online && (
          <div className={style.center}>
            <div className={`${style.paper} ${style.setup}`}>
              <h2>{copy[rules.arena ?? 'orchard']}</h2>
              <p>{t.setup}</p>
              <p className={style.padHint}>{t.gamepad}</p>
              <label className={style.arenaChoice}>
                {copy.arena}
                <select
                  aria-label={copy.arena}
                  value={rules.arena ?? 'orchard'}
                  onChange={(event) => {
                    const arena = event.target.value as ArenaId;
                    live.current.arena = arena;
                    setRules({ ...rules, arena });
                  }}
                >
                  {arenaIds.map((id) => (
                    <option key={id} value={id}>
                      {copy[id]}
                    </option>
                  ))}
                </select>
              </label>
              <div className={style.rules}>
                <label>
                  {t.players}
                  <select
                    aria-label={t.players}
                    value={rules.seats}
                    onChange={(e) =>
                      setRules({
                        ...rules,
                        seats: Number(e.target.value) as Rules['seats'],
                      })
                    }
                  >
                    {[2, 3, 4].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {t.rounds}
                  <select
                    aria-label={t.rounds}
                    value={rules.rounds}
                    onChange={(e) =>
                      setRules({ ...rules, rounds: Number(e.target.value) })
                    }
                  >
                    {[5, 10, 15].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {t.points}
                  <select
                    aria-label={t.points}
                    value={rules.target}
                    onChange={(e) =>
                      setRules({ ...rules, target: Number(e.target.value) })
                    }
                  >
                    {[300, 600, 900, 1200].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
              </div>
              {rules.seats === 2 && (
                <label className={style.check}>
                  <input
                    type='checkbox'
                    checked={rules.doubleDraft}
                    onChange={(e) =>
                      setRules({ ...rules, doubleDraft: e.target.checked })
                    }
                  />
                  {t.double}
                </label>
              )}
              <ScoringRules
                value={rules.scoring}
                onChange={(scoring) => setRules({ ...rules, scoring })}
              />
              <DraftPool
                value={rules.itemWeights}
                onChange={(itemWeights) => setRules({ ...rules, itemWeights })}
              />
              <MatchTempo
                value={rules}
                onChange={(tempo) => setRules({ ...rules, ...tempo })}
              />
              <ul className={style.instructions}>
                {names.slice(0, rules.seats).map((name, i) => (
                  <li key={i}>
                    <Sprite name={portraits[i].face} />
                    <strong>{name}</strong>
                    <kbd>{raceKeyLabel(controls[i])}</kbd>
                    <select
                      aria-label={`Player ${i + 1} character`}
                      value={roster[i].character}
                      onChange={(event) =>
                        setRules({
                          ...rules,
                          roster: chooseRunner(roster, i, {
                            ...roster[i],
                            character: Number(event.target.value),
                          }),
                        })
                      }
                    >
                      {seatsArt.map(({ name }, index) => (
                        <option key={name} value={index}>
                          {name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={`Player ${i + 1} outfit`}
                      value={roster[i].outfit}
                      onChange={(event) =>
                        setRules({
                          ...rules,
                          roster: chooseRunner(roster, i, {
                            ...roster[i],
                            outfit: Number(event.target.value),
                          }),
                        })
                      }
                    >
                      {wardrobe.map(({ label }, index) => (
                        <option key={label} value={index}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
              <KeyboardControls seats={rules.seats} />
              <button className={style.primary} type='button' onClick={begin}>
                {t.begin}
              </button>
            </div>
          </div>
        )}

        {m?.phase === 'intro' && (
          <div className={style.center}>
            <div className={style.sign}>
              <span>{copy[m.rules.arena ?? 'orchard']}</span>
              <strong>{phaseCopy.intro}</strong>
            </div>
          </div>
        )}

        {!online && (m?.phase === 'draft' || m?.phase === 'build') && (
          <div className={style.matchKeyboard}>
            <KeyboardControls seats={m.rules.seats} phase={m.phase} />
          </div>
        )}

        {m?.phase === 'draft' && (
          <div className={style.center}>
            <div className={style.crate} aria-label={phaseCopy.draft}>
              <Sprite
                name={isCrateOpen ? 'crate-open' : 'crate-closed'}
                className={style.crateArt}
              />
              {isCrateOpen && (
                <div className={style.crateContents}>
                  <p>{t.draftHint}</p>
                  <div className={style.tokens}>
                    {m.offers.map((offer) => {
                      const taken = isClaimed(m.picks, offer.id);
                      return (
                        <button
                          type='button'
                          key={offer.id}
                          className={style.token}
                          data-taken={taken || undefined}
                          disabled={taken || !canDraft(seat)}
                          aria-label={itemCopy[offer.item][0]}
                          title={itemCopy[offer.item].join(' · ')}
                          onClick={() => choose(seat, offer.id)}
                        >
                          {!taken && (
                            <>
                              <DraftSprite item={offer.item} />
                              <span>{itemCopy[offer.item][0]}</span>
                              <span className={style.tokenSeats}>
                                {m.picks.map((p, i) =>
                                  p === 'pending' &&
                                  visibleDraft(m)[
                                    focus[i] % visibleDraft(m).length
                                  ]?.id === offer.id ? (
                                    <b
                                      key={i}
                                      style={{ background: seatsArt[i].color }}
                                    >
                                      <Sprite name={portraits[i].face} />
                                      {i + 1}
                                    </b>
                                  ) : null,
                                )}
                              </span>
                            </>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div
                className={style.picker}
                role='group'
                aria-label={t.choosePlayer}
              >
                {m.picks.map((pick, i) => (
                  <button
                    type='button'
                    key={i}
                    className={style.seat}
                    disabled={pick !== 'pending' || !mySeat(i)}
                    aria-pressed={seat === i}
                    onClick={() => setSeat(i)}
                  >
                    <Sprite name={portraits[i].face} />
                    <b style={{ color: seatsArt[i].color }}>{i + 1}</b>
                    {pick && pick !== 'pending'
                      ? itemCopy[pick.item][0]
                      : pick === null
                        ? t.pass
                        : names[i]}
                  </button>
                ))}
                <button
                  type='button'
                  disabled={!isCrateOpen || !canDraft(seat)}
                  onClick={() => choose(seat, null)}
                >
                  {t.pass}
                </button>
              </div>
            </div>
          </div>
        )}

        {m?.phase === 'build' && (
          <>
            <div
              className={style.blueprint}
              style={{
                backgroundSize: [2, 2, 0.5, 0.5]
                  .map((step) => `${unitX * step}cqw ${unitY * step}cqh`)
                  .join(', '),
                backgroundPosition: `${gridOrigin.x * 100}cqw ${gridOrigin.y * 100}cqh`,
              }}
              aria-hidden='true'
              onPointerMove={(e) => {
                if (!canBuild(seat) || isPaused) return;
                const raw = pointAt(e);
                const x = Math.round(raw.x * 2) / 2;
                const y = Math.round(raw.y * 2) / 2;
                if (cursors[seat].x === x && cursors[seat].y === y) return;
                updateCursors(
                  pointer.current.cursors.map((c, index) =>
                    seat === index ? { ...c, x, y } : c,
                  ),
                );
              }}
              onPointerDown={(e) => {
                if (canBuild(seat) && e.button === 0)
                  place(seat, {
                    ...pointer.current.cursors[seat],
                    ...pointAt(e),
                  });
              }}
            >
              <span
                aria-hidden
                className={style.boardEdge}
                style={area({ x: 0, y: 0, w: bounds.width, h: bounds.height })}
              />
              {protectedZones(partyCourses[m.rules.arena ?? 'orchard']).map(
                (zone, i) => (
                  <span key={i} className={style.protected} style={area(zone)}>
                    {i ? copy.finish : copy.start}
                  </span>
                ),
              )}
              {previews.map((value, i) => {
                const pick = m.picks[i];
                if (!value || !pick || pick === 'pending') return null;
                const art = ITEMS[pick.item];
                const color = value.error ? '#b64f51' : '#117f82';
                const [, partner] = itemFootprints(pick.item, value.point);
                const radius =
                  pick.item === 'wheel'
                    ? WHEEL_RADIUS
                    : pick.item === 'arm'
                      ? SWING_LENGTH
                      : pick.item === 'gravity'
                        ? GRAVITY_RANGE
                        : 0;
                return (
                  <Fragment key={i}>
                    {partner && (
                      <span
                        className={style.portalGhost}
                        style={{ ...area(partner), color }}
                      >
                        <Sprite name={art.art} />
                      </span>
                    )}
                    {radius > 0 && (
                      <span
                        className={style.trapRange}
                        style={{
                          ...area({
                            x: value.point.x - radius,
                            y: value.point.y - radius,
                            w: 2 * radius,
                            h: 2 * radius,
                          }),
                          color,
                        }}
                      />
                    )}
                    <div
                      className={style.preview}
                      style={{ ...percent(value.point), color }}
                    >
                      <div
                        className={style.ghost}
                        style={{
                          width: `${art.w * unitX}cqw`,
                          height: `${art.h * unitY}cqh`,
                          transform: trapVisualTransform(
                            pick.item,
                            value.point.turn,
                          ).css,
                        }}
                      >
                        <Sprite name={art.art} />
                        {pick.item === 'rail' && (
                          <span
                            className={style.sweep}
                            style={{
                              width: `${2 * RAIL_TRAVEL * unitX}cqw`,
                            }}
                          />
                        )}
                        {(pick.item === 'lift' || pick.item === 'gate') && (
                          <span
                            className={style.liftPath}
                            style={{
                              height: `${(pick.item === 'gate' ? GATE_TRAVEL : LIFT_TRAVEL) * unitY}cqh`,
                            }}
                          />
                        )}
                      </div>
                      <div
                        className={style.cursor}
                        style={{ background: seatsArt[i].color }}
                      >
                        <Sprite name={portraits[i].face} />
                        <b>
                          {i + 1} {value.error ? '×' : '✓'}
                        </b>
                      </div>
                    </div>
                  </Fragment>
                );
              })}
              {blast > 0 && activePreview && (
                <>
                  <span
                    className={style.blast}
                    style={area({
                      x: activePreview.point.x - blast,
                      y: activePreview.point.y - blast,
                      w: blast * 2,
                      h: blast * 2,
                    })}
                  />
                  {m.board
                    .filter((p: Part) => activePreview.targets.includes(p.id))
                    .flatMap((p) =>
                      itemFootprints(p.item, p).map((rect, index) => (
                        <span
                          key={`${p.id}-${index}`}
                          className={style.target}
                          style={area(rect)}
                        />
                      )),
                    )}
                  {m.course.surfaces
                    .filter((surface) =>
                      activePreview.baseTargets?.includes(surface.id),
                    )
                    .map((surface) => (
                      <span
                        key={surface.id}
                        className={style.target}
                        style={area(surface)}
                      />
                    ))}
                </>
              )}
            </div>
            <div className={style.buildTools}>
              <div
                className={style.picker}
                role='group'
                aria-label={t.choosePlayer}
              >
                {m.picks.map((p, i) => (
                  <button
                    key={i}
                    type='button'
                    className={style.seat}
                    disabled={!canBuild(i) || !mySeat(i)}
                    aria-pressed={seat === i}
                    onClick={() => setSeat(i)}
                  >
                    <Sprite name={portraits[i].face} />
                    <b style={{ color: seatsArt[i].color }}>{i + 1}</b>
                    {m.done[i]
                      ? t.ready
                      : p && p !== 'pending'
                        ? itemCopy[p.item][0]
                        : t.pass}
                  </button>
                ))}
              </div>
              <div className={style.buildActions}>
                <p
                  role='status'
                  data-invalid={activePreview?.error !== undefined}
                >
                  {activePreview?.error
                    ? errorCopy[activePreview.error]
                    : activePreview
                      ? `${t.valid} (${keyName(activeControls.confirm)})`
                      : t.buildHint}
                </p>
                {selectedPart === 'portal' && (
                  <label className={style.portalDistance}>
                    Portal reach
                    {!online && ' (' + keyName(activeControls.reach) + ')'}
                    <select
                      value={cursors[seat].portalDistance ?? PORTAL_DISTANCE}
                      onChange={(e) => {
                        const portalDistance = Number(e.target.value);
                        updateCursors(
                          pointer.current.cursors.map((point, i) =>
                            i === seat ? { ...point, portalDistance } : point,
                          ),
                        );
                      }}
                    >
                      {portalDistances.map((distance) => (
                        <option key={distance} value={distance}>
                          {distance}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button
                  type='button'
                  onClick={() => rotate(seat)}
                  disabled={
                    !selectedPart || ITEMS[selectedPart].turns.length === 1
                  }
                >
                  {t.rotate}
                  {' ('}
                  {online ? 'R' : keyName(activeControls.sprint)})
                </button>
                <button
                  type='button'
                  onClick={() => rotate(seat, true)}
                  disabled={
                    !selectedPart ||
                    !ITEMS[selectedPart].turns.some(
                      (v) => v === (cursors[seat].turn + 2) % 4,
                    )
                  }
                >
                  {t.flip}
                  {' ('}
                  {keyName(activeControls.flip)})
                </button>
                <button
                  type='button'
                  onClick={() => place(seat, null)}
                  disabled={!canBuild(seat)}
                >
                  {t.pass}
                  {!online && ' (' + keyName(activeControls.pass) + ')'}
                </button>
                <button
                  type='button'
                  className={style.primary}
                  onClick={() => place(seat, cursors[seat])}
                  disabled={!activePreview || Boolean(activePreview.error)}
                >
                  {t.place}
                  {!online && ' (' + keyName(activeControls.confirm) + ')'}
                </button>
              </div>
            </div>
          </>
        )}

        {m?.phase === 'countdown' && (
          <div className={style.center} role='status'>
            <div className={style.count}>
              {m.tieAttempt && <p>{t.firstToFinish}</p>}
              <strong>{timer}</strong>
            </div>
          </div>
        )}

        {m?.phase === 'race' && (
          <div className={style.raceSeats}>
            {m.race.active.map((i) => {
              const p = m.race.players[i];
              const raceKeys = raceKeyLabel(controls[online ? 0 : i]);
              const coins = Object.values(m.race.collected).filter(
                (value) => value === i,
              ).length;
              return (
                <span key={i} style={{ borderColor: seatsArt[i].color }}>
                  <b>{names[i]}</b>
                  {p.pose === 'dead'
                    ? m.race.postmortem[i] !== null
                      ? t.postmortem
                      : t.dead
                    : p.pose === 'finish'
                      ? t.finish
                      : online
                        ? i === online.session.seat
                          ? raceKeys
                          : onlineView?.connected.includes(i)
                            ? t.racer
                            : 'Disconnected'
                        : raceKeys}
                  {coins > 0 && (
                    <small>
                      {t.coin} × {coins}
                    </small>
                  )}
                </span>
              );
            })}
            {online && onlineView && (
              <span className={style.connection} aria-label='Online connection'>
                {onlineView.relayed?.length ? 'HTTPS relay' : 'WebRTC'}
                {onlineView.latency !== null && <> · {onlineView.latency} ms</>}
              </span>
            )}
          </div>
        )}

        {m?.phase === 'result' && (
          <div className={style.center}>
            <div className={style.sign} role='status'>
              <span>{phaseCopy.result}</span>
              <strong>{outcomeCopy[m.outcome]}</strong>
            </div>
          </div>
        )}

        {m?.phase === 'score' && (
          <div className={style.center}>
            <div className={`${style.paper} ${style.scores}`}>
              <h2>{phaseCopy.score}</h2>
              <p>
                {m.awards.some((awards) => awards.length > 0)
                  ? t.bonus
                  : outcomeCopy[m.outcome]}
              </p>
              {m.scores.map((events, i) => {
                const max = Math.max(
                  m.rules.target,
                  ...m.scores.map(scoreTotal),
                );
                const latest = m.awards[i];
                const runner = m.race.players[i];
                const status =
                  runner.pose === 'finish'
                    ? t.finish
                    : runner.pose === 'dead'
                      ? m.race.postmortem[i] !== null
                        ? t.postmortem
                        : t.dead
                      : t.timeout;
                return (
                  <div key={i} className={style.scoreRow}>
                    <Sprite name={portraits[i].face} />
                    <div>
                      <div className={style.scoreName}>
                        <strong>{names[i]}</strong>
                        <span>{status}</span>
                        <b>
                          {scoreTotal(events)} / {m.rules.target}
                        </b>
                      </div>
                      {m.streaks[i] >= 2 &&
                        (m.rules.scoring?.points?.comeback ?? SCORE.comeback) >
                          0 && <small>{t.underdog}</small>}
                      <div
                        className={style.scoreBar}
                        aria-label={`${scoreTotal(events)} / ${m.rules.target}`}
                      >
                        {events.map((e, j) => (
                          <span
                            key={j}
                            title={`${categoryCopy[e.category]} +${e.points}`}
                            data-new={e.round === m.round || undefined}
                            style={{
                              width: `${(e.points / max) * 100}%`,
                              backgroundColor: categoryColor[e.category],
                            }}
                          />
                        ))}
                        <i
                          style={{ left: `${(m.rules.target / max) * 100}%` }}
                        />
                      </div>
                      {latest.length > 0 && (
                        <div className={style.legend}>
                          {latest.map((e, j) => (
                            <span key={j}>
                              <i
                                style={{
                                  background: categoryColor[e.category],
                                }}
                              />
                              {categoryCopy[e.category]} +{e.points}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {m?.phase === 'victory' && (
          <div className={style.center}>
            <div className={style.sign}>
              <span>{m.winners.length > 1 ? t.tied : phaseCopy.victory}</span>
              <strong>{m.winners.map((i) => names[i]).join(' & ')}</strong>
              {(!online || (online.authority && !m.departed.length)) && (
                <button className={style.primary} type='button' onClick={begin}>
                  {t.rematch}
                </button>
              )}
            </div>
          </div>
        )}

        {isPaused && (
          <div className={`${style.center} ${style.pause}`}>
            <div className={style.paper}>
              <h2>{copy.pause}</h2>
              <button type='button' onClick={togglePause}>
                {copy.resume}
              </button>
            </div>
          </div>
        )}
        {online &&
          onlineView &&
          !online.authority &&
          (!onlineView.connected.includes(0) || onlineView.lost) && (
            <div className={`${style.center} ${style.pause}`}>
              <div className={style.paper} role='status'>
                <p>Disconnected from the host. You have left the match.</p>
                <button type='button' className='ml-2' onClick={onBack}>
                  {copy.leave}
                </button>
              </div>
            </div>
          )}
      </section>
      {leaving && (
        <ConfirmDialog
          title={t.leave}
          message={t.leaveBody}
          confirmLabel={copy.leave}
          cancelLabel={copy.stay}
          onConfirm={onBack}
          onCancel={() => {
            live.current.leaving = false;
            setLeaving(false);
          }}
        />
      )}
    </div>
  );
}
