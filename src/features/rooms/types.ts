export type GameId =
  | 'connect4'
  | 'suit'
  | 'uno'
  | 'unoflip'
  | 'unomercy'
  | 'battleship'
  | 'gomoku'
  | 'checkers'
  | 'chess'
  | 'dice'
  | 'domino'
  | 'mahjong-hk'
  | 'quiz'
  | 'pictionary'
  | 'sekata'
  | 'dart'
  | 'remo'
  | 'poker'
  | 'werewolf'
  | 'monkeys'
  | 'karambol'
  | 'gelud';
export const BOT_LEVELS = {
  easy: 'Pemula',
  medium: 'Menengah',
  hard: 'Mahir',
} as const;
export type BotLevel = keyof typeof BOT_LEVELS;
export const supportsBots = (game: GameId) =>
  game === 'mahjong-hk' || game === 'chess';

export type RoomStatus = 'waiting' | 'playing' | 'over';

export interface PublicRoom {
  code: string;
  hostName: string;
  players: number;
  capacity: number;
}

/**
 * What is stored. `tokens` are the players' secrets and never leave the
 * server, and neither does `state` as it is: players only ever get `RoomView`.
 */
export interface Room {
  code: string;
  game: GameId;
  /** One slot per seat; seat 0 is the host who created the room */
  tokens: (string | null)[];
  /** Display name per seat, chosen by the player (older rooms may lack it) */
  names?: (string | null)[];
  /** A bot without a token is a lobby opponent. A bot with a token is covering that player. */
  bots?: ({ level: BotLevel; since: number } | null)[];
  seen?: (number | null)[];
  status: RoomStatus;
  /** Game-specific, null until the game starts */
  state: unknown | null;
  /** Settings the admin chose in the waiting room (games that have settings) */
  options?: unknown;
  /** Bumped on every change, so clients can ask "anything new since N?" */
  version: number;
  createdAt: number;
  /** Seats removed from the running game (left, or too many missed turns) */
  out?: boolean[];
  /** Missed turns per seat; at MAX_STRIKES the player is removed */
  strikes?: number[];
  /** When the game last moved on, which is what the turn clock counts from */
  stamp?: number;
  /** Seat of the admin: starts the game and can remove players. Seat 0 when missing. */
  host?: number;
  /** When the admin last changed hands */
  hostAt?: number;
  /** When each seat pressed "keluar" (ms), while the game is running and they may still come back */
  left?: (number | null)[];
  /** Why each removed seat is out */
  why?: (OutWhy | null)[];
  /** Whether the room appears in the public lobby list (defaults to true) */
  public?: boolean;
}

export type OutWhy = 'left' | 'idle' | 'kicked';

/** After leaving, how long a player has to come back before they are removed from the game. */
export const LEAVE_GRACE_MS = 10_000;
/** How long everyone is told that the admin changed. */
export const HOST_NOTICE_MS = 10_000;
/** Missed turns before a player is removed from the game. */
export const MAX_STRIKES = 3;

/** What one player is allowed to see of a room. */
export interface RoomView<V = unknown> {
  code: string;
  game: GameId;
  status: RoomStatus;
  /** The viewer's own seat, or null for someone who is not seated */
  seat: number | null;
  /** Whether each seat is taken */
  joined: boolean[];
  practice?: boolean;
  bots?: (BotLevel | null)[];
  /** Each seat's display name, or null when the player gave none */
  names: (string | null)[];
  capacity: number;
  minPlayers: number;
  version: number;
  /** The game's view for this seat (hidden information removed) */
  state: V | null;
  /** The game's settings: the admin's choice, or the defaults */
  options: unknown;
  /** Seats removed from the game; they can no longer act */
  out: boolean[];
  /** Missed turns per seat, out of `maxStrikes` */
  strikes: number[];
  maxStrikes: number;
  /** Seat of the admin */
  host: number;
  /** Seconds left to announce a new admin, 0 when there is nothing to announce */
  hostNotice: number;
  /** Players who left but may still come back, and the seconds they have */
  leaving: { seat: number; goneIn: number }[];
  /** Why each removed seat is out */
  outWhy: (OutWhy | null)[];
  /** Who the game is waiting for and how many seconds they have left */
  waiting: { seats: number[]; remaining: number; seconds: number } | null;
}

/** One chat line. Chat lives apart from the game, so it can never overwrite a move. */
export interface ChatMsg {
  /** Unique and sortable by time; clients ask for "everything after this id" */
  id: string;
  seat: number;
  text: string;
  /** Catalog ID for a sticker; text is its fallback label. */
  stickerId?: string;
  at: number;
  /** Which channel it was said in (games with private chat); none means everyone */
  channel?: string;
}

/** One message of the call set-up (WebRTC offers, answers and network candidates) between two seats. */
export interface Signal {
  id: string;
  from: number;
  to: number;
  kind: 'hello' | 'offer' | 'answer' | 'ice';
  /** The JSON of the description or candidate; empty for a hello */
  data: string;
  at: number;
}
export const SIGNAL_KEEP = 80;
export const SIGNAL_MAX_BYTES = 8000;

export const CHAT_MAX_LENGTH = 200;
/** Lines kept per room; older ones fall off */
export const CHAT_KEEP = 50;

/** A rule violation to report to the player, with the HTTP status to use. */
export class RoomError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
