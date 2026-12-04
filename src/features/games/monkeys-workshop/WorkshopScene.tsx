import * as React from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import styles from './tools.module.css';

import type { Role } from '@/features/games/logic/monkeys-config';

import { gestureWeight, handPose } from './gestures';
import type { Signal } from './shared';
import type { SceneButton, stationFace } from './station-face';
import type { View } from './WorkshopStage';
import {
  disposeSurface,
  outline,
  silhouetteMaterial,
  worldButton,
  worldText,
} from './world-surface';

interface Props {
  role: Role;
  active: number;
  inspectModule: number;
  bookOpen: boolean;
  signals: Signal[];
  replay?: { signal: Signal; count: number };
  face: ReturnType<typeof stationFace>;
  view: View;
  onLook: (view: View) => void;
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
    const monochrome = initial.role === 'blind';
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
    renderer.setClearColor(monochrome ? 0x292929 : 0x354a42);
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(monochrome ? 0x292929 : 0x354a42, 8, 20);
    const camera = new THREE.PerspectiveCamera(57, 1, 0.1, 35);
    scene.add(new THREE.HemisphereLight(0xffedcc, 0x576b68, 2.15));
    const key = new THREE.DirectionalLight(0xffd3a1, 2.4);
    key.position.set(-4, 7, 4);
    const fill = new THREE.DirectionalLight(0xcce8dc, 0.75);
    fill.position.set(4, 2, -3);
    scene.add(fill);
    scene.add(key);
    const silhouette = silhouetteMaterial();
    const materials = new Map<number, THREE.MeshStandardMaterial>();
    const material = (color: number) => {
      if (monochrome) return silhouette;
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
    const rim = new THREE.MeshBasicMaterial({
      color: 0x8b8b8b,
      side: THREE.BackSide,
      toneMapped: false,
    });
    const caseLine = new THREE.LineBasicMaterial({
      color: 0x818181,
      toneMapped: false,
    });
    const sceneryLine = new THREE.LineBasicMaterial({
      color: 0x434343,
      toneMapped: false,
    });
    let scenery = true;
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
      if (monochrome && !scenery) {
        const hull = new THREE.Mesh(round, rim);
        hull.scale.setScalar(1.035);
        mesh.add(hull);
      }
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
    ) => {
      const geometry = new RoundedBoxGeometry(
        w,
        h,
        d,
        2,
        Math.min(0.09, h / 3),
      );
      geometries.add(geometry);
      const mesh = new THREE.Mesh(geometry, material(tint));
      mesh.position.set(x, y, z);
      parent.add(mesh);
      if (monochrome) {
        const simple = new THREE.BoxGeometry(w, h, d);
        const edges = new THREE.EdgesGeometry(simple);
        simple.dispose();
        geometries.add(edges);
        mesh.add(
          new THREE.LineSegments(edges, scenery ? sceneryLine : caseLine),
        );
      }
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

    const seats = {
      blind: [0, 2.25, 3.5],
      deaf: [3.94, 1.79, 2.99],
      mute: [-4.67, 1.58, 0.46],
    } as const;
    const seated = new THREE.Vector3(...seats[initial.role]);
    const lookFromSeat = {
      blind: new THREE.Vector3(-0.28, 0.4, 0.16),
      deaf: new THREE.Vector3(0.75, 0.64, 0.52),
      mute: new THREE.Vector3(-2.67, 0.43, 0.46),
    };
    const viewpoints = {
      instrument: {
        eye: new THREE.Vector3(3.79, 1.48, 1.78),
        target: new THREE.Vector3(3.11, 0.69, 0.29),
      },
      book: {
        eye: new THREE.Vector3(-4.81, 1.91, 0.46),
        target: new THREE.Vector3(-3.64, 0.49, 0.46),
      },
    };

    box(scene, 0x364a42, 0, -1.63, 0, 17, 0.26, 16);
    for (let i = -9; i <= 9; i++)
      box(scene, 0x46554a, i * 0.8, -1.495, -0.3, 0.022, 0.012, 13.4);

    const wall = (rotation: number, x: number, z: number) => {
      const root = group(scene, x, 0, z);
      root.rotation.y = rotation;
      box(root, 0x425a53, 0, 1.08, -0.26, 13, 5.8, 0.42);
      box(root, 0x2d4540, 0, -0.96, -0.01, 13, 1.1, 0.11);
      box(root, 0x936c4e, 0, -0.35, 0.035, 13, 0.11, 0.16);
      for (let i = -5; i <= 5; i++) {
        box(root, 0x334e48, i * 1.16, 1.95, -0.017, 0.044, 4.58, 0.05);
        box(root, 0x41564b, i * 1.16 + 0.29, -1.01, 0.063, 0.65, 0.61, 0.04);
      }
      return root;
    };
    const backWall = wall(0, 0, -4.7);
    const leftWall = wall(Math.PI / 2, -5.12, 0);
    const rightWall = wall(-Math.PI / 2, 5.12, 0);
    wall(Math.PI, 0, 5.25);
    const windowFrame = (parent: THREE.Object3D, x: number, y: number) => {
      box(parent, 0x233938, x, y, 0.095, 2.3, 1.56, 0.17);
      box(parent, 0xe8bd79, x, y, 0.19, 2.1, 1.35, 0.055);
      box(parent, 0xac915f, x, y - 0.53, 0.23, 2.08, 0.26, 0.018);
      for (const k of [-0.7, 0, 0.7])
        box(parent, 0x48594c, x + k, y, 0.254, 0.041, 1.39, 0.08);
      box(parent, 0x48594c, x, y + 0.12, 0.255, 2.1, 0.058, 0.082);
      box(parent, 0x936c4e, x, y - 0.8, 0.3, 2.43, 0.13, 0.42);
    };
    windowFrame(backWall, -3.17, 1.52);
    windowFrame(leftWall, 0.1, 1.57);
    windowFrame(rightWall, 1.35, 1.53);
    box(backWall, 0x243c38, 1.23, 1.68, 0.12, 3.55, 1.82, 0.17);
    box(backWall, 0xa17e54, 1.23, 1.68, 0.224, 3.39, 1.67, 0.052);
    for (let i = -7; i <= 7; i++) {
      for (const y of [1.05, 1.28, 1.51, 1.74, 1.97, 2.2]) {
        ball(
          backWall,
          0x67543d,
          1.23 + i * 0.219,
          y,
          0.259,
          0.023,
          0.024,
          0.012,
        );
      }
    }
    for (let i = 0; i < 5; i++) {
      const tool = group(backWall, 0.02 + i * 0.57, 1.37, 0.32);
      tool.rotation.z = (i - 2) * 0.18;
      box(tool, i % 2 ? 0x984c3a : 0x305e58, 0, 0, 0, 0.13, 0.48, 0.11);
      box(tool, 0xb0ad82, 0, 0.32, 0, 0.077, 0.31, 0.045);
      ball(tool, 0xb0ad82, 0, 0.48, 0, 0.11, 0.092, 0.043);
    }
    box(backWall, 0x483e31, 1.91, -0.65, 0.57, 4.26, 1.68, 1.02);
    box(backWall, 0x996943, 1.91, 0.21, 0.57, 4.51, 0.14, 1.14);
    for (let i = 0; i < 6; i++) {
      const x = 0.27 + (i % 3) * 1.39;
      const y = -0.33 - Math.floor(i / 3) * 0.63;
      box(backWall, 0x695d46, x, y, 1.11, 1.2, 0.51, 0.077);
      box(backWall, 0xa38955, x, y + 0.065, 1.171, 0.27, 0.056, 0.086);
    }
    for (let i = 0; i < 5; i++)
      box(
        backWall,
        [0x926444, 0x385d53, 0x997e40][i % 3],
        1.42 + i * 0.44,
        0.46,
        0.59,
        0.37,
        0.38,
        0.42,
      );
    for (const x of [-1.45, 1.45]) {
      box(scene, 0x394947, x, 2.61, -0.4, 0.08, 1.65, 0.08);
      box(scene, 0xb18145, x, 1.94, -0.4, 0.94, 0.18, 0.55);
      box(scene, 0xffdb9a, x, 1.831, -0.4, 0.82, 0.055, 0.44);
    }

    box(scene, 0x77513a, 0, -0.17, 0, 8.9, 0.36, 4.22);
    box(scene, 0xa47750, 0, -0.063, 0, 8.86, 0.123, 4.18);
    for (let i = -5; i <= 5; i++)
      box(scene, 0x8c6548, 0, 0.001, i * 0.37, 8.74, 0.005, 0.013);
    for (const x of [-4.05, 4.05]) {
      for (const z of [-1.67, 1.67])
        box(scene, 0x4f4736, x, -0.83, z, 0.2, 1.36, 0.24);
      box(scene, 0x735c43, x, -0.57, 0, 0.14, 0.16, 2.91);
    }
    // Bake static props by material to keep the seated views responsive.
    scene.updateMatrixWorld(true);
    const batches = new Map<
      string,
      { material: THREE.Material; parts: THREE.BufferGeometry[] }
    >();
    const staticRoots = scene.children.filter(
      (object) => object instanceof THREE.Mesh || object instanceof THREE.Group,
    );
    const staticEdges: THREE.BufferGeometry[] = [];
    for (const root of staticRoots) {
      root.traverse((child) => {
        if (child instanceof THREE.LineSegments) {
          staticEdges.push(
            child.geometry.clone().applyMatrix4(child.matrixWorld),
          );
        }
        if (!(child instanceof THREE.Mesh)) return;
        const material = child.material as THREE.Material;
        const key = material.uuid + ':' + Boolean(child.geometry.index);
        const batch = batches.get(key) ?? { material, parts: [] };
        batch.parts.push(
          child.geometry.clone().applyMatrix4(child.matrixWorld),
        );
        batches.set(key, batch);
      });
      scene.remove(root);
    }
    for (const batch of batches.values()) {
      const merged = mergeGeometries(batch.parts);
      batch.parts.forEach((part) => part.dispose());
      if (merged) {
        geometries.add(merged);
        scene.add(new THREE.Mesh(merged, batch.material));
      }
    }

    if (staticEdges.length) {
      const edges = mergeGeometries(staticEdges);
      staticEdges.forEach((geometry) => geometry.dispose());
      geometries.add(edges);
      scene.add(new THREE.LineSegments(edges, sceneryLine));
    }
    scenery = false;

    const count = Math.max(1, initial.face.modules.length);
    const columns = count === 4 ? 2 : Math.min(3, count);
    const rows = Math.ceil(count / columns);
    const scale = 0.66;
    const pitchX = 2.48 * scale;
    const pitchZ = 1.49 * scale;
    const caseWidth = pitchX * columns + 0.2;
    const caseDepth = pitchZ * rows + 0.19;
    const machine = group(scene, -0.28, 0, 0.27);
    box(machine, 0x203439, 0, 0.083, 0, caseWidth, 0.166, caseDepth);
    box(
      machine,
      0x4a5c51,
      0,
      0.174,
      0,
      caseWidth - 0.13,
      0.045,
      caseDepth - 0.11,
    );
    for (const side of [-1, 1]) {
      box(
        machine,
        0x7c6749,
        side * (caseWidth / 2 - 0.045),
        0.239,
        0,
        0.09,
        0.2,
        caseDepth,
      );
      box(
        machine,
        0x5e5742,
        0,
        0.232,
        side * (caseDepth / 2 - 0.04),
        caseWidth,
        0.169,
        0.08,
      );
      for (const x of [-0.34, 0.34]) {
        box(
          machine,
          0xc69c62,
          x * caseWidth,
          0.273,
          side * (caseDepth / 2 - 0.043),
          0.18,
          0.13,
          0.101,
        );
      }
    }
    const lidFrame = group(machine, 0, 0.29, -caseDepth / 2 + 0.023);
    lidFrame.rotation.x = 1.22;
    box(lidFrame, 0x233b3b, 0, 0, -0.4, caseWidth, 0.12, 0.86);
    box(lidFrame, 0x45574e, 0, 0.066, -0.404, caseWidth - 0.13, 0.019, 0.71);
    box(lidFrame, 0x273b38, 0, 0.081, -0.48, caseWidth - 0.26, 0.019, 0.46);
    for (const x of [-1, 1]) {
      box(
        lidFrame,
        0x947c52,
        x * (caseWidth / 2 - 0.074),
        0.078,
        -0.41,
        0.083,
        0.043,
        0.76,
      );
      box(
        machine,
        0xa58256,
        x * caseWidth * 0.21,
        0.095,
        caseDepth / 2 + 0.045,
        0.086,
        0.095,
        0.13,
      );
    }
    box(
      machine,
      0x242f32,
      0,
      0.085,
      caseDepth / 2 + 0.107,
      caseWidth * 0.42,
      0.065,
      0.077,
    );
    const bayTargets: THREE.Mesh[] = [];
    const moduleMounts = initial.face.modules.map((_, index) => {
      const row = Math.floor(index / columns);
      const x = ((index % columns) - (columns - 1) / 2) * pitchX;
      const z = (row - (rows - 1) / 2) * pitchZ;
      const mount = group(machine, x, 0.283, z);
      mount.scale.setScalar(scale);
      box(mount, 0x263a3d, 0, -0.089, 0, 2.43, 0.147, 1.43);
      box(mount, 0x6a674f, 0, -0.018, 0, 2.31, 0.045, 1.37);
      box(mount, 0x2d4444, 0, 0.01, 0.015, 2.2, 0.013, 1.26);
      const fastener = 0xbb9d6b;
      for (const x of [-1.11, 1.11]) {
        for (const z of [-0.62, 0.62])
          ball(mount, fastener, x, 0.02, z, 0.026, 0.016, 0.026);
      }
      const proxy = new THREE.Mesh(
        new THREE.PlaneGeometry(2.37, 1.37),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      geometries.add(proxy.geometry);
      proxy.rotation.x = -Math.PI / 2;
      proxy.userData.id = 'panel-' + index;
      mount.add(proxy);
      bayTargets.push(proxy);
      return group(mount, 0, 0, 0);
    });

    const console = group(scene, 3.12, 0, -0.18);
    console.rotation.y = 0.48;
    console.scale.setScalar(0.7);
    box(console, 0x403f30, 0, 0.105, -0.07, 2.4, 0.21, 0.87);
    box(console, 0x543e34, 0, 0.49, -0.23, 2.27, 0.76, 0.38);
    const instrument = group(console, 0, 0.65, 0.39);
    instrument.rotation.x = 1.03;
    box(instrument, 0x876a45, 0, -0.091, 0, 2.56, 0.18, 1.61);
    box(instrument, 0x203d37, 0, 0.001, -0.02, 2.21, 0.025, 1.34);
    box(instrument, 0x513d2d, 0, 0.02, 0.72, 2.55, 0.045, 0.28);
    for (const x of [-1.16, 1.16])
      for (const z of [-0.66, 0.61])
        ball(instrument, 0xddb468, x, 0.035, z, 0.043, 0.02, 0.043);
    box(console, 0x896a48, 0.67, 1.239, 0.075, 0.23, 0.29, 0.14);
    const timerHousing = group(console, 0.67, 1.412, 0.075);
    timerHousing.rotation.x = Math.PI / 2 - 0.12;
    box(timerHousing, 0x554634, 0, -0.018, 0, 0.94, 0.14, 0.29);
    box(timerHousing, 0x223733, 0, 0.062, 0, 0.82, 0.028, 0.23);
    const clockFace = group(timerHousing, 0, 0.065, 0);

    const book = group(scene, -3.64, 0.41, 0.46);
    book.rotation.set(0.36, -Math.PI / 2, 0, 'YXZ');
    box(book, 0x6f5036, 0, -0.055, 0, 2.48, 0.11, 1.58);
    box(scene, 0x745541, -3.66, 0.095, 0.46, 1.1, 0.19, 2.42);
    box(scene, 0x745541, -3.31, 0.215, 0.46, 0.35, 0.43, 2.42);
    const closed = group(book, 0.58, 0, 0);
    box(closed, 0x653f32, 0, 0.039, 0, 1.18, 0.075, 1.47);
    box(closed, 0xd0aa75, 0, 0.067, 0, 1.105, 0.066, 1.408);
    box(closed, 0x853f32, 0, 0.116, 0, 1.2, 0.087, 1.48);
    for (const z of [-0.52, -0.31, 0.33, 0.55])
      box(closed, 0xab6a45, 0.562, 0.08, z, 0.088, 0.1, 0.061);
    const binding = group(book, 0, 0, 0);
    box(binding, 0x863e30, 0, 0.039, 0, 2.36, 0.075, 1.5);
    for (const side of [-1, 1]) {
      box(binding, 0xd7b182, side * 0.59, 0.076, 0, 1.14, 0.065, 1.459);
      for (const y of [0.058, 0.071, 0.084, 0.097])
        box(binding, 0xbb925f, side * 1.158, y, 0, 0.007, 0.003, 1.39);
    }
    box(binding, 0x906840, 0, 0.105, 0, 0.041, 0.02, 1.42);
    const lid = group(binding, 0, 0.131, 0);
    box(lid, 0x853f32, 0.59, 0, 0, 1.19, 0.077, 1.47);
    const leaf = group(binding, 0, 0.121, 0);
    box(leaf, 0xf6e3be, 0.572, 0, 0, 1.144, 0.011, 1.455);

    const station = group(initial.role === 'mute' ? book : instrument, 0, 0, 0);
    const stations: Role[] = ['blind', 'deaf', 'mute'];
    const avatars = stations
      .filter((role) => role !== initial.role)
      .map((role) => {
        const skin =
          role === 'deaf' ? 0x95573e : role === 'mute' ? 0x755141 : 0x835939;
        const [x, , z] = seats[role];
        const chair = group(scene, x, -1.42, z);
        const yaw = Math.atan2(-x, -z);
        chair.rotation.y = yaw;
        box(chair, 0x6a4f3a, 0, 0.75, 0, 1.09, 0.16, 0.94);
        box(chair, 0x8e6a44, 0, 1.29, -0.43, 0.99, 0.8, 0.11);
        for (const side of [-1, 1]) {
          box(chair, 0x5d5140, side * 0.42, 0.39, 0.29, 0.11, 0.68, 0.12);
          box(chair, 0x5d5140, side * 0.42, 0.79, -0.38, 0.11, 1.45, 0.12);
        }
        const root = group(scene, x, 0.1, z);
        root.rotation.y = yaw;
        root.scale.setScalar(0.83);
        const tail = ball(root, skin, 0.42, 0.19, -0.32, 0.3, 0.062, 0.075);
        tail.rotation.z = 0.62;
        for (const side of [-1, 1]) {
          ball(root, 0x384640, side * 0.26, 0.02, 0.2, 0.28, 0.29, 0.53);
          ball(root, skin, side * 0.25, -0.49, 0.61, 0.16, 0.17, 0.21);
        }
        ball(
          root,
          role === 'mute' ? 0x984e3d : role === 'deaf' ? 0x487469 : 0x9c7545,
          0,
          0.55,
          0,
          0.52,
          0.62,
          0.37,
        );
        ball(root, 0xab8956, 0, 0.47, 0.32, 0.31, 0.39, 0.086);
        const pocket = box(root, 0x7c5e40, 0, 0.42, 0.395, 0.36, 0.23, 0.04);
        pocket.rotation.x = -0.18;
        const head = group(root, 0, 1.34, 0.085);
        for (const i of [-1, 0, 1]) {
          const tuft = ball(
            head,
            skin,
            i * 0.12,
            0.57 - Math.abs(i) * 0.026,
            0.06,
            0.1,
            0.19,
            0.09,
          );
          tuft.rotation.z = -0.4 - i * 0.21;
        }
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
        if (role === 'mute') {
          const scarf = ball(
            head,
            0x9f4334,
            0,
            -0.26,
            0.479,
            0.35,
            0.133,
            0.103,
          );
          scarf.rotation.z = -0.1;
        }
        if (role === 'deaf')
          for (const side of [-1, 1])
            ball(head, 0x2a4b49, side * 0.639, 0.02, 0.01, 0.13, 0.19, 0.17);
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
        return { role, head, mouth, eyes, arms, root, yaw };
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
    type Knob = { movement: THREE.Group; target: number; slider: boolean };
    type Layer = Pick<Props['face']['modules'][number], 'buttons' | 'text'> &
      Partial<Pick<Props['face']['modules'][number], 'detents' | 'panel'>>;
    const mounting = [...moduleMounts, station].map((root) => ({
      root,
      knobs: [] as Knob[],
      signature: '',
      previous: undefined as Layer | undefined,
    }));
    const narrowTarget = new THREE.Vector3();
    const closeEye = new THREE.Vector3();
    const closeTarget = new THREE.Vector3();
    const keysByPanel = new Map<string, SceneButton>();
    const avatarTargets = avatars.map(({ role, head }) => {
      const mesh = ball(head, 0x000000, 0, -0.26, 0.08, 0.73, 0.86, 0.57);
      mesh.visible = false;
      mesh.userData.seat = role;
      return mesh;
    });
    const reachedAt = new THREE.Vector3();
    const reachEnd = new THREE.Vector3();
    const reachStart = new THREE.Vector3();
    const wristStart = new THREE.Vector3();
    const finger = new THREE.Vector3(-0.1, -0.012, 0.315);
    const quaternion = new THREE.Quaternion();
    const vector = new THREE.Vector3();
    const forward = new THREE.Vector3(0, 0, 1);
    const desiredEye = new THREE.Vector3();
    const desiredLook = lookFromSeat[initial.role].clone();
    const cameraLook = desiredLook.clone();
    const seatLook = desiredLook.clone();
    const seatAngles = new THREE.Spherical().setFromVector3(
      seatLook.clone().sub(seated),
    );
    const lookAngles = seatAngles.clone();
    const cameraWide = new THREE.Vector3();
    const handInView = localHands[1].wrist;
    const sleeve = ball(scene, 0x956f46, 0, 0, 0, 0.095, 0.09, 0.3);
    sleeve.visible = false;
    camera.position.copy(seated);
    camera.lookAt(cameraLook);
    let hovered: string | undefined;
    let held: string | undefined;
    let pointer:
      | { id: number; x: number; y: number; yaw: number; pitch: number }
      | undefined;
    let previousProps: Props | undefined;
    let timerText: string | undefined;
    let controlAt = -10;
    let acceptedAt = -10;
    let contactId: string | undefined;
    let hitOffset: THREE.Vector3 | undefined;
    let reachedModule = -1;
    let lastPressed: string | undefined;
    const initialSignal = initial.signals.at(-1);
    let lastSignal = initialSignal?.seq ?? 0;
    const queue: Signal[] = initialSignal ? [initialSignal] : [];
    let playingGesture: Signal | undefined;
    let lastReplay = initial.replay?.count;
    let lastEvent = initial.event?.seq;
    let signAt = -10;
    let touchAt = -10;
    let pageAt = -10;
    let coverAt = -10;
    let opened = initial.face.book && initial.bookOpen;
    let page = initial.active;
    let pageDirection = 1;
    let t = 0;
    let yaw = 0;
    let pitch = 0;
    let lastView = initial.view;
    const canvas = renderer.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute(
      'aria-label',
      'First-person view. Drag to look. Hold S to zoom at the cursor.',
    );
    canvas.setAttribute('aria-keyshortcuts', 'S');
    const cursor = new THREE.Vector2(0.5, 0.5);
    let zoomAt: THREE.Vector2 | undefined;
    let viewWidth = 1;
    let viewHeight = 1;
    const stopZoom = () => {
      zoomAt = undefined;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 's' || e.ctrlKey || e.altKey || e.metaKey)
        return;
      e.preventDefault();
      zoomAt ??= cursor.clone();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 's') stopZoom();
    };

    const hit = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      cursor.set(
        THREE.MathUtils.clamp((e.clientX - rect.left) / rect.width, 0, 1),
        THREE.MathUtils.clamp((e.clientY - rect.top) / rect.height, 0, 1),
      );
      point.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2,
      );
      ray.setFromCamera(point, camera);
      const direct = ray.intersectObjects(
        [
          ...Array.from(keys.values(), ({ target }) => target),
          ...avatarTargets,
        ],
        false,
      )[0];
      if (direct) return direct;
      const { view, inspectModule } = live.current;
      if (e.pointerType === 'touch' && view === 'machine') {
        let distance = 22;
        let nearest:
          { object: THREE.Object3D; point: THREE.Vector3 } | undefined;
        for (const [id, { target }] of keys) {
          const button = keysByPanel.get(id);
          if (
            !button?.control ||
            button.module !== inspectModule ||
            button.disabled
          )
            continue;
          const center = target.getWorldPosition(narrowTarget);
          const position = center.clone();
          center.project(camera);
          const delta = Math.hypot(
            ((center.x - point.x) * rect.width) / 2,
            ((center.y - point.y) * rect.height) / 2,
          );
          if (delta < distance) {
            distance = delta;
            nearest = { object: target, point: position };
          }
        }
        if (nearest) return nearest;
      }
      return ray.intersectObjects(bayTargets, false)[0];
    };
    const setContact = (id: string, point: THREE.Vector3) => {
      const key = keys.get(id);
      if (!key) return;
      contactId = id;
      reachedModule = keysByPanel.get(id)?.module ?? live.current.active;
      hitOffset = key.target.worldToLocal(point.clone());
      reachedAt.copy(point);
      controlAt = t;
      acceptedAt = -10;
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary) return;
      canvas.focus({ preventScroll: true });
      const target = hit(e)?.object;
      pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch };
      held = target?.userData.id ?? target?.userData.seat;
      canvas.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (
        pointer?.id === e.pointerId &&
        Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 12
      ) {
        held = undefined;
        if (live.current.view === 'seat') {
          yaw = pointer.yaw - (e.clientX - pointer.x) * 0.007;
          pitch = THREE.MathUtils.clamp(
            pointer.pitch + (e.clientY - pointer.y) * 0.007,
            -1.6,
            1.6,
          );
          lookAngles.theta = seatAngles.theta + yaw;
          lookAngles.phi = THREE.MathUtils.clamp(
            seatAngles.phi + pitch,
            0.17,
            Math.PI - 0.17,
          );
          seatLook.setFromSpherical(lookAngles).add(seated);
        }
      }
      if (e.pointerType === 'mouse') {
        const target = hit(e)?.object;
        hovered = target?.userData.id;
        canvas.style.cursor =
          target?.userData.seat ||
          (hovered && !keysByPanel.get(hovered)?.disabled)
            ? 'pointer'
            : pointer
              ? 'grabbing'
              : 'grab';
      }
    };
    const onLeave = () => {
      hovered = undefined;
      cursor.set(0.5, 0.5);
    };
    const onCancel = () => {
      pointer = undefined;
      held = undefined;
    };
    const onUp = (e: PointerEvent) => {
      if (pointer?.id !== e.pointerId) return;
      const intersection = hit(e);
      const target = intersection?.object;
      const id = target?.userData.id as string | undefined;
      const seat = target?.userData.seat as Role | undefined;
      const same = held && (held === id || held === seat);
      onCancel();
      if (!same) return;
      if (seat) {
        live.current.onLook(seat);
        return;
      }
      const button = live.current.face.buttons.find((entry) => entry.id === id);
      if (!button || !intersection) return;
      if (
        e.pointerType === 'touch' &&
        button.control &&
        (live.current.view !== 'machine' ||
          button.module !== live.current.inspectModule)
      ) {
        live.current.face.buttons
          .find(({ id }) => id === 'panel-' + button.module)
          ?.press();
        return;
      }
      if (button.disabled) return;
      if (button.control || button.id === 'service') {
        const knob = target?.userData.contact as THREE.Object3D | undefined;
        setContact(
          button.id,
          knob
            ? knob.localToWorld(new THREE.Vector3(0, 0.029, 0))
            : intersection.point,
        );
      }
      button.press();
    };

    const buildDetents = (
      surface: THREE.Group,
      knobs: Knob[],
      tracks: Layer['detents'],
      previous: Layer['detents'],
    ) => {
      knobs.length = 0;
      for (const track of tracks ?? []) {
        const { shape, x, z, radius, count, index, value } = track;
        const old = previous?.find(
          (item) => item.index === index && item.shape === shape,
        );
        const measure = (v: number) =>
          shape === 'slider'
            ? radius * ((2 * Math.max(0, v)) / (count - 1) - 1)
            : (-2 * Math.PI * Math.max(0, v)) / count;
        const frame = group(surface, x, 0, z);
        const moving = group(frame, 0, 0, 0);
        const rest = measure(old?.value ?? value);
        const target = measure(value);
        const dynamicMaterial = (tint: number) =>
          monochrome
            ? silhouetteMaterial()
            : new THREE.MeshStandardMaterial({ color: tint, roughness: 0.65 });
        const dial = (
          parent: THREE.Object3D,
          tint: number,
          r: number,
          h: number,
          y: number,
        ) => {
          const mesh = new THREE.Mesh(
            new THREE.CylinderGeometry(r, r, h, 28),
            dynamicMaterial(tint),
          );
          mesh.position.y = y;
          if (monochrome) mesh.add(outline(mesh.geometry, 0x909090));
          parent.add(mesh);
        };
        const detail = (
          parent: THREE.Object3D,
          tint: number,
          x: number,
          y: number,
          z: number,
          w: number,
          h: number,
          d: number,
        ) => {
          const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, d),
            dynamicMaterial(tint),
          );
          mesh.position.set(x, y, z);
          if (monochrome) mesh.add(outline(mesh.geometry, 0x909090));
          parent.add(mesh);
          return mesh;
        };
        if (shape === 'slider') {
          detail(frame, 0x182d2e, 0, 0.032, 0, radius * 2 + 0.2, 0.04, 0.15);
          detail(frame, 0xa58550, 0, 0.058, 0, radius * 2 + 0.07, 0.018, 0.026);
          detail(moving, 0xc39c63, 0, 0.07, 0.019, 0.159, 0.074, 0.185);
          detail(moving, 0x354c43, 0, 0.107, 0.015, 0.026, 0.012, 0.15);
          moving.position.x = rest;
        } else {
          dial(frame, 0x2a3835, radius * 1.27, 0.026, 0.021);
          dial(frame, 0x946b3e, radius * 0.81, 0.032, 0.048);
          dial(
            moving,
            shape === 'gear' ? 0xa7834b : 0x536f61,
            radius * 0.66,
            0.066,
            0.083,
          );
          if (shape === 'gear' || shape === 'rotor') {
            const teeth = shape === 'gear' ? 12 : 4;
            for (let i = 0; i < teeth; i++) {
              const a = (i / teeth) * Math.PI * 2;
              const tooth = detail(
                moving,
                shape === 'gear' ? 0xb89658 : 0xb7b38b,
                Math.sin(a) * radius * 0.63,
                0.091,
                Math.cos(a) * radius * 0.63,
                0.068,
                0.045,
                0.086,
              );
              tooth.rotation.y = a;
            }
          }
          detail(
            moving,
            0xf6c773,
            0,
            0.124,
            -radius * 0.47,
            0.041,
            0.017,
            radius * 0.43,
          );
          moving.rotation.y = rest;
        }
        knobs.push({
          movement: moving,
          target,
          slider: shape === 'slider',
        });
      }
    };

    const rebuild = (p: Props) => {
      const layers = [...p.face.modules, p.face.station];
      keysByPanel.clear();
      for (const button of p.face.buttons) keysByPanel.set(button.id, button);
      mounting.forEach((mount, index) => {
        const layer: Layer | undefined = layers[index];
        if (!layer) return;
        const signature = JSON.stringify([
          layer.buttons.map(({ disabled, ...button }) => ({
            ...button,
            disabled: button.shape === 'edge' ? disabled : undefined,
          })),
          layer.text,
          layer.detents,
          Boolean(layer.panel),
          layer.panel?.control === 'sort' ? layer.panel.values : null,
        ]);
        if (signature === mount.signature) return;
        for (const button of mount.previous?.buttons ?? [])
          keys.delete(button.id);
        disposeSurface(mount.root);
        buildDetents(
          mount.root,
          mount.knobs,
          layer.detents,
          mount.previous?.detents,
        );
        for (const item of layer.text)
          mount.root.add(worldText(item, monochrome));
        for (const button of layer.buttons) {
          const key = worldButton(
            button,
            mount.previous?.buttons.find(({ id }) => id === button.id),
            monochrome,
          );
          key.target.userData.id = button.id;
          mount.root.add(key.root);
          if (keysByPanel.has(button.id)) keys.set(button.id, key);
        }
        if (layer.panel?.control === 'sort') {
          layer.panel.values.forEach((slot, tokenIndex) => {
            if (slot < 0) return;
            const prefix = 'module-' + layer.panel!.id + '-control-';
            const token = keys.get(prefix + 'select-' + tokenIndex + '-');
            const rest = keys.get(prefix + 'place-' + slot + '-');
            if (token && rest) {
              token.root.position.copy(rest.root.position);
              token.root.position.y += 0.036;
            }
          });
        }
        mount.previous = layer;
        mount.signature = signature;
      });
    };
    const fallback = (event: Event) => {
      event.preventDefault();
      live.current.onUnavailable();
    };
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = node;
      if (!w || !h) return;
      viewWidth = w;
      viewHeight = h;
      camera.aspect = w / h;
      renderer.setSize(w, h, false);
    };
    const observer = new ResizeObserver(resize);
    node.append(canvas);
    canvas.addEventListener('keydown', onKeyDown);
    canvas.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('blur', stopZoom);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('lostpointercapture', onCancel);
    canvas.addEventListener('webglcontextlost', fallback);
    observer.observe(node);
    resize();
    let lastFrame = 0;
    let elapsed = 0;
    let samples = 0;
    renderer.setAnimationLoop((frame) => {
      if (document.visibilityState === 'hidden') {
        stopZoom();
        lastFrame = 0;
        return;
      }
      const dt = lastFrame ? Math.min(0.12, (frame - lastFrame) / 1000) : 0;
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
        try {
          rebuild(p);
        } catch {
          p.onUnavailable();
          return;
        }
        if (
          p.event === undefined &&
          previousProps &&
          p.face.modules[reachedModule]?.panel !==
            previousProps.face.modules[reachedModule]?.panel
        )
          acceptedAt = t;
        if (p.face.timer !== timerText) {
          disposeSurface(clockFace);
          timerText = p.face.timer;
          if (timerText)
            clockFace.add(
              worldText({
                x: 0,
                z: 0,
                width: 0.75,
                depth: 0.22,
                text: timerText,
                style: 'title',
              }),
            );
        }
        previousProps = p;
      }
      if (
        p.pressed &&
        p.pressed !== lastPressed &&
        keysByPanel.get(p.pressed)?.control
      ) {
        const key = keys.get(p.pressed);
        if (key)
          setContact(
            p.pressed,
            key.target.getWorldPosition(new THREE.Vector3()),
          );
      }
      lastPressed = p.pressed;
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
        heldSign?.kind === 'count' && heldSign.count > 10 ? 3 : 2.2;
      if (t - signAt >= duration) {
        playingGesture = queue.shift();
        if (playingGesture) signAt = t;
      }
      const age = t - signAt;
      const pose = playingGesture ? handPose(playingGesture.sign) : null;
      const weight = gestureWeight(
        age / (pose?.kind === 'count' && pose.count > 10 ? 3 : 2.2),
        p.reduced,
      );
      if (p.active !== page) {
        pageDirection = Math.sign(p.active - page);
        page = p.active;
        pageAt = p.bookOpen ? t : -10;
      }
      const ease = p.reduced ? 1 : 1 - Math.exp(-dt * 12);
      const reading = p.face.book && p.bookOpen;
      if (opened !== reading) {
        coverAt = t;
        opened = reading;
      }
      const turn = (t - pageAt) / 0.48;
      const unfold = (t - coverAt) / 0.6;
      const cover = !p.reduced && unfold < 1;
      binding.visible = reading || cover;
      closed.visible = !p.face.book;
      lid.visible = cover;
      lid.rotation.z = Math.PI * (reading ? unfold : 1 - unfold);
      leaf.visible = reading && !p.reduced && turn >= 0 && turn < 1;
      if (leaf.visible)
        leaf.rotation.z = Math.PI * (pageDirection > 0 ? turn : 1 - turn);
      const gesture = (side: number, poseAge = age, currentPose = pose) => {
        const pose = currentPose;
        const age = poseAge;
        const kind = pose?.kind;
        const twin = kind === 'both' || kind === 'sun' || kind === 'count';
        const raised = Boolean(kind && (twin || side === 1));
        const direction = kind === 'left' ? -1 : kind === 'right' ? 1 : 0;
        const count = pose?.kind === 'count' ? pose.count : 0;
        const beat = count > 10 ? (age < 1.5 ? 10 : count - 10) : count;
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
        if (p.event.module === reachedModule && t - controlAt < 2.5) {
          acceptedAt = t;
        }
      }
      if (p.view !== lastView) {
        yaw = 0;
        pitch = 0;
        seatLook.copy(lookFromSeat[p.role]);
        stopZoom();
        lastView = p.view;
      }
      const reaction = p.phase === 'won' ? 1 : 0;
      const touch = gestureWeight((t - touchAt) * 2, p.reduced);
      const mount = moduleMounts[p.inspectModule];
      const inspection =
        p.view === 'machine' && mount
          ? {
              eye: closeEye.set(
                machine.position.x + mount.parent!.position.x,
                1.47,
                machine.position.z + mount.parent!.position.z + 0.78,
              ),
              target: closeTarget.set(
                machine.position.x + mount.parent!.position.x,
                0.29,
                machine.position.z + mount.parent!.position.z + 0.035,
              ),
            }
          : p.view === 'book' || p.view === 'instrument'
            ? viewpoints[p.view]
            : undefined;
      const companion =
        !inspection && p.view !== 'seat'
          ? avatars.find(({ role }) => role === p.view)
          : undefined;
      desiredEye.copy(inspection?.eye ?? seated);
      if (inspection) {
        desiredLook.copy(inspection.target);
      } else if (companion) {
        desiredLook.copy(companion.root.position);
        desiredLook.y = 1.17;
      } else {
        desiredLook.copy(seatLook);
      }
      const cameraEase = p.reduced ? 1 : 1 - Math.exp(-dt * 8);
      camera.position.lerp(desiredEye, cameraEase);
      cameraLook.lerp(desiredLook, cameraEase);
      camera.lookAt(cameraLook);
      const fov =
        p.view === 'book'
          ? 50
          : p.view === 'machine'
            ? 43
            : p.view === 'seat' && p.role === 'deaf'
              ? 56
              : 49;
      const horizontal =
        p.view === 'book'
          ? 1.4
          : p.view === 'machine'
            ? 1.39
            : p.view === 'instrument'
              ? 1.24
              : p.view === 'seat'
                ? p.role === 'blind'
                  ? (caseWidth + 0.96) / 3.82
                  : (caseWidth + 0.48) / 4.22
                : 1.07;
      const fitted = THREE.MathUtils.radToDeg(
        2 * Math.atan(horizontal / (2 * camera.aspect)),
      );
      const targetFov = Math.max(fov, Math.min(114, fitted));
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, cameraEase);
      if (zoomAt) {
        const crop = 0.625;
        camera.setViewOffset(
          viewWidth,
          viewHeight,
          (1 - crop) * viewWidth * zoomAt.x,
          (1 - crop) * viewHeight * zoomAt.y,
          viewWidth * crop,
          viewHeight * crop,
        );
      } else if (camera.view?.enabled) {
        camera.clearViewOffset();
      } else {
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();

      for (const { knobs } of mounting)
        for (const { movement, target, slider } of knobs) {
          if (slider)
            movement.position.x = THREE.MathUtils.lerp(
              movement.position.x,
              target,
              ease,
            );
          else {
            const diff = Math.atan2(
              Math.sin(target - movement.rotation.y),
              Math.cos(target - movement.rotation.y),
            );
            movement.rotation.y += diff * ease;
          }
        }

      const elapsedTouch = t - controlAt;
      const elapsedAccept = t - acceptedAt;
      const awaiting =
        elapsedTouch >= 0 && elapsedTouch < 1.35 && acceptedAt < controlAt;
      const contacted =
        elapsedAccept >= 0 && elapsedAccept < 0.52 && elapsedTouch < 2.6;
      const approach = p.reduced
        ? 1
        : THREE.MathUtils.smoothstep(elapsedTouch, 0, 0.13);
      const recoil =
        contacted && !p.reduced
          ? 1 - THREE.MathUtils.smoothstep(elapsedAccept, 0.29, 0.52)
          : awaiting && !p.reduced
            ? 1 - THREE.MathUtils.smoothstep(elapsedTouch, 1.14, 1.35)
            : 1;
      const reach =
        p.role === 'blind' && (awaiting || contacted) ? approach * recoil : 0;
      for (const [id, key] of keys) {
        key.update(
          id === hovered || id === p.focused,
          id === contactId
            ? contacted
              ? Math.max(0, 1 - elapsedAccept * 4)
              : reach * 0.44
            : Number(id === held || id === p.pressed) * 0.3,
          ease,
          keysByPanel.get(id)?.disabled,
        );
      }
      avatars.forEach(({ role, root, yaw, head, mouth, eyes, arms }, i) => {
        const expressive =
          playingGesture?.from === role ? weight * (1 - reaction) : 0;
        const acting = role === 'blind' ? touch : 0;
        const amplitude = p.reduced ? 0 : 1;
        root.position.y = 0.1 + amplitude * 0.013 * Math.sin(t * 2 + i);
        const [x, , z] = playingGesture
          ? seats[playingGesture.to]
          : seats[p.role];
        const facing = Math.atan2(x - root.position.x, z - root.position.z);
        const delta = Math.atan2(
          Math.sin(facing - yaw),
          Math.cos(facing - yaw),
        );
        root.rotation.y = yaw + delta * expressive;
        head.rotation.z = amplitude * 0.027 * Math.sin(t * 1.6 + i);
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
            (direction * 0.98 + side * 0.43) * raisedWeight,
            ease,
          );
          arm.rotation.z = side * 0.19 * raisedWeight;
          hand.wrist.rotation.z = wrist * raisedWeight;
          hand.wrist.rotation.x = 0.35 * raisedWeight;
          shapeHand(
            hand,
            reaction ? 'open' : shape,
            Math.max(raisedWeight, reaction),
          );
        });
      });
      sleeve.visible =
        reach > 0.015 && (p.view === 'seat' || p.view === 'machine');
      if (sleeve.visible) {
        const key = contactId ? keys.get(contactId) : undefined;
        reachEnd.copy(reachedAt);
        if (key && hitOffset) {
          const knob = key.target.userData.contact as
            THREE.Object3D | undefined;
          if (knob) knob.localToWorld(reachEnd.set(0, 0.029, 0));
          else key.target.localToWorld(reachEnd.copy(hitOffset));
        }
        cameraWide.set(1, 0, 0).applyQuaternion(camera.quaternion);
        reachStart.copy(camera.position).addScaledVector(cameraWide, 0.35);
        reachStart.y -= 0.56;
        wristStart.copy(reachStart).lerp(reachEnd, reach);
        quaternion.setFromUnitVectors(
          forward,
          vector.copy(reachEnd).sub(reachStart).normalize(),
        );
        handInView.visible = true;
        handInView.quaternion.copy(quaternion);
        handInView.position
          .copy(wristStart)
          .sub(
            vector
              .copy(finger)
              .multiply(handInView.scale)
              .applyQuaternion(quaternion),
          );
        sleeve.position.copy(reachStart).lerp(handInView.position, 0.49);
        vector.copy(handInView.position).sub(reachStart);
        sleeve.scale.z = Math.max(0.015, vector.length() * 0.55);
        sleeve.quaternion.setFromUnitVectors(forward, vector.normalize());
        shapeHand(localHands[1], 'point', 1);
      } else {
        handInView.visible = false;
      }
      if (playingGesture?.from === p.role && !sleeve.visible) {
        localHands.forEach((hand, i) => {
          const side = i ? 1 : -1;
          const { raised, shape, direction, wrist, pitch } = gesture(side);
          hand.wrist.visible = raised && weight > 0.04;
          hand.wrist.position
            .copy(camera.position)
            .add(
              vector
                .set(side * 0.39, -0.73 + weight * 0.39, -0.85)
                .applyQuaternion(camera.quaternion),
            );
          hand.wrist.quaternion
            .copy(camera.quaternion)
            .multiply(
              quaternion.setFromEuler(
                new THREE.Euler(pitch * 0.64, direction * 0.5, wrist),
              ),
            );
          shapeHand(hand, shape, weight);
        });
      } else {
        localHands[0].wrist.visible = false;
      }
      renderer.render(scene, camera);
    });
    return () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      canvas.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('blur', stopZoom);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      renderer.domElement.removeEventListener('pointercancel', onCancel);
      renderer.domElement.removeEventListener('lostpointercapture', onCancel);
      renderer.domElement.removeEventListener('webglcontextlost', fallback);
      renderer.domElement.remove();
      mounting.forEach(({ root }) => disposeSurface(root));
      bayTargets.forEach(({ material }) =>
        (material as THREE.Material).dispose(),
      );
      disposeSurface(clockFace);
      silhouette.dispose();
      rim.dispose();
      sceneryLine.dispose();
      caseLine.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((mat) => mat.dispose());
      renderer.dispose();
    };
  }, [props.role]);
  return <div ref={host} aria-hidden='true' className={styles.canvas} />;
}
