import type { SceneText } from './station-face';

const ink = '#263431';
const shell = '#818a7f';
const metal = '#ccd0bd';
const enamel = '#e4dfc7';
const dark = '#4b5f57';
const light = '#f9efd6';
const amber = '#c28946';
const rust = '#a45c43';

export function drawPanelIllustration(
  ctx: CanvasRenderingContext2D,
  item: SceneText,
) {
  const family = item.diagramKind;
  const neutralLamp = (x: number, y: number) => {
    disc(x, y + 1, 10, dark);
    disc(x, y - 2, 6.5, '#e4cc91');
    stroke(x - 3, y - 5, x, y - 6, 1.6, light);
  };
  function box(
    x: number,
    y: number,
    width: number,
    height: number,
    fill: string,
    corner = 5,
    weight = 1.8,
  ) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, corner);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = weight;
    ctx.stroke();
  }
  function disc(x: number, y: number, radius: number, color: string) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.7;
    ctx.stroke();
  }
  function stroke(
    x: number,
    y: number,
    endX: number,
    endY: number,
    weight = 2,
    color = ink,
  ) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.lineWidth = weight;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  function legend(
    text: string,
    x: number,
    y: number,
    size: number,
    width: number,
    color = ink,
  ) {
    ctx.fillStyle = color;
    ctx.font = '800 ' + size + 'px system-ui, sans-serif';
    ctx.fillText(text, x, y, width);
  }
  const screw = (x: number, y: number) => {
    disc(x, y, 3.5, metal);
    stroke(x - 1.6, y + 1.6, x + 1.6, y - 1.6, 1.3);
  };
  const dotCell = (x: number, y: number) => {
    for (const [dx, dy] of [
      [-3, -5],
      [3, -5],
      [3, 0],
    ]) {
      disc(x + dx, y + dy, 1.45, ink);
    }
  };
  const display = (x: number, y: number, w: number, copy: string) => {
    box(x - w / 2, y - 14, w, 28, dark, 6);
    box(x - w / 2 + 4, y - 10, w - 8, 20, '#c6d4a9', 3, 1.4);
    legend(copy, x, y, 16, w - 16);
  };
  const gauge = (balance: boolean) => {
    const x = 0;
    const y = -30;
    const radius = 55;
    box(-79, -93, 158, 73, dark, 11, 3);
    box(-74, -88, 148, 63, light, 7);
    ctx.beginPath();
    ctx.arc(x, y, radius, Math.PI, 2 * Math.PI);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#6f8868';
    ctx.stroke();
    for (const a of balance ? [1.06, 1.94] : [1.94]) {
      ctx.beginPath();
      ctx.arc(x, y, radius, (a - 0.055) * Math.PI, (a + 0.055) * Math.PI);
      ctx.lineWidth = 5;
      ctx.strokeStyle = rust;
      ctx.stroke();
    }
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * (1 + i / 8);
      stroke(
        x + (radius - 10) * Math.cos(a),
        y + (radius - 10) * Math.sin(a),
        x + (radius - 2) * Math.cos(a),
        y + (radius - 2) * Math.sin(a),
      );
    }
    const a = (balance ? 1.5 : 1.72) * Math.PI;
    stroke(x, y, x + 40 * Math.cos(a), y + 40 * Math.sin(a), 3.8, rust);
    disc(x, y, 4.2, dark);
  };

  ctx.save();
  ctx.translate(217, 215);
  ctx.transform(1, -0.054, 0.092, 1, 0, 0);
  ctx.textAlign = 'center';
  box(-168, -90, 352, 200, '#d6d0b8', 20, 1);
  box(-176, -93, 352, 196, shell, 20, 3.8);
  box(-176, -104, 352, 196, metal, 20, 3.6);
  box(-156, -97, 312, 177, enamel, 11, 2.2);
  for (const side of [-1, 1]) {
    for (const y of [-83, 69]) screw(side * 165, y);
    for (let i = 0; i < 4; i++) {
      const x = side * (123 + i * 8);
      stroke(x, 84, x - 6, 91, 1.3, shell);
    }
  }
  stroke(-141, -91, 140, -91, 2, light);

  if (family === 'M32') display(0, -66, 117, 'a + b');
  if (family === 'M31') {
    box(-26, -20, 52, 32, dark, 5);
    box(-21, -16, 42, 24, metal, 4, 1.4);
    dotCell(0, -1);
    neutralLamp(122, -34);
  }
  if (family === 'M34' || family === 'M40') neutralLamp(123, -60);
  if (family === 'M40') {
    box(-130, -72, 29, 24, metal, 4);
    dotCell(-115, -57);
  }
  if (family === 'M37' || family === 'M38') {
    display(0, -65, 92, family === 'M37' ? '—' : '•  •  •  •');
    neutralLamp(72, -66);
  }
  if (family === 'M44' || family === 'M46') gauge(family === 'M46');
  if (family === 'M42') {
    const cell = 8;
    const left = -145;
    const top = -73;
    box(left - 6, top - 6, 6 * cell + 12, 6 * cell + 12, dark, 7);
    box(left, top, 6 * cell, 6 * cell, '#c6d4a9', 1);
    for (let i = 1; i < 6; i++) {
      stroke(left + i * cell, top, left + i * cell, top + 6 * cell, 1);
      stroke(left, top + i * cell, left + 6 * cell, top + i * cell, 1);
    }
    disc(left + cell * 0.5, top + cell * 4.5, 4.5, dark);
    box(left + cell * 5.3, top + cell * 0.25, 4.6, 4.6, rust, 0, 1.1);
  }

  for (const detent of item.diagramDetents ?? []) {
    const x = detent.x * 131;
    const y = detent.z * 122;
    const r = detent.radius * 127;
    if (detent.shape === 'slider') {
      ctx.save();
      ctx.translate(x, y);
      if (!detent.vertical) ctx.rotate(Math.PI / 2);
      box(-13, -r - 7, 26, 2 * r + 14, metal, 7);
      box(-3.7, -r, 7.4, r * 2, dark, 3.7);
      for (const yy of [-r, 0, r]) stroke(8, yy, 12, yy, 1.4);
      const neutral = family === 'M43' ? -r * 0.32 : 0;
      box(-17, neutral - 9, 34, 22, shell, 6, 2.6);
      box(-17, neutral - 12, 34, 21, amber, 6, 2.1);
      for (const dx of [-7, 0, 7])
        stroke(dx, neutral - 6, dx, neutral + 4, 1.5);
      ctx.restore();
      if (family === 'M30') neutralLamp(x, y - r - 21);
      if (family === 'M43') {
        ctx.setLineDash([6, 5]);
        stroke(x + 60, y - 47, x + 60, y + 46, 3, rust);
        ctx.setLineDash([]);
        stroke(x + 60, y + 46, x + 52, y + 34, 3, rust);
        stroke(x + 60, y + 46, x + 68, y + 34, 3, rust);
      }
    } else {
      const lock = family === 'M35';
      disc(x, y + 4, r + 4, dark);
      disc(x, y, r, lock ? metal : amber);
      const stops = lock ? 9 : 4;
      for (let i = 0; i < stops; i++) {
        const angle = (i * Math.PI * 2) / stops - Math.PI / 2;
        const sx = Math.cos(angle);
        const sy = Math.sin(angle);
        stroke(
          x + sx * (r - 7),
          y + sy * (r - 7),
          x + sx * (r - 2),
          y + sy * (r - 2),
          1.5,
        );
      }
      disc(x, y, r * 0.65, lock ? dark : light);
      if (lock) {
        legend('1', x, y + 1, 17, r, light);
        neutralLamp(x + r + 13, y);
        legend('◇', x - r - 13, y, 20, 21);
      } else {
        stroke(x, y + 4, x, y - r * 0.49, 5, dark);
        dotCell(x, y + r + 18);
      }
    }
  }

  for (const part of item.diagram ?? []) {
    const x = part.x * 131;
    const y = part.z * 122;
    const width = part.width * 125;
    const height = part.depth * 120;
    const { shape } = part;
    if (shape === 'wheel') {
      const radius = width * 0.55;
      disc(x, y + 5, radius + 3, dark);
      disc(x, y, radius, amber);
      disc(x, y, radius - 17, metal);
      ['△', '▽', '⋈', '◐', '★'].forEach((glyph, index) => {
        const a = ((index * 2) / 5 - 0.5) * Math.PI;
        legend(
          glyph,
          x + (radius - 10) * Math.cos(a),
          y + (radius - 10) * Math.sin(a),
          17,
          21,
        );
      });
      stroke(x, y, x, y - 24, 5, dark);
      disc(x, y, 5, dark);
      continue;
    }
    if (shape === 'switch') {
      neutralLamp(x, y - 34);
      box(x - 18, y - 16, 36, 38, dark, 8);
      box(x - 5, y - 11, 10, 22, metal, 4);
      box(x - 10, y + 2, 20, 13, amber, 4);
      stroke(x - 5, y + 5, x + 5, y + 5, 1.5, light);
      dotCell(x, y + 36);
      continue;
    }
    if (shape === 'pad' || shape === 'confirm') {
      const r = family === 'M44' ? 19 : Math.min(width, height) * 0.53;
      const cap =
        shape === 'confirm' || family === 'M44'
          ? rust
          : family === 'M45'
            ? amber
            : light;
      disc(x, y + 3, r + 4, dark);
      disc(x, y - 2, r, cap);
      ctx.beginPath();
      ctx.arc(x, y - 2, r - 4, Math.PI * 1.05, Math.PI * 1.67);
      ctx.strokeStyle = light;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      legend(
        shape === 'confirm' ? '↵' : family === 'M44' ? '↓' : part.label,
        x,
        y - 1,
        r * 1.15,
        r * 1.65,
        cap === rust ? light : ink,
      );
      continue;
    }
    const cap = shape === 'clear' ? dark : shape === 'counter' ? amber : light;
    box(x - width / 2 - 2, y - height / 2 - 1, width + 4, height + 6, dark, 5);
    box(
      x - width / 2,
      y - height / 2 - 4,
      width,
      height,
      cap,
      shape === 'piano' ? 4 : 5,
    );
    if (shape === 'piano') {
      stroke(x, y - height / 2 + 4, x, y - height / 2 + 11, 2, shell);
      stroke(
        x - width * 0.24,
        y + height * 0.24,
        x + width * 0.24,
        y + height * 0.24,
        1.5,
        shell,
      );
    }
    if (family === 'M36' && shape === 'counter') neutralLamp(x, y - 39);
    legend(
      shape === 'clear' ? '×' : part.label,
      x,
      y - 2,
      Math.min(22, height * 0.74),
      width - 6,
      cap === dark ? light : ink,
    );
  }
  ctx.restore();
}
