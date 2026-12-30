"use client";

import * as THREE from "three";
import type { FurniturePlacement } from "@/lib/types";
import { hasBack, seatTop, seatingLook, type SeatingLook } from "@/lib/furniture/seating";
import { Kit, type V3 } from "../../garden/kit";
import { loft } from "../dressing/shapes";

/**
 * The shapes of dining chairs and stools (see lib/furniture/seating.ts). Each
 * is a seat, legs and a back, built to the piece's own width, depth, height
 * and seat height, and merged into one mesh per material, so a table with
 * eight chairs stays cheap to draw.
 */
export type SeatPart = "seat" | "back" | "frame" | "cane" | "cord";
type K = Kit<SeatPart>;
export type SeatingPiece = Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm" | "heightCm">;

const C = "#ffffff";
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = THREE.MathUtils.clamp;

/* ----------------------------------- Shapes ---------------------------------- */

interface SheetOpts {
  /** How rounded the edge is: 2 a cushion, 8 a crisp board. */
  edge?: number;
  nu?: number;
  nv?: number;
  /** Extra depth of the front face at a point, 0..1 of the thickness taken away. */
  carve?: (u: number, v: number) => number;
}

/**
 * A panel with thickness that follows a surface: the middle of it at (u, v),
 * u from -1 to 1 across and v from 0 to 1 up. Its front is where u × v points.
 */
function sheet(k: K, mat: SeatPart, at: (u: number, v: number) => V3, thick: number, o: SheetOpts = {}) {
  const nu = o.nu ?? 20;
  const nv = o.nv ?? 14;
  const edge = o.edge ?? 6;
  // closer together towards the edges, where it rounds over
  const us = Array.from({ length: nu + 1 }, (_, i) => Math.sin((Math.PI / 2) * ((2 * i) / nu - 1) * 0.999) );
  const vs = Array.from({ length: nv + 1 }, (_, i) => 0.5 + 0.5 * Math.sin((Math.PI / 2) * ((2 * i) / nv - 1)));
  us[0] = -1;
  us[nu] = 1;
  const P = (u: number, v: number) => new THREE.Vector3(...at(u, v));
  const round = (t: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), edge)), 1 / Math.min(edge, 2.5));
  const pos: number[] = [];
  const front: number[][] = [];
  const back: number[][] = [];
  const e = 0.01;
  for (let i = 0; i <= nu; i++) {
    front.push([]);
    back.push([]);
    for (let j = 0; j <= nv; j++) {
      const [u, v] = [us[i], vs[j]];
      const p = P(u, v);
      const rim = i === 0 || i === nu || j === 0 || j === nv;
      if (rim) {
        front[i].push(pos.length / 3);
        back[i].push(pos.length / 3);
        pos.push(p.x, p.y, p.z);
        continue;
      }
      const du = P(Math.min(1, u + e), v).sub(P(Math.max(-1, u - e), v));
      const dv = P(u, Math.min(1, v + e)).sub(P(u, Math.max(0, v - e)));
      const n = du.cross(dv).normalize();
      const t = (thick / 2) * round(u) * round(2 * v - 1);
      const f = p.clone().addScaledVector(n, t - thick * (o.carve?.(u, v) ?? 0) * round(u) * round(2 * v - 1));
      const b = p.clone().addScaledVector(n, -t);
      front[i].push(pos.length / 3);
      pos.push(f.x, f.y, f.z);
      back[i].push(pos.length / 3);
      pos.push(b.x, b.y, b.z);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const [a, b, c, d] = [front[i][j], front[i + 1][j], front[i + 1][j + 1], front[i][j + 1]];
      idx.push(a, b, c, a, c, d);
      const [q, r, s, t] = [back[i][j], back[i + 1][j], back[i + 1][j + 1], back[i][j + 1]];
      idx.push(q, s, r, q, t, s);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  k.add(mat, C, g);
}

/** A bent round bar through points. */
function tube(k: K, mat: SeatPart, pts: V3[], r: number, o: { seg?: number; closed?: boolean; bend?: number } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), o.closed, "catmullrom", o.bend ?? 0.5);
  k.add(mat, C, new THREE.TubeGeometry(curve, o.seg ?? Math.max(16, pts.length * 6), r, 8, !!o.closed));
  if (!o.closed) for (const p of [pts[0], pts[pts.length - 1]]) k.ball(mat, C, p, r, 8);
}

