'use client';

import { Handshake } from 'lucide-react';
import * as React from 'react';

import type { ChessView } from '@/features/games/logic/chess';

const action =
  'min-h-11 rounded-md border border-line px-2 text-xs font-semibold text-ink hover:bg-surface disabled:opacity-50';

export default function DrawMenu({
  state,
  you,
  busy,
  claiming,
  onClaimMove,
  onAction,
}: {
  state: ChessView;
  you: number;
  busy: boolean;
  claiming: boolean;
  onClaimMove: () => void;
  onAction: (
    type: 'offer_draw' | 'accept_draw' | 'decline_draw' | 'claim_draw',
  ) => void;
}) {
  const incoming = state.drawOffer != null && state.drawOffer !== you;
  const [open, setOpen] = React.useState(incoming);
  const container = React.useRef<HTMLDivElement>(null);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const id = React.useId();

  React.useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target)
      )
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (container.current?.contains(document.activeElement))
        trigger.current?.focus();
      setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const canOffer = state.drawOffer == null && !state.drawOfferUsed?.[you];

  return (
    <div ref={container} className='relative'>
      <button
        ref={trigger}
        type='button'
        title='Remis'
        aria-label={incoming ? 'Remis, tawaran masuk' : 'Remis'}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className={`flex min-h-11 items-center gap-1.5 rounded-lg border bg-card px-2.5 text-sm font-semibold transition-colors hover:bg-surface ${incoming || claiming ? 'border-accent text-accent' : 'border-line-strong text-ink hover:border-accent'}`}
        onClick={() => setOpen((value) => !value)}
      >
        <Handshake aria-hidden className='size-4' />
        Remis
      </button>
      {open && (
        <section
          id={id}
          aria-label='Opsi remis'
          className='absolute top-full right-0 z-30 mt-1 w-44 space-y-1.5 rounded-lg border border-line-strong bg-card p-2 shadow-lg [@media(max-width:55.99rem)_and_(max-height:42rem)]:top-auto [@media(max-width:55.99rem)_and_(max-height:42rem)]:bottom-full'
        >
          {incoming ? (
            <>
              <p role='status' className='px-1 text-xs font-semibold text-ink'>
                Lawan menawarkan remis
              </p>
              <div className='grid grid-cols-2 gap-1'>
                <button
                  type='button'
                  className={action}
                  disabled={busy}
                  onClick={() => onAction('decline_draw')}
                >
                  Tolak<span className='sr-only'> remis</span>
                </button>
                <button
                  type='button'
                  className={action}
                  disabled={busy}
                  onClick={() => onAction('accept_draw')}
                >
                  Terima<span className='sr-only'> remis</span>
                </button>
              </div>
            </>
          ) : canOffer ? (
            <button
              type='button'
              className={`${action} w-full`}
              disabled={busy}
              onClick={() => onAction('offer_draw')}
            >
              Tawarkan remis
            </button>
          ) : (
            <p role='status' className='px-1 text-xs text-mute'>
              {state.drawOffer === you
                ? 'Menunggu jawaban lawan'
                : 'Mainkan satu langkah untuk menawar lagi'}
            </p>
          )}
          {state.canClaimDraw && (
            <button
              type='button'
              className={`${action} w-full`}
              disabled={busy}
              onClick={() => onAction('claim_draw')}
            >
              Klaim seri karena posisi berulang
            </button>
          )}
          {!!state.drawMoves?.length && (
            <button
              type='button'
              className={`${action} w-full`}
              disabled={busy}
              onClick={() => {
                onClaimMove();
                trigger.current?.focus();
                setOpen(false);
              }}
            >
              {claiming ? 'Batal klaim seri' : 'Pilih langkah untuk klaim seri'}
            </button>
          )}
        </section>
      )}
    </div>
  );
}
