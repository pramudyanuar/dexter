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

import type { Signal } from './shared';
import { signalGroups } from './signal-groups';
import {
  stationFace,
  stationNames,
  type StationProps,
  type Surface,
} from './station-face';
import WorkshopViewport from './WorkshopViewport';

export type View = 'seat' | Surface | Role;

interface StageProps extends StationProps {
  reduced: boolean;
  event?: { seq: number; module: number; type: string } | null;
  phase: string;
  talking: boolean;
  onUnavailable: () => void;
}

const seats = Object.keys(stationNames) as Role[];

export default function WorkshopStage(props: StageProps) {
  const [view, setView] = React.useState<View>('seat');
  const [wheel, setWheel] = React.useState(false);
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
  const [pressed, setPressed] = React.useState<string>();
  const stage = React.useRef<HTMLDivElement>(null);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const wheelTitle = React.useRef<HTMLHeadingElement>(null);
  const lastFocused = React.useRef<HTMLButtonElement>(null);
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

  const look = (next: View) => setView(next);
  const face = stationFace(props, {
    pulse:
      !props.reduced && flash?.active === props.active ? flash.index : null,
    inspect: look,
    replayClue: () => setFlash({ active: props.active, index: 0 }),
  });
  const channel = props.channels?.[channelIndex];
  const groups = channel ? signalGroups(channel.signs) : [];
  const group = groups.find(({ id }) => id === category) ?? groups[0];
  const recent = props.signals.slice(-8).reverse();
  const pageCount = Math.max(1, Math.ceil((group?.signs.length ?? 0) / 8));
  const items = history
    ? recent
    : (group?.signs.slice(page * 8, page * 8 + 8) ?? []);
  const canSignal = Boolean(props.channels?.length || recent.length);
  const closeWheel = () => {
    setWheel(false);
    setChoice(undefined);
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
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          if (wheel) closeWheel();
          else if (view !== 'seat') {
            look('seat');
            lastFocused.current?.focus({ preventScroll: true });
          } else return;
          event.preventDefault();
        }
        if (
          !wheel &&
          face.book &&
          props.bookOpen &&
          (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
        ) {
          event.preventDefault();
          if (view !== 'book') look('book');
          turn(event.key === 'ArrowLeft' ? -1 : 1);
        }
      }}
    >
      <WorkshopViewport
        role={props.role}
        active={props.active}
        bookOpen={props.bookOpen}
        signals={props.signals}
        replay={replayed}
        event={props.event}
        phase={props.phase}
        talking={props.talking}
        reduced={props.reduced}
        face={face}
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
        {view === 'seat' && props.labels.length > 0 && (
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
      </div>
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
                      setChoice(undefined);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <div className={styles.orbit}>
              {items.map((item, index) => {
                const angle = (index / items.length) * Math.PI * 2;
                const sign = typeof item === 'string' ? item : item.sign;
                return (
                  <button
                    type='button'
                    className={styles.orbitItem}
                    key={typeof item === 'string' ? item : item.seq}
                    data-sign={sign}
                    aria-label={
                      typeof item === 'string'
                        ? undefined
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
                    onClick={() => {
                      if (typeof item === 'string') {
                        setChoice(item);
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
                    {sign}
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
                    {choice ? 'Send ' + choice : 'Pick a sign'}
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
                      setChoice(undefined);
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
                      setChoice(undefined);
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
        <p key={face.status} role='status' className={styles.sceneStatus}>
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
              if (view !== 'seat' && view !== button.surface)
                look(button.surface);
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
          {face.book && props.bookOpen && <p>{props.labels[props.active]}</p>}
          {face.text
            .filter(({ style }) => style === 'paper')
            .map(({ heading, text }, index) => (
              <p key={heading}>
                <strong>{index === 0 ? 'Sun' : 'Moon'}</strong> {text}
              </p>
            ))}
        </div>
        {face.timer && <p>Time remaining {face.timer}</p>}
        {face.text
          .filter(({ style }) => style !== 'paper')
          .map(({ text, x, z }) => (
            <p key={x + ':' + z}>{text}</p>
          ))}
      </div>
    </div>
  );
}
