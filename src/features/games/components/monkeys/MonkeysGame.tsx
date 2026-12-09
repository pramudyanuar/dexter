'use client';

import { ArrowRight, Compass, DoorOpen } from 'lucide-react';
import * as React from 'react';

import styles from './monkey-lobby.module.css';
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
import RoomNotice, { AdminMenu } from '@/features/rooms/components/RoomNotice';
import { useRoom } from '@/features/rooms/useRoom';

function Monkeys({
  r,
  live,
}: {
  r: ReturnType<typeof useRoom<MonkeyView | WorkshopView>>;
  live: boolean;
}) {
  const [voiceMatch, setVoiceMatch] = React.useState<string | null>(null);
  if (!r.session) return <StartMenu r={r} />;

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
  const workshop = 'round' in view;
  return (
    <>
      <div className={live ? workshopStyles.roomControls : undefined}>
        <RoomNotice
          room={r.room}
          you={r.session.you}
          receivedAt={r.receivedAt}
          onKick={workshop ? undefined : r.kick}
          busy={r.busy}
          code={r.session.code}
          onLeave={live ? undefined : leave}
          quiet={live}
          inline={live}
        />
      </div>
      {workshop ? (
        <WorkshopTable
          key={view.round}
          r={r}
          view={view}
          live={live}
          onLeave={leave}
          roomAdmin={
            r.room.host === r.session.you && !r.room.out[r.session.you] ? (
              <AdminMenu
                room={r.room}
                you={r.session.you}
                busy={r.busy}
                onKick={r.kick}
                code={r.session.code}
                inline
              />
            ) : null
          }
          consent={voiceMatch === view.match}
          enableVoice={() => setVoiceMatch(view.match)}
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

function StartMenu({ r }: { r: ReturnType<typeof useRoom> }) {
  const [open, setOpen] = React.useState(() =>
    new URLSearchParams(window.location.search).has('room'),
  );
  const roomEntry = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (open)
      roomEntry.current?.querySelector<HTMLInputElement>('input')?.focus();
  }, [open]);
  return (
    <section
      id='monkeys-room-entry'
      className={styles.startMenu}
      aria-labelledby='monkeys-start'
    >
      <div className={styles.startArtwork} aria-hidden='true'>
        <div className={styles.startCase}>
          <div className={styles.startLid}>
            <Compass />
          </div>
          <div className={styles.startPanel}>
            <i />
            <i />
            <i />
          </div>
        </div>
      </div>
      <div className={styles.startContent}>
        <h1 id='monkeys-start'>
          Three
          <br />
          Monkeys
        </h1>
        <p>Three roles. One case.</p>
        {!open && (
          <button
            className={styles.menuPlay}
            type='button'
            onClick={() => setOpen(true)}
          >
            <DoorOpen aria-hidden='true' /> Play{' '}
            <ArrowRight aria-hidden='true' />
          </button>
        )}
      </div>
      {open && (
        <div className={styles.startRoom} ref={roomEntry}>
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
            publicRoomsUrl='/api/rooms?game=monkeys'
          />
        </div>
      )}
    </section>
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
