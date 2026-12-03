import {
  drawBunting,
  drawCutPaperRect,
  drawOrigamiStar,
  drawPaperCharacterHead,
  overlayPaperGrain,
  PAPER,
} from '@/features/games/papercraft/palette';
import {
  type ControllerInput,
  EMPTY_INPUT,
} from '@/features/tv-controller/protocol';

/** Low-res 16-bit virtual canvas dimensions (rendered with image-rendering: pixelated). */
export const PIXEL_W = 384;
export const PIXEL_H = 216;
export const MATCH_DURATION = 90;

export const PITCH = {
  left: 26,
  right: 358,
  top: 32,
  bottom: 196,
  goalTop: 78,
  goalBottom: 150,
  goalDepth: 14,
} as const;

export type Team = 'red' | 'blue';

export interface JerseyOption {
  id: string;
  label: string;
  shirt: string;
  trim: string;
}

export const JERSEY_PALETTE: readonly JerseyOption[] = [
  { id: 'red', label: 'Merah', shirt: '#D94B4B', trim: '#FFD666' },
  { id: 'blue', label: 'Biru', shirt: '#2BAA92', trim: '#F8E9C8' },
  { id: 'green', label: 'Hijau', shirt: '#5C8A34', trim: '#FFD666' },
  { id: 'yellow', label: 'Kuning', shirt: '#FFD666', trim: '#8B6A4A' },
  { id: 'purple', label: 'Ungu', shirt: '#8B5CCB', trim: '#F8E9C8' },
  { id: 'orange', label: 'Oranye', shirt: '#FF8A61', trim: '#FFF8EA' },
  { id: 'pink', label: 'Pink', shirt: '#E07A8E', trim: '#FFF8EA' },
  { id: 'white', label: 'Putih', shirt: '#FFF8EA', trim: '#8B6A4A' },
] as const;

export interface TeamColors {
  red: JerseyOption;
  blue: JerseyOption;
}

export const DEFAULT_TEAM_COLORS: TeamColors = {
  red: JERSEY_PALETTE[0],
  blue: JERSEY_PALETTE[1],
};

export interface SoccerPlayer {
  slot: number;
  team: Team;
  name: string;
  isBot: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dirX: number;
  dirY: number;
  walkPhase: number;
  dashTimer: number;
  dashCooldown: number;
  kickCooldown: number;
  kickAnim: number;
}

export interface BallState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  trail: { x: number; y: number }[];
}

export interface PixelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

export interface SoccerMatchState {
  players: SoccerPlayer[];
  ball: BallState;
  particles: PixelParticle[];
  scoreRed: number;
  scoreBlue: number;
  timeLeft: number;
  goldenGoal: boolean;
  goalBannerTimer: number;
  lastScorerTeam: Team | null;
  winner: Team | null;
  shakeTimer: number;
  crowdPhase: number;
}

export interface SoccerSetup {
  slot: number;
  team: Team;
  name: string;
  isBot: boolean;
}

function resetPositions(players: SoccerPlayer[]): {
  players: SoccerPlayer[];
  ball: BallState;
} {
  let redCount = 0;
  let blueCount = 0;
  const midY = (PITCH.top + PITCH.bottom) / 2;
  const resetPlayers = players.map((p) => {
    const idx = p.team === 'red' ? redCount++ : blueCount++;
    const x = p.team === 'red' ? 116 - idx * 30 : 268 + idx * 30;
    const y = idx === 0 ? midY : midY + (idx % 2 === 1 ? -30 : 30);
    return {
      ...p,
      x,
      y,
      vx: 0,
      vy: 0,
      dirX: p.team === 'red' ? 1 : -1,
      dirY: 0,
      walkPhase: 0,
      dashTimer: 0,
      dashCooldown: 0,
      kickCooldown: 0,
      kickAnim: 0,
    };
  });
  return {
    players: resetPlayers,
    ball: {
      x: PIXEL_W / 2,
      y: midY,
      vx: 0,
      vy: 0,
      spin: 0,
      trail: [],
    },
  };
}

