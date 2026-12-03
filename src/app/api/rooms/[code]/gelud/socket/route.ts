import { upgradeWebSocket } from '@vercel/functions';

import { MAX_GELUD_PACKET } from '@/features/games/components/gelud/network';
import {
  geludSocketAllowed,
  relayError,
  runGeludSocket,
} from '@/features/games/components/gelud/relay-server';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  try {
    geludSocketAllowed(request);
    const { code } = await params;
    return await upgradeWebSocket((socket) => runGeludSocket(socket, code), {
      maxPayload: MAX_GELUD_PACKET,
    });
  } catch (error) {
    return relayError(error);
  }
}
