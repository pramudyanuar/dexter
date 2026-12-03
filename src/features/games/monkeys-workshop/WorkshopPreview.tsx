'use client';

import * as React from 'react';

import styles from './preview.module.css';

import type { Role } from '@/features/games/logic/monkeys-config';
import type {
  Clue,
  Panel,
  Signal,
} from '@/features/games/monkeys-workshop/shared';

import WorkshopStage from './WorkshopStage';
import { WorkshopBook, WorkshopSignals } from './WorkshopTools';

const roles = {
  deaf: {
    label: 'Mata & suara',
    poster: 'eyes',
    description: 'Baca simbol di konsol, minta aturan, lalu arahkan Tangan.',
  },
  blind: {
    label: 'Tangan',
    poster: 'hands',
    description:
      'Hanya Tangan yang bisa menyentuh panel. Coba sentuh pita pada meja.',
  },
  mute: {
    label: 'Manual',
    poster: 'manual',
    description:
      'Baca aturan untuk lencana yang ditanyakan. Kirim jawabannya lewat gestur.',
  },
} as const;

const samples: { panel: Panel; clue: Clue }[] = [
  {
    panel: {
      id: 0,
      family: 'M01',
      solved: false,
      control: 'ribbons',
      size: 4,
      limit: 1,
      values: [],
      selected: null,
    },
    clue: {
      badge: 'Sun',
      prompt: 'Pola pita',
      marks: ['Dot', 'Stripe', 'Wave', 'Ring'],
    },
  },
  {
    panel: {
      id: 1,
      family: 'M02',
      solved: false,
      control: 'keys',
      size: 6,
      limit: 1,
      values: [],
      selected: null,
    },
    clue: {
      badge: 'Moon',
      prompt: 'Simbol tombol',
      marks: ['Leaf', 'Ring', 'Star', 'Wave', 'Cross', 'Fruit'],
    },
  },
];
const rules = [
  [
    'Pilih posisi pita Stripe (bergaris).',
    'Pilih posisi pita Wave (bergelombang).',
  ],
  [
    'Tekan simbol pertama, lalu simbol kedua.',
    'Tekan simbol terakhir, lalu simbol sebelum terakhir.',
  ],
] as const;
const solutions = [[1], [5, 4]];
const demoSigns = [
  'Sun',
  'Moon',
  'Point',
  '1',
  '2',
  '5',
  '6',
  'Yes',
  'No',
  'Reverse',
];

