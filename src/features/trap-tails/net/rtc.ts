import { newToken } from '@/features/rooms/codes';
import { iceServers } from '@/features/rooms/ice-servers';
import { callRoom } from '@/features/rooms/room-request';

import type {
  Admission,
  Description,
  RelayIn,
  RelayOut,
  RoomView,
  Session,
} from './admission';

const URL = '/api/trap-tails/rooms';
const SIGNAL_TIMEOUT = 25_000;
const RELAY_FALLBACK_MS = 10_000;
const RELAY_INTERVAL_MS = 65;
const RELAY_HANDSHAKE_MS = 12_000;
const CONTROL = 'trap-tails-control';
const REALTIME = 'trap-tails-realtime';
type Peer = {
  id: string;
  pc: RTCPeerConnection;
  control?: RTCDataChannel;
  realtime?: RTCDataChannel;
  ready: boolean;
  last: number;
  applying: boolean;
};
export type ConnectionView = {
  members: (string | null)[];
  connected: number[];
  relayed?: number[];
  locked: boolean;
  pending: boolean;
  error: string;
};
type Handlers = {
  view: (view: ConnectionView) => void;
  packet: (seat: number, raw: string, reliable: boolean) => void;
  connected: (seat: number) => void;
};

export function roomCall(op: Admission, token?: string, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(6000);
  return callRoom(URL, {
    body: op,
    token,
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
}

function gatherIce(pc: RTCPeerConnection, signal: AbortSignal) {
  if (signal.aborted || pc.iceGatheringState === 'complete')
    return Promise.resolve();
  return new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      pc.removeEventListener('icegatheringstatechange', change);
      resolve();
    };
    const change = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    const timer = setTimeout(finish, 3600);
    pc.addEventListener('icegatheringstatechange', change);
    signal.addEventListener('abort', finish, { once: true });
    change();
  });
}

