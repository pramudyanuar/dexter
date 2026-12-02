import {
  drawCutPaperRect,
  drawOrigamiStar,
  drawPaperCharacterHead,
  drawPaperWater,
  overlayPaperGrain,
  PAPER,
  PAPER_PLAYER_COLORS,
} from '@/features/games/papercraft/palette';
import {
  type ControllerInput,
  EMPTY_INPUT,
  TV_SLOTS,
} from '@/features/tv-controller/protocol';

export const SUMO_W = 384;
export const SUMO_H = 216;
export const CX = SUMO_W / 2;
export const CY = SUMO_H / 2 + 8;
export const START_RADIUS = 88;
export const MIN_RADIUS = 32;
export const WIN_SCORE = 3;

export interface SumoFighter {
  slot: number;
  name: string;
  isBot: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dirX: number;
  dirY: number;
  alive: boolean;
  chargeTimer: number;
  chargeCooldown: number;
  dashTimer: number;
  dashCooldown: number;
  giantTimer: number;
  walkPhase: number;
  score: number;
}

export interface SumoParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

export interface PowerOrb {
  x: number;
  y: number;
  active: boolean;
}

export interface SumoState {
  fighters: SumoFighter[];
  particles: SumoParticle[];
  orb: PowerOrb;
  orbSpawnTimer: number;
  ringRadius: number;
  round: number;
  roundOverTimer: number;
  roundWinnerSlot: number | null;
  matchWinnerSlot: number | null;
  shakeTimer: number;
  waterPhase: number;
}

export interface SumoSetup {
  slot: number;
  name: string;
  isBot: boolean;
}

function resetRoundFighters(fighters: SumoFighter[]): SumoFighter[] {
  const count = fighters.length || 1;
  return fighters.map((f, idx) => {
    const ang = (idx / count) * Math.PI * 2 - Math.PI / 2;
    const dist = 42;
    return {
      ...f,
      x: CX + Math.cos(ang) * dist,
      y: CY + Math.sin(ang) * dist,
      vx: 0,
      vy: 0,
      dirX: -Math.cos(ang),
      dirY: -Math.sin(ang),
      alive: true,
      chargeTimer: 0,
      chargeCooldown: 0,
      dashTimer: 0,
      dashCooldown: 0,
      giantTimer: 0,
      walkPhase: 0,
    };
  });
}

export function createInitialSumo(setups: SumoSetup[]): SumoState {
  const base: SumoFighter[] = setups.map((s) => ({
    slot: s.slot,
    name: s.name,
    isBot: s.isBot,
    x: CX,
    y: CY,
    vx: 0,
    vy: 0,
    dirX: 1,
    dirY: 0,
    alive: true,
    chargeTimer: 0,
    chargeCooldown: 0,
    dashTimer: 0,
    dashCooldown: 0,
    giantTimer: 0,
    walkPhase: 0,
    score: 0,
  }));

  return {
    fighters: resetRoundFighters(base),
    particles: [],
    orb: { x: CX, y: CY, active: false },
    orbSpawnTimer: 4,
    ringRadius: START_RADIUS,
    round: 1,
    roundOverTimer: 0,
    roundWinnerSlot: null,
    matchWinnerSlot: null,
    shakeTimer: 0,
    waterPhase: 0,
  };
}