/** A bent metal bar: straight runs with tight, even corners. */
function bar(k: K, pts: V3[], r: number, corner = 5) {
  const path = new THREE.CurvePath<THREE.Vector3>();
  const v = pts.map((p) => new THREE.Vector3(...p));
  let from = v[0];
  for (let i = 1; i < v.length - 1; i++) {
    const c = Math.min(corner, v[i].distanceTo(v[i - 1]) / 2.1, v[i].distanceTo(v[i + 1]) / 2.1);
    const a = v[i].clone().addScaledVector(v[i - 1].clone().sub(v[i]).normalize(), c);
    const b = v[i].clone().addScaledVector(v[i + 1].clone().sub(v[i]).normalize(), c);
    path.add(new THREE.LineCurve3(from, a));
    path.add(new THREE.QuadraticBezierCurve3(a, v[i], b));
    from = b;
  }
  path.add(new THREE.LineCurve3(from, v[v.length - 1]));
  const pt: THREE.Vector3[] = [];
  for (const c of path.curves) for (const p of c.getPoints(c instanceof THREE.LineCurve3 ? 1 : 6)) if (!pt.length || pt[pt.length - 1].distanceTo(p) > 0.05) pt.push(p);
  for (let i = 0; i < pt.length - 1; i++) {
    k.rod("frame", C, pt[i].toArray() as V3, pt[i + 1].toArray() as V3, r, r, 10);
    if (i) k.ball("frame", C, pt[i].toArray() as V3, r, 10);
  }
}

/** Half the width of a panel with rounded corners at height t (0..1) of its height. */
const rounded = (half: number, height: number, r: number, top = true, bottom = true) => (t: number) => {
  const up = t * height;
  const e = Math.min(top ? height - up : Infinity, bottom ? up : Infinity);
  return e >= r ? half : half - r + Math.sqrt(Math.max(0, r * r - (r - e) * (r - e)));
};

/* ------------------------------------ Seat ----------------------------------- */

interface Frame {
  k: K;
  look: SeatingLook;
  w: number;
  d: number;
  h: number;
  /** Top of the seat, and the underside the legs meet. */
  S: number;
  under: number;
  /** Half the seat's width, its front and back edges, and their middle. */
  hw: number;
  zf: number;
  zb: number;
  zm: number;
  round: boolean;
  back: boolean;
}

function buildSeat(f: Frame) {
  const { k, look, S, hw, zf, zb, zm } = f;
  const rz = (zf - zb) / 2;
  const square = f.round ? 0 : 2.4;
  const slice = (t: number, s: number, square2 = 0) => ({ t, c: [0, zm] as [number, number], r: [hw - square2 - (1 - s) * hw, rz - square2 - (1 - s) * rz] as [number, number] });
  // a wooden seat between padded parts is part of the frame
  const mat: SeatPart = look.seat === "wood" && look.back === "fabric" ? "frame" : "seat";
  if (look.kind === "saddle") {
    // dips in the middle and comes up at the sides
    const half = rounded(hw, zf - zb, 5);
    sheet(k, mat, (u, v) => [u * half(v), S - 4.2 + 2.2 * u * u, lerp(zf, zb, v)], look.seat === "fabric" ? 5 : 4, { edge: 6, nu: 24, nv: 16 });
    return;
  }
  if (look.seat === "fabric") {
    const T = f.S - f.under - 1.6;
    // the board it is upholstered on, then the cushion, domed a little
    loft(k, "frame", C, "y", [slice(f.under, 1, 1.4), slice(f.under + 1.7, 1, 1.2)], { seg: 40, square });
    loft(k, "seat", C, "y", [slice(S - T, 1, 0.8), slice(S - T + 0.8, 1, 0.15), slice(S - T * 0.45, 1), slice(S - T * 0.2, 1, 0.5), slice(S - 0.75, 1, 1.7), slice(S - 0.35, 0.8), slice(S - 0.08, 0.45), slice(S, 0.12)], { seg: 48, square });
    if (look.detail === "piped") rim(f, S - T * 0.2, 0.35, square);
    if (look.detail === "buttoned" && f.round) k.ball("seat", C, [0, S - 0.2, zm], [1.4, 0.6, 1.4], 12);
    return;
  }
  if (look.seat === "woven") {
    // cord wrapped over four rails: the pattern is a picture of the whole seat (see SeatingModel), laid on from above
    const own = new Kit<SeatPart>(1);
    loft(own, "cord", C, "y", [slice(S - 3.6, 1, 1.4), slice(S - 3, 1, 0.4), slice(S - 1.8, 1), slice(S - 0.7, 1, 0.4), slice(S, 1, 1.6), slice(S - 0.35, 0.8), slice(S - 0.7, 0.45), slice(S - 0.8, 0.1)], { seg: 48, square });
    const [{ geometry }] = own.merged();
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) uv.setXY(i, 0.5 + position.getX(i) / (2 * hw), 0.5 - (position.getZ(i) - zm) / (2 * rz));
    k.add("cord", C, geometry);
    return;
  }
  const T = look.kind === "cafe" ? 1.6 : 3;
  loft(k, mat, C, "y", [slice(S - T, 1, 0.9), slice(S - T + 0.7, 1, 0.1), slice(S - 0.8, 1), slice(S - 0.2, 1, 0.5), slice(S, 1, 1.2), slice(S - 0.35, 0.72), slice(S - 0.5, 0.2)], { seg: 48, square });
}

