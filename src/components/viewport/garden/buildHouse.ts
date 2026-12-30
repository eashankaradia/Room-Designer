"use client";

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { BayWindowFeature, DoorFeature, ExteriorDesign, ExteriorWall, OpeningTrim, WindowFeature } from "@/lib/types";
import { wallOf } from "@/lib/exterior/design";
import { completeWall } from "@/lib/exterior/walls";
import type { OutsideRoom, OutsideWall } from "@/lib/garden/outside";
import { SLAB_CM } from "@/lib/house";
import type { Pt } from "@/lib/geometry/shape";
import { completeRoof } from "@/lib/exterior/roof";
import { trimOf } from "@/lib/exterior/trim";
import { roofShadows, slopingRoofs } from "./buildRoof";
import { canopyShadows, floorBand, garageFront, sill, trimmings } from "./buildTrim";
import { openingRect, type Rect } from "@/lib/geometry/room";
import { decomposeWall } from "@/lib/geometry/walls";
import { DOOR_GLASS } from "@/lib/realisticLight";
import { alcoveOf, BOX_CM, wallBackAt } from "@/lib/windowAlcove";
import { matFor, type MatName } from "./gardenMaterials";
import { Kit } from "./kit";

/**
 * The outside of the house as a handful of meshes, whatever its size: one per
 * material, for every wall and roof together. Each wall keeps its own stretch
 * of them, so walls can be left out as the camera goes round without a mesh of
 * their own (see HouseOutside).
 */

/** How deep the bricks go in at windows and doors. */
const SKIN = 24;
const LAP = 0.2;
const DARK = "#1b2024";
/** Lamplight in a room, seen from out in the dark. */
const LAMPLIT = ["#e8b877", "#dba765", "#efc68c"];
/** What is behind the glass: a dark room, or one with its lights on. */
export type Behind = readonly [MatName, string];
/** By day the glass mostly shows the sky; with a lamp behind it you see straight in. */
export const paneFor = (behind: Behind): MatName => (behind[0] === "glow" ? "glass" : "pane");
const STONE = "#cfc6b8";
const WHITE = "#eeece6";

export interface HouseMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** Which corners of the mesh belong to which part (by its place in `parts`). */
  runs: { part: number; start: number; count: number }[];
}

/** What can be shown or left out on its own: a wall (seen from in front of it) or a room's roof. */
export interface HousePart {
  room: OutsideRoom;
  wall: OutsideWall | null;
  /** A sloping roof covers these rooms, by id: it goes when any of them does. */
  roofOver?: string[];
}

/** A wall's finish as a material of the kit. */
const wallLook = (w: ExteriorWall): [MatName, string] => ["skin", JSON.stringify(completeWall(w))];

