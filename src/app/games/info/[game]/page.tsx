import { ArrowLeft, Clock3 } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import TopNav from '@/components/TopNav';

import { GAME_CATEGORIES, GAME_PAGES } from '@/features/games/catalog';
import GameArt from '@/features/games/components/GameArt';
import GameShell from '@/features/games/components/GameShell';
import { gameById, gameModes } from '@/features/games/discovery';
import { GAME_HINTS } from '@/features/games/hints';
import { CraftIcon, CraftTape } from '@/features/games/papercraft/CraftDecor';

type Props = { params: Promise<{ game: string }> };

export function generateStaticParams() {
  return GAME_PAGES.map(({ id }) => ({ game: id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const game = gameById((await params).game);
  return game ? { title: game.title, description: game.description } : {};
}

export default async function GameDetailPage({ params }: Props) {
  const game = gameById((await params).game);
  if (!game) notFound();
  const [shortest, longest] = game.minutes;

  return (
    <GameShell menu title={game.title}>
      <TopNav />
      <Link
        href='/games'
        className='paper-btn paper-btn-cream mb-5 w-fit text-sm'
      >
        <ArrowLeft aria-hidden className='size-4' /> Koleksi game
      </Link>
      <article className='paper-panel overflow-hidden'>
        <div className='grid md:grid-cols-[1.15fr_1fr]'>
          <div className='aspect-[8/5] border-b-2 border-line-strong bg-paper p-3 md:aspect-auto md:min-h-72 md:border-r-2 md:border-b-0'>
            <div className='size-full overflow-hidden rounded-lg border-2 border-line bg-paper'>
              <GameArt id={game.id} />
            </div>
          </div>
          <div className='flex flex-col justify-center gap-4 p-6 sm:p-9'>
            <div>
              <CraftTape tone='teal' className='text-xs'>
                {game.categories.map((id) => GAME_CATEGORIES[id]).join(' · ')}
              </CraftTape>
            </div>
            <h1 className='text-4xl font-black tracking-tight text-ink sm:text-5xl'>
              {game.title}
            </h1>
            <p className='text-base text-mute'>{game.description}</p>
            <dl className='flex flex-wrap gap-3 text-sm font-bold text-ink'>
              <div className='flex items-center gap-2 rounded-lg border border-line-strong bg-paper px-3 py-1.5'>
                <CraftIcon name='users' className='size-4' />
                <dt className='sr-only'>Jumlah pemain</dt>
                <dd>{game.players} pemain</dd>
              </div>
              <div className='flex items-center gap-2 rounded-lg border border-line-strong bg-paper px-3 py-1.5'>
                <Clock3 aria-hidden className='size-4 text-accent' />
                <dt className='sr-only'>Perkiraan durasi</dt>
                <dd>
                  ± {shortest}–{longest} menit
                </dd>
              </div>
            </dl>
            <Link
              href={game.href}
              className='paper-btn paper-btn-teal w-fit px-5 text-base'
            >
              Mulai game <CraftIcon name='arrow' className='size-4' />
            </Link>
          </div>
        </div>
        <div className='grid gap-6 border-t-2 border-line-strong bg-surface/65 px-6 py-7 sm:px-9 md:grid-cols-[1.15fr_1fr]'>
          <section aria-labelledby='game-instructions'>
            <h2 id='game-instructions' className='mb-3 text-xl font-black'>
              <CraftTape tone='yellow' className='text-sm'>
                Cara bermain
              </CraftTape>
            </h2>
            {GAME_HINTS[game.id] && (
              <ul className='mt-3 list-disc space-y-2 pl-5 text-ink'>
                {GAME_HINTS[game.id].map((hint) => (
                  <li key={hint}>{hint}</li>
                ))}
              </ul>
            )}
            <p className='mt-4 flex items-start gap-2 rounded-xl border-2 border-line-strong bg-card px-3.5 py-2.5 text-sm text-ink'>
              <CraftIcon name='gamepad' className='mt-0.5 size-5 shrink-0' />
              <span>
                <strong>Kontrol</strong> · {game.controls}
              </span>
            </p>
          </section>
          <section aria-labelledby='game-modes'>
            <h2 id='game-modes' className='mb-3 text-xl font-black'>
              <CraftTape tone='coral' className='text-sm'>
                Mode tersedia
              </CraftTape>
            </h2>
            <ul className='mt-3 flex flex-wrap gap-2'>
              {gameModes(game).map((mode) => (
                <li
                  key={mode}
                  className='rounded-lg border-2 border-line-strong bg-card px-3 py-2 text-sm font-bold text-ink shadow-[0_2px_0_#C9A97C]'
                >
                  {mode}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </article>
    </GameShell>
  );
}