/** A cord sewn round the edge of the seat. */
function rim(f: Frame, y: number, r: number, square: number) {
  const n = 48;
  const e = 1 / (1 + square);
  const rz = (f.zf - f.zb) / 2;
  const pts = Array.from({ length: n }, (_, i): V3 => {
    const a = (i / n) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return [Math.sign(c) * Math.pow(Math.abs(c), e) * (f.hw - 0.35), y, f.zm + Math.sign(s) * Math.pow(Math.abs(s), e) * (rz - 0.35)];
  });
  tube(f.k, "seat", pts, r, { closed: true, seg: 96 });
}

/* ------------------------------------ Legs ----------------------------------- */

/** Where a leg is at a height: it leans out from under the seat towards the floor. */
interface Leg {
  top: V3;
  foot: V3;
}
const along = (l: Leg, y: number): V3 => {
  const t = (l.top[1] - y) / (l.top[1] - l.foot[1]);
  return [lerp(l.top[0], l.foot[0], t), y, lerp(l.top[2], l.foot[2], t)];
};

function buildLegs(f: Frame): Leg[] {
  const { k, look, w, d, under: U, hw, zf, zb, zm, S } = f;
  const style = look.legs;
  const tall = S > 55;
  const y = U + 0.6;
  const W = w / 2;
  const D = d / 2;
  if (style === "swivel") {
    const R = Math.min(W, D) * (tall ? 0.95 : 0.98);
    k.turned("frame", C, [0, 0, 0], [[0, 0], [R, 0], [R, 0.7], [R * 0.9, 1.3], [R * 0.3, 2.4], [3, 4], [2.6, 7]], 40);
    k.rod("frame", C, [0, 3, 0], [0, U - 8, 0], 2.4, 2.4, 20);
    k.rod("frame", C, [0, U - 14, 0], [0, y, 0], 3.1, 3.1, 20);
    k.rod("frame", C, [0, U - 1.6, 0], [0, y, 0], Math.min(hw, 14) * 0.5, Math.min(hw, 14) * 0.8, 24);
    if (look.footrest !== "none") {
      const fy = clamp(S - 45, 16, 36);
      const r = Math.min(W, D) * 0.78;
      k.ring("frame", C, [0, fy, 0], r, 1, { rot: [Math.PI / 2, 0, 0], seg: 40 });
      for (const a of [0, 1, 2]) k.rod("frame", C, [0, fy, 0], [Math.sin(a * 2.094) * r, fy, Math.cos(a * 2.094) * r], 0.8, 0.8, 8);
    }
    return [];
  }
  if (style === "cantilever") {
    const r = 1.25;
    const x = hw - 1.5;
    // up the front, back under the seat; and along the floor, joined behind
    bar(k, [[-x, y - 1, zb + 2], [-x, y - 1, zf - 3.5], [-x, r, zf - 1.5], [-x, r, -D + r], [x, r, -D + r], [x, r, zf - 1.5], [x, y - 1, zf - 3.5], [x, y - 1, zb + 2]], r, 7);
    bar(k, [[-x, y - 1, zb + 3], [x, y - 1, zb + 3]], r * 0.8);
    return [];
  }
  const xt = look.kind === "saddle" ? hw - 6 : f.round ? hw * 0.62 : hw - (style === "tapered" || style === "turned" ? 4.5 : 2.4);
  const zt = (s: number) => (f.round ? zm + s * ((zf - zb) / 2) * 0.62 : look.kind === "saddle" ? zm + s * ((zf - zb) / 2 - 6) : s > 0 ? zf - (style === "square" ? 2.4 : 4.5) : zb + 2.4);
  const straight = style === "square" && look.kind !== "cafe" && !f.round && !tall;
  const lean = straight ? 0 : tall ? 4 : 3;
  const xf = f.round ? W * 0.7 : Math.min(W - 1.6, xt + lean);
  const zfoot = (s: number) => (f.round ? s * D * 0.7 : s > 0 ? Math.min(D - 1.6, zt(1) + (straight ? 0 : lean * 0.7)) : -D + 1.6);
  const legs: Leg[] = [];
  for (const sx of [-1, 1]) for (const sz of [1, -1]) legs.push({ top: [sx * xt, y, zt(sz)], foot: [sx * xf, 0, zfoot(sz)] });
  if (style === "sled") {
    const r = 1;
    for (const sx of [-1, 1]) {
      const [front, back] = [legs.find((l) => l.top[0] * sx > 0 && l.top[2] > zm)!, legs.find((l) => l.top[0] * sx > 0 && l.top[2] < zm)!];
      bar(k, [front.top, [front.foot[0], r, front.foot[2]], [back.foot[0], r, back.foot[2]], back.top], r, 4);
    }
    for (const s of [1, -1]) bar(k, [[-xt, y - 0.8, zt(s)], [xt, y - 0.8, zt(s)]], r * 0.8);
  } else {
    for (const l of legs) {
      if (style === "hairpin") {
        const side = Math.sign(l.top[0]);
        for (const [dx, dz] of [[-side * 5.5, 0], [0, -Math.sign(l.top[2] - zm) * 5.5]]) k.rod("frame", C, [l.foot[0], 0.6, l.foot[2]], [l.top[0] + dx, y, l.top[2] + dz], 0.6, 0.6, 8);
        k.ball("frame", C, [l.foot[0], 0.7, l.foot[2]], 0.7, 8);
      } else if (style === "slim") {
        k.rod("frame", C, l.foot, l.top, 0.8, 1.1, 12);
      } else if (style === "square") {
        k.beam("frame", C, l.foot, l.top, look.kind === "cafe" ? 3 : 3.4, look.kind === "cafe" ? 2.4 : 3.4);
      } else if (style === "turned") {
        // rings and swellings turned on a lathe
        const at = (t: number) => along(l, y * t);
        const rows: Array<[number, number]> = [[0, 0.95], [0.06, 1.25], [0.2, 1.1], [0.42, 1.75], [0.6, 1.5], [0.63, 1.95], [0.66, 1.95], [0.69, 1.35], [0.74, 1.35], [0.77, 1.9], [0.8, 1.9], [0.83, 1.45], [1, 1.75]];
        for (let i = 0; i < rows.length - 1; i++) k.rod("frame", C, at(rows[i][0]), at(rows[i + 1][0]), rows[i][1], rows[i + 1][1], 14);
      } else k.rod("frame", C, l.foot, l.top, 1.05, 1.95, 16);
    }
    if (look.metalLegs || look.kind === "shell") for (const [a, b] of [[0, 2], [1, 3], [0, 1], [2, 3]]) k.rod("frame", C, legs[a].top, legs[b].top, 0.8, 0.8, 8);
    // rails under a wooden seat
    else if (!f.round && look.kind !== "saddle") for (const [a, b] of [[0, 2], [1, 3], [0, 1], [2, 3]]) k.beam("frame", C, [legs[a].top[0], U - 2, legs[a].top[2]], [legs[b].top[0], U - 2, legs[b].top[2]], a + b === 2 || a + b === 4 ? 1.8 : 4.4, a + b === 2 || a + b === 4 ? 4.4 : 1.8);
    if (style === "turned" && !tall) {
      // an H between the legs
      const s = [0, 2].map((i) => [along(legs[i], y * 0.4), along(legs[i + 1], y * 0.4)] as const);
      for (const [a, b] of s) k.rod("frame", C, a, b, 0.95, 0.95, 10);
      const mid = s.map(([a, b]): V3 => [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2]);
      k.rod("frame", C, mid[0], mid[1], 0.95, 0.95, 10);
    }
  }
  if (look.footrest !== "none") {
    const fy = clamp(S - 45, 16, 36);
    const p = legs.map((l) => along(l, fy));
    const metal = look.metalLegs;
    if (look.footrest === "ring") {
      const r = Math.hypot(p[0][0], p[0][2] - (p[0][2] + p[1][2]) / 2);
      k.ring("frame", C, [0, fy, (p[0][2] + p[1][2]) / 2], r, 0.9, { rot: [Math.PI / 2, 0, 0], seg: 44 });
    } else {
      const lift = (q: V3, by: number): V3 => [q[0], q[1] + by, q[2]];
      for (const [a, b, up] of [[0, 2, 0], [0, 1, 7], [2, 3, 7], [1, 3, 7]] as const) {
        const [from, to] = up ? [along(legs[a], fy + up), along(legs[b], fy + up)] : [lift(p[a], 0), lift(p[b], 0)];
        if (metal || style !== "square") k.rod("frame", C, from, to, metal ? 0.8 : 1.15, metal ? 0.8 : 1.15, 10);
        else k.beam("frame", C, from, to, 2, 2.6);
      }
    }
  }
  return legs;
}