function spawnParticles(
  particles: SumoParticle[],
  x: number,
  y: number,
  color: string,
  count: number,
  size = 2,
) {
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const spd = 25 + Math.random() * 65;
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

function botSumoInput(bot: SumoFighter, state: SumoState): ControllerInput {
  const distFromCenter = Math.hypot(bot.x - CX, bot.y - CY);
  // If dangerously close to the edge, dash/steer back toward center
  if (distFromCenter > state.ringRadius - 18) {
    const dx = CX - bot.x;
    const dy = CY - bot.y;
    return {
      left: dx < -2,
      right: dx > 2,
      up: dy < -2,
      down: dy > 2,
      a: false,
      b: bot.dashCooldown <= 0,
    };
  }

  // Find nearest alive opponent
  let nearest: SumoFighter | null = null;
  let nearestDist = Infinity;
  for (const other of state.fighters) {
    if (other.slot === bot.slot || !other.alive) continue;
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = other;
    }
  }

  const targetX =
    state.orb.active &&
    Math.hypot(state.orb.x - bot.x, state.orb.y - bot.y) < nearestDist
      ? state.orb.x
      : (nearest?.x ?? CX);
  const targetY =
    state.orb.active &&
    Math.hypot(state.orb.x - bot.x, state.orb.y - bot.y) < nearestDist
      ? state.orb.y
      : (nearest?.y ?? CY);

  const dx = targetX - bot.x;
  const dy = targetY - bot.y;

  return {
    left: dx < -3,
    right: dx > 3,
    up: dy < -3,
    down: dy > 3,
    a: nearest !== null && nearestDist < 38 && bot.chargeCooldown <= 0,
    b: false,
  };
}

/**
 * Advances the Sumo Bumper Arena simulation by `dt` seconds.
 */
