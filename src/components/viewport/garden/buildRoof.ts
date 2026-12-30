import * as THREE from "three";
import type { ExteriorDesign, ExteriorRoof } from "@/lib/types";
import type { OutsideRoom } from "@/lib/garden/outside";
import { completeWall } from "@/lib/exterior/walls";
import { stretchesOf } from "@/lib/exterior/design";
import { chimneyBrick, roofParts, slopeOf, wallUnder, type RoofPart } from "@/lib/exterior/roof";
import { Kit } from "./kit";

/** The way each end of a roof faces. */
const WAY = { x0: "west", x1: "east", z0: "north", z1: "south" } as const;

/**
 * Sloping roofs, in house plan centimetres: the covering, ridge tiles, the
 * boards along the edges, gutters with their downpipes, gable walls and
 * chimneys. Where they go is worked out in lib/exterior/roof.ts.
 */

type V3 = [number, number, number];
/** From the top of the wall up to where the tiles start at the eaves. */
const HEEL = 15;
/** How far a gable's roof reaches past its wall. */
const VERGE = 14;
const DOWNPIPE_R = 3.4;

const skinOf = (w: Parameters<typeof completeWall>[0]) => JSON.stringify(completeWall(w));

/** A flat face through points in order round it (seen from the side they run anticlockwise on), with UVs from `uv`. */
function face(pts: V3[], uv: (p: V3) => [number, number]): THREE.BufferGeometry {
  const at: number[] = [];
  const uvs: number[] = [];
  for (let i = 1; i < pts.length - 1; i++)
    for (const p of [pts[0], pts[i], pts[i + 1]]) {
      at.push(...p);
      uvs.push(...uv(p));
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

/** The roofs over a house, each with the rooms it covers. */
export function slopingRoofs(rooms: OutsideRoom[], design: ExteriorDesign, roof: Required<ExteriorRoof>): { kit: Kit; part: RoofPart }[] {
  const parts = roofParts(rooms);
  const highest = Math.max(...parts.map((p) => p.base));
  return parts.map((part) => ({ part, kit: oneRoof(part, rooms, design, roof, part.main && part.base === highest) }));
}

function oneRoof(p: RoofPart, rooms: OutsideRoom[], design: ExteriorDesign, roof: Required<ExteriorRoof>, top: boolean): Kit {
  const k = new Kit(5);
  const tiles = JSON.stringify({ covering: roof.covering, color: roof.color, weathering: roof.weathering });
  const trim = roof.trimColor;
  // u runs along the ridge, v across it. Seen from above with u to the right, v is down for x and up for z: `place` keeps faces the right way out
  const alongX = p.along === "x";
  const [u0, u1, v0, v1] = alongX ? [p.box.x0, p.box.x1, p.box.z0, p.box.z1] : [p.box.z0, p.box.z1, p.box.x0, p.box.x1];
  const place = (u: number, y: number, v: number): V3 => (alongX ? [u, y, v] : [v, y, u]);
  const add = (mat: "roofing" | "skin" | "plastic", color: string, pts: [number, number, number][], uv: (u: number, y: number, v: number) => [number, number]) => {
    const placed = pts.map((q) => place(...q));
    k.add(mat, color, face(alongX ? placed : placed.reverse(), (q) => (alongX ? uv(q[0], q[1], q[2]) : uv(q[2], q[1], q[0]))), 0);
  };
  const block = (color: string, a: number, b: number, y0: number, y1: number, c: number, d: number) => (alongX ? k.box("plastic", color, a, b, y0, y1, c, d, { vary: 0 }) : k.box("plastic", color, c, d, y0, y1, a, b, { vary: 0 }));

  const s = slopeOf(p, roof);
  const long = Math.sqrt(1 + s * s);
  const o = roof.overhangCm;
  const E = p.base + HEEL;
  const hipped = roof.shape === "hip" && !p.lean;
  const reach = (n: 0 | 1) => (p.ends[n] !== "open" ? 0 : hipped ? o : VERGE);
  const [a, b] = [u0 - reach(0), u1 + reach(1)];

  /** Boards, soffit, gutter and downpipes along an eaves at `v`, on side `out` of the house. */
  const eaves = (v: number, out: 1 | -1, from: number, to: number, pipes: number[]) => {
    const edge = v + out * o;
    const [lo, hi] = out > 0 ? [edge - 2.5, edge] : [edge, edge + 2.5];
    block(trim, from, to, p.base - 1, E - 0.5, lo, hi);
    block(trim, from, to, p.base - 1, p.base + 0.5, Math.min(v, edge), Math.max(v, edge));
    if (!roof.gutters) return;
    const g = edge + out * 5.5;
    k.rod("plastic", roof.gutterColor, place(from, E - 6, g), place(to, E - 6, g), 5.6, 5.6, 10, { vary: 0 });
    for (const u of pipes) {
      const wall = v + out * (DOWNPIPE_R + 2);
      const foot = footOf(place(u, 0, v + out * 12), p, rooms);
      if (p.base - foot < 60) continue;
      const line: V3[] = [place(u, E - 8, g), place(u, p.base - 8, g), place(u, p.base - 34, wall), place(u, foot + 3, wall)];
      for (let i = 0; i < 3; i++) k.rod("plastic", roof.gutterColor, line[i], line[i + 1], DOWNPIPE_R, DOWNPIPE_R, 10, { vary: 0 });
      for (let y = p.base - 60; y > foot + 30; y -= 180) k.rod("plastic", roof.gutterColor, place(u, y, wall), place(u, y + 4, wall), DOWNPIPE_R + 1, DOWNPIPE_R + 1, 10, { vary: 0 });
    }
  };
  /** The sloping board along the edge of a gable, and what shows under the tiles there. */
  const verge = (u: number, out: 1 | -1, low: number, yLow: number, high: number, yHigh: number, wall: number) => {
    const outer = u + out * 0.1;
    const inner = u - out * 2.5;
    const flip = (high > low ? 1 : -1) * out;
    const strip = (q: [number, number, number][]) => add("plastic", trim, flip < 0 ? q : [...q].reverse(), (x, y) => [x, y]);
    const drop = 17;
    strip([[outer, yLow - drop, low], [outer, yHigh - drop, high], [outer, yHigh - 0.5, high], [outer, yLow - 0.5, low]]);
    strip([[inner, yLow - drop, low], [outer, yLow - drop, low], [outer, yHigh - drop, high], [inner, yHigh - drop, high]].reverse() as [number, number, number][]);
    // underneath, back to the wall
    strip([[wall, yLow - drop + 3, low], [inner, yLow - drop + 3, low], [inner, yHigh - drop + 3, high], [wall, yHigh - drop + 3, high]].reverse() as [number, number, number][]);
  };
  const ridge = (x: V3, y: V3) => k.rod("roofing", tiles, x, y, 9, 9, 10, { vary: 0 });
  const skin = (end: 0 | 1) => {
    const side = `${p.along}${end}` as "x0" | "x1" | "z0" | "z1";
    const w = wallUnder(rooms, p, side);
    // it carries on from the top of the wall under it
    const under = stretchesOf(design, w?.roomId ?? "", w?.wall ?? "", { level: w?.level ?? 1, way: WAY[side], y0: p.base - 200, y1: p.base });
    return skinOf(under[under.length - 1].wall);
  };
  const wallUv = (n: 0 | 1) => (_: number, y: number, v: number): [number, number] => [v * (n ? 1 : -1), y];

  if (p.lean) {
    // the high side is where the taller wall is
    const [low, high] = p.lean < 0 ? [v1, v0] : [v0, v1];
    const out = p.lean < 0 ? 1 : -1;
    const edge = low + out * o;
    const yHigh = E + Math.abs(high - edge) * s;
    const slope: [number, number, number][] = [[a, E, edge], [b, E, edge], [b, yHigh, high], [a, yHigh, high]];
    add("roofing", tiles, out > 0 ? slope : slope.reverse(), (u, _y, v) => [u * out, Math.abs(v - edge) * long]);
    eaves(low, out, a, b, [out > 0 ? b - reach(1) - 14 : a + reach(0) + 14]);
    // lead where it meets the wall
    block("#74797d", a, b, yHigh - 3, yHigh + 12, high - (out > 0 ? 0 : 1.5), high + (out > 0 ? 1.5 : 0));
    for (const n of [0, 1] as const) {
      if (p.ends[n] !== "open") continue;
      const u = n ? u1 : u0;
      const at = (v: number) => E + Math.abs(v - edge) * s - 2;
      const cheek: [number, number, number][] = [[u, p.base, low], [u, p.base, high], [u, at(high), high], [u, at(low), low]];
      add("skin", skin(n), (n === 1) === (high < low) ? cheek : cheek.reverse(), wallUv(n));
      verge(n ? b : a, n ? 1 : -1, edge, E, high, yHigh, u);
    }
    return k;
  }

  const m = (v0 + v1) / 2;
  const half = (v1 - v0) / 2 + o;
  const peak = E + half * s;
  const hipAt = (n: 0 | 1) => (hipped && p.ends[n] === "open" ? Math.min(half, (b - a) / 2) : 0);
  const [r0, r1] = [a + hipAt(0), b - hipAt(1)];
  // past where it meets a bigger roof it carries on up to that one's ridge, but no longer reaches out over the wall
  const [e0, e1] = [p.ends[0] === "roof" ? p.meets[0] : a, p.ends[1] === "roof" ? p.meets[1] : b];
  const yWall = E + o * s;
  for (const side of [1, -1] as const) {
    const [edge, wall] = [m + side * half, m + side * (half - o)];
    const uv = (u: number, _y: number, v: number): [number, number] => [u * side, (half - Math.abs(v - m)) * long];
    const slope = (q: [number, number, number][]) => add("roofing", tiles, side > 0 ? q : q.reverse(), uv);
    slope([[e0, E, edge], [e1, E, edge], [r1, peak, m], [r0, peak, m]]);
    if (e0 !== a) slope([[a, yWall, wall], [e0, yWall, wall], [e0, E, edge], [r0, peak, m]].filter((_, i) => i !== 2) as [number, number, number][]);
    if (e1 !== b) slope([[e1, yWall, wall], [b, yWall, wall], [r1, peak, m]]);
  }
  if (r1 - r0 > 1) ridge(place(r0, peak - 4, m), place(r1, peak - 4, m));
  const inset = (n: 0 | 1) => (p.ends[n] === "open" ? 14 : 0);
  // a downpipe at one end of each side, the ends opposite each other
  eaves(v1, 1, e0, e1, p.ends[1] === "open" ? [u1 - inset(1)] : p.ends[0] === "open" ? [u0 + inset(0)] : []);
  eaves(v0, -1, e0, e1, p.ends[0] === "open" ? [u0 + inset(0)] : p.ends[1] === "open" ? [u1 - inset(1)] : []);
  for (const n of [0, 1] as const) {
    if (p.ends[n] === "roof") continue;
    const out = n ? 1 : -1;
    const u = n ? u1 : u0;
    const edge = n ? b : a;
    if (hipped && p.ends[n] === "open") {
      const r = n ? r1 : r0;
      const tri: [number, number, number][] = [[edge, E, m + half], [edge, E, m - half], [r, peak, m]];
      add("roofing", tiles, n ? tri : tri.reverse(), (x, _y, v) => [v * -out, Math.abs(edge - x) * long]);
      for (const side of [1, -1]) ridge(place(edge, E - 3, m + side * half), place(r, peak - 4, m));
      block(trim, n ? edge - 2.5 : edge, n ? edge : edge + 2.5, p.base - 1, E - 0.5, m - half, m + half);
      block(trim, Math.min(u, edge), Math.max(u, edge), p.base - 1, p.base + 0.5, m - half, m + half);
      if (roof.gutters) k.rod("plastic", roof.gutterColor, place(edge + out * 5.5, E - 6, m - half), place(edge + out * 5.5, E - 6, m + half), 5.6, 5.6, 10, { vary: 0 });
      continue;
    }
    const at = (v: number) => E + (half - Math.abs(v - m)) * s - 2;
    const gable: [number, number, number][] = [[u, p.base, v1], [u, p.base, v0], [u, at(v0), v0], [u, at(m), m], [u, at(v1), v1]];
    add("skin", skin(n), n ? gable : gable.reverse(), wallUv(n));
    if (p.ends[n] !== "open") continue;
    verge(edge, out, m + half, E, m, peak, u);
    verge(edge, out, m - half, E, m, peak, u);
  }
  if (top) for (let n = 0; n < roof.chimneys; n++) {
    // at the ends of the ridge, the first where nothing runs into it
    const end = n === 0 ? 1 : 0;
    const u = end ? r1 - (hipped ? 0 : VERGE + 42) : r0 + (hipped ? 0 : VERGE + 42);
    chimney(k, place(u, 0, m), alongX, peak - 55 * s, peak + 75, skinOf(chimneyBrick(design.wall)));
  }
  return k;
}

/** Brick from below the tiles, two courses stepping out near the top, a mortar cap and clay pots. */
function chimney(k: Kit, at: V3, alongX: boolean, from: number, to: number, look: string) {
  const [w, d] = alongX ? [30, 48] : [48, 30];
  const layer = (grow: number, y0: number, y1: number) => k.box("skin", look, at[0] - w - grow, at[0] + w + grow, y0, y1, at[2] - d - grow, at[2] + d + grow, { vary: 0 });
  layer(0, from, to - 22.5);
  layer(3, to - 22.5, to - 15);
  layer(6, to - 15, to);
  k.box("render", "#b9b2a5", at[0] - w - 3, at[0] + w + 3, to, to + 5, at[2] - d - 3, at[2] + d + 3);
  // lead round its foot
  k.box("plastic", "#74797d", at[0] - w - 2, at[0] + w + 2, from, from + 6, at[2] - d - 2, at[2] + d + 2, { vary: 0 });
  for (const s of [-1, 1]) {
    const p: V3 = alongX ? [at[0], to + 4, at[2] + s * 24] : [at[0] + s * 24, to + 4, at[2]];
    k.turned("render", "#a8623f", p, [[13, 0], [12, 4], [10.5, 8], [9.5, 36], [12, 38], [12, 42], [9, 42], [8, 20]], 20);
  }
}

/** What a downpipe at this place runs down to: the ground, or the roof of a lower part of the house. */
function footOf(at: V3, p: RoofPart, rooms: OutsideRoom[]): number {
  let foot = 0;
  for (const r of rooms) {
    if (r.floor + r.top >= p.base - 1) continue;
    const xs = r.edge.map((q) => q.x);
    const zs = r.edge.map((q) => q.z);
    if (at[0] > Math.min(...xs) && at[0] < Math.max(...xs) && at[2] > Math.min(...zs) && at[2] < Math.max(...zs)) foot = Math.max(foot, r.floor + r.top + HEEL + 40);
  }
  return foot;
}

/** A plain solid under each sloping roof, for the shadow a house throws over its garden. */
export function roofShadows(rooms: OutsideRoom[], roof: Required<ExteriorRoof>): THREE.BufferGeometry[] {
  return roofParts(rooms).map((p) => {
    const alongX = p.along === "x";
    const [u0, u1, v0, v1] = alongX ? [p.box.x0, p.box.x1, p.box.z0, p.box.z1] : [p.box.z0, p.box.z1, p.box.x0, p.box.x1];
    const s = slopeOf(p, roof);
    const m = p.lean < 0 ? v0 : p.lean > 0 ? v1 : (v0 + v1) / 2;
    const top = p.base + HEEL + Math.max(v1 - m, m - v0) * s;
    const inset = (n: 0 | 1) => (roof.shape === "hip" && !p.lean && p.ends[n] === "open" ? (v1 - v0) / 4 : 0);
    const [a, b] = [u0 + inset(0), u1 - inset(1)];
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(v0, p.base), new THREE.Vector2(v1, p.base), new THREE.Vector2(m, top)]), { depth: b - a, bevelEnabled: false });
    // drawn across and up; now lay its length along the ridge
    const at = g.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const [v, y, u] = [at.getX(i), at.getY(i), at.getZ(i) + a];
      at.setXYZ(i, alongX ? u : v, y, alongX ? v : u);
    }
    return g;
  });
}
