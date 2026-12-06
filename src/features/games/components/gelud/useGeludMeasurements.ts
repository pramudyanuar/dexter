'use client';

import * as React from 'react';

function percentile(sorted: number[], p: number) {
  return sorted.length
    ? Math.round(sorted[Math.ceil(p * sorted.length) - 1])
    : null;
}

export default function useGeludMeasurements(
  connected: boolean,
  roomOver: boolean,
) {
  const startedAt = React.useRef(0);
  const firstConnection = React.useRef<number | null>(null);
  const wasConnected = React.useRef(false);
  const drops = React.useRef(0);
  const samples = React.useRef<number[]>([]);
  const lastSample = React.useRef(-1000);
  const [stats, setStats] = React.useState({
    setup: null as number | null,
    drops: 0,
    count: 0,
    p50: null as number | null,
    p95: null as number | null,
  });

  React.useEffect(() => {
    if (roomOver) return;
    startedAt.current ||= performance.now();
    if (connected)
      firstConnection.current ??= Math.round(
        performance.now() - startedAt.current,
      );
    if (wasConnected.current && !connected) drops.current++;
    wasConnected.current = connected;
  }, [connected, roomOver]);

  React.useEffect(() => {
    const refresh = () => {
      const sorted = [...samples.current].sort((a, b) => a - b);
      setStats({
        setup: firstConnection.current,
        drops: drops.current,
        count: sorted.length,
        p50: percentile(sorted, 0.5),
        p95: percentile(sorted, 0.95),
      });
    };
    const timer = roomOver ? setTimeout(refresh, 0) : setInterval(refresh, 750);
    return () => clearInterval(timer);
  }, [roomOver]);

  const record = React.useCallback((sampledAt: number | undefined) => {
    if (sampledAt === undefined || sampledAt - lastSample.current < 250) return;
    const ms = performance.now() - sampledAt;
    if (ms < 0 || ms > 15_000) return;
    lastSample.current = sampledAt;
    samples.current.push(ms);
    if (samples.current.length > 120) samples.current.shift();
  }, []);

  return { stats, record };
}
