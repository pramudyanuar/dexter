import type { GameDef } from '@/features/rooms/game';
import { RoomError } from '@/features/rooms/types';

export type Color = 'w' | 'b';
export type Kind = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K';
export type Piece = `${Color}${Kind}`;
export type Point = [number, number]; // [row, col]; row 0 is rank 8 (black's side)
export type Board = (Piece | null)[][];
export type Promo = 'Q' | 'R' | 'B' | 'N';

export const CHESS_MODES = {
  rapid: { label: 'Rapid', minutes: 10, increment: 0 },
  blitz: { label: 'Blitz', minutes: 5, increment: 3 },
} as const;

export type ChessMode = keyof typeof CHESS_MODES;

export function chessOptions(raw: unknown): {
  mode: ChessMode;
  hostColor: Color;
} {
  const options = raw as { mode?: unknown; hostColor?: unknown } | null;
  return {
    mode: options?.mode === 'blitz' ? 'blitz' : 'rapid',
    hostColor: options?.hostColor === 'b' ? 'b' : 'w',
  };
}

interface ChessClock {
  mode: ChessMode;
  remaining: [number, number];
  startedAt: number;
}

export interface ChessMove {
  from: Point;
  to: Point;
  promo?: Promo;
}

export interface Castling {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface ChessHistoryEntry {
  uci: string;
  automatic: boolean;
}

export interface ChessState {
  board: Board;
  /** Seat whose turn it is. */
  turn: 0 | 1;
  castling: Castling;
  /** Square a pawn may capture onto en passant */
  ep: Point | null;
  /** Plies since the last capture or pawn move */
  half: number;
  /** `resigned`: the loser gave up, left, or kept missing turns */
  status:
    'playing' | 'checkmate' | 'stalemate' | 'draw' | 'resigned' | 'timeout';
  winner: 0 | 1 | null;
  check: boolean;
  last: ChessMove | null;
  history?: ChessHistoryEntry[];
  /** Pieces taken so far, in order */
  taken: Piece[];
  /** The seat playing white. */
  starter: 0 | 1;
  clock?: ChessClock;
  positions?: Record<string, number>;
  drawOffer?: 0 | 1 | null;
  drawOfferUsed?: [boolean, boolean];
}

export interface ChessView extends ChessState {
  legal: ChessMove[];
  canClaimDraw: boolean;
  drawMoves: ChessMove[];
}

const square = ([row, column]: Point) => 'abcdefgh'[column] + (8 - row);

export const chessUci = (move: ChessMove) =>
  square(move.from) + square(move.to) + (move.promo?.toLowerCase() ?? '');

export function chessPosition(state: ChessState) {
  if (state.history) {
    return [
      'startpos',
      ...(state.history.length
        ? ['moves', ...state.history.map(({ uci }) => uci)]
        : []),
    ].join(' ');
  }
  const board = state.board
    .map((rank) =>
      rank
        .map((piece) =>
          piece ? (piece[0] === 'w' ? piece[1] : piece[1].toLowerCase()) : '1',
        )
        .join('')
        .replace(/1+/g, (empty) => String(empty.length)),
    )
    .join('/');
  const rights = (['wK', 'wQ', 'bK', 'bQ'] as const)
    .filter((right) => state.castling[right])
    .map(([side, piece]) => (side === 'w' ? piece : piece.toLowerCase()))
    .join('');
  return [
    'fen',
    board,
    chessColor(state, state.turn),
    rights || '-',
    state.ep ? square(state.ep) : '-',
    state.half,
    1,
  ].join(' ');
}

export const chessColor = (state: ChessState, seat: number): Color =>
  seat === (state.starter ?? 0) ? 'w' : 'b';

const MATERIAL: Record<Kind, number> = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };

export function materialAdvantage(board: Board, color: Color) {
  return board.flat().reduce((total, piece) => {
    if (!piece) return total;
    return total + MATERIAL[piece[1] as Kind] * (piece[0] === color ? 1 : -1);
  }, 0);
}
const inside = (r: number, c: number) => r >= 0 && c >= 0 && r < 8 && c < 8;

export function initialBoard(): Board {
  const back: Kind[] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
  const board: Board = Array.from({ length: 8 }, () => Array(8).fill(null));
  back.forEach((k, c) => {
    board[0][c] = `b${k}`;
    board[7][c] = `w${k}`;
    board[1][c] = 'bP';
    board[6][c] = 'wP';
  });
  return board;
}

