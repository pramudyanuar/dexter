/**
 * Centralized Whimsical Handcrafted Papercraft palette and Canvas 2D
 * material/prop/character drawing helpers derived from ART_DIRECTION.md.
 */

export const PAPER = {
  cream: '#F8E9C8',
  sheet: '#FFF8EA',
  kraft: '#EAD5AD',
  kraftDeep: '#D9BC8C',
  yellow: '#FFD666',
  yellowDeep: '#D9A732',
  coral: '#FF8A61',
  coralDeep: '#D4623C',
  red: '#D94B4B',
  redDeep: '#B63434',
  teal: '#2BAA92',
  tealDeep: '#1A6E5E',
  purple: '#8B5CCB',
  purpleDeep: '#6D42AB',
  green: '#8CBF5A',
  greenDeep: '#5C8A34',
  brown: '#8B6A4A',
  brownDeep: '#62472F',
  ink: '#3B281B',
  mute: '#5E4431',
  skyTop: '#CFECE8',
  skyBottom: '#F8E9C8',
  shadow: 'rgba(59, 40, 27, 0.24)',
  shadowSoft: 'rgba(59, 40, 27, 0.14)',
  highlight: 'rgba(255, 250, 238, 0.72)',
} as const;

export const PAPER_CONFETTI_COLORS = [
  PAPER.yellow,
  PAPER.coral,
  PAPER.red,
  PAPER.teal,
  PAPER.purple,
  PAPER.green,
] as const;

export const PAPER_PLAYER_COLORS = [
  { main: PAPER.red, light: '#F49B8C', dark: PAPER.redDeep, label: 'Merah' },
  { main: PAPER.teal, light: '#7CD4C2', dark: PAPER.tealDeep, label: 'Teal' },
  {
    main: PAPER.yellow,
    light: '#FFE9A3',
    dark: PAPER.yellowDeep,
    label: 'Kuning',
  },
  {
    main: PAPER.purple,
    light: '#BE9CEB',
    dark: PAPER.purpleDeep,
    label: 'Ungu',
  },
] as const;

const grainCache = new WeakMap<
  CanvasRenderingContext2D,
  CanvasPattern | null
>();

/** Returns a subtle cached warm paper grain CanvasPattern for tactile matte fills. */
export function getPaperGrainPattern(
  ctx: CanvasRenderingContext2D,
): CanvasPattern | null {
  if (grainCache.has(ctx)) return grainCache.get(ctx) ?? null;
  if (typeof document === 'undefined') return null;

  const tile = document.createElement('canvas');
  tile.width = 96;
  tile.height = 96;
  const g = tile.getContext('2d');
  if (!g) return null;

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 420; i++) {
    const x = rand() * 96;
    const y = rand() * 96;
    const dark = rand() > 0.45;
    g.fillStyle = dark
      ? `rgba(139, 106, 74, ${0.03 + rand() * 0.05})`
      : `rgba(255, 252, 240, ${0.05 + rand() * 0.08})`;
    g.fillRect(x, y, 1 + rand() * 1.5, 1 + rand() * 1.2);
  }
  // Tiny craft paper fibers
  g.strokeStyle = 'rgba(139, 106, 74, 0.055)';
  g.lineWidth = 0.7;
  for (let i = 0; i < 24; i++) {
    const x = rand() * 96;
    const y = rand() * 96;
    const a = rand() * Math.PI * 2;
    const len = 3 + rand() * 6;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }

  const pattern = ctx.createPattern(tile, 'repeat');
  grainCache.set(ctx, pattern);
  return pattern;
}

/** Overlays warm paper fiber grain over the given rectangle. */
export function overlayPaperGrain(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 1,
) {
  const pat = getPaperGrainPattern(ctx);
  if (!pat) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = pat;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** Draws a rounded cut-paper rectangle with crisp edge lip and contact shadow. */
export function drawCutPaperRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  fill: string,
  opts?: {
    stroke?: string;
    lineWidth?: number;
    shadowOffset?: number;
    thickness?: number;
    thicknessColor?: string;
    crease?: boolean;
  },
) {
  const r = Math.min(radius, w / 2, h / 2);
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  ctx.save();
  const sh = opts?.shadowOffset ?? 3;
  if (sh > 0) {
    ctx.save();
    ctx.translate(sh * 0.65, sh);
    path();
    ctx.fillStyle = PAPER.shadow;
    ctx.fill();
    ctx.restore();
  }

  const thick = opts?.thickness ?? 0;
  if (thick > 0) {
    ctx.save();
    ctx.translate(0, thick);
    path();
    ctx.fillStyle = opts?.thicknessColor ?? PAPER.brownDeep;
    ctx.fill();
    ctx.restore();
  }

  path();
  ctx.fillStyle = fill;
  ctx.fill();

  if (opts?.crease) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 250, 238, 0.16)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Subtle paper highlight lip on top
  ctx.strokeStyle = PAPER.highlight;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + r, y + 1);
  ctx.lineTo(x + w - r, y + 1);
  ctx.stroke();

  if (opts?.stroke) {
    path();
    ctx.strokeStyle = opts.stroke;
    ctx.lineWidth = opts.lineWidth ?? 1.5;
    ctx.stroke();
  }
  ctx.restore();
}

