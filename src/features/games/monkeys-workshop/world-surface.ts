import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { drawCablePage } from './cable-art';
import { drawModulePage } from './module-art';
import { mazeWalls } from './shared';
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

function texture(width: number, depth: number, resolution = 240) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * resolution);
  canvas.height = Math.ceil(depth * resolution);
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

export function silhouetteMaterial() {
  return new THREE.MeshBasicMaterial({
    color: 0x000000,
    toneMapped: false,
    // Let coplanar contours win the depth test while keeping objects opaque.
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
}

export function outline(geometry: THREE.BufferGeometry, color: number) {
  return new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry, 17),
    new THREE.LineBasicMaterial({ color, toneMapped: false }),
  );
}

const ruleInk = '#273540';
const pencil = '#53636a';
const digitDots = [
  [2, 4, 5],
  [1],
  [1, 2],
  [1, 4],
  [1, 4, 5],
  [1, 5],
  [1, 2, 4],
  [1, 2, 4, 5],
  [1, 2, 5],
  [2, 4],
];
export type Palette = 'standard' | 'red-green' | 'blue-yellow';
const palettes: Record<Palette, Readonly<Record<string, string>>> = {
  standard: {
    red: '#c84642',
    green: '#438756',
    yellow: '#cf9729',
    blue: '#3578ac',
  },
  'red-green': {
    red: '#cd6045',
    green: '#7ac5af',
    yellow: '#eac963',
    blue: '#364f9c',
  },
  'blue-yellow': {
    red: '#b93a59',
    green: '#55b1bc',
    yellow: '#c47743',
    blue: '#55449b',
  },
};

function drawSchematic(
  ctx: CanvasRenderingContext2D,
  item: SceneText,
  w: number,
  y: number,
  height: number,
) {
  const width = w - 48;
  ctx.strokeStyle = pencil;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(24, y, width, height, 12);
  ctx.fillStyle = '#dbddd1';
  ctx.fill();
  ctx.stroke();
  const scale = Math.min(width / 2.6, height / 1.6);
  for (const { shape, vertical, x, z, radius } of item.diagramDetents ?? []) {
    const cx = w / 2 + x * scale;
    const cy = y + height / 2 + z * scale;
    const travel = radius * scale;
    ctx.beginPath();
    if (shape === 'slider') {
      const sx = vertical ? 4 : travel;
      const sz = vertical ? travel : 4;
      ctx.roundRect(cx - sx, cy - sz, sx * 2, sz * 2, 4);
      ctx.moveTo(cx + 6, cy);
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    } else {
      ctx.arc(cx, cy, travel, 0, Math.PI * 2);
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - travel * 0.74);
    }
    ctx.fillStyle = shape === 'slider' ? '#afc1a9' : '#b4baa9';
    ctx.fill();
    ctx.stroke();
  }
  for (const part of item.diagram ?? []) {
    const x = w / 2 + part.x * scale;
    const z = y + height / 2 + part.z * scale;
    const span = part.width * scale;
    const depth = part.depth * scale;
    ctx.beginPath();
    if (['pad', 'detent', 'slot', 'token', 'confirm'].includes(part.shape)) {
      ctx.ellipse(x, z, span / 2, depth / 2, 0, 0, Math.PI * 2);
    } else {
      ctx.roundRect(x - span / 2, z - depth / 2, span, depth, 2);
    }
    ctx.fillStyle = part.shape === 'piano' ? '#faf8ee' : '#f2ecda';
    ctx.fill();
    ctx.stroke();
    if (w >= 440 && part.label && part.label.length <= 3) {
      ctx.fillStyle = ruleInk;
      ctx.textAlign = 'center';
      ctx.font = '800 ' + Math.min(19, depth * 0.56) + 'px system-ui';
      ctx.fillText(part.label, x, z + depth * 0.14, span - 3);
    }
  }
}

