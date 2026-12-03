import { z } from 'zod';

import { CODE_ALPHABET, normalizeCode } from '@/features/rooms/code-format';

import { MAX_SEATS } from '../seats';

export { MAX_SEATS };
export const codeSchema = z
  .string()
  .max(20)
  .transform(normalizeCode)
  .pipe(z.string().regex(new RegExp(`^[${CODE_ALPHABET}]{6}$`)));
export const idSchema = z.string().regex(/^[a-f0-9]{32}$/);
export const seatSchema = z
  .number()
  .int()
  .min(0)
  .max(MAX_SEATS - 1);
export const sdpSchema = z.string().min(1).max(10_000).startsWith('v=0');
export const relayPacketSchema = z.object({
  to: seatSchema.nullable(),
  raw: z.string().min(1).max(24_000),
  reliable: z.boolean(),
});
export type RelayOut = z.output<typeof relayPacketSchema>;
export type RelayIn = { from: number; raw: string; reliable: boolean };
export const admissionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('create'),
    name: z.string().max(80),
    token: idSchema,
  }),
  z.object({
    type: z.literal('join'),
    code: codeSchema,
    name: z.string().max(80),
    token: idSchema,
  }),
  z.object({ type: z.literal('poll'), code: codeSchema }),
  z.object({
    type: z.literal('offer'),
    code: codeSchema,
    attempt: idSchema,
    sdp: sdpSchema,
  }),
  z.object({
    type: z.literal('answer'),
    code: codeSchema,
    seat: seatSchema,
    attempt: idSchema,
    sdp: sdpSchema,
  }),
  z.object({
    type: z.literal('start'),
    code: codeSchema,
    seats: z.number().int().min(2).max(MAX_SEATS),
  }),
  z.object({
    type: z.literal('checkpoint'),
    code: codeSchema,
    match: idSchema,
    epoch: z.number().int().min(1).max(1000),
    serial: z.number().int().min(0).max(250),
    board: z.string().max(16_384),
    score: z.string().max(8_192),
  }),
  z.object({ type: z.literal('leave'), code: codeSchema }),
  z.object({
    type: z.literal('kick'),
    code: codeSchema,
    seat: seatSchema.min(1),
  }),
  z.object({
    type: z.literal('relay'),
    code: codeSchema,
    packets: z.array(relayPacketSchema).max(24),
  }),
]);
export type Admission = z.output<typeof admissionSchema>;
export type Session = { code: string; token: string; seat: number };
export type Description = { attempt: string; sdp: string };
export type RoomView = {
  code: string;
  seat: number;
  locked: boolean;
  members: (string | null)[];
  offers: (Description | null)[];
  answer: Description | null;
  relays?: boolean[];
};
