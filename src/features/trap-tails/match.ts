import { seededRandom } from '@/features/games/logic/seeded-random';

import { type ArenaId, type Course, courseAt, DEFAULT_BOUNDS } from './content';
import {
  assembledCourse,
  blastRadius,
  BOARD_LIMIT,
  type ItemId,
  itemIds,
  ITEMS,
  type Part,
  partyCourses,
  type Position,
  previewPlacement,
  startPositions,
} from './items';
import {
  type Corpse,
  CORPSE_LIMIT,
  type Input,
  type Layout,
  type MovementRules,
  newRun,
  type Player,
  startCrumbles,
  stepCorpse,
  stepRun,
  touchesCoin,
} from './movement';

export type Phase =
  | 'intro'
  | 'draft'
  | 'build'
  | 'countdown'
  | 'race'
  | 'result'
  | 'score'
  | 'victory';
export type Category = keyof typeof SCORE;
export type ScoreRules = {
  gates?: Partial<Record<Category, 'mixedOnly' | 'always'>>;
  points?: Partial<Record<Category, number>>;
  postmortem?: boolean;
  corpseCoins?: boolean;
  corpseBounce?: boolean;
};
type Token = { id: string; item: ItemId };
export const CRATE_OPEN_TICK = 578;

export function isClaimed(picks: Match['picks'], token: string) {
  return picks.some((pick) => pick && pick !== 'pending' && pick.id === token);
}
export type Rules = {
  seats: 2 | 3 | 4;
  arena?: ArenaId;
  rounds: number;
  target: number;
  doubleDraft: boolean;
  scoring?: ScoreRules;
  itemWeights?: Partial<Record<ItemId, number>>;
  buildSeconds?: number;
  raceSeconds?: number;
  movement?: MovementRules;
  roster?: { character: number; outfit: number }[];
};
export type Award = { category: Category; points: number; round: number };
export type RunnerResult = {
  finish: number | null;
  killer?: number;
  coins: number;
  postmortem?: number | null;
};
export type Outcome = 'all' | 'none' | 'mixed';
export type Race = {
  tick: number;
  layout: Layout;
  players: Player[];
  active: number[];
  finished: (number | null)[];
  collected: Record<string, number>;
  corpses: (Corpse | null)[];
  postmortem: (number | null)[];
};
export type Match = {
  rules: Rules;
  seed: number;
  round: number;
  box: number;
  phase: Phase;
  serial: number;
  left: number;
  board: Part[];
  course: Course;
  nextPart: number;
  offers: Token[];
  picks: ('pending' | Token | null)[];
  done: boolean[];
  race: Race;
  scores: Award[][];
  streaks: number[];
  awards: Award[][];
  allFailed: number;
  outcome: Outcome;
  winners: number[];
  tieAttempt: number;
};
export type Action =
  | { type: 'claim'; serial: number; seat: number; token: string | null }
  | {
      type: 'place';
      serial: number;
      seat: number;
      position: Position | null;
    };

export const SECONDS: Record<Exclude<Phase, 'victory'>, number> = {
  intro: 3,
  draft: 10,
  build: 25,
  countdown: 3,
  race: 45,
  result: 1.5,
  score: 4,
};
export const SCORE = {
  goal: 100,
  first: 20,
  solo: 50,
  trap: 20,
  coin: 30,
  comeback: 40,
  postmortem: 40,
} as const;
export const scoreCategories = Object.keys(SCORE) as Category[];
export const MAX_CATEGORY_POINTS = 300;
export const MAX_ITEM_WEIGHT = 8;
export const defaultRoster = [0, 1, 2, 3].map((character) => ({
  character,
  outfit: 0,
}));

export function chooseRunner(
  roster: typeof defaultRoster,
  seat: number,
  selected: (typeof defaultRoster)[number],
) {
  return roster.map((runner, i) => {
    if (i === seat) return selected;
    return runner.character === selected.character
      ? { ...runner, character: roster[seat].character }
      : runner;
  });
}

const seats = (count: number) => Array.from({ length: count }, (_, i) => i);
const timer = (state: Match, phase: Exclude<Phase, 'victory'>): Match => ({
  ...state,
  phase,
  serial: state.serial + 1,
  left:
    (phase === 'race'
      ? state.tieAttempt
        ? 60
        : (state.rules.raceSeconds ?? SECONDS.race)
      : phase === 'build'
        ? (state.rules.buildSeconds ?? SECONDS.build)
        : SECONDS[phase]) * 60,
});

