import * as THREE from "three";
import type { BayWindowFeature, DoorFeature, ExteriorDesign, ExteriorWall, GarageDoor, OpeningTrim, WindowFeature } from "@/lib/types";
import { BAND_TIMBER, detailBrick, detailWall, plinthWall, TRIM_STONE, trimOf } from "@/lib/exterior/trim";
import { completeRoof } from "@/lib/exterior/roof";
import { completeWall } from "@/lib/exterior/walls";
import type { OutsideRoom, OutsideWall } from "@/lib/garden/outside";
import { decomposeWall } from "@/lib/geometry/walls";
import { paneFor, type Behind } from "./buildHouse";
import type { Kit } from "./kit";

/**
 * Trimmings round windows and doors, in the wall's own frame (cm): x along it,
 * y up from the floor, z into the house, with the bricks' face at `face`.
 */

type Opening = WindowFeature | BayWindowFeature | DoorFeature;
/** Four courses less a joint: a brick standing on end. */
const SOLDIER = 22.5;

/** Bricks turned on end, so their length runs up (or into) the wall. */
function onEnd(k: Kit, wall: ExteriorWall, color: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const { position: p, normal: n, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    const side = Math.abs(n.getX(i)) > 0.5;
    const level = Math.abs(n.getY(i)) > 0.5;
    uv.setXY(i, level ? p.getZ(i) - z0 : p.getY(i) - y0, side ? p.getZ(i) - z0 : p.getX(i) - x0);
  }
  k.add("skin", JSON.stringify(completeWall(detailBrick(wall, color))), g, 0);
}

/** The ledge under a window, from `front` back to `back`. */
export function sill(k: Kit, t: Required<OpeningTrim>, wall: ExteriorWall, x0: number, x1: number, y: number, front: number, back: number) {
  if (t.sill === "none") return;
  if (t.sill === "brick") onEnd(k, wall, t.sillColor, x0, x1, y - 7.5, y, front + 1.5, back);
  else if (t.sill === "timber") k.box("wood", t.sillColor, x0, x1, y - 5, y, front, back);
  else if (t.sill === "slate") k.box("render", t.sillColor, x0, x1, y - 3, y, front - 1, back, { vary: 0 });
  else k.box(t.sill === "painted" ? "plastic" : "render", t.sillColor, x0, x1, y - 5, y, front, back, { vary: 0 });
}

/** Bricks spreading out from the middle like a fan, in a bed of mortar. */
function fanned(k: Kit, color: string, x0: number, x1: number, y: number, h: number, face: number) {
  const out = (h / SOLDIER) * 11;
  const slab = (mat: "render", c: string, pts: [number, number][], front: number, vary: number) => k.add(mat, c, new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, v]) => new THREE.Vector2(x, v))), { depth: face + 8 - front, bevelEnabled: false }).translate(0, 0, front), vary);
  slab("render", "#c9c0b0", [[x0, y], [x1, y], [x1 + out, y + h], [x0 - out, y + h]], face - 0.4, 0);
  const n = Math.max(5, Math.round((x1 - x0) / 7.5) | 1);
  const [low, high] = [(x1 - x0) / n, (x1 - x0 + 2 * out) / n];
  for (let i = 0; i < n; i++) slab("render", color, [[x0 + i * low + 0.4, y + 0.4], [x0 + (i + 1) * low - 0.4, y + 0.4], [x0 - out + (i + 1) * high - 0.4, y + h - 0.2], [x0 - out + i * high + 0.4, y + h - 0.2]], face - 1, 0.12);
}

