import type { SceneText } from './station-face';

type Swatches = Readonly<Record<string, string>>;
const ink = '#232622';
const paper = '#faf8ee';

function shape(
  ctx: CanvasRenderingContext2D,
  color: string,
  draw: () => void,
  weight = 3,
) {
  ctx.beginPath();
  draw();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = weight;
  ctx.stroke();
}

function cable(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  height: number,
  weight: number,
) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(
    x + height * 0.39,
    y + height * 0.31,
    x - height * 0.28,
    y + height * 0.68,
    x,
    y + height,
  );
  ctx.strokeStyle = ink;
  ctx.lineWidth = weight + 4;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.stroke();
}

function bulb(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  radius: number,
) {
  shape(ctx, '#d3d1c5', () =>
    ctx.roundRect(
      x - radius * 0.47,
      y + radius * 0.42,
      radius * 0.94,
      radius * 0.93,
      radius * 0.16,
    ),
  );
  shape(ctx, color, () => {
    ctx.arc(x, y, radius, 0.31 * Math.PI, 0.69 * Math.PI, true);
    ctx.closePath();
  });
  ctx.fillStyle = '#fff9d6';
  ctx.beginPath();
  ctx.ellipse(
    x - radius * 0.33,
    y - radius * 0.34,
    radius * 0.19,
    radius * 0.32,
    0.72,
    0,
    2 * Math.PI,
  );
  ctx.fill();
}

function scissors(ctx: CanvasRenderingContext2D, x: number, y: number) {
  for (const side of [-1, 1]) {
    shape(
      ctx,
      '#e6e5db',
      () => {
        ctx.moveTo(x - 8, y + 8 * side);
        ctx.lineTo(x + 23, y - 21 * side);
        ctx.lineTo(x + 32, y - 25 * side);
        ctx.lineTo(x + 23, y - 10 * side);
        ctx.closePath();
      },
      2,
    );
    shape(
      ctx,
      paper,
      () => ctx.arc(x - 12, y + 12 * side, 8, 0, 2 * Math.PI),
      3,
    );
  }
}

export function drawCablePage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  item: SceneText,
  colors: Swatches,
) {
  // Canonical rules arrive in the Manual's role projection. The art only encodes those cells.
  ctx.save();
  ctx.scale(w / 440, h / 560);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  shape(ctx, paper, () => ctx.roundRect(2, 2, 436, 556, 14), 1.5);
  ctx.fillStyle = ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '950 42px "Arial Black", system-ui, sans-serif';
  ctx.fillText(item.table ? 'CUTTING GUIDE' : 'CABLE MODULE', 27, 48, 386);
  if (item.table) {
    const lamps = item.table.headers.slice(1);
    const cell = 326 / lamps.length;
    const rowHeight = 324 / item.table.rows.length;
    lamps.forEach((name, col) =>
      bulb(ctx, colors[name.toLowerCase()], 83 + cell * (col + 0.5), 132, 22),
    );
    item.table.rows.forEach(([count, ...targets], row) => {
      const top = 174 + row * rowHeight;
      const mid = top + rowHeight / 2;
      ctx.save();
      ctx.translate(42, mid);
      ctx.rotate(-Math.PI / 2);
      for (let i = 0; i < Number(count); i++) {
        cable(ctx, '#727770', (i - (Number(count) - 1) / 2) * 12, -22, 38, 4);
      }
      ctx.restore();
      targets.forEach((target, col) => {
        const x = 83 + col * cell;
        shape(
          ctx,
          '#f0ede1',
          () => ctx.roundRect(x + 3, top + 5, cell - 6, rowHeight - 10, 12),
          2.8,
        );
        scissors(ctx, x + cell * 0.49, mid - 24);
        ctx.save();
        ctx.translate(x + cell / 2, mid + 32);
        ctx.rotate(-Math.PI / 2);
        cable(
          ctx,
          colors[target.toLowerCase()],
          0,
          -cell * 0.31,
          cell * 0.62,
          9,
        );
        ctx.restore();
      });
    });
  } else {
    shape(ctx, '#b4b6ae', () => ctx.roundRect(49, 105, 342, 235, 24), 4);
    shape(ctx, '#e6e4d8', () => ctx.roundRect(62, 117, 316, 198, 17), 2.5);
    shape(ctx, '#9b9e94', () => ctx.roundRect(80, 139, 219, 26, 7), 2.5);
    shape(ctx, '#9b9e94', () => ctx.roundRect(80, 266, 219, 26, 7), 2.5);
    bulb(ctx, '#dddac4', 338, 215, 25);
    const count =
      item.diagram?.filter(({ shape }) => shape === 'cable').length ?? 4;
    for (let index = 0; index < count; index++) {
      const x = 96 + (index + 0.5) * (186 / count);
      for (const y of [152, 279])
        shape(ctx, '#646b65', () => ctx.arc(x, y, 10, 0, 2 * Math.PI), 2.5);
      cable(ctx, '#8c9189', x, 152, 127, 10);
    }
    ctx.fillStyle = ink;
    ctx.font = '800 29px system-ui, sans-serif';
    const sentences = item.text.split(/(?<=\.)\s+/);
    let y = 375;
    for (const sentence of sentences) {
      let line = '';
      for (const word of sentence.split(' ')) {
        const next = line ? line + ' ' + word : word;
        if (line && ctx.measureText(next).width > 384) {
          ctx.fillText(line, 28, y);
          y += 32;
          line = word;
        } else line = next;
      }
      ctx.fillText(line, 28, y);
      y += 36;
    }
  }
  ctx.restore();
}