const KNIGHT: Point[] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];
const KING: Point[] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];
const DIAG: Point[] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
const ORTHO: Point[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

/** Whether any piece of `by` attacks (r, c). */
export function isAttacked(board: Board, r: number, c: number, by: Color) {
  // pawns attack diagonally forward: white pawns move up the board (row - 1)
  const pr = by === 'w' ? r + 1 : r - 1;
  for (const dc of [-1, 1]) {
    if (inside(pr, c + dc) && board[pr][c + dc] === `${by}P`) return true;
  }
  for (const [dr, dc] of KNIGHT) {
    if (inside(r + dr, c + dc) && board[r + dr][c + dc] === `${by}N`)
      return true;
  }
  for (const [dr, dc] of KING) {
    if (inside(r + dr, c + dc) && board[r + dr][c + dc] === `${by}K`)
      return true;
  }
  const ray = (dirs: Point[], kinds: Kind[]) => {
    for (const [dr, dc] of dirs) {
      let rr = r + dr;
      let cc = c + dc;
      while (inside(rr, cc)) {
        const p = board[rr][cc];
        if (p) {
          if (p[0] === by && kinds.includes(p[1] as Kind)) return true;
          break;
        }
        rr += dr;
        cc += dc;
      }
    }
    return false;
  };
  return ray(DIAG, ['B', 'Q']) || ray(ORTHO, ['R', 'Q']);
}

function kingSquare(board: Board, color: Color): Point | null {
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) if (board[r][c] === `${color}K`) return [r, c];
  return null;
}

export const inCheck = (board: Board, color: Color) => {
  const k = kingSquare(board, color);
  return !!k && isAttacked(board, k[0], k[1], color === 'w' ? 'b' : 'w');
};

/** Moves a piece on a copy of the board, handling en passant, castling and promotion. */
function applyToBoard(
  board: Board,
  move: ChessMove,
  ep: Point | null,
): { board: Board; captured: Piece | null } {
  const next = board.map((row) => [...row]);
  const [fr, fc] = move.from;
  const [tr, tc] = move.to;
  const piece = next[fr][fc]!;
  let captured = next[tr][tc];

  if (
    piece[1] === 'P' &&
    ep &&
    tr === ep[0] &&
    tc === ep[1] &&
    fc !== tc &&
    !captured
  ) {
    captured = next[fr][tc];
    next[fr][tc] = null;
  }
  if (piece[1] === 'K' && Math.abs(tc - fc) === 2) {
    const rookFrom = tc > fc ? 7 : 0;
    const rookTo = tc > fc ? tc - 1 : tc + 1;
    next[fr][rookTo] = next[fr][rookFrom];
    next[fr][rookFrom] = null;
  }
  next[fr][fc] = null;
  const lastRank = piece[0] === 'w' ? 0 : 7;
  next[tr][tc] =
    piece[1] === 'P' && tr === lastRank
      ? (`${piece[0]}${move.promo ?? 'Q'}` as Piece)
      : piece;
  return { board: next, captured };
}