/** A moulded ledge over an opening, with a low gable on it for a pediment. */
function ledge(k: Kit, t: Required<OpeningTrim>, x0: number, x1: number, y: number, room: number, face: number) {
  const c = t.headColor;
  const still = { vary: 0 };
  const past = t.surround === "none" ? 8 : t.surroundCm + 2;
  const [a, b] = [x0 - past, x1 + past];
  const frieze = Math.min(9, room - 6);
  k.box("plastic", c, a + 2, b - 2, y, y + frieze, face - 2, face + 6, still);
  k.box("plastic", c, a, b, y + frieze, y + frieze + 2.5, face - 6, face + 6, still);
  k.box("plastic", c, a - 3, b + 3, y + frieze + 2.5, y + frieze + 5.5, face - 10, face + 6, still);
  const rise = Math.min(((b - a) / 2) * 0.42, room - frieze - 9);
  if (t.head !== "pediment" || rise < 8) return;
  const [m, foot] = [(a + b) / 2, y + frieze + 5.5];
  const gable = (pts: [number, number][], front: number) => k.add("plastic", c, new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, v]) => new THREE.Vector2(x, v))), { depth: face + 6 - front, bevelEnabled: false }).translate(0, 0, front), 0);
  gable([[a, foot], [b, foot], [m, foot + rise]], face - 3);
  for (const s of [-1, 1]) k.beam("plastic", c, [s < 0 ? a - 2 : b + 2, foot + 1.2, face - 3], [m, foot + rise + 1.2, face - 3], 3.4, 13, still);
}

/** Shutters folded back on the wall. `reach`: how much clear wall there is on the left and the right. */
function shutters(k: Kit, f: WindowFeature, t: Required<OpeningTrim>, face: number, reach: readonly [number, number]) {
  const gap = t.surround === "none" ? 1.5 : t.surroundCm + 1.5;
  const wide = Math.min(f.widthCm / 2, 55, reach[0] - gap - 1, reach[1] - gap - 1);
  // a pair, or none: one on its own looks like a mistake
  if (wide < 14) return;
  const c = t.shutterColor;
  const still = { vary: 0 };
  const [y0, y1] = [f.elevationCm, f.elevationCm + f.heightCm];
  const [front, back] = [face - 5, face - 1];
  for (const a of [f.offsetCm - gap - wide, f.offsetCm + f.widthCm + gap]) {
    const b = a + wide;
    if (t.shutters === "boarded") {
      const n = Math.max(2, Math.round(wide / 11));
      for (let i = 0; i < n; i++) k.box("plastic", c, a + (wide * i) / n + 0.3, a + (wide * (i + 1)) / n - 0.3, y0, y1, front + 1.5, back, { vary: 0.04 });
      for (const y of [y0 + f.heightCm * 0.14, y0 + f.heightCm * 0.78]) k.box("plastic", c, a + 1, b - 1, y, y + 9, front, front + 1.6, still);
    } else {
      const edge = Math.min(6, wide * 0.18);
      const mid = y0 + f.heightCm * 0.48;
      for (const x of [a, b - edge]) k.box("plastic", c, x, x + edge, y0, y1, front, back, still);
      for (const [p, q] of [[y0, y0 + 9], [mid - 3.5, mid + 3.5], [y1 - 7, y1]]) k.box("plastic", c, a + edge, b - edge, p, q, front, back, still);
      for (const [p, q] of [[y0 + 9, mid - 3.5], [mid + 3.5, y1 - 7]]) {
        if (t.shutters === "panelled") {
          k.box("plastic", `#${new THREE.Color(c).multiplyScalar(0.7).getHexString()}`, a + edge, b - edge, p, q, front + 2.6, back, still);
          k.box("plastic", c, a + edge + 2, b - edge - 2, p + 2, q - 2, front + 0.8, back, still);
          continue;
        }
        k.box("plastic", `#${new THREE.Color(c).multiplyScalar(0.45).getHexString()}`, a + edge, b - edge, p, q, back - 0.6, back, still);
        const n = Math.max(1, Math.round((q - p) / 4.6));
        for (let i = 0; i < n; i++) k.box("plastic", c, a + edge, b - edge, p + ((i + 0.5) * (q - p)) / n - 0.5, p + ((i + 0.5) * (q - p)) / n + 0.5, front + 0.2, back - 0.2, { ...still, rot: [-0.7, 0, 0] });
      }
    }
    // what holds it back
    k.box("metal", "#2b2d2f", (a + b) / 2 - 1.2, (a + b) / 2 + 1.2, y0 - 3, y0 + 3, front - 0.8, front, still);
  }
}