/* ------------------------------------ Back ----------------------------------- */

/** How far back something is at a height: backs lean away from the seat. */
const lean = (f: Frame, y: number, foot = f.zb, top = -f.d / 2) => lerp(foot, top, clamp((y - f.S) / Math.max(1, f.h - f.S), -0.15, 1));

function carved(look: SeatingLook, width: number, height: number, from = 0): SheetOpts {
  if (look.detail === "channels") {
    const n = Math.max(3, Math.round(width / 6.5));
    return { nu: Math.min(90, n * 8), nv: 16, edge: 5, carve: (u) => 0.26 * Math.pow(Math.abs(Math.cos(((u + 1) * n * Math.PI) / 2)), 5) };
  }
  if (look.detail === "buttoned") {
    const pts = buttonsOn(width, height, from);
    return { nu: 44, nv: 40, edge: 5, carve: (u, v) => 0.34 * pts.reduce((m, [a, b]) => Math.max(m, Math.exp(-(((u - a) * width) ** 2 / 4 + ((v - b) * height) ** 2) / 7)), 0) };
  }
  return { edge: 5 };
}
/** Buttons in staggered rows, as (u, v). */
function buttonsOn(width: number, height: number, from: number): Array<[number, number]> {
  const rows = Math.max(1, Math.round((height * (1 - from)) / 15));
  const cols = Math.max(2, Math.round(width / 15));
  return Array.from({ length: rows }, (_, r) => {
    const n = cols - (r % 2);
    return Array.from({ length: n }, (_, i): [number, number] => [((i + 0.5) / n - 0.5) * 2 * (n / cols), from + ((r + 0.55) / rows) * (1 - from)]);
  }).flat();
}

