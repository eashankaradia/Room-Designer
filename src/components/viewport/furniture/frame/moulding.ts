import * as THREE from "three";
import { fitRepeat, type FrameDef } from "@/lib/furniture/frames";
import { archRise, type MirrorShape } from "@/lib/furniture/mirrorShape";

/** A length of moulding, and how far round it is turned about the picture's centre. */
export interface Run {
  geometry: THREE.BufferGeometry;
  turn: number;
}

/** A line round the frame that moves inwards with `inset`: where it is a share `t` of the way along, and how far that is from the start. */
interface Path {
  length: number;
  at: (t: number, inset: number) => { x: number; y: number; s: number };
  /** Ends in mitred corners, or meets itself. */
  corners: boolean;
  /** Places along it that it has to be measured for its own shape. */
  own: number[];
}

/** One side of a rectangle, lying along x with its outside edge down. */
const side = (length: number, across: number): Path => ({
  length,
  corners: true,
  own: [0, 1],
  at: (t, i) => {
    const x = i + t * (length - 2 * i);
    return { x: x - length / 2, y: i - across / 2, s: x };
  },
});

function ellipse(w: number, h: number): Path {
  const n = 96;
  const length = Math.PI * (1.5 * (w / 2 + h / 2) - Math.sqrt((w * h) / 4));
  return {
    length,
    corners: false,
    own: Array.from({ length: n + 1 }, (_, i) => i / n),
    at: (t, i) => ({ x: Math.sin(t * 2 * Math.PI) * (w / 2 - i), y: -Math.cos(t * 2 * Math.PI) * (h / 2 - i), s: t * length }),
  };
}

/** Up one side of an arch, over the top and down the other. */
function overArch(w: number, h: number): Path {
  const rise = archRise(w, h);
  const up = h - rise;
  const curve = (Math.PI / 2) * (w / 2 + rise);
  const length = 2 * up + curve;
  const n = 64;
  const a = up / length;
  return {
    length,
    corners: true,
    own: [0, ...Array.from({ length: n + 1 }, (_, i) => a + (i / n) * (1 - 2 * a)), 1].filter((v, i, all) => !i || v > all[i - 1]),
    at: (t, i) => {
      const from = -h / 2;
      if (up > 0 && t < a) {
        const y = i + (t / a) * (up - i);
        return { x: w / 2 - i, y: from + y, s: y };
      }
      if (up > 0 && t > 1 - a) {
        const y = i + ((1 - t) / a) * (up - i);
        return { x: -w / 2 + i, y: from + y, s: length - y };
      }
      const k = Math.PI * ((t - a) / (1 - 2 * a));
      return { x: Math.cos(k) * (w / 2 - i), y: from + up + Math.sin(k) * (rise - i), s: t * length };
    },
  };
}

/** Bends sharper than this (as a cosine) are edges, not curves. */
const EDGE = Math.cos((34 * Math.PI) / 180);

