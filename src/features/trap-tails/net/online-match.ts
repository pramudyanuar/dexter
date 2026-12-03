import { newToken } from '@/features/rooms/codes';

import { MAX_SEATS, type Session } from './admission';
import {
  boardHash,
  buildMatch,
  buildRace,
  type Cursor,
  fromMask,
  type GuestPacket,
  type HostPacket,
  inArena,
  inputMask,
  lobbyId,
  type LobbyPose,
  packMatch,
  packRace,
  readPacket,
} from './protocol';
import { type ConnectionView, connectRoom, roomCall } from './rtc';
import { type ArenaId, courseAt, DEFAULT_BOUNDS } from '../content';
import {
  type Action,
  chooseRunner,
  CRATE_OPEN_TICK,
  defaultRoster,
  dispatchMatch,
  type Match,
  newMatch,
  type Race,
  type Rules,
  tickParty,
} from '../match';
import { type Frame, type Input, STEP, stepRun } from '../movement';

const IDLE = fromMask(0);
const SNAPSHOT_EVERY = 3;
const INPUT_HISTORY = 36;
const LOBBY_INTERVAL = 120;
type Command = GuestPacket & { type: 'input' };
type Sample = { race: Race; at: number };
type Pending = { seq: number; input: Input };
type Envelope = {
  v: 1;
  matchId: string;
  epoch: number;
  roundId: number;
  phaseSeq: number;
  seq: number;
};
type WithoutHeader<T> = T extends Envelope ? Omit<T, keyof Envelope> : never;
export type OnlineView = ConnectionView & {
  latency: number | null;
  lost: boolean;
  votes: (ArenaId | null)[];
  looks?: typeof defaultRoster;
};

