'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';

import style from './party.module.css';
import stage from './stage.module.css';

import GameArt from '@/features/games/components/GameArt';
import {
  CraftBunting,
  CraftTape,
} from '@/features/games/papercraft/CraftDecor';

import { codeSchema } from './net/admission';
import Practice from './Practice';

const Party = dynamic(() => import('./Party'), { ssr: false });
const OnlineRoom = dynamic(() => import('./net/OnlineRoom'), { ssr: false });
const CourseSession = dynamic(() => import('./CourseSession'), { ssr: false });

const modes = [
  {
    id: 'online',
    label: 'Online Party',
    detail: 'Create or join a room for 2–6 players.',
  },
  {
    id: 'local',
    label: 'Local Party',
    detail: 'Race together with 2–4 players on one device.',
  },
  {
    id: 'practice',
    label: 'Workshop',
    detail: 'Practice jumps, wall kicks, and movement.',
  },
  {
    id: 'lab',
    label: 'Trap Lab',
    detail: 'Try contraptions and browse the full inventory.',
  },
  {
    id: 'editor',
    label: 'Free Play Editor',
    detail: 'Build, test, and save your own course.',
  },
  {
    id: 'challenge',
    label: 'Challenge Time Trials',
    detail: 'Race built-in courses against your best time.',
  },
] as const;

function subscribe(listener: () => void) {
  window.addEventListener('popstate', listener);
  return () => window.removeEventListener('popstate', listener);
}
function getInvite() {
  return (
    codeSchema.safeParse(
      new URLSearchParams(window.location.search).get('room'),
    ).data ?? null
  );
}

export default function Game() {
  const invite = useSyncExternalStore(subscribe, getInvite, () => null);
  const [mode, setMode] = useState<
    (typeof modes)[number]['id'] | 'home' | null
  >(null);
  const back = () => setMode('home');
  const screen = mode ?? (invite ? 'online' : 'home');
  if (screen === 'online') return <OnlineRoom invite={invite} onBack={back} />;
  if (screen === 'local') return <Party onBack={back} />;
  if (screen === 'editor' || screen === 'challenge')
    return <CourseSession key={screen} mode={screen} onBack={back} />;
  if (screen === 'practice' || screen === 'lab')
    return (
      <Practice
        onParty={() => setMode('local')}
        onOnline={() => setMode('online')}
        onBack={back}
        initialCourse={screen === 'lab' ? 'gallery' : 'workshop'}
      />
    );
  return (
    <div className={`${stage.frame} ${style.lobbyFrame}`}>
      <section
        className={`${style.party} ${style.mainLobby}`}
        aria-label='Trap Tails game modes'
      >
        <div className='mx-auto grid w-full max-w-6xl items-center gap-8 lg:grid-cols-[1.15fr_0.85fr]'>
          <div>
            <CraftBunting className='mb-4 h-7' count={10} />
            <Link href='/games' className={style.libraryLink}>
              ← Game library
            </Link>
            <div className='mb-2'>
              <CraftTape tone='teal' className='text-xs'>
                Handcrafted Papercraft Platformer
              </CraftTape>
            </div>
            <h1>Trap Tails</h1>
            <nav className={style.modes} aria-label='Game modes'>
              {modes.map(({ id, label, detail }) => (
                <button key={id} type='button' onClick={() => setMode(id)}>
                  <strong>{label}</strong>
                  <span>{detail}</span>
                </button>
              ))}
            </nav>
          </div>
          <div className='paper-panel hidden overflow-hidden p-3 lg:block'>
            <div className='aspect-[8/5] overflow-hidden rounded-xl border-2 border-line-strong bg-paper'>
              <GameArt id='trap-tails' />
            </div>
            <p className='mt-3 text-center text-xs font-bold text-mute'>
              Rakit jebakan kertas, lompati dinding kardus, dan balapan sampai
              menara finis!
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
