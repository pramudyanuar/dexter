import * as React from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import styles from './tools.module.css';

import type { Role } from '@/features/games/logic/monkeys-config';

import { gestureWeight, handPose } from './gestures';
import type { Signal } from './shared';
import type { stationFace } from './station-face';
import { disposeSurface, worldButton, worldText } from './world-surface';

interface Props {
  role: Role;
  active: number;
  bookOpen: boolean;
  signals: Signal[];
  replay?: { signal: Signal; count: number };
  face: ReturnType<typeof stationFace>;
  focused?: string;
  pressed?: string;
  event?: { seq: number; module: number; type: string } | null;
  phase: string;
  talking: boolean;
  reduced: boolean;
  onUnavailable: () => void;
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
    const desk = group(scene, 0, 0.26, 0.35);
    box(desk, color.dark, 0, -0.021, 0.14, 4, 0.085, 3.55);
    const surface = group(desk, 0, 0, 0);
    const binding = group(desk, 0, 0, 0.21);
    box(binding, color.red, 0, 0.043, 0, 3.8, 0.11, 1.79);
    box(binding, 0xd2aa79, 0, 0.084, 0, 3.7, 0.075, 1.71);
    box(binding, 0x9b6b4c, 0, 0.125, 0, 0.048, 0.018, 1.67);
    const leaf = group(binding, 0, 0.138, 0);
    box(leaf, 0xf6e3be, 0.92, 0, 0, 1.81, 0.012, 1.65);
    const signingHands = [-1, 1].map((side) => {
      const hand = makeHand(desk, 0x95573e);
      hand.wrist.scale.set(-side * 2.8, 2.8, 2.8);
      hand.wrist.visible = false;
      return hand;
    });
    box(desk, color.teal, 0, 0.001, 0.39, 3.72, 0.052, 1.56);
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