export function openOnlineMatch(
  session: Session,
  notify: (view: OnlineView) => void,
) {
  const authority = session.seat === 0;
  let match: Match | null = null;
  let matchId = lobbyId;
  let epoch = 0;
  let seq = 0;
  let hostSeq = 0;
  let jumpId = 0;
  let closed = false;
  let stopped = false;
  let lost = false;
  let latency: number | null = null;
  let nextSync = 0;
  let lastResync = 0;
  let clientStep = 0;
  let lastCursorSent = 0;
  let sentCursor: Cursor | undefined;
  let clientCursor: Cursor | undefined;
  let pending: Pending[] = [];
  let predicted: Frame | null = null;
  let predictionAim = { x: 0, y: 0 };
  let samples: Sample[] = [];
  let snapshotInterval = 100;
  let jumpQueued = false;
  let lastLobbySent = 0;
  const votes: (ArenaId | null)[] = Array.from(
    { length: MAX_SEATS },
    () => null,
  );
  let looks = defaultRoster;
  const lobbyPlayers = new Map<
    number,
    { previous: LobbyPose; player: LobbyPose; at: number; seq: number }
  >();
  const cursors = new Map<number, Cursor>();
  const commands = new Map<number, Command>();
  const commandTime = new Map<number, number>();
  const controlSeq = new Map<number, number>();
  const lastJump = new Map<number, number>();
  const lastPreview = new Map<number, number>();
  const ack = Array.from({ length: MAX_SEATS }, () => 0);
  const forfeits = new Set<number>();
  let view: ConnectionView = {
    members: [],
    connected: [],
    locked: false,
    pending: true,
    error: '',
  };
  let roster:
    | {
        members: (string | null)[];
        connected: number[];
        votes?: (ArenaId | null)[];
        looks?: typeof defaultRoster;
      }
    | undefined;
  let lobbyState = '';
  function publish() {
    const publicRoster =
      authority || !view.connected.includes(0) ? undefined : roster;
    notify({
      ...view,
      ...publicRoster,
      latency,
      lost,
      votes: authority ? [...votes] : (publicRoster?.votes ?? []),
      looks: authority ? looks : publicRoster?.looks,
    });
  }
  function header(): Envelope {
    return {
      v: 1,
      matchId,
      epoch,
      roundId: match?.round ?? 0,
      phaseSeq: match?.serial ?? 0,
      seq: ++seq,
    };
  }
  function send(
    packet: WithoutHeader<HostPacket | GuestPacket>,
    reliable: boolean,
    seat: number | null = null,
  ) {
    wire.send(
      authority ? seat : 0,
      JSON.stringify({ ...header(), ...packet }),
      reliable,
      packet.type,
    );
  }
  function sync(seat: number | null = null) {
    if (!match) return;
    send({ type: 'sync', state: packMatch(match), paused: false }, true, seat);
  }
  function sendRoster(seat: number | null = null) {
    if (view.members.length === MAX_SEATS) {
      send(
        {
          type: 'room',
          members: view.members,
          connected: view.connected,
          votes,
          looks,
        },
        true,
        seat,
      );
    }
  }
  function rememberLobby(seat: number, player: LobbyPose, seq: number) {
    const old = lobbyPlayers.get(seat);
    if (seat === session.seat || (old && seq <= old.seq)) return false;
    const at = performance.now();
    if (authority && old && at - old.at < LOBBY_INTERVAL * 0.65) return false;
    lobbyPlayers.set(seat, {
      previous: old?.player ?? player,
      player,
      at,
      seq,
    });
    return true;
  }
  function acceptAction(action: Action) {
    if (!match) return;
    const next = dispatchMatch(match, action);
    if (next === match) return;
    const previous = match;
    match = next;
    if (match.serial !== previous.serial) phaseChanged();
    else sync();
  }
  function updateGuest(msg: HostPacket, reliable: boolean) {
    if (msg.type === 'room' && reliable) {
      roster = msg;
      publish();
      return;
    }
    if (
      msg.type === 'lobbyPose' &&
      !reliable &&
      !match &&
      msg.matchId === lobbyId
    ) {
      rememberLobby(msg.seat, msg.player, msg.seq);
      return;
    }
    if (msg.type === 'pong' && !reliable) {
      if (msg.stamp > 0) {
        latency = Math.max(0, Math.round(performance.now() - msg.stamp));
        publish();
      }
      return;
    }
    if (msg.type === 'closed' && reliable) {
      lost = true;
      closed = true;
      wire.stop();
      publish();
      return;
    }
    if (msg.type === 'sync' && reliable) {
      if (
        msg.epoch < epoch ||
        msg.seq <= hostSeq ||
        msg.roundId !== msg.state.round ||
        msg.phaseSeq !== msg.state.serial ||
        session.seat >= msg.state.rules.seats
      )
        return;
      const same = msg.matchId === matchId;
      if (same && match && msg.phaseSeq < match.serial) return;
      const previous = match;
      const decoded = buildMatch(msg.state, match, same);
      if (
        same &&
        previous?.serial === decoded.serial &&
        previous.race.tick > decoded.race.tick
      )
        decoded.race = previous.race;
      match = decoded;
      hostSeq = msg.seq;
      epoch = msg.epoch;
      matchId = msg.matchId;
      if (!same || previous?.serial !== match.serial) {
        cursors.clear();
        clientCursor = undefined;
        sentCursor = undefined;
        pending = [];
        predicted = null;
        samples = [];
        snapshotInterval = 100;
      }
      if (match.phase === 'race' && !predicted) reconcile(match.race, 0);
      publish();
      return;
    }
    if (
      !match ||
      msg.matchId !== matchId ||
      msg.epoch !== epoch ||
      msg.phaseSeq !== match.serial ||
      msg.roundId !== match.round ||
      reliable
    )
      return;
    if (
      msg.type === 'cursor' &&
      msg.seat < match.rules.seats &&
      inArena(msg.cursor, match.course.bounds)
    ) {
      if (msg.seq <= (lastPreview.get(msg.seat) ?? 0)) return;
      lastPreview.set(msg.seat, msg.seq);
      if (msg.seat !== session.seat) cursors.set(msg.seat, msg.cursor);
    } else if (
      msg.type === 'snapshot' &&
      match.phase === 'race' &&
      msg.race.tick > match.race.tick &&
      msg.revision === match.nextPart &&
      msg.race.players.length === match.rules.seats &&
      msg.ack.length === match.rules.seats &&
      msg.race.active.every((seat) => seat < match!.rules.seats)
    ) {
      if (msg.boardHash !== boardHash(match.board, match.removedTerrain)) {
        const now = performance.now();
        if (now - lastResync > 500) {
          lastResync = now;
          send({ type: 'hello' }, true);
        }
        return;
      }
      const race = buildRace(msg.race, match.course);
      match = { ...match, left: msg.left, race };
      reconcile(race, msg.ack[session.seat]);
    }
  }

  function reconcile(race: Race, last: number) {
    if (!match) return;
    const own = race.players[session.seat];
    const previous = predicted?.player;
    pending = pending.filter((record) => record.seq > last);
    predicted = { tick: race.tick, layout: race.layout, player: own };
    if (own.pose !== 'dead' && own.pose !== 'finish') {
      for (const record of pending)
        predicted = stepRun(
          match.course,
          predicted,
          record.input,
          undefined,
          match.rules.movement,
        );
    }
    if (previous && own.pose !== 'dead' && own.pose !== 'finish') {
      const dx = previous.x - predicted.player.x;
      const dy = previous.y - predicted.player.y;
      if (Math.hypot(dx, dy) < 1.15)
        predictionAim = { x: predictionAim.x + dx, y: predictionAim.y + dy };
      else predictionAim = { x: 0, y: 0 };
    } else predictionAim = { x: 0, y: 0 };
    const at = performance.now();
    const lastSample = samples.at(-1);
    if (lastSample)
      snapshotInterval +=
        (Math.min(at - lastSample.at, 300) - snapshotInterval) * 0.25;
    samples.push({ race, at });
    if (samples.length > 8) samples.shift();
  }

  function receive(seat: number, raw: string, reliable: boolean) {
    if (forfeits.has(seat)) return;
    if (!authority) {
      const packet = readPacket(raw, 'host');
      if (packet) updateGuest(packet, reliable);
      return;
    }
    const packet = readPacket(raw, 'guest');
    if (!packet) return;
    if (packet.type === 'hello' && reliable) {
      if (match) sync(seat);
      else sendRoster(seat);
      return;
    }
    if (!match && packet.matchId === lobbyId && view.connected.includes(seat)) {
      if (packet.type === 'runner' && reliable) {
        looks = chooseRunner(looks, seat, packet.runner);
        sendRoster();
        publish();
        return;
      }
      if (packet.type === 'lobbyVote' && reliable) {
        votes[seat] = packet.arena;
        sendRoster();
        publish();
        return;
      }
      if (
        packet.type === 'lobbyPose' &&
        !reliable &&
        rememberLobby(seat, packet.player, packet.seq)
      ) {
        send({ type: 'lobbyPose', player: packet.player, seat }, false);
        return;
      }
    }
    if (packet.type === 'ping' && !reliable) {
      send({ type: 'pong', stamp: packet.stamp }, false, seat);
      return;
    }
    if (
      !match ||
      packet.matchId !== matchId ||
      packet.epoch !== epoch ||
      packet.roundId !== match.round ||
      packet.phaseSeq !== match.serial ||
      seat >= match.rules.seats
    )
      return;
    if (
      packet.type === 'action' &&
      reliable &&
      packet.seq > (controlSeq.get(seat) ?? 0)
    ) {
      controlSeq.set(seat, packet.seq);
      acceptAction({ ...packet.action, seat, serial: packet.phaseSeq });
    } else if (
      packet.type === 'input' &&
      !reliable &&
      match.phase === 'race' &&
      packet.seq > (commands.get(seat)?.seq ?? 0) &&
      packet.target >= match.race.tick - 45 &&
      packet.target <= match.race.tick + 20
    ) {
      commands.set(seat, packet);
      commandTime.set(seat, performance.now());
    } else if (
      packet.type === 'preview' &&
      !reliable &&
      match.phase === 'build' &&
      inArena(packet.cursor, match.course.bounds) &&
      packet.seq > (lastPreview.get(seat) ?? 0)
    ) {
      lastPreview.set(seat, packet.seq);
      cursors.set(seat, packet.cursor);
      send({ type: 'cursor', seat, cursor: packet.cursor }, false);
    }
  }

  const wire = connectRoom(session, {
    view(next) {
      if (authority) {
        for (const i of view.connected)
          if (match && i > 0 && !next.connected.includes(i)) {
            forfeits.add(i);
            wire.kick(i);
            commands.delete(i);
          }
        for (let i = 1; i < votes.length; i++) {
          if (!next.members[i]) votes[i] = null;
          if (!next.connected.includes(i)) lobbyPlayers.delete(i);
        }
      } else if (!next.connected.includes(0) && view.connected.includes(0)) {
        lobbyPlayers.clear();
        if (match) {
          lost = true;
          wire.stop();
        }
      }
      view = next;
      if (authority && !match) {
        const state = JSON.stringify([next.members, next.connected]);
        if (next.members.length === MAX_SEATS && lobbyState !== state) {
          lobbyState = state;
          sendRoster();
        }
      }
      publish();
    },
    packet: receive,
    connected(seat) {
      if (authority) {
        controlSeq.delete(seat);
        lastPreview.delete(seat);
        lastJump.delete(seat);
        commands.delete(seat);
        ack[seat] = 0;
        sync(seat);
      } else send({ type: 'hello' }, true);
    },
  });

  function phaseChanged() {
    commands.clear();
    commandTime.clear();
    lastJump.clear();
    cursors.clear();
    clientCursor = undefined;
    sentCursor = undefined;
    sync();
    if (!match || !['countdown', 'result', 'victory'].includes(match.phase))
      return;
    void roomCall(
      {
        type: 'checkpoint',
        code: session.code,
        match: matchId,
        epoch,
        serial: match.serial,
        board: JSON.stringify({
          parts: match.board,
          removed: match.removedTerrain,
        }),
        score: JSON.stringify(match.scores),
      },
      session.token,
    ).catch(() => undefined);
  }

  function heartbeat() {
    if (stopped || closed) return;
    if (authority) {
      // A reliable state heartbeat also resynchronizes peers after browser suspension.
      if (match && performance.now() >= nextSync) {
        nextSync = performance.now() + 2400;
        sync();
      } else send({ type: 'pong', stamp: 0 }, false);
    } else {
      send({ type: 'ping', stamp: performance.now() }, false);
    }
  }
  const heartbeatTimer = setInterval(heartbeat, 800);
  function advanceHost(input: Input) {
    if (!match || closed || stopped) return;
    const now = performance.now();
    const inputs = match.race.players.map((_, seat) => {
      if (seat === 0) return input;
      if (forfeits.has(seat)) return IDLE;
      const packet = commands.get(seat);
      const expiry = view.relayed?.includes(seat) ? 650 : 300;
      if (!packet || now - (commandTime.get(seat) ?? 0) > expiry) return IDLE;
      ack[seat] = packet.seq;
      const previous = lastJump.get(seat) ?? 0;
      lastJump.set(seat, packet.jump);
      return fromMask(packet.mask, packet.jump > previous);
    });
    const before = match;
    match = tickParty(before, inputs, forfeits);
    if (match.serial !== before.serial) phaseChanged();
    else if (match.departed.length !== before.departed.length) sync();
    else if (match.phase === 'race' && match.race.tick % SNAPSHOT_EVERY === 0) {
      send(
        {
          type: 'snapshot',
          race: packRace(match.race),
          ack: ack.slice(0, match.rules.seats),
          left: match.left,
          revision: match.nextPart,
          boardHash: boardHash(match.board, match.removedTerrain),
        },
        false,
      );
    } else if (
      match.phase !== 'race' &&
      Math.ceil(match.left / 60) !== Math.ceil(before.left / 60)
    )
      sync();
    else if (
      match.phase === 'draft' &&
      before.left > CRATE_OPEN_TICK &&
      match.left === CRATE_OPEN_TICK
    )
      sync();
  }

  let hiddenTimer: ReturnType<typeof setInterval> | undefined;
  const onVisibility = () => {
    clearInterval(hiddenTimer);
    if (!authority || !document.hidden) return;
    let last = performance.now();
    const stepMs = STEP * 1000;
    hiddenTimer = setInterval(() => {
      const now = performance.now();
      const elapsed = Math.floor((now - last) / stepMs);
      last += elapsed * stepMs;
      for (let i = 0; i < Math.min(elapsed, 60); i++) advanceHost(IDLE);
    }, 100);
  };
  if (authority) {
    document.addEventListener('visibilitychange', onVisibility);
    onVisibility();
  }

  return {
    session,
    authority,
    current: () => match,
    cursors: () => cursors,
    chooseRunner(runner: (typeof defaultRoster)[number]) {
      if (match || closed) return;
      if (authority) {
        looks = chooseRunner(looks, session.seat, runner);
        sendRoster();
        publish();
      } else send({ type: 'runner', runner }, true);
    },
    vote(arena: ArenaId) {
      if (match || closed) return;
      if (authority) {
        votes[session.seat] = arena;
        sendRoster();
        publish();
      } else send({ type: 'lobbyVote', arena }, true);
    },
    sendLobbyPose({ x, y, facing, pose }: LobbyPose, now: number) {
      if (match || closed || now - lastLobbySent < LOBBY_INTERVAL) return;
      lastLobbySent = now;
      const player = {
        x: Math.max(-1, Math.min(DEFAULT_BOUNDS.width + 1, x)),
        y: Math.max(-2, Math.min(DEFAULT_BOUNDS.height + 2, y)),
        facing,
        pose,
      };
      if (authority)
        send({ type: 'lobbyPose', player, seat: session.seat }, false);
      else send({ type: 'lobbyPose', player }, false);
    },
    displayLobby(now: number) {
      return [...lobbyPlayers].flatMap(([seat, { previous, player, at }]) => {
        if (now - at > LOBBY_INTERVAL * 12) return [];
        const blend = Math.min(1, (now - at) / LOBBY_INTERVAL);
        return [
          {
            seat,
            player: {
              ...player,
              x: previous.x + (player.x - previous.x) * blend,
              y: previous.y + (player.y - previous.y) * blend,
            },
          },
        ];
      });
    },
    async start(rules: Rules) {
      if (!authority || forfeits.size) return;
      if (!match) await wire.lock(rules.seats);
      if (stopped || closed) return;
      epoch++;
      matchId = newToken();
      match = newMatch(
        { ...rules, roster: rules.roster ?? looks },
        crypto.getRandomValues(new Uint32Array(1))[0],
      );
      for (let seat = 1; seat < rules.seats; seat++)
        if (!view.connected.includes(seat)) {
          forfeits.add(seat);
          wire.kick(seat);
        }
      ack.fill(0);
      phaseChanged();
      publish();
    },
    action(action: Action) {
      if (
        !match ||
        closed ||
        action.seat !== session.seat ||
        action.serial !== match.serial
      )
        return;
      if (authority) {
        acceptAction(action);
        return;
      }
      const { seat: _, serial: __, ...payload } = action;
      send({ type: 'action', action: payload }, true);
    },
    cursor(cursor: Cursor) {
      clientCursor = cursor;
    },
    tick(input: Input) {
      if (!match || closed) return;
      if (
        clientCursor &&
        match.phase === 'build' &&
        (clientCursor !== sentCursor ||
          performance.now() - lastCursorSent > 600) &&
        performance.now() - lastCursorSent > 55
      ) {
        sentCursor = clientCursor;
        lastCursorSent = performance.now();
        if (authority)
          send({ type: 'cursor', seat: 0, cursor: clientCursor }, false);
        else send({ type: 'preview', cursor: clientCursor }, false);
      }
      if (authority) {
        if (!document.hidden) advanceHost(input);
      } else if (match.phase === 'race' && view.connected.includes(0)) {
        if (!predicted) reconcile(match.race, 0);
        if (!predicted) return;
        const next = stepRun(
          match.course,
          predicted,
          input,
          undefined,
          match.rules.movement,
        );
        predicted = next;
        jumpQueued ||= input.jumpPressed;
        clientStep++;
        if (clientStep % SNAPSHOT_EVERY === 0 || input.jumpPressed) {
          if (jumpQueued) {
            jumpId++;
            jumpQueued = false;
          }
          send(
            {
              type: 'input',
              target: Math.min(match.race.tick + 16, next.tick),
              mask: inputMask(input),
              jump: jumpId,
            },
            false,
          );
        }
        pending.push({
          seq:
            clientStep % SNAPSHOT_EVERY === 0 || input.jumpPressed
              ? seq
              : seq + 1,
          input,
        });
        if (pending.length > INPUT_HISTORY) pending.shift();
      }
    },
    display(now: number, dt: number): Race | null {
      if (!match) return null;
      if (authority || match.phase !== 'race' || !samples.length)
        return match.race;
      const delay = view.relayed?.includes(0)
        ? Math.min(230, Math.max(100, snapshotInterval * 1.3))
        : 100;
      const time = now - delay;
      const upper = samples.findIndex((sample) => sample.at >= time);
      const last = samples.at(-1)!;
      const after = upper >= 0 ? samples[upper] : last;
      const before = upper > 0 ? samples[upper - 1] : after;
      const alpha =
        after.at > before.at
          ? Math.min(
              1,
              Math.max(0, (time - before.at) / (after.at - before.at)),
            )
          : 1;
      const extrapolate =
        upper === -1 && view.connected.includes(0)
          ? Math.min(0.1, Math.max(0, (time - last.at) / 1000))
          : 0;
      const tick = Math.round(
        before.race.tick +
          (after.race.tick - before.race.tick) * alpha +
          extrapolate / STEP,
      );
      const players = after.race.players.map((p, i) => {
        if (
          i === session.seat &&
          predicted &&
          view.connected.includes(0) &&
          after.race.players[i].pose !== 'dead' &&
          after.race.players[i].pose !== 'finish'
        ) {
          predictionAim.x *= Math.exp(-dt * 14);
          predictionAim.y *= Math.exp(-dt * 14);
          return {
            ...predicted.player,
            x: predicted.player.x + predictionAim.x,
            y: predicted.player.y + predictionAim.y,
          };
        }
        const old = before.race.players[i];
        const running = p.pose !== 'dead' && p.pose !== 'finish';
        const teleported = (p.portalCooldown ?? 0) > (old.portalCooldown ?? 0);
        if (teleported) return alpha < 1 ? old : p;
        return {
          ...p,
          x: old.x + (p.x - old.x) * alpha + (running ? p.vx * extrapolate : 0),
          y: old.y + (p.y - old.y) * alpha + (running ? p.vy * extrapolate : 0),
        };
      });
      return {
        ...after.race,
        tick,
        players,
        corpses: after.race.corpses.map((body, i) => {
          const old = before.race.corpses[i];
          if (!body || !old) return body;
          return {
            ...body,
            x: old.x + (body.x - old.x) * alpha,
            y: old.y + (body.y - old.y) * alpha,
          };
        }),
        layout: {
          ...courseAt(match.course, tick, [], after.race.layout.crumbles),
          bolts: after.race.layout.bolts,
        },
      };
    },
    useRelay() {
      wire.useRelay();
    },
    retry() {
      lost = false;
      wire.retry();
    },
    leave() {
      if (authority) send({ type: 'closed' }, true);
      closed = true;
      void roomCall({ type: 'leave', code: session.code }, session.token).catch(
        () => undefined,
      );
    },
    dispose() {
      stopped = true;
      clearInterval(heartbeatTimer);
      clearInterval(hiddenTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      wire.stop();
    },
  };
}
export type OnlineMatch = ReturnType<typeof openOnlineMatch>;
