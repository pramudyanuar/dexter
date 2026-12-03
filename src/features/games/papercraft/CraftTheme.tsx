'use client';

import * as React from 'react';

import { CraftIcon } from '@/features/games/papercraft/CraftDecor';

export type CraftTheme = 'light' | 'dark';

export const CRAFT_THEME_KEY = 'dexter.craftTheme';
const THEME_EVENT = 'dexter-craft-theme-change';

function readTheme(): CraftTheme {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(CRAFT_THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage read errors (e.g. private mode).
  }
  const attr = document.documentElement.dataset.craftTheme;
  if (attr === 'dark' || attr === 'light') return attr;
  return 'light';
}

function applyTheme(next: CraftTheme) {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.craftTheme = next;
  }
  try {
    window.localStorage.setItem(CRAFT_THEME_KEY, next);
  } catch {
    // Ignore storage write errors.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<CraftTheme>(THEME_EVENT, { detail: next }),
    );
  }
}

function subscribeTheme(onChange: () => void) {
  if (typeof window === 'undefined') return () => undefined;
  const onStorage = (e: StorageEvent) => {
    if (e.key === CRAFT_THEME_KEY) onChange();
  };
  window.addEventListener(THEME_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function useCraftTheme(): [CraftTheme, () => void] {
  const theme = React.useSyncExternalStore<CraftTheme>(
    subscribeTheme,
    readTheme,
    () => 'light',
  );

  React.useEffect(() => {
    document.documentElement.dataset.craftTheme = theme;
  }, [theme]);

  const toggle = React.useCallback(() => {
    const next: CraftTheme = readTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next);
  }, []);

  return [theme, toggle];
}

/**
 * Tactile cardboard theme switch for Light (daylight craft desk) and Dark
 * (midnight craft studio) papercraft modes.
 */
export function CraftThemeToggle({
  compact = false,
  className = '',
}: {
  compact?: boolean;
  className?: string;
}) {
  const [theme, toggle] = useCraftTheme();
  const isDark = theme === 'dark';
  const label = isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap';

  if (compact) {
    return (
      <button
        type='button'
        onClick={toggle}
        aria-label={label}
        aria-pressed={isDark}
        title={label}
        className={`flex size-11 items-center justify-center rounded-xl border-2 border-b-4 border-line-strong bg-card text-ink shadow-[0_3px_8px_var(--craft-shadow)] transition-[background-color,border-color,color,box-shadow] hover:border-ink hover:bg-[#FFD666] hover:text-[#3B281B] active:translate-y-0.5 ${className}`}
      >
        <CraftIcon name={isDark ? 'sun' : 'moon'} className='size-5' />
      </button>
    );
  }

  return (
    <button
      type='button'
      onClick={toggle}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className={`inline-flex min-h-10 items-center gap-2 rounded-xl border-2 border-b-3 border-line-strong bg-card px-3 py-1 text-xs font-extrabold text-ink shadow-[0_2px_0_var(--craft-shadow)] transition-[background-color,border-color,color,box-shadow] hover:border-ink hover:bg-[#FFD666] hover:text-[#3B281B] active:translate-y-0.5 ${className}`}
    >
      <CraftIcon name={isDark ? 'sun' : 'moon'} className='size-4 shrink-0' />
      <span>{isDark ? 'Terang' : 'Gelap'}</span>
    </button>
  );
}
