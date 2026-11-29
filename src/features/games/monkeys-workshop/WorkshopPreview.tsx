'use client';

import dynamic from 'next/dynamic';
import * as React from 'react';

import styles from './preview.module.css';

import type { Role } from '@/features/games/logic/monkeys-config';
import type { Clue, Panel } from '@/features/games/monkeys-workshop/shared';

const Scene = dynamic(() => import('./WorkshopScene'), { ssr: false });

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

export default function WorkshopPreview({
  waiting = false,
}: {
  waiting?: boolean;
}) {
  const [role, setRole] = React.useState<Role>('deaf');
  const [active, setActive] = React.useState(0);
  const [selected, setSelected] = React.useState<number | null>(null);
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
    setActive(index);
    setSelected(null);
  };
  const sample = samples[active];
  const info = roles[role];
  const panel = React.useMemo(
    () => ({ ...sample.panel, selected }),
    [sample, selected],
  );
  const choose = (index: number) => setSelected(index);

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
                setSelected(null);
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
          style={{
            backgroundImage: `url(/games/monkeys/workshop-${info.poster}.webp)`,
          }}
        >
          {!unavailable && (
            <Scene
              role={role}
              active={active}
              count={samples.length}
              panel={role === 'blind' ? panel : undefined}
              clue={role === 'deaf' ? sample.clue : undefined}
              replayCount={0}
              phase='playing'
              talking={false}
              reduced={motion}
              onUnavailable={() => setUnavailable(true)}
              focus={focus}
              operate={(action, index) => {
                if (action === 'tap' && index !== undefined) choose(index);
              }}
            />
          )}
        </div>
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
                  aria-pressed={selected === index}
                  onClick={() => choose(index)}
                >
                  {index + 1}
                </button>
              ))}
            </div>
            <p role='status'>
              {selected === null
                ? 'Pilih satu posisi.'
                : `Posisi ${selected + 1} ditekan.`}
            </p>
          </div>
        )}
        {role === 'mute' && (
          <p className={styles.demoNote}>
            {active === 0
              ? 'Contoh aturan Sun: mulai dari pita bergaris.'
              : 'Contoh aturan Moon: baca simbol dari belakang.'}
          </p>
        )}
        {role === 'deaf' && (
          <p className={styles.demoNote}>
            {sample.clue.badge} · {sample.clue.marks.join(' / ')}
          </p>
        )}
      </div>
    </section>
  );
}
