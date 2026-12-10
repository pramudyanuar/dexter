export const STOCKFISH_JS = 'stockfish-19-lite-single.js';

export function readStockfishScore(line: string) {
  const score = line.match(/\bscore (cp|mate) (-?\d+)/);
  if (!score || /\b(?:upperbound|lowerbound)\b/.test(line)) return null;
  const value = Number(score[2]);
  return score[1] === 'mate' ? (value > 0 ? 1000 : -1000) : value;
}

export const stockfishMove = (line: string) =>
  line.match(/^bestmove ([a-h][1-8][a-h][1-8][qrbn]?)\b/)?.[1];
