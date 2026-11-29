'use client';

import dynamic from 'next/dynamic';
import { useState, useSyncExternalStore } from 'react';

import { codeSchema } from './net/admission';
import Practice from './Practice';

const Party = dynamic(() => import('./Party'), { ssr: false });
const OnlineRoom = dynamic(() => import('./net/OnlineRoom'), { ssr: false });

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
  const [mode, setMode] = useState<'practice' | 'local' | 'online' | null>(
    null,
  );
  const screen = mode ?? (invite ? 'online' : 'practice');
  if (screen === 'online')
    return <OnlineRoom invite={invite} onBack={() => setMode('practice')} />;
  if (screen === 'local') return <Party onBack={() => setMode('practice')} />;
  return (
    <Practice
      onParty={() => setMode('local')}
      onOnline={() => setMode('online')}
    />
  );
}