/** A box of flowers on brackets, just under the sill. */
function windowBox(k: Kit, f: WindowFeature, t: Required<OpeningTrim>, face: number) {
  const still = { vary: 0 };
  const [x0, x1] = [f.offsetCm + 2, f.offsetCm + f.widthCm - 2];
  const top = f.elevationCm - 7;
  const [front, back] = [face - 24, face - 3];
  k.box("plastic", t.boxColor, x0, x1, top - 17, top, front, back, still);
  k.box("plastic", t.boxColor, x0 - 1, x1 + 1, top - 2.5, top + 0.5, front - 1, back, still);
  k.box("soil", "#3a2f27", x0 + 1.5, x1 - 1.5, top, top + 1, front + 1.5, back - 1.5, still);
  for (const x of [x0 + 12, x1 - 12]) k.box("metal", "#2b2d2f", x - 1.2, x + 1.2, top - 21, top - 17, front + 3, face, still);
  // small leaves and heads, thickest along the front and spilling over it
  const n = Math.round((x1 - x0) / 0.9);
  const greens = ["#4f7a3a", "#648f45", "#3f6733"];
  for (let i = 0; i < n; i++) {
    const over = k.random() < 0.35;
    const at: [number, number, number] = [k.between(x0 + 2, x1 - 2), over ? top - k.between(0, 9) : top + k.between(1, 9), over ? front - k.between(1, 4) : k.between(front, back - 4)];
    k.ball("fabric", greens[i % 3], at, [k.between(2, 3.6), k.between(1, 2), k.between(1.6, 2.8)], 5, { rot: [k.between(-1, 1), k.between(0, 3), k.between(-1, 1)], vary: 0.2 });
    if (i % 2) k.ball("fabric", t.flowerColor, [at[0] + k.between(-3, 3), at[1] + k.between(1.5, 4), at[2] - k.between(0.5, 2.5)], k.between(1.5, 2.6), 6, { vary: 0.15 });
  }
}

function head(k: Kit, t: Required<OpeningTrim>, wall: ExteriorWall, x0: number, x1: number, y: number, room: number, face: number) {
  const h = Math.min(t.head === "soldier" ? SOLDIER : 18, room);
  if (t.head === "none" || h < 7) return;
  if (t.head === "fanned") return fanned(k, detailBrick(wall, t.headColor).color, x0, x1, y, Math.min(SOLDIER, room), face);
  if (t.head === "hood" || t.head === "pediment") return ledge(k, t, x0, x1, y, room, face);
  if (t.head === "soldier") return onEnd(k, wall, t.headColor, x0 - 7.5, x1 + 7.5, y, y + h, face - 0.8, face + 10);
  if (t.head === "timber") return void k.box("wood", t.headColor, x0 - 18, x1 + 18, y, y + h, face - 2, face + 10);
  k.box("render", t.headColor, x0 - 14, x1 + 14, y, y + h, face - 1.5, face + 10, { vary: 0 });
  if (t.head !== "keystone") return;
  const m = (x0 + x1) / 2;
  const top = Math.min(h + 7, room);
  const g = new THREE.ExtrudeGeometry(new THREE.Shape([[-7, -2], [7, -2], [11, top], [-11, top]].map(([x, v]) => new THREE.Vector2(m + x, y + v))), { depth: 8, bevelEnabled: false });
  k.add("render", t.headColor, g.translate(0, 0, face - 5), 0);
}

/** Where a canopy sits: over whatever spans the top of the door. */
function canopyAt(t: Required<OpeningTrim>, f: Opening) {
  const over = t.surround === "pilasters" ? 30 : t.head === "pediment" ? 52 : t.head !== "none" ? 24 : t.surround !== "none" ? t.surroundCm + 4 : 8;
  const [x0, x1] = [f.offsetCm - 24, f.offsetCm + f.widthCm + 24];
  const y = f.elevationCm + f.heightCm + over;
  const deep = t.canopy === "porch" ? 125 : t.canopy === "pitched" ? 80 : 75;
  return { x0, x1, y, deep, rise: t.canopy === "flat" ? 10 : Math.min(62, ((x1 - x0) / 2) * 0.7) };
}

