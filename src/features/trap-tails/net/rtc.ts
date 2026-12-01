import { newToken } from '@/features/rooms/codes';
import { iceServers } from '@/features/rooms/ice-servers';
import { callRoom } from '@/features/rooms/room-request';

import type { Admission, Description, RoomView, Session } from './admission';

const URL = '/api/trap-tails/rooms';
const SIGNAL_TIMEOUT = 25_000;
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
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wake = () => {};
  const sendRequest = (op: Admission) =>
    roomCall(op, session.token, abort.signal);
  const emit = () =>
    handlers.view({
      members,
      locked,
      pending,
      error,
      connected: [
        session.seat,
        ...[...peers].filter(([, p]) => p.ready).map(([seat]) => seat),
      ],
    });

  function drop(seat: number) {
    const peer = peers.get(seat);
    if (!peer) return;
    peers.delete(seat);
    peer.pc.close();
    emit();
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
          drop(seat);
          wake();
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
      if (
        (pc.connectionState === 'failed' ||
          (peer.ready && pc.connectionState === 'disconnected')) &&
        peers.get(seat) === peer
      ) {
        drop(seat);
        wake();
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
        if (peer.ready && now - peer.last > 5500) drop(seat);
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
          members.every((name, i) => !name || i === 0 || peers.get(i)?.ready)
        : Boolean(peers.get(0)?.ready);
      if (connected && (locked || !host)) return;
      if (!connected && failedSince === 0) failedSince = now;
      if (
        !connected &&
        (!host || members.filter(Boolean).length > 1) &&
        now - failedSince > SIGNAL_TIMEOUT
      ) {
        const next = host
          ? 'A player disconnected.'
          : 'Could not connect. Try again or use another network.';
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
      } else {
        const peer = peers.get(0);
        if (!peer) await offer();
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
      if (!host && !peers.get(0)?.ready) drop(0);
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
            : 1700;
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
    for (const peer of peers.values()) peer.pc.close();
    peers.clear();
  }
  return {
    send(seat: number | null, packet: string, reliable: boolean) {
      for (const [index, peer] of peers) {
        if (seat !== null && seat !== index) continue;
        const channel = reliable ? peer.control : peer.realtime;
        if (
          channel?.readyState === 'open' &&
          channel.bufferedAmount < (reliable ? 512_000 : 64_000)
        )
          channel.send(packet);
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
      wake();
    },
    retry() {
      if (closed) return;
      failedSince = performance.now();
      idlePolls = 0;
      error = '';
      if (!host) drop(0);
      emit();
      wake();
    },
    stop,
  };
}
