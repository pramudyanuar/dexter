import * as React from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import type { Role } from '@/features/games/logic/monkeys-config';
import type { Operate } from '@/features/games/monkeys-workshop/PanelControls';
import type {
  Clue,
  Panel,
  Signal,
} from '@/features/games/monkeys-workshop/shared';

interface Props {
  role: Role;
  active: number;
  count: number;
  panel?: Panel;
  clue?: Clue;
  signal?: Signal;
  replayCount: number;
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
  const live = React.useRef(props);
  React.useEffect(() => {
    live.current = props;
  }, [props]);

  React.useEffect(() => {
    const node = host.current;
    if (!node) return;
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
      props.role === 'blind' ? 0x4c575a : color.teal,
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
    const book = group(scene, 0, 0.29, 1.07);
    box(book, color.red, 0, -0.02, 0, 1.6, 0.09, 1.13);
    for (const x of [-0.39, 0.39])
      box(book, color.cream, x, 0.035, 0, 0.76, 0.07, 1.04);
    for (let i = 0; i < 5; i++)
      for (const x of [-0.39, 0.39])
        box(book, 0xb4a187, x, 0.078, -0.29 + i * 0.12, 0.49, 0.007, 0.015);
    book.visible = props.role === 'mute';

    const stations: Role[] = ['blind', 'deaf', 'mute'];
    const avatars = stations
      .filter((role) => role !== props.role)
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
          ball(arm, skin, side * 0.11, -0.27, 0.4, 0.15, 0.16, 0.23);
          ball(arm, 0xe8b887, side * 0.12, -0.19, 0.47, 0.117, 0.085, 0.15);
          return arm;
        });
        return { role, head, mouth, eyes, arms, root };
      });

    const panels = group(scene, 0, 0, 0);
    const surface = group(scene, 0, 0, 0);
    const hitboxes: THREE.Mesh[] = [];
    const ray = new THREE.Raycaster();
    let signature = '';
    let pressed: THREE.Object3D | null = null;
    let pressedAt = 0;
    let screen: THREE.CanvasTexture | null = null;
    let lastSignal = 0;
    let lastReplay = 0;
    let lastEvent = 0;
    let signAt = -10;
    let touchAt = -10;
    const animationStart = performance.now();
    const targetPos = new THREE.Vector3();
    const look = new THREE.Vector3();
    camera.position.set(0, 3.15, 4.1);
    const point = new THREE.Vector2();
    const onClick = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      point.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2,
      );
      ray.setFromCamera(point, camera);
      const hit = ray.intersectObjects(hitboxes)[0]?.object;
      if (!hit) return;
      const { focus, action, index, value } = hit.userData;
      if (typeof focus === 'number') live.current.focus(focus);
      else if (action) {
        if (pressed) pressed.position.y = 0.397;
        pressed = hit;
        pressedAt = performance.now();
        live.current.operate(action, index, value);
      }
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
        if (!panel.solved) {
          mesh.userData = { action, index, value };
          hitboxes.push(mesh);
        }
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
    renderer.domElement.addEventListener('pointerup', onClick);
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
      const t = (performance.now() - animationStart) / 1000;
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
      if (
        p.signal &&
        (p.signal.seq !== lastSignal || lastReplay !== p.replayCount)
      ) {
        lastSignal = p.signal.seq;
        lastReplay = p.replayCount;
        signAt = t;
      }
      if (p.event && p.event.seq !== lastEvent) {
        lastEvent = p.event.seq;
        touchAt = t;
      }
      const portrait = camera.aspect < 1.18;
      targetPos.set(
        p.role === 'mute' ? -0.36 : 0.04,
        portrait ? 3.42 : 2.91,
        portrait ? 4.78 : 3.81,
      );
      camera.position.lerp(targetPos, p.reduced ? 1 : 0.1);
      look.set(0, 0.45, -0.42);
      camera.lookAt(look);
      avatars.forEach(({ role, root, head, mouth, eyes, arms }, i) => {
        const sign = p.signal?.from === role && t - signAt < 0.85;
        const touch =
          p.event?.module === p.active &&
          role === 'blind' &&
          t - touchAt < 0.26;
        const won = p.phase === 'won';
        const amplitude = p.reduced ? 0 : 1;
        root.position.y = -0.26 + amplitude * 0.026 * Math.sin(t * 2 + i);
        head.rotation.z = amplitude * 0.05 * Math.sin(t * 1.6 + i);
        head.rotation.x = touch ? 0.14 : 0;
        mouth.scale.y =
          p.talking && role === 'deaf'
            ? 0.048 + amplitude * 0.032 * Math.abs(Math.sin(t * 24))
            : 0.04;
        for (const eye of eyes)
          eye.scale.y = p.reduced || (t + i) % 4 > 0.12 ? 1 : 0.11;
        const signAngle =
          p.signal?.sign === 'Left' || p.signal?.sign === 'Rotate left'
            ? 0.8
            : -0.38;
        arms[0].rotation.x = touch ? -1.1 : won ? -2.1 : 0;
        arms[1].rotation.x = sign || won ? -2.35 : 0;
        arms[1].rotation.z = sign ? signAngle : 0;
      });
      if (pressed && !p.reduced) {
        const progress = Math.min(1, (performance.now() - pressedAt) / 190);
        pressed.position.y = 0.397 - 0.065 * Math.sin(progress * Math.PI);
        if (progress === 1) pressed = null;
      }
      renderer.render(scene, camera);
    });
    return () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerup', onClick);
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
  return <div ref={host} aria-hidden='true' className='absolute inset-0' />;
}