function canopy(k: Kit, t: Required<OpeningTrim>, f: Opening, design: ExteriorDesign, face: number) {
  if (t.canopy === "none") return;
  const { x0, x1, y, deep, rise } = canopyAt(t, f);
  const c = t.canopyColor;
  const front = face - deep;
  const still = { vary: 0 };
  if (t.canopy === "flat") {
    k.box("plastic", c, x0, x1, y, y + rise, front, face + 1, still);
    k.box("metal", "#4a4f53", x0 - 1, x1 + 1, y + rise, y + rise + 1.6, front - 1, face + 1, still);
    return;
  }
  const m = (x0 + x1) / 2;
  const roof = completeRoof(design.roof);
  const slates = JSON.stringify(roof.shape === "flat" ? { covering: "slate", color: "#4f555d", weathering: roof.weathering } : { covering: roof.covering, color: roof.color, weathering: roof.weathering });
  const across = (pts: [number, number][], z0: number, z1: number) => k.add("plastic", c, new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, v]) => new THREE.Vector2(x, v))), { depth: z1 - z0, bevelEnabled: false }).translate(0, 0, z0), 0);
  // the boards the tiles lie on, the filled gable at the front and a ceiling
  across([[x0, y], [x1, y], [x1, y + 5], [m, y + rise + 5], [x0, y + 5]], front, front + 4);
  across([[x0, y + 1], [m, y + rise + 1], [x1, y + 1], [x1, y + 5], [m, y + rise + 5], [x0, y + 5]], front + 4, face + 1);
  k.box("plastic", c, x0 + 2, x1 - 2, y, y + 1.5, front + 4, face + 1, still);
  const [e, g] = [6, front - 4];
  const drop = (e * rise) / ((x1 - x0) / 2);
  const long = Math.hypot((x1 - x0) / 2 + e, rise + drop);
  for (const s of [-1, 1]) {
    const edge = s < 0 ? x0 - e : x1 + e;
    const [low, high] = [y + 5.5 - drop, y + rise + 5.5];
    const top: [number, number, number, number, number][] = [[edge, low, g, 0, 0], [edge, low, face + 1, 0, 1], [m, high, face + 1, 1, 1], [m, high, g, 1, 0]];
    const order = s < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    const slab = (lift: number, turn: boolean) => {
      const at: number[] = [];
      const uv: number[] = [];
      for (const i of turn ? [...order].reverse() : order) {
        const [x, v, z, up, along] = top[i];
        at.push(x, v + lift, z);
        uv.push(along * (face + 1 - g), up * long);
      }
      const b = new THREE.BufferGeometry();
      b.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
      b.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      b.computeVertexNormals();
      return b;
    };
    k.add("roofing", slates, slab(2.5, false), 0);
    k.add("plastic", c, slab(0, true), 0);
    // the tiles' edges, along the eaves and up the front
    k.beam("plastic", c, [edge, low + 1.2, g], [edge, low + 1.2, face + 1], 2.4, 2.4, still);
    k.beam("plastic", c, [edge, low + 1.2, g], [m, high + 1.2, g], 2.6, 2.6, still);
  }
  k.rod("roofing", slates, [m, y + rise + 6, g], [m, y + rise + 6, face + 1], 6, 6, 10, still);
  if (t.canopy === "pitched") {
    // brackets back to the wall
    for (const x of [x0 + 8, x1 - 8]) {
      k.box("plastic", c, x - 3, x + 3, y - 46, y, face - 6, face, still);
      k.beam("plastic", c, [x, y - 42, face - 4], [x, y - 3, front + 14], 6, 6, still);
      k.box("plastic", c, x - 3, x + 3, y - 6, y, front + 6, face, still);
    }
    return;
  }
  for (const x of [x0 + 8, x1 - 8]) {
    k.box("plastic", c, x - 6, x + 6, 0, y, front + 5, front + 17, still);
    k.box("plastic", c, x - 8, x + 8, 0, 16, front + 3, front + 19, still);
    k.box("plastic", c, x - 8, x + 8, y - 6, y, front + 3, front + 19, still);
    k.box("plastic", c, x - 5, x + 5, 0, y, face - 5, face, still);
  }
  k.box("render", TRIM_STONE, x0 - 4, x1 + 4, -8, 0.4, front - 4, face, still);
}

