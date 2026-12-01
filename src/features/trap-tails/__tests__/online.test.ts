import { courseAt, courses } from '../content';
import { assembledCourse, itemIds, type Part } from '../items';
import {
  CRATE_OPEN_TICK,
  dispatchMatch,
  type Match,
  newMatch,
  tickParty,
} from '../match';
import {
  boardHash,
  buildMatch,
  fromMask,
  inputMask,
  lobbyId,
  packMatch,
  readPacket,
} from '../net/protocol';

const header = {
  v: 1,
  type: 'input',
  matchId: lobbyId,
  epoch: 1,
  roundId: 1,
  phaseSeq: 1,
  seq: 12,
  target: 19,
};
const rule = { seats: 4, rounds: 10, target: 600, doubleDraft: true } as const;

test.each(['cannery', 'barrel'] as const)(
  'the host sends the selected %s arena and a guest reconstructs it',
  (arena) => {
    const previous = newMatch(rule, 8);
    const state = packMatch(newMatch({ ...rule, arena }, 8));
    const packet = readPacket(
      JSON.stringify({ ...header, type: 'sync', state, paused: false }),
      'host',
    );
    expect(packet?.type).toBe('sync');
    if (packet?.type !== 'sync') return;
    const guest = buildMatch(packet.state, previous, true);
    expect(guest.course.theme).toBe(arena);
    expect(guest.course.goal).toEqual(courses[arena].goal);
  },
);

test('input packets reject bad payloads and the authenticated channel determines the seat', () => {
  expect(
    readPacket(JSON.stringify({ ...header, mask: 19, jump: 1 }), 'guest'),
  ).toBeNull();
  expect(
    readPacket(
      JSON.stringify({ ...header, mask: 4, jump: 1, phaseSeq: -1 }),
      'guest',
    ),
  ).toBeNull();
  const accepted = readPacket(
    JSON.stringify({ ...header, mask: 14, jump: 7, seat: 0 }),
    'guest',
  );
  expect(accepted).not.toHaveProperty('seat');
  expect(fromMask(14, true)).toEqual({
    direction: 1,
    sprint: true,
    jumpHeld: true,
    jumpPressed: true,
  });
  expect(inputMask(fromMask(14))).toBe(14);
});

test('workshop movement and votes stay within the lobby protocol', () => {
  const player = { x: 5, y: 3, facing: 1, pose: 'run' };
  const message = { ...header, matchId: lobbyId, type: 'lobbyPose', player };
  const guest = readPacket(JSON.stringify({ ...message, seat: 0 }), 'guest');
  expect(guest).toMatchObject({ type: 'lobbyPose', player });
  expect(guest).not.toHaveProperty('seat');
  expect(
    readPacket(
      JSON.stringify({ ...message, player: { ...player, x: 40 } }),
      'guest',
    ),
  ).toBeNull();
  expect(
    readPacket(
      JSON.stringify({ ...header, type: 'lobbyVote', arena: 'barrel' }),
      'guest',
    ),
  ).toMatchObject({ arena: 'barrel' });
  expect(
    readPacket(
      JSON.stringify({ ...header, type: 'lobbyVote', arena: 'unknown' }),
      'guest',
    ),
  ).toBeNull();
});

test('the full reliable checkpoint reconstructs the course; malformed rosters are rejected', () => {
  const base = newMatch(rule, 8);
  const wire = packMatch(base);
  const sync = { ...header, type: 'sync', state: wire, paused: false };
  const accepted = readPacket(JSON.stringify(sync), 'host');
  expect(accepted?.type).toBe('sync');
  if (accepted?.type === 'sync') {
    expect(buildMatch(accepted.state, null, false).race.layout).toEqual(
      base.race.layout,
    );
    expect(buildMatch(accepted.state, base, true).course).toBe(base.course);
    const drifted = {
      ...base,
      board: [
        {
          id: 'part-1',
          item: 'plank' as const,
          x: 12,
          y: 12,
          turn: 0 as const,
          owner: 0,
        },
      ],
    };
    expect(boardHash(drifted.board)).not.toBe(boardHash(wire.board));
    expect(buildMatch(accepted.state, drifted, true).course).not.toBe(
      drifted.course,
    );
  }
  expect(
    readPacket(
      JSON.stringify({
        ...sync,
        state: {
          ...wire,
          race: {
            ...wire.race,
            active: [0, 1],
            players: [wire.race.players[0]],
          },
        },
      }),
      'host',
    ),
  ).toBeNull();
});

test('an online dropout becomes a DNF without a trap owner', () => {
  const race = { ...newMatch(rule, 2), phase: 'race' as const, left: 60 };
  const next = tickParty(race, [], new Set([2]));
  expect(next.race.players[2]).toMatchObject({ pose: 'dead' });
  expect(next.race.players[2].killer).toBeUndefined();
  expect(next.race.corpses[2]).toBeNull();
  expect(next.race.players[1].pose).toBe('idle');
  expect(next.race.active).toEqual([0, 1, 3]);
  expect(next.departed).toEqual([2]);
});