function pseudoMoves(state: ChessState, color: Color): ChessMove[] {
  const { board, castling, ep } = state;
  const enemy: Color = color === 'w' ? 'b' : 'w';
  const out: ChessMove[] = [];
  const push = (from: Point, to: Point) => out.push({ from, to });

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece[0] !== color) continue;
      const kind = piece[1] as Kind;
      const from: Point = [r, c];

      if (kind === 'P') {
        const dir = color === 'w' ? -1 : 1;
        const startRow = color === 'w' ? 6 : 1;
        const lastRank = color === 'w' ? 0 : 7;
        const add = (to: Point) => {
          if (to[0] === lastRank) {
            for (const promo of ['Q', 'R', 'B', 'N'] as Promo[])
              out.push({ from, to, promo });
          } else push(from, to);
        };
        if (inside(r + dir, c) && !board[r + dir][c]) {
          add([r + dir, c]);
          if (r === startRow && !board[r + 2 * dir][c])
            push(from, [r + 2 * dir, c]);
        }
        for (const dc of [-1, 1]) {
          const tr = r + dir;
          const tc = c + dc;
          if (!inside(tr, tc)) continue;
          const target = board[tr][tc];
          if (target && target[0] === enemy) add([tr, tc]);
          else if (!target && ep && ep[0] === tr && ep[1] === tc)
            push(from, [tr, tc]);
        }
      } else if (kind === 'N' || kind === 'K') {
        for (const [dr, dc] of kind === 'N' ? KNIGHT : KING) {
          const tr = r + dr;
          const tc = c + dc;
          if (inside(tr, tc) && board[tr][tc]?.[0] !== color)
            push(from, [tr, tc]);
        }
        if (kind === 'K') {
          const row = color === 'w' ? 7 : 0;
          if (r === row && c === 4 && !isAttacked(board, row, 4, enemy)) {
            if (
              castling[`${color}K`] &&
              board[row][7] === `${color}R` &&
              !board[row][5] &&
              !board[row][6] &&
              !isAttacked(board, row, 5, enemy)
            )
              push(from, [row, 6]);
            if (
              castling[`${color}Q`] &&
              board[row][0] === `${color}R` &&
              !board[row][1] &&
              !board[row][2] &&
              !board[row][3] &&
              !isAttacked(board, row, 3, enemy)
            )
              push(from, [row, 2]);
          }
        }
      } else {
        const dirs =
          kind === 'B' ? DIAG : kind === 'R' ? ORTHO : [...DIAG, ...ORTHO];
        for (const [dr, dc] of dirs) {
          let tr = r + dr;
          let tc = c + dc;
          while (inside(tr, tc)) {
            const target = board[tr][tc];
            if (target?.[0] === color) break;
            push(from, [tr, tc]);
            if (target) break;
            tr += dr;
            tc += dc;
          }
        }
      }
    }
  }
  return out;
}

/** Every legal move for `seat` (pseudo-legal moves that do not leave the king in check). */
export function legalMoves(state: ChessState, seat: number): ChessMove[] {
  const color = chessColor(state, seat);
  return pseudoMoves(state, color).filter(
    (m) => !inCheck(applyToBoard(state.board, m, state.ep).board, color),
  );
}

function insufficient(board: Board) {
  const rest = board.flatMap((row, r) =>
    row.flatMap((piece, c) =>
      piece && piece[1] !== 'K'
        ? [{ kind: piece[1], squareColor: (r + c) % 2 }]
        : [],
    ),
  );
  return (
    rest.length === 0 ||
    (rest.length === 1 && rest[0].kind === 'N') ||
    rest.every(
      ({ kind, squareColor }) =>
        kind === 'B' && squareColor === rest[0].squareColor,
    )
  );
}

function positionKey(state: ChessState, legal: ChessMove[]) {
  const ep = state.ep;
  const canCapture =
    ep &&
    legal.some(
      ({ from, to }) =>
        same(to, ep) &&
        from[1] !== to[1] &&
        state.board[from[0]][from[1]]?.[1] === 'P',
    );
  const squares = state.board
    .flat()
    .map((piece) => piece ?? '-')
    .join(',');
  const rights = ['wK', 'wQ', 'bK', 'bQ'] as const;
  return [
    state.turn,
    squares,
    rights.filter((right) => state.castling[right]).join(''),
    canCapture ? ep.join(',') : '-',
  ].join(':');
}

const fresh = (
  starter: 0 | 1,
  mode: ChessMode | null,
  now: number,
): ChessState => ({
  board: initialBoard(),
  turn: starter,
  castling: { wK: true, wQ: true, bK: true, bQ: true },
  ep: null,
  half: 0,
  status: 'playing',
  winner: null,
  check: false,
  last: null,
  history: [],
  taken: [],
  starter,
  ...(mode && {
    clock: {
      mode,
      remaining: [
        CHESS_MODES[mode].minutes * 60_000,
        CHESS_MODES[mode].minutes * 60_000,
      ],
      startedAt: now,
    },
  }),
});

const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];

function clockAt(state: ChessState, now: number) {
  const clock = state.clock;
  if (!clock || state.status !== 'playing') return clock;
  const remaining: ChessClock['remaining'] = [...clock.remaining];
  remaining[state.turn] = Math.max(
    0,
    remaining[state.turn] - Math.max(0, now - clock.startedAt),
  );
  return { ...clock, remaining, startedAt: now };
}

function finish(
  state: ChessState,
  status: Exclude<ChessState['status'], 'playing'>,
  now: number,
  winner: 0 | 1 | null = null,
): ChessState {
  return {
    ...state,
    clock: clockAt(state, now),
    status,
    winner,
    drawOffer: null,
  };
}

