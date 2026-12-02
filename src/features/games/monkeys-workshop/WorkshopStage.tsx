import * as React from 'react';

import styles from './tools.module.css';

import type { Signal } from './shared';
import { type Station, stationFace, type StationProps } from './station-face';
import WorkshopViewport from './WorkshopViewport';

interface StageProps extends StationProps {
  reduced: boolean;
  event?: { seq: number; module: number; type: string } | null;
  phase: string;
  talking: boolean;
  onUnavailable: () => void;
}

export default function WorkshopStage(props: StageProps) {
  const [station, setStation] = React.useState<Station>('case');
  const [channel, setChannel] = React.useState(0);
  const [category, setCategory] = React.useState('');
  const [page, setPage] = React.useState(0);
  const [choice, setChoice] = React.useState<string>();
  const [replayed, setReplayed] = React.useState<{
    signal: Signal;
    count: number;
  }>();
  const [flash, setFlash] = React.useState<{ active: number; index: number }>();
  const [focused, setFocused] = React.useState<string>();
  const [pressed, setPressed] = React.useState<string>();
  const mirror = React.useRef<HTMLDivElement>(null);
  const stage = React.useRef<HTMLDivElement>(null);
  const restore = React.useRef<string | null>(null);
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
  const face = stationFace(props, {
    station,
    channel,
    category,
    page,
    pulse:
      !props.reduced && flash?.active === props.active ? flash.index : null,
    choice,
    selectedSignal: replayed?.signal,
    setStation,
    setChannel: (next) => {
      setChannel(next);
      setCategory('');
      setPage(0);
      setChoice(undefined);
    },
    setCategory: (next) => {
      setCategory(next);
      setPage(0);
      setChoice(undefined);
    },
    setPage,
    setChoice,
    replay: (signal) => {
      setStation('gesture');
      setReplayed((previous) => ({
        signal,
        count: (previous?.count ?? 0) + 1,
      }));
    },
    replayClue: () => setFlash({ active: props.active, index: 0 }),
  });
  React.useLayoutEffect(() => {
    if (!restore.current) return;
    const buttons = Array.from(
      mirror.current?.querySelectorAll('button') ?? [],
    );
    const next =
      buttons.find((button) => button.dataset.object === restore.current) ??
      buttons.find((button) => button.dataset.object === 'station-case');
    restore.current = null;
    next?.focus({ preventScroll: true });
  });
  return (
    <div ref={stage} className={styles.stage}>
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
        focused={focused}
        pressed={pressed}
        onUnavailable={props.onUnavailable}
      />
      <div
        ref={mirror}
        className={styles.sceneAccess}
        role='group'
        aria-label={props.demo ? 'Kontrol bengkel 3D' : '3D workshop controls'}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setFocused(undefined);
            setPressed(undefined);
          }
        }}
        onKeyDown={(event) => {
          if (face.station !== 'case' || !face.book || !props.bookOpen) return;
          if (event.key === 'Escape') {
            event.preventDefault();
            restore.current = 'book-toggle';
            props.setBookOpen(false);
          }
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            const next = face.buttons.find(
              ({ id }) =>
                id === (event.key === 'ArrowLeft' ? 'book-prev' : 'book-next'),
            );
            if (next && !next.disabled) next.press();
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
              const rect = stage.current?.getBoundingClientRect();
              if (rect && (rect.bottom < 0 || rect.top >= window.innerHeight)) {
                stage.current?.scrollIntoView({ block: 'nearest' });
              }
            }}
            onKeyDown={(event) => {
              if (
                !button.disabled &&
                (event.key === ' ' || event.key === 'Enter')
              ) {
                setPressed(button.id);
              }
            }}
            onKeyUp={() => setPressed(undefined)}
            onBlur={() => setPressed(undefined)}
            onClick={() => {
              if (button.disabled) return;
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
            .map(({ heading, text }) => (
              <p key={heading}>
                <strong>{heading}</strong> {text}
              </p>
            ))}
        </div>
        <p role='status'>{face.status}</p>
        {face.text
          .filter(
            ({ style, text }) =>
              style !== 'paper' &&
              text !== face.status &&
              !(face.book && text === props.labels[props.active]),
          )
          .map(({ text, x, z }) => (
            <p key={x + ':' + z}>{text}</p>
          ))}
      </div>
    </div>
  );
}
