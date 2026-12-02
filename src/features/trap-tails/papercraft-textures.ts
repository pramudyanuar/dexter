import { CanvasTexture } from 'three';

import {
  drawBunting,
  drawCorrugatedBlock,
  drawCutPaperRect,
  drawMaskingTape,
  drawOrigamiStar,
  drawPaperCharacterHead,
  drawPaperCloud,
  drawPaperWater,
  drawPinwheel,
  overlayPaperGrain,
  PAPER,
} from '@/features/games/papercraft/palette';

function makeCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

/** Generates a layered handcrafted papercraft diorama backdrop for each arena theme. */
export function buildBackdropTexture(
  theme: 'orchard' | 'cannery' | 'barrel' | 'loft',
): CanvasTexture {
  const W = 1280;
  const H = 720;
  const { canvas, ctx } = makeCanvas(W, H);

  if (theme === 'loft') {
    // Crystal cave diorama matching the Style Guide cavern inset
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#462C6B');
    bg.addColorStop(0.55, '#6D42AB');
    bg.addColorStop(1, '#3B281B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Layered faceted paper rock arches
    const drawArch = (yOff: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(W, 0);
      ctx.lineTo(W, yOff + 110);
      ctx.lineTo(W * 0.82, yOff + 40);
      ctx.lineTo(W * 0.56, yOff + 18);
      ctx.lineTo(W * 0.25, yOff + 52);
      ctx.lineTo(0, yOff + 130);
      ctx.closePath();
      ctx.fill();
    };
    drawArch(120, '#533482');
    drawArch(55, '#372059');

    // Hanging golden paper lanterns
    for (const [lx, ly] of [
      [340, 175],
      [640, 150],
      [960, 185],
    ]) {
      ctx.strokeStyle = PAPER.cream;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, ly - 24);
      ctx.stroke();
      const glow = ctx.createRadialGradient(lx, ly, 4, lx, ly, 95);
      glow.addColorStop(0, 'rgba(255, 214, 102, 0.45)');
      glow.addColorStop(1, 'rgba(255, 214, 102, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, 95, 0, Math.PI * 2);
      ctx.fill();
      drawCutPaperRect(ctx, lx - 16, ly - 22, 32, 42, 6, PAPER.yellow, {
        stroke: PAPER.ink,
        lineWidth: 2,
      });
    }

    // Faceted origami crystals along cavern floor
    const crystals = [
      [110, 620, 48, 170, '#B58CEB'],
      [175, 650, 38, 125, '#D8C2FA'],
      [510, 660, 44, 130, '#8B5CCB'],
      [880, 645, 52, 160, '#B58CEB'],
      [1140, 620, 56, 185, '#D8C2FA'],
    ] as const;
    for (const [cx, cy, cw, ch, col] of crystals) {
      ctx.fillStyle = col;
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - ch);
      ctx.lineTo(cx + cw, cy - ch * 0.35);
      ctx.lineTo(cx + cw * 0.7, cy + 80);
      ctx.lineTo(cx - cw * 0.7, cy + 80);
      ctx.lineTo(cx - cw, cy - ch * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,248,234,0.28)';
      ctx.beginPath();
      ctx.moveTo(cx, cy - ch);
      ctx.lineTo(cx, cy + 80);
      ctx.lineTo(cx - cw, cy - ch * 0.35);
      ctx.closePath();
      ctx.fill();
    }
    overlayPaperGrain(ctx, 0, 0, W, H, 0.5);
    return new CanvasTexture(canvas);
  }

  // Sunlit sky base for Orchard, Cannery, and Rain Barrel Yard
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  if (theme === 'barrel') {
    sky.addColorStop(0, '#FCE4B8');
    sky.addColorStop(0.55, '#F8E9C8');
    sky.addColorStop(1, '#E9D2A8');
  } else if (theme === 'cannery') {
    sky.addColorStop(0, '#9AD9D0');
    sky.addColorStop(0.6, '#DCF3EE');
    sky.addColorStop(1, '#F8E9C8');
  } else {
    sky.addColorStop(0, '#AEE2DA');
    sky.addColorStop(0.58, '#E6F4EC');
    sky.addColorStop(1, '#F8E9C8');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Suspended cut-paper clouds
  for (const [cx, cy, s] of [
    [165, 115, 1.8],
    [470, 92, 1.45],
    [820, 128, 1.75],
    [1110, 96, 1.5],
  ]) {
    drawPaperCloud(ctx, cx, cy, s, true);
  }

  // Distant pastel paper castle / floating sky island (Style Guide landmark)
  if (theme === 'orchard' || theme === 'cannery') {
    const ix = theme === 'cannery' ? 890 : 770;
    const iy = theme === 'cannery' ? 230 : 210;
    ctx.fillStyle = '#B89B7A';
    ctx.beginPath();
    ctx.moveTo(ix - 70, iy + 20);
    ctx.lineTo(ix + 70, iy + 20);
    ctx.lineTo(ix + 22, iy + 96);
    ctx.lineTo(ix - 26, iy + 88);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PAPER.green;
    ctx.fillRect(ix - 74, iy + 12, 148, 14);
    drawCutPaperRect(ctx, ix - 26, iy - 52, 52, 66, 3, PAPER.cream, {
      stroke: PAPER.brown,
      lineWidth: 1.5,
      shadowOffset: 2,
    });
    ctx.fillStyle = PAPER.yellow;
    ctx.beginPath();
    ctx.moveTo(ix - 34, iy - 50);
    ctx.lineTo(ix, iy - 88);
    ctx.lineTo(ix + 34, iy - 50);
    ctx.closePath();
    ctx.fill();
  }

  // Far layered cut-paper hills
  ctx.fillStyle = theme === 'barrel' ? '#D4B07A' : '#B9DC8E';
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, 440);
  ctx.quadraticCurveTo(260, 320, 560, 420);
  ctx.quadraticCurveTo(910, 290, W, 410);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();

  // Midground layered cut-paper hills
  ctx.fillStyle = theme === 'barrel' ? '#95B968' : PAPER.green;
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, 515);
  ctx.quadraticCurveTo(310, 415, 650, 510);
  ctx.quadraticCurveTo(990, 415, W, 495);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();

  // Flowing teal paper-strip river & waterfall in the valley
  drawPaperWater(ctx, 0, 585, W, 135, 0.5);

  // Midground cardboard windmill with spinning colorful paper blades
  const wx = theme === 'cannery' ? 280 : 410;
  const wy = 475;
  ctx.fillStyle = PAPER.kraft;
  ctx.strokeStyle = PAPER.brownDeep;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(wx - 44, wy + 70);
  ctx.lineTo(wx - 28, wy - 70);
  ctx.lineTo(wx + 28, wy - 70);
  ctx.lineTo(wx + 44, wy + 70);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PAPER.red;
  ctx.beginPath();
  ctx.moveTo(wx - 36, wy - 68);
  ctx.lineTo(wx, wy - 114);
  ctx.lineTo(wx + 36, wy - 68);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  drawPinwheel(ctx, wx, wy - 48, 66, 0.4);

  // Autumn / meadow paper-cut trees along the hills
  const treeColors =
    theme === 'barrel'
      ? [PAPER.coral, PAPER.red, PAPER.yellow]
      : [PAPER.green, '#6EA443', PAPER.teal];
  for (const [tx, ty, tr, ci] of [
    [125, 495, 58, 0],
    [225, 520, 44, 1],
    [1015, 500, 62, 0],
    [1140, 480, 54, 2],
  ] as const) {
    ctx.fillStyle = PAPER.brown;
    ctx.fillRect(tx - 10, ty, 20, 75);
    ctx.fillStyle = treeColors[ci];
    ctx.strokeStyle = PAPER.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tx, ty - 14, tr, 0, Math.PI * 2);
    ctx.arc(tx - tr * 0.55, ty + 8, tr * 0.65, 0, Math.PI * 2);
    ctx.arc(tx + tr * 0.55, ty + 8, tr * 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Festive colorful bunting pennants across upper backdrop
  drawBunting(ctx, 40, 32, 540, 20, 34, 9, 0.2);
  drawBunting(ctx, 740, 24, W - 40, 36, 32, 9, 0.8);

  overlayPaperGrain(ctx, 0, 0, W, H, 0.65);
  return new CanvasTexture(canvas);
}

