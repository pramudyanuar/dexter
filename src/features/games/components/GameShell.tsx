import Link from 'next/link';
import * as React from 'react';

import GameBugReport from '@/features/game-bugs/components/GameBugReport';
import { GAME_PAGES } from '@/features/games/catalog';
import DocumentTitle from '@/features/games/components/DocumentTitle';
import FitBox from '@/features/games/components/FitBox';
import RememberGame from '@/features/games/components/RememberGame';
import Splash from '@/features/games/components/Splash';
import { CraftDeskScenery } from '@/features/games/papercraft/CraftDecor';
import { CraftThemeToggle } from '@/features/games/papercraft/CraftTheme';

/** The frame shared by the games: plain and dark. The games are public. */
export default function GameShell({
  name,
  title,
  children,
  wide,
  menu,
  fluid,
  xwide,
  fit,
  fitSceneryWidth,
  fullscreen,
  bugReportFooter,
  className = '',
  showBack = true,
}: {
  /** The game's route name (e.g. `uno`); omit on the menu page. */
  name?: string;
  /** Browser title for discovery pages without a game session. */
  title?: string;
  children: React.ReactNode;
  /** Wider column, for boards that need the room. */
  wide?: boolean;
  /** The games list itself: widest column, and no way "back" from it. */
  menu?: boolean;
  /** Fills the width; the page sets its own column (and leaves room for the docked chat). */
  fluid?: boolean;
  /** A wide column, centred (for boards that need room but have no side panels). */
  xwide?: boolean;
  /**
   * The game lays itself out in exactly the space there is. Every other game
   * is kept on one screen too, by scaling it down when it would not fit.
   */
  fit?: boolean;
  /** Matching width of a centered game inside a full-width fit layout. */
  fitSceneryWidth?: '4xl' | '5xl' | '6xl';
  /** Edge to edge with no back button: the game supplies its own chrome. */
  fullscreen?: boolean;
  bugReportFooter?: boolean;
  className?: string;
  showBack?: boolean;
}) {
  // pages pass the menu id (e.g. `chess`) or the route (`snake`)
  const game = name
    ? GAME_PAGES.find((g) => g.id === name || g.href === `/games/${name}`)
    : undefined;
  const sceneryWidth = fit
    ? fitSceneryWidth
    : xwide
      ? '7xl'
      : wide
        ? '3xl'
        : '2xl';

  return (
    <div
      className={`games-ui relative flex flex-col overflow-x-clip text-[15px] text-ink ${
        fullscreen ? 'h-dvh overflow-hidden overscroll-none' : 'min-h-dvh'
      } ${className}`}
    >
      {name && !fullscreen && showBack && (
        <Link
          href='/games'
          title='Kembali ke daftar game'
          aria-label='Kembali ke daftar game'
          className='fixed top-3 left-3 z-40 flex size-11 items-center justify-center rounded-xl border-2 border-b-4 border-line-strong bg-card font-bold text-ink shadow-[0_3px_8px_var(--craft-shadow)] transition-[background-color,border-color,color,box-shadow] hover:border-ink hover:bg-[#FFD666] hover:text-[#3B281B] active:translate-y-0.5'
        >
          ←
        </Link>
      )}
      {!fullscreen && !menu && (
        <CraftThemeToggle
          compact
          className={
            name && showBack
              ? 'fixed top-3 left-16 z-40'
              : 'fixed top-3 right-3 z-40'
          }
        />
      )}

      {game && <RememberGame id={game.id} />}
      {name && !bugReportFooter && <GameBugReport game={name} />}
      <DocumentTitle title={title ?? game?.title ?? 'Games'} />
      {game && <Splash id={game.id} title={game.title} />}
      {!fullscreen && !menu && !fluid && sceneryWidth && (
        <CraftDeskScenery
          contentWidth={sceneryWidth}
          aboveFooter={Boolean(name && bugReportFooter)}
        />
      )}

      <main
        className={`relative z-10 mx-auto flex w-full flex-1 flex-col ${
          fullscreen
            ? 'min-h-0 overflow-hidden'
            : fit
              ? 'px-3 pt-14 pb-6 sm:px-6 lg:px-8'
              : menu
                ? 'px-4 pt-6 pb-8 sm:px-6 lg:px-10'
                : 'px-3 pt-14 pb-6 sm:px-6'
        } ${
          fit || fluid || fullscreen
            ? 'max-w-none'
            : xwide
              ? 'max-w-7xl'
              : menu
                ? 'max-w-[1600px]'
                : wide
                  ? 'max-w-3xl'
                  : 'max-w-2xl'
        }`}
      >
        {fit || menu || fullscreen ? children : <FitBox>{children}</FitBox>}
      </main>
      {name && bugReportFooter && (
        <footer className='relative z-10 flex shrink-0 justify-end bg-paper px-3 py-1'>
          <GameBugReport game={name} inline />
        </footer>
      )}
    </div>
  );
}
