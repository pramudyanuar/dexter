'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import useStoredState from '@/hooks/useStoredState';

import TopNav from '@/components/TopNav';

import {
  GAME_CATEGORIES,
  type GameEntry,
  GAMES,
} from '@/features/games/catalog';
import GameArt from '@/features/games/components/GameArt';
import GameShell from '@/features/games/components/GameShell';
import {
  GAME_VISITS_KEY,
  LAST_GAME_KEY,
} from '@/features/games/components/RememberGame';
import {
  discoverGames,
  type DiscoveryCategory,
  discoveryShelves,
  FEATURED_GAME_IDS,
  gameById,
  gameDetailHref,
  hasSoloMode,
  type PlayFilter,
  readGameVisits,
} from '@/features/games/discovery';
import {
  CraftBunting,
  CraftIcon,
  CraftTape,
  type TapeTone,
} from '@/features/games/papercraft/CraftDecor';

const categoryOptions: [DiscoveryCategory, string][] = [
  ['all', 'Semua game'],
  ...(Object.entries(GAME_CATEGORIES) as [DiscoveryCategory, string][]),
  ['multiplayer', 'Multiplayer'],
];

function LibraryCard({ game }: { game: GameEntry }) {
  const modeLabel = game.online
    ? hasSoloMode(game)
      ? 'Solo + online'
      : 'Online'
    : 'Solo';
  const modeTone = game.online
    ? hasSoloMode(game)
      ? 'bg-[#2BAA92] text-[#3B281B]'
      : 'bg-[#FF8A61] text-[#3B281B]'
    : 'bg-[#FFD666] text-[#3B281B]';

  return (
    <li className='paper-panel group relative flex h-full flex-col overflow-hidden transition-[box-shadow,border-color] duration-200 hover:border-ink hover:shadow-[inset_0_1px_0_var(--craft-panel-highlight),0_6px_0_var(--craft-edge),0_14px_24px_var(--craft-shadow-deep)]'>
      <div className='relative aspect-[8/5] overflow-hidden border-b-2 border-line-strong bg-paper'>
        <GameArt id={game.id} />
        <span
          className={`absolute right-2 bottom-2 rounded-md border border-[#3B281B] px-2 py-0.5 text-xs font-extrabold shadow-[0_2px_0_rgba(59,40,27,0.22)] ${modeTone}`}
        >
          {modeLabel}
        </span>
      </div>
      <div className='flex flex-1 flex-col gap-1.5 p-3 sm:p-4'>
        <h3 className='text-base font-black text-ink'>{game.title}</h3>
        <span className='flex items-center gap-1.5 text-xs font-bold text-mute'>
          <CraftIcon name='users' className='size-3.5' /> {game.players} pemain
        </span>
        <p className='mt-0.5 line-clamp-2 text-sm text-mute'>
          {game.description}
        </p>
        <div className='mt-auto flex flex-wrap items-center gap-2 pt-2'>
          <Link
            href={game.href}
            aria-label={`Main ${game.title}`}
            className='paper-btn paper-btn-teal min-h-11 px-3 text-sm after:absolute after:inset-0 after:rounded-xl after:content-[""]'
          >
            Main <CraftIcon name='arrow' className='size-4' />
          </Link>
          <Link
            href={gameDetailHref(game.id)}
            aria-label={`Info ${game.title}`}
            className='paper-btn paper-btn-cream relative z-10 min-h-11 px-3 text-sm'
          >
            Info
          </Link>
        </div>
      </div>
    </li>
  );
}

function Shelf({
  title,
  games,
  recent,
  wide,
  tone = 'yellow',
}: {
  title: string;
  games: readonly GameEntry[];
  recent?: boolean;
  wide?: boolean;
  tone?: TapeTone;
}) {
  return (
    <section aria-label={title} className='paper-panel min-w-0 p-4 pt-5'>
      <h2 className='-mt-8 mb-3'>
        <CraftTape tone={tone} className='text-sm'>
          {title}
        </CraftTape>
      </h2>
      <div className={`grid gap-2 ${wide ? 'md:grid-cols-3 md:gap-3' : ''}`}>
        {games.map((game) => (
          <Link
            key={game.id}
            href={game.href}
            aria-label={recent ? `Lanjut main ${game.title}` : undefined}
            className='group flex min-h-12 items-center gap-3 rounded-xl border-2 border-transparent bg-paper/75 px-2 py-1.5 transition-all hover:border-line-strong hover:bg-[#FFD666]/35'
          >
            <span
              aria-hidden
              className='flex h-10 w-16 shrink-0 items-center overflow-hidden rounded-lg border-2 border-line-strong bg-paper'
            >
              <GameArt id={game.id} />
            </span>
            <span className='min-w-0 flex-1 text-sm font-extrabold text-ink'>
              {game.title}
            </span>
            <span className='shrink-0 text-xs font-bold text-mute'>
              {game.players} pemain
            </span>
            <CraftIcon
              name='arrow'
              className='size-4 shrink-0 text-accent transition-transform group-hover:translate-x-0.5'
            />
          </Link>
        ))}
      </div>
    </section>
  );
}