/** A padded back over a surface, with its stitching. */
function padded(f: Frame, at: (u: number, v: number) => V3, thick: number, width: number, height: number, from = 0) {
  const { k, look } = f;
  sheet(k, "back", at, thick, carved(look, width, height, from));
  if (look.detail === "buttoned")
    for (const [u, v] of buttonsOn(width, height, from)) {
      const p = new THREE.Vector3(...at(u, v));
      const n = new THREE.Vector3(...at(u + 0.02, v)).sub(p).cross(new THREE.Vector3(...at(u, v + 0.02)).sub(p)).normalize();
      p.addScaledVector(n, thick * 0.2);
      k.ball("back", C, p.toArray() as V3, 1, 10);
    }
  if (look.detail === "piped") {
    const pts: V3[] = [];
    for (let i = 0; i < 16; i++) pts.push(at(-1 + i / 8, 0));
    for (let i = 0; i < 12; i++) pts.push(at(1, i / 12));
    for (let i = 0; i < 16; i++) pts.push(at(1 - i / 8, 1));
    for (let i = 0; i < 12; i++) pts.push(at(-1, 1 - i / 12));
    // corners come out as one point: keep those apart
    const path = pts.filter((p, i) => new THREE.Vector3(...p).distanceTo(new THREE.Vector3(...pts[(i + 1) % pts.length])) > 0.4);
    tube(k, "back", path, 0.4, { closed: true, seg: 110 });
  }
}

/** The two posts a back is fixed to, carrying on from the back legs. */
function posts(f: Frame, x: number, top: number, behind = 0) {
  const { k, look } = f;
  const from: V3 = [0, f.under - 3, f.zb + 2.4];
  for (const s of [-1, 1]) {
    const a: V3 = [s * (f.hw - (look.legs === "square" ? 2.4 : 4.5)), from[1], from[2]];
    const mid: V3 = [s * lerp(f.hw - 3.5, x, 0.35), f.S + 1, lean(f, f.S) + 1.2 - behind];
    const b: V3 = [s * x, top, lean(f, top) + 1.5 - behind];
    if (look.legs === "square" && !look.metalLegs) {
      k.beam("frame", C, a, mid, 3, 3);
      k.beam("frame", C, mid, b, 3, 2.4);
    } else {
      const r = look.metalLegs ? 1 : 1.6;
      tube(k, "frame", [a, mid, [lerp(mid[0], b[0], 0.5), lerp(mid[1], b[1], 0.5), lerp(mid[2], b[2], 0.5)], b], r, { seg: 20 });
    }
  }
}

function arms(f: Frame) {
  const { k, look, S } = f;
  const y = S + Math.min(21, (f.h - S) * 0.62);
  const x = f.w / 2 - 2.4;
  const soft = look.kind === "tall";
  const zFront = f.zf - 9;
  for (const s of [-1, 1]) {
    const back: V3 = [s * (f.hw - 2), y + 0.6, lean(f, y) + 1.5];
    if (look.metalLegs && !soft) {
      bar(k, [[s * (f.hw - 1), f.under + 1, zFront - 4], [s * x, f.under + 1, zFront - 3], [s * x, y - 1, zFront], [back[0], y - 1, back[2]]], 1, 4);
    } else k.beam("frame", C, [s * (f.hw - 0.5), f.under - 1, zFront - 3], [s * x, y - 0.5, zFront - 1], 2.8, 2.6);
    // the rest itself, a little wider where the hand goes
    sheet(k, soft ? "back" : "frame", (u, v) => {
      const z = lerp(zFront + 3, back[2] - 0.5, v);
      const cx = s * lerp(x, Math.abs(back[0]), v * v);
      return [cx + u * lerp(2.6, 1.6, v), y + 0.4 + (soft ? 1 : 0), z];
    }, soft ? 4 : 2.2, { edge: 4, nu: 8, nv: 14 });
  }
}

