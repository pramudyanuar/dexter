'use client';

import * as React from 'react';

import { useLang } from '@/features/games/components/lang';

/** Copy text to the clipboard and say what was copied for a moment. */
export function useCopy() {
  const [copied, setCopied] = React.useState('');
  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(''), 1500);
    } catch {
      // clipboard unavailable (e.g. insecure context)
    }
  };
  return { copied, copy };
}

export const inviteLink = (code: string) =>
  `${window.location.origin}${window.location.pathname}?room=${code}`;

const small =
  'rounded-lg border-2 border-line-strong border-b-3 bg-card px-2.5 py-1 text-xs font-bold text-ink transition-colors hover:border-ink hover:bg-[#FFD666] hover:text-[#3B281B] active:translate-y-0.5';

/** The room code (tap to copy), anything game-specific, and a way out. */
export default function RoomBar({
  code,
  share,
  right,
  onLeave,
  leaveDisabled,
}: {
  code: string;
  /** Also offer to copy the invite link (while players are still joining) */
  share: boolean;
  right?: React.ReactNode;
  onLeave: () => void;
  leaveDisabled?: boolean;
}) {
  const { copied, copy } = useCopy();
  const en = useLang() === 'en';

  return (
    <div className='paper-panel mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3.5 py-2.5 text-sm'>
      <button
        type='button'
        onClick={() => copy('code', code)}
        aria-label={en ? `Copy room code ${code}` : `Salin kode room ${code}`}
        className='group flex items-center gap-2 text-left'
      >
        <span className='text-xs font-bold text-mute'>
          {en ? 'Room' : 'Room'}
        </span>
        <span className='rounded-md border border-[#3B281B] bg-[#FFD666] px-2 py-0.5 font-mono text-sm font-black tracking-[0.18em] text-[#3B281B]'>
          {code}
        </span>
        <span className='hidden text-xs text-[var(--mute)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 sm:inline'>
          {copied === 'code'
            ? en
              ? 'copied'
              : 'tersalin'
            : en
              ? 'copy'
              : 'salin'}
        </span>
      </button>

      {right && <div className='text-xs'>{right}</div>}

      {share && (
        <button
          type='button'
          onClick={() => copy('link', inviteLink(code))}
          className={small}
        >
          {copied === 'link'
            ? en
              ? 'Link copied'
              : 'Link tersalin'
            : en
              ? 'Copy link'
              : 'Salin link'}
        </button>
      )}
      <button
        type='button'
        onClick={onLeave}
        disabled={leaveDisabled}
        className={`${small} hover:border-err hover:text-err`}
      >
        {en ? 'Leave room' : 'Keluar room'}
      </button>
    </div>
  );
}