/** Everything round a plain opening but its frame. `top` is where its wall ends. */
export function trimmings(k: Kit, f: WindowFeature | DoorFeature, t: Required<OpeningTrim>, wall: ExteriorWall, design: ExteriorDesign, face: number, top: number, reach: readonly [number, number]) {
  const [x0, x1] = [f.offsetCm, f.offsetCm + f.widthCm];
  const [y0, y1] = [f.elevationCm, f.elevationCm + f.heightCm];
  const c = t.surroundColor;
  const room = top - y1 - 0.5;
  const still = { vary: 0 };
  const w = Math.min(t.surroundCm, reach[0], reach[1]);
  // the surround goes over the top too, unless something else does
  const over = t.head === "none" && room > 3 ? Math.min(w, room) : 0;
  if (f.type === "window" && t.shutters !== "none") shutters(k, f, t, face, reach);
  if (f.type === "window" && t.box) windowBox(k, f, t, face);
  if (t.surround !== "pilasters") head(k, t, wall, x0, x1, y1, room, face);
  if (t.surround === "band") {
    for (const [a, b] of [[x0 - w, x0], [x1, x1 + w]]) k.box("render", c, a, b, y0, y1, face - 2.5, face + 6, still);
    if (over) k.box("render", c, x0 - w, x1 + w, y1, y1 + over, face - 2.5, face + 6, still);
  } else if (t.surround === "moulded") {
    // flat, with a raised edge outside and a small step beside the frame
    for (const [from, to, out] of [[0, w, 2.5], [w * 0.68, w, 5], [0, w * 0.18, 3.6]]) {
      for (const [a, b] of [[x0 - to, x0 - from], [x1 + from, x1 + to]]) k.box("plastic", c, a, b, y0, over ? y1 + Math.min(from, over) : y1, face - out, face + 6, still);
      if (over > from) k.box("plastic", c, x0 - to, x1 + to, y1 + from, y1 + Math.min(to, over), face - out, face + 6, still);
    }
  } else if (t.surround === "blocks") {
    const n = Math.max(2, Math.round((y1 - y0) / 24));
    for (let i = 0; i < n; i++) {
      const long = w * (i % 2 ? 1 : 1.7);
      const [a, b] = [y0 + ((y1 - y0) * i) / n, y0 + ((y1 - y0) * (i + 1)) / n - 0.8];
      for (const [p, q] of [[x0 - long, x0], [x1, x1 + long]]) k.box("render", c, p, q, a, b, face - 2.5, face + 6, { vary: 0.05 });
    }
    if (over) k.box("render", c, x0 - w * 1.7, x1 + w * 1.7, y1, y1 + over, face - 2.5, face + 6, still);
  } else if (t.surround === "brick") {
    const brick = detailWall(wall, c);
    const n = Math.max(1, Math.round((y1 - y0) / 22.5));
    for (let i = 0; i < n; i++) {
      const long = w * (i % 2 ? 1 : 1.7);
      const [a, b] = [y0 + ((y1 - y0) * i) / n, y0 + ((y1 - y0) * (i + 1)) / n];
      for (const [p, q] of [[x0 - long, x0], [x1, x1 + long]]) faced(k, brick, p, q, a, b, face - 1.5, face + 6);
    }
    if (over > 7) onEnd(k, wall, c, x0 - w * 1.7, x1 + w * 1.7, y1, y1 + Math.min(SOLDIER, room), face - 1.5, face + 8);
  } else if (t.surround === "pilasters") {
    for (const [a, b] of [[x0 - 16, x0 - 1], [x1 + 1, x1 + 16]]) {
      k.box("plastic", c, a, b, y0, y1, face - 5, face + 4, still);
      k.box("plastic", c, a - 1.5, b + 1.5, y0, y0 + 20, face - 7, face + 4, still);
      k.box("plastic", c, a - 1.5, b + 1.5, y1 - 7, y1, face - 7, face + 4, still);
    }
    const h = Math.min(27, room);
    if (h > 8) {
      k.box("plastic", c, x0 - 17, x1 + 17, y1, y1 + h - 6, face - 6, face + 4, still);
      k.box("plastic", c, x0 - 21, x1 + 21, y1 + h - 6, y1 + h - 3, face - 11, face + 4, still);
      k.box("plastic", c, x0 - 24, x1 + 24, y1 + h - 3, y1 + h, face - 15, face + 4, still);
    }
  }
  canopy(k, t, f, design, face);
}

