import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Hand,
  Hash,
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
  wave: Hand,
};

const groups = [
  {
    id: 'quick',
    label: 'Quick',
    signs: [
      'Sun',
      'Moon',
      'Point',
      'Yes',
      'No',
      'Repeat',
      'Leaf',
      'Star',
      'Wave',
    ],
  },
  {
    id: 'direction',
    label: 'Direction',
    signs: [
      'Up',
      'Down',
      'Left',
      'Right',
      'Forward',
      'Reverse',
      'Rotate left',
      'Rotate right',
      'Mirror rows',
      'Mirror columns',
    ],
  },
  {
    id: 'action',
    label: 'Action',
    signs: [
      'Set',
      'Tap',
      'Place',
      'Confirm',
      'Clear',
      'On',
      'Off',
      'Add',
      'Subtract',
      'Double',
      'Oldest',
      'Smallest',
    ],
  },
] as const;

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
  const sections = [
    ...groups.map((group) => ({
      ...group,
      signs: signs.filter((sign) => group.signs.some((item) => item === sign)),
    })),
    {
      id: 'number',
      label: 'Number',
      signs: signs.filter((sign) => /^\d+$/.test(sign)),
    },
  ].filter((group) => group.signs.length);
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
            const Icon = glyphs[handPose(sign).kind];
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
  rules: readonly [string, string];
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
        <div className={styles.pages} key={active}>
          {([Sun, Moon] as const).map((Icon, index) => (
            <div key={index} className={styles.page}>
              <h3>
                <Icon size={20} aria-hidden='true' /> {index ? 'Moon' : 'Sun'}
              </h3>
              <p>{rules[index]}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
