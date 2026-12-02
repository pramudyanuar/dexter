'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import PlayerNameControl from '@/features/games/components/PlayerNamePrompt';
import { CraftThemeToggle } from '@/features/games/papercraft/CraftTheme';

const NAV_ITEMS = [
  { href: '/games', label: 'Games' },
  { href: '/tools', label: 'Tools' },
  { href: '/ai', label: 'AI' },
] as const;

export default function TopNav() {
  const pathname = usePathname();
  const isGames = pathname === '/games' || pathname.startsWith('/games/');
  const isTools = pathname === '/tools' || pathname.startsWith('/tools/');

  return (
    <nav
      aria-label='Navigasi utama'
      className='mb-5 flex flex-wrap items-center justify-between gap-2'
    >
      <div className='inline-flex items-center gap-1 rounded-xl border-2 border-line-strong bg-surface p-1 shadow-[0_3px_0_var(--craft-brown-deep)]'>
        {NAV_ITEMS.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`rounded-lg px-4 py-1.5 text-sm font-bold transition-colors ${
                active
                  ? 'border border-[#3B281B] bg-[#FFD666] text-[#3B281B] shadow-[0_2px_0_var(--craft-brown-deep)]'
                  : 'text-mute hover:bg-card/70 hover:text-ink'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>

      {(isGames || isTools) && (
        <div className='flex items-center gap-2'>
          <CraftThemeToggle />
          {isGames && (
            <PlayerNameControl promptOnFirstVisit={pathname === '/games'} />
          )}
        </div>
      )}
    </nav>
  );
}
