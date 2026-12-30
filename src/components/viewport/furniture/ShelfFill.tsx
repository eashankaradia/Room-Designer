"use client";

import * as React from "react";
import * as THREE from "three";
import { mulberry32 } from "@/lib/materials/patterns";
import { Books, type Book } from "./books";
import { smooth, turned, type P2 } from "./shaping";

/**
 * Books, ornaments, glasses and crockery drawn on shelves. Books are
 * three meshes in all (see books.tsx) and everything else of one shape is a
 * single instanced mesh, so a full bookcase costs a few draws, not hundreds.
 */

export interface FillSpace {
  x0: number;
  x1: number;
  /** Shelf top, and the room above it. */
  y: number;
  clear: number;
  z0: number;
  z1: number;
}

/** Turned shapes, 1 across and 1 high about their middle. */
type Turned = "vase" | "jar" | "plate" | "cup" | "bottle";
const OUTLINES: Record<Turned, P2[]> = {
  vase: [[0, 0], ...smooth([[0.27, 0], [0.4, 0.12], [0.5, 0.36], [0.42, 0.62], [0.22, 0.82], [0.2, 0.92], [0.27, 1]], 20), [0.24, 0.99], [0.16, 0.86], [0, 0.8]],
  jar: [[0, 0], [0.4, 0], ...smooth([[0.46, 0.02], [0.5, 0.2], [0.5, 0.66], [0.4, 0.8]], 14), [0.4, 0.82], [0.43, 0.83], [0.43, 0.9], ...smooth([[0.4, 0.92], [0.2, 0.95], [0.07, 0.96]], 6), [0.09, 0.99], [0, 1]],
  plate: [[0, 0], [0.28, 0], [0.3, 0.12], [0.49, 0.8], [0.5, 0.95], [0.48, 1], [0.32, 0.5], [0, 0.45]],
  cup: [[0, 0], [0.3, 0], [0.3, 0.04], ...smooth([[0.36, 0.07], [0.46, 0.3], [0.49, 0.65], [0.5, 1]], 10), [0.46, 0.99], [0.42, 0.4], [0.3, 0.12], [0, 0.1]],
  bottle: [[0, 0], [0.46, 0], ...smooth([[0.49, 0.015], [0.5, 0.05], [0.5, 0.55], [0.44, 0.65], [0.23, 0.74], [0.19, 0.8], [0.18, 0.93]], 24), [0.22, 0.935], [0.22, 0.97], [0.18, 0.975], [0.18, 1], [0, 1]],
};
const shapes = new Map<Turned, THREE.BufferGeometry>();
function shapeOf(k: Turned) {
  let g = shapes.get(k);
  if (!g) shapes.set(k, (g = turned(OUTLINES[k], 24).translate(0, -0.5, 0)));
  return g;
}

interface Item {
  shape: Turned;
  at: [number, number, number];
  size: [number, number, number];
  color: string;
}

const BOOKS = ["#7d3b32", "#2f4858", "#d9cfbd", "#41584f", "#b98a4a", "#3a3836", "#8c9aa5", "#c9b8a0", "#5b4a63", "#a7552f"];
const POTS = ["#e9e3d8", "#b49a7d", "#8f9a83", "#3a3836", "#c78c5b"];
const PLATES = ["#f1eee7", "#dfe3e2", "#cfd8d6"];
const BOTTLES = ["#2f4a35", "#5a3420", "#8a5a24", "#23282c", "#b9c4bd"];

export type FillKind = "books" | "crockery" | "bottles";

