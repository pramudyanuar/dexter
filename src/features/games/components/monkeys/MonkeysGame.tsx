'use client';

import * as React from 'react';

import styles from '@/features/games/monkeys-workshop/preview.module.css';
import workshopStyles from '@/features/games/monkeys-workshop/workshop.module.css';

import useMounted from '@/hooks/useMounted';

import GameShell from '@/features/games/components/GameShell';
import { LangProvider } from '@/features/games/components/lang';
import MonkeyLobby from '@/features/games/components/monkeys/MonkeyLobby';
import MonkeyTable from '@/features/games/components/monkeys/MonkeyTable';
import type { MonkeyView } from '@/features/games/logic/monkeys';
import type { WorkshopView } from '@/features/games/monkeys-workshop/game';
import WorkshopTable from '@/features/games/monkeys-workshop/WorkshopTable';
import { Removed } from '@/features/rooms/components/RoomGate';
import RoomLobby from '@/features/rooms/components/RoomLobby';
import RoomNotice from '@/features/rooms/components/RoomNotice';
import { useRoom } from '@/features/rooms/useRoom';

function Monkeys({
  r,
  live,
}: {
  r: ReturnType<typeof useRoom<MonkeyView | WorkshopView>>;
  live: boolean;
}) {
  if (!r.session) {
    return (
      <section
        id='monkeys-room-entry'
        className={styles.entry}
        aria-label='Masuk room Three Monkeys'
      >
        <RoomLobby
          compact
          heading='Buat atau gabung room'
          blurb='Bagikan kode room ke dua teman, atau masuk dengan kode dari host.'
          busy={r.busy}
          error={r.error}
          name={r.name}
          onName={r.setName}
          onCreate={r.create}
          onJoin={r.join}
        />
      </section>
    );
  }

  if (r.room && r.room.seat === null) return <Removed r={r} />;

  if (!r.room) {
    return (
      <p className='py-16 text-center text-sm text-[var(--mute)]' role='status'>
        Connecting…
      </p>
    );
  }
  if (r.room.status === 'waiting') return <MonkeyLobby r={r} />;

  const view = r.room.state;
  if (!view) {
    return (
      <p className='py-16 text-center text-sm text-[var(--mute)]' role='status'>
        Arming the bomb…
      </p>
    );
  }

  const leave = () => {
    if ('round' in view && r.room?.status === 'playing') {
      void r
        .moveOrThrow({ t: 'leave-case', round: view.round })
        .then(r.leave, r.leave);
    } else {
      r.leave();
    }
  };
  return (
    <>
      <div className={live ? workshopStyles.roomControls : undefined}>
        <RoomNotice
          room={r.room}
          you={r.session.you}
          receivedAt={r.receivedAt}
          onKick={r.kick}
          busy={r.busy}
          code={r.session.code}
          onLeave={live ? undefined : leave}
          quiet={live}
          inline={live}
        />
      </div>
      {'round' in view ? (
        <WorkshopTable
          key={view.round}
          r={r}
          view={view}
          live={live}
          onLeave={leave}
        />
      ) : (
        <MonkeyTable
          r={r as ReturnType<typeof useRoom<MonkeyView>>}
          view={view}
        />
      )}
    </>
  );
}

export default function MonkeysGame() {
  const mounted = useMounted();
  const r = useRoom<MonkeyView | WorkshopView>('monkeys');
  const view = r.room?.state;
  const inLobby =
    r.session && r.room?.status === 'waiting' && r.room.seat !== null;
  const live = Boolean(
    mounted &&
    r.session &&
    r.room?.seat !== null &&
    view &&
    'round' in view &&
    (view.phase === 'countdown' || view.phase === 'playing'),
  );
  return (
    <GameShell
      name='monkeys'
      fluid
      fullscreen={live}
      showBugReport={!live && !inLobby}
    >
      {mounted ? (
        <LangProvider value='en'>
          <Monkeys r={r} live={live} />
        </LangProvider>
      ) : null}
    </GameShell>
  );
}