function applyMove(state: ChessState, chosen: ChessMove): ChessState {
  const color = chessColor(state, state.turn);
  const piece = state.board[chosen.from[0]][chosen.from[1]]!;
  const { board, captured } = applyToBoard(state.board, chosen, state.ep);

  // castling rights end when the king or a rook moves, or a rook is taken
  const castling = { ...state.castling };
  if (piece[1] === 'K') {
    castling[`${color}K`] = false;
    castling[`${color}Q`] = false;
  }
  for (const sq of [chosen.from, chosen.to]) {
    if (sq[0] === 7 && sq[1] === 0) castling.wQ = false;
    if (sq[0] === 7 && sq[1] === 7) castling.wK = false;
    if (sq[0] === 0 && sq[1] === 0) castling.bQ = false;
    if (sq[0] === 0 && sq[1] === 7) castling.bK = false;
  }

  const double =
    piece[1] === 'P' && Math.abs(chosen.to[0] - chosen.from[0]) === 2;
  const ep: Point | null = double
    ? [(chosen.from[0] + chosen.to[0]) / 2, chosen.from[1]]
    : null;
  const drawOfferUsed: ChessState['drawOfferUsed'] = state.drawOfferUsed && [
    ...state.drawOfferUsed,
  ];
  if (drawOfferUsed && state.drawOffer !== state.turn)
    drawOfferUsed[state.turn] = false;

  return {
    ...state,
    board,
    castling,
    ep,
    half: captured || piece[1] === 'P' ? 0 : state.half + 1,
    last: { from: chosen.from, to: chosen.to, promo: chosen.promo },
    taken: captured ? [...state.taken, captured] : state.taken,
    drawOffer: state.drawOffer === state.turn ? state.drawOffer : null,
    drawOfferUsed,
    turn: (1 - state.turn) as 0 | 1,
    check: false,
  };
}

export function previewChessMove(state: ChessView, move: ChessMove) {
  const chosen = state.legal.find(
    (candidate) => chessUci(candidate) === chessUci(move),
  );
  if (!chosen) return state;
  const next = applyMove(state, chosen);
  return { ...next, check: inCheck(next.board, chessColor(next, next.turn)) };
}

function repeatsOnMove(previous: ChessState, next: ChessState) {
  return (
    next.half > 0 && (previous.positions?.[positionKey(next, [])] ?? 0) >= 2
  );
}

