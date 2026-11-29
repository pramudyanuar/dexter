import { courseAt, courses } from '../content';
import { assembledCourse, type Part } from '../items';
import { newMatch, tickParty } from '../match';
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
  expect(next.race.players[1].pose).toBe('idle');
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