export default function GameDiscovery() {
  const router = useRouter();
  const [last] = useStoredState<string | null>(LAST_GAME_KEY, null);
  const [rawVisits] = useStoredState<unknown>(GAME_VISITS_KEY, null);
  const [featureId, setFeatureId] = React.useState<string>(
    FEATURED_GAME_IDS[0],
  );
  const [query, setQuery] = React.useState('');
  const [category, setCategory] = React.useState<DiscoveryCategory>('all');
  const [mode, setMode] = React.useState<PlayFilter>('all');
  const taps = React.useRef({ count: 0, at: 0 });

  const onTitleTap = () => {
    const now = Date.now();
    const tap = taps.current;
    tap.count = now - tap.at < 700 ? tap.count + 1 : 1;
    tap.at = now;
    if (tap.count >= 3) {
      tap.count = 0;
      router.push('/apps');
    }
  };

  const featured = gameById(featureId)!;
  const { recent, popular, recommended } = discoveryShelves(
    readGameVisits(rawVisits),
    last,
  );
  const shown = discoverGames(query, category, mode);
  const modeOptions: [PlayFilter, string][] = [
    ['all', 'Semua mode'],
    ['solo', 'Sendiri'],
    ['online', 'Bareng teman'],
  ];

  return (
    <GameShell menu title='Dexter Arcade'>
      <CraftBunting className='-mx-4 -mt-6 mb-3 h-8 w-[calc(100%+2rem)] sm:h-10' />
      <TopNav />

      <header className='mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8'>
        <div>
          <div className='flex items-center gap-3'>
            <CraftIcon name='crown' className='size-9 shrink-0 sm:size-12' />
            <h1
              onClick={onTitleTap}
              className='text-4xl leading-none font-black tracking-tight text-ink select-none sm:text-6xl'
            >
              Dexter Arcade
            </h1>
          </div>
          <p className='mt-3 text-sm font-semibold text-mute sm:text-base'>
            Pilih game, main sendiri atau ajak teman di dunia diorama kertas.
          </p>
        </div>
        <div className='flex flex-wrap gap-2.5'>
          <a href='#library-title' className='paper-btn paper-btn-yellow'>
            Jelajahi game
          </a>
          <Link href='/games/leaderboard' className='paper-btn paper-btn-cream'>
            <CraftIcon name='trophy' className='size-4' />
            Leaderboard
          </Link>
        </div>
      </header>

      <section
        aria-label='Game pilihan'
        className='paper-panel overflow-hidden'
      >
        <div className='grid md:grid-cols-[1fr_1.35fr]'>
          <div className='flex flex-col justify-center p-6 sm:p-9'>
            <div className='mb-3'>
              <CraftTape tone='teal' className='text-xs sm:text-sm'>
                <CraftIcon name='gamepad' className='size-4' /> Pilihan Dexter
              </CraftTape>
            </div>
            <h2 className='text-4xl leading-none font-black tracking-tight text-ink sm:text-5xl'>
              {featured.title}
            </h2>
            <p className='mt-3 max-w-md text-base text-mute'>
              {featured.description}
            </p>
            <div className='mt-5 flex flex-wrap items-center gap-3'>
              <Link
                href={featured.href}
                aria-label={`Main ${featured.title}`}
                className='paper-btn paper-btn-teal'
              >
                Main <CraftIcon name='arrow' className='size-4' />
              </Link>
              <Link
                href={gameDetailHref(featured.id)}
                aria-label={`Info ${featured.title}`}
                className='paper-btn paper-btn-cream'
              >
                Info
              </Link>
              <span className='flex items-center gap-1.5 rounded-lg border border-line-strong bg-paper px-2.5 py-1.5 text-sm font-bold text-ink'>
                <CraftIcon name='users' className='size-4' /> {featured.players}{' '}
                pemain
              </span>
            </div>
          </div>
          <div className='order-first aspect-[8/4] border-b-2 border-line-strong bg-paper p-2 md:order-last md:aspect-auto md:h-80 md:border-b-0 md:border-l-2'>
            <div className='size-full overflow-hidden rounded-lg border-2 border-line bg-paper'>
              <GameArt id={featured.id} />
            </div>
          </div>
        </div>
        <div
          role='group'
          aria-label='Pilih game unggulan'
          className='flex flex-wrap gap-2 border-t-2 border-line-strong bg-surface px-4 py-3 sm:px-6'
        >
          {FEATURED_GAME_IDS.map((id) => (
            <button
              key={id}
              type='button'
              aria-pressed={id === featureId}
              onClick={() => setFeatureId(id)}
              className={`min-h-10 rounded-lg border-2 px-3 text-sm font-extrabold transition-all ${
                id === featureId
                  ? 'border-b-3 border-[#3B281B] bg-[#FFD666] text-[#3B281B] shadow-[0_2px_0_var(--craft-brown-deep)]'
                  : 'border-line-strong bg-card text-ink hover:border-ink hover:bg-surface'
              }`}
            >
              {gameById(id)?.title}
            </button>
          ))}
        </div>
      </section>

      <div className='my-10 grid gap-8 md:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]'>
        {recent.length > 0 && (
          <Shelf title='Terakhir dibuka' games={recent} recent tone='coral' />
        )}
        {popular.length > 0 && (
          <Shelf
            title='Populer di perangkat ini'
            games={popular}
            tone='yellow'
          />
        )}
        <Shelf
          title='Rekomendasi'
          games={recommended}
          wide={!recent.length && !popular.length}
          tone='green'
        />
      </div>

      <section
        aria-labelledby='library-title'
        className='paper-kraft p-4 sm:p-6'
      >
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <h2
            id='library-title'
            tabIndex={-1}
            className='scroll-mt-6 text-2xl font-black tracking-tight text-ink sm:text-3xl'
          >
            <CraftTape tone='yellow' className='text-lg sm:text-xl'>
              Koleksi game
            </CraftTape>
          </h2>
          <label className='relative w-full sm:w-80'>
            <span className='sr-only'>Cari game</span>
            <CraftIcon
              name='search'
              className='pointer-events-none absolute top-3.5 left-3 size-5'
            />
            <input
              type='search'
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder='Cari judul, kategori, atau mode'
              className='min-h-12 w-full pr-3 !pl-11 text-base placeholder:text-mute'
            />
          </label>
        </div>
        <div
          role='group'
          aria-label='Kategori game'
          className='mt-4 flex flex-wrap gap-2'
        >
          {categoryOptions.map(([id, label]) => (
            <button
              key={id}
              type='button'
              aria-pressed={category === id}
              onClick={() => setCategory(id)}
              className={`min-h-11 rounded-lg border-2 px-3 text-sm font-extrabold transition-all ${
                category === id
                  ? 'border-b-3 border-[#3B281B] bg-[#1A6E5E] text-[#FFF8EA] shadow-[0_2px_0_var(--craft-brown-deep)]'
                  : 'border-line-strong bg-card text-ink hover:border-ink hover:bg-[#FFD666]/35'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className='mt-4 flex flex-wrap items-center justify-between gap-3 border-y-2 border-dashed border-line-strong/60 py-2.5'>
          <div
            role='group'
            aria-label='Mode bermain'
            className='flex flex-wrap gap-1.5'
          >
            {modeOptions.map(([id, label]) => (
              <button
                key={id}
                type='button'
                aria-pressed={mode === id}
                onClick={() => setMode(id)}
                className={`min-h-10 rounded-lg border-2 px-3 text-sm font-bold transition-colors ${
                  mode === id
                    ? 'border-[#3B281B] bg-[#FFD666] text-[#3B281B]'
                    : 'border-transparent bg-card/60 text-ink hover:border-line-strong hover:bg-card'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className='text-sm font-bold text-ink' aria-live='polite'>
            {shown.length} dari {GAMES.length} game
          </p>
        </div>
        {shown.length ? (
          <ul
            aria-label='Daftar game'
            className='mt-5 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5'
          >
            {shown.map((game) => (
              <LibraryCard key={game.id} game={game} />
            ))}
          </ul>
        ) : (
          <div className='paper-panel mt-4 px-3 py-12 text-center'>
            <p className='font-bold text-ink'>Tidak ada game yang cocok.</p>
            <button
              type='button'
              onClick={() => {
                setQuery('');
                setCategory('all');
                setMode('all');
              }}
              className='paper-btn paper-btn-yellow mt-3 text-sm'
            >
              Reset pencarian
            </button>
          </div>
        )}
      </section>
    </GameShell>
  );
}