function flat(edge: Pt[], y0: number, y1: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(edge.map((p) => new THREE.Vector2(p.x, -p.z))), { depth: y1 - y0, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  return g;
}

/** An outline moved out by `d` all round. */
export function grown(edge: Pt[], d: number): Pt[] {
  const n = edge.length;
  return edge.map((p, i) => {
    const a = edge[(i + n - 1) % n];
    const b = edge[(i + 1) % n];
    const e = Math.hypot(p.x - a.x, p.z - a.z) || 1;
    const f = Math.hypot(b.x - p.x, b.z - p.z) || 1;
    // outward normals of the two sides (rooms run clockwise from above)
    const n1 = { x: (p.z - a.z) / e, z: -(p.x - a.x) / e };
    const n2 = { x: (b.z - p.z) / f, z: -(b.x - p.x) / f };
    const k = Math.max(0.3, 1 + n1.x * n2.x + n1.z * n2.z);
    return { x: p.x + ((n1.x + n2.x) * d) / k, z: p.z + ((n1.z + n2.z) * d) / k };
  });
}

/** A glazed frame with its bars, in front of a dark inside. z runs into the house from the brick's face at `face`. */
function glazed(k: Kit, color: string, x0: number, x1: number, y0: number, y1: number, face: number, cols: number, rows: number, behind: Behind, bar = 5) {
  const a = face + 5;
  const b = face + 11;
  k.box("plastic", color, x0, x0 + bar, y0, y1, a, b);
  k.box("plastic", color, x1 - bar, x1, y0, y1, a, b);
  k.box("plastic", color, x0 + bar, x1 - bar, y0, y0 + bar, a, b);
  k.box("plastic", color, x0 + bar, x1 - bar, y1 - bar, y1, a, b);
  for (let i = 1; i < cols; i++) {
    const x = x0 + ((x1 - x0) * i) / cols;
    k.box("plastic", color, x - 2, x + 2, y0 + bar, y1 - bar, a + 0.5, b - 0.5);
  }
  for (let i = 1; i < rows; i++) {
    const y = y0 + ((y1 - y0) * i) / rows;
    k.box("plastic", color, x0 + bar, x1 - bar, y - 2, y + 2, a + 1, b - 1);
  }
  k.box(paneFor(behind), "#ffffff", x0 + bar, x1 - bar, y0 + bar, y1 - bar, a + 2.5, a + 3);
}

const isOpen = (f: DoorFeature | WindowFeature) => (f.openAngleDeg ?? 0) > 0;

function opening(k: Kit, f: WindowFeature | DoorFeature, face: number, t: Required<OpeningTrim>, wall: ExteriorWall, behind: Behind) {
  const x0 = f.offsetCm;
  const x1 = x0 + f.widthCm;
  const y0 = f.elevationCm;
  const y1 = y0 + f.heightCm;
  k.box(...behind, x0, x1, y0, y1, face + SKIN - 2, face + SKIN - 1);
  if (f.type === "window") {
    const glassDoors = f.style === "frenchDoors" || f.style === "slidingDoors";
    // open doors leave a clear way in
    if (!(glassDoors && isOpen(f))) glazed(k, f.frameColor, x0, x1, y0, y1, face, glassDoors ? Math.max(f.leaves ?? 2, 1) : f.paneColumns, f.paneRows, behind, glassDoors ? 7 : 5);
    const past = t.surround === "band" ? 12 : 4;
    sill(k, t, wall, x0 - past, x1 + past, y0, face - 5, face + 6);
    return;
  }
  k.box("plastic", WHITE, x0, x0 + 6, y0, y1, face + 4, face + 12);
  k.box("plastic", WHITE, x1 - 6, x1, y0, y1, face + 4, face + 12);
  k.box("plastic", WHITE, x0, x1, y1 - 6, y1, face + 4, face + 12);
  k.box("render", STONE, x0 - 2, x1 + 2, -4, Math.max(0.5, y0), face - 6, face + 12);
  if (isOpen(f)) return;
  if (f.garage) {
    garageFront(k, f.garage, f.color, x0 + 6, x1 - 6, y0, y1 - 6, face, behind);
    return;
  }
  const leaves = Math.max(1, f.leaves);
  const w = (x1 - x0 - 12) / leaves;
  const h = y1 - 6 - y0;
  for (let i = 0; i < leaves; i++) {
    const a = x0 + 6 + i * w + 0.4;
    const b = a + w - 0.8;
    const z = face + 7;
    const g = f.glazing && f.glazing !== "none" ? DOOR_GLASS[f.glazing] : null;
    if (g) {
      const gw = (b - a) * g.w;
      const gx0 = (a + b) / 2 - gw / 2;
      const [gy0, gy1] = [y0 + h * g.y0, y0 + h * g.y1];
      for (const r of decomposeWall(a, b, y0 + h, [{ x0: gx0, x1: gx0 + gw, y0: gy0, y1: gy1 }])) k.box("plastic", f.color, r.x0, r.x1, Math.max(y0 + 1, r.y0), r.y1, z, z + 4, { vary: 0 });
      k.box(paneFor(behind), "#ffffff", gx0, gx0 + gw, gy0, gy1, z + 1.8, z + 2.2);
    } else {
      k.box("plastic", f.color, a, b, y0 + 1, y0 + h, z, z + 4, { vary: 0 });
      // two raised panels
      for (const [p, q] of [[0.09, 0.42], [0.5, 0.92]]) k.box("plastic", f.color, a + 11, b - 11, y0 + h * p, y0 + h * q, z - 0.9, z, { vary: 0 });
    }
    const hx = leaves === 2 ? (i === 0 ? b - 6 : a + 6) : f.hinge === "left" ? b - 7 : a + 7;
    k.box("metal", "#b9b4ac", hx - 1.2, hx + 1.2, y0 + 92, y0 + 110, z - 3.5, z - 1);
  }
}

/** A window in an alcove: boxed out from the house when the alcove is deeper than the wall, or further forward in a thick wall. */
function setBack(k: Kit, f: WindowFeature, t: number, look: [MatName, string], trim: Required<OpeningTrim>, wall: ExteriorWall, behind: Behind) {
  const back = wallBackAt(f, t);
  // the frame sits 5 cm in from the face it is given
  const face = -alcoveOf(f) - 12;
  const [x0, x1] = [f.offsetCm, f.offsetCm + f.widthCm];
  const [y0, y1] = [f.elevationCm, f.elevationCm + f.heightCm];
  k.box(...behind, x0, x1, y0, y1, face + 13, face + 14);
  // the sides: out to the box's face, or lining the opening as far as the frame
  const from = -back;
  const to = Math.max(-t + SKIN, face + 14);
  const w = BOX_CM;
  for (const [a, b, c, d] of [[x0 - w, x0, y0 - w, y1 + w], [x1, x1 + w, y0 - w, y1 + w], [x0, x1, y1, y1 + w], [x0, x1, y0 - w, y0]] as const) k.box(look[0], look[1], a, b, c, d, back > t ? from : from + 0.2, to, { vary: 0 });
  glazed(k, f.frameColor, x0, x1, y0, y1, face, f.paneColumns, f.paneRows, behind);
  sill(k, trim, wall, x0 - 4, x1 + 4, y0 + 0.2, -back - 5, face + 6);
}

function bay(k: Kit, f: BayWindowFeature, t: number, look: [MatName, string], trim: Required<OpeningTrim>, wall: ExteriorWall, behind: Behind) {
  const out = Math.max(10, t * 0.75);
  const d = Math.max(1, f.projectionCm);
  const [x0, x1] = [f.offsetCm, f.offsetCm + f.widthCm];
  if (x1 - x0 - 2 * d < 10) return;
  const top = f.elevationCm + f.heightCm;
  const pts: Pt[] = [{ x: x0, z: 0 }, { x: x0 + d, z: -d }, { x: x1 - d, z: -d }, { x: x1, z: 0 }];
  for (let i = 0; i < 3; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const side = new Kit(11 + i);
    side.box(look[0], look[1], 0, len, -4, f.elevationCm, -out, 0);
    sill(side, trim, wall, -2, len + 2, f.elevationCm, -out - 4, 0);
    side.box(...behind, 0, len, f.elevationCm, top, -1, -0.5);
    glazed(side, f.frameColor, 0, len, f.elevationCm, top, -out, len > 110 ? 2 : 1, 1, behind);
    k.absorb(side, new THREE.Matrix4().makeRotationY(Math.atan2(-(b.z - a.z), b.x - a.x)).setPosition(a.x, 0, a.z));
  }
  const e = out + 4;
  k.add("felt", "#5f6266", flat([{ x: x0 - e, z: -t * 0.5 }, { x: x0 + d - e * 0.41, z: -d - e }, { x: x1 - d + e * 0.41, z: -d - e }, { x: x1 + e, z: -t * 0.5 }], top, top + 14));
}

/**
 * The face of a wall in one piece, with its openings cut out. Everything meets edge to edge, so no thread of shadow shows between
 * the parts, and bricks carry on from one room to the next and up from floor to floor.
 */
function skin(w: OutsideWall, holes: Rect[], face: number, floor: number): THREE.BufferGeometry {
  const height = w.y1 - w.y0;
  const cuts = (from: number, to: number, at: number[]) => [from, ...[...new Set(at)].filter((v) => v > from + 0.05 && v < to - 0.05).sort((a, b) => a - b), to].filter((v, i, all) => !i || v - all[i - 1] > 0.05 || v === to);
  const xs = cuts(w.x0, w.x1, holes.flatMap((h) => [h.x0, h.x1]));
  const ys = cuts(0, height, holes.flatMap((h) => [h.y0, h.y1]));
  const solid = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= xs.length - 1 || j >= ys.length - 1) return false;
    const [x, y] = [(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2];
    return !holes.some((h) => x > h.x0 && x < h.x1 && y > h.y0 && y < h.y1);
  };
  const { a, dir } = w.wall;
  const along = a.x * dir.x + a.z * dir.z;
  const at: number[] = [];
  const uv: number[] = [];
  const quad = (c: [number, number, number][], u: [number, number][]) => {
    for (const n of [0, 1, 2, 0, 2, 3]) {
      at.push(c[n][0], c[n][1] + w.y0, c[n][2]);
      uv.push(u[n][0] + along, u[n][1] + w.y0 + floor);
    }
  };
  const back = face + SKIN;
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < ys.length - 1; j++) {
      if (!solid(i, j)) continue;
      const [x0, x1, y0, y1] = [xs[i], xs[i + 1], ys[j], ys[j + 1]];
      // a hair past the wall's own edges, over the next wall's: no pinholes along the join
      const [f0, f1, g0, g1] = [i ? x0 : x0 - LAP, i < xs.length - 2 ? x1 : x1 + LAP, j ? y0 : y0 - LAP, j < ys.length - 2 ? y1 : y1 + LAP];
      quad([[f1, g0, face], [f0, g0, face], [f0, g1, face], [f1, g1, face]], [[f1, g0], [f0, g0], [f0, g1], [f1, g1]]);
      // the back stops short of the wall round the corner, or its edge would shade that wall's face in a thin line
      const [b0, b1] = [i ? x0 : x0 + 7, i < xs.length - 2 ? x1 : x1 - 7];
      quad([[b0, y0, back], [b1, y0, back], [b1, y1, back], [b0, y1, back]], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
      // no face on the wall's own ends: the next wall is there, and it would lie in the face of one round a corner
      if (i && !solid(i - 1, j)) quad([[x0, y0, face], [x0, y0, back], [x0, y1, back], [x0, y1, face]], [[x0, y0], [x0 + SKIN, y0], [x0 + SKIN, y1], [x0, y1]]);
      if (i < xs.length - 2 && !solid(i + 1, j)) quad([[x1, y0, back], [x1, y0, face], [x1, y1, face], [x1, y1, back]], [[x1 + SKIN, y0], [x1, y0], [x1, y1], [x1 + SKIN, y1]]);
      // under and over the wall, just behind its face, or its edge would glint along the join between floors
      const [low, top] = [j ? face : face + 7, face + (j < ys.length - 2 ? 0 : 0.3)];
      if (!solid(i, j - 1)) quad([[x0, y0, low], [x1, y0, low], [x1, y0, back], [x0, y0, back]], [[x0, y0], [x1, y0], [x1, y0 + SKIN], [x0, y0 + SKIN]]);
      if (!solid(i, j + 1)) quad([[x1, y1, top], [x0, y1, top], [x0, y1, back], [x1, y1, back]], [[x1, y1], [x0, y1], [x0, y1 + SKIN], [x1, y1 + SKIN]]);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function wallKit(w: OutsideWall, room: OutsideRoom, design: ExteriorDesign, behind: Behind): Kit | null {
  const floor = room.floor;
  const level = room.room.house.level;
  const finish = wallOf(design, room.room.id, w.wall.id);
  const look = wallLook(finish);
  const t = w.thick;
  const face = -t;
  const holes = [...w.gaps, ...w.features.map((f) => openingRect(f)!)].map((r) => ({ ...r, y0: r.y0 - w.y0, y1: r.y1 - w.y0 }));
  const solids = decomposeWall(w.x0 + 0.4, w.x1 - 0.4, w.y1 - w.y0, holes);
  if (!solids.length && !w.features.length) return null;
  const k = new Kit(3);
  if (solids.length) k.add(look[0], look[1], skin(w, holes, face, floor), 0);
  if (design.band && level > 0) floorBand(k, w, holes, finish, design.band, face);
  for (const f of w.features) {
    const trim = trimOf(design, f, level);
    if (f.type === "bayWindow") bay(k, f, t, look, trim, finish, behind);
    else if (f.type === "window" && alcoveOf(f)) setBack(k, f, t, look, trim, finish, behind);
    else {
      opening(k, f, face, trim, finish, behind);
      trimmings(k, f, trim, finish, design, face, w.y1);
    }
  }
  return k;
}

/** Everything seen of the house from outdoors, in house plan centimetres. `lit`: after dark, with the lights on indoors. */
export function buildHouse(rooms: OutsideRoom[], design: ExteriorDesign, lit = false): { meshes: HouseMesh[]; parts: HousePart[] } {
  const parts: HousePart[] = [];
  const by = new Map<string, { material: THREE.Material; geos: THREE.BufferGeometry[]; runs: HouseMesh["runs"]; at: number }>();
  const take = (kit: Kit, part: HousePart) => {
    parts.push(part);
    for (const { geometry, mat, color } of kit.merged()) {
      const key = `${mat}:${color ?? ""}`;
      const slot = by.get(key) ?? { material: matFor(mat, color), geos: [], runs: [], at: 0 };
      const count = geometry.attributes.position.count;
      slot.runs.push({ part: parts.length - 1, start: slot.at, count });
      slot.at += count;
      slot.geos.push(geometry);
      by.set(key, slot);
    }
  };
  const look = completeRoof(design.roof);
  const sloping = look.shape !== "flat";
  const covering = JSON.stringify({ covering: look.covering, color: look.color, weathering: look.weathering });
  for (const [i, room] of rooms.entries()) {
    const behind: Behind = lit ? ["glow", LAMPLIT[i % LAMPLIT.length]] : ["felt", DARK];
    for (const wall of room.walls) {
      const k = wallKit(wall, room, design, behind);
      if (!k) continue;
      const placed = new Kit(1);
      const { a, dir } = wall.wall;
      placed.absorb(k, new THREE.Matrix4().makeRotationY(-Math.atan2(dir.z, dir.x)).setPosition(a.x, room.floor, a.z));
      take(placed, { room, wall });
    }
    const y = room.floor + room.top;
    const roof = new Kit(2);
    if (sloping) roof.add("felt", "#5a5d61", flat(grown(room.edge, -SKIN - 2), y, y + 6), 0);
    else if (room.under) {
      // inside its walls, whose tops are its rim: any nearer their faces and it glints through the join with the walls above
      const [mat, color] = design.roof ? (["roofing", covering] as const) : (["felt", "#5a5d61"] as const);
      roof.add(mat, color, flat(grown(room.edge, 1 - SKIN), y - 6, y - 0.5), 0);
    } else {
      roof.add("plastic", look.trimColor, flat(grown(room.edge, 18), y + 1, y + 17), 0);
      if (design.roof) roof.add("roofing", covering, flat(grown(room.edge, 20), y + 17, y + 20.5), 0);
      else roof.add("felt", "#5a5d61", flat(grown(room.edge, 20), y + 17, y + 20.5), 0);
    }
    take(roof, { room, wall: null });
  }
  if (sloping)
    for (const { kit, part } of slopingRoofs(rooms, design, look)) {
      const under = rooms.filter((r) => part.rooms.includes(r.room.id));
      if (under.length) take(kit, { room: under[0], wall: null, roofOver: part.rooms });
    }
  const meshes = [...by.values()].map(({ material, geos, runs, at }) => {
    const geometry = mergeGeometries(geos, false)!;
    geos.forEach((g) => g.dispose());
    geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(at), 1));
    geometry.setDrawRange(0, 0);
    return { geometry, material, runs };
  });
  return { meshes, parts };
}