test('six-player matches synchronize destroyed terrain and skip a departing builder', () => {
  const match = newMatch({ ...rule, seats: 6 }, 42);
  const token = { item: 'bomb' as const, id: 'demo' };
  const building = {
    ...match,
    phase: 'build' as const,
    picks: [token, token, null, null, null, token],
    done: [false, false, true, true, true, false],
  };
  const placed = dispatchMatch(building, {
    type: 'place',
    serial: 0,
    seat: 0,
    position: { x: 8.5, y: 3, turn: 0 },
  });
  expect(placed.removedTerrain).toContain('wall');
  expect(placed.course.surfaces.map(({ id }) => id)).toEqual(
    expect.arrayContaining(['start', 'tower']),
  );
  const dropped = tickParty(placed, [], new Set([5]));
  expect(dropped.done[5]).toBe(true);
  expect(dropped.done[1]).toBe(false);
  const packed = packMatch(dropped);
  const accepted = readPacket(
    JSON.stringify({ ...header, type: 'sync', state: packed, paused: false }),
    'host',
  );
  expect(accepted?.type).toBe('sync');
  if (accepted?.type === 'sync') {
    const guest = buildMatch(accepted.state, match, true);
    expect(guest.course).toEqual(dropped.course);
    expect(guest.race.players).toHaveLength(6);
  }
});

test('a reliable reconnect reconstructs the configured scoring and authority corpse state', () => {
  const scoring = {
    gates: { postmortem: 'always' },
    points: { postmortem: 70 },
    corpseBounce: true,
  } as const;
  const original = newMatch({ ...rule, scoring }, 23);
  original.race.corpses[0] = {
    x: 10,
    y: 6,
    vx: 5,
    vy: 3,
    ground: null,
    life: 15,
  };
  original.race.postmortem[1] = 22;
  const state = packMatch(original);
  const packet = readPacket(
    JSON.stringify({ ...header, type: 'sync', state, paused: false }),
    'host',
  );
  expect(packet?.type).toBe('sync');
  if (packet?.type !== 'sync') return;
  const rebuilt = buildMatch(packet.state, null, false);
  expect(rebuilt.rules.scoring).toEqual(scoring);
  expect(rebuilt.race.corpses).toEqual(original.race.corpses);
  expect(rebuilt.race.postmortem).toEqual(original.race.postmortem);
});

test('reliable resync preserves a collapsed board, portal cooldown and glider type', () => {
  const match = newMatch(rule, 1);
  const board: Part[] = [
    { id: 'part-1', item: 'crumble', x: 13, y: 8, turn: 0, owner: 0 },
  ];
  const course = assembledCourse(board);
  const layout = courseAt(course, 46, [], { 'part-1': 10 });
  layout.bolts.push({
    id: 'part-2:88',
    from: { x: 2, y: 3 },
    x: 2,
    y: 4,
    turn: 1,
    life: 7,
    kind: 'glider',
  });
  const state = packMatch({
    ...match,
    board,
    course,
    race: {
      ...match.race,
      tick: 46,
      layout,
      players: match.race.players.map((p, i) =>
        i === 0 ? { ...p, portalCooldown: 12 } : p,
      ),
    },
  });
  const packet = readPacket(
    JSON.stringify({ ...header, type: 'sync', state, paused: false }),
    'host',
  );
  expect(packet?.type).toBe('sync');
  if (packet?.type !== 'sync') return;
  const rebuilt = buildMatch(packet.state, null, false);
  expect(
    rebuilt.race.layout.surfaces.find((s) => s.id === 'part-1')?.gone,
  ).toBe(true);
  expect(rebuilt.race.layout.bolts[0].kind).toBe('glider');
  expect(rebuilt.race.players[0].portalCooldown).toBe(12);
});

test('a complete ten-round Party keeps the host and reconstructed guest boards and ledgers aligned', () => {
  const itemWeights = Object.fromEntries(
    itemIds.map((id) => [id, id === 'plank' ? 8 : 0]),
  );
  let state = newMatch({ ...rule, doubleDraft: false, itemWeights }, 37);
  let guest: Match | null = null;
  const verify = () => {
    const packet = readPacket(
      JSON.stringify({
        ...header,
        type: 'sync',
        state: packMatch(state),
        paused: false,
      }),
      'host',
    );
    expect(packet?.type).toBe('sync');
    if (packet?.type !== 'sync') throw new Error('Missing reliable state');
    guest = buildMatch(packet.state, guest, true);
    expect(guest.phase).toBe(state.phase);
    expect(guest.rules.itemWeights).toEqual(itemWeights);
    expect(boardHash(guest.board)).toBe(boardHash(state.board));
    expect(guest.scores).toEqual(state.scores);
  };
  const nextPhase = () => {
    while (state.left > 1) state = tickParty(state);
    state = tickParty(state);
    verify();
  };
  nextPhase();
  for (let i = 0; i < 10; i++) {
    while (state.left > CRATE_OPEN_TICK) state = tickParty(state);
    expect(state.round).toBe(i + 1);
    expect(state.offers.map((offer) => offer.item)).toEqual(['plank']);
    for (let seat = 0; seat < 4; seat++) {
      state = dispatchMatch(state, {
        type: 'claim',
        serial: state.serial,
        seat,
        token: seat === 0 ? state.offers[0].id : null,
      });
    }
    verify();
    state = dispatchMatch(state, {
      type: 'place',
      serial: state.serial,
      seat: 0,
      position: { x: 7 + (i % 6) * 4, y: i < 6 ? 14 : 16, turn: 0 },
    });
    expect(state.board).toHaveLength(i + 1);
    verify();
    nextPhase();
    state = tickParty({
      ...state,
      race: {
        ...state.race,
        players: state.race.players.map((p) => ({
          ...p,
          y: -1.1,
          pose: 'fall',
        })),
      },
    });
    expect(state.phase).toBe('result');
    verify();
    nextPhase();
    nextPhase();
  }
  expect(state.tieAttempt).toBe(1);
  nextPhase();
  state = tickParty({
    ...state,
    race: {
      ...state.race,
      players: state.race.players.map((p, i) =>
        i === 0 ? { ...p, ...state.course.goal } : p,
      ),
    },
  });
  expect(state).toMatchObject({ phase: 'victory', winners: [0] });
  verify();
});
