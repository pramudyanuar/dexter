'use client';

import Link from 'next/link';
import * as React from 'react';

import TopNav from '@/components/TopNav';

import DocumentTitle from '@/features/games/components/DocumentTitle';
import {
  CraftBunting,
  CraftIcon,
  CraftTape,
} from '@/features/games/papercraft/CraftDecor';
import { ToolEntry, TOOLS } from '@/features/tools/catalog';
import ToolArt from '@/features/tools/components/ToolArt';

type Filter = 'all' | 'sharing' | 'utility';

function ToolCard({ tool, index }: { tool: ToolEntry; index: number }) {
  return (
    <li
      className='a-slide-up h-full'
      style={{ animationDelay: `${Math.min(index, 12) * 25}ms` }}
    >
      <Link
        href={tool.href}
        aria-label={`${tool.title}: ${tool.description}`}
        className='paper-panel group flex h-full flex-col overflow-hidden transition-[box-shadow,border-color] duration-200 outline-none hover:border-ink hover:shadow-[inset_0_1px_0_var(--craft-panel-highlight),0_6px_0_var(--craft-edge),0_14px_24px_var(--craft-shadow-deep)] focus-visible:border-accent'
      >
        <div className='relative aspect-[8/5] overflow-hidden border-b-2 border-line-strong bg-paper'>
          <ToolArt id={tool.id} />
          {tool.badge && (
            <span className='absolute top-2 left-2 rounded-md border border-[#3B281B] bg-[#FFD666] px-2 py-0.5 text-[11px] font-extrabold tracking-wide text-[#3B281B] shadow-[0_2px_0_rgba(59,40,27,0.2)]'>
              {tool.badge}
            </span>
          )}
        </div>
        <div className='flex flex-1 flex-col px-3.5 py-3'>
          <span className='font-extrabold text-ink'>{tool.title}</span>
          <span className='mt-0.5 font-mono text-xs font-semibold text-accent'>
            {tool.href}
          </span>
          <p className='mt-2 line-clamp-2 text-[13px] leading-snug text-mute'>
            {tool.description}
          </p>
        </div>
      </Link>
    </li>
  );
}

export default function ToolsPage() {
  const [filter, setFilter] = React.useState<Filter>('all');

  const shown = TOOLS.filter((t) => filter === 'all' || t.category === filter);

  const chips: { id: Filter; label: string; count: number }[] = [
    { id: 'all', label: 'Semua', count: TOOLS.length },
    {
      id: 'sharing',
      label: 'Berbagi',
      count: TOOLS.filter((t) => t.category === 'sharing').length,
    },
    {
      id: 'utility',
      label: 'Utilitas',
      count: TOOLS.filter((t) => t.category === 'utility').length,
    },
  ];

  return (
    <div className='games-ui flex min-h-dvh flex-col overflow-x-clip text-[15px] text-ink'>
      <DocumentTitle title='Tools' />

      <main className='mx-auto flex w-full max-w-[1600px] flex-1 flex-col px-4 pt-6 pb-8 sm:px-6 lg:px-10'>
        <CraftBunting className='-mx-4 -mt-6 mb-3 h-8 w-[calc(100%+2rem)] sm:h-10' />
        <TopNav />

        <header className='mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between'>
          <div>
            <div className='flex items-center gap-3'>
              <CraftIcon
                name='pinwheel'
                className='size-9 shrink-0 sm:size-11'
              />
              <h1 className='text-4xl leading-none font-black tracking-tight text-ink sm:text-5xl'>
                Tools
              </h1>
            </div>
            <p className='mt-2.5 text-sm font-semibold text-mute sm:text-base'>
              Papan copy-paste antar device, generator QR, dev tools, kompresor
              gambar, dan AI chat.
            </p>
          </div>

          <div
            role='group'
            aria-label='Filter'
            className='flex flex-wrap gap-2'
          >
            {chips.map((chip) => (
              <button
                key={chip.id}
                type='button'
                aria-pressed={filter === chip.id}
                onClick={() => setFilter(chip.id)}
                className={`min-h-11 rounded-lg border-2 px-3.5 py-1.5 text-sm font-extrabold transition-colors ${
                  filter === chip.id
                    ? 'border-b-3 border-[#3B281B] bg-[#1A6E5E] text-[#FFF8EA] shadow-[0_2px_0_var(--craft-brown-deep)]'
                    : 'border-line-strong bg-card text-ink hover:border-ink hover:bg-[#FFD666]/35'
                }`}
              >
                {chip.label} <span className='opacity-75'>{chip.count}</span>
              </button>
            ))}
          </div>
        </header>

        <section aria-label='Daftar tools' className='paper-kraft p-4 sm:p-6'>
          <div className='mb-4 flex items-center justify-between gap-3'>
            <CraftTape tone='teal' className='text-sm sm:text-base'>
              Kotak Perkakas
            </CraftTape>
            <p className='text-sm font-bold text-ink' aria-live='polite'>
              {shown.length} dari {TOOLS.length} tools
            </p>
          </div>

          <ul className='grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5'>
            {shown.map((tool, i) => (
              <ToolCard key={tool.id} tool={tool} index={i} />
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
