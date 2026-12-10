import * as React from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import styles from './tools.module.css';

import type { Role } from '@/features/games/logic/monkeys-config';

import { cabinWindow } from './cabin-window';
import {
  advanceEmote,
  gestureWeight,
  handPose,
  type HeldPose,
} from './gestures';
import { caseSlots, stageLayout } from './scene-layout';
import type { Cabin, Signal } from './shared';
import type { SceneButton, stationFace } from './station-face';
import type { View } from './WorkshopStage';
import {
  disposeSurface,
  outline,
  type Palette,
  silhouetteMaterial,
  worldButton,
  worldText,
} from './world-surface';

interface Props {
  cabin?: Cabin;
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
  speakers?: readonly Role[];
  powerInterrupted?: boolean;
  palette?: Palette;
  reduced: boolean;
  lobby?: { roles: readonly Role[]; joined: readonly boolean[] };
  onUnavailable: () => void;
}

export default function WorkshopScene(props: Props) {
  const host = React.useRef<HTMLDivElement>(null);
  const lobbyMode = Boolean(props.lobby);
  const airborne = props.cabin === 'plane';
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
        antialias: monochrome,
        powerPreference: 'low-power',
      });
    } catch {
      live.current.onUnavailable();
      return;
    }
    let quality = Math.min(window.devicePixelRatio, 1.25);
    renderer.setPixelRatio(quality);
    renderer.setClearColor(monochrome ? 0x000000 : 0x37678c);
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(monochrome ? 0x000000 : 0x37678c, 8, 20);
    const camera = new THREE.PerspectiveCamera(57, 1, 0.1, 35);
    scene.add(new THREE.HemisphereLight(0xffeed3, 0x5f85a6, 1.9));
    const key = new THREE.DirectionalLight(0xffd3a8, 2.4);
    key.position.set(-4, 7, 4);
    const fill = new THREE.DirectionalLight(0xa8d9fc, 0.7);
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
      wood: 0xb57943,
      teal: 0x397b75,
      cream: 0xfff1d8,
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
      bevel = Math.min(0.09, h / 3),
    ) => {
      const geometry = new RoundedBoxGeometry(
        w,
        h,
        d,
        bevel > 0.09 ? 3 : 2,
        bevel,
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
        const contour = new THREE.LineSegments(
          edges,
          scenery ? sceneryLine : caseLine,
        );
        if (!scenery) contour.scale.setScalar(1.003);
        mesh.add(contour);
      }
      return mesh;
    };
    const tube = (
      parent: THREE.Object3D,
      tint: number,
      radius: number,
      points: readonly [number, number, number][],
    ) => {
      const curve = new THREE.CatmullRomCurve3(
        points.map((point) => new THREE.Vector3(...point)),
      );
      const geometry = new THREE.TubeGeometry(curve, 16, radius, 8);
      geometries.add(geometry);
      const mesh = new THREE.Mesh(geometry, material(tint));
      parent.add(mesh);
      return mesh;
    };
    const makeHand = (parent: THREE.Object3D, skin: number) => {
      const wrist = group(parent, 0, 0, 0);
      ball(wrist, skin, 0, 0, 0.075, 0.163, 0.104, 0.15);
      ball(wrist, 0xe8e1d2, 0, 0.057, 0.081, 0.116, 0.052, 0.108);
      const fingers = [-0.1, -0.036, 0.036, 0.1].map((x, index) => {
        const base = group(wrist, x, 0, 0.15);
        const length = [0.125, 0.142, 0.126, 0.092][index];
        const joint = length / 3;
        const middle = group(base, 0, 0, joint);
        const tip = group(middle, 0, 0, joint);
        for (const [i, part] of [base, middle, tip].entries()) {
          ball(
            part,
            skin,
            0,
            0,
            joint * 0.48,
            0.032 - i * 0.003,
            0.033 - i * 0.002,
            joint * 0.78,
          );
        }
        return { base, middle, tip };
      });
      const thumb = group(wrist, -0.115, 0, 0.076);
      ball(thumb, skin, -0.048, 0, 0.035, 0.072, 0.043, 0.051).rotation.y =
        0.45;
      return { wrist, fingers, thumb };
    };

    const seats = {
      blind: stageLayout.seats.blind.eye,
      deaf: stageLayout.seats.deaf.eye,
      mute: stageLayout.seats.mute.eye,
    };
    const seated = new THREE.Vector3(...seats[initial.role]);
    const lookFromSeat = {
      blind: new THREE.Vector3(...stageLayout.seats.blind.look),
      deaf: new THREE.Vector3(...stageLayout.seats.deaf.look),
      mute: new THREE.Vector3(...stageLayout.seats.mute.look),
    };
    const viewpoints = {
      instrument: new THREE.Vector3(-2.4, 0.64, -0.2),
      book: new THREE.Vector3(...stageLayout.book.center),
    };

    const windowMaterial = monochrome ? null : cabinWindow();
    box(scene, 0x223144, 0, stageLayout.floor - 0.13, 0, 14, 0.26, 14);
    for (const x of [-4.4, 0, 4.4])
      box(scene, 0x3c5361, x, stageLayout.floor + 0.008, 0, 0.025, 0.014, 13);

    const wall = (rotation: number, x: number, z: number) => {
      const cabin = group(scene, x, 0, z);
      cabin.rotation.y = rotation;
      box(cabin, 0x37678c, 0, 1.55, -0.22, 14.1, 6.52, 0.36);
      box(cabin, 0x26384b, 0, -2.64, -0.22, 14.1, 1.94, 0.36);
      box(cabin, 0x54717b, 0, -0.68, -0.012, 14.1, 1.56, 0.11);
      box(cabin, 0xc48a5a, 0, 0.12, 0.057, 14.1, 0.082, 0.13);
      for (const rib of [-4.45, 4.45])
        box(cabin, 0x25475e, rib, 1.32, 0.067, 0.25, 5.18, 0.23);
      return cabin;
    };
    const forwardWall = wall(0, 0, -6.83);
    const port = wall(Math.PI / 2, -6.83, 0);
    const starboard = wall(-Math.PI / 2, 6.83, 0);
    const aft = wall(Math.PI, 0, 6.83);
    box(scene, 0x4a6378, 0, 4.86, 0, 14, 0.18, 14);

    const addWindow = (
      parent: THREE.Object3D,
      x: number,
      y: number,
      w: number,
      h: number,
    ) => {
      box(parent, 0x132a3d, x, y, 0.056, w + 0.36, h + 0.34, 0.18);
      box(parent, 0xc9a675, x, y, 0.157, w + 0.19, h + 0.17, 0.075);
      if (windowMaterial) {
        const pane = new THREE.PlaneGeometry(w, h);
        geometries.add(pane);
        const view = new THREE.Mesh(pane, windowMaterial);
        view.position.set(x, y, 0.203);
        parent.add(view);
      } else {
        box(parent, 0x557585, x, y, 0.206, w, h, 0.027);
      }
      box(parent, 0x204352, x, y - h / 2 - 0.13, 0.3, w + 0.31, 0.13, 0.33);
      for (const seam of [-0.25, 0.25])
        box(parent, 0x244252, x + seam * w, y, 0.234, 0.065, h, 0.06);
    };
    if (airborne) {
      for (const wall of [port, starboard, forwardWall, aft]) {
        for (const x of [-2.6, 0, 2.6]) {
          addWindow(wall, x, 2.02, 1.17, 1.42);
          box(wall, 0x427480, x, 3.22, 0.43, 2.34, 0.46, 0.82);
          box(wall, 0xd7a968, x, 3.15, 0.89, 0.37, 0.06, 0.03);
        }
      }
    } else {
      addWindow(forwardWall, 0, 2.04, 7.25, 2.22);
      addWindow(port, 0.5, 2.02, 4.7, 1.93);
      addWindow(starboard, -0.5, 2.02, 4.7, 1.93);
      addWindow(aft, 0, 2.15, 6.7, 1.97);
      for (const [wall, center, width] of [
        [forwardWall, 0, 7.25],
        [aft, 0, 6.7],
        [port, 0.5, 4.7],
        [starboard, -0.5, 4.7],
      ] as const) {
        box(wall, 0x8e7153, center, 3.31, 0.32, width + 0.53, 0.088, 0.088);
        for (const side of [-1, 1]) {
          const curtain = group(
            wall,
            center + side * (width / 2 - 0.39),
            2.13,
            0.35,
          );
          for (const fold of [-2, -1, 0, 1, 2]) {
            ball(
              curtain,
              fold % 2 ? 0xb8413c : 0x913536,
              fold * 0.18,
              0.02,
              0.049,
              0.149,
              1.07,
              0.12,
            );
          }
          box(curtain, 0xd18d57, 0, -0.18, 0.08, 0.91, 0.09, 0.12);
        }
      }
      tube(scene, 0x262b2c, 0.036, [
        [-4.64, 4.75, -5.9],
        [-4.54, 4.47, -3.2],
        [-4.41, 4.57, 0.25],
        [-4.47, 4.39, 3.3],
        [-4.6, 4.69, 5.8],
      ]);
      tube(scene, 0xbb913a, 0.034, [
        [-4.48, 4.74, -5.9],
        [-4.39, 4.52, -3.2],
        [-4.25, 4.59, 0.25],
        [-4.31, 4.42, 3.3],
        [-4.45, 4.7, 5.8],
      ]);
    }

    const locker = group(forwardWall, 3.43, -0.75, 0.57);
    box(locker, 0x274c62, 0, 0, 0, 1.32, 1.48, 0.95);
    box(locker, 0x5b7d83, 0, 0, 0.49, 1.17, 1.3, 0.055);
    box(locker, 0xd4a26d, -0.39, 0.15, 0.558, 0.11, 0.4, 0.085);
    const shelf = group(port, -2.95, -0.15, 0.41);
    box(shelf, 0x233b4f, 0, 0, 0, 2.5, 0.13, 0.83);
    for (let i = 0; i < 3; i++) {
      box(
        shelf,
        [0xd68a58, 0x587a87, 0xdab885][i],
        -0.69 + i * 0.67,
        0.24,
        0,
        0.56,
        0.42,
        0.56,
      );
    }
    const radio = group(starboard, -2.85, -0.61, 0.76);
    box(radio, 0xa36f42, 0, -0.46, 0, 2.22, 0.19, 1.02);
    box(radio, 0x4c665a, 0, 0.04, 0, 1.83, 0.65, 0.69, 0.14);
    box(radio, 0x2b3431, 0, 0.04, 0.34, 1.63, 0.5, 0.052);
    for (let i = 0; i < 5; i++)
      box(radio, 0x75827a, 0.28, -0.105 + i * 0.068, 0.374, 0.75, 0.024, 0.014);
    ball(radio, 0xd9c797, -0.53, 0.075, 0.39, 0.14, 0.14, 0.042);
    tube(radio, 0xb1aa87, 0.023, [
      [0.61, 0.32, -0.22],
      [0.85, 0.87, -0.28],
      [1.02, 1.16, -0.3],
    ]);
    const screen = group(forwardWall, -3.28, -0.27, 1.05);
    screen.rotation.y = 0.25;
    box(screen, 0xa16c44, 0, -0.64, 0, 1.92, 0.16, 1.24);
    box(screen, 0x625c4f, 0, 0.02, 0, 1.57, 1.08, 0.86, 0.15);
    box(screen, 0x273d42, 0, 0.02, 0.39, 1.29, 0.87, 0.18, 0.08);
    box(screen, 0x627d69, -0.07, 0.035, 0.493, 1.0, 0.65, 0.033, 0.014);
    for (const x of [-1.8, 1.8]) {
      box(scene, 0x35475c, x, 4.51, 0.7, 0.09, 0.53, 0.09);
      box(scene, 0xb36f47, x, 4.22, 0.7, 1.16, 0.15, 0.58);
      box(scene, 0xffdc9b, x, 4.13, 0.7, 0.94, 0.04, 0.43);
    }

    const table = lobbyMode ? group(scene, 0, 0.53, 1.55) : scene;
    const tableWidth = lobbyMode ? 8.84 : stageLayout.table.width;
    const tableDepth = lobbyMode ? 5.12 : stageLayout.table.depth;
    box(table, color.wood, 0, -0.159, 0, tableWidth, 0.32, tableDepth);
    box(
      table,
      0x254b51,
      0,
      -0.043,
      0,
      tableWidth - 0.34,
      0.091,
      tableDepth - 0.24,
    );
    box(
      table,
      0x457951,
      0,
      -0.011,
      0,
      tableWidth - 0.6,
      0.023,
      tableDepth - 0.51,
    );
    for (const x of [-2.55, 2.55]) {
      box(
        table,
        0x5b5b57,
        x,
        stageLayout.floor / 2,
        0,
        0.22,
        -stageLayout.floor,
        2.54,
      );
      box(table, 0x263949, x, stageLayout.floor + 0.065, 0, 0.39, 0.13, 3.23);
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

    const {
      base,
      hinge: lidHinge,
      width: caseWidth,
      depth: caseDepth,
      lidHeight,
      lidThickness,
      wall: shellWall,
      radius,
      inset,
      lidOpening,
    } = stageLayout.suitcase;
    const machine = group(scene, base[0], base[1] - 0.35, base[2]);
    machine.visible = !lobbyMode;
    const shell = 0x666a68;
    const liner = 0x303b3b;
    const hardware = 0x999d97;
    box(machine, 0x404644, 0, 0.119, 0, caseWidth, 0.238, caseDepth, radius);
    box(
      machine,
      liner,
      0,
      0.207,
      0,
      caseWidth - shellWall * 1.6,
      0.05,
      caseDepth - shellWall * 1.6,
      0.024,
    );

    const trace = (
      path: THREE.Path,
      width: number,
      depth: number,
      r: number,
    ) => {
      const x = width / 2;
      const y = depth / 2;
      path.moveTo(-x + r, -y);
      path.lineTo(x - r, -y);
      path.quadraticCurveTo(x, -y, x, -y + r);
      path.lineTo(x, y - r);
      path.quadraticCurveTo(x, y, x - r, y);
      path.lineTo(-x + r, y);
      path.quadraticCurveTo(-x, y, -x, y - r);
      path.lineTo(-x, -y + r);
      path.quadraticCurveTo(-x, -y, -x + r, -y);
    };
    const profile = new THREE.Shape();
    trace(profile, caseWidth - 0.05, caseDepth - 0.05, radius);
    const hollow = new THREE.Path();
    trace(
      hollow,
      caseWidth - 2 * shellWall,
      caseDepth - 2 * shellWall,
      radius * 0.6,
    );
    profile.holes.push(hollow);
    const lip = new THREE.ExtrudeGeometry(profile, {
      depth: inset - 0.033,
      bevelEnabled: true,
      bevelThickness: 0.023,
      bevelSize: 0.025,
      bevelSegments: 2,
      curveSegments: 6,
    });
    geometries.add(lip);
    const rimMesh = new THREE.Mesh(lip, material(shell));
    rimMesh.rotation.x = -Math.PI / 2;
    rimMesh.position.y = 0.216;
    if (monochrome) {
      const edges = new THREE.EdgesGeometry(lip, 35);
      geometries.add(edges);
      rimMesh.add(new THREE.LineSegments(edges, caseLine));
    }
    machine.add(rimMesh);

    for (const side of [-1, 1]) {
      for (const end of [-1, 1])
        box(
          machine,
          0x222a29,
          side * 1.6,
          0.035,
          end * 1.14,
          0.34,
          0.1,
          0.28,
          0.045,
        );
      box(
        machine,
        0x414847,
        side * 1.23,
        0.229,
        caseDepth / 2 + 0.013,
        0.43,
        0.22,
        0.19,
      );
      box(
        machine,
        hardware,
        side * 1.23,
        0.268,
        caseDepth / 2 + 0.103,
        0.3,
        0.15,
        0.082,
      );
      box(
        machine,
        0x354043,
        side * 1.23,
        0.276,
        caseDepth / 2 + 0.147,
        0.19,
        0.047,
        0.015,
      );
    }
    tube(machine, 0x292f2d, 0.071, [
      [-0.52, 0.135, caseDepth / 2 - 0.03],
      [-0.47, 0.13, caseDepth / 2 + 0.3],
      [0, 0.13, caseDepth / 2 + 0.35],
      [0.47, 0.13, caseDepth / 2 + 0.3],
      [0.52, 0.135, caseDepth / 2 - 0.03],
    ]);

    const lidFrame = group(
      machine,
      0,
      lidHinge[1] - machine.position.y,
      lidHinge[2] - machine.position.z,
    );
    lidFrame.rotation.x = Math.PI - lidOpening;
    const lidBlocker = box(
      lidFrame,
      shell,
      0,
      0,
      -lidHeight / 2,
      caseWidth,
      lidThickness,
      lidHeight,
      radius,
    );
    box(
      lidFrame,
      0x424b49,
      0,
      -0.142,
      -lidHeight / 2,
      caseWidth - 0.28,
      0.066,
      lidHeight - 0.28,
      0.035,
    );
    for (const side of [-1, 1]) {
      const rib = box(
        lidFrame,
        0x4b5551,
        side * 0.74,
        -0.183,
        -lidHeight * 0.49,
        0.14,
        0.11,
        lidHeight * 0.68,
        0.05,
      );
      rib.rotation.y = side * 0.24;
    }
    box(
      lidFrame,
      0x333e39,
      0,
      -0.204,
      -lidHeight * 0.4,
      1.19,
      0.11,
      0.49,
      0.043,
    );
    box(
      lidFrame,
      hardware,
      0,
      0.128,
      -lidHeight / 2,
      caseWidth - 0.34,
      0.1,
      lidHeight - 0.34,
      0.049,
    );
    box(
      lidFrame,
      liner,
      0,
      0.171,
      -lidHeight / 2,
      caseWidth - 0.52,
      0.047,
      lidHeight - 0.52,
      0.023,
    );
    box(lidFrame, 0x435050, 0, 0.205, -2.27, 3.34, 0.07, 0.42, 0.032);
    const timerHousing = group(lidFrame, 0, 0.22, -1.49);
    box(timerHousing, 0x232c2a, 0, 0.06, 0, 2.3, 0.205, 1.1, 0.09);
    box(timerHousing, 0x929487, 0, 0.157, 0, 2.05, 0.097, 0.89, 0.045);
    box(timerHousing, 0x26382a, 0, 0.194, 0, 1.86, 0.063, 0.74, 0.031);
    const clockFace = group(timerHousing, 0, 0.195, 0);
    const barrel = new THREE.CylinderGeometry(0.145, 0.145, 0.59, 16);
    geometries.add(barrel);
    for (const x of [-1.3, 0, 1.3]) {
      const joint = new THREE.Mesh(barrel, material(0x424946));
      joint.rotation.z = Math.PI / 2;
      joint.position.set(x, lidFrame.position.y, lidFrame.position.z + 0.03);
      machine.add(joint);
    }
    for (const [lane, tint] of [0xcd5a4a, 0xdbb84d, 0x5188ba].entries()) {
      const z = -0.88 + lane * 0.1;
      const end = 1.43 + lane * 0.14;
      tube(lidFrame, tint, 0.036, [
        [-end, 0.235, z - 0.64],
        [-end, 0.246, z - 0.11],
        [-end + 0.17, 0.252, z],
        [end - 0.17, 0.252, z],
        [end, 0.246, z - 0.11],
        [end, 0.235, z - 0.64],
      ]);
    }
    for (const side of [-1, 1]) {
      box(
        lidFrame,
        0x222f2e,
        side * 1.64,
        0.245,
        -1.44,
        0.39,
        0.12,
        1.33,
        0.05,
      );
      for (const z of [-0.83, -2.51])
        ball(lidFrame, hardware, side * 1.77, 0.23, z, 0.057, 0.027, 0.057);
    }
    const slots = caseSlots(initial.face.modules.length);
    const coverInsert = (
      x: number,
      z: number,
      width: number,
      depth: number,
    ) => {
      box(machine, 0x414c4b, x, 0.26, z, width, 0.1, depth, 0.045);
      if (depth < 0.35) return;
      for (const offset of [-0.15, 0, 0.15])
        box(
          machine,
          0x4e5957,
          x,
          0.32,
          z + offset * depth,
          width * 0.66,
          0.036,
          0.056,
        );
    };
    if (slots.length === 1) {
      for (const side of [-1, 1]) coverInsert(side * 1.47, 0, 0.82, 2.76);
    }
    if (slots.length > 0) {
      const inside = caseDepth / 2 - shellWall;
      const occupied = Math.max(
        ...slots.map(({ z, scale }) => Math.abs(z) + 0.715 * scale),
      );
      const width = slots.length === 1 ? 1.98 : 3.81;
      for (const side of [-1, 1])
        coverInsert(
          0,
          (side * (inside + occupied)) / 2,
          width,
          inside - occupied - 0.115,
        );
    }
    if (slots.length === 5) {
      const { z, scale } = slots[4];
      const inside = caseWidth / 2 - shellWall;
      const occupied = slots[4].x + 1.215 * scale;
      for (const side of [-1, 1])
        coverInsert(
          (side * (inside + occupied)) / 2,
          z,
          inside - occupied - 0.11,
          1.43 * scale,
        );
    }
    const bayTargets: THREE.Mesh[] = [];
    const moduleMounts = slots.map(({ x, z, scale }, index) => {
      const mount = group(machine, x, 0.283, z);
      mount.scale.setScalar(scale);
      const family = initial.face.modules[index]?.family;
      const faceplates: Partial<Record<NonNullable<typeof family>, number>> = {
        M29: 0x465f67,
        M30: 0x3a6071,
        M31: 0x536a7b,
        M32: 0x65737e,
        M33: 0x465a66,
        M34: 0x425865,
        M35: 0x647582,
        M36: 0x435d69,
        M37: 0x51616f,
        M38: 0x344d5b,
        M39: 0x545974,
        M40: 0x485d6d,
        M41: 0x4c657e,
        M42: 0x476762,
        M43: 0x55685b,
        M44: 0x5d685f,
        M45: 0x67554c,
        M46: 0x506d68,
      };
      const faceplate = family ? faceplates[family] : undefined;
      box(mount, 0x243642, 0, -0.078, 0, 2.43, 0.175, 1.43, 0.075);
      box(mount, faceplate ?? 0x526a7c, 0, -0.031, 0, 2.34, 0.103, 1.36, 0.048);
      box(mount, 0x455b6a, 0, 0.009, 0.015, 2.15, 0.035, 1.15, 0.01);
      if (faceplate) {
        for (const side of [-1, 1])
          box(mount, faceplate, side * 1.121, 0.028, 0.02, 0.072, 0.042, 0.93);
      }
      const fastener = 0xc2b8a5;
      for (const x of [-1.11, 1.11]) {
        for (const z of [-0.62, 0.62])
          ball(mount, fastener, x, 0.027, z, 0.033, 0.014, 0.033);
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

    const console = group(scene, -2.4, 0, -0.2);
    console.visible =
      !lobbyMode &&
      !(
        slots.length === 1 &&
        initial.face.modules[0]?.text.some(({ style }) => style === 'lamp')
      );
    console.rotation.y = -1.1;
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
    const book = group(scene, ...stageLayout.book.center);
    book.scale.setScalar(stageLayout.book.scale);
    book.visible = !lobbyMode && !monochrome;
    book.rotation.set(0.36, Math.PI, 0, 'YXZ');
    box(book, 0x233c4e, 0, -0.055, 0, 2.48, 0.11, 1.58);
    if (!lobbyMode) {
      box(scene, 0x344e54, 0, 0.22, -2.35, 2.42, 0.44, 1.1);
      box(scene, 0x344e54, 0, 0.52, -2.03, 2.42, 0.43, 0.35);
    }
    const closed = group(book, 0.58, 0, 0);
    box(closed, 0x653f32, 0, 0.039, 0, 1.18, 0.075, 1.47);
    box(closed, 0xd0aa75, 0, 0.067, 0, 1.105, 0.066, 1.408);
    box(closed, 0x285062, 0, 0.116, 0, 1.2, 0.087, 1.48);
    for (const z of [-0.52, -0.31, 0.33, 0.55])
      box(closed, 0xab6a45, 0.562, 0.08, z, 0.088, 0.1, 0.061);
    const binding = group(book, 0, 0, 0);
    box(binding, 0x528c9c, 0, 0.039, 0, 2.36, 0.075, 1.5);
    for (const side of [-1, 1]) {
      box(binding, 0xd7b182, side * 0.59, 0.076, 0, 1.14, 0.065, 1.459);
      for (const y of [0.058, 0.071, 0.084, 0.097])
        box(binding, 0xbb925f, side * 1.158, y, 0, 0.007, 0.003, 1.39);
    }
    box(binding, 0x906840, 0, 0.105, 0, 0.041, 0.02, 1.42);
    const lid = group(binding, 0, 0.131, 0);
    box(lid, 0x285062, 0.59, 0, 0, 1.19, 0.077, 1.47);
    const leaf = group(binding, 0, 0.121, 0);
    box(leaf, 0xf6e3be, 0.572, 0, 0, 1.144, 0.011, 1.455);
    const hinge = new THREE.TorusGeometry(0.091, 0.024, 8, 16);
    geometries.add(hinge);
    for (const [index, z] of [-0.57, -0.21, 0.21, 0.57].entries()) {
      const ring = new THREE.Mesh(
        hinge,
        material([0x4b926d, 0xefac58, 0x5a76b1, 0xcf6362][index]),
      );
      ring.position.set(0, 0.105, z);
      binding.add(ring);
    }

    const station = group(initial.role === 'mute' ? book : instrument, 0, 0, 0);
    const stations: Role[] = ['blind', 'deaf', 'mute'];
    const crew = {
      blind: { fur: 0x885234, suit: 0x305c69, trim: 0xde6c57 },
      deaf: { fur: 0x704d41, suit: 0xc1834c, trim: 0x9c3e55 },
      mute: { fur: 0x9e6643, suit: 0x437769, trim: 0xdbc091 },
    } as const;
    for (const [index, role] of stations.entries()) {
      const [x, , z] = seats[role];
      const chair = lobbyMode
        ? group(scene, (index - 1) * 2.66, -1.01, -2.0)
        : group(scene, x, stageLayout.floor, z);
      chair.rotation.y = lobbyMode ? 0 : Math.atan2(-x, -z);
      const seatHeight = lobbyMode ? 0.82 : 3.67;
      box(chair, 0x283e46, 0, seatHeight - 0.13, 0, 1.54, 0.21, 1.3);
      box(chair, 0x759286, 0, seatHeight, 0, 1.48, 0.16, 1.22, 0.075);
      box(chair, 0x425b5e, 0, seatHeight + 0.47, -0.62, 1.54, 1.11, 0.21, 0.1);
      box(chair, 0xc58b65, 0, seatHeight + 0.7, -0.5, 1.4, 0.087, 0.065);
      for (const side of [-1, 1]) {
        box(
          chair,
          0x537787,
          side * 0.62,
          seatHeight / 2,
          0.43,
          0.14,
          seatHeight,
          0.14,
        );
        box(
          chair,
          0x537787,
          side * 0.62,
          seatHeight / 2,
          -0.52,
          0.14,
          seatHeight,
          0.14,
        );
      }
      if (!lobbyMode)
        box(chair, 0x536b67, 0, seatHeight - 0.96, 0.56, 1.45, 0.12, 0.29);
    }
    const avatars = stations
      .filter((role) => lobbyMode || role !== initial.role)
      .map((role) => {
        const { fur: skin, suit, trim } = crew[role];
        const [x, , z] = seats[role];
        const yaw = Math.atan2(-x, -z);
        const root = group(scene, x, lobbyMode ? 0.13 : 0.56, z);
        root.rotation.y = yaw;
        root.scale.setScalar(lobbyMode ? 1.03 : 1.04);
        const tail = ball(root, skin, 0.42, 0.19, -0.32, 0.3, 0.062, 0.075);
        tail.rotation.z = 0.62;
        ball(root, 0x2c4345, 0, -0.18, -0.04, 0.56, 0.3, 0.43);
        for (const side of [-1, 1]) {
          ball(root, suit, side * 0.32, -0.2, 0.28, 0.25, 0.24, 0.45);
          ball(root, 0x2c4345, side * 0.32, -0.49, 0.61, 0.15, 0.29, 0.17);
          ball(root, trim, side * 0.32, -0.76, 0.68, 0.204, 0.148, 0.3);
        }
        ball(root, suit, 0, 0.38, -0.02, 0.72, 0.56, 0.46);
        ball(root, skin, 0, 0.87, 0.09, 0.38, 0.3, 0.35);
        ball(root, trim, 0, 0.68, 0.16, 0.5, 0.145, 0.36);
        ball(root, color.cream, 0, 0.32, 0.389, 0.42, 0.317, 0.105);
        const sash = box(root, trim, -0.13, 0.49, 0.479, 0.13, 0.38, 0.035);
        sash.rotation.z = -0.43;
        box(root, 0x364453, 0.14, 0.48, 0.441, 0.112, 0.082, 0.025);
        const head = group(root, 0, 1.33, 0.16);
        for (const i of [-1, 0, 1]) {
          const tuft = ball(
            head,
            skin,
            i * 0.12 + 0.07,
            0.63 - Math.abs(i) * 0.085,
            0.01,
            0.14,
            0.17 - Math.abs(i) * 0.035,
            0.11,
          );
          tuft.rotation.z = -0.4 - i * 0.21;
        }
        ball(head, skin, 0, 0, 0, 0.663, 0.635, 0.51);
        for (const side of [-1, 1]) {
          ball(head, skin, side * 0.64, 0.084, -0.023, 0.235, 0.262, 0.151);
          ball(head, 0xd39874, side * 0.688, 0.082, 0.081, 0.142, 0.172, 0.063);
          ball(head, 0xcfa181, side * 0.22, 0.009, 0.395, 0.25, 0.28, 0.13);
        }
        ball(head, 0xf3ca9d, 0, -0.169, 0.459, 0.393, 0.223, 0.155);
        const eyes = [-1, 1].map((side) => {
          const eyeset = group(head, side * 0.19, 0.117, 0.474);
          ball(eyeset, 0xffeedc, 0, 0, 0, 0.119, 0.138, 0.05);
          ball(
            eyeset,
            color.dark,
            side * -0.018,
            -0.013,
            0.041,
            0.055,
            0.073,
            0.024,
          );
          ball(eyeset, 0xfdf1d1, -0.016, 0.017, 0.061, 0.021, 0.025, 0.009);
          const brow = ball(
            head,
            skin,
            side * 0.19,
            0.27,
            0.481,
            0.125,
            0.045,
            0.035,
          );
          brow.rotation.z = side * -0.25;
          return eyeset;
        });
        ball(head, 0x694331, 0, -0.087, 0.568, 0.094, 0.052, 0.044);
        const mouth = ball(
          head,
          0x6a453e,
          0,
          -0.228,
          0.573,
          0.142,
          0.043,
          0.024,
        );
        if (role === 'blind') {
          ball(head, trim, 0, 0.133, 0.429, 0.56, 0.216, 0.174);
          ball(head, 0xa33e4e, 0, 0.13, 0.49, 0.505, 0.175, 0.137);
          for (const side of [-1, 1])
            ball(head, trim, side * 0.589, 0.124, 0.19, 0.072, 0.091, 0.23);
        }
        if (role === 'mute') {
          const scarf = box(head, trim, 0, -0.226, 0.569, 0.65, 0.217, 0.145);
          scarf.rotation.z = -0.08;
          box(head, 0x8f7869, 0, -0.239, 0.652, 0.36, 0.023, 0.016).rotation.z =
            -0.08;
        }
        if (role === 'deaf') {
          const band = new THREE.TorusGeometry(0.654, 0.04, 8, 22, Math.PI);
          geometries.add(band);
          const arch = new THREE.Mesh(band, material(trim));
          arch.position.set(0, 0.07, -0.067);
          head.add(arch);
          for (const side of [-1, 1]) {
            ball(head, trim, side * 0.671, 0.032, 0, 0.151, 0.225, 0.194);
            ball(head, suit, side * 0.753, 0.038, 0.025, 0.092, 0.167, 0.153);
          }
        }
        const arms = [-1, 1].map((side) => {
          const arm = group(root, side * 0.64, 0.65, 0.11);
          ball(
            arm,
            suit,
            side * 0.09,
            -0.12,
            0.17,
            0.151,
            0.286,
            0.151,
          ).rotation.x = -0.6;
          const elbow = group(arm, side * 0.11, -0.245, 0.27);
          ball(elbow, suit, 0, 0, 0.06, 0.13, 0.14, 0.21);
          ball(elbow, trim, 0, 0.003, 0.166, 0.128, 0.109, 0.048);
          const hand = makeHand(elbow, 0xfff8e9);
          hand.wrist.position.set(0, 0.005, 0.2);
          hand.wrist.scale.set(-side * 1.13, 1.13, 1.13);
          return { arm, elbow, hand };
        });
        return { role, head, mouth, eyes, arms, root, yaw };
      });
    const operatorGlove = new THREE.MeshBasicMaterial({
      color: 0xe8e8e8,
      toneMapped: false,
    });
    const localHands = [-1, 1].map((side) => {
      const { suit, trim } = crew[initial.role];
      const hand = makeHand(scene, 0xfff8e9);
      if (monochrome) {
        hand.wrist.traverse((part) => {
          if (part instanceof THREE.Mesh && part.material === silhouette)
            part.material = operatorGlove;
        });
      }
      ball(hand.wrist, suit, 0, -0.045, -0.24, 0.124, 0.105, 0.32);
      ball(hand.wrist, trim, 0, -0.025, -0.035, 0.136, 0.103, 0.06);
      hand.wrist.scale.set(-side * 1.2, 1.2, 1.2);
      hand.wrist.visible = false;
      return hand;
    });
    const shapeHand = (
      { fingers, thumb }: ReturnType<typeof makeHand>,
      shape: 'rest' | 'open' | 'point' | 'thumb' | 'middle' | number,
      weight: number,
      ease = 1,
    ) => {
      const { lerp } = THREE.MathUtils;
      fingers.forEach(({ base, middle, tip }, index) => {
        const extended =
          shape === 'open' ||
          (shape === 'point' && index === 0) ||
          (shape === 'middle' && index === 1) ||
          (typeof shape === 'number' && shape > index);
        base.rotation.x = lerp(
          base.rotation.x,
          lerp(0.38, extended ? 0.06 : 0.92, weight),
          ease,
        );
        base.rotation.y = lerp(
          base.rotation.y,
          extended ? (index - 1.5) * 0.13 * weight : 0,
          ease,
        );
        middle.rotation.x = lerp(
          middle.rotation.x,
          lerp(0.39, extended ? 0.06 : 0.88, weight),
          ease,
        );
        tip.rotation.x = lerp(
          tip.rotation.x,
          lerp(0.18, extended ? 0.04 : 0.53, weight),
          ease,
        );
      });
      thumb.rotation.z = lerp(
        thumb.rotation.z,
        shape === 'thumb' ? -0.9 * weight : 0,
        ease,
      );
      const thumbOut = shape === 'thumb' || shape === 'open' || shape === 5;
      thumb.rotation.y = lerp(
        thumb.rotation.y,
        (thumbOut ? 0.66 : -0.52) * weight,
        ease,
      );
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
    const sleeve = ball(scene, 0x375454, 0, 0, 0, 0.071, 0.068, 0.3);
    sleeve.visible = false;
    camera.position.copy(seated);
    camera.lookAt(cameraLook);
    let hovered: string | undefined;
    let held: string | undefined;
    let sliding: SceneButton | undefined;
    let dragStarted = 0;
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
    const initialSignal = initial.signals.findLast(
      ({ startedAt }) => startedAt === undefined,
    );
    const heldPoses: Partial<Record<Role, HeldPose>> = {};
    const ownWristTarget = new THREE.Quaternion();
    const ownWristAngles = new THREE.Euler();
    let lastSignal = initialSignal?.seq ?? 0;
    const queue: Signal[] =
      initialSignal?.startedAt === undefined && initialSignal
        ? [initialSignal]
        : [];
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
    canvas.tabIndex = lobbyMode ? -1 : 0;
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
      const obstruction =
        ray.intersectObject(lidBlocker, false)[0]?.distance ?? Infinity;
      const direct = ray.intersectObjects(
        [
          ...Array.from(keys.values(), ({ target }) => target),
          ...avatarTargets,
        ],
        false,
      )[0];
      if (direct) return direct.distance < obstruction ? direct : undefined;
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
          if (center.distanceTo(ray.ray.origin) >= obstruction) continue;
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
      const bay = ray.intersectObjects(bayTargets, false)[0];
      return bay && bay.distance < obstruction ? bay : undefined;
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
      const start = held ? keysByPanel.get(held) : undefined;
      const { face, view, inspectModule } = live.current;
      if (
        view === 'machine' &&
        start?.module === inspectModule &&
        start.control?.value === 1 &&
        start.selected &&
        face.modules[inspectModule]?.panel?.family === 'M30'
      )
        sliding = start;
      if (start?.drag && !start.disabled) {
        sliding = start;
        dragStarted = performance.now();
      }
      canvas.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (
        pointer?.id === e.pointerId &&
        Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 12
      ) {
        held = undefined;
        if (live.current.view === 'seat') {
          const yawLimit = THREE.MathUtils.degToRad(
            stageLayout.seats[initial.role].yaw,
          );
          yaw = THREE.MathUtils.clamp(
            pointer.yaw - (e.clientX - pointer.x) * 0.007,
            -yawLimit,
            yawLimit,
          );
          pitch = THREE.MathUtils.clamp(
            pointer.pitch + (e.clientY - pointer.y) * 0.007,
            -1.6,
            1.6,
          );
          lookAngles.theta = seatAngles.theta + yaw;
          lookAngles.phi = THREE.MathUtils.clamp(
            seatAngles.phi + pitch,
            THREE.MathUtils.degToRad(65),
            THREE.MathUtils.degToRad(150),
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
      sliding = undefined;
    };
    const onUp = (e: PointerEvent) => {
      if (pointer?.id !== e.pointerId) return;
      const intersection = hit(e);
      if (sliding?.drag && sliding.module !== undefined) {
        const elapsed = performance.now() - dragStarted;
        const surface = moduleMounts[sliding.module];
        const floor = surface.getWorldPosition(narrowTarget);
        const drop = ray.ray.intersectPlane(
          new THREE.Plane(new THREE.Vector3(0, 1, 0), -floor.y),
          reachedAt,
        );
        if (
          drop &&
          elapsed <= 2000 &&
          Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 6
        ) {
          const { x, z } = surface.worldToLocal(drop.clone());
          if (Math.abs(x) <= 0.3 && z >= -0.44 && z <= 0.39) {
            setContact(sliding.id, drop);
            sliding.drag(1 - THREE.MathUtils.clamp((z + 0.44) / 0.68, 0, 1));
          }
        }
        onCancel();
        return;
      }
      const target = intersection?.object;
      const id = target?.userData.id as string | undefined;
      const seat = target?.userData.seat as Role | undefined;
      const button = live.current.face.buttons.find((entry) => entry.id === id);
      const same =
        (held && (held === id || held === seat)) ||
        (sliding &&
          button?.module === sliding.module &&
          button?.control?.index === sliding.control?.index);
      onCancel();
      if (!same) return;
      if (seat) {
        live.current.onLook(seat);
        return;
      }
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
        if (track.vertical) frame.rotation.y = -Math.PI / 2;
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
          p.palette,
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
          mount.root.add(worldText(item, monochrome, p.palette));
        for (const button of layer.buttons) {
          const key = worldButton(
            button,
            mount.previous?.buttons.find(({ id }) => id === button.id),
            monochrome,
            p.palette,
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
    let lobbyFrame = '';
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
      const lobby = live.current.lobby;
      if (lobby) {
        const nextFrame = [
          viewWidth,
          viewHeight,
          ...lobby.roles,
          ...lobby.joined,
        ].join();
        if (lobbyFrame === nextFrame) return;
        lobbyFrame = nextFrame;
        for (const { role, root } of avatars) {
          const index = lobby.roles.indexOf(role);
          root.visible = Boolean(lobby.joined[index]);
          root.position.set((index - 1) * 2.66, 0.13, -1.75);
          root.rotation.y = (1 - index) * 0.11;
        }
        camera.position.set(0, 1.54, 4.7);
        camera.lookAt(0, 1.04, -1.75);
        camera.fov = THREE.MathUtils.radToDeg(
          2 * Math.atan(4 / (6.45 * camera.aspect)),
        );
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        return;
      }
      const dt = lastFrame ? Math.min(0.12, (frame - lastFrame) / 1000) : 0;
      if (lastFrame) {
        elapsed += frame - lastFrame;
        samples++;
        if (samples === 45) {
          if (elapsed / samples > 32 && quality > 0.8) {
            quality = Math.max(0.8, quality - 0.15);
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
      key.intensity = p.powerInterrupted
        ? 0.25 + (p.reduced ? 0 : 0.14 * Math.sin(t * 21))
        : 2.4;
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
                width: 1.81,
                depth: 0.69,
                text: timerText,
                style: 'timer',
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
      const latest = p.signals.findLast(
        ({ startedAt }) => startedAt === undefined,
      );
      if (latest && latest.seq > lastSignal) {
        queue.push(
          ...p.signals.filter(
            (signal) =>
              signal.startedAt === undefined && signal.seq > lastSignal,
          ),
        );
        lastSignal = latest.seq;
      }
      if (p.replay && lastReplay !== p.replay.count) {
        playingGesture = p.replay.signal;
        signAt = t;
        lastReplay = p.replay.count;
      }
      const durationOf = (signal?: Signal) =>
        signal && Number(signal.sign) > 10 ? 3 : 2.2;
      if (t - signAt >= durationOf(playingGesture)) {
        playingGesture = queue.shift();
        if (playingGesture) signAt = t;
      }
      for (const role of ['blind', 'deaf', 'mute'] as const) {
        const signal = p.signals.find(
          (entry) => entry.from === role && entry.startedAt !== undefined,
        );
        heldPoses[role] = advanceEmote(heldPoses[role], signal, dt, p.reduced);
      }
      const gestureFrom = (role: Role) => {
        const held = heldPoses[role];
        if (held) return { ...held, pose: handPose(held.signal.sign) };
        const signal =
          playingGesture?.from === role ? playingGesture : undefined;
        const age = t - signAt;
        return {
          signal,
          age,
          weight: signal
            ? gestureWeight(age / durationOf(signal), p.reduced)
            : 0,
          pose: signal ? handPose(signal.sign) : null,
        };
      };
      if (p.active !== page) {
        pageDirection = Math.sign(p.active - page);
        page = p.active;
        pageAt = p.bookOpen ? t : -10;
      }
      const ease = p.reduced ? 1 : 1 - Math.exp(-dt * 12);
      const handEase = p.reduced ? 1 : 1 - Math.exp(-dt * 22);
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
      const gesture = (
        side: number,
        age: number,
        pose: ReturnType<typeof handPose> | null,
      ) => {
        const kind = pose?.kind;
        const twin =
          kind === 'both' ||
          kind === 'sun' ||
          kind === 'repeat' ||
          kind === 'middle' ||
          kind === 'thumbs-up' ||
          kind === 'thumbs-down' ||
          (pose?.kind === 'count' && pose.count > 5);
        const raised = Boolean(kind && (twin || side === 1));
        const direction = kind === 'left' ? -1 : kind === 'right' ? 1 : 0;
        const count = pose?.kind === 'count' ? pose.count : 0;
        const beat = count > 10 ? (age < 1.5 ? 10 : count - 10) : count;
        const shape =
          pose?.kind === 'count'
            ? side === 1
              ? Math.min(beat, 5)
              : Math.max(Math.min(beat - 5, 5), 0)
            : kind === 'middle'
              ? 'middle'
              : kind === 'confused'
                ? 2
                : direction ||
                    kind === 'up' ||
                    kind === 'down' ||
                    kind === 'point' ||
                    kind === 'repeat' ||
                    kind === 'quiet' ||
                    kind === 'moon'
                  ? 'point'
                  : kind === 'thumbs-up' || kind === 'thumbs-down'
                    ? 'thumb'
                    : 'open';
        const wave =
          (kind === 'wave' || kind === 'confused') && !p.reduced
            ? Math.sin(age * 14) * 0.18
            : 0;
        const circle =
          kind === 'repeat' && !p.reduced ? (age - 0.36) * 10 : null;
        const swing = p.reduced ? 0 : Math.sin(Math.max(0, age - 0.2) * 8);
        const wrist =
          kind === 'thumbs-down'
            ? Math.PI
            : kind === 'thumbs-up'
              ? -0.86
              : -direction * 0.88 +
                wave +
                (circle === null ? 0 : side * 0.18 * Math.sin(circle));
        return {
          raised,
          shape,
          direction:
            kind === 'quiet' ? -0.78 : kind === 'confused' ? -0.42 : direction,
          wrist,
          elbow:
            kind === 'point'
              ? 0.32
              : kind === 'quiet' || kind === 'confused'
                ? -0.58
                : -0.32,
          travel: kind === 'confused' || kind === 'wave' ? swing * 0.12 : 0,
          pitch:
            kind === 'down'
              ? -0.45
              : kind === 'point'
                ? -0.98
                : kind === 'up' || kind === 'sun'
                  ? -2.03
                  : kind === 'quiet'
                    ? -1.94
                    : -1.66 +
                      (circle === null ? 0 : side * 0.15 * Math.cos(circle)),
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
        (p.view === 'machine' ||
          (p.view === 'instrument' && p.face.modules.length > 0)) &&
        mount
          ? closeTarget.set(
              machine.position.x + mount.parent!.position.x,
              0.29,
              machine.position.z + mount.parent!.position.z,
            )
          : p.view === 'book' || p.view === 'instrument'
            ? viewpoints[p.view]
            : undefined;
      const companion =
        !inspection && p.view !== 'seat'
          ? avatars.find(({ role }) => role === p.view)
          : undefined;
      desiredEye.copy(seated);
      if (inspection) {
        desiredLook.copy(inspection);
      } else if (companion) {
        desiredLook.copy(companion.root.position);
        desiredLook.y = 2.01;
      } else {
        desiredLook.copy(seatLook);
      }
      const cameraEase = p.reduced ? 1 : 1 - Math.exp(-dt * 8);
      camera.position.lerp(desiredEye, cameraEase);
      cameraLook.lerp(desiredLook, cameraEase);
      camera.lookAt(cameraLook);
      const fov =
        p.view === 'book'
          ? 36
          : p.view === 'machine'
            ? 31
            : p.view === 'seat' && p.role !== 'blind'
              ? 61
              : 55;
      const horizontal =
        p.view === 'book'
          ? 0.94
          : p.view === 'machine'
            ? 0.86
            : p.view === 'instrument'
              ? 0.9
              : p.view === 'seat'
                ? p.role === 'blind'
                  ? (caseWidth + 0.6) / 5.2
                  : 1.07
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
        const { signal, age, pose, weight } = gestureFrom(role);
        const expressive = monochrome ? 0 : weight * (1 - reaction);
        const acting = role === 'blind' ? touch : 0;
        const amplitude = p.reduced ? 0 : 1;
        root.position.y = 0.56 + amplitude * 0.013 * Math.sin(t * 2 + i);
        root.rotation.y = yaw;
        if (signal && signal.startedAt === undefined && expressive) {
          const [x, , z] = seats[signal.to];
          const facing = Math.atan2(x - root.position.x, z - root.position.z);
          const delta = Math.atan2(
            Math.sin(facing - yaw),
            Math.cos(facing - yaw),
          );
          root.rotation.y += delta * expressive;
        }
        head.rotation.z = amplitude * 0.027 * Math.sin(t * 1.6 + i);
        head.rotation.x = 0.14 * acting - 0.12 * expressive;
        head.rotation.y =
          pose?.kind === 'quiet' || pose?.kind === 'point'
            ? 0.19 * expressive
            : 0;
        mouth.scale.y =
          p.speakers?.includes(role) || (p.talking && role === 'deaf')
            ? 0.048 + amplitude * 0.032 * Math.abs(Math.sin(t * 24))
            : 0.04;
        for (const eye of eyes)
          eye.scale.y = p.reduced || (t + i) % 4 > 0.12 ? 1 : 0.11;
        arms.forEach(({ arm, elbow, hand }, index) => {
          const side = index ? 1 : -1;
          const {
            raised,
            shape,
            direction,
            wrist,
            pitch,
            elbow: bend,
            travel,
          } = gesture(side, age, pose);
          const raisedWeight = raised ? expressive : 0;
          arm.rotation.x = THREE.MathUtils.lerp(
            arm.rotation.x,
            (pitch + travel) * raisedWeight -
              0.7 * acting * Number(index === 0) -
              1.9 * reaction,
            ease,
          );
          arm.rotation.y = THREE.MathUtils.lerp(
            arm.rotation.y,
            (direction * 0.98 + side * 0.43) * raisedWeight,
            ease,
          );
          arm.rotation.z = THREE.MathUtils.lerp(
            arm.rotation.z,
            side * 0.19 * raisedWeight,
            ease,
          );
          elbow.rotation.x = THREE.MathUtils.lerp(
            elbow.rotation.x,
            bend * raisedWeight,
            ease,
          );
          hand.wrist.rotation.z = THREE.MathUtils.lerp(
            hand.wrist.rotation.z,
            wrist * raisedWeight,
            handEase,
          );
          hand.wrist.rotation.x = THREE.MathUtils.lerp(
            hand.wrist.rotation.x,
            0.35 * raisedWeight,
            handEase,
          );
          shapeHand(
            hand,
            reaction ? 'open' : shape,
            Math.max(raisedWeight, reaction),
            handEase,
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
        sleeve.position.copy(reachStart).lerp(handInView.position, 0.77);
        vector.copy(handInView.position).sub(reachStart);
        sleeve.scale.z = Math.max(
          0.015,
          Math.min(0.74, vector.length() * 0.32),
        );
        sleeve.quaternion.setFromUnitVectors(forward, vector.normalize());
        shapeHand(localHands[1], 'point', 1);
      } else {
        handInView.visible = false;
      }
      const own = gestureFrom(p.role);
      if (own.signal && !sleeve.visible) {
        localHands.forEach((hand, i) => {
          const side = i ? 1 : -1;
          const { raised, shape, direction, wrist, pitch, travel } = gesture(
            side,
            own.age,
            own.pose,
          );
          const wasVisible = hand.wrist.visible;
          hand.wrist.visible = raised && own.weight > 0.04;
          hand.wrist.position
            .copy(camera.position)
            .add(
              vector
                .set(side * 0.39, -0.73 + own.weight * (0.39 + travel), -0.85)
                .applyQuaternion(camera.quaternion),
            );
          ownWristTarget
            .copy(camera.quaternion)
            .multiply(
              quaternion.setFromEuler(
                ownWristAngles.set(pitch * 0.64, direction * 0.5, wrist),
              ),
            );
          hand.wrist.quaternion.slerp(
            ownWristTarget,
            wasVisible ? handEase : 1,
          );
          shapeHand(hand, shape, own.weight, handEase);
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
      operatorGlove.dispose();
      rim.dispose();
      sceneryLine.dispose();
      caseLine.dispose();
      geometries.forEach((g) => g.dispose());
      windowMaterial?.map?.dispose();
      windowMaterial?.dispose();
      materials.forEach((mat) => mat.dispose());
      renderer.dispose();
    };
  }, [airborne, lobbyMode, props.role]);
  return <div ref={host} aria-hidden='true' className={styles.canvas} />;
}