export function connectRoom(session: Session, handlers: Handlers) {
  const abort = new AbortController();
  const host = session.seat === 0;
  const peers = new Map<number, Peer>();
  const relayed = new Set<number>();
  const relayReady = new Set<number>();
  const relayQueue: (RelayOut & { stream: string })[] = [];
  const attempts = new Map<number, string>();
  const removed = new Set<number>();
  const pendingRemoval = new Set<number>();
  let locked = false;
  let members: (string | null)[] = [];
  let pending = true;
  let error = '';
  let failedSince = performance.now();
  let idlePolls = 0;
  let closed = false;
  let busy = false;
  let relayBusy = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let relayTimer: ReturnType<typeof setTimeout> | undefined;
  let wake = () => {};
  const sendRequest = (op: Admission) =>
    roomCall(op, session.token, abort.signal);
  const isSeatReady = (seat: number) =>
    Boolean(peers.get(seat)?.ready) || relayReady.has(seat);
  const emit = () => {
    const readySeats = new Set<number>([session.seat]);
    for (const [seat, p] of peers) if (p.ready) readySeats.add(seat);
    for (const seat of relayReady) readySeats.add(seat);
    handlers.view({
      members,
      locked,
      pending,
      error,
      connected: [...readySeats],
      ...(relayed.size > 0 ? { relayed: [...relayed] } : {}),
    });
  };

  function drop(seat: number) {
    const peer = peers.get(seat);
    const hadRelay = relayed.delete(seat);
    relayReady.delete(seat);
    if (!peer && !hadRelay) return;
    if (peer) {
      peers.delete(seat);
      peer.pc.close();
    }
    emit();
  }

  function scheduleRelay(delay = RELAY_INTERVAL_MS) {
    if (closed || relayed.size === 0) return;
    clearTimeout(relayTimer);
    relayTimer = setTimeout(() => void flushRelay(), delay);
  }

  function activateRelay(seat: number) {
    if (closed || seat === session.seat || removed.has(seat)) return;
    if (relayed.has(seat)) return;
    const peer = peers.get(seat);
    if (peer) {
      peers.delete(seat);
      peer.pc.close();
    }
    relayed.add(seat);
    if (peer?.ready) relayReady.add(seat);
    error = '';
    failedSince = performance.now();
    emit();
    if (peer?.ready) handlers.connected(seat);
    scheduleRelay(10);
  }

  async function flushRelay() {
    if (closed || relayBusy || relayed.size === 0) return;
    relayBusy = true;
    const startedAt = performance.now();
    const batch = relayQueue.splice(0, 20);
    try {
      const response = (await sendRequest({
        type: 'relay',
        code: session.code,
        packets: batch.map(({ to, raw, reliable }) => ({ to, raw, reliable })),
      })) as { packets?: RelayIn[] };
      if (closed) return;
      for (const pkt of response.packets ?? []) {
        if (pkt.from === session.seat || removed.has(pkt.from)) continue;
        if (pkt.raw.length > 65_536) continue;
        activateRelay(pkt.from);
        if (!relayReady.has(pkt.from) || error) {
          const first = !relayReady.has(pkt.from);
          relayReady.add(pkt.from);
          error = '';
          pending = false;
          emit();
          if (first) handlers.connected(pkt.from);
        }
        handlers.packet(pkt.from, pkt.raw, pkt.reliable);
      }
    } catch (cause) {
      if (closed) return;
      // Re-queue reliable packets on transient network errors.
      const reliableOnly = batch.filter((p) => p.reliable);
      if (reliableOnly.length) {
        relayQueue.unshift(...reliableOnly.slice(0, 16));
      }
      if (
        (cause as { status?: number }).status === 404 ||
        (cause as { status?: number }).status === 403
      ) {
        error =
          cause instanceof Error ? cause.message : 'The room is unavailable.';
        pending = false;
        emit();
        stop();
        return;
      }
    } finally {
      relayBusy = false;
      if (!closed && relayed.size > 0) {
        const hasReliable = relayQueue.some((p) => p.reliable);
        const interval = hasReliable ? 25 : RELAY_INTERVAL_MS;
        scheduleRelay(Math.max(10, interval - (performance.now() - startedAt)));
      }
    }
  }

  function setup(seat: number, id: string) {
    drop(seat);
    const pc = new RTCPeerConnection({ iceServers: iceServers() });
    const peer: Peer = {
      id,
      pc,
      ready: false,
      last: performance.now(),
      applying: false,
    };
    peers.set(seat, peer);
    function ready() {
      if (
        peer.ready ||
        peers.get(seat) !== peer ||
        peer.control?.readyState !== 'open' ||
        peer.realtime?.readyState !== 'open'
      )
        return;
      peer.ready = true;
      peer.last = performance.now();
      error = '';
      failedSince = 0;
      pending = false;
      emit();
      handlers.connected(seat);
    }
    function attach(channel: RTCDataChannel) {
      if (channel.label === CONTROL) peer.control = channel;
      else if (channel.label === REALTIME) peer.realtime = channel;
      else {
        channel.close();
        return;
      }
      channel.addEventListener('open', ready);
      channel.addEventListener('close', () => {
        if (!closed && peers.get(seat) === peer) {
          if (peer.ready) activateRelay(seat);
          else {
            drop(seat);
            wake();
          }
        }
      });
      channel.addEventListener('message', (event: MessageEvent) => {
        if (
          peers.get(seat) !== peer ||
          typeof event.data !== 'string' ||
          event.data.length > 65536
        )
          return;
        peer.last = performance.now();
        handlers.packet(seat, event.data, channel.label === CONTROL);
      });
      ready();
    }
    pc.addEventListener('datachannel', (event) => attach(event.channel));
    pc.addEventListener('connectionstatechange', () => {
      if (peers.get(seat) !== peer) return;
      if (pc.connectionState === 'failed') {
        if (!host || peer.ready) activateRelay(seat);
        else {
          drop(seat);
          wake();
        }
      }
    });
    if (!host) {
      attach(pc.createDataChannel(CONTROL, { ordered: true }));
      attach(
        pc.createDataChannel(REALTIME, { ordered: false, maxRetransmits: 0 }),
      );
    }
    return peer;
  }

  async function offer() {
    if (typeof RTCPeerConnection === 'undefined') {
      activateRelay(0);
      return;
    }
    const peer = setup(0, newToken());
    await peer.pc.setLocalDescription(await peer.pc.createOffer());
    await gatherIce(peer.pc, abort.signal);
    if (closed || peers.get(0) !== peer) return;
    const sdp = peer.pc.localDescription?.sdp;
    if (!sdp) throw new Error('Empty WebRTC offer.');
    await sendRequest({
      type: 'offer',
      code: session.code,
      attempt: peer.id,
      sdp,
    });
  }

  async function answer(seat: number, desc: Description) {
    if (typeof RTCPeerConnection === 'undefined') {
      activateRelay(seat);
      return;
    }
    const peer = setup(seat, desc.attempt);
    try {
      await peer.pc.setRemoteDescription({ type: 'offer', sdp: desc.sdp });
      await peer.pc.setLocalDescription(await peer.pc.createAnswer());
      await gatherIce(peer.pc, abort.signal);
      if (closed || peers.get(seat) !== peer) return;
      const sdp = peer.pc.localDescription?.sdp;
      if (!sdp) throw new Error('Empty WebRTC answer.');
      await sendRequest({
        type: 'answer',
        code: session.code,
        seat,
        attempt: peer.id,
        sdp,
      });
    } catch {
      if (peers.get(seat) === peer && !closed) drop(seat);
    }
  }

  async function poll() {
    if (busy || closed) return;
    busy = true;
    try {
      const now = performance.now();
      if (closed) return;
      for (const [seat, peer] of peers) {
        if (peer.ready && now - peer.last > 5500) activateRelay(seat);
        else if (!peer.ready && now - peer.last > 9000 && !peer.applying)
          drop(seat);
      }
      for (const seat of pendingRemoval) {
        await sendRequest({ type: 'kick', code: session.code, seat });
        pendingRemoval.delete(seat);
        members = members.map((name, i) => (i === seat ? null : name));
        emit();
      }
      const connected = host
        ? members.filter(Boolean).length > 1 &&
          members.every((name, i) => !name || i === 0 || isSeatReady(i))
        : isSeatReady(0);
      if (connected && (!host || (locked && peers.size === 0))) return;
      if (!connected && failedSince === 0) failedSince = now;
      if (
        !host &&
        !connected &&
        !relayed.has(0) &&
        (typeof RTCPeerConnection === 'undefined' ||
          now - failedSince > RELAY_FALLBACK_MS)
      ) {
        activateRelay(0);
        return;
      }
      if (
        !connected &&
        (!host || members.filter(Boolean).length > 1) &&
        now - failedSince > (host ? SIGNAL_TIMEOUT : RELAY_HANDSHAKE_MS)
      ) {
        const next = host
          ? 'A player disconnected.'
          : 'HTTPS relay did not reach the host. Check the link or reconnect.';
        if (error !== next) {
          error = next;
          emit();
        }
        if (!host) return;
      }
      const state = (await sendRequest({
        type: 'poll',
        code: session.code,
      })) as RoomView;
      if (closed) return;
      members = state.members;
      idlePolls =
        host && members.filter(Boolean).length === 1
          ? Math.min(3, idlePolls + 1)
          : 0;
      locked = state.locked;
      pending = false;
      emit();
      if (host) {
        for (let i = 1; i < members.length; i++) {
          if (!members[i] || removed.has(i)) {
            drop(i);
            attempts.delete(i);
            continue;
          }
          if (state.relays?.[i]) {
            activateRelay(i);
            continue;
          }
          if (relayed.has(i)) continue;
          const desc = state.offers[i];
          const peer = peers.get(i);
          if (
            desc &&
            peer?.id !== desc.attempt &&
            attempts.get(i) !== desc.attempt
          ) {
            attempts.set(i, desc.attempt);
            void answer(i, desc);
          }
        }
      } else if (!relayed.has(0)) {
        const peer = peers.get(0);
        if (!peer) void offer().catch(() => activateRelay(0));
        else if (
          state.answer?.attempt === peer.id &&
          peer.pc.signalingState === 'have-local-offer' &&
          !peer.applying
        ) {
          peer.applying = true;
          await peer.pc.setRemoteDescription({
            type: 'answer',
            sdp: state.answer.sdp,
          });
          peer.applying = false;
        }
      }
    } catch (cause) {
      if (closed) return;
      if (!host && !isSeatReady(0) && !relayed.has(0)) drop(0);
      if (
        (cause as { status?: number }).status === 404 ||
        (cause as { status?: number }).status === 403
      ) {
        error =
          cause instanceof Error ? cause.message : 'The room is unavailable.';
        pending = false;
        emit();
        stop();
        return;
      }
      error =
        cause instanceof Error
          ? cause.message
          : 'The room connection was lost.';
      pending = false;
      emit();
    } finally {
      busy = false;
      if (!closed) {
        clearTimeout(timer);
        const delay = idlePolls
          ? Math.min(6800, 850 * 2 ** idlePolls)
          : locked
            ? error
              ? 3500
              : 1400
            : 1200;
        timer = setTimeout(() => void poll(), delay);
      }
    }
  }
  wake = () => {
    if (closed) return;
    clearTimeout(timer);
    timer = setTimeout(() => void poll(), 120);
  };
  wake();

  function stop() {
    closed = true;
    abort.abort();
    clearTimeout(timer);
    clearTimeout(relayTimer);
    for (const peer of peers.values()) peer.pc.close();
    peers.clear();
    relayed.clear();
    relayReady.clear();
    relayQueue.length = 0;
  }
  return {
    send(
      seat: number | null,
      packet: string,
      reliable: boolean,
      stream: string,
    ) {
      for (const [index, peer] of peers) {
        if (seat !== null && seat !== index) continue;
        const channel = reliable ? peer.control : peer.realtime;
        if (
          channel?.readyState === 'open' &&
          channel.bufferedAmount < (reliable ? 512_000 : 64_000)
        )
          channel.send(packet);
      }
      if (relayed.size > 0 && packet.length <= 24_000) {
        const targets =
          seat !== null ? (relayed.has(seat) ? [seat] : []) : [...relayed];
        for (const target of targets) {
          if (!reliable) {
            const idx = relayQueue.findIndex(
              (p) => !p.reliable && p.to === target && p.stream === stream,
            );
            if (idx >= 0) {
              relayQueue[idx] = { to: target, raw: packet, reliable, stream };
              continue;
            }
          }
          if (relayQueue.length < 48) {
            relayQueue.push({ to: target, raw: packet, reliable, stream });
          }
        }
        if (targets.length > 0 && reliable && !relayBusy) {
          scheduleRelay(15);
        }
      }
    },
    lock(seats: number) {
      return sendRequest({ type: 'start', code: session.code, seats }).then(
        () => {
          locked = true;
          emit();
        },
      );
    },
    kick(seat: number) {
      if (!host || closed || removed.has(seat)) return;
      removed.add(seat);
      pendingRemoval.add(seat);
      drop(seat);
      wake();
    },
    useRelay() {
      if (!host) activateRelay(0);
    },
    retry() {
      if (closed) return;
      failedSince = performance.now();
      idlePolls = 0;
      error = '';
      if (!host && !relayed.has(0)) drop(0);
      emit();
      wake();
    },
    stop,
  };
}