function itemsFor(spaces: FillSpace[], kind: FillKind, seed: number) {
  const rnd = mulberry32(seed);
  const pick = (a: string[]) => a[Math.floor(rnd() * a.length)];
  const books: Book[] = [];
  const rounds: Item[] = [];
  spaces.forEach((s, si) => {
    const clear = Math.min(s.clear, 40);
    const depth = s.z1 - s.z0;
    const zc = (s.z0 + s.z1) / 2;
    if (clear < 8 || depth < 6) return;
    const x1 = s.x1 - 2;
    let x = s.x0 + 2;
    if (kind !== "books") {
      const tall = kind === "bottles" && clear > 24;
      while (x < x1 - 7) {
        if (tall) {
          const h = Math.min(clear - 2, 26 + rnd() * 7);
          const c = pick(BOTTLES);
          rounds.push({ shape: "bottle", at: [x + 4, s.y + h / 2, zc], size: [7.4, h, 7.4], color: c });
          x += 10 + rnd() * 4;
        } else if (rnd() < 0.5) {
          const r = Math.min(depth - 4, 20, x1 - x);
          const c = pick(PLATES);
          const n = 3 + Math.floor(rnd() * 4);
          for (let i = 0; i < n && 1.4 * (i + 1) < clear; i++) rounds.push({ shape: "plate", at: [x + r / 2, s.y + 0.7 + i * 1.4, zc], size: [r, 1.7, r], color: c });
          x += r + 4;
        } else {
          const h = Math.min(clear - 2, 10 + rnd() * 5);
          for (let i = 0; i < 2 && x + 8 < x1; i++, x += 9.5) rounds.push({ shape: "cup", at: [x + 4, s.y + h / 2, zc], size: [7.5, h, 7.5], color: pick(PLATES) });
          x += 3;
        }
      }
      return;
    }
    // shallow ledges take a few books face out; other shelves a run of books, then an ornament, then maybe more
    if (depth < 13) {
      while (x < x1 - 14) {
        const w = 13 + rnd() * 5;
        const h = Math.min(clear - 1, w * 1.4);
        if (x + w > x1) break;
        books.push({ at: [x + w / 2, s.y, zc], size: [2, h, w], color: pick(BOOKS), faceOut: true });
        x += w + 5 + rnd() * 8;
      }
      return;
    }
    const wide = x1 - x;
    const run = (to: number) => {
      const from = x;
      while (x < to) {
        const t = 2 + rnd() * 2.6;
        if (x + t > to) break;
        const h = Math.min(clear - 2, 18 + rnd() * 9);
        const d = Math.min(depth - 2, 14 + rnd() * 4);
        // spines in line at the front, near enough
        books.push({ at: [x + t / 2, s.y, s.z0 + 1 + depth * 0.05 + (depth - 2) / 2 + (Math.min(depth - 2, 18) - d) / 2 - (rnd() < 0.2 ? 0.8 : 0)], size: [t - 0.08, h, d], color: pick(BOOKS) });
        x += t;
      }
      // the last one leans on the rest if there is room for it to
      const last = books[books.length - 1];
      if (last && x + 5 < s.x1 && x > from + 12 && !last.flat) {
        last.lean = 0.16;
        last.at[0] += 0.02 + Math.sin(0.16) * last.size[1];
        x += Math.sin(0.16) * last.size[1];
      }
    };
    const ornament = () => {
      const r = Math.min(8 + rnd() * 5, depth - 4);
      const h = Math.min(clear - 3, 12 + rnd() * 12);
      if (x + r > x1) return;
      rounds.push({ shape: rnd() < 0.6 ? "vase" : "jar", at: [x + r / 2, s.y + h / 2, zc], size: [r, h, r], color: pick(POTS) });
      x += r + 4;
    };
    if (si % 3 === 1) {
      // a stack lying flat, with something beside it
      const w = Math.min(24, wide);
      let y = s.y;
      for (let i = 0; i < 4 && y + 4 < s.y + clear; i++) {
        const t = 2.4 + rnd() * 1.6;
        books.push({ at: [x + w / 2 + (rnd() - 0.5) * 1.5, y, zc], size: [t, w - rnd() * 4, Math.min(depth - 3, 17)], color: pick(BOOKS), flat: true });
        y += t;
      }
      x += w + 5;
      ornament();
      if (x1 - x > 30) x = x1 - (x1 - x) * 0.55;
      run(x1);
    } else {
      run(s.x0 + 2 + wide * (0.45 + rnd() * 0.25));
      x += 4;
      ornament();
      if (x1 - x > 26) {
        x += 8;
        run(x1 - 4);
      }
    }
  });
  return { books, rounds };
}

function Instances({ items, shape }: { items: Item[]; shape: Turned }) {
  const ref = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    items.forEach((it, i) => {
      o.position.set(...it.at);
      o.scale.set(...it.size);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, c.set(it.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
  }, [items]);
  return (
    <instancedMesh key={items.length} ref={ref} args={[undefined, undefined, items.length]} castShadow receiveShadow dispose={null}>
      <primitive object={shapeOf(shape)} attach="geometry" />
      <meshStandardMaterial roughness={shape === "bottle" ? 0.15 : 0.35} />
    </instancedMesh>
  );
}

export function ShelfFill({ spaces, kind = "books", seed }: { spaces: FillSpace[]; kind?: FillKind; seed: number }) {
  const key = JSON.stringify(spaces);
  const { books, rounds } = React.useMemo(() => {
    const { books, rounds } = itemsFor(spaces, kind, seed);
    return { books, rounds: (Object.keys(OUTLINES) as Turned[]).map((shape) => ({ shape, items: rounds.filter((r) => r.shape === shape) })) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `spaces` is rebuilt every render; its contents are the key
  }, [key, kind, seed]);
  return (
    <group>
      {books.length > 0 && <Books books={books} seed={seed} />}
      {rounds.map(({ shape, items }) => items.length > 0 && <Instances key={shape} items={items} shape={shape} />)}
    </group>
  );
}