export function worldText(
  item: SceneText,
  monochrome = false,
  palette: Palette = 'standard',
) {
  const { width, depth, text, heading, style, active } = item;
  const inkSwatches = palettes[palette] ?? palettes.standard;
  if (item.mazeDisplay) {
    const { columns, marker, destination } = item.mazeDisplay;
    const housing = new THREE.Mesh(
      new RoundedBoxGeometry(width, 0.061, depth, 2, 0.022),
      monochrome
        ? silhouetteMaterial()
        : new THREE.MeshStandardMaterial({ color: 0x455954 }),
    );
    housing.position.set(item.x, 0.052, item.z);
    if (monochrome) {
      housing.add(outline(housing.geometry, 0xa4a4a4));
    } else if (marker !== undefined && destination !== undefined) {
      const { ctx, map, w, h } = texture(width - 0.028, depth - 0.022, 640);
      const inset = 4;
      const cellWidth = (w - 2 * inset) / columns;
      const cellHeight = (h - 2 * inset) / columns;
      const displayCell = (index: number) =>
        [
          inset + ((index % columns) + 0.5) * cellWidth,
          inset + (Math.floor(index / columns) + 0.5) * cellHeight,
        ] as const;
      ctx.fillStyle = '#c6d4a9';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = ruleInk;
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      for (let i = 0; i <= columns; i++) {
        ctx.moveTo(inset + i * cellWidth, inset);
        ctx.lineTo(inset + i * cellWidth, h - inset);
        ctx.moveTo(inset, inset + i * cellHeight);
        ctx.lineTo(w - inset, inset + i * cellHeight);
      }
      ctx.stroke();
      const [gx, gy] = displayCell(destination);
      ctx.strokeStyle = '#9b4936';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(
        gx - cellWidth * 0.26,
        gy - cellHeight * 0.28,
        cellWidth * 0.52,
        cellHeight * 0.56,
      );
      const [px, py] = displayCell(marker);
      ctx.fillStyle = ruleInk;
      ctx.beginPath();
      ctx.arc(px, py, cellHeight * 0.19, 0, 2 * Math.PI);
      ctx.fill();
      const display = plane(map, width - 0.028, depth - 0.022);
      display.position.y = 0.032;
      housing.add(display);
    }
    return housing;
  }
  if (item.gauge) {
    const group = new THREE.Group();
    group.position.set(item.x, 0, item.z);
    const housing = new THREE.Mesh(
      new RoundedBoxGeometry(width, 0.095, depth, 2, 0.031),
      monochrome
        ? silhouetteMaterial()
        : new THREE.MeshStandardMaterial({ color: 0x455954 }),
    );
    housing.position.y = 0.067;
    group.add(housing);
    if (monochrome) {
      housing.add(outline(housing.geometry, 0x999999));
    } else if (item.gauge.value !== undefined) {
      const { ctx, map, w, h } = texture(width - 0.078, depth - 0.055, 360);
      const y = h - 12;
      const radius = Math.min(w * 0.42, y - 8);
      const x = w * 0.38;
      ctx.fillStyle = '#ede6c9';
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 12);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = ruleInk;
      for (let i = 0; i <= 8; i++) {
        const angle = Math.PI * (1 + i / 8);
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
        ctx.lineTo(
          x + Math.cos(angle) * (radius - 7),
          y + Math.sin(angle) * (radius - 7),
        );
        ctx.stroke();
      }
      ctx.strokeStyle = '#bc5140';
      ctx.lineWidth = 4;
      for (const angle of item.gauge.balance ? [1.05, 1.95] : [1.95]) {
        ctx.beginPath();
        ctx.arc(
          x,
          y,
          radius + 3,
          (angle - 0.04) * Math.PI,
          (angle + 0.04) * Math.PI,
        );
        ctx.stroke();
      }
      const angle = Math.PI * (1.5 + item.gauge.value * 0.45);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(
        x + Math.cos(angle) * radius * 0.87,
        y + Math.sin(angle) * radius * 0.87,
      );
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, 2 * Math.PI);
      ctx.fillStyle = '#455954';
      ctx.fill();
      ctx.font = '800 ' + h * 0.25 + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, w * 0.77, h * 0.53, w * 0.39);
      const dial = plane(map, width - 0.078, depth - 0.055);
      dial.position.y = 0.116;
      group.add(dial);
    }
    return group;
  }
  if (monochrome && style !== 'lamp') {
    const relief = new THREE.Group();
    if (style === 'tactile') {
      const digits = text.match(/\d/g) ?? [];
      relief.position.set(item.x, 0.068, item.z + 0.04);
      digits.forEach((digit, index) => {
        for (const dot of digitDots[Number(digit)]) {
          const bump = new THREE.Mesh(
            new THREE.SphereGeometry(0.017, 10, 6),
            silhouetteMaterial(),
          );
          bump.position.set(
            (index - (digits.length - 1) / 2) * 0.18 +
              (dot > 3 ? 0.034 : -0.034),
            0,
            (((dot - 1) % 3) - 1) * 0.045,
          );
          bump.add(outline(bump.geometry, 0xd4d4d4));
          relief.add(bump);
        }
      });
    }
    return relief;
  }
  if (style === 'lamp') {
    const mount = new THREE.Group();
    mount.position.set(item.x, 0.05, item.z);
    const color = item.tint && inkSwatches[item.tint];
    const socket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.138, 0.157, 0.068, 16),
      monochrome
        ? silhouetteMaterial()
        : new THREE.MeshStandardMaterial({ color: 0x262c29 }),
    );
    mount.add(socket);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.103, 16, 9, 0, Math.PI * 2, 0, Math.PI / 2),
      monochrome
        ? silhouetteMaterial()
        : new THREE.MeshStandardMaterial({
            color: color || '#59605a',
            emissive: color || '#000000',
            emissiveIntensity: color ? 0.4 : 0,
            roughness: 0.25,
          }),
    );
    dome.position.y = 0.031;
    mount.add(dome);
    if (monochrome) {
      socket.add(outline(socket.geometry, 0x7c7c7c));
      dome.add(outline(dome.geometry, 0x858585));
    }
    return mount;
  }
  const illustratedPage =
    style === 'paper' &&
    item.diagramKind &&
    Number(item.diagramKind.slice(1)) >= 28;
  const { ctx, map, w, h } = texture(width, depth, illustratedPage ? 740 : 240);
  ctx.textBaseline = 'middle';
  if (illustratedPage && item.diagramKind === 'M28') {
    drawCablePage(ctx, w, h, item, inkSwatches);
  } else if (illustratedPage) {
    drawModulePage(ctx, w, h, item, inkSwatches);
  } else if (style === 'paper') {
    ctx.fillStyle = '#fcf9ec';
    ctx.strokeStyle = '#a6c0be';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(2, 2, w - 4, h - 4, 12);
    ctx.fill();
    ctx.stroke();
    const hasDiagram = item.diagram?.length || item.diagramDetents?.length;
    if (heading) {
      ctx.textAlign = 'center';
      ctx.fillStyle = ruleInk;
      ctx.font = '900 24px "Trebuchet MS", sans-serif';
      const title = lines(ctx, heading, w - 38);
      title.forEach((line, index) =>
        ctx.fillText(line, w / 2, 35 + index * 25, w - 38),
      );
      const diagramTop = 42 + title.length * 25;
      const diagramHeight = text.length > 220 ? 68 : 95;
      if (hasDiagram) drawSchematic(ctx, item, w, diagramTop, diagramHeight);
      const bodyTop = diagramTop + (hasDiagram ? diagramHeight + 13 : 4);

      const wrap = () =>
        text.split('\n').flatMap((paragraph) => lines(ctx, paragraph, w - 42));
      let size = 23;
      ctx.textAlign = 'left';
      ctx.font = '700 ' + size + 'px "Trebuchet MS", sans-serif';
      let copy = wrap();
      while (size > 11 && copy.length * size * 1.2 > h - bodyTop - 18) {
        size -= 1;
        ctx.font = '700 ' + size + 'px "Trebuchet MS", sans-serif';
        copy = wrap();
      }
      ctx.fillStyle = ruleInk;
      copy.forEach((line, index) =>
        ctx.fillText(line, 21, bodyTop + size * (index * 1.2 + 0.5), w - 42),
      );
    }
    if (item.table) {
      const { headers, rows } = item.table;
      const rowHeight = Math.min(34, (h - 50) / (rows.length + 1));
      const top = (h - rowHeight * (rows.length + 1)) / 2;
      const labelWidth = (w - 32) * 0.21;
      const cellWidth = (w - 32 - labelWidth) / (headers.length - 1);
      ctx.textAlign = 'center';
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#78939a';
      [headers, ...rows].forEach((row, rowIndex) => {
        const y = top + rowIndex * rowHeight;
        ctx.font =
          (rowIndex ? '600 ' : '900 ') + '15px "Trebuchet MS", sans-serif';
        row.forEach((cell, column) => {
          const x = column ? 16 + labelWidth + (column - 1) * cellWidth : 16;
          const width = column ? cellWidth : labelWidth;
          ctx.strokeRect(x, y, width, rowHeight);
          const tint = inkSwatches[cell.toLowerCase()];
          ctx.fillStyle = ruleInk;
          if (tint) {
            ctx.beginPath();
            ctx.arc(x + width / 2, y + rowHeight / 2 - 6, 3.5, 0, Math.PI * 2);
            ctx.fillStyle = tint;
            ctx.fill();
            ctx.fillStyle = ruleInk;
          }
          ctx.fillText(
            cell,
            x + width / 2,
            y + rowHeight / 2 + (tint ? 6 : 0),
            width - 6,
          );
        });
      });
    }
    if (!heading && hasDiagram) {
      drawSchematic(ctx, item, w, h / 3, h / 3);
    }
    if (item.maps?.length) {
      const unit = Math.min((w - 48) / 14, (h - 75) / 18);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#526153';
      ctx.fillStyle = '#36271d';
      ctx.font = 'bold 13px Georgia, serif';
      item.maps.forEach((map, index) => {
        const x = w / 2 + (index % 2 ? unit : -7 * unit);
        const y = 44 + Math.floor(index / 2) * unit * 6.2;
        ctx.textAlign = 'center';
        ctx.fillText('Map ' + (index + 1), x + 3 * unit, y - 10);
        ctx.beginPath();
        for (const [x1, y1, x2, y2] of mazeWalls(map)) {
          ctx.moveTo(x + x1 * unit, y + y1 * unit);
          ctx.lineTo(x + x2 * unit, y + y2 * unit);
        }
        ctx.stroke();
      });
    }
  } else if (style === 'timer') {
    const [time, hp] = text.split(' · ');
    ctx.fillStyle = '#132b1d';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, h * 0.07);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#a2f48b';
    ctx.font = '900 ' + h * 0.65 + 'px ui-monospace, monospace';
    ctx.fillText(time, w / 2, h * 0.45, w - 22);
    if (hp) {
      ctx.font = '800 ' + h * 0.17 + 'px ui-monospace, monospace';
      ctx.fillText(hp, w / 2, h * 0.84);
    }
  } else {
    if (style === 'indicator') {
      ctx.fillStyle = monochrome ? '#000000' : active ? gold : '#17343b';
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 9);
      ctx.fill();
      if (monochrome) {
        ctx.strokeStyle = active ? '#ffffff' : '#969696';
        ctx.lineWidth = active ? 5 : 2;
        ctx.stroke();
      }
    }
    ctx.fillStyle = monochrome
      ? '#eeeeee'
      : item.tint && inkSwatches[item.tint]
        ? inkSwatches[item.tint]
        : active
          ? ink
          : style === 'title'
            ? gold
            : ivory;
    let size = Math.min(style === 'title' ? 47 : 36, h * 0.67);
    ctx.font = '700 ' + size + 'px system-ui, sans-serif';
    let copy = lines(ctx, text, w - 12);
    while (size > 13 && copy.length * size * 1.09 > h - 4) {
      size -= 1;
      ctx.font = '700 ' + size + 'px system-ui, sans-serif';
      copy = lines(ctx, text, w - 12);
    }
    ctx.textAlign = 'center';
    copy.forEach((line, index) =>
      ctx.fillText(
        line,
        w / 2,
        h / 2 + (index - (copy.length - 1) / 2) * size * 1.09,
        w - 12,
      ),
    );
  }
  const mesh = plane(map, width, depth);
  mesh.position.set(item.x, style === 'paper' ? 0.111 : 0.032, item.z);
  return mesh;
}

