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
