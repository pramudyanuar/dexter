import { mazeWalls } from './shared';
import type { SceneText } from './station-face';

const ink = '#252922';
const paper = '#faf8ee';
const shaded = '#ebe9de';
const accent = '#526e62';
const guide: Record<string, string> = {
  M29: 'PLAY THE NOTES',
  M30: 'SET THE RAILS',
  M31: 'FIND THE ARROW',
  M32: 'PARITY AND LAMP',
  M33: 'MATCH THE LAMPS',
  M34: 'TURN BOTH DIALS',
  M35: 'FIND THE DIGIT',
  M36: 'COUNT THE TAPS',
  M37: 'MATCH THE KEY',
  M38: 'BUILD THE SEQUENCE',
  M39: 'READ THE GLYPH',
  M40: 'SELECT THE PADS',
  M41: 'DECODE THE BEATS',
  M42: 'THE SIX MAPS',
  M43: 'DRAG AND RELEASE',
  M44: 'RELIEVE PRESSURE',
  M45: 'CLEAR THE GRID',
  M46: 'KEEP THE BALANCE',
};

export function drawModulePage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  item: SceneText,
  colors: Readonly<Record<string, string>>,
  drawPanel: () => void,
) {
  const kind = item.diagramKind ?? '';
  ctx.save();
  ctx.scale(w / 440, h / 560);
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const tile = (
    x: number,
    y: number,
    width: number,
    height: number,
    fill = paper,
    border = 2.5,
  ) => {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, Math.min(11, height * 0.19));
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = border;
    ctx.stroke();
  };
  const label = (
    text: string,
    x: number,
    y: number,
    size: number,
    limit: number,
    color = ink,
  ) => {
    ctx.fillStyle = color;
    ctx.font = '800 ' + size + 'px system-ui, sans-serif';
    ctx.fillText(text, x, y, limit);
  };
  const circle = (x: number, y: number, radius: number, color: string) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  const line = (
    x: number,
    y: number,
    toX: number,
    toY: number,
    weight = 3,
    color = ink,
  ) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(toX, toY);
    ctx.lineWidth = weight;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  const arrow = (x: number, y: number, direction: string, size: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(
      (
        {
          up: 0,
          right: Math.PI / 2,
          down: Math.PI,
          left: -Math.PI / 2,
        } as Record<string, number>
      )[direction] ?? 0,
    );
    line(0, size, 0, -size, 4);
    line(0, -size, -size * 0.62, -size * 0.23, 4);
    line(0, -size, size * 0.62, -size * 0.23, 4);
    ctx.restore();
  };
  const lamp = (x: number, y: number, radius: number, color: string) => {
    tile(x - radius * 0.45, y, radius * 0.9, radius * 1.34, shaded, 2);
    circle(x, y, radius, color);
    circle(x - radius * 0.25, y - radius * 0.25, radius * 0.18, paper);
  };
  const wrap = (
    copy: string,
    x: number,
    y: number,
    size: number,
    width: number,
    height: number,
  ) => {
    ctx.textAlign = 'left';
    let lines: string[] = [];
    do {
      ctx.font = '750 ' + size + 'px system-ui, sans-serif';
      lines = copy.split('\n').flatMap((paragraph) => {
        const wrapped: string[] = [];
        let line = '';
        for (const word of paragraph.split(' ')) {
          const next = line ? line + ' ' + word : word;
          if (line && ctx.measureText(next).width > width) {
            wrapped.push(line);
            line = word;
          } else line = next;
        }
        return [...wrapped, line];
      });
      if (lines.length * size * 1.27 <= height) break;
      size--;
    } while (size > 13);
    lines.forEach((line, index) =>
      label(line, x, y + index * size * 1.27, size, width),
    );
  };
  const gauge = (x: number, y: number, radius: number, angle: number) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, Math.PI, 2 * Math.PI);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 11;
    ctx.stroke();
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI + (i * Math.PI) / 6;
      line(
        x + Math.cos(a) * (radius - 14),
        y + Math.sin(a) * (radius - 14),
        x + Math.cos(a) * radius,
        y + Math.sin(a) * radius,
        2,
      );
    }
    line(
      x,
      y,
      x + Math.cos(angle) * radius * 0.79,
      y + Math.sin(angle) * radius * 0.79,
      6,
    );
    circle(x, y, 7, paper);
  };
  const glyph = (value: string, x: number, y: number, size: number) => {
    const glyphs: Record<string, string> = {
      triangle_bar: '△',
      inverted_triangle: '▽',
      angular_hourglass: '⋈',
      rounded_hourglass: '∞',
      square_circle: '▣',
      circle_square: '⊡',
      split_circle: '◐',
      stem_circle: '⚲',
      filled_star: '★',
      outline_star: '☆',
    };
    return label(glyphs[value.replaceAll(' ', '_')] ?? value, x, y, size, 86);
  };

  tile(2, 2, 436, 556, paper, 1.5);
  ctx.textAlign = 'left';
  if (item.x < 0) {
    label((item.heading ?? '').toUpperCase(), 28, 49, 42, 384);
    drawPanel();
    if (kind === 'M32') {
      tile(267, 129, 106, 35, '#f6f4dd');
      label('a + b', 284, 147, 22, 73);
    }
    wrap(item.text, 30, 365, 27, 379, 171);
    ctx.restore();
    return;
  }

  label(guide[kind] ?? 'FIELD NOTES', 28, 49, 38, 382);
  line(29, 84, 409, 84, 3, accent);
  ctx.textAlign = 'center';
  if (item.table) {
    const [, ...columns] = item.table.headers;
    const slot = 306 / columns.length;
    const rowH = 387 / item.table.rows.length;
    columns.forEach((heading, col) => {
      const x = 102 + (col + 0.5) * slot;
      const color = colors[heading.toLowerCase()];
      if (color) lamp(x, 120, 15, color);
      else label(heading, x, 124, 15, slot - 5);
    });
    item.table.rows.forEach(([key, ...values], row) => {
      const y = 148 + row * rowH;
      tile(28, y + 3, 381, rowH - 6, row % 2 ? '#f2eee2' : '#f8f5ea', 1.6);
      const marker = colors[key.toLowerCase()];
      if (marker) lamp(63, y + rowH / 2 - 4, 11, marker);
      else if (kind === 'M35' || kind === 'M39') {
        glyph(key, 63, y + rowH * 0.35, Math.min(26, rowH * 0.6));
        label(key.replaceAll('_', ' '), 63, y + rowH * 0.78, 10, 65);
      } else label(key, 63, y + rowH / 2, Math.min(24, rowH * 0.53), 67);
      values.forEach((value, col) => {
        const x = 102 + (col + 0.5) * slot;
        const cy = y + rowH / 2;
        if (kind === 'M31' || kind === 'M34') {
          if (kind === 'M34')
            circle(x, cy, Math.min(15, rowH * 0.36), '#daddd2');
          arrow(x, cy, value, Math.min(13, rowH * 0.27));
        } else if (kind === 'M29' || kind === 'M40') {
          const unit = Math.min(13, (slot - 8) / value.length);
          Array.from(value).forEach((token, index) => {
            const px = x + (index - (value.length - 1) / 2) * unit;
            tile(
              px - unit * 0.46,
              cy - 9,
              unit * 0.92,
              19,
              kind === 'M40' ? '#dce5d3' : paper,
              1.3,
            );
            label(token, px, cy + 1, 12, unit - 1);
          });
        } else if (colors[value.toLowerCase()]) {
          tile(x - 20, cy - 11, 40, 22, colors[value.toLowerCase()], 2);
          label(value[0].toUpperCase(), x, cy, 13, 24, '#fffdf4');
        } else {
          tile(x - 18, cy - 12, 36, 24, shaded, 2);
          label(value, x, cy + 1, 18, slot - 8);
        }
      });
    });
  } else if (item.maps?.length) {
    item.maps.forEach((map, i) => {
      const x = 43 + (i % 2) * 190;
      const y = 135 + Math.floor(i / 2) * 132;
      label('MAP ' + (i + 1), x + 69, y - 16, 18, 130);
      tile(x - 6, y - 5, 150, 112, '#eff0df', 1.7);
      mazeWalls(map).forEach(([x1, y1, x2, y2]) =>
        line(x + x1 * 23, y + y1 * 20, x + x2 * 23, y + y2 * 20, 3),
      );
    });
  } else if (kind === 'M33') {
    item.text.split('\n').forEach((row, index, rows) => {
      const [order, checks] = row.split(': ');
      const top = 110 + index * (416 / rows.length);
      tile(26, top, 388, 400 / rows.length, shaded);
      order
        .split(' ')
        .forEach((color, i) =>
          lamp(77 + i * 94, top + 18, 10, colors[color] ?? shaded),
        );
      (checks ?? '')
        .split(' ')
        .forEach((predicate, i) =>
          label(predicate, 77 + i * 94, top + 45, 16, 87),
        );
    });
  } else if (kind === 'M41') {
    const symbols = item.text.split('\n').map((row) => row.split(': '));
    symbols.forEach(([digit, beats], index) => {
      const y = 111 + index * 42.5;
      tile(36, y - 13, 47, 33, '#e2e8d8');
      label(digit, 59, y + 3, 23, 39);
      Array.from(beats ?? '').forEach((beat, i) => {
        const x = 127 + i * 57;
        if (beat === '-') line(x - 13, y + 3, x + 13, y + 3, 7);
        else if (beat === '.') circle(x, y + 3, 5.5, ink);
      });
    });
  } else if (kind === 'M30' || kind === 'M36') {
    item.text.split('\n').forEach((row, index) => {
      const [color, value] = row.split(/\s*(?:→|:)\s*/);
      const y = 147 + index * 99;
      tile(34, y - 31, 372, 78, shaded);
      lamp(83, y + 1, 20, colors[color] ?? shaded);
      if (kind === 'M30') {
        line(224, y - 16, 224, y + 26, 7, accent);
        arrow(348, y + 8, value, 19);
        circle(224, value === 'up' ? y - 16 : y + 26, 11, paper);
      } else {
        label(value, 237, y + 7, 37, 98);
        label(value === '0' ? 'LEAVE' : 'TAPS', 327, y + 8, 18, 91);
      }
    });
  } else if (kind === 'M45') {
    tile(62, 132, 316, 305, shaded, 4);
    for (let i = 0; i < 9; i++) {
      const x = 118 + (i % 3) * 102;
      const y = 184 + Math.floor(i / 3) * 101;
      circle(x, y, 31, '#d7e3ca');
      label(String(i + 1), x, y + 2, 24, 40);
    }
    label('READ LEFT TO RIGHT', 220, 496, 23, 370);
  } else if (kind === 'M43') {
    tile(64, 130, 312, 342, shaded, 4);
    line(188, 177, 188, 399, 15, accent);
    circle(188, 202, 25, '#c4d0b5');
    circle(188, 367, 20, paper);
    arrow(279, 285, 'down', 64);
    label('RESET THE HANDLE', 220, 511, 23, 370);
  } else if (kind === 'M44' || kind === 'M46') {
    tile(40, 142, 360, 186, shaded, 4);
    gauge(126, 285, 65, kind === 'M44' ? 1.81 * Math.PI : 1.18 * Math.PI);
    gauge(315, 285, 65, 1.48 * Math.PI);
    arrow(220, 244, 'right', 16);
    if (kind === 'M44') {
      circle(220, 424, 45, '#d7e3ca');
      label('TAP', 220, 424, 21, 74);
    } else {
      for (const side of [-1, 1]) {
        circle(220 + side * 88, 424, 39, '#d7e3ca');
        arrow(220 + side * 88, 424, side < 0 ? 'left' : 'right', 15);
      }
    }
    label(
      kind === 'M44' ? 'LOWER THE NEEDLE' : 'CORRECT TOWARD CENTER',
      220,
      509,
      22,
      380,
    );
  } else {
    wrap(item.text, 34, 125, 28, 370, 398);
  }
  ctx.restore();
}
