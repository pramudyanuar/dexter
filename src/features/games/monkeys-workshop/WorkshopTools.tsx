import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Hand,
  Hash,
  MicOff,
  Moon,
  MousePointer2,
  Repeat2,
  Sun,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import * as React from 'react';

import styles from './tools.module.css';

import { handPose } from './gestures';
import {
  mazeWalls,
  rulebookInstruction,
  rulebookSpread,
  type Rules,
} from './shared';

const glyphs = {
  count: Hash,
  'thumbs-up': ThumbsUp,
  'thumbs-down': ThumbsDown,
  left: ArrowLeft,
  right: ArrowRight,
  up: ArrowUp,
  down: ArrowDown,
  point: MousePointer2,
  sun: Sun,
  moon: Moon,
  both: Repeat2,
  repeat: Repeat2,
  wave: Hand,
  quiet: MicOff,
  middle: Hand,
  confused: CircleHelp,
};

import { signalGroups } from './signal-groups';

export const gestureIcon = (sign: string) => glyphs[handPose(sign).kind];

export function WorkshopSignals({
  title,
  signs,
  disabled,
  last,
  send,
  demo = false,
}: {
  title: string;
  signs: readonly string[];
  disabled?: boolean;
  last?: string;
  send: (sign: string) => void;
  demo?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [category, setCategory] = React.useState('');
  const trigger = React.useRef<HTMLButtonElement>(null);
  const id = React.useId();
  const sections = signalGroups(signs);
  const section =
    sections.find((group) => group.id === category) ?? sections[0];
  if (!section) return null;

  return (
    <section
      className={styles.signals}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }}
    >
      <button
        ref={trigger}
        type='button'
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <Hand size={19} aria-hidden='true' /> {title}
        <ChevronRight size={17} aria-hidden='true' className={styles.chevron} />
      </button>
      <div id={id} className={styles.selector} hidden={!open}>
        {sections.length > 1 && (
          <div
            className={styles.categories}
            role='group'
            aria-label={demo ? 'Kategori gestur' : 'Gesture category'}
          >
            {sections.map((group) => (
              <button
                type='button'
                key={group.id}
                aria-pressed={section.id === group.id}
                onClick={() => setCategory(group.id)}
              >
                {group.label}
              </button>
            ))}
          </div>
        )}
        <div className={styles.choices} role='group' aria-label={title}>
          {section.signs.map((sign) => {
            const Icon = gestureIcon(sign);
            return (
              <button
                type='button'
                key={sign}
                disabled={disabled}
                data-selected={sign === last}
                onClick={() => send(sign)}
              >
                <Icon size={18} aria-hidden='true' /> {sign}
              </button>
            );
          })}
        </div>
      </div>
      {last && (
        <p className={styles.sent} role={demo ? 'status' : undefined}>
          {demo ? 'Gestur' : 'Last sent'} · <strong>{last}</strong>
        </p>
      )}
    </section>
  );
}

export function RulebookMaps({ maps }: { maps: string[] }) {
  return (
    <div className='grid grid-cols-2 gap-3'>
      {maps.map((map, index) => (
        <figure key={index}>
          <figcaption>Map {index + 1}</figcaption>
          <svg
            viewBox='-0.2 -0.2 6.4 5.4'
            aria-label={'Maze map ' + (index + 1)}
            role='img'
          >
            <path
              fill='none'
              stroke='currentColor'
              strokeWidth='0.1'
              d={mazeWalls(map)
                .map(
                  ([x, y, x2, y2]) => 'M' + x + ' ' + y + 'L' + x2 + ' ' + y2,
                )
                .join(' ')}
            />
          </svg>
        </figure>
      ))}
    </div>
  );
}

export function RulebookTable({
  table,
}: {
  table: NonNullable<ReturnType<typeof rulebookSpread>['table']>;
}) {
  return (
    <table className='w-full text-center'>
      <thead>
        <tr>
          {table.headers.map((column) => (
            <th key={column} scope='col'>
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map(([row, ...cells]) => (
          <tr key={row}>
            <th scope='row'>{row}</th>
            {cells.map((cell, index) => (
              <td key={table.headers[index + 1]}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function WorkshopBook({
  active,
  titles,
  rules,
  open,
  setOpen,
  turnTo,
  demo = false,
  reduced = false,
}: {
  active: number;
  titles: string[];
  rules: Rules;
  open: boolean;
  setOpen: (open: boolean) => void;
  turnTo: (index: number) => void;
  demo?: boolean;
  reduced?: boolean;
}) {
  const id = React.useId();
  const trigger = React.useRef<HTMLButtonElement>(null);
  const previous = demo ? 'Halaman sebelumnya' : 'Previous page';
  const next = demo ? 'Halaman berikutnya' : 'Next page';
  const instruction = rulebookSpread(rulebookInstruction(rules));
  return (
    <section
      className={styles.book}
      data-reduced={reduced}
      aria-label={demo ? 'Buku aturan' : 'Workshop rulebook'}
      onKeyDown={(event) => {
        if (!open) return;
        if (event.key === 'Escape') {
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
        if (event.target instanceof HTMLSelectElement) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          turnTo(
            Math.min(
              titles.length - 1,
              Math.max(0, active + (event.key === 'ArrowRight' ? 1 : -1)),
            ),
          );
        }
      }}
    >
      <button
        ref={trigger}
        type='button'
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <BookOpen size={19} aria-hidden='true' />{' '}
        {demo
          ? open
            ? 'Tutup buku aturan'
            : 'Buka buku aturan'
          : open
            ? 'Close rulebook'
            : 'Open rulebook'}
        <ChevronRight size={17} aria-hidden='true' className={styles.chevron} />
      </button>
      <div id={id} hidden={!open} className={styles.spread}>
        <div className={styles.bookNav}>
          <button
            type='button'
            aria-label={previous}
            aria-disabled={active === 0}
            onClick={() => active > 0 && turnTo(active - 1)}
          >
            <ChevronLeft size={21} aria-hidden='true' />
          </button>
          <select
            aria-label={demo ? 'Pilih halaman panel' : 'Go to panel page'}
            value={active}
            onChange={(event) => turnTo(Number(event.target.value))}
          >
            {titles.map((title, index) => (
              <option key={index} value={index}>
                {title}
              </option>
            ))}
          </select>
          <button
            type='button'
            aria-label={next}
            aria-disabled={active === titles.length - 1}
            onClick={() => active < titles.length - 1 && turnTo(active + 1)}
          >
            <ChevronRight size={21} aria-hidden='true' />
          </button>
        </div>
        <p className={styles.pageCount} role='status'>
          {demo ? 'Halaman' : 'Page'} {active + 1} / {titles.length}
        </p>
        <article className={styles.page} key={active}>
          <h3>{titles[active]}</h3>
          <p>{instruction.text}</p>
          {instruction.notes && <p>{instruction.notes}</p>}
          {instruction.table && <RulebookTable table={instruction.table} />}
          {instruction.maps.length > 0 && (
            <RulebookMaps maps={instruction.maps} />
          )}
        </article>
      </div>
    </section>
  );
}