function resetRace(course: Course, count: number, active = seats(count)): Race {
  return {
    tick: 0,
    layout: courseAt(course, 0),
    active,
    players: startPositions(course, count).map(
      (start) => newRun(course, start).player,
    ),
    finished: seats(count).map(() => null),
    collected: {},
    corpses: seats(count).map(() => null),
    postmortem: seats(count).map(() => null),
  };
}

export function newMatch(rules: Rules, seed: number): Match {
  const roster = seats(rules.seats);
  const course = partyCourses[rules.arena ?? 'orchard'];
  return {
    rules,
    seed,
    round: 1,
    box: 1,
    phase: 'intro',
    serial: 0,
    left: SECONDS.intro * 60,
    board: [],
    course,
    nextPart: 1,
    offers: [],
    picks: [],
    done: [],
    race: resetRace(course, rules.seats),
    scores: roster.map(() => []),
    streaks: roster.map(() => 0),
    awards: roster.map(() => []),
    allFailed: 0,
    outcome: 'none',
    winners: [],
    tieAttempt: 0,
  };
}

function startDraft(state: Match): Match {
  const random = seededRandom(
    (state.seed ^
      Math.imul(state.round, 0x9e3779b9) ^
      Math.imul(state.box, 0x85ebca6b)) >>>
      0,
  );
  const candidates = itemIds.filter(
    (id) =>
      state.rules.itemWeights?.[id] !== 0 &&
      (!blastRadius(id) || state.board.length > 0),
  );
  if (candidates.length === 0) {
    return afterBuild({
      ...state,
      offers: [],
      picks: seats(state.rules.seats).map(() => null),
    });
  }
  const count = Math.min(state.rules.seats + 2, candidates.length);
  const drawn: ItemId[] = [];
  if (
    (state.board.length >= BOARD_LIMIT || state.allFailed >= 2) &&
    candidates.includes('bomb')
  )
    drawn.push('bomb');
  while (drawn.length < count) {
    const tickets = candidates
      .filter((id) => !drawn.includes(id))
      .flatMap((item) => {
        const group = ITEMS[item].group;
        const weight =
          state.rules.itemWeights?.[item] ??
          (group === 'path'
            ? state.round === 1
              ? 6
              : state.allFailed >= 2
                ? 5
                : 3
            : group === 'hazard'
              ? 2
              : 1);
        return Array<ItemId>(weight).fill(item);
      });
    drawn.push(tickets[Math.floor(random() * tickets.length)]);
  }
  if (state.round === 1 && !drawn.some((id) => ITEMS[id].group === 'path')) {
    const path = candidates.find((id) => ITEMS[id].group === 'path');
    if (path) drawn[0] = path;
  }
  const offers = drawn.map((item, i) => ({
    id: `${state.round}.${state.box}.${i}`,
    item,
  }));
  return timer(
    { ...state, offers, picks: seats(state.rules.seats).map(() => 'pending') },
    'draft',
  );
}

function startBuild(state: Match) {
  const done = state.picks.map(
    (pick) => typeof pick !== 'object' || pick === null,
  );
  return done.every(Boolean)
    ? afterBuild(state)
    : timer({ ...state, done }, 'build');
}

function afterBuild(state: Match): Match {
  if (state.rules.seats === 2 && state.rules.doubleDraft && state.box === 1) {
    return startDraft({ ...state, box: 2 });
  }
  return timer(
    { ...state, race: resetRace(state.course, state.rules.seats) },
    'countdown',
  );
}