function buildBack(f: Frame) {
  const { k, look, w, d, h, S, hw } = f;
  const rise = h - S;
  switch (look.kind) {
    case "panel": {
      const y0 = S + Math.min(12, rise * 0.24);
      const H = h - y0;
      const half = rounded(hw - 0.4, H, Math.min(6, H * 0.3));
      const T = look.back === "fabric" ? 5 : 1.7;
      const at = (bend: number) => (u: number, v: number): V3 => {
        const y = y0 + v * H;
        return [u * half(v), y, lean(f, y, f.zb + T / 2, -d / 2 + T / 2) + bend * u * u];
      };
      if (look.back === "cane") {
        const g = at(1.5);
        const edge: V3[] = [];
        const inset = (u: number, v: number): V3 => {
          const p = g(u, 0.04 + v * 0.92);
          return [p[0] * 0.965, p[1], p[2]];
        };
        for (let i = 0; i < 10; i++) edge.push(inset(-1 + i / 5, 0));
        for (let i = 0; i < 8; i++) edge.push(inset(1, i / 8));
        for (let i = 0; i < 10; i++) edge.push(inset(1 - i / 5, 1));
        for (let i = 0; i < 8; i++) edge.push(inset(-1, 1 - i / 8));
        tube(k, "frame", edge.filter((p, i) => new THREE.Vector3(...p).distanceTo(new THREE.Vector3(...edge[(i + 1) % edge.length])) > 0.5), look.metalLegs ? 1 : 1.5, { closed: true, seg: 96 });
        sheet(k, "cane", inset, 0.5, { edge: 8, nu: 14, nv: 8 });
        posts(f, hw - 3, y0 + 2);
      } else {
        if (look.back === "fabric") padded(f, at(2), T, hw * 2, H);
        else sheet(k, "frame", at(2.4), T, { edge: 8 });
        posts(f, hw - 5, y0 + H * 0.55, look.back === "fabric" ? -0.6 : 0.4);
      }
      if (look.arms) arms(f);
      return;
    }
    case "curved": {
      const T = look.back === "fabric" ? 4.6 : 1.8;
      const H = Math.min(rise * 0.62, 30);
      const y0 = h - H;
      const half = w / 2 - T / 2;
      const reach = Math.min(17, d * 0.32);
      const at = (u: number, v: number): V3 => {
        // follows round whoever sits in it, its ends lower than its middle
        const a = u * 1.12;
        const wide = Math.sin(a) / Math.sin(1.12);
        const y = lerp(y0 + H * 0.1 * u * u, h - H * 0.34 * u ** 4, v);
        const zBack = lean(f, y, f.zb - 1, -d / 2 + T / 2);
        return [wide * half, y, zBack + ((1 - Math.cos(a)) / (1 - Math.cos(1.12))) * reach];
      };
      if (look.back === "fabric") padded(f, at, T, half * 2.4, H);
      else sheet(k, "frame", at, T, { edge: 8, nu: 28 });
      // its posts meet it from behind, where it has curved round to them
      const u = 0.62;
      for (const s of [-1, 1]) {
        const p = at(s * u, 0.4);
        const a: V3 = [s * (hw - 4.5), f.under - 2, f.zb + 2.4];
        const end: V3 = [p[0], p[1], p[2] - T * 0.25];
        tube(k, "frame", [a, [s * (hw - 2.5), S + 2, f.zb + 1], [lerp(a[0], end[0], 0.8), lerp(S, end[1], 0.6), lerp(f.zb, end[2], 0.75)], end], look.metalLegs ? 1 : 1.5, { seg: 24 });
      }
      if (look.arms) arms(f);
      return;
    }
    case "tall":
    case "wing": {
      const T = 7;
      const y0 = f.under + 0.5;
      const H = h - y0;
      const inner = look.kind === "wing" ? hw - 2 : hw - 0.3;
      const half = rounded(inner, H, Math.min(look.kind === "wing" ? 4 : 6, H * 0.2), true, false);
      const at = (u: number, v: number): V3 => {
        const y = y0 + v * H;
        return [u * half(v), y, lean(f, y, f.zb - T / 2 + 2, -d / 2 + T / 2) + 1.6 * u * u];
      };
      padded(f, at, T, inner * 2, H, (S - y0) / H + 0.08);
      if (look.kind === "wing")
        for (const s of [-1, 1]) {
          const reach = (v: number) => {
            // arms at the bottom, a waist, then the wings beside your head, rounding in at the top
            const t = clamp((y0 + v * H - S) / rise, 0, 1);
            const arm = 1 - THREE.MathUtils.smoothstep(t, 0.22, 0.46);
            const wing = THREE.MathUtils.smoothstep(t, 0.4, 0.68);
            return (9 + 16 * arm + 8 * wing) * Math.sqrt(1 - Math.max(0, (t - 0.82) / 0.18) ** 2 * 0.85);
          };
          sheet(k, "back", (u, v) => {
            const y = y0 + v * (H - 1.5);
            const ahead = s > 0 ? (1 - u) / 2 : (1 + u) / 2;
            const z0 = lean(f, y, f.zb - T / 2 + 1, -d / 2 + T / 2 - 0.5);
            return [s * (w / 2 - 3.2 + ahead), y, z0 + ahead * reach(v)];
          }, 4.4, { edge: 4, nu: 16, nv: 30 });
        }
      if (look.arms) arms(f);
      return;
    }
    case "tub": {
      const T = 6.5;
      const y0 = f.under + 0.2;
      const rx = w / 2 - T / 2;
      const rz = d / 2 - T / 2;
      const A = 1.95;
      const top = (u: number) => lerp(h, S + Math.min(rise * 0.62, 22), Math.pow(Math.abs(u), 2.2));
      const at = (u: number, v: number): V3 => {
        const a = u * A;
        const out = lerp(0.93, 1, v);
        return [Math.sin(a) * rx * out, lerp(y0, top(u), v), -Math.cos(a) * rz * out];
      };
      padded(f, at, T, w * 2.1, rise + 8, 0.35);
      return;
    }
    case "wishbone": {
      const r = 1.55;
      const rx = w / 2 - r;
      const rz = d * 0.4;
      const zc = -d / 2 + r + rz;
      const y = h - r;
      const A = 1.75;
      const rail = (a: number, drop = 0): V3 => [Math.sin(a) * rx, y - drop, zc - Math.cos(a) * rz];
      tube(k, "frame", Array.from({ length: 17 }, (_, i) => rail(-A + (i * A) / 8, 1.6 * Math.pow(Math.abs(i / 8 - 1), 3))), r, { seg: 64 });
      for (const s of [-1, 1]) {
        const to = rail(s * 1.02);
        tube(k, "frame", [[s * (hw - 4.5), f.under - 2, f.zb + 2.4], [s * (hw - 1), S + 5, f.zb + 1], [s * (rx * 0.98), lerp(S, y, 0.62), lerp(f.zb, to[2], 0.6)], to], 1.5, { seg: 28 });
      }
      // the Y: one flat piece that parts in two
      const foot: V3 = [0, S - 1, f.zb + 1.6];
      const fork: V3 = [0, lerp(S, y, 0.42), lerp(f.zb + 1.6, -d / 2 + r, 0.4)];
      sheet(k, "frame", (u, v) => [u * lerp(2.6, 3, v), lerp(foot[1], fork[1] + 1, v), lerp(foot[2], fork[2], v)], 1.3, { edge: 7, nu: 8, nv: 8 });
      for (const s of [-1, 1]) {
        const to = rail(s * 0.33);
        sheet(k, "frame", (u, v) => [s * lerp(1.4, Math.abs(to[0]), Math.pow(v, 0.8)) + u * 1.6, lerp(fork[1] - 1, to[1], v), lerp(fork[2], to[2], v)], 1.2, { edge: 7, nu: 8, nv: 12 });
      }
      return;
    }
    case "spindle": {
      const r = 1.2;
      const x = hw - 1.8;
      const z = (y: number) => lean(f, y, f.zb + 3, -d / 2 + r);
      // a bent hoop, straight at the sides and round over the top
      const spring = lerp(S, h, 0.52);
      const hoop = (a: number): V3 => {
        const yy = spring + Math.cos(a) * (h - r - spring);
        return [Math.sin(a) * x, yy, z(yy)];
      };
      const side = (s: number, t: number): V3 => [s * lerp(x - 2.5, x, t), lerp(S - 1, spring, t), z(lerp(S - 1, spring, t))];
      tube(k, "frame", [side(-1, 0), side(-1, 0.5), ...Array.from({ length: 13 }, (_, i) => hoop(-Math.PI / 2 + (i * Math.PI) / 12)), side(1, 0.5), side(1, 0)], r, { seg: 80 });
      const n = Math.max(5, Math.round(hw / 3.2)) | 1;
      for (let i = 0; i < n; i++) {
        const t = ((i + 1) / (n + 1)) * 2 - 1;
        const to = hoop(Math.asin(t * 0.96));
        const from: V3 = [t * (x - 3.5), S - 1, z(S)];
        const mid: V3 = [lerp(from[0], to[0], 0.4), lerp(from[1], to[1], 0.4), lerp(from[2], to[2], 0.4)];
        k.rod("frame", C, from, mid, 0.5, 0.85, 8);
        k.rod("frame", C, mid, to, 0.85, 0.45, 8);
      }
      if (look.arms) arms(f);
      return;
    }
    case "ladder": {
      posts(f, hw - 1.8, h - 1.5, 1.5);
      const y0 = S + Math.min(14, rise * 0.26);
      const n = Math.max(2, Math.min(5, Math.round((h - y0) / 10)));
      const step = (h - 1 - y0) / n;
      for (let i = 0; i < n; i++) {
        const y = y0 + i * step;
        const H = Math.min(6, step * 0.62);
        sheet(k, "frame", (u, v) => {
          // each slat arches a little, and bends back between the posts
          const yy = y + v * H + (1 - u * u) * lerp(0, 1.4, v);
          return [u * (hw - 1.8), yy, lean(f, yy, f.zb, -d / 2 + 1.6) - 1.2 * (1 - u * u) + 0.9];
        }, 1.5, { edge: 8, nu: 14, nv: 8 });
      }
      if (look.arms) arms(f);
      return;
    }
    case "cross": {
      const r = look.metalLegs ? 1 : 1.5;
      const x = hw - r;
      const z = (y: number) => lean(f, y, f.zb + 2, -d / 2 + r);
      const p = (px: number, y: number): V3 => [px, y, z(y)];
      const y1 = h - r;
      const mid = lerp(S, h, 0.55);
      // one bent piece makes the posts and the round top
      const top = Array.from({ length: 11 }, (_, i): V3 => {
        const a = -Math.PI / 2 + (i * Math.PI) / 10;
        return p(Math.sin(a) * x, mid + Math.cos(a) * (y1 - mid));
      });
      tube(k, "frame", [p(-(hw - 4), f.under - 2), p(-x, lerp(S, mid, 0.5)), ...top, p(x, lerp(S, mid, 0.5)), p(hw - 4, f.under - 2)], r, { seg: 80 });
      for (const s of [-1, 1]) {
        const a = p(-s * (x - 0.6), S + rise * 0.18);
        const b = p(s * x * 0.72, lerp(mid, y1, 0.68));
        const m = p(0, (a[1] + b[1]) / 2);
        tube(k, "frame", [a, [m[0], m[1], m[2] + s * 0.75], b], 0.95, { seg: 20 });
      }
      if (look.arms) arms(f);
      return;
    }
    case "cafe": {
      const r = 1.1;
      const x = hw - r;
      const z = (y: number) => lean(f, y, f.zb + 1.5, -d / 2 + r);
      bar(k, [[-x, S - 2, z(S)], [-x * 0.94, h - r, z(h)], [x * 0.94, h - r, z(h)], [x, S - 2, z(S)]], r, 9);
      sheet(k, "frame", (u, v) => {
        const y = lerp(S - 0.5, h - r, v);
        return [u * lerp(hw * 0.26, hw * 0.4, v), y, z(y) + 0.2 + 0.8 * u * u];
      }, 0.7, { edge: 10, nu: 10, nv: 10 });
      return;
    }
  }
}

