import * as THREE from 'three';

export function cabinWindow() {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const { width, height } = canvas;
  const horizon = 192;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#3975a1');
  sky.addColorStop(0.58, '#88c8d3');
  sky.addColorStop(1, '#ffd8aa');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon);

  const glow = ctx.createRadialGradient(529, 153, 7, 529, 153, 94);
  glow.addColorStop(0, '#fff3ce');
  glow.addColorStop(1, '#fff3ce00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, horizon);

  const polygon = (fill: string, points: [number, number][]) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  };
  polygon('#7297a4', [
    [0, 165],
    [91, 128],
    [169, 165],
    [258, 143],
    [353, 189],
    [768, 192],
    [0, 192],
  ]);
  polygon('#537e91', [
    [447, 192],
    [563, 181],
    [640, 147],
    [701, 173],
    [768, 151],
    [768, 195],
  ]);
  polygon('#345868', [
    [0, 143],
    [52, 155],
    [96, 195],
    [0, 211],
  ]);

  const sea = ctx.createLinearGradient(0, horizon, 0, height);
  sea.addColorStop(0, '#82aeb4');
  sea.addColorStop(1, '#24566f');
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon, width, height - horizon);
  for (let i = 0; i < 28; i++) {
    const x = (i * 151 + 17) % width;
    const y = horizon + 5 + ((i * 37) % 121);
    ctx.fillStyle = i % 3 ? '#c4e4d17a' : '#fff0ba80';
    ctx.fillRect(x, y, 8 + ((i * 29) % 71), y > 267 ? 2 : 1);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map, toneMapped: false });
}