export default function WorkshopPreview({
  waiting = false,
}: {
  waiting?: boolean;
}) {
  const [role, setRole] = React.useState<Role>('deaf');
  const [active, setActive] = React.useState(0);
  const [entries, setEntries] = React.useState<number[][]>([[], []]);
  const choices = entries[active];
  const setChoices = (module: number, next: number[]) =>
    setEntries((previous) =>
      previous.map((entry, index) => (index === module ? next : entry)),
    );
  const [feedback, setFeedback] = React.useState('');
  const [bookOpen, setBookOpen] = React.useState(false);
  const [signals, setSignals] = React.useState<Signal[]>([]);
  const [unavailable, setUnavailable] = React.useState(false);
  const [motion, setMotion] = React.useState(false);
  React.useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setMotion(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const focus = (index: number) => {
    if (active === index) return;
    setActive(index);
    setFeedback('');
  };
  const sample = samples[active];
  const info = roles[role];
  const panels = samples.map(({ panel }, module) => ({
    ...panel,
    solved: entries[module].length === solutions[module].length,
    selected: entries[module].at(-1) ?? null,
  }));
  const solved = panels[active].solved;
  const choose = (module: number, index: number) => {
    const choices = entries[module];
    if (panels[module].solved) return;
    if (solutions[module][choices.length] !== index) {
      setChoices(module, []);
      setFeedback(
        'Posisi ' + (index + 1) + ' belum tepat. Coba lagi dari awal.',
      );
      return;
    }
    setChoices(module, [...choices, index]);
    setFeedback(
      choices.length + 1 === solutions[module].length
        ? 'Panel selesai.'
        : `Posisi ${index + 1} diterima. Pilih posisi berikutnya.`,
    );
  };
  const send = (sign: string) =>
    setSignals((history) => [
      ...history.slice(-7),
      {
        seq: (history.at(-1)?.seq ?? 0) + 1,
        from: 'mute',
        to: 'deaf',
        sign,
        module: active,
      },
    ]);

  return (
    <section className={styles.deck} aria-labelledby='workshop-preview-title'>
      <div className={styles.intro}>
        <p className={styles.eyebrow}>Dexter Arcade / Workshop 2.0</p>
        <h1 id='workshop-preview-title'>Three Monkeys</h1>
        <p className={styles.tagline}>
          Tiga pemain. Satu case. Selesaikan semua puzzle.
        </p>
        {!waiting && (
          <a href='#monkeys-room-entry' className={styles.jump}>
            Buat atau gabung room <span aria-hidden='true'>↓</span>
          </a>
        )}
        <nav className={styles.roles} aria-label='Coba sudut pandang'>
          {(Object.keys(roles) as Role[]).map((id) => (
            <button
              type='button'
              key={id}
              aria-pressed={role === id}
              onClick={() => {
                setRole(id);
              }}
            >
              {roles[id].label}
            </button>
          ))}
        </nav>
        <p className={styles.description}>{info.description}</p>
      </div>
      <div className={styles.console}>
        <div
          className={styles.stage}
          data-silhouette={role === 'blind'}
          style={{
            backgroundImage: `url(/games/monkeys/workshop-${info.poster}.webp)`,
          }}
        >
          {!unavailable && (
            <WorkshopStage
              key={role}
              demo
              role={role}
              active={active}
              labels={
                role === 'mute'
                  ? ['Panel 1 · M01 Pita', 'Panel 2 · M02 Tombol']
                  : ['Panel 1', 'Panel 2']
              }
              layout={panels}
              panels={role === 'blind' ? panels : undefined}
              clue={role === 'deaf' ? sample.clue : undefined}
              rules={role === 'mute' ? rules[active] : undefined}
              status={role === 'blind' ? feedback : undefined}
              signals={role === 'blind' ? [] : signals}
              channels={
                role === 'mute'
                  ? [{ label: 'Kirim ke Mata & suara', signs: demoSigns, send }]
                  : undefined
              }
              bookOpen={bookOpen}
              setBookOpen={setBookOpen}
              resetPanel={(module) => {
                setChoices(module, []);
                setFeedback('');
              }}
              phase='playing'
              talking={false}
              reduced={motion}
              onUnavailable={() => setUnavailable(true)}
              focus={focus}
              operate={(module, action, index) => {
                if (action === 'tap' && index !== undefined)
                  choose(module, index);
              }}
            />
          )}
          {unavailable && (
            <span className={styles.fallback} role='status'>
              Tampilan 2D
            </span>
          )}
        </div>
        {unavailable && (
          <>
            <div className={styles.panelBar}>
              <span>Demo · tanpa room</span>
              <nav className={styles.panels} aria-label='Pilih panel demo'>
                {samples.map(({ panel }, index) => (
                  <button
                    type='button'
                    key={panel.id}
                    aria-pressed={index === active}
                    onClick={() => focus(index)}
                  >
                    Panel {index + 1}
                  </button>
                ))}
              </nav>
            </div>
            {role === 'blind' && (
              <div className={styles.sampleControls}>
                <div className={styles.panels} aria-label='Kontrol panel demo'>
                  {Array.from({ length: sample.panel.size }, (_, index) => (
                    <button
                      key={index}
                      type='button'
                      aria-label={`Posisi ${index + 1}`}
                      aria-pressed={choices.includes(index)}
                      disabled={solved}
                      onClick={() => choose(active, index)}
                    >
                      {index + 1}
                    </button>
                  ))}
                </div>
                <p role='status'>{feedback || 'Pilih satu posisi.'}</p>
                {solved && (
                  <button
                    type='button'
                    onClick={() => {
                      setChoices(active, []);
                      setFeedback('');
                    }}
                  >
                    Ulangi panel
                  </button>
                )}
              </div>
            )}
            {role === 'mute' && (
              <div className={styles.tools}>
                <WorkshopBook
                  active={active}
                  titles={['Panel 1 · M01 Pita', 'Panel 2 · M02 Tombol']}
                  rules={rules[active]}
                  open={bookOpen}
                  setOpen={setBookOpen}
                  turnTo={focus}
                  demo
                />
                <WorkshopSignals
                  title='Pilih gestur'
                  signs={demoSigns}
                  last={signals.at(-1)?.sign}
                  send={send}
                  demo
                />
              </div>
            )}
            {role === 'deaf' && (
              <div className={styles.tools}>
                <p>
                  {sample.clue.badge} · {sample.clue.marks.join(' / ')}
                </p>
                {signals.length > 0 && (
                  <p role='status'>
                    Manual · Panel {(signals.at(-1)?.module ?? 0) + 1} ·{' '}
                    <strong>{signals.at(-1)?.sign}</strong>
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
