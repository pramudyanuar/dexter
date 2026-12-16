'use client';

import { Clock3, Flag } from 'lucide-react';
import * as React from 'react';

import styles from './chess.module.css';

import useMounted from '@/hooks/useMounted';

import ConfirmDialog from '@/components/ConfirmDialog';

import ChessPiece from '@/features/games/components/chess/ChessPiece';
import ChessReview, {
  ChessEvalBar,
  useChessAnalysis,
} from '@/features/games/components/chess/ChessReview';
import DrawMenu from '@/features/games/components/chess/DrawMenu';
import Confetti from '@/features/games/components/Confetti';
import { useRemainingMs } from '@/features/games/components/Countdown';
import GameShell from '@/features/games/components/GameShell';
import {
  CHESS_MODES,
  chessColor,
  ChessMode,
  ChessMove,
  chessPosition,
  ChessView,
  Color,
  materialAdvantage,
  Piece,
  Point,
  previewChessMove,
  Promo,
} from '@/features/games/logic/chess';
import RoomChat from '@/features/rooms/components/RoomChat';
import RoomGate, {
  Rematch,
  seatTitle,
} from '@/features/rooms/components/RoomGate';
import { useRoom } from '@/features/rooms/useRoom';

const NAME = { w: 'putih', b: 'hitam' };
const PROMOS: Promo[] = ['Q', 'R', 'B', 'N'];
const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];

const label = (piece: Piece) =>
  `${piece[0] === 'w' ? 'putih' : 'hitam'} ${
    { K: 'raja', Q: 'ratu', R: 'benteng', B: 'gajah', N: 'kuda', P: 'pion' }[
      piece[1]
    ]
  }`;

function Clock({
  remaining,
  deadline,
  name,
}: {
  remaining: number;
  deadline: number | null;
  name: string;
}) {
  const active = useRemainingMs(deadline);
  const seconds = Math.ceil(
    (deadline === null ? remaining : Math.min(active, remaining)) / 1000,
  );
  return (
    <span
      role='timer'
      aria-label={`Waktu ${name}`}
      className={`flex shrink-0 items-center justify-center gap-2 rounded-lg px-3 py-1 font-mono text-lg font-bold tabular-nums sm:text-xl ${deadline === null ? 'bg-card text-mute' : seconds <= 30 ? 'bg-err text-paper' : 'bg-ink text-paper'}`}
    >
      <Clock3 aria-hidden className='size-4' />
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </span>
  );
}