    const ray = new THREE.Raycaster();
    const point = new THREE.Vector2();
    const keys = new Map<string, ReturnType<typeof worldButton>>();
    let hovered: string | undefined;
    let held: string | undefined;
    let pointer: { id: number; x: number; y: number } | undefined;
    let previousProps: Props | undefined;
    let signature = '';
    let controlAt = -10;
    const initialSignal = initial.signals.at(-1);
    let lastSignal = initialSignal?.seq ?? 0;
    const queue: Signal[] = initialSignal ? [initialSignal] : [];
    let playingGesture: Signal | undefined;
    let lastReplay = initial.replay?.count;
    let lastEvent = initial.event?.seq;
    let signAt = -10;
    let touchAt = -10;
    let pageAt = -10;
    let page = initial.active;
    let pageDirection = 1;
    let t = 0;
    const targetPos = new THREE.Vector3();
    const pressTarget = new THREE.Vector3();
    const look = new THREE.Vector3(0, 0.25, 0.42);
    const canvas = renderer.domElement;
    const hit = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      point.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2,
      );
      ray.setFromCamera(point, camera);
      return ray.intersectObjects(
        [...keys.values()].map(({ base }) => base),
        false,
      )[0]?.object.userData.id as string | undefined;
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary) return;
      const target = hit(e);
      if (!target || keys.get(target)?.base.userData.disabled) return;
      pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
      held = target;
      canvas.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (
        pointer?.id === e.pointerId &&
        Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 12
      )
        held = undefined;
      if (e.pointerType === 'mouse') {
        hovered = hit(e);
        canvas.style.cursor =
          hovered && !keys.get(hovered)?.base.userData.disabled
            ? 'pointer'
            : 'default';
      }
    };
    const onLeave = () => {
      hovered = undefined;
    };
    const onCancel = () => {
      pointer = undefined;
      held = undefined;
    };
    const onUp = (e: PointerEvent) => {
      if (pointer?.id !== e.pointerId) return;
      const target = held && held === hit(e) ? held : undefined;
      onCancel();
      const button = live.current.face.buttons.find(({ id }) => target === id);
      if (!button || button.disabled) return;
      button.press();
    };
    const rebuild = (p: Props) => {
      disposeSurface(surface);
      keys.clear();
      for (const item of p.face.text) surface.add(worldText(item));
      for (const button of p.face.buttons) {
        const key = worldButton(
          button,
          button.id === 'book-toggle' && !p.bookOpen,
        );
        key.base.userData.id = button.id;
        surface.add(key.base);
        key.base.userData.disabled = button.disabled;
        keys.set(button.id, key);
      }
    };
    const fallback = (event: Event) => {
      event.preventDefault();
      live.current.onUnavailable();
    };
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = node;
      if (!w || !h) return;
      camera.aspect = w / h;
      // Fit the full tabletop at narrow sizes and keep the room visible on wide displays.
      const verticalSpan = Math.max(3.92, 4.56 / camera.aspect);
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(verticalSpan / 13.3));
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const observer = new ResizeObserver(resize);
    node.append(renderer.domElement);
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointerleave', onLeave);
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
          if (elapsed / samples > 32 && quality > 1) {
            quality = Math.max(1, quality - 0.2);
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
      if (p !== previousProps) {
        const next = JSON.stringify([p.face.text, p.face.buttons]);
        if (next !== signature) {
          try {
            rebuild(p);
          } catch {
            p.onUnavailable();
            return;
          }
          signature = next;
        }
        previousProps = p;
      }
      for (const [id, key] of keys) {
        key.update(
          id === hovered || id === p.focused,
          id === held || id === p.pressed,
        );
      }
      const focusedControl = p.face.buttons.find(
        ({ id, control }) => control && (id === held || id === p.pressed),
      );
      if (focusedControl) {
        pressTarget.set(
          focusedControl.x,
          0,
          focusedControl.z + desk.position.z,
        );
        controlAt = t;
      }
      const latest = p.signals.at(-1);
      if (latest && latest.seq > lastSignal) {
        queue.push(...p.signals.filter((signal) => signal.seq > lastSignal));
        lastSignal = latest.seq;
      }
      if (p.replay && lastReplay !== p.replay.count) {
        playingGesture = p.replay.signal;
        signAt = t;
        lastReplay = p.replay.count;
      }
      const heldSign = playingGesture ? handPose(playingGesture.sign) : null;
      const duration =
        heldSign?.kind === 'count' && heldSign.count > 10 ? 2.6 : 1.55;
      if (t - signAt >= duration) {
        playingGesture = queue.shift();
        if (playingGesture) signAt = t;
      }
      const age = t - signAt;
      const pose = playingGesture ? handPose(playingGesture.sign) : null;
      const weight = gestureWeight(
        age / (pose?.kind === 'count' && pose.count > 10 ? 2.6 : 1.55),
        p.reduced,
      );
      if (p.active !== page) {
        pageDirection = Math.sign(p.active - page);
        page = p.active;
        pageAt = p.bookOpen ? t : -10;
      }
      const ease = p.reduced ? 1 : 1 - Math.exp(-dt * 12);
      binding.visible = p.face.book && p.bookOpen;
      const turn = (t - pageAt) / 0.35;
      leaf.visible = binding.visible && !p.reduced && turn >= 0 && turn < 1;
      if (leaf.visible) {
        leaf.rotation.z = Math.PI * (pageDirection > 0 ? turn : 1 - turn);
      }
      const gesture = (side: number, poseAge = age, currentPose = pose) => {
        const pose = currentPose;
        const age = poseAge;
        const kind = pose?.kind;
        const twin = kind === 'both' || kind === 'sun' || kind === 'count';
        const raised = Boolean(kind && (twin || side === 1));
        const direction = kind === 'left' ? -1 : kind === 'right' ? 1 : 0;
        const count = pose?.kind === 'count' ? pose.count : 0;
        const beat = count > 10 ? (age < 1.3 ? 10 : count - 10) : count;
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
      const reading = p.face.book && p.bookOpen;
      const signing = p.face.station === 'gesture';
      targetPos.set(0, reading ? 6.2 : 5.45, reading ? 3.1 : 4.32);
      if (!camera.position.y) camera.position.copy(targetPos);
      else camera.position.lerp(targetPos, ease);
      camera.lookAt(look);
      const displayed = p.replay?.signal ?? latest;
      signingHands.forEach((hand, index) => {
        const side = index ? 1 : -1;
        const animating = displayed && playingGesture?.seq === displayed.seq;
        const handAge = animating ? age : 0;
        const closePose = displayed ? handPose(displayed.sign) : null;
        const { raised, shape, direction, wrist } = gesture(
          side,
          handAge,
          closePose,
        );
        const strength = animating && !p.reduced ? 0.74 + 0.26 * weight : 1;
        hand.wrist.visible = Boolean(signing && raised);
        hand.wrist.position.set(
          side * 0.57 + direction * 0.15,
          0.29 + 0.32 * strength,
          1.13 + 0.1 * strength,
        );
        hand.wrist.rotation.set(
          0.33 + (1 - strength) * 0.6,
          Math.PI + direction * 0.78,
          wrist * 0.68,
        );
        shapeHand(hand, shape, strength);
      });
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
        hand.wrist.visible =
          p.face.station !== 'gesture' && Math.max(pressing, signing) > 0.02;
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
      renderer.render(scene, camera);
    });
    return () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      renderer.domElement.removeEventListener('pointercancel', onCancel);
      renderer.domElement.removeEventListener('lostpointercapture', onCancel);
      renderer.domElement.removeEventListener('webglcontextlost', fallback);
      renderer.domElement.remove();
      disposeSurface(surface);
      geometries.forEach((g) => g.dispose());
      materials.forEach((mat) => mat.dispose());
      renderer.dispose();
    };
  }, [props.role]);
  return <div ref={host} aria-hidden='true' className={styles.canvas} />;
}
