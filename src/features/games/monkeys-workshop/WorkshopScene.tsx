import { ChevronLeft, ChevronRight, Scan } from 'lucide-react';
import * as React from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import styles from './tools.module.css';

import type { Role } from '@/features/games/logic/monkeys-config';
import type { Operate } from '@/features/games/monkeys-workshop/PanelControls';
import type {
  Clue,
  Panel,
  Signal,
} from '@/features/games/monkeys-workshop/shared';

import { gestureWeight, handPose } from './gestures';

interface Props {
  role: Role;
  active: number;
  count: number;
  panel?: Panel;
  clue?: Clue;
  signals: Signal[];
  replayCount: number;
  interaction?: { action: string; index?: number; value?: number; seq: number };
  locked?: boolean;
  bookOpen?: boolean;
  toggleBook?: () => void;
  demo?: boolean;
  event?: { seq: number; module: number; type: string } | null;
  phase: string;
  talking: boolean;
  reduced: boolean;
  onUnavailable: () => void;
  focus: (index: number) => void;
  operate: Operate;
}

export default function WorkshopScene(props: Props) {
  const host = React.useRef<HTMLDivElement>(null);
  const pan = React.useRef(0);
  const live = React.useRef(props);
  React.useEffect(() => {
    live.current = props;
  }, [props]);

  React.useEffect(() => {
    const node = host.current;
    if (!node) return;
    const initial = live.current;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'low-power',
      });
    } catch {
      live.current.onUnavailable();
      return;
    }
    let quality = Math.min(window.devicePixelRatio, 1.25);
    renderer.setPixelRatio(quality);
    renderer.setClearColor(0x243e46);
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x243e46, 10, 22);
    const camera = new THREE.PerspectiveCamera(57, 1, 0.1, 35);
    scene.add(new THREE.HemisphereLight(0xffedcc, 0x435f74, 2.4));
    const key = new THREE.DirectionalLight(0xffd3a1, 2.1);
    key.position.set(-4, 7, 4);
    scene.add(key);
    const materials = new Map<number, THREE.MeshStandardMaterial>();
    const material = (color: number) => {
      let mat = materials.get(color);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({ color, roughness: 0.78 });
        materials.set(color, mat);
      }
      return mat;
    };
    const color = {
      wood: 0x9c623f,
      teal: 0x276f68,
      cream: 0xf3e7d1,
      gold: 0xf6c95b,
      dark: 0x202d34,
      red: 0xe36a58,
    };
    const round = new THREE.SphereGeometry(1, 18, 12);
    const geometries = new Set<THREE.BufferGeometry>([round]);
    const group = (parent: THREE.Object3D, x: number, y: number, z: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      parent.add(g);
      return g;
    };
    const ball = (
      parent: THREE.Object3D,
      tint: number,
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
    ) => {
      const mesh = new THREE.Mesh(round, material(tint));
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      parent.add(mesh);
      return mesh;
    };
    const box = (
      parent: THREE.Object3D,
      tint: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      track = true,
    ) => {
      const geometry = new RoundedBoxGeometry(
        w,
        h,
        d,
        2,
        Math.min(0.09, h / 3),
      );
      if (track) geometries.add(geometry);
      const mesh = new THREE.Mesh(geometry, material(tint));
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };
    const makeHand = (parent: THREE.Object3D, skin: number) => {
      const wrist = group(parent, 0, 0, 0);
      ball(wrist, skin, 0, 0, 0.075, 0.146, 0.096, 0.15);
      ball(wrist, 0xe8b887, 0, 0.055, 0.086, 0.112, 0.049, 0.108);
      const fingers = [-0.1, -0.036, 0.036, 0.1].map((x, index) => {
        const finger = group(wrist, x, 0, 0.17);
        const length = [0.125, 0.142, 0.126, 0.092][index];
        ball(finger, skin, 0, 0, length / 2, 0.033, 0.037, length / 2 + 0.026);
        return finger;
      });
      const thumb = group(wrist, -0.115, 0, 0.076);
      ball(thumb, skin, -0.048, 0, 0.035, 0.072, 0.043, 0.051).rotation.y =
        0.45;
      return { wrist, fingers, thumb };
    };

    box(scene, 0x35545c, 0, 0.7, -4.4, 16, 10, 0.25);
    for (let i = -6; i <= 6; i++)
      box(scene, 0x284850, i * 1.12, 1.1, -4.23, 0.055, 10, 0.09);
    box(scene, color.wood, 0, 1.03, -3.9, 9, 0.2, 0.63);
    box(scene, color.dark, -3.1, 1.8, -4, 2.15, 1.25, 0.2);
    box(scene, 0x78a8a6, -3.1, 1.8, -3.88, 1.87, 1, 0.12);
    box(scene, color.cream, -3.1, 1.8, -3.79, 0.055, 1, 0.08);
    box(scene, color.cream, -3.1, 1.8, -3.79, 1.87, 0.05, 0.08);
    for (let i = 0; i < 5; i++) {
      const bin = box(
        scene,
        i % 2 ? color.teal : color.gold,
        1.62 + i * 0.42,
        1.29,
        -3.8,
        0.36,
        0.37 + (i % 3) * 0.09,
        0.45,
      );
      bin.rotation.z = (i - 2) * 0.06;
    }
    box(scene, color.gold, 0, 3.3, -1.6, 2.6, 0.2, 0.74);
    box(scene, color.cream, 0, 3.17, -1.6, 2.45, 0.08, 0.65);
    box(scene, color.wood, 0, -0.21, 0, 8.4, 0.3, 4.7);
    for (let i = -3; i <= 3; i++)
      box(scene, 0x825439, 0, -0.059, i * 0.59, 8.1, 0.012, 0.021);
    box(scene, color.dark, 0, 0.01, 0.31, 4.62, 0.19, 2.66);
    box(
      scene,
      initial.role === 'blind' ? 0x4c575a : color.teal,
      0,
      0.1,
      0.29,
      4.53,
      0.2,
      2.54,
    );
    for (const x of [-2.1, 2.1])
      for (const z of [-0.79, 1.38])
        ball(scene, color.cream, x, 0.22, z, 0.06, 0.028, 0.06);
    // Bake stationary props into material batches. Keep interactive geometry separate.
    scene.updateMatrixWorld(true);
    const batches = new Map<
      string,
      { material: THREE.Material; parts: THREE.BufferGeometry[] }
    >();
    for (const child of [...scene.children]) {
      if (!(child instanceof THREE.Mesh)) continue;
      const material = child.material as THREE.Material;
      const key = material.uuid + ':' + Boolean(child.geometry.index);
      const batch = batches.get(key) ?? { material, parts: [] };
      batch.parts.push(child.geometry.clone().applyMatrix4(child.matrixWorld));
      batches.set(key, batch);
      scene.remove(child);
    }
    for (const batch of batches.values()) {
      const merged = mergeGeometries(batch.parts);
      batch.parts.forEach((part) => part.dispose());
      if (merged) {
        geometries.add(merged);
        scene.add(new THREE.Mesh(merged, batch.material));
      }
    }
    const book = group(scene, 0, 0.34, 0.68);
    box(book, color.red, 0, -0.02, 0, 1.66, 0.09, 1.13);
    box(book, color.cream, -0.39, 0.035, 0, 0.76, 0.07, 1.04);
    const rightPage = box(book, color.cream, 0.39, 0.035, 0, 0.76, 0.07, 1.04);
    for (let i = 0; i < 5; i++)
      for (const x of [-0.39, 0.39])
        box(book, 0xb4a187, x, 0.078, -0.29 + i * 0.12, 0.49, 0.007, 0.015);
    const cover = group(book, -0.81, 0.11, 0);
    const coverFace = box(cover, color.red, 0.83, 0, 0, 1.66, 0.09, 1.13);
    box(cover, color.gold, 0.83, 0.052, -0.04, 0.58, 0.015, 0.27);
    for (const z of [-0.34, 0, 0.34])
      box(book, color.dark, -0.8, 0.085, z, 0.08, 0.11, 0.08);
    const leaf = group(book, 0, 0.089, 0);
    box(leaf, color.cream, 0.39, 0, 0, 0.76, 0.012, 1.025);
    leaf.visible = false;
    book.visible = initial.role === 'mute';

    const stations: Role[] = ['blind', 'deaf', 'mute'];
    const avatars = stations
      .filter((role) => role !== initial.role)
      .map((role, i) => {
        const skin =
          role === 'deaf' ? 0x95573e : role === 'mute' ? 0x755141 : 0x835939;
        const root = group(scene, (i === 0 ? -1 : 1) * 2.48, -0.26, -1.31);
        root.rotation.y = (i ? -1 : 1) * 0.35;
        ball(
          root,
          role === 'mute' ? color.red : color.teal,
          0,
          0.55,
          0,
          0.52,
          0.62,
          0.37,
        );
        const head = group(root, 0, 1.35, 0.06);
        ball(head, skin, 0, 0, 0, 0.61, 0.63, 0.45);
        for (const side of [-1, 1]) {
          ball(head, skin, side * 0.56, 0.03, 0, 0.23, 0.27, 0.13);
          ball(
            head,
            role === 'deaf' ? color.gold : 0xcd8862,
            side * 0.59,
            0.04,
            0.103,
            0.151,
            0.185,
            0.063,
          );
        }
        ball(head, 0xe8b887, 0, -0.08, 0.31, 0.49, 0.42, 0.192);
        const eyes = [-1, 1].map((side) => {
          const eyeset = group(head, side * 0.19, 0.11, 0.439);
          ball(eyeset, 0xfff3d6, 0, 0, 0, 0.123, 0.132, 0.042);
          ball(
            eyeset,
            color.dark,
            side * -0.018,
            -0.013,
            0.034,
            0.055,
            0.073,
            0.024,
          );
          const brow = ball(
            head,
            skin,
            side * 0.19,
            0.27,
            0.443,
            0.125,
            0.045,
            0.035,
          );
          brow.rotation.z = side * -0.25;
          return eyeset;
        });
        ball(head, 0x573529, 0, -0.106, 0.5, 0.1, 0.055, 0.047);
        const mouth = ball(head, 0x613936, 0, -0.226, 0.475, 0.15, 0.04, 0.032);
        if (role === 'blind')
          box(head, color.dark, 0, 0.12, 0.48, 0.91, 0.24, 0.17);
        if (role === 'mute')
          box(head, color.red, 0, -0.24, 0.48, 0.49, 0.23, 0.14);
        const arms = [-1, 1].map((side) => {
          const arm = group(root, side * 0.45, 0.78, 0.12);
          ball(
            arm,
            skin,
            side * 0.09,
            -0.12,
            0.17,
            0.151,
            0.33,
            0.151,
          ).rotation.x = -0.6;
          ball(arm, skin, side * 0.11, -0.25, 0.33, 0.13, 0.14, 0.21);
          const hand = makeHand(arm, skin);
          hand.wrist.position.set(side * 0.11, -0.24, 0.47);
          hand.wrist.scale.x = -side;
          return { arm, hand };
        });
        return { role, head, mouth, eyes, arms, root };
      });
    const localHands = [-1, 1].map((side) => {
      const skin =
        initial.role === 'deaf'
          ? 0x95573e
          : initial.role === 'mute'
            ? 0x755141
            : 0x835939;
      const hand = makeHand(scene, skin);
      ball(hand.wrist, skin, 0, -0.045, -0.24, 0.124, 0.105, 0.32);
      hand.wrist.scale.set(-side * 1.2, 1.2, 1.2);
      hand.wrist.visible = false;
      return hand;
    });
    const shapeHand = (
      { fingers, thumb }: ReturnType<typeof makeHand>,
      shape: 'rest' | 'open' | 'point' | 'thumb' | number,
      weight: number,
    ) => {
      fingers.forEach((finger, index) => {
        const extended =
          shape === 'open' ||
          (shape === 'point' && index === 0) ||
          (typeof shape === 'number' && shape > index);
        finger.rotation.x = 0.48 + weight * ((extended ? 0.06 : 1.65) - 0.48);
        finger.rotation.y = extended ? (index - 1.5) * 0.13 * weight : 0;
      });
      thumb.rotation.z = shape === 'thumb' ? -0.9 * weight : 0;
      thumb.rotation.y =
        (shape === 'thumb' || shape === 'open' || shape === 5 ? 0.66 : -0.52) *
        weight;
    };

    const panels = group(scene, 0, 0, 0);
    const surface = group(scene, 0, 0, 0);
    const hitboxes: THREE.Mesh[] = [];
    const ray = new THREE.Raycaster();
    let signature = '';
    let pressed: THREE.Object3D | null = null;
    let controlAt = -10;
    let screen: THREE.CanvasTexture | null = null;
    const initialSignal = initial.signals.at(-1);
    let lastSignal = initialSignal?.seq ?? 0;
    const queue: Signal[] = initialSignal ? [initialSignal] : [];
    let playingGesture: Signal | undefined;
    let lastReplay = initial.replayCount;
    let lastEvent = initial.event?.seq;
    let lastInteraction = initial.interaction?.seq;
    let signAt = -10;
    let touchAt = -10;
    let pageAt = -10;
    let page = initial.active;
    let pageDirection = 1;
    let t = 0;
    const targetPos = new THREE.Vector3();
    const pressTarget = new THREE.Vector3();
    const look = new THREE.Vector3();
    camera.position.set(0, 3.15, 4.1);
    pan.current = 0;
    const setPan = (value: number) => {
      pan.current = THREE.MathUtils.clamp(value, -1.05, 1.05);
    };
    let pointer:
      | { id: number; x: number; y: number; pan: number; moved: boolean }
      | undefined;
    const point = new THREE.Vector2();
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary) return;
      pointer = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        pan: pan.current,
        moved: false,
      };
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!pointer || pointer.id !== e.pointerId) return;
      const dx = e.clientX - pointer.x;
      if (Math.hypot(dx, e.clientY - pointer.y) > 8) pointer.moved = true;
      if (pointer.moved) setPan(pointer.pan - dx * 0.012);
    };
    const onCancel = () => {
      pointer = undefined;
    };
    const onClick = (e: PointerEvent) => {
      if (!pointer || pointer.id !== e.pointerId) return;
      const moved = pointer.moved;
      pointer = undefined;
      if (moved) return;
      const rect = renderer.domElement.getBoundingClientRect();
      point.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2,
      );
      ray.setFromCamera(point, camera);
      const p = live.current;
      const targets = p.toggleBook
        ? [...hitboxes, coverFace, ...(p.bookOpen ? [rightPage] : [])]
        : hitboxes;
      const hit = ray.intersectObjects(targets)[0]?.object;
      if (!hit) return;
      if (hit === coverFace || hit === rightPage) {
        p.toggleBook?.();
        return;
      }
      const { focus, action, index, value } = hit.userData;
      if (typeof focus === 'number') p.focus(focus);
      else if (action && !p.locked) p.operate(action, index, value);
    };
    const rebuild = (p: Props) => {
      for (const parent of [panels, surface]) {
        parent.children.forEach((object) =>
          (object as THREE.Mesh).geometry.dispose(),
        );
        for (const child of parent.children)
          if ((child as THREE.Mesh).material instanceof THREE.MeshBasicMaterial)
            (
              (child as THREE.Mesh).material as THREE.MeshBasicMaterial
            ).dispose();
        parent.clear();
      }
      hitboxes.length = 0;
      pressed = null;
      screen?.dispose();
      screen = null;
      for (let i = 0; i < p.count; i++) {
        const tab = box(
          panels,
          i === p.active
            ? p.role === 'blind'
              ? 0xf4f4f4
              : color.gold
            : color.cream,
          (i - (p.count - 1) / 2) * 0.53,
          0.245,
          -0.65,
          0.42,
          0.12,
          0.27,
          false,
        );
        tab.userData.focus = i;
        hitboxes.push(tab);
      }
      if (p.role === 'mute') return;
      box(surface, color.dark, 0, 0.25, 0.42, 3.75, 0.14, 1.64, false);
      if (p.clue) {
        const tile = document.createElement('canvas');
        tile.width = 768;
        tile.height = 320;
        const ctx = tile.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#17363d';
        ctx.fillRect(0, 0, 768, 320);
        ctx.fillStyle = '#f6c95b';
        ctx.font = 'bold 42px sans-serif';
        ctx.fillText(p.clue.badge.toUpperCase(), 35, 60);
        ctx.fillStyle = '#f3e7d1';
        ctx.font = 'bold 24px sans-serif';
        const marks = p.clue.replay
          ? ['Replay on the console']
          : p.clue.marks.slice(0, 12);
        marks.forEach((mark, i) =>
          ctx.fillText(
            i + 1 + ' · ' + mark,
            35 + 235 * (i % 3),
            116 + 46 * Math.floor(i / 3),
            216,
          ),
        );
        screen = new THREE.CanvasTexture(tile);
        screen.colorSpace = THREE.SRGBColorSpace;
        const face = new THREE.Mesh(
          new THREE.PlaneGeometry(3.6, 1.5),
          new THREE.MeshBasicMaterial({ map: screen }),
        );
        face.rotation.x = -Math.PI / 2;
        face.position.set(0, 0.334, 0.42);
        surface.add(face);
        return;
      }
      const panel = p.panel;
      if (!panel) return;
      const { control, size, limit, values, selected } = panel;
      const tint = 0xb7bfc0;
      const createControl = (
        x: number,
        z: number,
        w: number,
        d: number,
        action: string,
        index?: number,
        value?: number,
        active = false,
      ) => {
        const mesh = box(
          surface,
          active ? 0xf4f4f4 : tint,
          x,
          0.397,
          z,
          w,
          0.15,
          d,
          false,
        );
        mesh.userData = { action, index, value };
        if (!panel.solved) hitboxes.push(mesh);
      };
      const relaySliders = control === 'relay' && values.length >= limit;
      if (control === 'sliders' || relaySliders) {
        const detents = relaySliders ? 4 : limit;
        for (let i = 0; i < (relaySliders ? 2 : size); i++) {
          const z = -0.14 + i * 0.35;
          box(
            surface,
            0x637377,
            0,
            0.342,
            z,
            detents * 0.52,
            0.03,
            0.09,
            false,
          );
          for (let j = 0; j < detents; j++)
            createControl(
              (j - (detents - 1) / 2) * 0.54,
              z,
              0.39,
              0.22,
              'set',
              i,
              j,
              values[(relaySliders ? limit : 0) + i] === j,
            );
        }
      } else if (
        control === 'dials' ||
        control === 'gears' ||
        control === 'rotor'
      ) {
        for (let i = 0; i < size; i++) {
          const x = (i - (size - 1) / 2) * 0.79;
          const ring = new THREE.Mesh(
            new THREE.CylinderGeometry(
              0.28,
              0.31,
              0.15,
              control === 'gears' ? 12 : 32,
            ),
            material(tint),
          );
          ring.position.set(x, 0.397, 0.35);
          ring.userData = {
            action: 'set',
            index: i,
            value: (values[i] + 1) % limit,
          };
          surface.add(ring);
          if (!panel.solved) hitboxes.push(ring);
          const angle = (2 * Math.PI * values[i]) / limit;
          const notch = box(
            surface,
            color.dark,
            x + Math.sin(angle) * 0.13,
            0.48,
            0.35 - Math.cos(angle) * 0.13,
            0.042,
            0.024,
            0.18,
            false,
          );
          notch.rotation.y = -angle;
        }
      } else if (control === 'maze' || control === 'cursor') {
        for (let i = 0; i < size; i++)
          box(
            surface,
            i === values[0] ? 0xf4f4f4 : 0x667275,
            ((i % limit) - (limit - 1) / 2) * 0.21,
            0.346,
            -0.19 + Math.floor(i / limit) * 0.19,
            0.18,
            0.04,
            0.16,
            false,
          );
        [
          [0, 0.8],
          [0.4, 1.02],
          [0, 1.02],
          [-0.4, 1.02],
        ].forEach(([x, z], i) => createControl(x, z, 0.29, 0.19, 'move', i));
      } else {
        const grid = control === 'grid' || control === 'swap';
        const columns = grid
          ? limit
          : Math.min(control === 'digits' ? 5 : 6, size);
        for (let i = 0; i < size; i++) {
          const row = Math.floor(i / columns);
          const x = ((i % columns) - (columns - 1) / 2) * 0.49;
          const z = grid ? -0.14 + row * 0.34 : 0.13 + row * 0.44;
          const action =
            control === 'sort' || control === 'swap'
              ? 'select'
              : control === 'switches' || control === 'balance'
                ? 'toggle'
                : 'tap';
          const active =
            selected === i ||
            (action === 'toggle' && values[i] === 1) ||
            (control === 'sort' && values[i] >= 0) ||
            (control === 'path' && values.includes(i));
          createControl(
            x,
            z,
            0.4,
            control === 'ribbons' ? 0.7 : grid ? 0.27 : 0.33,
            action,
            i,
            undefined,
            active,
          );
          if (control === 'sort')
            createControl(
              x,
              0.73,
              0.4,
              0.34,
              'place',
              i,
              undefined,
              values.includes(i),
            );
        }
      }
      if (
        relaySliders ||
        [
          'sliders',
          'dials',
          'gears',
          'rotor',
          'digits',
          'cursor',
          'swap',
          'switches',
          'balance',
          'path',
          'order',
          'rhythm',
          'code',
        ].includes(control)
      )
        createControl(1.52, 1, 0.42, 0.3, 'confirm');
    };

    const fallback = (event: Event) => {
      event.preventDefault();
      live.current.onUnavailable();
    };
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = node;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const observer = new ResizeObserver(resize);
    node.append(renderer.domElement);
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onClick);
    renderer.domElement.addEventListener('pointercancel', onCancel);
    renderer.domElement.addEventListener('lostpointercapture', onCancel);
    renderer.domElement.addEventListener('webglcontextlost', fallback);
    observer.observe(node);
    resize();
    let lastFrame = 0;
    let elapsed = 0;
    let samples = 0;
    renderer.setAnimationLoop((frame) => {
      if (document.visibilityState === 'hidden') {
        lastFrame = 0;
        return;
      }
      const dt = lastFrame ? Math.min(0.05, (frame - lastFrame) / 1000) : 0;
      if (lastFrame) {
        elapsed += frame - lastFrame;
        samples++;
        if (samples === 45) {
          if (elapsed / samples > 32 && quality > 0.72) {
            quality = Math.max(0.72, quality - 0.2);
            renderer.setPixelRatio(quality);
            resize();
          }
          elapsed = 0;
          samples = 0;
        }
      }
      lastFrame = frame;
      const p = live.current;
      t += dt;
      const nextSignature = JSON.stringify([
        p.active,
        p.count,
        p.panel,
        p.clue,
      ]);
      if (nextSignature !== signature) {
        rebuild(p);
        signature = nextSignature;
      }
      const latest = p.signals.at(-1);
      if (latest && latest.seq > lastSignal) {
        queue.push(...p.signals.filter((signal) => signal.seq > lastSignal));
        lastSignal = latest.seq;
      }
      if (latest && lastReplay !== p.replayCount) {
        queue.push(latest);
        lastReplay = p.replayCount;
      }
      const heldSign = playingGesture ? handPose(playingGesture.sign) : null;
      const duration =
        heldSign?.kind === 'count' && heldSign.count > 10 ? 1.6 : 1;
      if (t - signAt >= duration) {
        playingGesture = queue.shift();
        if (playingGesture) signAt = t;
      }
      const age = t - signAt;
      const pose = playingGesture ? handPose(playingGesture.sign) : null;
      const weight = gestureWeight(
        age / (pose?.kind === 'count' && pose.count > 10 ? 1.6 : 1),
        p.reduced,
      );
      if (p.interaction && p.interaction.seq !== lastInteraction) {
        const { seq, action, index, value } = p.interaction;
        lastInteraction = seq;
        if (pressed) pressed.position.y = 0.397;
        pressed =
          surface.children.find(
            ({ userData }) =>
              userData.action === action &&
              userData.index === index &&
              (value === undefined || userData.value === value),
          ) ?? null;
        if (pressed) {
          pressTarget.copy(pressed.position);
          controlAt = t;
        }
      }
      if (p.active !== page) {
        pageDirection = Math.sign(p.active - page);
        page = p.active;
        pageAt = p.bookOpen ? t : -10;
      }
      const ease = p.reduced ? 1 : 1 - Math.exp(-dt * 12);
      cover.rotation.z = THREE.MathUtils.lerp(
        cover.rotation.z,
        p.bookOpen ? Math.PI : 0,
        ease,
      );
      const turn = (t - pageAt) / 0.32;
      leaf.visible = Boolean(p.bookOpen && !p.reduced && turn < 1);
      if (leaf.visible)
        leaf.rotation.z = Math.PI * (pageDirection > 0 ? turn : 1 - turn);
      const gesture = (side: number) => {
        const kind = pose?.kind;
        const twin = kind === 'both' || kind === 'sun' || kind === 'count';
        const raised = Boolean(kind && (twin || side === 1));
        const direction = kind === 'left' ? -1 : kind === 'right' ? 1 : 0;
        const count = pose?.kind === 'count' ? pose.count : 0;
        const beat = count > 10 ? (age < 0.8 ? 10 : count - 10) : count;
        const shape =
          pose?.kind === 'count'
            ? side === 1
              ? Math.min(beat, 5)
              : Math.max(Math.min(beat - 5, 5), 0)
            : direction ||
                kind === 'up' ||
                kind === 'down' ||
                kind === 'point' ||
                kind === 'moon'
              ? 'point'
              : kind === 'thumbs-up' || kind === 'thumbs-down'
                ? 'thumb'
                : 'open';
        const wave =
          kind === 'wave' && !p.reduced ? Math.sin(age * 20) * 0.26 : 0;
        const wrist =
          kind === 'thumbs-down'
            ? Math.PI
            : kind === 'thumbs-up'
              ? -0.86
              : -direction * 0.88 + wave;
        return {
          raised,
          shape,
          direction,
          wrist,
          pitch:
            kind === 'down'
              ? -0.45
              : kind === 'point'
                ? -0.98
                : kind === 'up' || kind === 'sun'
                  ? -2.03
                  : -1.66,
        } as const;
      };
      if (p.event && p.event.seq !== lastEvent) {
        lastEvent = p.event.seq;
        touchAt = t;
      }
      const reaction = p.phase === 'won' ? 1 : 0;
      const touch =
        p.event?.module === p.active
          ? gestureWeight((t - touchAt) * 3, p.reduced)
          : 0;
      const reach =
        p.role === 'blind'
          ? gestureWeight((t - controlAt) * 1.9, p.reduced)
          : 0;
      const portrait = camera.aspect < 1.18;
      const center = p.role === 'mute' ? -0.22 : 0.04;
      targetPos.set(
        center + pan.current,
        portrait ? 3.42 : 2.91,
        portrait ? 4.46 : 3.81,
      );
      camera.position.lerp(targetPos, ease);
      look.set((camera.position.x - center) * 0.56, 0.45, -0.42);
      camera.lookAt(look);
      avatars.forEach(({ role, root, head, mouth, eyes, arms }, i) => {
        const expressive =
          playingGesture?.from === role ? weight * (1 - reaction) : 0;
        const acting = role === 'blind' ? touch : 0;
        const amplitude = p.reduced ? 0 : 1;
        root.position.y = -0.26 + amplitude * 0.026 * Math.sin(t * 2 + i);
        head.rotation.z = amplitude * 0.05 * Math.sin(t * 1.6 + i);
        head.rotation.x = 0.14 * acting - 0.12 * expressive;
        mouth.scale.y =
          p.talking && role === 'deaf'
            ? 0.048 + amplitude * 0.032 * Math.abs(Math.sin(t * 24))
            : 0.04;
        for (const eye of eyes)
          eye.scale.y = p.reduced || (t + i) % 4 > 0.12 ? 1 : 0.11;
        arms.forEach(({ arm, hand }, index) => {
          const side = index ? 1 : -1;
          const { raised, shape, direction, wrist, pitch } = gesture(side);
          const raisedWeight = raised ? expressive : 0;
          arm.rotation.x = THREE.MathUtils.lerp(
            arm.rotation.x,
            pitch * raisedWeight -
              0.7 * acting * Number(index === 0) -
              1.9 * reaction,
            ease,
          );
          arm.rotation.y = THREE.MathUtils.lerp(
            arm.rotation.y,
            direction * 0.98 * raisedWeight,
            ease,
          );
          hand.wrist.rotation.z = wrist * raisedWeight;
          shapeHand(
            hand,
            reaction ? 'open' : shape,
            Math.max(raisedWeight, reaction),
          );
        });
      });
      localHands.forEach((hand, index) => {
        const side = index ? 1 : -1;
        const { raised, shape, direction, wrist, pitch } = gesture(side);
        const signing = playingGesture?.from === p.role && raised ? weight : 0;
        const pressing = index === 1 ? reach : 0;
        hand.wrist.visible = Math.max(pressing, signing) > 0.02;
        if (!hand.wrist.visible) return;
        if (pressing > 0) {
          hand.wrist.position.set(
            pressTarget.x + 0.12,
            0.56 + (1 - pressing) * 0.25,
            THREE.MathUtils.lerp(2.05, pressTarget.z + 0.26, pressing),
          );
          hand.wrist.rotation.set(-0.35, Math.PI + 0.24, 0);
          shapeHand(hand, 'point', pressing);
        } else {
          hand.wrist.position.set(
            side * 0.72 + direction * 0.36,
            THREE.MathUtils.lerp(-0.3, 0.95, signing),
            1.58,
          );
          hand.wrist.rotation.set(pitch * 0.63, direction * 0.52, wrist);
          shapeHand(hand, shape, signing);
        }
      });
      if (pressed) {
        const progress = Math.min(1, (t - controlAt) / 0.19);
        pressed.position.y =
          0.397 - (p.reduced ? 0 : 0.065 * Math.sin(progress * Math.PI));
        if (progress === 1) pressed = null;
      }
      renderer.render(scene, camera);
    });
    return () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onClick);
      renderer.domElement.removeEventListener('pointercancel', onCancel);
      renderer.domElement.removeEventListener('lostpointercapture', onCancel);
      renderer.domElement.removeEventListener('webglcontextlost', fallback);
      renderer.domElement.remove();
      for (const parent of [panels, surface])
        parent.children.forEach((o) => (o as THREE.Mesh).geometry.dispose());
      screen?.dispose();
      for (const child of surface.children)
        if ((child as THREE.Mesh).material instanceof THREE.MeshBasicMaterial)
          ((child as THREE.Mesh).material as THREE.MeshBasicMaterial).dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((mat) => mat.dispose());
      renderer.dispose();
    };
  }, [props.role]);
  return (
    <>
      <div ref={host} aria-hidden='true' className={styles.canvas} />
      <div
        className={styles.camera}
        role='group'
        aria-label={props.demo ? 'Sudut pandang 3D' : '3D camera'}
        onKeyDown={(event) => {
          if (event.key === 'Escape') pan.current = 0;
        }}
      >
        <button
          type='button'
          aria-label={props.demo ? 'Lihat kiri' : 'Look left'}
          onClick={() => {
            pan.current = Math.max(-1.05, pan.current - 0.53);
          }}
        >
          <ChevronLeft size={19} aria-hidden='true' />
        </button>
        <button
          type='button'
          aria-label={props.demo ? 'Pusatkan pandangan' : 'Center camera'}
          onClick={() => {
            pan.current = 0;
          }}
        >
          <Scan size={17} aria-hidden='true' />
        </button>
        <button
          type='button'
          aria-label={props.demo ? 'Lihat kanan' : 'Look right'}
          onClick={() => {
            pan.current = Math.min(1.05, pan.current + 0.53);
          }}
        >
          <ChevronRight size={19} aria-hidden='true' />
        </button>
      </div>
    </>
  );
}