/** One moulded piece, from the front edge of the seat to the top of the back. */
function buildShell(f: Frame) {
  const { k, w, d, h, S } = f;
  const T = 1.3;
  const profile = new THREE.CatmullRomCurve3(
    [
      [d / 2 - 0.6, S - 2.4],
      [d / 2 - 5, S - 0.7],
      [d * 0.12, S - 1.2],
      [-d * 0.2, S - 0.9],
      [-d * 0.36, S + 3.5],
      [-d * 0.43, lerp(S, h, 0.4)],
      [-d / 2 + 1.4, lerp(S, h, 0.75)],
      [-d / 2 + 0.7, h],
    ].map(([z, y]) => new THREE.Vector3(0, y, z)),
    false,
    "centripetal",
  );
  const long = profile.getLength();
  const outline = rounded(w / 2 - 0.5, long, 13);
  sheet(k, "seat", (u, v) => {
    const p = profile.getPointAt(clamp(v, 0, 1));
    // narrower at the waist and towards the top
    const half = outline(v) * (1 - 0.1 * THREE.MathUtils.smoothstep(v, 0.45, 1));
    const inBack = THREE.MathUtils.smoothstep(v, 0.4, 0.7);
    const e = Math.pow(Math.abs(u), 2.5);
    // the seat turns up at its sides, the back wraps forward
    return [u * half, p.y + (1 - inBack) * 4.5 * e * Math.min(1, v * 5), p.z + inBack * 6 * e];
  }, T, { edge: 12, nu: 26, nv: 40 });
}