function Chess() {
  const r = useRoom<ChessView>('chess');
  const [mode, setMode] = React.useState<ChessMode>('rapid');
  const [hostColor, setHostColor] = React.useState<Color>('w');
  const [from, setFrom] = React.useState<Point | null>(null);
  const [promoting, setPromoting] = React.useState<ChessMove | null>(null);
  const [claimAt, setClaimAt] = React.useState<number | null>(null);
  const [confirmResign, setConfirmResign] = React.useState<string | null>(null);
  const drag = React.useRef<{
    square: Point;
    piece: Piece;
    id: number;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const suppressClick = React.useRef(false);
  const [ghost, setGhost] = React.useState<Piece | null>(null);
  const [pending, setPending] = React.useState<{
    code: string;
    position: string;
    move: ChessMove;
  } | null>(null);
  const pendingRef = React.useRef(pending);
  const [rejection, setRejection] = React.useState<{
    code: string;
    message: string;
  } | null>(null);
  const [replay, setReplay] = React.useState<{
    match: string;
    ply: number;
  } | null>(null);

  const state = r.room?.state;
  const coaching =
    r.room?.practice || r.room?.status === 'over' ? state?.history : undefined;
  const analysis = useChessAnalysis(coaching);

  const game = (
    <RoomGate
      r={r}
      showPlayerStrip={false}
      inlineNotice={!!state?.clock}
      blurb='# Chess lengkap (rokade, en passant, promosi) untuk dua pemain di device berbeda.'
      createSettings={{
        options: { mode, hostColor },
        fields: (
          <div className='mb-3 grid gap-2 sm:grid-cols-2'>
            <label className='grid gap-1 text-sm font-semibold text-ink'>
              Mode waktu
              <select
                value={mode}
                onChange={(event) =>
                  setMode(event.target.value === 'blitz' ? 'blitz' : 'rapid')
                }
                disabled={r.busy}
                className='min-h-11 min-w-0 rounded-lg border border-line-strong bg-card px-2 text-sm'
              >
                <option value='rapid'>Rapid · 10 menit</option>
                <option value='blitz'>Blitz · 5 menit + 3 detik</option>
              </select>
            </label>
            <div className='grid gap-1 text-sm font-semibold text-ink'>
              <span aria-live='polite'>Warna kamu: {NAME[hostColor]}</span>
              <button
                type='button'
                disabled={r.busy}
                onClick={() =>
                  setHostColor((color) => (color === 'w' ? 'b' : 'w'))
                }
                className='min-h-11 cursor-pointer rounded-lg border border-line-strong bg-card px-2 text-sm hover:border-accent disabled:opacity-50'
              >
                Tukar warna
              </button>
            </div>
          </div>
        ),
      }}
      barRight={
        r.session &&
        state && (
          <span className='text-mute max-[29rem]:sr-only'>
            {state.clock && `${CHESS_MODES[state.clock.mode].label} · `}
            {r.spectating
              ? 'Penonton'
              : 'kamu: ' + NAME[chessColor(state, r.session.you)]}
          </span>
        )
      }
    >
      {({ room, you }) => {
        const s = room.state;
        const match = room.code + ':' + room.version;
        const moving = pending?.code === room.code;
        const myTurn = room.status === 'playing' && s.turn === you && !moving;
        const ply =
          room.status === 'over' && replay?.match === match
            ? Math.min(replay.ply, coaching?.length ?? 0)
            : (coaching?.length ?? 0);
        const reviewed =
          room.status === 'over' && ply < (coaching?.length ?? 0)
            ? analysis.result?.positions[ply]
            : undefined;
        const display =
          moving &&
          room.status === 'playing' &&
          s.turn === you &&
          pending.position === chessPosition(s)
            ? previewChessMove(s, pending.move)
            : (reviewed ?? s);
        const evaluation = analysis.result?.review.evaluations[ply];

        const sendMove = (move: ChessMove) => {
          if (pendingRef.current?.code === room.code) return;
          const request = { code: room.code, position: chessPosition(s), move };
          pendingRef.current = request;
          setPending(request);
          setRejection(null);
          void r
            .moveOrThrow(move, AbortSignal.timeout(10_000))
            .catch((error: unknown) => {
              if (pendingRef.current !== request) return;
              setRejection({
                code: room.code,
                message:
                  error instanceof Error && error.name !== 'TimeoutError'
                    ? error.message
                    : 'Konfirmasi langkah terlalu lama. Cek posisi lalu coba lagi.',
              });
            })
            .finally(() => {
              if (pendingRef.current !== request) return;
              pendingRef.current = null;
              setPending(null);
            });
        };
        const bottom = r.spectating ? s.starter : you;
        const mine = chessColor(s, bottom);
        const flip = mine === 'b';
        const claiming = myTurn && claimAt === room.version;
        const legal = claiming ? (s.drawMoves ?? []) : s.legal;
        const promotion =
          promoting &&
          legal.some(
            (m) => same(m.from, promoting.from) && same(m.to, promoting.to),
          )
            ? promoting
            : null;
        const roomVersion = match;

        const fromsWithMoves = new Set(
          legal.map((m) => `${m.from[0]},${m.from[1]}`),
        );
        const targets = from ? legal.filter((m) => same(m.from, from)) : [];

        const moveTo = (origin: Point, row: number, col: number) => {
          if (!myTurn || r.busy || promotion) return false;
          const options = legal.filter(
            (m) => same(m.from, origin) && same(m.to, [row, col]),
          );
          const move = options[0];
          if (!move) return false;
          if (claiming) {
            r.move({ type: 'claim_draw', from: move.from, to: move.to });
            setClaimAt(null);
            setFrom(null);
          } else if (options.length > 1) {
            setPromoting(move); // pawn reaches the last rank: ask what to become
          } else {
            sendMove(move);
            setFrom(null);
          }
          return true;
        };

        const click = (row: number, col: number) => {
          if (!myTurn || r.busy || promotion) return;
          if (from && moveTo(from, row, col)) return;
          if (fromsWithMoves.has(`${row},${col}`)) {
            setFrom([row, col]);
          } else {
            setFrom(null);
          }
        };

        const clearDrag = (pointerId: number) => {
          const active = drag.current;
          if (active?.id !== pointerId) return null;
          drag.current = null;
          setGhost(null);
          return active;
        };

        const kingInCheck = display.check
          ? display.board.flatMap((rowArr, rr) =>
              rowArr.flatMap((p, cc) =>
                p === `${chessColor(display, display.turn)}K`
                  ? [`${rr},${cc}`]
                  : [],
              ),
            )[0]
          : null;

        let status: React.ReactNode;
        if (r.spectating) {
          status =
            room.status === 'playing'
              ? 'Giliran ' +
                NAME[chessColor(s, s.turn)] +
                (s.check ? ' (skak)' : '')
              : s.winner === null
                ? 'Seri.'
                : 'Pemenang: ' + NAME[chessColor(s, s.winner)];
        } else if (s.status === 'checkmate') {
          status =
            s.winner === you ? (
              <span className='text-accent'>Skakmat! Kamu menang!</span>
            ) : (
              <span className='text-err'>Skakmat. Kamu kalah.</span>
            );
        } else if (s.status === 'resigned') {
          status =
            s.winner === you ? (
              <span className='text-accent'>
                Lawan menyerah atau keluar. Kamu menang!
              </span>
            ) : (
              <span className='text-err'>
                Kamu menyerah atau keluar dari permainan.
              </span>
            );
        } else if (s.status === 'timeout') {
          status =
            s.winner === you
              ? 'Waktu lawan habis. Kamu menang!'
              : 'Waktumu habis. Kamu kalah.';
        } else if (s.status === 'stalemate') status = 'Pat (stalemate). Seri.';
        else if (s.status === 'draw') status = 'Seri.';
        else if (myTurn) {
          status = (
            <span className={s.check ? 'text-err' : 'text-accent'}>
              {s.check ? 'Skak! Selamatkan rajamu' : 'Giliranmu'}
            </span>
          );
        } else {
          status = (
            <span className='text-mute'>
              Giliran lawan{s.check ? ' (kena skak)' : ''}…
            </span>
          );
        }

        const order = Array.from({ length: 8 }, (_, i) => (flip ? 7 - i : i));
        const advantage = materialAdvantage(display.board, mine);
        const player = (seat: number) => {
          const color = chessColor(s, seat);
          const captured = display.taken.filter((p) => p[0] !== color);
          const lead = seat === bottom ? advantage : -advantage;
          const title = seatTitle(seat, you, room.names);
          const active = room.status === 'playing' && s.turn === seat;
          return (
            <div className='flex h-12 min-w-0 items-center gap-2 sm:h-14'>
              <span
                aria-hidden
                className={`grid size-9 shrink-0 place-items-center rounded-lg border border-line-strong text-lg font-bold uppercase ${color === 'w' ? 'bg-[#faf5e8] text-[#292723]' : 'bg-[#292723] text-[#faf5e8]'}`}
              >
                {Array.from(title)[0]}
              </span>
              <div className='min-w-0 flex-1'>
                <p
                  className='truncate text-sm font-bold sm:text-base'
                  title={title}
                >
                  {title}
                </p>
                {captured.length > 0 && (
                  <div
                    className='flex items-center'
                    role='img'
                    aria-label={`Bidak yang dimakan ${title}: ${captured.map(label).join(', ')}`}
                  >
                    {captured.map((p, i) => (
                      <ChessPiece
                        key={i}
                        piece={p}
                        className='-mr-1.5 size-4 min-w-0 drop-shadow-[0_0_1px_#fff] sm:size-5'
                      />
                    ))}
                    {lead > 0 && (
                      <span
                        className='ml-2 text-xs font-bold'
                        title='Keunggulan material'
                      >
                        +{lead}
                      </span>
                    )}
                  </div>
                )}
              </div>
              {s.clock && (
                <Clock
                  remaining={s.clock.remaining[seat]}
                  name={r.spectating ? title : seat === you ? 'kamu' : 'lawan'}
                  deadline={
                    active ? r.receivedAt + s.clock.remaining[seat] : null
                  }
                />
              )}
            </div>
          );
        };
        return (
          <div className={styles.match}>
            <section className={styles.table} aria-label='Partai catur'>
              {s.winner === you && <Confetti />}
              {player(1 - bottom)}
              <div className={styles.boardRow}>
                <ChessEvalBar
                  evaluation={evaluation}
                  whiteToMove={
                    chessColor(reviewed ?? s, (reviewed ?? s).turn) === 'w'
                  }
                  whiteBottom={!flip}
                  material={materialAdvantage(display.board, 'w')}
                />
                <div
                  role='grid'
                  aria-label='Papan chess'
                  aria-busy={moving}
                  className={styles.board}
                  onPointerDownCapture={() => {
                    suppressClick.current = false;
                  }}
                  onPointerMove={(event) => {
                    const active = drag.current;
                    if (active?.id !== event.pointerId) return;
                    if (!active.moved) {
                      if (
                        Math.hypot(
                          event.clientX - active.x,
                          event.clientY - active.y,
                        ) < 6
                      )
                        return;
                      active.moved = true;
                      setFrom(active.square);
                      setGhost(active.piece);
                    }
                    const board = event.currentTarget.getBoundingClientRect();
                    event.currentTarget.style.setProperty(
                      '--drag-x',
                      `${event.clientX - board.left}px`,
                    );
                    event.currentTarget.style.setProperty(
                      '--drag-y',
                      `${event.clientY - board.top}px`,
                    );
                  }}
                  onPointerUp={(event) => {
                    const active = clearDrag(event.pointerId);
                    if (!active?.moved) return;
                    suppressClick.current = true;
                    const target = document
                      .elementFromPoint(event.clientX, event.clientY)
                      ?.closest<HTMLElement>('[data-square]');
                    if (
                      target?.dataset.square &&
                      event.currentTarget.contains(target)
                    ) {
                      const [row, col] = target.dataset.square
                        .split(',')
                        .map(Number);
                      if (moveTo(active.square, row, col)) return;
                    }
                    setFrom(null);
                  }}
                  onPointerCancel={(event) => {
                    if (clearDrag(event.pointerId)?.moved) setFrom(null);
                  }}
                  onLostPointerCapture={(event) => {
                    if (clearDrag(event.pointerId)?.moved) setFrom(null);
                  }}
                  onClickCapture={(event) => {
                    if (suppressClick.current && event.detail > 0)
                      event.stopPropagation();
                  }}
                >
                  {order.flatMap((row) =>
                    order.map((col) => {
                      const piece = display.board[row][col];
                      const light = (row + col) % 2 === 0;
                      const target = targets.find(
                        (m) => m.to[0] === row && m.to[1] === col,
                      );
                      const isFrom = from && from[0] === row && from[1] === col;
                      const draggable =
                        myTurn &&
                        !r.busy &&
                        !promotion &&
                        !!piece &&
                        fromsWithMoves.has(`${row},${col}`);
                      const wasLast =
                        display.last &&
                        (same(display.last.from, [row, col]) ||
                          same(display.last.to, [row, col]));
                      const checked = kingInCheck === `${row},${col}`;
                      return (
                        <button
                          key={`${row}-${col}`}
                          type='button'
                          role='gridcell'
                          data-piece={piece ?? ''}
                          data-square={`${row},${col}`}
                          aria-label={`${String.fromCharCode(97 + col)}${8 - row}${piece ? ` ${label(piece)}` : ''}`}
                          onClick={() => click(row, col)}
                          onPointerDown={(event) => {
                            if (
                              !draggable ||
                              !event.isPrimary ||
                              event.button !== 0
                            )
                              return;
                            event.currentTarget.setPointerCapture(
                              event.pointerId,
                            );
                            drag.current = {
                              square: [row, col],
                              piece,
                              id: event.pointerId,
                              x: event.clientX,
                              y: event.clientY,
                              moved: false,
                            };
                          }}
                          className={`${styles.square} ${light ? styles.light : styles.dark} ${wasLast ? styles.last : ''} ${isFrom ? styles.selected : ''} ${draggable ? styles.draggable : ''}`}
                        >
                          {col === order[0] && (
                            <span
                              aria-hidden
                              className='absolute top-[3%] left-[4%]'
                            >
                              {8 - row}
                            </span>
                          )}
                          {row === order[7] && (
                            <span
                              aria-hidden
                              className='absolute right-[5%] bottom-[2%]'
                            >
                              {String.fromCharCode(97 + col)}
                            </span>
                          )}
                          {checked && (
                            <span className='a-glow absolute inset-0 bg-err/50' />
                          )}
                          {target && (
                            <span
                              className={`absolute inset-0 z-10 m-auto rounded-full ${
                                piece
                                  ? 'border-[0.9cqw] border-[#243923]/40'
                                  : 'size-[31%] bg-[#243923]/34'
                              }`}
                            />
                          )}
                          {piece && (
                            <ChessPiece
                              key={`${piece}-${row}-${col}`}
                              piece={piece}
                              className={`${styles.piece} motion-safe:animate-[g-pop_120ms_ease-out_both] ${isFrom && ghost ? 'invisible' : ''}`}
                            />
                          )}
                        </button>
                      );
                    }),
                  )}

                  {ghost && (
                    <span
                      aria-hidden='true'
                      className='pointer-events-none absolute top-0 left-0 z-20 size-[12.5%]'
                      style={{
                        transform:
                          'translate3d(var(--drag-x),var(--drag-y),0) translate(-50%,-50%)',
                      }}
                    >
                      <ChessPiece piece={ghost} className={styles.piece} />
                    </span>
                  )}

                  {promotion && (
                    <div className='a-fade absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-paper/85 backdrop-blur-sm'>
                      <p className='text-sm'>Promosikan pion menjadi:</p>
                      <div className='flex gap-2'>
                        {PROMOS.map((p) => (
                          <button
                            key={p}
                            type='button'
                            aria-label={`Promosi ${p}`}
                            onClick={() => {
                              sendMove({
                                from: promotion.from,
                                to: promotion.to,
                                promo: p,
                              });
                              setPromoting(null);
                              setFrom(null);
                            }}
                            className='size-[18cqw] rounded-lg bg-[#8aa36c] transition-transform hover:scale-105'
                          >
                            <ChessPiece
                              piece={`${mine}${p}`}
                              className='size-full'
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              {player(bottom)}
            </section>

            <div className={styles.sidebar}>
              <div className='flex min-h-12 flex-wrap items-center justify-between gap-2 text-sm'>
                <p
                  key={`${s.turn}-${s.status}-${s.check}`}
                  className='min-w-20 flex-1 font-bold'
                  aria-live='polite'
                >
                  {claiming
                    ? 'Pilih langkah yang mengulang posisi.'
                    : moving
                      ? 'Mengonfirmasi langkah…'
                      : status}
                </p>
                {room.status === 'playing' && !r.spectating && (
                  <>
                    {!promotion && (
                      <DrawMenu
                        key={`${room.code}:${s.drawOffer ?? 'none'}`}
                        state={s}
                        you={you}
                        busy={r.busy || moving}
                        claiming={claiming}
                        onAction={(type) => r.move({ type })}
                        onClaimMove={() => {
                          setFrom(null);
                          setPromoting(null);
                          setClaimAt(claiming ? null : room.version);
                        }}
                      />
                    )}
                    <button
                      type='button'
                      className='flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 text-sm font-semibold text-err transition-colors hover:border-err disabled:opacity-50'
                      disabled={r.busy || moving}
                      onClick={() => setConfirmResign(roomVersion)}
                    >
                      <Flag className='size-4' aria-hidden />
                      Menyerah
                    </button>
                    {confirmResign === roomVersion && (
                      <ConfirmDialog
                        title='Menyerah?'
                        message='Pertandingan berakhir dengan kemenangan lawan.'
                        confirmLabel='Menyerah'
                        cancelLabel='Batal'
                        danger
                        onCancel={() => setConfirmResign(null)}
                        onConfirm={() => {
                          setConfirmResign(null);
                          r.move({ type: 'resign' });
                        }}
                      />
                    )}
                  </>
                )}
                {room.status === 'over' && !r.spectating && <Rematch r={r} />}
              </div>
              {rejection?.code === room.code && (
                <p role='alert' className='text-sm text-err'>
                  {rejection.message}
                </p>
              )}
              <ChessReview
                analysis={analysis}
                enabled={coaching !== undefined}
                moveCount={coaching?.length ?? 0}
                ply={ply}
                onSelect={
                  room.status === 'over'
                    ? (next) => setReplay({ match, ply: next })
                    : undefined
                }
              />
              <div className={styles.chat}>
                <RoomChat game='chess' names={room.names} inline />
              </div>
            </div>
          </div>
        );
      }}
    </RoomGate>
  );
  return (
    <>
      {game}
      {(!state || r.room?.seat === null) && (
        <RoomChat game='chess' corner='top' />
      )}
    </>
  );
}

export default function ChessPage() {
  const mounted = useMounted();

  return (
    <GameShell name='chess' fit fluid bugReportFooter className={styles.shell}>
      {mounted && <Chess />}
    </GameShell>
  );
}