type CharacterStyle = {
  hat: string;
  trim: string;
  tunic: string;
  scarf: string;
  tail: string;
};

const CHAR_STYLES: Record<string, CharacterStyle> = {
  '': {
    hat: PAPER.red,
    trim: PAPER.yellow,
    tunic: PAPER.purple,
    scarf: PAPER.red,
    tail: PAPER.coral,
  },
  'fox-': {
    hat: PAPER.coral,
    trim: PAPER.cream,
    tunic: PAPER.teal,
    scarf: PAPER.yellow,
    tail: PAPER.coral,
  },
  'nori-': {
    hat: PAPER.yellow,
    trim: PAPER.teal,
    tunic: PAPER.green,
    scarf: PAPER.coral,
    tail: PAPER.brown,
  },
  'koko-': {
    hat: PAPER.purple,
    trim: PAPER.yellow,
    tunic: PAPER.red,
    scarf: PAPER.teal,
    tail: PAPER.purple,
  },
};

/** Generates crisp handcrafted papercraft textures for Trap Tails characters, platforms, and traps. */
export function buildPapercraftSprite(name: string): CanvasTexture | null {
  // Character rig parts: head, alarm, torso, tail, arm, leg (with optional prefix)
  const charMatch = /^(fox-|nori-|koko-|)(head|alarm|torso|tail|arm|leg)$/.exec(
    name,
  );
  if (charMatch) {
    const [, prefix, part] = charMatch;
    const style = CHAR_STYLES[prefix] ?? CHAR_STYLES[''];
    if (part === 'head' || part === 'alarm') {
      const { canvas, ctx } = makeCanvas(220, 200);
      drawPaperCharacterHead(ctx, {
        x: 110,
        y: 116,
        size: 136,
        skin: PAPER.cream,
        hatColor: style.hat,
        trimColor: style.trim,
        expression: part === 'alarm' ? 'hurt' : 'happy',
        facing: 1,
      });
      // Cute craft goggles / leaf accent on cap (Style Guide nod)
      ctx.fillStyle = PAPER.teal;
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(152, 34, 18, 9, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (const gx of [86, 134]) {
        ctx.fillStyle = PAPER.sheet;
        ctx.beginPath();
        ctx.arc(gx, 62, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = PAPER.brown;
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      return new CanvasTexture(canvas);
    }
    if (part === 'torso') {
      const { canvas, ctx } = makeCanvas(160, 180);
      drawCutPaperRect(ctx, 26, 22, 108, 132, 16, style.tunic, {
        stroke: PAPER.ink,
        lineWidth: 5,
        shadowOffset: 4,
        crease: true,
      });
      // Felt belt + yellow stitched X-button
      ctx.fillStyle = style.scarf;
      ctx.fillRect(26, 20, 108, 28);
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 4;
      ctx.strokeRect(26, 20, 108, 28);
      ctx.fillStyle = PAPER.yellow;
      ctx.beginPath();
      ctx.arc(80, 102, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(72, 94);
      ctx.lineTo(88, 110);
      ctx.moveTo(88, 94);
      ctx.lineTo(72, 110);
      ctx.stroke();
      return new CanvasTexture(canvas);
    }
    if (part === 'tail') {
      const { canvas, ctx } = makeCanvas(180, 140);
      // Flowing ribbon scarf / paper tail with swallowtail notch
      ctx.fillStyle = style.tail;
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(164, 72);
      ctx.quadraticCurveTo(96, 28, 18, 42);
      ctx.lineTo(42, 74);
      ctx.lineTo(14, 108);
      ctx.quadraticCurveTo(94, 102, 164, 88);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return new CanvasTexture(canvas);
    }
    if (part === 'arm' || part === 'leg') {
      const { canvas, ctx } = makeCanvas(96, 160);
      drawCutPaperRect(
        ctx,
        22,
        14,
        52,
        128,
        14,
        part === 'arm' ? PAPER.kraft : PAPER.brown,
        {
          stroke: PAPER.ink,
          lineWidth: 5,
          shadowOffset: 3,
        },
      );
      ctx.fillStyle = style.trim;
      ctx.fillRect(22, 104, 52, 24);
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 4;
      ctx.strokeRect(22, 104, 52, 24);
      return new CanvasTexture(canvas);
    }
  }

  switch (name) {
    case 'wood': {
      const { canvas, ctx } = makeCanvas(420, 84);
      drawCorrugatedBlock(ctx, 6, 16, 408, 60, {
        faceColor: PAPER.brown,
        fluteHeight: 16,
        grass: true,
      });
      overlayPaperGrain(ctx, 0, 0, 420, 84, 0.5);
      return new CanvasTexture(canvas);
    }
    case 'iron': {
      const { canvas, ctx } = makeCanvas(160, 160);
      drawCutPaperRect(ctx, 10, 10, 140, 140, 6, PAPER.kraft, {
        stroke: PAPER.ink,
        lineWidth: 5,
        shadowOffset: 4,
      });
      ctx.strokeStyle = PAPER.brown;
      ctx.lineWidth = 14;
      ctx.strokeRect(22, 22, 116, 116);
      ctx.beginPath();
      ctx.moveTo(22, 22);
      ctx.lineTo(138, 138);
      ctx.moveTo(138, 22);
      ctx.lineTo(22, 138);
      ctx.stroke();
      // Paper brads in corners
      for (const [bx, by] of [
        [24, 24],
        [136, 24],
        [24, 136],
        [136, 136],
      ]) {
        ctx.fillStyle = PAPER.yellow;
        ctx.beginPath();
        ctx.arc(bx, by, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = PAPER.ink;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      return new CanvasTexture(canvas);
    }
    case 'crumble': {
      const { canvas, ctx } = makeCanvas(240, 72);
      drawCorrugatedBlock(ctx, 6, 12, 228, 48, {
        faceColor: '#B58D64',
        fluteHeight: 12,
      });
      // Zigzag tear line + masking tape patch
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(120, 10);
      ctx.lineTo(110, 32);
      ctx.lineTo(128, 48);
      ctx.lineTo(118, 62);
      ctx.stroke();
      drawMaskingTape(ctx, 120, 34, 48, 16, -0.25);
      return new CanvasTexture(canvas);
    }
    case 'belt': {
      const { canvas, ctx } = makeCanvas(280, 96);
      drawCutPaperRect(ctx, 8, 14, 264, 68, 26, PAPER.tealDeep, {
        stroke: PAPER.ink,
        lineWidth: 5,
        shadowOffset: 4,
      });
      for (let x = 44; x < 240; x += 48) {
        ctx.fillStyle = PAPER.yellow;
        ctx.beginPath();
        ctx.moveTo(x - 10, 32);
        ctx.lineTo(x + 12, 48);
        ctx.lineTo(x - 10, 64);
        ctx.closePath();
        ctx.fill();
      }
      return new CanvasTexture(canvas);
    }
    case 'spring': {
      const { canvas, ctx } = makeCanvas(140, 130);
      // Accordion-folded paper spring
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 10;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(28, 108);
      ctx.lineTo(112, 86);
      ctx.lineTo(28, 66);
      ctx.lineTo(112, 44);
      ctx.lineTo(28, 28);
      ctx.stroke();
      ctx.strokeStyle = PAPER.yellow;
      ctx.lineWidth = 5;
      ctx.stroke();
      drawCutPaperRect(ctx, 16, 10, 108, 22, 6, PAPER.coral, {
        stroke: PAPER.ink,
        lineWidth: 4,
      });
      drawCutPaperRect(ctx, 16, 102, 108, 20, 6, PAPER.brown, {
        stroke: PAPER.ink,
        lineWidth: 4,
      });
      return new CanvasTexture(canvas);
    }
    case 'saw': {
      const { canvas, ctx } = makeCanvas(160, 160);
      const cx = 80;
      const cy = 80;
      ctx.fillStyle = PAPER.red;
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      const teeth = 14;
      for (let i = 0; i < teeth * 2; i++) {
        const r = i % 2 === 0 ? 72 : 52;
        const a = (i * Math.PI) / teeth;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PAPER.cream;
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PAPER.yellow;
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return new CanvasTexture(canvas);
    }
    case 'coin': {
      const { canvas, ctx } = makeCanvas(160, 160);
      // Layered golden cardboard star token (Style Guide PROPS)
      ctx.fillStyle = PAPER.shadow;
      ctx.beginPath();
      ctx.arc(84, 86, 64, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PAPER.yellowDeep;
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(80, 80, 64, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PAPER.yellow;
      ctx.beginPath();
      ctx.arc(80, 78, 52, 0, Math.PI * 2);
      ctx.fill();
      drawOrigamiStar(ctx, 80, 78, 34, PAPER.sheet, 0, 5);
      return new CanvasTexture(canvas);
    }
    case 'cloud': {
      const { canvas, ctx } = makeCanvas(340, 140);
      drawPaperCloud(ctx, 170, 84, 4.4, false);
      return new CanvasTexture(canvas);
    }
    case 'station': {
      const { canvas, ctx } = makeCanvas(460, 260);
      // Cozy folded cardboard starting booth with striped paper awning & crates
      drawCutPaperRect(ctx, 22, 48, 416, 198, 10, PAPER.kraft, {
        stroke: PAPER.ink,
        lineWidth: 5,
        shadowOffset: 6,
      });
      // Striped coral & cream awning
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? PAPER.red : PAPER.sheet;
        ctx.fillRect(14 + i * 54, 18, 54, 38);
        ctx.strokeStyle = PAPER.ink;
        ctx.lineWidth = 3;
        ctx.strokeRect(14 + i * 54, 18, 54, 38);
      }
      // Window & craft crates
      drawCutPaperRect(ctx, 180, 84, 96, 86, 8, PAPER.skyTop, {
        stroke: PAPER.brownDeep,
        lineWidth: 5,
      });
      drawCorrugatedBlock(ctx, 48, 152, 86, 76, { faceColor: PAPER.brown });
      drawCorrugatedBlock(ctx, 326, 152, 86, 76, { faceColor: PAPER.brown });
      return new CanvasTexture(canvas);
    }
    case 'towerTop': {
      const { canvas, ctx } = makeCanvas(280, 280);
      // Folded cardboard finish tower with red pointed paper roof & teal door
      drawCutPaperRect(ctx, 48, 92, 184, 178, 8, PAPER.cream, {
        stroke: PAPER.ink,
        lineWidth: 5,
      });
      ctx.fillStyle = PAPER.red;
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(28, 102);
      ctx.lineTo(140, 18);
      ctx.lineTo(252, 102);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      drawCutPaperRect(ctx, 104, 156, 72, 110, 30, PAPER.teal, {
        stroke: PAPER.ink,
        lineWidth: 5,
      });
      drawOrigamiStar(ctx, 140, 126, 22, PAPER.yellow, 0, 5);
      return new CanvasTexture(canvas);
    }
    case 'towerBase': {
      const { canvas, ctx } = makeCanvas(280, 280);
      drawCorrugatedBlock(ctx, 84, 10, 112, 260, {
        faceColor: PAPER.brown,
        fluteHeight: 16,
      });
      return new CanvasTexture(canvas);
    }
    case 'spikes': {
      const { canvas, ctx } = makeCanvas(240, 90);
      drawCutPaperRect(ctx, 6, 62, 228, 22, 4, PAPER.teal, {
        stroke: PAPER.ink,
        lineWidth: 3.5,
      });
      for (let i = 0; i < 5; i++) {
        const sx = 24 + i * 42;
        ctx.fillStyle = i % 2 === 0 ? PAPER.coral : PAPER.red;
        ctx.strokeStyle = PAPER.ink;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(sx, 62);
        ctx.lineTo(sx + 20, 12);
        ctx.lineTo(sx + 40, 62);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      return new CanvasTexture(canvas);
    }
    case 'fan': {
      const { canvas, ctx } = makeCanvas(180, 160);
      // Directional cardboard blower box on the left, blowing RIGHT (turn = 0)
      drawCutPaperRect(ctx, 14, 28, 72, 104, 10, PAPER.brown, {
        stroke: PAPER.ink,
        lineWidth: 4.5,
        shadowOffset: 4,
      });
      // Funneled nozzle pointing right
      ctx.fillStyle = PAPER.teal;
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(82, 42);
      ctx.lineTo(126, 22);
      ctx.lineTo(126, 138);
      ctx.lineTo(82, 118);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Pinwheel blades inside housing
      drawPinwheel(ctx, 50, 80, 28, 0.25);
      // Crisp yellow airflow chevrons pointing right
      ctx.strokeStyle = PAPER.yellow;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const [cx, cy] of [
        [146, 52],
        [156, 80],
        [146, 108],
      ]) {
        ctx.beginPath();
        ctx.moveTo(cx - 10, cy - 8);
        ctx.lineTo(cx + 6, cy);
        ctx.lineTo(cx - 10, cy + 8);
        ctx.stroke();
      }
      return new CanvasTexture(canvas);
    }
    case 'arrow': {
      const { canvas, ctx } = makeCanvas(180, 160);
      // Folded cardboard foam crossbow launcher facing RIGHT (turn = 0)
      drawCutPaperRect(ctx, 14, 34, 92, 92, 10, PAPER.kraft, {
        stroke: PAPER.ink,
        lineWidth: 4.5,
        shadowOffset: 4,
      });
      // Red barrel snout pointing right
      drawCutPaperRect(ctx, 98, 56, 62, 48, 8, PAPER.red, {
        stroke: PAPER.ink,
        lineWidth: 4.5,
      });
      // Yellow direction arrow sticker on housing
      ctx.fillStyle = PAPER.yellow;
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(34, 68);
      ctx.lineTo(66, 68);
      ctx.lineTo(66, 54);
      ctx.lineTo(92, 80);
      ctx.lineTo(66, 106);
      ctx.lineTo(66, 92);
      ctx.lineTo(34, 92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return new CanvasTexture(canvas);
    }
    case 'piston': {
      const { canvas, ctx } = makeCanvas(200, 140);
      // Cardboard punch housing on left, coral strike plate facing RIGHT (turn = 0)
      drawCutPaperRect(ctx, 12, 20, 122, 100, 10, PAPER.purple, {
        stroke: PAPER.ink,
        lineWidth: 4.5,
        shadowOffset: 4,
      });
      drawMaskingTape(ctx, 72, 24, 54, 16, -0.06);
      drawCutPaperRect(ctx, 134, 28, 50, 84, 8, PAPER.coral, {
        stroke: PAPER.ink,
        lineWidth: 4.5,
      });
      // Yellow chevron pointing right
      ctx.fillStyle = PAPER.yellow;
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(46, 54);
      ctx.lineTo(86, 54);
      ctx.lineTo(86, 42);
      ctx.lineTo(116, 70);
      ctx.lineTo(86, 98);
      ctx.lineTo(86, 86);
      ctx.lineTo(46, 86);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return new CanvasTexture(canvas);
    }
    case 'portal': {
      const { canvas, ctx } = makeCanvas(180, 220);
      ctx.fillStyle = PAPER.purple;
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(90, 110, 68, 92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PAPER.teal;
      ctx.beginPath();
      ctx.ellipse(90, 110, 44, 64, 0, 0, Math.PI * 2);
      ctx.fill();
      drawOrigamiStar(ctx, 90, 110, 26, PAPER.yellow, 0.3, 6);
      return new CanvasTexture(canvas);
    }
    case 'bumper': {
      const { canvas, ctx } = makeCanvas(180, 180);
      ctx.fillStyle = PAPER.coral;
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(90, 90, 74, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PAPER.yellow;
      ctx.beginPath();
      ctx.arc(90, 90, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawOrigamiStar(ctx, 90, 90, 24, PAPER.sheet, 0, 5);
      return new CanvasTexture(canvas);
    }
    case 'resin': {
      const { canvas, ctx } = makeCanvas(220, 100);
      ctx.fillStyle = PAPER.yellow;
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(10, 14);
      ctx.lineTo(210, 14);
      ctx.lineTo(210, 48);
      ctx.quadraticCurveTo(185, 86, 160, 48);
      ctx.quadraticCurveTo(135, 92, 110, 48);
      ctx.quadraticCurveTo(80, 82, 55, 48);
      ctx.quadraticCurveTo(30, 78, 10, 46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return new CanvasTexture(canvas);
    }
    case 'ice': {
      const { canvas, ctx } = makeCanvas(220, 64);
      drawCutPaperRect(ctx, 8, 12, 204, 40, 8, '#BEECE5', {
        stroke: PAPER.tealDeep,
        lineWidth: 4,
        crease: true,
      });
      return new CanvasTexture(canvas);
    }
    case 'glider':
    case 'glider-flight': {
      const { canvas, ctx } = makeCanvas(220, 110);
      ctx.fillStyle = PAPER.sheet;
      ctx.strokeStyle = PAPER.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(18, 62);
      ctx.lineTo(202, 46);
      ctx.lineTo(44, 92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PAPER.cream;
      ctx.beginPath();
      ctx.moveTo(18, 62);
      ctx.lineTo(202, 46);
      ctx.lineTo(66, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return new CanvasTexture(canvas);
    }
    default:
      return null;
  }
}
