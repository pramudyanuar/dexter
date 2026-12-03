'use client';

import * as React from 'react';

import type { GeludConnection } from '@/features/games/components/gelud/network';
import { callRoom } from '@/features/rooms/room-request';

const HELLO = JSON.stringify({ type: 'hello' });
const HELLO_MS = 700;
const PEER_TIMEOUT_MS = 4500;
const WAIT_TIMEOUT_MS = 15_000;
const HTTP_INTERVAL_MS = 100;

export default function useGeludRelay({
  active,
  code,
  token,
  match,
  connection,
  onMessage,
}: {
  active: boolean;
  code: string;
  token: string;
  match: number;
  connection: GeludConnection;
  onMessage: (raw: string) => void;
}) {
  const [connected, setConnected] = React.useState(false);
  const [timedOut, setTimedOut] = React.useState(false);
  const [error, setError] = React.useState('');
  const [retryCount, setRetryCount] = React.useState(0);
  const transmit = React.useRef<((packet: string) => void) | null>(null);
  const receive = React.useEffectEvent(onMessage);
  const send = React.useCallback((payload: unknown) => {
    transmit.current?.(JSON.stringify(payload));
  }, []);
  const supported =
    connection !== 'websocket' || typeof WebSocket !== 'undefined';

  React.useEffect(() => {
    if (!active || !supported || !token) return;
    const controller = new AbortController();
    const base = `/api/rooms/${encodeURIComponent(code)}/gelud`;
    let socket: WebSocket | undefined;
    let scheduled: ReturnType<typeof setTimeout> | undefined;
    let stopWaitingAt = Date.now() + WAIT_TIMEOUT_MS;
    let lastReceived = 0;
    let lastSent = 0;
    let online = false;

    function markOnline(value: boolean) {
      if (online === value) return;
      online = value;
      setConnected(value);
    }

    function accept(raw: string) {
      lastReceived = Date.now();
      stopWaitingAt = lastReceived + WAIT_TIMEOUT_MS;
      markOnline(true);
      if (raw !== HELLO) receive(raw);
    }

    function stop(message: string) {
      controller.abort();
      clearInterval(health);
      clearTimeout(scheduled);
      socket?.close();
      transmit.current = null;
      markOnline(false);
      setError(message);
      setTimedOut(true);
    }

    const health = setInterval(() => {
      const now = Date.now();
      if (now >= stopWaitingAt) {
        stop('Jalur koneksi ini belum tersambung ke lawan.');
      } else if (now - lastReceived > PEER_TIMEOUT_MS) {
        markOnline(false);
      }
      if (connection === 'websocket' && now - lastSent >= HELLO_MS)
        transmit.current?.(HELLO);
    }, 250);

    if (connection === 'websocket') {
      function connectSocket() {
        const url = new URL(`${base}/socket`, window.location.origin);
        url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
        const current = new WebSocket(url);
        socket = current;
        transmit.current = (packet) => {
          if (
            current.readyState === WebSocket.OPEN &&
            current.bufferedAmount < 24_000
          ) {
            current.send(packet);
            lastSent = Date.now();
          }
        };
        current.onopen = () => current.send(JSON.stringify({ token, match }));
        current.onmessage = ({ data }) => {
          if (!controller.signal.aborted && typeof data === 'string')
            accept(data);
        };
        current.onclose = ({ code }) => {
          if (controller.signal.aborted) return;
          markOnline(false);
          if (code === 1008) stop('WebSocket ditolak oleh server Gelud.');
          else scheduled = setTimeout(connectSocket, 900);
        };
      }
      connectSocket();
    } else {
      let pending: string | undefined;
      let after: string | undefined;
      transmit.current = (packet) => {
        pending = packet;
      };
      async function poll() {
        const start = Date.now();
        const packet =
          pending ?? (start - lastSent >= HELLO_MS ? HELLO : undefined);
        pending = undefined;
        try {
          const { frame } = await callRoom(`${base}/relay`, {
            token,
            body: { match, after, packet },
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(4500),
            ]),
          });
          if (controller.signal.aborted) return;
          if (packet) lastSent = start;
          if (
            typeof frame?.packet === 'string' &&
            typeof frame.id === 'string'
          ) {
            after = frame.id;
            accept(frame.packet);
          }
        } catch (cause) {
          if (controller.signal.aborted) return;
          const status = (cause as { status?: number }).status;
          if (status && [400, 403, 404, 409, 503].includes(status)) {
            stop((cause as Error).message);
            return;
          }
        }
        scheduled = setTimeout(
          poll,
          Math.max(0, HTTP_INTERVAL_MS - (Date.now() - start)),
        );
      }
      void poll();
    }

    return () => {
      controller.abort();
      clearInterval(health);
      clearTimeout(scheduled);
      socket?.close();
      transmit.current = null;
      setConnected(false);
      setTimedOut(false);
      setError('');
    };
  }, [active, code, token, match, connection, supported, retryCount]);

  return {
    connected,
    supported,
    timedOut,
    error,
    send,
    retry: () => setRetryCount((n) => n + 1),
  };
}
