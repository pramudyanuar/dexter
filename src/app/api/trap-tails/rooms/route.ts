import { runRoom } from '@/lib/trap-tails/rooms';

import { createLimiter } from '@/features/rooms/rate-limit';
import { RoomError } from '@/features/rooms/types';
import { admissionSchema } from '@/features/trap-tails/net/admission';

const throttle = createLimiter(240, 60_000);
const maxBody = 32_768;
const noStore = { 'Cache-Control': 'no-store' };

export async function POST(request: Request) {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local';
  if (!throttle.allow(ip))
    return Response.json(
      { error: 'Terlalu banyak permintaan.' },
      { status: 429, headers: noStore },
    );
  const reader = request.body?.getReader();
  if (!reader)
    return Response.json(
      { error: 'Permintaan kosong.' },
      { status: 400, headers: noStore },
    );
  let body = '';
  let length = 0;
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > maxBody) {
        await reader.cancel();
        return Response.json(
          { error: 'Permintaan terlalu besar.' },
          { status: 413, headers: noStore },
        );
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    let raw: unknown;
    try {
      raw = JSON.parse(body);
    } catch {
      raw = null;
    }
    const data = admissionSchema.safeParse(raw);
    if (!data.success)
      return Response.json(
        { error: 'Permintaan room tidak valid.' },
        { status: 400, headers: noStore },
      );
    const response = await runRoom(
      data.data,
      request.headers.get('x-player-token'),
      ip,
    );
    return Response.json(response.value, {
      headers: {
        ...noStore,
        'X-Trap-Tails-Commands': String(response.commands),
        'X-Trap-Tails-Backing': response.backing,
      },
    });
  } catch (error) {
    const status = error instanceof RoomError ? error.status : 503;
    const message =
      error instanceof RoomError
        ? error.message
        : 'Layanan room belum bisa dihubungi.';
    return Response.json({ error: message }, { headers: noStore, status });
  }
}
