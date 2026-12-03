'use client';

import * as React from 'react';

import useMounted from '@/hooks/useMounted';
import useStoredState from '@/hooks/useStoredState';

import usePlayerName, {
  PLAYER_NAME_MAX,
} from '@/features/games/hooks/usePlayerName';

/**
 * Prompts first-time visitors on `/games` to set a display name once,
 * and lets returning players view or change it from the top bar.
 */
export function PlayerNameModal({
  initialName,
  onSave,
  onClose,
}: {
  initialName: string;
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = React.useState(initialName);

  const trimmed = draft.trim().slice(0, PLAYER_NAME_MAX);

  return (
    <div
      role='dialog'
      aria-labelledby='player-name-dialog-title'
      className='fixed inset-0 z-50 flex items-center justify-center bg-[#3B281B]/55 p-4'
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!trimmed) return;
          onSave(trimmed);
        }}
        className='paper-panel w-full max-w-sm p-5'
      >
        <h2
          id='player-name-dialog-title'
          className='text-lg font-black tracking-tight text-ink'
        >
          {initialName ? 'Ubah namamu' : 'Selamat datang! Masukkan namamu'}
        </h2>
        <p className='mt-1 text-xs leading-relaxed text-mute'>
          Nama ini otomatis disimpan dan dipakai di semua game multiplayer
          maupun leaderboard.
        </p>

        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, PLAYER_NAME_MAX))}
          placeholder='mis. Budi'
          aria-label='Namamu'
          autoComplete='nickname'
          autoFocus
          maxLength={PLAYER_NAME_MAX}
          className='mt-4 w-full text-sm'
        />

        <div className='mt-4 flex items-center justify-end gap-2'>
          <button
            type='button'
            onClick={onClose}
            className='paper-btn paper-btn-cream px-3.5 py-2 text-xs'
          >
            {initialName ? 'Batal' : 'Nanti saja'}
          </button>
          <button
            type='submit'
            disabled={!trimmed}
            className='paper-btn paper-btn-teal px-4 py-2 text-xs'
          >
            Simpan
          </button>
        </div>
      </form>
    </div>
  );
}

export default function PlayerNameControl({
  promptOnFirstVisit = false,
}: {
  promptOnFirstVisit?: boolean;
}) {
  const mounted = useMounted();
  const [name, setName] = usePlayerName();
  const [skipped, setSkipped] = useStoredState<boolean>(
    'player-name-skipped',
    false,
    'tab',
  );
  const [editing, setEditing] = React.useState(false);

  const shouldPrompt =
    mounted && promptOnFirstVisit && !name.trim() && !skipped;
  const open = editing || shouldPrompt;

  return (
    <>
      {mounted && (
        <button
          type='button'
          onClick={() => setEditing(true)}
          title='Ubah nama pemain'
          className='inline-flex min-h-10 items-center gap-2 rounded-xl border-2 border-b-3 border-line-strong bg-card px-3.5 py-1 text-xs font-bold text-ink shadow-[0_2px_0_var(--craft-shadow)] transition-[background-color,border-color,color,box-shadow] hover:border-ink hover:bg-[#FFD666] hover:text-[#3B281B] active:translate-y-0.5'
        >
          <span
            aria-hidden
            className='size-2 rounded-full border border-[#3B281B] bg-[#2BAA92]'
          />
          <span className='max-w-[8rem] truncate'>
            {name.trim() || 'Atur nama'}
          </span>
        </button>
      )}

      {open && (
        <PlayerNameModal
          initialName={name}
          onSave={(next) => {
            setName(next);
            setSkipped(false);
            setEditing(false);
          }}
          onClose={() => {
            if (!name.trim()) setSkipped(true);
            setEditing(false);
          }}
        />
      )}
    </>
  );
}