export function createInitialMatch(setups: SoccerSetup[]): SoccerMatchState {
  const basePlayers: SoccerPlayer[] = setups.map((s) => ({
    slot: s.slot,
    team: s.team,
    name: s.name,
    isBot: s.isBot,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    dirX: s.team === 'red' ? 1 : -1,
    dirY: 0,
    walkPhase: 0,
    dashTimer: 0,
    dashCooldown: 0,
    kickCooldown: 0,
    kickAnim: 0,
  }));

  const { players, ball } = resetPositions(basePlayers);
  return {
    players,
    ball,
    particles: [],
    scoreRed: 0,
    scoreBlue: 0,
    timeLeft: MATCH_DURATION,
    goldenGoal: false,
    goalBannerTimer: 0,
    lastScorerTeam: null,
    winner: null,
    shakeTimer: 0,
    crowdPhase: 0,
  };
}

function botSoccerInput(bot: SoccerPlayer, ball: BallState): ControllerInput {
  const targetGoalX = bot.team === 'red' ? PITCH.right : PITCH.left;
  const ownGoalX = bot.team === 'red' ? PITCH.left : PITCH.right;
  const goalCenterY = (PITCH.goalTop + PITCH.goalBottom) / 2;
  const distToBall = Math.hypot(ball.x - bot.x, ball.y - bot.y);

  // If ball is pinned in a corner, move slightly inward and kick it free
  const nearSideWall = ball.x < PITCH.left + 16 || ball.x > PITCH.right - 16;
  const nearTopBottom = ball.y < PITCH.top + 16 || ball.y > PITCH.bottom - 16;
  if (nearSideWall && nearTopBottom) {
    const midX = (PITCH.left + PITCH.right) / 2;
    const dx = (distToBall < 18 ? midX : ball.x) - bot.x;
    const dy = (distToBall < 18 ? goalCenterY : ball.y) - bot.y;
    return {
      left: dx < -2,
      right: dx > 2,
      up: dy < -2,
      down: dy > 2,
      a: distToBall < 18,
      b: distToBall > 55 && bot.dashCooldown <= 0,
    };
  }

  const toGoalX = targetGoalX - ball.x;
  const toGoalY = goalCenterY - ball.y;
  const gLen = Math.hypot(toGoalX, toGoalY) || 1;
  const approachX = Math.max(
    PITCH.left + 8,
    Math.min(PITCH.right - 8, ball.x - (toGoalX / gLen) * 11),
  );
  const approachY = Math.max(
    PITCH.top + 8,
    Math.min(PITCH.bottom - 8, ball.y - (toGoalY / gLen) * 11),
  );

  const defend = bot.team === 'red' ? ball.x < bot.x - 20 : ball.x > bot.x + 20;
  const tx = defend ? (ball.x + ownGoalX) / 2 : approachX;
  const ty = defend ? ball.y : approachY;

  const dx = tx - bot.x;
  const dy = ty - bot.y;

  return {
    left: dx < -3,
    right: dx > 3,
    up: dy < -3,
    down: dy > 3,
    a: distToBall < 16 && !defend,
    b: distToBall > 60 && bot.dashCooldown <= 0,
  };
}

function spawnParticles(
  particles: PixelParticle[],
  x: number,
  y: number,
  color: string,
  count: number,
  size = 2,
) {
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const spd = 28 + Math.random() * 65;
    particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      life: 0.25 + Math.random() * 0.25,
      color,
      size,
    });
  }
}

/**
 * Advances the pixel soccer simulation by `dt` seconds.
 */
