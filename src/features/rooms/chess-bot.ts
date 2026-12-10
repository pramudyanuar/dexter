import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

import {
  chessGame,
  chessPosition,
  type ChessState,
  chessUci,
  type ChessView,
  type Kind,
} from '@/features/games/logic/chess';
import {
  readStockfishScore,
  STOCKFISH_JS,
  stockfishMove,
} from '@/features/games/logic/chess-stockfish';
import type { BotLevel } from '@/features/rooms/types';

const stockfishPath = join(
  process.cwd(),
  'public',
  'chess-engine',
  STOCKFISH_JS,
);

const profiles = {
  easy: { skill: 0, depth: 5, time: 140 },
  medium: { skill: 6, depth: 9, time: 280 },
  hard: { skill: 14, depth: 13, time: 500 },
};

export async function chooseChessMove(state: ChessState, level: BotLevel) {
  const view = chessGame.view(state, state.turn) as ChessView;
  const { legal } = view;
  if (!legal.length) return null;
  const offered = state.drawOffer != null && state.drawOffer !== state.turn;
  const fallback = () =>
    [...legal].sort((a, b) => {
      const captures = (move: typeof a) => {
        const [r, c] = move.to;
        const piece = state.board[r][c];
        return (
          (piece
            ? { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 }[piece[1] as Kind]
            : 0) -
          (Math.abs(3.5 - r) + Math.abs(3.5 - c)) * 0.08
        );
      };
      return captures(b) - captures(a);
    })[0];

  let best: { move?: string; cp: number | null };
  try {
    best = await search(state, level);
  } catch (err) {
    // eslint-disable-next-line no-console -- report engine failures even when the room can continue
    console.warn('Stockfish search failed', err);
    return offered ? { type: 'decline_draw' } : fallback();
  }

  const { cp } = best;
  if (offered) {
    return {
      type:
        cp !== null &&
        (cp <= -100 ||
          ((state.history?.length ?? 0) >= 40 && Math.abs(cp) < 35))
          ? 'accept_draw'
          : 'decline_draw',
    };
  }
  if (cp !== null && cp <= 20) {
    if (view.canClaimDraw) return { type: 'claim_draw' };
    const repetition = view.drawMoves.find(
      (move) => chessUci(move) === best.move,
    );
    if (repetition) return { ...repetition, type: 'claim_draw' };
  }
  return legal.find((move) => chessUci(move) === best.move) ?? fallback();
}

function search(state: ChessState, level: BotLevel) {
  const { skill, depth, time } = profiles[level];
  const clock = state.clock;
  const remaining = clock
    ? clock.remaining[state.turn] - Math.max(0, Date.now() - clock.startedAt)
    : Infinity;
  const think = Math.max(30, Math.min(time, remaining - 350));
  const position = chessPosition(state);
  return new Promise<{ move?: string; cp: number | null }>(
    (resolve, reject) => {
      const engine = spawn(process.execPath, [stockfishPath], {
        stdio: ['pipe', 'pipe', 'ignore'],
        windowsHide: true,
      });
      const lines = createInterface({ input: engine.stdout });
      const send = (command: string) => engine.stdin.write(command + '\n');
      const timer = setTimeout(
        () => fail(new Error('Stockfish search timed out')),
        2_500,
      );
      let cp: number | null = null;
      const cleanup = () => {
        clearTimeout(timer);
        lines.close();
        engine.kill();
      };
      function fail(error: Error) {
        cleanup();
        reject(error);
      }
      engine.once('error', fail);
      engine.stdin.on('error', fail);
      engine.once('exit', (code) =>
        fail(new Error('Stockfish exited: ' + code)),
      );
      lines.on('line', (line) => {
        if (line === 'uciok') {
          send('setoption name Hash value 16');
          send('setoption name Skill Level value ' + skill);
          send('isready');
        } else if (line === 'readyok') {
          send('position ' + position);
          send('go depth ' + depth + ' movetime ' + think);
        } else if (line.startsWith('bestmove ')) {
          cleanup();
          resolve({ move: stockfishMove(line), cp });
        } else {
          cp = readStockfishScore(line) ?? cp;
        }
      });
      send('uci');
    },
  );
}
