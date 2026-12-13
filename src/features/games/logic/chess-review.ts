import {
  chessGame,
  type ChessHistoryEntry,
  type ChessState,
  chessUci,
  legalMoves,
} from '@/features/games/logic/chess';
import {
  readStockfishScore,
  STOCKFISH_JS,
  stockfishMove,
} from '@/features/games/logic/chess-stockfish';

export function replayChess(
  history: ChessHistoryEntry[],
  prefix?: ChessState[],
) {
  const positions: ChessState[] = prefix?.length
    ? [...prefix]
    : [
        {
          ...chessGame.start(2, undefined, undefined, 0),
          history: undefined,
        },
      ];
  let state = positions[positions.length - 1];
  for (const entry of history.slice(positions.length - 1)) {
    const move = legalMoves(state, state.turn).find(
      (candidate) => chessUci(candidate) === entry.uci,
    );
    if (!move) throw new Error('Riwayat langkah catur tidak valid.');
    state = chessGame.move(state, state.turn, move, undefined, {
      host: 0,
      now: 0,
    });
    positions.push(state);
  }
  return positions;
}

export const winChance = (cp: number) =>
  100 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, cp))));
export const moveAccuracy = (loss: number) =>
  loss <= 0 ? 100 : Math.max(0, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669);

const category = (loss: number) => {
  if (loss >= 20) return 'Blunder';
  if (loss >= 10) return 'Kesalahan';
  if (loss >= 5) return 'Kurang akurat';
  if (loss >= 2) return 'Bagus';
  if (loss >= 0.25) return 'Sangat bagus';
  return 'Terbaik';
};

export type Evaluation = {
  cp: number;
  best?: string;
  line?: string[];
  mate?: number;
};
const mean = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

export function summarizeChess(
  history: ChessHistoryEntry[],
  evaluations: Evaluation[],
) {
  const white = evaluations.map(({ cp }, i) =>
    winChance(i % 2 === 0 ? cp : -cp),
  );
  const moves = history.map((entry, i) => {
    const whitePlayed = i % 2 === 0;
    const best = evaluations[i].best;
    const loss =
      best === entry.uci
        ? 0
        : Math.max(0, (white[i] - white[i + 1]) * (whitePlayed ? 1 : -1));
    return {
      ...entry,
      ply: i + 1,
      color: whitePlayed ? ('w' as const) : ('b' as const),
      best,
      line: evaluations[i].line,
      loss,
      accuracy: moveAccuracy(loss),
      category: category(loss),
    };
  });
  const windowSize = Math.min(8, Math.max(2, Math.floor(white.length / 10)));
  const scores = (['w', 'b'] as const).map((color) => {
    const human = moves.filter(
      (move) => move.color === color && !move.automatic,
    );
    if (!human.length) return null;
    let weights = 0;
    let weighted = 0;
    for (const move of human) {
      const start = Math.max(
        0,
        Math.min(
          white.length - windowSize,
          move.ply - Math.floor(windowSize / 2),
        ),
      );
      const window = white.slice(start, start + windowSize);
      const center = mean(window);
      const weight = Math.max(
        0.5,
        Math.sqrt(mean(window.map((n) => (n - center) ** 2))),
      );
      weights += weight;
      weighted += weight * move.accuracy;
    }
    const harmonic = human.some(({ accuracy }) => accuracy === 0)
      ? 0
      : human.length /
        human.reduce((sum, { accuracy }) => sum + 1 / accuracy, 0);
    return (weighted / weights + harmonic) / 2;
  });
  return { moves, scores, evaluations, white };
}

export async function analyzeChess(
  history: ChessHistoryEntry[],
  positions: ChessState[],
  signal: AbortSignal,
  onProgress: (count: number) => void,
  cached: Evaluation[] = [],
) {
  if (cached.length === positions.length)
    return summarizeChess(history, cached);
  signal.throwIfAborted();
  const worker = new Worker('/chess-engine/' + STOCKFISH_JS);
  function command(
    query: string,
    match: (line: string) => boolean,
    onLine?: (line: string) => void,
  ) {
    return new Promise<string>((resolve, reject) => {
      signal.throwIfAborted();
      const timer = setTimeout(failed, 20_000);
      function cleanup() {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
        worker.removeEventListener('message', receive);
        worker.removeEventListener('error', failed);
      }
      function failed() {
        cleanup();
        reject(new Error('Stockfish gagal dimuat atau merespons.'));
      }
      function abort() {
        cleanup();
        reject(signal.reason);
      }
      function receive(event: MessageEvent) {
        for (const raw of String(event.data).split('\n')) {
          const line = raw.trim();
          onLine?.(line);
          if (match(line)) {
            cleanup();
            resolve(line);
            return;
          }
        }
      }
      signal.addEventListener('abort', abort, { once: true });
      worker.addEventListener('message', receive);
      worker.addEventListener('error', failed);
      worker.postMessage(query);
    });
  }

  try {
    await command('uci', (line) => line === 'uciok');
    worker.postMessage('setoption name Hash value 16');
    await command('isready', (line) => line === 'readyok');
    const evaluations = [...cached];
    const played = history.slice(0, evaluations.length).map(({ uci }) => uci);
    for (let i = evaluations.length; i < positions.length; i++) {
      const position = positions[i];
      if (position.status !== 'playing') {
        const mate = position.status === 'checkmate';
        evaluations.push(mate ? { cp: -1000, mate: 0 } : { cp: 0 });
        break;
      }
      worker.postMessage(
        played.length
          ? 'position startpos moves ' + played.join(' ')
          : 'position startpos',
      );
      let evaluation: Evaluation | null = null;
      const result = await command(
        'go nodes 16000',
        (line) => line.startsWith('bestmove '),
        (line) => {
          const cp = readStockfishScore(line);
          if (cp === null) return;
          const mate = line.match(/\bscore mate (-?\d+)/);
          const pv = line.match(/\bpv (.+)$/);
          evaluation = {
            cp,
            ...(mate && { mate: Number(mate[1]) }),
            line: pv?.[1].split(' ').slice(0, 5),
          };
        },
      );
      if (!evaluation) throw new Error('Nilai posisi tidak tersedia.');
      const value: Evaluation = evaluation;
      const best = stockfishMove(result);
      evaluations.push({
        ...value,
        best,
        line: value.line?.[0] === best ? value.line : undefined,
      });
      if (history[i]) played.push(history[i].uci);
      onProgress(Math.min(i + 1, history.length));
    }
    return summarizeChess(history, evaluations);
  } finally {
    worker.terminate();
  }
}