/* ------------------------------------ All of it ------------------------------------ */

export function buildSeating(p: SeatingPiece) {
  const k: K = new Kit<SeatPart>(1, "frame");
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const look = seatingLook(p);
  const S = seatTop(p);
  const back = hasBack(p);
  const thick = look.kind === "tall" || look.kind === "wing" || look.kind === "tub" ? 11 : look.kind === "shell" ? 3.6 : look.kind === "saddle" ? 6 : look.seat === "fabric" ? 7 : look.kind === "cafe" ? 1.6 : 3;
  const wide = look.arms ? 5 : look.kind === "tub" ? 5.4 : look.kind === "wing" ? 3.4 : look.kind === "wishbone" ? 3.5 : look.kind === "curved" ? 1.5 : 0;
  const hw = Math.max(6, w / 2 - wide);
  const zf = d / 2;
  const zb = back ? -d / 2 + Math.min(look.kind === "tub" ? 5 : look.kind === "tall" || look.kind === "wing" ? 9 : 8, d * 0.2) : -d / 2;
  const f: Frame = { k, look, w, d, h, S, under: Math.max(2, S - Math.min(thick, S * 0.4)), hw, zf, zb, zm: (zf + zb) / 2, round: look.kind === "round" || look.kind === "tub", back };
  if (look.kind === "shell") buildShell(f);
  else buildSeat(f);
  buildLegs(f);
  if (back) buildBack(f);
  const parts = k.merged();
  // exactly as wide and deep as it says, without moving the seat or the top
  const box = new THREE.Box3();
  for (const { geometry } of parts) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
  }
  const size = box.getSize(new THREE.Vector3());
  const mid = box.getCenter(new THREE.Vector3());
  const m = new THREE.Matrix4().makeScale(w / size.x, 1, d / size.z).multiply(new THREE.Matrix4().makeTranslation(-mid.x, 0, -mid.z));
  for (const { geometry } of parts) geometry.applyMatrix4(m);
  return parts;
}
