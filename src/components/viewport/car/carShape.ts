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
  pieces: Record<"half" | "whole" | "wheel", { position: [number, number]; normal: [number, number]; /** How open each point is to the light around it, 0 to 255. */ shade: [number, number]; index: [number, number]; runs: Run[] }>;
  /** The same for the ground under one half of the car: a grid of points, out from the middle and along it. */
  ground: { across: number; along: number; step: number; z0: number; shade: [number, number] };
}

/** What each part is drawn with, its colour, and for glass how solid it is. */
const LOOK: Record<string, [mat: CarMat, colour: string, solid?: number]> = {
  paint: ["paint", "#ffffff"],
  alloy: ["alloy", "#ffffff"],
  glass: ["glass", "#0b1012", 0.6],
  lens: ["glass", "#dfe8ee", 0.06],
  chrome: ["metal", "#dfe3e6"],
  lamp: ["metal", "#e6eaee"],
  bowl: ["metal", "#3a3e43"],
  steel: ["metal", "#7d8186"],
  gloss: ["shiny", "#08090a"],
  red: ["shiny", "#6d060c"],
  ember: ["shiny", "#d3141c"],
  rearClear: ["shiny", "#c9bcbc"],
  glassy: ["shiny", "#1b2128"],
  light: ["shiny", "#ffffff"],
  amber: ["shiny", "#d9cfc9"],
  trim: ["dull", "#141516"],
  rubber: ["dull", "#262627"],
  caliper: ["dull", "#5c6064"],
  inside: ["dull", "#0e0f10"],
  seat: ["dull", "#2c2d30"],
  plateFront: ["dull", "#d6d6d0"],
  plateRear: ["dull", "#edc52b"],
};

export type CarMat = "paint" | "alloy" | "glass" | "metal" | "shiny" | "dull";
export type CarShape = Partial<Record<CarMat, THREE.BufferGeometry>>;

/** The least light left in the deepest corners. */
const DEEP = 0.1;
/** From how open a point is to how bright it is drawn: flat panels keep all their colour. */
const lit = (shade: number) => DEEP + (1 - DEEP) * Math.min(1, shade / 255 / 0.92) ** 1.25;

/** Exported for the tests. */
export function unpackCar(buffer: ArrayBuffer): { file: CarFile; shape: CarShape; ground: THREE.BufferGeometry } {
  const size = new DataView(buffer).getUint32(0, true);
  const file: CarFile = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  const base = 4 + size;
  const found: Partial<Record<CarMat, THREE.BufferGeometry[]>> = {};

  const take = (piece: keyof CarFile["pieces"], mirror: boolean, at: [number, number, number] = [0, 0, 0]) => {
    const { position, normal, shade, index, runs } = file.pieces[piece];
    const p = new Int16Array(buffer, base + position[0], position[1]);
    const n = new Int16Array(buffer, base + normal[0], normal[1]);
    const open = new Uint8Array(buffer, base + shade[0], shade[1]);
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
        nor.set([(side * n[v * 3]) / 32767, n[v * 3 + 1] / 32767, n[v * 3 + 2] / 32767], i * 3);
        const near = lit(open[v]);
        col.set([c.r * near, c.g * near, c.b * near, solid], i * 4);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
      g.setAttribute("color", new THREE.BufferAttribute(col, 4));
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
  return { file, shape, ground: groundShade(buffer, base, file.ground) };
}

/** The soft dark patch where the car keeps the sky off the ground, both halves of it, fading out to nothing. */
function groundShade(buffer: ArrayBuffer, base: number, { across, along, step, z0, shade }: CarFile["ground"]) {
  const open = new Uint8Array(buffer, base + shade[0], shade[1]);
  const wide = across * 2 - 1;
  const pos = new Float32Array(wide * along * 3);
  const dark = new Float32Array(wide * along);
  const index: number[] = [];
  for (let j = 0; j < along; j++)
    for (let i = 0; i < wide; i++) {
      const x = i - (across - 1);
      const v = j * wide + i;
      const edge = Math.min(1, (across - 1 - Math.abs(x)) / 3, j / 3, (along - 1 - j) / 3);
      pos.set([x * step, 0.4, z0 + j * step], v * 3);
      dark[v] = (1 - open[j * across + Math.abs(x)] / 255) * edge;
      if (i && j) index.push(v - wide - 1, v - 1, v - wide, v - wide, v - 1, v);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("dark", new THREE.BufferAttribute(dark, 1));
  g.setIndex(index);
  return g;
}

export interface LoadedCar {
  shape: CarShape;
  ground: THREE.BufferGeometry;
}
const loaded = new Map<string, LoadedCar>();
const loading = new Map<string, Promise<LoadedCar>>();

export const carNow = (file: string) => loaded.get(file) ?? null;

/** Fetched once, when the first such car appears. A failed try is made again next time. */
export function loadCar(file: string): Promise<LoadedCar> {
  let p = loading.get(file);
  if (!p) {
    p = fetch(`/cars/${file}.bin`)
      .then((r) => {
        if (!r.ok) throw new Error(`${file}: ${r.status}`);
        return r.arrayBuffer();
      })
      .then((b) => {
        const { shape, ground } = unpackCar(b);
        const car = { shape, ground };
        loaded.set(file, car);
        return car;
      });
    p.catch(() => loading.delete(file));
    loading.set(file, p);
  }
  return p;
}