function sweep(path: Path, d: FrameDef, f: number, back: number, front: number, inner: number): THREE.BufferGeometry {
  const half = path.length / 2;
  const repeat = fitRepeat(d, f, path.corners ? half : path.length);
  const ts = new Set(path.own);
  if (d.pattern) {
    const n = Math.min(1400, Math.ceil((path.length / repeat) * d.pattern.each));
    for (let i = 0; i <= n; i++) ts.add(i / n);
  }
  const along = [...ts].sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > 1e-6);
  const us = d.steps(f);
  const deep = front - back;
  // across: up the outside edge, over the moulding, down to the glass
  const section = (t: number) => {
    const line = us.map((u): [number, number, number] => {
      const place = path.at(t, u * f);
      const s = path.corners ? Math.min(place.s, path.length - place.s) : place.s;
      const at = { u, s, f, repeat, corners: path.corners };
      const cut = d.edge ? d.edge(at) * f * (1 - u) ** 2 : 0;
      const p = cut ? path.at(t, u * f + cut) : place;
      return [p.x, p.y, back + deep * d.height(at)];
    });
    const [x0, y0] = line[0];
    const [x1, y1] = line[line.length - 1];
    return [[x0, y0, back], ...line, [x1, y1, inner]] as Array<[number, number, number]>;
  };
  // where the section turns sharply it is split, so that light catches an edge there
  const plain = [[0, back], ...us.map((u) => [u * f, back + deep * d.height({ u, s: half, f, repeat, corners: path.corners })]), [f, inner]];
  const cols: number[] = [];
  const joins: boolean[] = [];
  plain.forEach((p, k) => {
    cols.push(k);
    joins.push(k < plain.length - 1);
    if (!k || k === plain.length - 1) return;
    const a = new THREE.Vector2(p[0] - plain[k - 1][0], p[1] - plain[k - 1][1]).normalize();
    const b = new THREE.Vector2(plain[k + 1][0] - p[0], plain[k + 1][1] - p[1]).normalize();
    if (a.dot(b) < EDGE) {
      joins[joins.length - 1] = false;
      cols.push(k);
      joins.push(true);
    }
  });
  const wide = cols.length;
  const pos = new Float32Array(along.length * wide * 3);
  along.forEach((t, j) => {
    const line = section(t);
    cols.forEach((k, c) => pos.set(line[k], (j * wide + c) * 3));
  });
  const index: number[] = [];
  for (let j = 0; j < along.length - 1; j++)
    for (let c = 0; c < wide - 1; c++) {
      if (!joins[c]) continue;
      const a = j * wide + c;
      const b = a + wide;
      index.push(a, b, b + 1, a, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  if (!path.corners) {
    // no seam where it meets itself
    const n = g.attributes.normal as THREE.BufferAttribute;
    const last = (along.length - 1) * wide;
    const v = new THREE.Vector3();
    const o = new THREE.Vector3();
    for (let c = 0; c < wide; c++) {
      v.fromBufferAttribute(n, c).add(o.fromBufferAttribute(n, last + c)).normalize();
      n.setXYZ(c, v.x, v.y, v.z);
      n.setXYZ(last + c, v.x, v.y, v.z);
    }
  }
  return g;
}

/** A frame w × h cm centred on the origin, `f` thick, from `back` to `front`, going down to the glass at `inner`. Each straight side is its own run, so that grain follows it. */
export function mould(shape: MirrorShape, w: number, h: number, d: FrameDef, f: number, back: number, front: number, inner: number): Run[] {
  const run = (path: Path, turn = 0): Run => ({ geometry: sweep(path, d, f, back, front, inner), turn });
  if (shape === "round") return [run(ellipse(w, h))];
  const bottom = run(side(w, h));
  if (shape === "arch") return [bottom, run(overArch(w, h))];
  const right = run(side(h, w), Math.PI / 2);
  return [bottom, right, { ...bottom, turn: Math.PI }, { ...right, turn: -Math.PI / 2 }];
}

/** Where the beads of a beaded frame go. */
export function beadsAlong(shape: MirrorShape, w: number, h: number, inset: number, r: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const along = (path: Path, turn: number, closed: boolean) => {
    const len = shape === "round" ? path.length * (1 - (2 * inset) / ((w + h) / 2)) : path.length - 2 * inset;
    const n = Math.max(4, Math.round(len / (2.06 * r)));
    // even steps along the line rather than round the angle
    for (let i = 0; i < n; i++) {
      const { x, y } = path.at((i + (closed ? 0 : 0.5)) / n, inset);
      out.push([x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]);
    }
  };
  if (shape === "round") along(ellipse(w, h), 0, true);
  else {
    along(side(w, h), 0, false);
    if (shape === "arch") along(overArch(w, h), 0, false);
    else {
      along(side(w, h), Math.PI, false);
      along(side(h, w), Math.PI / 2, false);
      along(side(h, w), -Math.PI / 2, false);
    }
  }
  return out;
}
