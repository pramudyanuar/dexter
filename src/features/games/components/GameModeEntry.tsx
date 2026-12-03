import Link from 'next/link';
import * as React from 'react';

import GameArt from '@/features/games/components/GameArt';
import { CraftIcon, CraftTape } from '@/features/games/papercraft/CraftDecor';

export interface GameModeOption {
  id: string;
  title: string;
  badge: string;
  blurb: string;
  highlights: readonly string[];
  meta: string;
  artId: string;
  href?: string;
  onSelect?: () => void;
  cta?: string;
}

export interface GameModeEntryProps {
  eyebrow: string;
  title: string;
  description: string;
  modes: readonly GameModeOption[];
  secondaryLinks?: readonly { label: string; href: string }[];
  footerNote?: React.ReactNode;
}

const cardClass =
  'paper-panel group flex h-full w-full flex-col overflow-hidden text-left transition-[box-shadow,border-color] duration-200 hover:border-ink hover:shadow-[inset_0_1px_0_var(--craft-panel-highlight),0_6px_0_var(--craft-edge),0_14px_24px_var(--craft-shadow-deep)]';

/**
 * Shared mode-selection hub for multi-variant games (e.g. Uno and Snake).
 */
export default function GameModeEntry({
  eyebrow,
  title,
  description,
  modes,
  secondaryLinks,
  footerNote,
}: GameModeEntryProps) {
  return (
    <div className='a-slide-up mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center py-2 sm:py-6'>
      <header className='mb-6 flex flex-wrap items-end justify-between gap-4 border-b-2 border-dashed border-line-strong/60 pb-5'>
        <div>
          <CraftTape tone='teal' className='text-xs'>
            {eyebrow}
          </CraftTape>
          <h1 className='mt-2.5 text-3xl font-black tracking-tight text-ink sm:text-4xl'>
            {title}
          </h1>
          <p className='mt-1.5 max-w-2xl text-sm font-medium text-mute sm:text-base'>
            {description}
          </p>
        </div>
        {secondaryLinks && secondaryLinks.length > 0 && (
          <div className='flex flex-wrap gap-2'>
            {secondaryLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className='paper-btn paper-btn-cream text-sm'
              >
                {link.label}
                <CraftIcon name='arrow' className='size-4 text-accent' />
              </Link>
            ))}
          </div>
        )}
      </header>

      <ul className='grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-5'>
        {modes.map((m) => {
          const content = (
            <>
              <div className='relative aspect-[8/5] w-full overflow-hidden border-b-2 border-line-strong bg-paper'>
                <GameArt id={m.artId} />
                <span className='absolute top-3 right-3 rounded-md border border-[#3B281B] bg-[#FFD666] px-2.5 py-0.5 text-xs font-extrabold text-[#3B281B] shadow-[0_2px_0_rgba(59,40,27,0.22)]'>
                  {m.badge}
                </span>
              </div>
              <div className='flex flex-1 flex-col p-4 sm:p-5'>
                <div className='flex items-baseline justify-between gap-2'>
                  <h2 className='text-xl font-black tracking-tight text-ink'>
                    {m.title}
                  </h2>
                  <span className='shrink-0 text-xs font-bold text-mute'>
                    {m.meta}
                  </span>
                </div>
                <p className='mt-2 text-sm leading-relaxed text-mute'>
                  {m.blurb}
                </p>
                {m.highlights.length > 0 && (
                  <ul className='mt-4 space-y-1.5 border-t-2 border-dashed border-line pt-3 text-xs font-semibold text-ink'>
                    {m.highlights.map((item) => (
                      <li key={item} className='flex items-start gap-2'>
                        <span
                          aria-hidden
                          className='mt-1 size-2 shrink-0 rotate-45 border border-ink bg-[#FF8A61]'
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className='mt-auto pt-4'>
                  <span className='paper-btn paper-btn-teal w-full justify-between text-sm'>
                    <span>{m.cta ?? `Main ${m.title}`}</span>
                    <CraftIcon name='arrow' className='size-4' />
                  </span>
                </div>
              </div>
            </>
          );

          return (
            <li key={m.id} className='flex'>
              {m.href ? (
                <Link href={m.href} className={cardClass}>
                  {content}
                </Link>
              ) : (
                <button
                  type='button'
                  onClick={m.onSelect}
                  className={cardClass}
                >
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {footerNote && (
        <div className='paper-kraft mt-5 flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs font-semibold text-ink sm:text-sm'>
          {footerNote}
        </div>
      )}
    </div>
  );
}