type Hole = { x0: number; x1: number; y0: number; y1: number };

/** A course standing `out` from a wall, `high` tall from `at` above its bottom, left out at its openings. */
function course(w: OutsideWall, holes: Hole[], at: number, high: number, out: number, draw: (x0: number, x1: number, y0: number, y1: number) => void) {
  const near = holes.map((h) => ({ ...h, y0: h.y0 - at, y1: h.y1 - at })).filter((h) => h.y1 > 0 && h.y0 < high);
  for (const r of decomposeWall(w.x0, w.x1, Math.min(high, w.y1 - w.y0 - at), near)) {
    // round the corner, to meet the next wall's
    const [a, b] = [r.x0 <= w.x0 + 0.1 ? r.x0 - out : r.x0, r.x1 >= w.x1 - 0.1 ? r.x1 + out : r.x1];
    if (b - a >= 1 && r.y1 - r.y0 >= 1) draw(a, b, w.y0 + at + r.y0, w.y0 + at + r.y1);
  }
}

/** A block faced like a wall, its picture running along it and up. */
function faced(k: Kit, wall: ExteriorWall, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const { position: p, normal: n, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) uv.setXY(i, Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i), Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i));
  k.add("skin", JSON.stringify(completeWall(wall)), g, 0);
}

/** The course between floors, or where the two halves of the house meet: from `at` above the wall's bottom. */
export function band(k: Kit, w: OutsideWall, holes: Hole[], wall: ExteriorWall, look: NonNullable<ExteriorDesign["band"]>, face: number, at: number) {
  const { style, color } = look;
  const out = style === "brick" ? 1.5 : 3;
  course(w, holes, at, style === "brick" ? SOLDIER : style === "timber" ? 18 : 16, out, (x0, x1, y0, y1) => {
    if (style === "brick") onEnd(k, wall, color ?? "", x0, x1, y0, y1, face - out, face + 8);
    else if (style === "timber") k.box("wood", color ?? BAND_TIMBER, x0, x1, y0, y1, face - out, face + 8);
    else k.box("render", color ?? TRIM_STONE, x0, x1, y0, y1, face - out, face + 8, { vary: 0 });
  });
}

/** The course round the foot of the house. */
export function plinth(k: Kit, w: OutsideWall, holes: Hole[], wall: ExteriorWall, look: NonNullable<ExteriorDesign["plinth"]>, face: number) {
  const finish = plinthWall(look, wall);
  course(w, holes, 0, look.heightCm - w.y0, 2.5, (x0, x1, y0, y1) => faced(k, finish, x0, x1, y0, y1, face - 2.5, face + 6));
}

/** Which ends of a wall are corners of the house. */
export interface Ends {
  x0: boolean;
  x1: boolean;
}

/** Long and short blocks up the corners, a long one on this wall meeting a short one round the corner. */
export function cornerStones(k: Kit, w: OutsideWall, holes: Hole[], wall: ExteriorWall, look: NonNullable<ExteriorDesign["corners"]>, face: number, floor: number, ends: Ends) {
  const brick = look.style === "brick";
  const out = brick ? 1.5 : 2.5;
  // four courses of brick; the rows carry on up from floor to floor
  const high = 30;
  const first = Math.floor((floor + w.y0) / high);
  for (const [end, s] of [["x0", 1], ["x1", -1]] as const) {
    if (!ends[end]) continue;
    const corner = w[end];
    for (let n = first; n * high < floor + w.y1; n++) {
      const [y0, y1] = [Math.max(n * high - floor, w.y0), Math.min((n + 1) * high - floor - (brick ? 0 : 0.8), w.y1 - 0.4)];
      if (y1 - y0 < 3) continue;
      const long = (n % 2 === 0) === (end === "x0");
      let to = corner + s * (long ? 45 : 22.5);
      // stop at an opening close to the corner
      for (const h of holes) if (h.y0 + w.y0 < y1 && h.y1 + w.y0 > y0) to = s > 0 ? (h.x1 > corner ? Math.min(to, h.x0) : to) : h.x0 < corner ? Math.max(to, h.x1) : to;
      if ((to - corner) * s < 5) continue;
      const [a, b] = [corner - s * out, to].sort((p, q) => p - q);
      if (brick) faced(k, detailWall(wall, look.color), a, b, y0, y1, face - out, face + 6);
      else k.box("render", look.color ?? TRIM_STONE, a, b, y0, y1, face - out, face + 6, { vary: 0.05 });
    }
  }
}