export function stepSoccer(
  state: SoccerMatchState,
  inputs: Record<number, ControllerInput>,
  dt: number,
): SoccerMatchState {
  if (state.winner !== null) return state;

  const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
  const crowdPhase = state.crowdPhase + clampedDt * 6;
  const shakeTimer = Math.max(0, state.shakeTimer - clampedDt);

  const particles = state.particles
    .map((p) => ({
      ...p,
      x: p.x + p.vx * clampedDt,
      y: p.y + p.vy * clampedDt,
      life: p.life - clampedDt,
    }))
    .filter((p) => p.life > 0);

  if (state.goalBannerTimer > 0) {
    const nextTimer = state.goalBannerTimer - clampedDt;
    if (nextTimer <= 0) {
      const reset = resetPositions(state.players);
      return {
        ...state,
        players: reset.players,
        ball: reset.ball,
        particles,
        goalBannerTimer: 0,
        shakeTimer,
        crowdPhase,
      };
    }
    return {
      ...state,
      particles,
      goalBannerTimer: nextTimer,
      shakeTimer,
      crowdPhase: crowdPhase + clampedDt * 8,
    };
  }

  let timeLeft = state.timeLeft - clampedDt;
  let goldenGoal = state.goldenGoal;
  let winner: Team | null = null;

  if (timeLeft <= 0) {
    timeLeft = 0;
    if (state.scoreRed > state.scoreBlue) {
      winner = 'red';
    } else if (state.scoreBlue > state.scoreRed) {
      winner = 'blue';
    } else {
      goldenGoal = true;
    }
  }

  if (winner !== null) {
    return {
      ...state,
      timeLeft,
      goldenGoal,
      winner,
      particles,
      shakeTimer,
      crowdPhase,
    };
  }

  const players = state.players.map((p) => ({ ...p }));
  const ball = {
    ...state.ball,
    trail: [...state.ball.trail],
  };

  let nextShake = shakeTimer;

  for (const p of players) {
    const input = p.isBot
      ? botSoccerInput(p, ball)
      : (inputs[p.slot] ?? EMPTY_INPUT);

    if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - clampedDt);
    if (p.dashCooldown > 0)
      p.dashCooldown = Math.max(0, p.dashCooldown - clampedDt);
    if (p.kickCooldown > 0)
      p.kickCooldown = Math.max(0, p.kickCooldown - clampedDt);
    if (p.kickAnim > 0) p.kickAnim = Math.max(0, p.kickAnim - clampedDt);

    let mx =
      typeof input.ax === 'number' && input.ax !== 0
        ? input.ax
        : (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let my =
      typeof input.ay === 'number' && input.ay !== 0
        ? input.ay
        : (input.down ? 1 : 0) - (input.up ? 1 : 0);
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    if (len > 0.05) {
      p.dirX = mx / (len > 0 ? len : 1);
      p.dirY = my / (len > 0 ? len : 1);
      p.walkPhase += clampedDt * (p.dashTimer > 0 ? 18 : 11) * Math.min(len, 1);
    }

    if (input.b && p.dashCooldown <= 0 && len > 0) {
      p.dashTimer = 0.16;
      p.dashCooldown = 1.0;
      spawnParticles(particles, p.x, p.y + 4, '#f8fafc', 5, 2);
    }

    const moveSpeed = p.dashTimer > 0 ? 190 : 98;
    p.vx = mx * moveSpeed;
    p.vy = my * moveSpeed;
    p.x += p.vx * clampedDt;
    p.y += p.vy * clampedDt;

    p.x = Math.max(PITCH.left + 6, Math.min(PITCH.right - 6, p.x));
    p.y = Math.max(PITCH.top + 6, Math.min(PITCH.bottom - 6, p.y));

    const dx = ball.x - p.x;
    const dy = ball.y - p.y;
    const dist = Math.hypot(dx, dy);
    const hitDist = 12;

    if (input.a && p.kickCooldown <= 0 && dist < 19) {
      let kx = dist > 0.5 ? dx / dist : p.dirX;
      let ky = dist > 0.5 ? dy / dist : p.dirY;
      // Nudge kicks away from corner walls so the ball never stays pinned
      if (
        ball.x <= PITCH.left + 8 &&
        kx < 0.2 &&
        (ball.y < PITCH.goalTop || ball.y > PITCH.goalBottom)
      ) {
        kx = 0.55;
      } else if (
        ball.x >= PITCH.right - 8 &&
        kx > -0.2 &&
        (ball.y < PITCH.goalTop || ball.y > PITCH.goalBottom)
      ) {
        kx = -0.55;
      }
      if (ball.y <= PITCH.top + 8 && ky < 0.2) ky = 0.55;
      else if (ball.y >= PITCH.bottom - 8 && ky > -0.2) ky = -0.55;
      const kLen = Math.hypot(kx, ky) || 1;
      kx /= kLen;
      ky /= kLen;

      ball.vx = kx * 265 + p.vx * 0.4;
      ball.vy = ky * 265 + p.vy * 0.4;
      p.kickCooldown = 0.24;
      p.kickAnim = 0.18;
      nextShake = 0.08;
      spawnParticles(particles, ball.x, ball.y, '#fde047', 7, 2);
    } else if (dist < hitDist && dist > 0.01) {
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x = p.x + nx * hitDist;
      ball.y = p.y + ny * hitDist;
      ball.vx = nx * 105 + p.vx * 0.68;
      ball.vy = ny * 105 + p.vy * 0.68;
    }
  }

  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.01 && dist < 13) {
        const push = (13 - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }

  // Ball trail when moving fast
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  if (ballSpeed > 130) {
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 5) ball.trail.shift();
  } else if (ball.trail.length > 0) {
    ball.trail.shift();
  }

  ball.x += ball.vx * clampedDt;
  ball.y += ball.vy * clampedDt;
  ball.spin += ballSpeed * clampedDt * 0.15;
  const ballDrag = Math.pow(0.28, clampedDt);
  ball.vx *= ballDrag;
  ball.vy *= ballDrag;

  if (ball.y < PITCH.top + 4) {
    ball.y = PITCH.top + 4;
    ball.vy = Math.abs(ball.vy) * 0.78;
  } else if (ball.y > PITCH.bottom - 4) {
    ball.y = PITCH.bottom - 4;
    ball.vy = -Math.abs(ball.vy) * 0.78;
  }

  const inGoalMouth =
    ball.y >= PITCH.goalTop + 3 && ball.y <= PITCH.goalBottom - 3;

  let scoreRed = state.scoreRed;
  let scoreBlue = state.scoreBlue;
  let goalBannerTimer = 0;
  let lastScorerTeam = state.lastScorerTeam;

  if (inGoalMouth) {
    // Allow ball to cross the goal line unobstructed inside the goal mouth
    if (ball.x < PITCH.left - 3) {
      scoreBlue += 1;
      lastScorerTeam = 'blue';
      goalBannerTimer = 1.6;
      nextShake = 0.25;
      spawnParticles(particles, PITCH.left, ball.y, '#60a5fa', 18, 3);
      spawnParticles(particles, PITCH.left, ball.y, '#fde047', 10, 2);
      if (goldenGoal) winner = 'blue';
    } else if (ball.x > PITCH.right + 3) {
      scoreRed += 1;
      lastScorerTeam = 'red';
      goalBannerTimer = 1.6;
      nextShake = 0.25;
      spawnParticles(particles, PITCH.right, ball.y, '#f87171', 18, 3);
      spawnParticles(particles, PITCH.right, ball.y, '#fde047', 10, 2);
      if (goldenGoal) winner = 'red';
    }
  } else {
    if (ball.x < PITCH.left + 4) {
      ball.x = PITCH.left + 4;
      ball.vx = Math.abs(ball.vx) * 0.78;
    } else if (ball.x > PITCH.right - 4) {
      ball.x = PITCH.right - 4;
      ball.vx = -Math.abs(ball.vx) * 0.78;
    }
  }

  return {
    players,
    ball,
    particles,
    scoreRed,
    scoreBlue,
    timeLeft,
    goldenGoal,
    goalBannerTimer,
    lastScorerTeam,
    winner,
    shakeTimer: nextShake,
    crowdPhase,
  };
}