/** Draw only these parts. */
export function showParts(meshes: HouseMesh[], shown: boolean[]) {
  for (const m of meshes) {
    const index = m.geometry.index!;
    let n = 0;
    for (const r of m.runs) {
      if (!shown[r.part]) continue;
      for (let i = 0; i < r.count; i++) index.setX(n++, r.start + i);
    }
    index.needsUpdate = true;
    m.geometry.setDrawRange(0, n);
  }
}

/** Solid blocks the shape of the rooms, a little smaller than their walls: all the sun needs to know of the house. */
export function houseShadow(rooms: OutsideRoom[], design?: ExteriorDesign): THREE.BufferGeometry | null {
  if (!rooms.length) return null;
  const geos = rooms.map((r) => flat(grown(r.edge, -3), r.floor - (r.floor > 0 ? SLAB_CM : 0), r.floor + r.top + 14));
  const roof = completeRoof(design?.roof);
  if (roof.shape !== "flat") geos.push(...roofShadows(rooms, roof));
  if (design) geos.push(...canopyShadows(rooms, design));
  const g = mergeGeometries(geos, false);
  geos.forEach((x) => x.dispose());
  return g;
}

/** The ground the house stands on, left when its walls are out of the way. */
export function houseFootprint(rooms: OutsideRoom[]): THREE.BufferGeometry | null {
  const ground = rooms.filter((r) => r.floor === 0);
  if (!ground.length) return null;
  const geos = ground.map((r) => flat(grown(r.edge, -1), -4, 3));
  const g = mergeGeometries(geos, false);
  geos.forEach((x) => x.dispose());
  return g;
}