export function stepSumo(
  state: SumoState,
  inputs: Record<number, ControllerInput>,
  dt: number,
): SumoState {
  if (state.matchWinnerSlot !== null) return state;

  const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
  const waterPhase = state.waterPhase + clampedDt * 4;
  let shakeTimer = Math.max(0, state.shakeTimer - clampedDt);

  const particles = state.particles
    .map((p) => ({
      ...p,
      x: p.x + p.vx * clampedDt,
      y: p.y + p.vy * clampedDt,
      life: p.life - clampedDt,
    }))
    .filter((p) => p.life > 0);

  if (state.roundOverTimer > 0) {
    const nextTimer = state.roundOverTimer - clampedDt;
    if (nextTimer <= 0) {
      return {
        ...state,
        fighters: resetRoundFighters(state.fighters),
        particles,
        orb: { x: CX, y: CY, active: false },
        orbSpawnTimer: 4,
        ringRadius: START_RADIUS,
        round: state.round + 1,
        roundOverTimer: 0,
        roundWinnerSlot: null,
        shakeTimer,
        waterPhase,
      };
    }
    return {
      ...state,
      particles,
      roundOverTimer: nextTimer,
      shakeTimer,
      waterPhase,
    };
  }

  const ringRadius = Math.max(MIN_RADIUS, state.ringRadius - clampedDt * 2.2);
  let orb = { ...state.orb };
  let orbSpawnTimer = state.orbSpawnTimer - clampedDt;
  if (!orb.active && orbSpawnTimer <= 0) {
    const ang = (state.round * 2.1 + state.waterPhase) % (Math.PI * 2);
    const r = Math.min(ringRadius * 0.55, 36);
    orb = {
      x: CX + Math.cos(ang) * r,
      y: CY + Math.sin(ang) * r,
      active: true,
    };
    orbSpawnTimer = 8;
  }

  const fighters = state.fighters.map((f) => ({ ...f }));

  for (const f of fighters) {
    if (!f.alive) continue;

    const input = f.isBot
      ? botSumoInput(f, state)
      : (inputs[f.slot] ?? EMPTY_INPUT);

    if (f.chargeTimer > 0)
      f.chargeTimer = Math.max(0, f.chargeTimer - clampedDt);
    if (f.chargeCooldown > 0)
      f.chargeCooldown = Math.max(0, f.chargeCooldown - clampedDt);
    if (f.dashTimer > 0) f.dashTimer = Math.max(0, f.dashTimer - clampedDt);
    if (f.dashCooldown > 0)
      f.dashCooldown = Math.max(0, f.dashCooldown - clampedDt);
    if (f.giantTimer > 0) f.giantTimer = Math.max(0, f.giantTimer - clampedDt);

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
    if (len > 0.08) {
      f.dirX = mx / len;
      f.dirY = my / len;
      f.walkPhase += clampedDt * 11 * Math.min(len, 1);
    }

    // Button A: Heavy charge forward (Seruduk)
    if (input.a && f.chargeCooldown <= 0) {
      f.chargeTimer = 0.22;
      f.chargeCooldown = 0.85;
      f.vx += f.dirX * 165;
      f.vy += f.dirY * 165;
      spawnParticles(particles, f.x, f.y + 4, '#fde047', 6, 2);
    }

    // Button B: Quick dodge dash
    if (input.b && f.dashCooldown <= 0) {
      f.dashTimer = 0.14;
      f.dashCooldown = 1.0;
      f.vx += f.dirX * 135;
      f.vy += f.dirY * 135;
      spawnParticles(particles, f.x, f.y + 4, '#e2e8f0', 5, 2);
    }

    const accel = f.giantTimer > 0 ? 310 : 270;
    f.vx += mx * accel * clampedDt;
    f.vy += my * accel * clampedDt;

    const drag = Math.pow(0.08, clampedDt);
    f.vx *= drag;
    f.vy *= drag;

    f.x += f.vx * clampedDt;
    f.y += f.vy * clampedDt;

    // Power orb pickup
    if (orb.active && Math.hypot(f.x - orb.x, f.y - orb.y) < 13) {
      orb.active = false;
      f.giantTimer = 5.5;
      spawnParticles(particles, orb.x, orb.y, '#fbbf24', 10, 2);
    }
  }

  // Fighter-to-fighter sumo collisions & knockback
  for (let i = 0; i < fighters.length; i++) {
    for (let j = i + 1; j < fighters.length; j++) {
      const a = fighters[i];
      const b = fighters[j];
      if (!a.alive || !b.alive) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const radA = a.giantTimer > 0 ? 11 : 8;
      const radB = b.giantTimer > 0 ? 11 : 8;
      const minDist = radA + radB;

      if (dist > 0.01 && dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minDist - dist) / 2;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const forceA =
          (a.chargeTimer > 0 ? 185 : 95) * (a.giantTimer > 0 ? 1.45 : 1);
        const forceB =
          (b.chargeTimer > 0 ? 185 : 95) * (b.giantTimer > 0 ? 1.45 : 1);

        a.vx -= nx * forceB;
        a.vy -= ny * forceB;
        b.vx += nx * forceA;
        b.vy += ny * forceA;

        if (a.chargeTimer > 0 || b.chargeTimer > 0) {
          shakeTimer = 0.12;
          spawnParticles(
            particles,
            (a.x + b.x) / 2,
            (a.y + b.y) / 2,
            '#fde047',
            8,
            2,
          );
        }
      }
    }
  }

  // Ring-out check
  for (const f of fighters) {
    if (!f.alive) continue;
    if (Math.hypot(f.x - CX, f.y - CY) > ringRadius + 4) {
      f.alive = false;
      shakeTimer = 0.18;
      spawnParticles(particles, f.x, f.y, '#38bdf8', 16, 3);
      spawnParticles(particles, f.x, f.y, '#ffffff', 8, 2);
    }
  }

  // Round win check
  const aliveFighters = fighters.filter((f) => f.alive);
  let roundOverTimer = 0;
  let roundWinnerSlot: number | null = null;
  let matchWinnerSlot: number | null = null;

  if (fighters.length > 1 && aliveFighters.length <= 1) {
    roundOverTimer = 1.8;
    if (aliveFighters.length === 1) {
      const winner = aliveFighters[0];
      winner.score += 1;
      roundWinnerSlot = winner.slot;
      if (winner.score >= WIN_SCORE) {
        matchWinnerSlot = winner.slot;
      }
    }
  }

  return {
    fighters,
    particles,
    orb,
    orbSpawnTimer,
    ringRadius,
    round: state.round,
    roundOverTimer,
    roundWinnerSlot,
    matchWinnerSlot,
    shakeTimer,
    waterPhase,
  };
}