export const chessGame: GameDef<ChessState> = {
  id: 'chess',
  minPlayers: 2,
  maxPlayers: 2,
  autoStart: true,
  defaultOptions: chessOptions(null),
  sanitizeOptions: chessOptions,

  start(_players, _rng, raw, now = Date.now()) {
    const options = chessOptions(raw);
    // Rooms created before mode selection have no mode and keep their turn timer.
    const timed = (raw as { mode?: unknown } | null)?.mode != null;
    return fresh(
      options.hostColor === 'b' ? 1 : 0,
      timed ? options.mode : null,
      now,
    );
  },
  restart: (previous, _players, _rng, _options, now = Date.now()) =>
    fresh(previous.starter === 0 ? 1 : 0, previous.clock?.mode ?? null, now),

  move(state, seat, move, _rng, ctx) {
    if (state.status !== 'playing')
      throw new RoomError('Permainan sudah selesai', 409);
    const now = ctx?.now ?? Date.now();
    const m = move as (ChessMove & { type?: unknown }) | null;
    if (m?.type === 'resign')
      return finish(state, 'resigned', now, seat === 0 ? 1 : 0);
    if (m?.type === 'offer_draw') {
      if (state.drawOffer != null)
        throw new RoomError('Tawaran remis masih menunggu jawaban', 409);
      const from = seat === 0 ? 0 : 1;
      const drawOfferUsed: [boolean, boolean] = state.drawOfferUsed
        ? [...state.drawOfferUsed]
        : [false, false];
      if (drawOfferUsed[from])
        throw new RoomError(
          'Mainkan satu langkah sebelum menawarkan remis lagi',
          409,
        );
      drawOfferUsed[from] = true;
      return { ...state, drawOffer: from, drawOfferUsed };
    }
    if (m?.type === 'accept_draw' || m?.type === 'decline_draw') {
      if (state.drawOffer == null || state.drawOffer === seat)
        throw new RoomError('Tidak ada tawaran remis dari lawan', 409);
      return m.type === 'accept_draw'
        ? finish(state, 'draw', now)
        : { ...state, drawOffer: null };
    }
    if (state.turn !== seat) throw new RoomError('Bukan giliranmu', 409);
    const legal = legalMoves(state, seat);
    const claiming = m?.type === 'claim_draw';
    if (claiming && m.from === undefined && m.to === undefined) {
      if ((state.positions?.[positionKey(state, legal)] ?? 0) < 3)
        throw new RoomError('Posisi belum berulang tiga kali', 409);
      return finish(state, 'draw', now);
    }
    if (!m || !Array.isArray(m.from) || !Array.isArray(m.to))
      throw new RoomError('Langkah tidak valid');

    const promo = m.promo ?? 'Q';
    const chosen = legal.find(
      (l) =>
        same(l.from, m.from) &&
        same(l.to, m.to) &&
        (l.promo === undefined || l.promo === promo),
    );
    if (!chosen) throw new RoomError('Langkah tidak sah', 409);

    const next = applyMove(state, chosen);
    if (claiming) {
      if (!repeatsOnMove(state, next))
        throw new RoomError(
          'Langkah ini tidak mengulang posisi tiga kali',
          409,
        );
      return finish(state, 'draw', now);
    }
    if (state.history)
      next.history = [
        ...state.history,
        { uci: chessUci(chosen), automatic: ctx?.automatic === true },
      ];
    const clock = clockAt(state, now);
    if (clock) {
      clock.remaining[state.turn] += CHESS_MODES[clock.mode].increment * 1000;
      next.clock = clock;
    }
    const { board, half } = next;

    const check = inCheck(board, chessColor(next, next.turn));
    next.check = check;
    const nextLegal = legalMoves(next, 1 - seat);
    if (nextLegal.length === 0) {
      return check
        ? finish(next, 'checkmate', now, state.turn)
        : finish(next, 'stalemate', now);
    }
    const key = positionKey(next, nextLegal);
    const positions =
      half === 0
        ? {}
        : { ...(state.positions ?? { [positionKey(state, legal)]: 1 }) };
    positions[key] = (positions[key] ?? 0) + 1;
    next.positions = positions;
    if (positions[key] >= 5 || half >= 100 || insufficient(board))
      return finish(next, 'draw', now);
    return next;
  },

  passive(move) {
    const type = (move as { type?: unknown } | null)?.type;
    return type === 'offer_draw' || type === 'decline_draw';
  },

  waiting: (state) =>
    state.status === 'playing' && !state.clock
      ? { seats: [state.turn], seconds: 120 }
      : null,

  tick(state, now) {
    const clock = clockAt(state, now);
    if (!clock || state.status !== 'playing' || clock.remaining[state.turn] > 0)
      return null;
    const opponent = state.turn === 0 ? 1 : 0;
    const color = chessColor(state, opponent);
    const hasPiece = state.board.some((row) =>
      row.some((piece) => piece?.[0] === color && piece[1] !== 'K'),
    );
    return hasPiece
      ? finish(state, 'timeout', now, opponent)
      : finish(state, 'draw', now);
  },

  autoMove(state, seat, rng = Math.random) {
    const moves = legalMoves(state, seat);
    if (!moves.length) return null;
    const m = moves[Math.floor(rng() * moves.length)];
    return { from: m.from, to: m.to, promo: m.promo };
  },

  eliminate: (state, seat, _rng, now = Date.now()) =>
    finish(state, 'resigned', now, seat === 0 ? 1 : 0),

  view(state, seat, ctx): ChessView {
    const { positions, history, ...view } = state;
    const myTurn =
      seat !== null && state.status === 'playing' && state.turn === seat;
    const legal = myTurn ? legalMoves(state, seat) : [];
    const canClaimDraw =
      myTurn && (positions?.[positionKey(state, legal)] ?? 0) >= 3;
    const drawMoves =
      myTurn &&
      !canClaimDraw &&
      Object.values(positions ?? {}).some((n) => n >= 2)
        ? legal.filter((move) => repeatsOnMove(state, applyMove(state, move)))
        : [];
    return {
      ...view,
      ...((state.status !== 'playing' || ctx?.practice) &&
        history && { history }),
      clock: clockAt(state, ctx?.now ?? Date.now()),
      legal,
      canClaimDraw,
      drawMoves,
    };
  },

  isOver: (state) => state.status !== 'playing',
};
