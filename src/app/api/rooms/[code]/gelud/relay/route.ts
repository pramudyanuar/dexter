import {
  exchangeGelud,
  relayError,
} from '@/features/games/components/gelud/relay-server';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  try {
    return await exchangeGelud(request, (await params).code);
  } catch (error) {
    return relayError(error);
  }
}
