'use client';

import { usePathname } from 'next/navigation';
import { FormEvent, useEffect, useRef, useState } from 'react';

import useStoredState from '@/hooks/useStoredState';

import {
  BUG_DESCRIPTION_LIMIT,
  getBugReportGame,
} from '@/features/game-bugs/types';
import usePlayerName from '@/features/games/hooks/usePlayerName';
import { callRoom } from '@/features/rooms/room-request';
import type { RoomSession } from '@/features/rooms/useRoom';

const SAVE_ERROR = 'Laporan belum dapat disimpan. Coba lagi.';

export default function GameBugReport({
  game,
  inline = false,
}: {
  game: string;
  inline?: boolean;
}) {
  const pathname = usePathname();
  const page = pathname && getBugReportGame(pathname);
  const [session] = useStoredState<RoomSession | null>(
    `room-session-${game}`,
    null,
    'tab',
  );
  if (!page) return null;
  return (
    <ReportTab
      key={pathname}
      pathname={pathname}
      gameTitle={page.gameTitle}
      session={session?.code && session.token ? session : null}
      inline={inline}
      english={game === 'trap-tails'}
    />
  );
}

const roomPath = (code: string) =>
  `/api/rooms/${encodeURIComponent(code)}/bug-reports`;

function ReportTab({
  gameTitle,
  pathname,
  session,
  english,
  inline,
}: {
  gameTitle: string;
  pathname: string;
  session: RoomSession | null;
  english: boolean;
  inline: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const captureRequest = useRef<AbortController | null>(null);
  const submission = useRef<{ requestId: string; playerName: string } | null>(
    null,
  );
  const submitting = useRef(false);
  const [playerName] = usePlayerName();
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [reportRoom, setReportRoom] = useState<RoomSession | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const needsCapture = reportRoom !== null && !draft;

  useEffect(() => () => captureRequest.current?.abort(), []);

  useEffect(() => {
    if (!sent) return;
    closeButton.current?.focus();
    const timer = window.setTimeout(() => dialog.current?.close(), 1000);
    return () => window.clearTimeout(timer);
  }, [sent]);

  async function capture({ code, token }: RoomSession) {
    captureRequest.current?.abort();
    const controller = new AbortController();
    captureRequest.current = controller;
    setCapturing(true);
    setError('');
    try {
      const { id } = await callRoom(roomPath(code), {
        token,
        body: { action: 'capture' },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
      });
      if (!controller.signal.aborted) setDraft(id);
    } catch (error) {
      if (!controller.signal.aborted) {
        setError(
          english
            ? 'Could not capture the match details.'
            : error instanceof Error && error.name === 'Error'
              ? error.message
              : 'Gagal mengambil catatan game.',
        );
      }
    } finally {
      if (!controller.signal.aborted) setCapturing(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || needsCapture || !description.trim()) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const signal = AbortSignal.timeout(8000);
      if (reportRoom) {
        await callRoom(roomPath(reportRoom.code), {
          token: reportRoom.token,
          body: { action: 'submit', id: draft, description },
          signal,
        });
      } else {
        submission.current ??= {
          requestId: crypto.getRandomValues(new Uint32Array(4)).join('-'),
          playerName,
        };
        await callRoom('/api/game-bugs', {
          body: { pathname, description, ...submission.current },
          signal,
        });
      }
      submission.current = null;
      setDescription('');
      setSent(true);
    } catch (error) {
      if (reportRoom && (error as { status?: number }).status === 404)
        setDraft(null);
      setError(
        english
          ? 'Could not send the report. Try again.'
          : error instanceof Error && error.name === 'Error'
            ? error.message
            : SAVE_ERROR,
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type='button'
        aria-haspopup='dialog'
        onClick={() => {
          setReportRoom(session);
          setDraft(null);
          dialog.current?.showModal();
          if (session) void capture(session);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ')
            event.stopPropagation();
        }}
        className={
          inline
            ? 'paper-btn paper-btn-cream min-h-11 px-3 text-xs'
            : 'group fixed top-[42%] right-[env(safe-area-inset-right)] z-40 flex h-28 w-11 cursor-pointer touch-manipulation justify-end rounded-l-lg focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset'
        }
      >
        <span
          className={
            inline
              ? undefined
              : 'flex h-full w-8 rotate-180 items-center justify-center rounded-r-lg border-2 border-l-0 border-[#3B281B] bg-[#FF8A61] text-xs font-extrabold text-[#3B281B] shadow-[-3px_3px_0_rgba(59,40,27,0.22)] transition-colors [writing-mode:vertical-rl] group-hover:bg-[#FFD666] sm:w-9'
          }
        >
          {english ? 'Report a bug' : 'Laporkan bug'}
        </span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby='game-bug-title'
        onKeyDown={(event) => event.stopPropagation()}
        onCancel={(event) => {
          if (submitting.current) event.preventDefault();
        }}
        onClose={() => {
          captureRequest.current?.abort();
          setCapturing(false);
          setSent(false);
          setError('');
        }}
        className='paper-panel m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto p-5 text-ink backdrop:bg-[#3B281B]/55 sm:p-6'
      >
        <h2 id='game-bug-title' className='text-lg font-semibold'>
          {english ? 'Report a bug' : 'Laporkan bug'}
        </h2>
        <p className='mt-1 text-sm text-mute'>{gameTitle}</p>
        <form onSubmit={submit} className='mt-5'>
          {sent ? (
            <p role='status' className='text-sm'>
              {english
                ? 'Report sent. Thank you!'
                : 'Laporan terkirim. Terima kasih!'}
            </p>
          ) : (
            <>
              {reportRoom && (
                <p className='mb-3 text-sm text-mute'>
                  {english
                    ? 'Match details from when you opened this form will be included.'
                    : 'Kondisi game saat laporan dibuka disertakan agar admin bisa mengecek masalahnya.'}
                </p>
              )}
              <label
                htmlFor='game-bug-description'
                className='mb-2 block text-sm font-medium'
              >
                {english ? 'What happened?' : 'Apa yang terjadi?'}
              </label>
              <textarea
                id='game-bug-description'
                required
                rows={5}
                maxLength={BUG_DESCRIPTION_LIMIT}
                readOnly={busy}
                value={description}
                onChange={(event) => {
                  submission.current = null;
                  setDescription(event.target.value);
                  setError('');
                }}
                placeholder={
                  english
                    ? 'Describe the steps that led to the bug.'
                    : 'Ceritakan langkah sebelum bug muncul.'
                }
                className='block w-full resize-y rounded-lg border border-line-strong bg-card px-3 py-2 text-base text-ink placeholder:text-mute focus:border-accent focus:ring-accent'
              />
              {error && (
                <p role='alert' className='mt-2 text-sm text-err'>
                  {error}
                </p>
              )}
              {capturing && (
                <p role='status' className='mt-2 text-sm text-mute'>
                  {english
                    ? 'Capturing match details…'
                    : 'Mengambil catatan game…'}
                </p>
              )}
              {reportRoom && needsCapture && !capturing && (
                <div className='mt-3 flex flex-wrap gap-3 text-sm'>
                  <button
                    type='button'
                    onClick={() => void capture(reportRoom)}
                    className='underline'
                  >
                    {english ? 'Retry capture' : 'Ambil catatan lagi'}
                  </button>
                  <button
                    type='button'
                    onClick={() => {
                      setReportRoom(null);
                      setError('');
                    }}
                    className='underline'
                  >
                    {english
                      ? 'Continue without match details'
                      : 'Lanjut tanpa catatan room'}
                  </button>
                </div>
              )}
            </>
          )}
          <div className='mt-4 flex flex-wrap justify-end gap-2 text-sm'>
            <button
              type='button'
              ref={closeButton}
              disabled={busy}
              onClick={() => dialog.current?.close()}
              className='paper-btn paper-btn-cream px-4 text-sm'
            >
              {sent
                ? english
                  ? 'Close'
                  : 'Tutup'
                : english
                  ? 'Cancel'
                  : 'Batal'}
            </button>
            {!sent && (
              <button
                type='submit'
                disabled={busy || needsCapture || !description.trim()}
                className='paper-btn paper-btn-teal px-4 text-sm'
              >
                {busy
                  ? english
                    ? 'Sending…'
                    : 'Mengirim…'
                  : english
                    ? 'Send report'
                    : 'Kirim laporan'}
              </button>
            )}
          </div>
        </form>
      </dialog>
    </>
  );
}
