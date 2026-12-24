"use client";

import * as React from "react";
import * as THREE from "three";
import { mulberry32 } from "@/lib/materials/patterns";

/**
 * Books, ornaments, glasses and crockery drawn on shelves. Everything of one
 * shape is a single instanced mesh, so a full bookcase costs a few draws, not
 * hundreds.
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

interface Item {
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
  const boxes: Item[] = [];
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
          rounds.push({ at: [x + 4, s.y + h * 0.34, zc], size: [7.4, h * 0.68, 7.4], color: c }, { at: [x + 4, s.y + h * 0.84, zc], size: [2.8, h * 0.32, 2.8], color: c });
          x += 10 + rnd() * 4;
        } else if (rnd() < 0.5) {
          const r = Math.min(depth - 4, 20, x1 - x);
          const c = pick(PLATES);
          const n = 3 + Math.floor(rnd() * 4);
          for (let i = 0; i < n && 1.4 * (i + 1) < clear; i++) rounds.push({ at: [x + r / 2, s.y + 0.6 + i * 1.4, zc], size: [r, 1, r], color: c });
          x += r + 4;
        } else {
          const h = Math.min(clear - 2, 10 + rnd() * 5);
          for (let i = 0; i < 2 && x + 8 < x1; i++, x += 9.5) rounds.push({ at: [x + 4, s.y + h / 2, zc], size: [7.5, h, 7.5], color: pick(PLATES) });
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
        boxes.push({ at: [x + w / 2, s.y + h / 2, zc], size: [w, h, 2], color: pick(BOOKS) });
        x += w + 5 + rnd() * 8;
      }
      return;
    }
    const wide = x1 - x;
    const run = (to: number) => {
      while (x < to) {
        const t = 2 + rnd() * 2.6;
        if (x + t > to) break;
        const h = Math.min(clear - 2, 18 + rnd() * 9);
        const d = Math.min(depth - 2, 14 + rnd() * 4);
        boxes.push({ at: [x + t / 2, s.y + h / 2, zc + depth * 0.05], size: [t - 0.2, h, d], color: pick(BOOKS) });
        x += t;
      }
    };
    const ornament = () => {
      const r = Math.min(8 + rnd() * 5, depth - 4);
      const h = Math.min(clear - 3, 12 + rnd() * 12);
      if (x + r > x1) return;
      rounds.push({ at: [x + r / 2, s.y + h / 2, zc], size: [r, h, r], color: pick(POTS) });
      x += r + 4;
    };
    if (si % 3 === 1) {
      // a stack lying flat, with something beside it
      const w = Math.min(24, wide);
      let y = s.y;
      for (let i = 0; i < 4 && y + 4 < s.y + clear; i++) {
        const t = 2.4 + rnd() * 1.6;
        boxes.push({ at: [x + w / 2 + (rnd() - 0.5) * 1.5, y + t / 2, zc], size: [w - rnd() * 4, t - 0.1, Math.min(depth - 3, 17)], color: pick(BOOKS) });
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
  return { boxes, rounds };
}

function Instances({ items, round }: { items: Item[]; round?: boolean }) {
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
  if (!items.length) return null;
  return (
    <instancedMesh key={items.length} ref={ref} args={[undefined, undefined, items.length]} castShadow receiveShadow>
      {round ? <cylinderGeometry args={[0.5, 0.42, 1, 18]} /> : <boxGeometry args={[1, 1, 1]} />}
      <meshStandardMaterial roughness={round ? 0.45 : 0.8} />
    </instancedMesh>
  );
}

export function ShelfFill({ spaces, kind = "books", seed }: { spaces: FillSpace[]; kind?: FillKind; seed: number }) {
  const key = JSON.stringify(spaces);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `spaces` is rebuilt every render; its contents are the key
  const { boxes, rounds } = React.useMemo(() => itemsFor(spaces, kind, seed), [key, kind, seed]);
  return (
    <group>
      <Instances items={boxes} />
      <Instances items={rounds} round />
    </group>
  );
}