/** Draws a corrugated cardboard block with fluted cross-section and optional paper grass. */
export function drawCorrugatedBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts?: {
    faceColor?: string;
    fluteHeight?: number;
    grass?: boolean;
  },
) {
  const face = opts?.faceColor ?? PAPER.brown;
  const fluteH = Math.min(opts?.fluteHeight ?? 6, h * 0.45);
  ctx.save();

  // Contact shadow
  ctx.fillStyle = PAPER.shadow;
  ctx.fillRect(x + 3, y + 4, w, h);

  // Main cardboard body
  ctx.fillStyle = face;
  ctx.fillRect(x, y, w, h);

  // Subtle top paper edge
  ctx.fillStyle = '#B8956F';
  ctx.fillRect(x, y, w, 2);

  // Fluted corrugated bottom band
  const fy = y + h - fluteH;
  ctx.fillStyle = PAPER.brownDeep;
  ctx.fillRect(x, fy, w, fluteH);
  ctx.fillStyle = '#3B281B';
  for (let fx = x + 3; fx < x + w - 2; fx += 6) {
    ctx.fillRect(fx, fy + 1.2, 2.5, Math.max(1.5, fluteH - 2.4));
  }

  // Hand-cut outline
  ctx.strokeStyle = PAPER.ink;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  // Overlapping green paper grass cutouts along the top edge
  if (opts?.grass) {
    const step = 10;
    for (let gx = x - 2; gx < x + w - 2; gx += step) {
      const bladeW = step + 3;
      const bladeH = 6 + ((Math.round(gx) * 7) % 5);
      ctx.fillStyle = Math.round(gx / step) % 2 === 0 ? PAPER.green : '#74AB47';
      ctx.beginPath();
      ctx.moveTo(gx, y + 1);
      ctx.lineTo(gx + bladeW * 0.5, y - bladeH * 0.35);
      ctx.lineTo(gx + bladeW, y + 1);
      ctx.lineTo(gx + bladeW * 0.65, y + bladeH);
      ctx.lineTo(gx + bladeW * 0.25, y + bladeH * 0.7);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Draws a suspended hand-cut paper cloud with gentle contact shadow. */
export function drawPaperCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale = 1,
  stringToTop = false,
) {
  ctx.save();
  if (stringToTop) {
    ctx.strokeStyle = 'rgba(139, 106, 74, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, y - 6 * scale);
    ctx.stroke();
  }
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const cloudPath = () => {
    ctx.beginPath();
    ctx.moveTo(-26, 8);
    ctx.lineTo(26, 8);
    ctx.quadraticCurveTo(32, 8, 30, 1);
    ctx.quadraticCurveTo(28, -8, 17, -7);
    ctx.quadraticCurveTo(14, -18, 0, -16);
    ctx.quadraticCurveTo(-13, -18, -16, -6);
    ctx.quadraticCurveTo(-29, -6, -30, 2);
    ctx.quadraticCurveTo(-30, 8, -26, 8);
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(2, 3.5);
  cloudPath();
  ctx.fillStyle = PAPER.shadowSoft;
  ctx.fill();
  ctx.restore();

  cloudPath();
  ctx.fillStyle = PAPER.sheet;
  ctx.fill();
  ctx.strokeStyle = 'rgba(139, 106, 74, 0.35)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Folded crease highlight across middle
  ctx.fillStyle = 'rgba(248, 233, 200, 0.55)';
  ctx.fillRect(-22, 2, 44, 4);
  ctx.restore();
}

/** Draws a swaying paper bunting pennant banner between two anchor points. */
export function drawBunting(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  sag = 18,
  count = 9,
  phase = 0,
) {
  ctx.save();
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2 + sag;

  ctx.strokeStyle = PAPER.brown;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(midX, midY, x2, y2);
  ctx.stroke();

  const colors = [
    PAPER.red,
    PAPER.yellow,
    PAPER.teal,
    PAPER.coral,
    PAPER.purple,
    PAPER.green,
  ];
  for (let i = 1; i <= count; i++) {
    const t = i / (count + 1);
    const inv = 1 - t;
    const px = inv * inv * x1 + 2 * inv * t * midX + t * t * x2;
    const py = inv * inv * y1 + 2 * inv * t * midY + t * t * y2;
    const sway = Math.sin(phase * 2.4 + i * 0.7) * 0.08;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(sway);
    ctx.fillStyle = PAPER.shadowSoft;
    ctx.beginPath();
    ctx.moveTo(-6, 1.5);
    ctx.lineTo(7, 1.5);
    ctx.lineTo(1.5, 16);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = colors[(i - 1) % colors.length];
    ctx.beginPath();
    ctx.moveTo(-6.5, 0);
    ctx.lineTo(6.5, 0);
    ctx.lineTo(0, 14.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(59, 40, 27, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** Draws a folded origami star burst with two-tone paper crease shading. */
export function drawOrigamiStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  color: string,
  rot = 0,
  points = 5,
) {
  const innerR = outerR * 0.46;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);

  // Contact shadow
  ctx.fillStyle = PAPER.shadowSoft;
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / points - Math.PI / 2;
    const px = Math.cos(a) * r + 1.5;
    const py = Math.sin(a) * r + 2;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Base paper star
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / points - Math.PI / 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Origami fold facet shading on alternating half-triangles
  ctx.fillStyle = 'rgba(59, 40, 27, 0.14)';
  for (let i = 0; i < points; i++) {
    const a0 = (i * 2 * Math.PI) / points - Math.PI / 2;
    const a1 = ((i * 2 + 1) * Math.PI) / points - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a0) * outerR, Math.sin(a0) * outerR);
    ctx.lineTo(Math.cos(a1) * innerR, Math.sin(a1) * innerR);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = PAPER.ink;
  ctx.lineWidth = Math.max(1, outerR * 0.08);
  ctx.stroke();
  ctx.restore();
}

/** Draws a spinning 4-blade paper pinwheel craft prop. */
export function drawPinwheel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  angle: number,
  stickHeight = 0,
) {
  ctx.save();
  if (stickHeight > 0) {
    ctx.fillStyle = PAPER.brown;
    ctx.fillRect(x - 1.5, y, 3, stickHeight);
  }
  ctx.translate(x, y);
  ctx.rotate(angle);
  const blades = [PAPER.red, PAPER.yellow, PAPER.teal, PAPER.coral];
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.fillStyle = blades[i];
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r, 0);
    ctx.lineTo(r * 0.68, -r * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PAPER.ink;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = PAPER.sheet;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.8, r * 0.18), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PAPER.ink;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** Draws a translucent washi/masking tape strip with zigzag cut ends. */
export function drawMaskingTape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  angle = 0,
  color = 'rgba(255, 214, 102, 0.72)',
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const hw = w / 2;
  const hh = h / 2;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-hw, -hh);
  ctx.lineTo(hw, -hh);
  ctx.lineTo(hw - 3, -hh * 0.3);
  ctx.lineTo(hw + 1, hh * 0.3);
  ctx.lineTo(hw - 2, hh);
  ctx.lineTo(-hw + 2, hh);
  ctx.lineTo(-hw - 1, hh * 0.3);
  ctx.lineTo(-hw + 3, -hh * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(139, 106, 74, 0.25)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
}

/** Draws layered flowing paper strips representing handcrafted water. */
export function drawPaperWater(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  phase: number,
) {
  ctx.save();
  ctx.fillStyle = '#239481';
  ctx.fillRect(x, y, w, h);

  const strips = 5;
  const bandH = h / strips;
  const tones = ['#2BAA92', '#3CC1A8', '#259A85', '#4DCBB4', '#1F8372'];
  for (let s = 0; s < strips; s++) {
    const sy = y + s * bandH;
    const shift = Math.sin(phase * 1.4 + s * 1.2) * 10;
    ctx.fillStyle = tones[s % tones.length];
    ctx.beginPath();
    ctx.moveTo(x, sy + bandH + 6);
    for (let px = x; px <= x + w + 20; px += 18) {
      const wave = Math.sin((px + shift) * 0.055 + s) * 3.5;
      ctx.lineTo(px, sy + wave);
    }
    ctx.lineTo(x + w, sy + bandH + 6);
    ctx.closePath();
    ctx.fill();

    // Cream cut-paper edge highlight on wave crest
    ctx.strokeStyle = 'rgba(248, 233, 200, 0.38)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let px = x; px <= x + w; px += 18) {
      const wave = Math.sin((px + shift) * 0.055 + s) * 3.5;
      if (px === x) ctx.moveTo(px, sy + wave);
      else ctx.lineTo(px, sy + wave);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws an expressive oversized papercraft character head matching the Style Guide:
 * chunky folded box silhouette, huge shiny cocoa eyes, coral paper cheeks, and reaction mouth.
 */
export function drawPaperCharacterHead(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    size: number;
    skin?: string;
    hatColor?: string;
    trimColor?: string;
    expression?: 'happy' | 'fierce' | 'hurt' | 'ko' | 'win';
    facing?: number;
  },
) {
  const {
    x,
    y,
    size,
    skin = PAPER.cream,
    hatColor = PAPER.red,
    trimColor = PAPER.yellow,
    expression = 'happy',
    facing = 1,
  } = opts;
  const hw = size * 0.54;
  const hh = size * 0.46;

  ctx.save();
  ctx.translate(x, y);

  // Subtle folded head shadow + blocky paper head
  drawCutPaperRect(ctx, -hw, -hh, hw * 2, hh * 2, size * 0.14, skin, {
    stroke: PAPER.ink,
    lineWidth: Math.max(1.2, size * 0.06),
    shadowOffset: 2,
    crease: true,
  });

  // Layered paper cap / headband
  ctx.fillStyle = hatColor;
  ctx.beginPath();
  ctx.moveTo(-hw - 1.5, -hh * 0.35);
  ctx.lineTo(hw + 1.5, -hh * 0.35);
  ctx.lineTo(hw * 0.92, -hh - size * 0.14);
  ctx.lineTo(-hw * 0.92, -hh - size * 0.14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PAPER.ink;
  ctx.lineWidth = Math.max(1, size * 0.05);
  ctx.stroke();

  // Folded brim / trim band
  ctx.fillStyle = trimColor;
  ctx.fillRect(-hw - 2, -hh * 0.42, hw * 2 + 4, size * 0.13);
  ctx.strokeRect(-hw - 2, -hh * 0.42, hw * 2 + 4, size * 0.13);

  // Rosy coral paper cheek squares (signature style guide detail)
  const lookShift = facing * size * 0.06;
  ctx.fillStyle = PAPER.coral;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(-hw * 0.74 + lookShift, hh * 0.14, size * 0.17, size * 0.11);
  ctx.fillRect(hw * 0.4 + lookShift, hh * 0.14, size * 0.17, size * 0.11);
  ctx.globalAlpha = 1;

  // Big expressive eyes
  const ex1 = -size * 0.19 + lookShift;
  const ex2 = size * 0.19 + lookShift;
  const ey = hh * 0.02;
  const er = size * 0.125;

  if (expression === 'ko' || expression === 'hurt') {
    ctx.strokeStyle = PAPER.ink;
    ctx.lineWidth = Math.max(1.4, size * 0.07);
    ctx.lineCap = 'round';
    for (const ex of [ex1, ex2]) {
      ctx.beginPath();
      ctx.moveTo(ex - er * 0.7, ey - er * 0.7);
      ctx.lineTo(ex + er * 0.7, ey + er * 0.7);
      ctx.moveTo(ex + er * 0.7, ey - er * 0.7);
      ctx.lineTo(ex - er * 0.7, ey + er * 0.7);
      ctx.stroke();
    }
  } else if (expression === 'win') {
    ctx.strokeStyle = PAPER.ink;
    ctx.lineWidth = Math.max(1.5, size * 0.075);
    ctx.lineCap = 'round';
    for (const ex of [ex1, ex2]) {
      ctx.beginPath();
      ctx.arc(ex, ey + er * 0.2, er * 0.8, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
  } else {
    for (const ex of [ex1, ex2]) {
      ctx.fillStyle = PAPER.ink;
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PAPER.sheet;
      ctx.beginPath();
      ctx.arc(ex - er * 0.28, ey - er * 0.28, er * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }
    if (expression === 'fierce') {
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = Math.max(1.4, size * 0.065);
      ctx.beginPath();
      ctx.moveTo(ex1 - er, ey - er * 1.15);
      ctx.lineTo(ex1 + er * 0.9, ey - er * 0.65);
      ctx.moveTo(ex2 + er, ey - er * 1.15);
      ctx.lineTo(ex2 - er * 0.9, ey - er * 0.65);
      ctx.stroke();
    }
  }

  // Expressive mouth
  const mx = lookShift;
  const my = hh * 0.36;
  ctx.fillStyle = PAPER.redDeep;
  ctx.strokeStyle = PAPER.ink;
  ctx.lineWidth = Math.max(1, size * 0.05);
  if (expression === 'happy' || expression === 'win') {
    ctx.beginPath();
    ctx.arc(mx, my - size * 0.03, size * 0.1, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'fierce') {
    ctx.fillStyle = PAPER.sheet;
    ctx.fillRect(mx - size * 0.1, my - size * 0.04, size * 0.2, size * 0.09);
    ctx.strokeRect(mx - size * 0.1, my - size * 0.04, size * 0.2, size * 0.09);
  } else {
    ctx.beginPath();
    ctx.arc(mx, my + size * 0.03, size * 0.075, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