function drawPitchScene(
  ctx: CanvasRenderingContext2D,
  state: SoccerMatchState,
  teamColors: TeamColors,
) {
  // Corrugated kraft stadium mat surround
  ctx.fillStyle = PAPER.kraft;
  ctx.fillRect(0, 0, PIXEL_W, PIXEL_H);

  // Cheering cut-paper crowd dots along top & bottom bleachers
  const crowdColors = [
    PAPER.red,
    PAPER.teal,
    PAPER.yellow,
    PAPER.coral,
    PAPER.purple,
  ];
  for (let cx = 24; cx < PIXEL_W - 20; cx += 11) {
    const bounce =
      state.goalBannerTimer > 0
        ? Math.sin(state.crowdPhase + cx) * 2.5
        : Math.sin(state.crowdPhase * 0.45 + cx) * 0.7;
    ctx.fillStyle = crowdColors[cx % crowdColors.length];
    ctx.strokeStyle = PAPER.ink;
    ctx.lineWidth = 0.7;
    ctx.fillRect(cx, 22 + bounce, 5, 5);
    ctx.strokeRect(cx, 22 + bounce, 5, 5);
    ctx.fillRect(cx + 3, PIXEL_H - 14 + bounce, 5, 5);
    ctx.strokeRect(cx + 3, PIXEL_H - 14 + bounce, 5, 5);
  }

  // Cardboard pitch rim shadow
  ctx.fillStyle = PAPER.brownDeep;
  ctx.fillRect(
    PITCH.left - 2,
    PITCH.top + 3,
    PITCH.right - PITCH.left + 4,
    PITCH.bottom - PITCH.top + 1,
  );

  // Layered cut-paper striped grass
  const stripeW = 24;
  for (let x = PITCH.left; x < PITCH.right; x += stripeW) {
    const idx = Math.floor((x - PITCH.left) / stripeW);
    ctx.fillStyle = idx % 2 === 0 ? PAPER.green : '#79AF4B';
    ctx.fillRect(
      x,
      PITCH.top,
      Math.min(stripeW, PITCH.right - x),
      PITCH.bottom - PITCH.top,
    );
  }

  // Cream paper-tape pitch markings
  ctx.fillStyle = PAPER.sheet;
  ctx.fillRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, 2);
  ctx.fillRect(PITCH.left, PITCH.bottom - 2, PITCH.right - PITCH.left, 2);
  ctx.fillRect(PITCH.left, PITCH.top, 2, PITCH.bottom - PITCH.top);
  ctx.fillRect(PITCH.right - 2, PITCH.top, 2, PITCH.bottom - PITCH.top);

  const midX = Math.floor((PITCH.left + PITCH.right) / 2);
  const midY = Math.floor((PITCH.top + PITCH.bottom) / 2);
  ctx.fillRect(midX - 1, PITCH.top, 2, PITCH.bottom - PITCH.top);
  ctx.strokeStyle = PAPER.sheet;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(midX, midY, 22, 0, Math.PI * 2);
  ctx.stroke();

  // Penalty boxes
  ctx.strokeRect(PITCH.left, PITCH.goalTop - 16, 34, 92);
  ctx.strokeRect(PITCH.right - 34, PITCH.goalTop - 16, 34, 92);

  // Folded cream-paper goals with stitched mesh lines
  const goalH = PITCH.goalBottom - PITCH.goalTop;
  ctx.fillStyle = PAPER.sheet;
  ctx.fillRect(
    PITCH.left - PITCH.goalDepth,
    PITCH.goalTop,
    PITCH.goalDepth,
    goalH,
  );
  ctx.fillRect(PITCH.right, PITCH.goalTop, PITCH.goalDepth, goalH);

  ctx.strokeStyle = 'rgba(139, 106, 74, 0.45)';
  ctx.lineWidth = 0.8;
  for (let ny = PITCH.goalTop + 5; ny < PITCH.goalBottom; ny += 6) {
    ctx.beginPath();
    ctx.moveTo(PITCH.left - PITCH.goalDepth, ny);
    ctx.lineTo(PITCH.left, ny);
    ctx.moveTo(PITCH.right, ny);
    ctx.lineTo(PITCH.right + PITCH.goalDepth, ny);
    ctx.stroke();
  }
  ctx.fillStyle = teamColors.red.shirt;
  ctx.fillRect(
    PITCH.left - PITCH.goalDepth,
    PITCH.goalTop,
    PITCH.goalDepth,
    2.5,
  );
  ctx.fillRect(
    PITCH.left - PITCH.goalDepth,
    PITCH.goalBottom - 2.5,
    PITCH.goalDepth,
    2.5,
  );
  ctx.fillStyle = teamColors.blue.shirt;
  ctx.fillRect(PITCH.right, PITCH.goalTop, PITCH.goalDepth, 2.5);
  ctx.fillRect(PITCH.right, PITCH.goalBottom - 2.5, PITCH.goalDepth, 2.5);

  // Paper-dust ball speed trail
  for (let i = 0; i < state.ball.trail.length; i++) {
    const t = state.ball.trail[i];
    ctx.fillStyle = `rgba(255, 214, 102, ${(i + 1) * 0.14})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 2.2 + i * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Paper confetti particles
  for (const pt of state.particles) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.life * 7);
    ctx.fillStyle = pt.color;
    ctx.fillRect(
      -pt.size * 0.65,
      -pt.size * 0.65,
      pt.size * 1.3,
      pt.size * 1.3,
    );
    ctx.restore();
  }

  // Big-headed handcrafted papercraft footballers
  for (const p of state.players) {
    const px = p.x;
    const py = p.y;
    const jersey = p.team === 'red' ? teamColors.red : teamColors.blue;
    const shirt = jersey.shirt;
    const trim = jersey.trim;
    const moving = Math.hypot(p.vx, p.vy) > 5;
    const step = moving ? Math.sin(p.walkPhase) * 1.5 : 0;

    // Dash cut-paper ghost
    if (p.dashTimer > 0) {
      ctx.fillStyle = `${shirt}66`;
      ctx.fillRect(px - p.dirX * 6 - 5, py - p.dirY * 6 - 7, 10, 13);
    }

    // Contact shadow
    ctx.fillStyle = PAPER.shadow;
    ctx.beginPath();
    ctx.ellipse(px, py + 6.5, 6.5, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stubby cardboard legs
    ctx.fillStyle = PAPER.sheet;
    ctx.strokeStyle = PAPER.ink;
    ctx.lineWidth = 0.8;
    ctx.fillRect(px - 3.5, py + 3 + step, 2.4, 3.5);
    ctx.strokeRect(px - 3.5, py + 3 + step, 2.4, 3.5);
    ctx.fillRect(
      px + 1 + (p.kickAnim > 0 ? p.dirX * 3.5 : 0),
      py + 3 - step,
      2.4,
      3.5,
    );
    ctx.strokeRect(
      px + 1 + (p.kickAnim > 0 ? p.dirX * 3.5 : 0),
      py + 3 - step,
      2.4,
      3.5,
    );

    // Layered paper jersey & shorts
    ctx.fillStyle = PAPER.ink;
    ctx.fillRect(px - 4.5, py + 1, 9, 3);
    drawCutPaperRect(ctx, px - 5, py - 4, 10, 6.5, 2, shirt, {
      stroke: PAPER.ink,
      lineWidth: 0.9,
      shadowOffset: 0,
    });
    ctx.fillStyle = trim;
    ctx.fillRect(px - 1.3, py - 3.5, 2.6, 5.5);

    // Expressive oversized papercraft head
    drawPaperCharacterHead(ctx, {
      x: px,
      y: py - 8.5,
      size: 10.5,
      skin: PAPER.cream,
      hatColor: shirt,
      trimColor: trim,
      expression: p.kickAnim > 0 ? 'fierce' : 'happy',
      facing: p.dirX >= 0 ? 1 : -1,
    });

    // Paper tag (P1..P4)
    ctx.fillStyle = PAPER.ink;
    ctx.font = 'bold 6px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`P${p.slot + 1}`, px, py - 15.5);
  }

  // Origami faceted soccer ball
  const bx = state.ball.x;
  const by = state.ball.y;
  ctx.fillStyle = PAPER.shadow;
  ctx.beginPath();
  ctx.ellipse(bx + 1, by + 4, 4.2, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PAPER.sheet;
  ctx.strokeStyle = PAPER.ink;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(bx, by, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PAPER.ink;
  const spinOffset = Math.sin(state.ball.spin) * 1.4;
  ctx.beginPath();
  ctx.arc(bx + spinOffset, by, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Miniature bunting corners on the stadium frame
  drawBunting(ctx, 18, 20, 110, 20, 6, 5, state.crowdPhase * 0.4);
  drawBunting(
    ctx,
    PIXEL_W - 110,
    20,
    PIXEL_W - 18,
    20,
    6,
    5,
    state.crowdPhase * 0.4,
  );
  overlayPaperGrain(ctx, 0, 0, PIXEL_W, PIXEL_H, 0.5);
}

function drawScoreHud(
  ctx: CanvasRenderingContext2D,
  state: SoccerMatchState,
  teamColors: TeamColors,
) {
  const midX = Math.floor(PIXEL_W / 2);
  const midY = Math.floor((PITCH.top + PITCH.bottom) / 2);

  // Warm kraft scoreboard header strip
  ctx.fillStyle = PAPER.kraft;
  ctx.fillRect(0, 0, PIXEL_W, 19);
  ctx.fillStyle = PAPER.brown;
  ctx.fillRect(0, 18, PIXEL_W, 1.6);
  ctx.font = 'bold 9px "Trebuchet MS", sans-serif';
  ctx.textBaseline = 'middle';

  // Left team badge
  ctx.fillStyle = teamColors.red.shirt;
  ctx.fillRect(midX - 96, 3, 64, 13);
  ctx.strokeStyle = PAPER.ink;
  ctx.lineWidth = 1;
  ctx.strokeRect(midX - 96, 3, 64, 13);
  ctx.fillStyle = PAPER.sheet;
  ctx.textAlign = 'center';
  ctx.fillText(
    `${teamColors.red.label.toUpperCase()} ${state.scoreRed}`,
    midX - 64,
    9.5,
  );

  // Center timer card
  ctx.fillStyle = PAPER.yellow;
  ctx.fillRect(midX - 24, 2.5, 48, 14);
  ctx.strokeRect(midX - 24, 2.5, 48, 14);
  ctx.fillStyle = PAPER.ink;
  const sec = Math.ceil(state.timeLeft);
  const mm = Math.floor(sec / 60);
  const ss = String(sec % 60).padStart(2, '0');
  ctx.fillText(state.goldenGoal ? 'GOLDEN' : `${mm}:${ss}`, midX, 9.5);

  // Right team badge
  ctx.fillStyle = teamColors.blue.shirt;
  ctx.fillRect(midX + 32, 3, 64, 13);
  ctx.strokeRect(midX + 32, 3, 64, 13);
  ctx.fillStyle = PAPER.sheet;
  ctx.fillText(
    `${state.scoreBlue} ${teamColors.blue.label.toUpperCase()}`,
    midX + 64,
    9.5,
  );

  if (state.goalBannerTimer > 0) {
    drawCutPaperRect(ctx, midX - 68, midY - 20, 136, 40, 8, PAPER.yellow, {
      stroke: PAPER.ink,
      lineWidth: 2,
      thickness: 3,
      thicknessColor: PAPER.brownDeep,
    });
    drawOrigamiStar(
      ctx,
      midX - 52,
      midY,
      10,
      PAPER.coral,
      state.crowdPhase * 0.6,
    );
    drawOrigamiStar(
      ctx,
      midX + 52,
      midY,
      10,
      PAPER.teal,
      -state.crowdPhase * 0.6,
    );
    ctx.fillStyle = PAPER.ink;
    ctx.font = '900 16px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('GOL!!', midX, midY + 1);
  }
}

export function drawPixelSoccer(
  ctx: CanvasRenderingContext2D,
  state: SoccerMatchState,
  teamColors: TeamColors = DEFAULT_TEAM_COLORS,
) {
  ctx.imageSmoothingEnabled = true;

  ctx.save();
  const cw = ctx.canvas?.width ?? 0;
  const ch = ctx.canvas?.height ?? 0;
  if (cw > 0 && ch > 0 && (cw !== PIXEL_W || ch !== PIXEL_H)) {
    ctx.scale(cw / PIXEL_W, ch / PIXEL_H);
  }
  drawPitchScene(ctx, state, teamColors);
  drawScoreHud(ctx, state, teamColors);
  ctx.restore();
}