/** The front of a closed garage door, in the pattern it was given. */
export function garageFront(k: Kit, garage: GarageDoor, color: string, x0: number, x1: number, y0: number, y1: number, face: number, behind: Behind) {
  const still = { vary: 0 };
  const roller = garage.opens === "roller";
  const rows = roller ? Math.round((y1 - y0) / 7.7) : 5;
  const h = (y1 - y0) / rows;
  const cells = Math.max(2, Math.round((x1 - x0) / 58));
  const cw = (x1 - x0) / cells;
  const shade = `#${new THREE.Color(color).multiplyScalar(0.45).getHexString()}`;
  // the shadow line in the joints
  k.box("plastic", shade, x0, x1, y0, y1, face + 8.4, face + 12, still);
  for (let i = 0; i < rows; i++) {
    const [a, b] = [y0 + i * h + 0.8, y0 + (i + 1) * h];
    const plain = () => k.box("plastic", color, x0, x1, a, b, face + 7, face + 9, still);
    if (roller) plain();
    else if (garage.windows && i === 3) {
      plain();
      for (let n = 0; n < cells; n++) {
        const [p, q] = [x0 + n * cw + 9, x0 + (n + 1) * cw - 9];
        k.box(...behind, p, q, a + 8, b - 9, face + 6.6, face + 7, still);
        k.box(paneFor(behind), "#ffffff", p, q, a + 8, b - 9, face + 6, face + 6.4);
      }
    } else if (garage.look === "ribbed") {
      const n = Math.max(2, Math.round(h / 11));
      for (let r = 0; r < n; r++) k.box("plastic", color, x0, x1, a + ((b - a) * r) / n + (r ? 1.2 : 0), a + ((b - a) * (r + 1)) / n, face + 7, face + 9, still);
    } else if (garage.look === "boarded") {
      const n = Math.max(4, Math.round((x1 - x0) / 12));
      for (let c = 0; c < n; c++) k.box("plastic", color, x0 + ((x1 - x0) * c) / n + (c ? 1.2 : 0), x0 + ((x1 - x0) * (c + 1)) / n, i ? a - 0.8 : a, b, face + 7, face + 9, still);
    } else {
      plain();
      if (garage.look === "georgian") for (let n = 0; n < cells; n++) {
        const [p, q] = [x0 + n * cw + 7, x0 + (n + 1) * cw - 7];
        // a groove round a raised panel
        k.box("plastic", shade, p, q, a + 6, b - 6, face + 6.6, face + 8, still);
        k.box("plastic", color, p + 1.6, q - 1.6, a + 7.6, b - 7.6, face + 5.2, face + 8, still);
      }
    }
  }
}

/** Plain solids where canopies and porches are, in house plan centimetres, for the shade they throw. */
export function canopyShadows(rooms: OutsideRoom[], design: ExteriorDesign): THREE.BufferGeometry[] {
  return rooms.flatMap((r) =>
    r.walls.flatMap((w) =>
      w.features.flatMap((f) => {
        const t = trimOf(design, f, r.room.house.level);
        if (t.canopy === "none") return [];
        const { x0, x1, y, deep, rise } = canopyAt(t, f);
        const { a, dir } = w.wall;
        const g = new THREE.BoxGeometry(x1 - x0, t.canopy === "flat" ? rise : rise / 2, deep).toNonIndexed();
        g.translate((x0 + x1) / 2, y + rise / 2, -w.thick - deep / 2);
        return [g.applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.atan2(dir.z, dir.x)).setPosition(a.x, r.floor, a.z))];
      }),
    ),
  );
}
