import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Compass,
  Hand,
  RotateCcw,
  ScanEye,
  X,
} from 'lucide-react';
import * as React from 'react';

import styles from './tools.module.css';

import type { Role } from '@/features/games/logic/monkeys-config';

import type { Cabin, Signal } from './shared';
import { signalGroups } from './signal-groups';
import {
  stationFace,
  stationNames,
  type StationProps,
  type Surface,
} from './station-face';
import { gestureIcon, RulebookMaps, RulebookTable } from './WorkshopTools';
import WorkshopViewport from './WorkshopViewport';
import type { Palette } from './world-surface';

export type View = 'seat' | Surface | Role;

interface StageProps extends StationProps {
  cabin?: Cabin;
  reduced: boolean;
  event?: { seq: number; module: number; type: string } | null;
  phase: string;
  talking: boolean;
  speakers?: readonly Role[];
  powerInterrupted?: boolean;
  palette?: Palette;
  onUnavailable: () => void;
  lowerEmote?: () => void;
}

const seats = Object.keys(stationNames) as Role[];

export default function WorkshopStage(props: StageProps) {
  const [view, setView] = React.useState<View>(
    props.role === 'mute' &&
      !props.demo &&
      (props.phase === 'countdown' || props.phase === 'playing')
      ? 'book'
      : 'seat',
  );
  const [wheel, setWheel] = React.useState(false);
  const [bookIndex, setBookIndex] = React.useState(false);
  const [channelIndex, setChannel] = React.useState(0);
  const [category, setCategory] = React.useState('');
  const [page, setPage] = React.useState(0);
  const [choice, setChoice] = React.useState<string>();
  const [history, setHistory] = React.useState(false);
  const [replayed, setReplayed] = React.useState<{
    signal: Signal;
    count: number;
  }>();
  const [flash, setFlash] = React.useState<{ active: number; index: number }>();
  const [focused, setFocused] = React.useState<string>();
  const [focusModule, setFocusModule] = React.useState<number>();
  const [pressed, setPressed] = React.useState<string>();
  const stage = React.useRef<HTMLDivElement>(null);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const wheelTitle = React.useRef<HTMLHeadingElement>(null);
  const lastFocused = React.useRef<HTMLButtonElement>(null);
  const holding = React.useRef(false);
  const selectedGesture = React.useRef<string | undefined>(undefined);
  const wheelId = React.useId();
  const marks = props.clue?.marks.length ?? 0;
  React.useEffect(() => {
    if (!flash || props.reduced || flash.active !== props.active) return;
    const next = flash.index + 1;
    const timer = setTimeout(
      () => setFlash(next < marks ? { ...flash, index: next } : undefined),
      600,
    );
    return () => clearTimeout(timer);
  }, [flash, marks, props.active, props.reduced]);

  const look = (next: View) => {
    setFocusModule(undefined);
    setView(next);
  };
  const face = stationFace(
    { ...props, bookIndex, setBookIndex },
    {
      pulse:
        !props.reduced && flash?.active === props.active ? flash.index : null,
      inspect: look,
      replayClue: () => setFlash({ active: props.active, index: 0 }),
    },
  );
  const progress = face.modules[props.active]?.status;
  const channel = props.channels?.[channelIndex];
  const emotes = channel?.label === 'Emotes';
  const groups = channel ? signalGroups(channel.signs) : [];
  const group = groups.find(({ id }) => id === category) ?? groups[0];
  const recent = props.signals
    .filter((signal) => signal.startedAt === undefined)
    .slice(-8)
    .reverse();
  const pageSize = emotes ? 10 : 8;
  const pageCount = Math.max(
    1,
    Math.ceil((group?.signs.length ?? 0) / pageSize),
  );
  const items = history
    ? recent
    : (group?.signs.slice(page * pageSize, (page + 1) * pageSize) ?? []);
  const canSignal = Boolean(props.channels?.length || recent.length);
  const chooseGesture = (sign: string | undefined) => {
    selectedGesture.current = sign;
    setChoice(sign);
  };
  const closeWheel = () => {
    holding.current = false;
    setWheel(false);
    chooseGesture(undefined);
    trigger.current?.focus({ preventScroll: true });
  };
  const toggleWheel = () => {
    if (wheel) {
      closeWheel();
      return;
    }
    setHistory(!channel);
    setWheel(true);
  };
  const sendEmote = (sign: string | undefined) => {
    if (sign && channel?.signs.includes(sign) && !props.locked)
      channel.send(sign);
    closeWheel();
  };
  React.useEffect(() => {
    if (wheel) wheelTitle.current?.focus({ preventScroll: true });
  }, [wheel]);

  const turn = (direction: 1 | -1) => {
    const button = face.buttons.find(
      ({ id }) => id === (direction === 1 ? 'book-next' : 'book-prev'),
    );
    if (button && !button.disabled) button.press();
  };

  return (
    <div
      ref={stage}
      className={styles.stage}
      data-view={view}
      data-role={props.role}
      data-reduced={props.reduced}
      onKeyUp={(event) => {
        if (event.key.toLowerCase() === 'e' && holding.current) {
          event.preventDefault();
          sendEmote(selectedGesture.current);
        }
      }}
      onKeyDown={(event) => {
        if (event.defaultPrevented) return;
        if (event.key === 'Escape') {
          if (wheel) closeWheel();
          else if (view !== 'seat') {
            look('seat');
            lastFocused.current?.focus({ preventScroll: true });
          } else return;
          event.preventDefault();
          return;
        }
        if (
          event.ctrlKey ||
          event.altKey ||
          event.metaKey ||
          (event.target instanceof HTMLElement &&
            event.target.closest('input, select, textarea, [contenteditable]'))
        )
          return;
        const key = event.key.toLowerCase();
        if (
          key === 'e' &&
          props.channels?.[0]?.label === 'Emotes' &&
          !wheel &&
          !event.repeat &&
          !props.locked
        ) {
          event.preventDefault();
          if (channelIndex !== 0) {
            setChannel(0);
            setCategory('');
            setPage(0);
          }
          holding.current = true;
          setHistory(false);
          setWheel(true);
          return;
        }
        if ((key === 'e' || key === 'g') && canSignal && !event.repeat) {
          event.preventDefault();
          toggleWheel();
          return;
        }
        if (key === 'f' && !wheel && face.book && !event.repeat) {
          event.preventDefault();
          face.buttons.find(({ id }) => id === 'book-toggle')?.press();
          return;
        }
        if (
          !wheel &&
          face.book &&
          props.bookOpen &&
          ['a', 'd', 'arrowleft', 'arrowright'].includes(key)
        ) {
          event.preventDefault();
          if (view !== 'book') look('book');
          turn(key === 'a' || key === 'arrowleft' ? -1 : 1);
        }
      }}
    >
      <WorkshopViewport
        role={props.role}
        cabin={props.cabin}
        active={props.active}
        bookOpen={props.bookOpen}
        signals={props.signals}
        replay={replayed}
        event={props.event}
        phase={props.phase}
        talking={props.talking}
        speakers={props.speakers}
        powerInterrupted={props.powerInterrupted}
        palette={props.palette}
        reduced={props.reduced}
        face={face}
        inspectModule={focusModule ?? props.active}
        view={view}
        focused={focused}
        pressed={pressed}
        onLook={look}
        onUnavailable={props.onUnavailable}
      />
      <div className={styles.sceneDock}>
        {view !== 'seat' && (
          <button
            type='button'
            className={styles.return}
            onClick={() => look('seat')}
          >
            <ArrowLeft size={17} /> Back to seat
          </button>
        )}
        {view === 'seat' &&
          (face.book || (props.role !== 'mute' && props.labels.length > 0)) && (
            <button
              type='button'
              onClick={() =>
                face.book && !props.bookOpen
                  ? face.buttons.find(({ id }) => id === 'book-toggle')?.press()
                  : look(face.surface)
              }
            >
              {face.book ? <BookOpen size={18} /> : <ScanEye size={18} />}
              {face.book ? 'Read rulebook' : 'Inspect'}
            </button>
          )}
        {((view === 'book' && props.bookOpen && face.book) ||
          view === 'machine' ||
          view === 'instrument') &&
          props.role !== 'blind' &&
          props.labels.length > 1 && (
            <select
              className={styles.moduleSelect}
              aria-label={
                view === 'book' ? 'Go to rulebook section' : 'Inspect panel'
              }
              value={props.active}
              onChange={(event) => {
                setFocusModule(undefined);
                props.focus(Number(event.target.value));
              }}
            >
              {props.labels.map((name, index) => (
                <option value={index} key={name}>
                  {name}
                  {props.layout[index]?.solved ? ' ✓' : ''}
                </option>
              ))}
            </select>
          )}
        {view === 'seat' && (
          <details className={styles.look}>
            <summary aria-label='Look toward a teammate'>
              <Compass size={19} />
            </summary>
            <div>
              {seats
                .filter((role) => role !== props.role)
                .map((role) => (
                  <button
                    type='button'
                    key={role}
                    onClick={(event) => {
                      event.currentTarget
                        .closest('details')
                        ?.removeAttribute('open');
                      look(role);
                    }}
                  >
                    {stationNames[role]}
                  </button>
                ))}
            </div>
          </details>
        )}
        {canSignal && (
          <button
            ref={trigger}
            type='button'
            aria-controls={wheelId}
            aria-expanded={wheel}
            className={styles.radioTrigger}
            onClick={toggleWheel}
          >
            <Hand size={18} /> Gestures
          </button>
        )}
        {props.lowerEmote && (
          <button
            type='button'
            className={styles.radioTrigger}
            disabled={props.locked}
            onClick={() => {
              props.lowerEmote?.();
              trigger.current?.focus({ preventScroll: true });
            }}
          >
            Lower hands
          </button>
        )}
      </div>
      {view === 'book' && props.bookOpen && face.book && (
        <details className={styles.pageReader}>
          <summary>Larger text</summary>
          <div>
            {face.text
              .filter(
                ({ style, text, maps, table }) =>
                  style === 'paper' && (text || maps?.length || table),
              )
              .map(({ heading, text, x, z, maps, table }) => (
                <section key={x + ':' + z}>
                  {heading && <h2>{heading}</h2>}
                  {text && <p>{text}</p>}
                  {maps?.length ? <RulebookMaps maps={maps} /> : null}
                  {table && <RulebookTable table={table} />}
                </section>
              ))}
          </div>
        </details>
      )}
      {wheel && (
        <div
          className={styles.wheelShade}
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) closeWheel();
          }}
        >
          <section
            className={styles.wheel}
            id={wheelId}
            aria-labelledby={wheelId + '-title'}
          >
            <h2 ref={wheelTitle} tabIndex={-1} id={wheelId + '-title'}>
              {history ? 'Replay a gesture' : channel?.label}
            </h2>
            <button
              className={styles.wheelClose}
              aria-label='Close gestures'
              type='button'
              onClick={closeWheel}
            >
              <X size={19} />
            </button>
            {!history && (props.channels?.length ?? 0) > 1 && (
              <div className={styles.wheelChoices}>
                {props.channels?.map(({ label }, index) => (
                  <button
                    type='button'
                    key={label}
                    aria-pressed={index === channelIndex}
                    onClick={() => {
                      setChannel(index);
                      setCategory('');
                      setPage(0);
                      chooseGesture(undefined);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <div
              className={styles.orbit}
              data-emotes={emotes}
              onPointerMove={(event) => {
                if (!holding.current || !items.length || history) return;
                const { left, top, width, height } =
                  event.currentTarget.getBoundingClientRect();
                const x = event.clientX - left - width / 2;
                const y = event.clientY - top - height / 2;
                const angle = (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI);
                const sector =
                  Math.round((angle * items.length) / (2 * Math.PI)) %
                  items.length;
                const sign = items[sector];
                chooseGesture(
                  Math.hypot(x, y) < width * 0.11 || typeof sign !== 'string'
                    ? undefined
                    : sign,
                );
              }}
            >
              {items.map((item, index) => {
                const angle = (index / items.length) * Math.PI * 2;
                const sign = typeof item === 'string' ? item : item.sign;
                const Icon = gestureIcon(sign);
                return (
                  <button
                    type='button'
                    className={styles.orbitItem}
                    key={typeof item === 'string' ? item : item.seq}
                    data-sign={sign}
                    aria-label={
                      typeof item === 'string'
                        ? emotes
                          ? sign
                          : undefined
                        : 'Replay ' +
                          sign +
                          ' from ' +
                          stationNames[item.from] +
                          ', panel ' +
                          (item.module + 1)
                    }
                    aria-pressed={!history ? sign === choice : undefined}
                    style={{
                      left: 50 + Math.sin(angle) * 37 + '%',
                      top: 50 - Math.cos(angle) * 37 + '%',
                    }}
                    onClick={(event) => {
                      if (typeof item === 'string') {
                        if (emotes && event.detail > 0 && !holding.current) {
                          sendEmote(item);
                          return;
                        }
                        chooseGesture(item);
                        return;
                      }
                      setReplayed((previous) => ({
                        signal: item,
                        count: (previous?.count ?? 0) + 1,
                      }));
                      if (item.from !== props.role) look(item.from);
                      closeWheel();
                    }}
                  >
                    {emotes && group?.id !== 'number' ? (
                      <Icon size={23} aria-hidden='true' />
                    ) : (
                      sign
                    )}
                  </button>
                );
              })}
              <div className={styles.hub}>
                {history ? (
                  <RotateCcw size={25} aria-hidden='true' />
                ) : (
                  <button
                    type='button'
                    disabled={!choice || props.locked}
                    onClick={() => {
                      if (
                        !choice ||
                        !channel?.signs.includes(choice) ||
                        props.locked
                      )
                        return;
                      channel.send(choice);
                      closeWheel();
                    }}
                  >
                    <Hand size={21} />
                    {choice
                      ? (emotes ? 'Hold ' : 'Send ') + choice
                      : 'Pick a sign'}
                  </button>
                )}
              </div>
            </div>
            {!history && (
              <div className={styles.wheelChoices}>
                {groups.map(({ id, label }) => (
                  <button
                    type='button'
                    key={id}
                    aria-pressed={group?.id === id}
                    onClick={() => {
                      setCategory(id);
                      setPage(0);
                      chooseGesture(undefined);
                    }}
                  >
                    {label}
                  </button>
                ))}
                {pageCount > 1 && (
                  <button
                    type='button'
                    aria-label='More gestures'
                    onClick={() => {
                      setPage((page + 1) % pageCount);
                      chooseGesture(undefined);
                    }}
                  >
                    <ArrowRight size={17} />
                  </button>
                )}
              </div>
            )}
            {recent.length > 0 && channel && (
              <button
                type='button'
                className={styles.history}
                onClick={() => setHistory(!history)}
              >
                {history ? <Hand size={16} /> : <RotateCcw size={16} />}
                {history ? 'Send a gesture' : 'Recent gestures'}
              </button>
            )}
          </section>
        </div>
      )}
      {face.status && (
        <p
          key={face.status}
          role='status'
          className={props.role === 'blind' ? 'sr-only' : styles.sceneStatus}
        >
          {face.status}
        </p>
      )}
      <div
        className={styles.sceneAccess}
        role='group'
        aria-label={props.demo ? 'Kontrol bengkel 3D' : '3D workshop controls'}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setFocused(undefined);
            setPressed(undefined);
          }
        }}
      >
        {face.buttons.map((button) => (
          <button
            key={button.id}
            data-object={button.id}
            type='button'
            aria-disabled={button.disabled || undefined}
            aria-pressed={button.selected}
            aria-expanded={button.expanded}
            onFocus={() => {
              setFocused(button.id);
              if (button.control && button.module !== undefined) {
                setView('machine');
                setFocusModule(button.module);
              } else if (view !== 'seat' && view !== button.surface) {
                look(button.surface);
              }
              lastFocused.current = null;
              const rect = stage.current?.getBoundingClientRect();
              if (rect && (rect.bottom < 0 || rect.top >= window.innerHeight)) {
                stage.current?.scrollIntoView({ block: 'nearest' });
              }
            }}
            onKeyDown={(event) => {
              if (
                !button.disabled &&
                (event.key === ' ' || event.key === 'Enter')
              )
                setPressed(button.id);
            }}
            onKeyUp={() => setPressed(undefined)}
            onBlur={() => setPressed(undefined)}
            onClick={(event) => {
              if (button.disabled) return;
              lastFocused.current = event.currentTarget;
              button.press();
            }}
          >
            {button.name ?? button.label}
          </button>
        ))}
        <div aria-live='polite' aria-atomic='true'>
          {progress && (
            <p>
              Panel {props.active + 1} · {progress}
            </p>
          )}
          {face.book && props.bookOpen && <p>{props.labels[props.active]}</p>}
          {face.text
            .filter(({ style }) => style === 'paper')
            .map(({ heading, text, x, z }) => (
              <p key={x + ':' + z}>
                <strong>{heading}</strong> {text}
              </p>
            ))}
        </div>
        {face.timer && <p>Time remaining {face.timer}</p>}
        {props.role === 'blind' &&
          face.modules.map((mount, module) =>
            mount.text
              .filter(
                ({ text }) =>
                  text && (module !== props.active || text !== progress),
              )
              .map(({ text, x, z }) => (
                <p key={module + ':' + x + ':' + z}>
                  Panel {module + 1} · {text}
                </p>
              )),
          )}
        {face.text
          .filter(({ style }) => style !== 'paper')
          .map(({ text, x, z }) => (
            <p key={x + ':' + z}>{text}</p>
          ))}
      </div>
    </div>
  );
}