export function dispatchMatch(state: Match, action: Action): Match {
  const { seat } = action;
  if (
    action.serial !== state.serial ||
    !Number.isInteger(seat) ||
    seat < 0 ||
    seat >= state.rules.seats
  )
    return state;
  if (action.type === 'claim') {
    if (
      state.phase !== 'draft' ||
      state.left > CRATE_OPEN_TICK ||
      state.picks[seat] !== 'pending'
    )
      return state;
    const pick = state.offers.find((token) => token.id === action.token);
    if (action.token !== null && (!pick || isClaimed(state.picks, pick.id)))
      return state;
    const picks = state.picks.map((prev, i) =>
      i === seat ? (pick ?? null) : prev,
    );
    const next = { ...state, picks };
    return picks.includes('pending') ? next : startBuild(next);
  }
  if (state.phase !== 'build' || state.done[seat]) return state;
  const pick = state.picks[seat];
  if (pick === 'pending' || !pick) return state;
  let next = state;
  if (action.position) {
    const preview = previewPlacement(
      state.board,
      pick.item,
      action.position,
      partyCourses[state.rules.arena ?? 'orchard'],
      state.course,
    );
    if (preview.error) return state;
    const board = blastRadius(pick.item)
      ? state.board.filter((part) => !preview.targets.includes(part.id))
      : [
          ...state.board,
          {
            ...preview.point,
            id: `part-${state.nextPart}`,
            item: pick.item,
            owner: seat,
            mount: preview.mount,
          },
        ];
    next = {
      ...state,
      board,
      course: assembledCourse(
        board,
        partyCourses[state.rules.arena ?? 'orchard'],
      ),
      nextPart: state.nextPart + 1,
    };
  }
  const done = state.done.map((value, i) => value || i === seat);
  next = { ...next, done };
  return done.every(Boolean) ? afterBuild(next) : next;
}

export function scoreRound(
  results: RunnerResult[],
  streaks: number[],
  round: number,
  scoring: ScoreRules = {},
) {
  const finishers = seats(results.length)
    .filter((i) => results[i].finish !== null)
    .sort((a, b) => results[a].finish! - results[b].finish! || a - b);
  const outcome: Outcome =
    finishers.length === results.length
      ? 'all'
      : finishers.length === 0
        ? 'none'
        : 'mixed';
  const awards: Award[][] = results.map(() => []);
  const add = (seat: number, category: Category, count = 1) => {
    if (outcome !== 'mixed' && scoring.gates?.[category] !== 'always') return;
    const points = (scoring.points?.[category] ?? SCORE[category]) * count;
    if (points > 0) awards[seat].push({ category, points, round });
  };
  for (const i of finishers) {
    add(i, 'goal');
    if (finishers.length === 1) add(i, 'solo');
    else if (i === finishers[0]) add(i, 'first');
    if (results[i].coins) add(i, 'coin', results[i].coins);
    if (streaks[i] >= 2) add(i, 'comeback');
  }
  results.forEach((player, i) => {
    if (
      player.killer !== undefined &&
      player.killer !== i &&
      awards[player.killer]
    )
      add(player.killer, 'trap');
    if (
      player.finish === null &&
      player.postmortem != null &&
      scoring.postmortem !== false
    ) {
      add(i, 'postmortem');
      if (scoring.corpseCoins && player.coins) add(i, 'coin', player.coins);
    }
  });
  return {
    awards,
    outcome,
    streaks: results.map((player, i) =>
      player.finish !== null ? 0 : streaks[i] + Number(finishers.length > 0),
    ),
  };
}

const neutral: Input = {
  direction: 0,
  sprint: false,
  jumpPressed: false,
  jumpHeld: false,
};

