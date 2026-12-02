import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import type { SceneButton, SceneText } from './station-face';

const ink = '#203038';
const ivory = '#fff0d5';
const gold = '#f6c95b';

function lines(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const result: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const joined = line ? line + ' ' + word : word;
    if (line && ctx.measureText(joined).width > width) {
      result.push(line);
      line = word;
    } else {
      line = joined;
    }
  }
  result.push(line);
  return result;
}

function texture(width: number, depth: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * 240);
  canvas.height = Math.ceil(depth * 240);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas text is unavailable');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return { ctx, map, w: canvas.width, h: canvas.height };
}

function plane(map: THREE.CanvasTexture, width: number, depth: number) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export function worldText(item: SceneText) {
  const { width, depth, text, heading, style, active } = item;
  const { ctx, map, w, h } = texture(width, depth);
  ctx.textBaseline = 'middle';
  if (style === 'paper') {
    ctx.fillStyle = '#f6e3be';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#bd956c';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#82442c';
    ctx.font = 'bold 48px Georgia, serif';
    ctx.fillText(heading ?? '', 27, 49);
    ctx.fillRect(27, 86, w - 54, 3);
    let size = 38;
    ctx.font = size + 'px Georgia, serif';
    let copy = lines(ctx, text, w - 54);
    while (size > 24 && copy.length * size * 1.27 > h - 109) {
      size -= 2;
      ctx.font = size + 'px Georgia, serif';
      copy = lines(ctx, text, w - 54);
    }
    ctx.fillStyle = '#36271d';
    copy.forEach((line, index) =>
      ctx.fillText(line, 27, 111 + size * (index * 1.27 + 0.5), w - 54),
    );
  } else {
    if (style === 'indicator') {
      ctx.fillStyle = active ? gold : '#17343b';
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 9);
      ctx.fill();
    }
    ctx.fillStyle = active ? ink : style === 'title' ? gold : ivory;
    ctx.font =
      '700 ' +
      Math.min(style === 'title' ? 51 : 39, h * 0.73) +
      'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, w / 2, h / 2, w - 12);
  }
  const mesh = plane(map, width, depth);
  mesh.position.set(item.x, style === 'paper' ? 0.127 : 0.037, item.z);
  return mesh;
}

export function worldButton(button: SceneButton, bookCover: boolean) {
  const { width, depth, x, z, label } = button;
  const { ctx, map, w, h } = texture(width, depth);
  const thickness = bookCover ? 0.16 : 0.092;
  const color = bookCover ? 0xaa4d3e : button.control ? 0x7f9897 : 0x3d6b68;
  const base = new THREE.Mesh(
    new RoundedBoxGeometry(width, thickness, depth, 2, 0.035),
    new THREE.MeshStandardMaterial({ color, roughness: 0.76 }),
  );
  base.position.set(x, thickness / 2 + 0.033, z);
  const face = plane(map, width - 0.023, depth - 0.017);
  face.position.y = thickness / 2 + 0.002;
  base.add(face);
  const y = base.position.y;
  let appearance = -1;
  const update = (focused: boolean, pressed: boolean) => {
    const next = Number(focused) + 2 * Number(pressed);
    if (appearance === next) return;
    appearance = next;
    const disabled = button.disabled;
    const selected = button.selected;
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    ctx.roundRect(2, 2, w - 4, h - 4, 11);
    ctx.fillStyle = bookCover
      ? '#a24a3c'
      : disabled
        ? '#475b5b'
        : pressed
          ? '#f7e4a4'
          : selected
            ? gold
            : button.control
              ? '#c8d4cc'
              : '#235653';
    ctx.fill();
    ctx.strokeStyle = focused ? ivory : selected ? '#a9782a' : '#779990';
    ctx.lineWidth = focused ? 9 : 3;
    ctx.stroke();
    const size = Math.min(47, h * 0.51, label.length > 6 ? w / 4.4 : w * 0.52);
    ctx.font = 'bold ' + size + 'px system-ui, sans-serif';
    const wrapped = lines(ctx, label, w - 20);
    ctx.fillStyle = disabled
      ? '#e0ebdf'
      : selected || pressed || button.control
        ? ink
        : ivory;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    wrapped.forEach((line, i) =>
      ctx.fillText(
        line,
        w / 2,
        h / 2 + (i - (wrapped.length - 1) / 2) * size * 0.98,
        w - 20,
      ),
    );
    map.needsUpdate = true;
    base.position.y = y - (pressed ? 0.035 : 0);
  };
  update(false, false);
  return { base, update };
}

export function disposeSurface(root: THREE.Object3D) {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const material = object.material as THREE.MeshBasicMaterial;
    material.map?.dispose();
    material.dispose();
  });
  root.clear();
}