export function worldButton(
  button: SceneButton,
  previous?: SceneButton,
  monochrome = false,
  palette: Palette = 'standard',
) {
  const { width, depth, x, z, label, shape } = button;
  const wireColor = button.tint
    ? (palettes[palette] ?? palettes.standard)[button.tint]
    : undefined;
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  const actuator = new THREE.Group();
  root.add(actuator);
  const material = (color: number) =>
    monochrome
      ? silhouetteMaterial()
      : new THREE.MeshStandardMaterial({ color, roughness: 0.76 });
  const edge = (mesh: THREE.Mesh) => {
    if (monochrome) mesh.add(outline(mesh.geometry, 0x9a9a9a));
  };
  const block = (
    parent: THREE.Object3D,
    color: number,
    w: number,
    h: number,
    d: number,
    y: number,
  ) => {
    const mesh = new THREE.Mesh(
      new RoundedBoxGeometry(w, h, d, 2, Math.min(h * 0.32, 0.035)),
      material(color),
    );
    parent.add(mesh);
    mesh.position.y = y;
    edge(mesh);
    return mesh;
  };
  const cylinder = (
    parent: THREE.Object3D,
    color: number,
    radius: number,
    height: number,
    y: number,
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, height, 20),
      material(color),
    );
    mesh.position.y = y;
    parent.add(mesh);
    edge(mesh);
    return mesh;
  };
  const print = (
    parent: THREE.Object3D,
    word: string,
    w: number,
    d: number,
    y: number,
    fill = '#ffe4ab',
    frame?: string,
  ) => {
    if (monochrome) return new THREE.Object3D();
    const { ctx, map, w: tw, h: th } = texture(w, d);
    if (frame) {
      ctx.strokeStyle = frame;
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, tw - 12, th - 12);
    }
    ctx.fillStyle = monochrome ? '#f1f1f1' : fill;
    ctx.font =
      '700 ' + Math.min(th * 0.63, word.length > 3 ? 30 : 46) + 'px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(word, tw / 2, th / 2, tw - 5);
    const mesh = plane(map, w, d);
    parent.add(mesh);
    mesh.position.y = y;
    return mesh;
  };
  const hit = (w: number, h: number, d: number, y: number) => {
    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    proxy.position.y = y;
    root.add(proxy);
    return proxy;
  };

  let target: THREE.Mesh;
  const on = Boolean(button.selected);
  const dark = 0x25363a;
  const brass = 0xbe8849;
  const pale = 0xaac3b3;
  const rust = 0xa33c2c;
  switch (shape) {
    case 'cover': {
      target = block(actuator, 0x285062, width, 0.095, depth, 0.08);
      block(actuator, 0xd3ad73, width - 0.055, 0.05, depth - 0.036, 0.026);
      const title = print(
        actuator,
        'FIELD MANUAL',
        width - 0.09,
        0.26,
        0.129,
        '#f7cb83',
      );
      title.position.z = -0.22;
      print(actuator, 'THREE MONKEYS', width - 0.1, 0.15, 0.129);
      const seal = cylinder(actuator, brass, 0.11, 0.015, 0.134);
      seal.position.z = 0.34;
      const footer = print(actuator, 'WORKSHOP', 0.64, 0.13, 0.13);
      footer.position.z = 0.56;
      break;
    }
    case 'edge': {
      const edge = print(
        root,
        x < 0 ? '‹' : '›',
        0.08,
        0.145,
        0.119,
        '#82442c',
      );
      edge.position.x = x < 0 ? -0.025 : 0.025;
      edge.visible = !button.disabled;
      target = hit(width, 0.03, depth, 0.112);
      break;
    }
    case 'latch':
      target = block(actuator, brass, width, 0.05, depth, 0.043);
      print(actuator, 'Close', width, depth - 0.015, 0.07, '#261e19');
      break;
    case 'glass': {
      target = cylinder(root, brass, 0.087, 0.025, 0.031);
      cylinder(root, 0x1c4249, 0.067, 0.016, 0.048);
      print(root, '+', 0.125, 0.12, 0.059);
      const grip = block(root, dark, 0.06, 0.036, 0.11, 0.038);
      grip.position.set(0.089, 0.038, 0.083);
      grip.rotation.y = 0.75;
      break;
    }
    case 'detent': {
      target = hit(width, 0.037, depth, 0.046);
      print(root, label, 0.12, 0.095, 0.075, on ? '#fff0d5' : '#bbc7ab');
      break;
    }
    case 'switch': {
      block(root, dark, width, 0.052, depth, 0.026);
      cylinder(root, on ? 0x8ce3a8 : 0xc4a071, 0.037, 0.017, 0.06).position.z =
        -depth * 0.34;
      const lever = block(actuator, brass, 0.065, 0.125, 0.066, 0.083);
      const knob = block(actuator, on ? pale : rust, 0.12, 0.058, 0.088, 0.156);
      actuator.rotation.x =
        previous?.selected === undefined
          ? on
            ? -0.62
            : 0.62
          : previous.selected
            ? -0.62
            : 0.62;
      target = hit(width, 0.17, depth, 0.09);
      target.userData.contact = knob;
      const numeral = print(root, label, 0.083, 0.077, 0.055);
      numeral.position.z = depth * 0.5 + 0.054;
      lever.rotation.y = Math.PI / 4;
      break;
    }
    case 'cable': {
      for (const end of [-1, 1]) {
        const jack = cylinder(root, dark, width * 0.32, 0.051, 0.031);
        jack.position.z = end * depth * 0.43;
      }
      const span = depth * 0.43;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.058, -span),
        new THREE.Vector3(width * 0.15, 0.117, -span / 2),
        new THREE.Vector3(0, 0.14, 0),
        new THREE.Vector3(-width * 0.15, 0.117, span / 2),
        new THREE.Vector3(0, 0.058, span),
      ]);
      const ranges = on
        ? [
            [0, 0.38],
            [0.62, 1],
          ]
        : [[0, 1]];
      for (const [start, end] of ranges) {
        const points = Array.from({ length: 13 }, (_, index) =>
          curve.getPoint(start + ((end - start) * index) / 12),
        );
        const wire = new THREE.Mesh(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3(points),
            12,
            0.026,
            8,
          ),
          material(
            wireColor ? Number.parseInt(wireColor.slice(1), 16) : 0x52a595,
          ),
        );
        actuator.add(wire);
        edge(wire);
      }
      const numeral = print(root, label, width * 0.6, 0.09, 0.038);
      numeral.position.z = span + 0.075;
      target = hit(width, 0.14, depth, 0.092);
      break;
    }
    case 'piano': {
      block(root, dark, width + 0.017, 0.036, depth + 0.024, 0.02);
      target = block(actuator, 0xf8e6bc, width, 0.052, depth, 0.06);
      const note = print(
        actuator,
        label,
        width - 0.035,
        0.085,
        0.088,
        '#263a40',
      );
      note.position.z = depth * 0.32;
      break;
    }
    case 'counter': {
      block(root, dark, width + 0.014, 0.038, depth + 0.014, 0.022);
      target = block(actuator, brass, width, 0.055, depth, 0.06);
      print(actuator, label, width * 0.55, depth * 0.66, 0.089, '#25363a');
      break;
    }
    case 'wheel': {
      const radius = width * 0.44;
      cylinder(root, dark, radius + 0.035, 0.053, 0.038);
      target = cylinder(actuator, brass, radius, 0.077, 0.07);
      const pointer = block(actuator, dark, 0.04, 0.02, 0.22, 0.119);
      pointer.position.z = -0.085;
      actuator.rotation.y = -(button.control?.value ?? 0) * ((2 * Math.PI) / 5);
      break;
    }
    case 'ribbon': {
      for (const end of [-1, 1]) {
        const clamp = block(root, dark, width, 0.063, 0.1, 0.031);
        clamp.position.z = end * depth * 0.42;
      }
      const ribbon = new THREE.Group();
      actuator.add(ribbon);
      for (let segment = 0; segment < 7; segment++) {
        const t = segment / 6;
        const strip = block(
          ribbon,
          on ? 0xb6b296 : 0xd3aa72,
          width * 0.43,
          0.026,
          depth / 6,
          0.08 + Math.sin(Math.PI * t) * 0.038,
        );
        strip.position.z = (t - 0.5) * depth * 0.75;
        strip.rotation.x = Math.cos(t * Math.PI) * 0.26;
      }
      print(actuator, label, width * 0.41, 0.12, 0.132, '#283b38');
      target = hit(width, 0.09, depth, 0.084);
      break;
    }
    case 'nameplate':
      if (!monochrome)
        block(actuator, on ? 0x5e6444 : 0x1d3439, width, 0.04, depth, 0.043);
      target = hit(width, 0.07, depth, 0.053);
      print(
        actuator,
        label,
        width - 0.045,
        depth - 0.01,
        0.068,
        on ? '#ffedb8' : '#d9d8b8',
      );
      break;
    case 'slot':
    case 'token':
    case 'pad':
    case 'confirm': {
      const radius = Math.min(width, depth) * 0.47;
      const cap =
        shape === 'slot'
          ? dark
          : shape === 'confirm'
            ? 0xd66e40
            : on
              ? brass
              : pale;
      cylinder(root, dark, radius + 0.014, 0.031, 0.019);
      target = cylinder(
        actuator,
        cap,
        radius,
        shape === 'slot' ? 0.011 : 0.052,
        0.053,
      );
      print(
        actuator,
        shape === 'confirm' ? '↵' : label,
        radius * 1.76,
        radius * 1.56,
        shape === 'slot' ? 0.061 : 0.082,
        shape === 'slot' ? '#ffe4ab' : '#1f2b2c',
      );
      if (shape === 'confirm') {
        const stamp = print(root, 'CONFIRM', 0.35, 0.079, 0.021);
        stamp.position.z = 0.138;
      }
      break;
    }
    default: {
      block(root, dark, width + 0.018, 0.031, depth + 0.018, 0.019);
      const cap = shape === 'clear' ? 0x537166 : on ? brass : pale;
      target = block(actuator, cap, width, 0.057, depth, 0.053);
      print(
        actuator,
        label,
        width - 0.03,
        depth - 0.024,
        0.085,
        shape === 'clear' ? '#fff0d5' : '#1f2b2c',
      );
    }
  }

  const highlight = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(
        ([a, b]) =>
          new THREE.Vector3(
            (a * (width + 0.016)) / 2,
            0.12,
            (b * (depth + 0.016)) / 2,
          ),
      ),
    ),
    new THREE.LineBasicMaterial({
      color: monochrome ? 0xffffff : 0xffdf80,
      toneMapped: false,
    }),
  );
  highlight.visible = false;
  root.add(highlight);
  const update = (
    focused: boolean,
    pressed: number,
    ease: number,
    disabled = false,
  ) => {
    highlight.visible =
      (focused && !disabled) || (monochrome && on && shape !== 'nameplate');
    if (shape === 'switch') {
      const angle = on ? -0.62 : 0.62;
      actuator.rotation.x = THREE.MathUtils.lerp(
        actuator.rotation.x,
        angle,
        ease,
      );
    } else if (shape === 'block') {
      actuator.position.y = THREE.MathUtils.lerp(
        actuator.position.y,
        (on ? 0.085 : 0) - pressed * 0.026,
        ease,
      );
    } else if (!['cover', 'edge', 'detent', 'slot', 'glass'].includes(shape)) {
      actuator.position.y = -pressed * 0.027;
    }
  };
  return { root, target, update };
}

export function disposeSurface(root: THREE.Object3D) {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Line)) return;
    object.geometry.dispose();
    const material = object.material as THREE.MeshBasicMaterial;
    material.map?.dispose();
    material.dispose();
  });
  root.clear();
}
