import { z } from 'zod';

export const GELUD_CONNECTIONS = {
  webrtc: 'WebRTC',
  turn: 'WebRTC · TURN/TLS 443',
  websocket: 'WebSocket (WSS)',
  https: 'HTTPS long polling',
} as const;

export type GeludConnection = keyof typeof GELUD_CONNECTIONS;

export function geludConnection(options: unknown): GeludConnection {
  const value = (options as { connection?: unknown } | null)?.connection;
  return typeof value === 'string' && Object.hasOwn(GELUD_CONNECTIONS, value)
    ? (value as GeludConnection)
    : 'webrtc';
}

export const MAX_GELUD_PACKET = 16_384;

const meter = z.number();
const winner = z.union([z.literal(0), z.literal(1)]);
const fighter = z.object({
  id: winner,
  name: z.string().max(48),
  x: meter,
  y: meter,
  vx: meter,
  vy: meter,
  facing: z.union([z.literal(-1), z.literal(1)]),
  hp: meter,
  maxHp: meter,
  superMeter: meter,
  action: z.enum([
    'idle',
    'walk',
    'jump',
    'block',
    'punch',
    'kick',
    'special',
    'hit',
    'ko',
  ]),
  actionTimer: meter,
  hasHit: z.boolean(),
  roundsWon: meter,
});
const packet = z.discriminatedUnion('type', [
  z.object({ type: z.literal('hello') }),
  z.object({
    type: z.literal('input'),
    input: z.object({
      left: z.boolean(),
      right: z.boolean(),
      jump: z.boolean(),
      block: z.boolean(),
      punch: z.boolean(),
      kick: z.boolean(),
      special: z.boolean(),
    }),
    sampledAt: z.number().nonnegative().optional(),
  }),
  z.object({
    type: z.literal('state'),
    state: z.object({
      mode: z.literal('2p'),
      fighters: z.tuple([fighter, fighter]),
      round: meter,
      timer: meter,
      phase: z.enum(['fight', 'round-over', 'match-over']),
      phaseTimer: meter,
      winner: winner.nullable(),
      sparks: z.array(
        z.object({
          x: meter,
          y: meter,
          vx: meter,
          vy: meter,
          life: meter,
          color: z.string().max(32),
        }),
      ),
      shake: meter,
      banner: z.string().max(120),
    }),
    events: z.object({
      hit: z.boolean(),
      blocked: z.boolean(),
      special: z.boolean(),
      ko: z.boolean(),
    }),
    sampledAt: z.number().nonnegative().optional(),
  }),
]);

export function geludPacket(raw: string, from: number) {
  if (raw.length > MAX_GELUD_PACKET) return null;
  try {
    const result = packet.safeParse(JSON.parse(raw));
    if (!result.success) return null;
    const kind = result.data.type;
    return kind === 'hello' || kind === (from === 0 ? 'state' : 'input')
      ? result.data
      : null;
  } catch {
    return null;
  }
}
