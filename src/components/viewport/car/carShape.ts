import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Reads the cars made by scripts/cars (public/cars): half a body, the things
 * there is one of, and a wheel. Put together once per kind of car and shared by
 * every car like it. Lengths are cm, the road at y = 0, the front facing +Z.
 */

type Run = [part: string, start: number, count: number];
interface CarFile {
  length: number;
  width: number;
  height: number;
  /** Middle of the outer face of the front and rear wheels. */
  wheels: Array<[number, number, number]>;
  span: number;
  pieces: Record<"half" | "whole" | "wheel", { position: [number, number]; normal: [number, number]; index: [number, number]; runs: Run[] }>;
}

/** What each part is drawn with, its colour, and for glass how solid it is. */
const LOOK: Record<string, [mat: CarMat, colour: string, solid?: number]> = {
  paint: ["paint", "#ffffff"],
  alloy: ["alloy", "#ffffff"],
  glass: ["glass", "#10161a", 0.62],
  lens: ["glass", "#dfe8ee", 0.16],
  chrome: ["metal", "#e4e7ea"],
  lamp: ["metal", "#f2f4f6"],
  steel: ["metal", "#8d9195"],
  gloss: ["shiny", "#0b0c0d"],
  red: ["shiny", "#8e0d14"],
  glassy: ["shiny", "#23292f"],
  light: ["shiny", "#ffffff"],
  amber: ["shiny", "#d9cfc9"],
  trim: ["dull", "#17181a"],
  rubber: ["dull", "#1b1b1c"],
  inside: ["dull", "#121314"],
  seat: ["dull", "#2c2d30"],
  plateFront: ["dull", "#f2f2ee"],
  plateRear: ["dull", "#edc52b"],
};

export type CarMat = "paint" | "alloy" | "glass" | "metal" | "shiny" | "dull";
export type CarShape = Partial<Record<CarMat, THREE.BufferGeometry>>;

/** Exported for the tests. */
export function unpackCar(buffer: ArrayBuffer): { file: CarFile; shape: CarShape } {
  const size = new DataView(buffer).getUint32(0, true);
  const file: CarFile = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  const base = 4 + size;
  const found: Partial<Record<CarMat, THREE.BufferGeometry[]>> = {};

  const take = (piece: keyof CarFile["pieces"], mirror: boolean, at: [number, number, number] = [0, 0, 0]) => {
    const { position, normal, index, runs } = file.pieces[piece];
    const p = new Int16Array(buffer, base + position[0], position[1]);
    const n = new Int8Array(buffer, base + normal[0], normal[1]);
    const all = new Uint16Array(buffer, base + index[0], index[1]);
    const k = file.span / 32767;
    const side = mirror ? -1 : 1;
    for (const [part, start, count] of runs) {
      const [mat, colour, solid = 1] = LOOK[part] ?? LOOK.trim;
      const c = new THREE.Color(colour);
      const own = new Map<number, number>();
      const idx = new Uint32Array(count);
      for (let i = 0; i < count; i++) {
        // seen in a mirror, a triangle runs the other way round
        const v = all[start + (mirror ? i - (i % 3) + (2 - (i % 3)) : i)];
        let to = own.get(v);
        if (to === undefined) own.set(v, (to = own.size));
        idx[i] = to;
      }
      const m = own.size;
      const pos = new Float32Array(m * 3);
      const nor = new Float32Array(m * 3);
      const col = new Float32Array(m * 4);
      for (const [v, i] of own) {
        pos.set([side * (p[v * 3] * k + at[0]), p[v * 3 + 1] * k + at[1], p[v * 3 + 2] * k + at[2]], i * 3);
        nor.set([(side * n[v * 3]) / 127, n[v * 3 + 1] / 127, n[v * 3 + 2] / 127], i * 3);
        col.set([c.r, c.g, c.b, solid], i * 4);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
      if (mat !== "paint" && mat !== "alloy") g.setAttribute("color", new THREE.BufferAttribute(col, 4));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      (found[mat] ??= []).push(g);
    }
  };

  take("whole", false);
  for (const mirror of [false, true]) {
    take("half", mirror);
    for (const w of file.wheels) take("wheel", mirror, w);
  }
  const shape: CarShape = {};
  for (const [mat, list] of Object.entries(found) as Array<[CarMat, THREE.BufferGeometry[]]>) {
    shape[mat] = mergeGeometries(list);
    list.forEach((g) => g.dispose());
  }
  return { file, shape };
}

const loaded = new Map<string, CarShape>();
const loading = new Map<string, Promise<CarShape>>();

export const carNow = (file: string) => loaded.get(file) ?? null;

/** Fetched once, when the first such car appears. A failed try is made again next time. */
export function loadCar(file: string): Promise<CarShape> {
  let p = loading.get(file);
  if (!p) {
    p = fetch(`/cars/${file}.bin`)
      .then((r) => {
        if (!r.ok) throw new Error(`${file}: ${r.status}`);
        return r.arrayBuffer();
      })
      .then((b) => {
        const { shape } = unpackCar(b);
        loaded.set(file, shape);
        return shape;
      });
    p.catch(() => loading.delete(file));
    loading.set(file, p);
  }
  return p;
}