export function drawSumoArena(ctx: CanvasRenderingContext2D, state: SumoState) {
  ctx.imageSmoothingEnabled = true;

  ctx.save();
  const cw = ctx.canvas?.width ?? 0;
  const ch = ctx.canvas?.height ?? 0;
  if (cw > 0 && ch > 0 && (cw !== SUMO_W || ch !== SUMO_H)) {
    ctx.scale(cw / SUMO_W, ch / SUMO_H);
  }

  // Layered flowing teal & cream paper-strip water
  drawPaperWater(ctx, 0, 0, SUMO_W, SUMO_H, state.waterPhase);

  // Contact shadow in water beneath cardboard island
  ctx.fillStyle = 'rgba(26, 94, 82, 0.45)';
  ctx.beginPath();
  ctx.arc(CX + 2, CY + 8, state.ringRadius + 4, 0, Math.PI * 2);
  ctx.fill();

  // Corrugated cardboard base thickness
  ctx.fillStyle = PAPER.brownDeep;
  ctx.beginPath();
  ctx.arc(CX, CY + 5, state.ringRadius + 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Outer cardboard rim (flashes coral/red when shrinking small)
  const danger = state.ringRadius < 52;
  ctx.fillStyle =
    danger && Math.floor(state.waterPhase * 2.5) % 2 === 0
      ? PAPER.red
      : PAPER.brown;
  ctx.beginPath();
  ctx.arc(CX, CY, state.ringRadius + 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PAPER.ink;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Warm cream cut-paper Dohyo floor
  ctx.fillStyle = PAPER.cream;
  ctx.beginPath();
  ctx.arc(CX, CY, state.ringRadius, 0, Math.PI * 2);
  ctx.fill();

  // Stitched inner paper boundary ring & kraft center marks
  ctx.save();
  ctx.strokeStyle = danger ? PAPER.red : PAPER.coral;
  ctx.lineWidth = 1.8;
  ctx.setLineDash([5, 3]);
  ctx.beginPath();
  ctx.arc(CX, CY, Math.max(8, state.ringRadius - 6), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = PAPER.brown;
  ctx.fillRect(CX - 11, CY - 5, 3, 10);
  ctx.fillRect(CX + 8, CY - 5, 3, 10);

  // Power-up: spinning folded golden origami star
  if (state.orb.active) {
    const ox = state.orb.x;
    const oy = state.orb.y + Math.sin(state.waterPhase * 2.4) * 2.5;
    drawOrigamiStar(ctx, ox, oy, 7.5, PAPER.yellow, state.waterPhase * 1.6, 5);
  }

  // Cut-paper scraps & star particles
  for (const pt of state.particles) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.life * 8);
    ctx.fillStyle = pt.color;
    ctx.fillRect(-pt.size * 0.7, -pt.size * 0.7, pt.size * 1.4, pt.size * 1.4);
    ctx.restore();
  }

  // Big-headed handcrafted papercraft Sumo dolls
  for (const f of state.fighters) {
    if (!f.alive) continue;
    const fx = f.x;
    const fy = f.y;
    const slotTheme =
      PAPER_PLAYER_COLORS[f.slot % PAPER_PLAYER_COLORS.length] ??
      PAPER_PLAYER_COLORS[0];
    const scale = f.giantTimer > 0 ? 1.38 : 1;
    const step = Math.hypot(f.vx, f.vy) > 10 ? Math.sin(f.walkPhase) * 1.6 : 0;

    ctx.save();
    ctx.translate(fx, fy);
    ctx.scale(scale, scale);

    // Warm paper contact shadow
    ctx.fillStyle = PAPER.shadow;
    ctx.beginPath();
    ctx.ellipse(0, 8, 9, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Charge origami burst ring
    if (f.chargeTimer > 0) {
      drawOrigamiStar(ctx, 0, 0, 15, PAPER.yellow, state.waterPhase * 4, 8);
    }

    // Stubby cardboard legs
    ctx.fillStyle = PAPER.kraft;
    ctx.strokeStyle = PAPER.ink;
    ctx.lineWidth = 1;
    ctx.fillRect(-5.5, 4 + step, 3.5, 4);
    ctx.strokeRect(-5.5, 4 + step, 3.5, 4);
    ctx.fillRect(2, 4 - step, 3.5, 4);
    ctx.strokeRect(2, 4 - step, 3.5, 4);

    // Chunky folded sumo body + felt mawashi belt
    drawCutPaperRect(ctx, -7, -3, 14, 9, 3, '#F2CFA0', {
      stroke: PAPER.ink,
      lineWidth: 1.1,
      shadowOffset: 0,
    });
    ctx.fillStyle = slotTheme.main;
    ctx.fillRect(-7, 1.5, 14, 4.5);
    ctx.strokeStyle = PAPER.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(-7, 1.5, 14, 4.5);

    // Oversized expressive papercraft head
    drawPaperCharacterHead(ctx, {
      x: 0,
      y: -7.5,
      size: 13.5,
      skin: PAPER.sheet,
      hatColor: PAPER.ink,
      trimColor: slotTheme.main,
      expression: f.chargeTimer > 0 ? 'fierce' : 'happy',
      facing: f.dirX >= 0 ? 1 : -1,
    });

    ctx.restore();

    // Small craft-paper tag above fighter
    ctx.fillStyle = PAPER.sheet;
    ctx.strokeStyle = PAPER.ink;
    ctx.lineWidth = 0.9;
    const tagY = fy - 19 * scale;
    ctx.fillRect(fx - 8, tagY - 5, 16, 8);
    ctx.strokeRect(fx - 8, tagY - 5, 16, 8);
    ctx.fillStyle = PAPER.ink;
    ctx.font = 'bold 6.5px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`P${f.slot + 1}`, fx, tagY - 0.5);
  }

  overlayPaperGrain(ctx, 0, 0, SUMO_W, SUMO_H, 0.55);

  // Warm kraft paper top scoreboard strip
  ctx.fillStyle = PAPER.kraft;
  ctx.fillRect(0, 0, SUMO_W, 20);
  ctx.fillStyle = PAPER.brown;
  ctx.fillRect(0, 18.5, SUMO_W, 1.8);
  ctx.font = 'bold 8.5px "Trebuchet MS", sans-serif';
  ctx.textBaseline = 'middle';

  const spacing = SUMO_W / Math.max(state.fighters.length, 1);
  state.fighters.forEach((f, idx) => {
    const slotTheme =
      PAPER_PLAYER_COLORS[f.slot % PAPER_PLAYER_COLORS.length] ??
      PAPER_PLAYER_COLORS[0];
    const tx = Math.round(spacing * (idx + 0.5));
    ctx.fillStyle = slotTheme.main;
    ctx.fillRect(tx - 30, 3.5, 8, 12);
    ctx.strokeStyle = PAPER.ink;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(tx - 30, 3.5, 8, 12);
    ctx.fillStyle = PAPER.ink;
    ctx.textAlign = 'left';
    ctx.fillText(`P${f.slot + 1}: ${f.score}/${WIN_SCORE}`, tx - 19, 10);
  });

  // Round over cut-paper tape banner
  if (state.roundOverTimer > 0) {
    drawCutPaperRect(ctx, CX - 86, CY - 20, 172, 40, 8, PAPER.yellow, {
      stroke: PAPER.ink,
      lineWidth: 2,
      thickness: 3,
      thicknessColor: PAPER.brownDeep,
    });
    ctx.fillStyle = PAPER.ink;
    ctx.font = '900 10.5px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label =
      state.roundWinnerSlot !== null
        ? `RONDE ${state.round}: P${state.roundWinnerSlot + 1} MENANG!`
        : `RONDE ${state.round} SERI!`;
    ctx.fillText(label, CX, CY + 1);
  }

  ctx.restore();
  void TV_SLOTS;
}