function stepRace(
  state: Match,
  inputs: Input[],
  forfeits?: ReadonlySet<number>,
) {
  const old = state.race;
  const tick = old.tick + 1;
  const crumbles = startCrumbles(
    old.layout,
    old.active
      .filter((seat) => !forfeits?.has(seat))
      .map((seat) => old.players[seat]),
    old.tick,
  );
  const layout = courseAt(state.course, tick, old.layout.bolts, crumbles);
  const collected = { ...old.collected };
  const finished = [...old.finished];
  const postmortem = [...old.postmortem];
  const scoring = state.rules.scoring;
  const corpses = old.corpses.map((corpse, i) => {
    if (!corpse || forfeits?.has(i)) return null;
    const moved = stepCorpse(
      corpse,
      old.layout,
      layout,
      state.course,
      scoring?.corpseBounce ?? false,
    );
    if (moved.finished) postmortem[i] = tick;
    return moved.body;
  });
  const players = old.players.map((player, i) => {
    if (!old.active.includes(i)) return player;
    if (forfeits?.has(i) && player.pose !== 'finish') {
      return player.pose === 'dead'
        ? player
        : { ...player, pose: 'dead' as const, age: 0 };
    }
    if (
      !state.tieAttempt &&
      state.left === 0 &&
      old.tick >= (state.rules.raceSeconds ?? SECONDS.race) * 60
    )
      return player;
    if (state.tieAttempt && player.pose === 'dead' && player.age >= 75) {
      return newRun(
        state.course,
        startPositions(state.course, state.rules.seats)[i],
      ).player;
    }
    const next = stepRun(
      state.course,
      { tick: old.tick, layout: old.layout, player },
      inputs[i] ?? neutral,
      layout,
      state.rules.movement,
    ).player;
    if (next.pose === 'dead') {
      if (
        !state.tieAttempt &&
        scoring?.postmortem !== false &&
        player.pose !== 'dead' &&
        next.y >= -1 &&
        next.x >= -0.5 &&
        next.x <= (state.course.bounds ?? DEFAULT_BOUNDS).width + 0.5
      ) {
        const { x, y, vx, vy, ground } = next;
        corpses[i] = { x, y, vx, vy, ground, life: CORPSE_LIMIT };
      }
      return next;
    }
    if (player.pose === 'finish') return next;
    if (next.pose === 'finish') finished[i] = tick;
    if (!state.tieAttempt) {
      for (const gadget of layout.gadgets) {
        if (
          gadget.kind === 'coin' &&
          collected[gadget.id] === undefined &&
          touchesCoin(player, next, gadget)
        )
          collected[gadget.id] = i;
      }
    }
    return next;
  });
  const race: Race = {
    ...old,
    tick,
    layout,
    players,
    collected,
    finished,
    corpses,
    postmortem,
  };
  const next = { ...state, race };
  if (state.tieAttempt) {
    const winner = old.active.find((i) => finished[i] !== null);
    if (winner !== undefined)
      return {
        ...next,
        phase: 'victory',
        serial: state.serial + 1,
        winners: [winner],
        left: 0,
      } as Match;
    if (state.left > 0) return next;
    if (state.tieAttempt < 2) {
      return timer(
        {
          ...next,
          tieAttempt: 2,
          race: resetRace(state.course, state.rules.seats, old.active),
        },
        'countdown',
      );
    }
    return {
      ...next,
      phase: 'victory',
      serial: state.serial + 1,
      winners: old.active,
      left: 0,
    } as Match;
  }
  if (
    corpses.some(Boolean) ||
    (state.left > 0 &&
      !players.every((p) => p.pose === 'finish' || p.pose === 'dead'))
  )
    return next;
  const scored = scoreRound(
    players.map((p, i) => ({
      finish: finished[i],
      killer: p.killer,
      coins: Object.values(collected).filter((owner) => owner === i).length,
      postmortem: postmortem[i],
    })),
    state.streaks,
    state.round,
    scoring,
  );
  const scores = state.scores.map((events, i) => [
    ...events,
    ...scored.awards[i],
  ]);
  return timer(
    {
      ...next,
      ...scored,
      scores,
      allFailed: scored.outcome === 'none' ? state.allFailed + 1 : 0,
    },
    'result',
  );
}

export const scoreTotal = (events: Award[]) =>
  events.reduce((sum, award) => sum + award.points, 0);

export function tickParty(
  state: Match,
  inputs: Input[] = [],
  forfeits?: ReadonlySet<number>,
): Match {
  if (state.phase === 'victory') return state;
  const next = { ...state, left: Math.max(0, state.left - 1) };
  if (next.phase === 'race') return stepRace(next, inputs, forfeits);
  if (next.left > 0) return next;
  switch (next.phase) {
    case 'intro':
      return startDraft(next);
    case 'draft':
      return startBuild(next);
    case 'build':
      return afterBuild(next);
    case 'countdown':
      return timer(next, 'race');
    case 'result':
      return timer(next, 'score');
    case 'score': {
      const totals = next.scores.map(scoreTotal);
      const max = Math.max(...totals);
      if (next.round < next.rules.rounds && max < next.rules.target)
        return startDraft({ ...next, round: next.round + 1, box: 1 });
      const leaders = seats(next.rules.seats).filter((i) => totals[i] === max);
      if (leaders.length === 1)
        return {
          ...next,
          phase: 'victory',
          serial: state.serial + 1,
          winners: leaders,
          left: 0,
        };
      return timer(
        {
          ...next,
          tieAttempt: 1,
          race: resetRace(next.course, next.rules.seats, leaders),
        },
        'countdown',
      );
    }
  }
  return next;
}
