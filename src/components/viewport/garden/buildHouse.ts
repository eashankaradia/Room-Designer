"use client";

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { BalconyFeature, BayWindowFeature, DoorFeature, ExteriorDesign, ExteriorWall, FittingFinish, GlassKind, GlassLines, OpeningTrim, RailDress, SurfaceFinishId, WindowFeature } from "@/lib/types";
import { isSeen, placeOf, stretchAt, stretchesOf } from "@/lib/exterior/design";
import { completeWall } from "@/lib/exterior/walls";
import type { OutsideRoom, OutsideWall } from "@/lib/garden/outside";
import { SLAB_CM } from "@/lib/house";
import type { Pt } from "@/lib/geometry/shape";
import { completeRoof } from "@/lib/exterior/roof";
import { trimOf } from "@/lib/exterior/trim";
import { roofShadows, slopingRoofs } from "./buildRoof";
import { band, canopyShadows, cornerStones, garageFront, plinth, sill, trimmings, type Ends } from "./buildTrim";
import { openingRect, type Rect } from "@/lib/geometry/room";
import { facesOutdoors, onWall } from "@/lib/doorFittings";
import { fittingsOnWall } from "../features/doorFittings";
import { decomposeWall } from "@/lib/geometry/walls";
import { linesOf } from "@/lib/glassLines";
import { heftOf } from "@/lib/joineryChoices";
import { surfaceFinish } from "@/lib/materials/surfaces";
import { alcoveOf, BOX_CM, wallBackAt } from "@/lib/windowAlcove";
import { matFor, type MatName } from "./gardenMaterials";
import { Kit } from "./kit";
import { railColours, type RailLayout } from "@/lib/furniture/stairRail";
import { BALCONY_SLAB_CM, balconyLayout, isJuliet, railingLayout } from "@/lib/wallRail";
import { buildRail, type RailPart } from "../furniture/StairRail";
import { DOOR_FRAME, insetGlass, kits, LEAF_SASH, leafPanes, leafParts, movingSashes, plateLever, sash, windowParts, withGrain, type Kit as Shapes, type LeafShape, type WindowShape } from "../features/joinery";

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
export const paneFor = (behind: Behind, glass?: GlassKind): MatName => (glass === "tinted" ? "paneTinted" : glass === "frosted" ? "paneFrosted" : behind[0] === "glow" ? "glass" : "pane");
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
  /** A balcony, by the wall it is on: it is seen from both sides of it. */
  on?: OutsideWall;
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

/** What a frame or door is made of, out here. */
const madeOf = (f: { finish?: SurfaceFinishId; metal?: boolean }): MatName => (f.metal ? "coated" : f.finish && f.finish !== "plain" ? "wood" : "plastic");
const SEAL = ["rubber", "#2a2724"] as const;
/** Weathered lead catches the sky. */
const LEAD = ["metal", "#a3a9ab"] as const;
const leadOf = (f: { lines?: GlassLines }): readonly [MatName, string] => (f.lines?.color ? ["plastic", f.lines.color] : LEAD);

/** Parts shared with the room's side of a window or door (see features/joinery), as parts of the house. */
type PartName = "up" | "across" | "seal" | "lead" | "metal" | "dark" | "white" | "lit";
/** What bells, locks and numbers are made of besides metal. */
const FITTED = { dark: ["plastic", "#191b1e"], white: ["plastic", "#f4f3ef"], lit: ["glow", "#8fd3ff"] } as const;
function put(k: Kit, parts: Partial<Record<PartName, Shapes>>, mats: Partial<Record<PartName, readonly [MatName, string]>>, x = 0, y = 0, z = 0) {
  for (const [name, shapes] of Object.entries(parts) as [PartName, Shapes][]) {
    const look = mats[name];
    if (!look || shapes.empty) continue;
    const g = shapes.build();
    // lengths along the grain first, in cm
    const [p, uv] = [g.getAttribute("position"), g.getAttribute("uv")];
    for (let i = 0; i < p.count; i++) uv.setXY(i, ...(name === "up" ? ([p.getY(i), p.getX(i) + p.getZ(i)] as const) : ([p.getX(i), p.getY(i) + p.getZ(i)] as const)));
    k.add(look[0], look[1], g.translate(x, y, z), 0);
  }
}

/** A window as it is indoors, in front of a dark inside. z runs into the house from the brick's face at `face`. */
function glazed(k: Kit, f: WindowFeature | BayWindowFeature, r: Rect, face: number, columns: number, rows: number, behind: Behind) {
  const fixed = f.type === "window" && f.style === "glassWall";
  const shape: WindowShape = { ...r, z: face + 8, depth: 6, columns, rows, opens: fixed ? "fixed" : (f.opens ?? "casement"), wood: madeOf(f) === "wood", heft: heftOf(f), lines: linesOf(f) };
  const frame = [madeOf(f), f.frameColor] as const;
  put(k, windowParts(shape), { up: frame, across: frame, seal: SEAL, lead: leadOf(f) });
  // the halves of a sash window stand one behind the other
  const { moving, still } = movingSashes(shape);
  for (const g of shape.opens === "sash" ? [...still, ...moving.map((m) => m.glass)] : [insetGlass(shape)]) k.box(paneFor(behind, f.glass), "#ffffff", g.x0, g.x1, g.y0, g.y1, g.z - 0.2, g.z + 0.2);
}

/** French or sliding doors, shut. */
function glassDoors(k: Kit, f: WindowFeature, { x0, x1, y0, y1 }: Rect, face: number, behind: Behind) {
  const slides = f.style === "slidingDoors";
  const heft = heftOf(f);
  const fw = DOOR_FRAME * heft;
  const wood = madeOf(f) === "wood";
  const n = slides ? Math.max(2, Math.min(4, Math.round(f.leaves ?? 2))) : f.leaves === 1 ? 1 : 2;
  const wide = LEAF_SASH[slides ? "slidingDoors" : "frenchDoors"] * heft;
  const lap = slides ? 4 : 0;
  const w = (x1 - x0 - 2 * fw + lap * (n - 1)) / n;
  const grid = { columns: Math.max(1, Math.round(f.paneColumns)), rows: Math.max(1, Math.round(f.paneRows)), heft, lines: linesOf(f) };
  const parts = withGrain(wood, kits("up", "across", "seal", "lead", "metal"), (p) => {
    p.up.round(x0, x1, y0, y1, [[0, -4], [0, 4], [fw, 4], [fw, -4]], { foot: true, z: face + 8, across: p.across });
    for (let i = 0; i < n; i++) {
      const a = x0 + fw + i * (w - lap) + 0.15;
      const z = face + 8 + (slides ? (i % 2 ? -2 : 2) : 0);
      const g = sash(p, a, a + w - 0.3, y0 + 1.5, y1 - fw, z, slides ? 3.6 : 5, grid, wide);
      k.box(paneFor(behind, f.glass), "#ffffff", g.x0, g.x1, g.y0, g.y1, z - 0.2, z + 0.2);
      if (!slides) plateLever(p.metal, i ? a + wide / 2 : a + w - 0.3 - wide / 2, y0 + 100, z - 2.5, -1, i ? 1 : -1);
    }
  });
  const frame = [madeOf(f), f.frameColor] as const;
  put(k, parts, { up: frame, across: frame, seal: SEAL, lead: leadOf(f), metal: fittings(f.handleFinish) });
}

const fittings = (finish: FittingFinish | undefined): readonly [MatName, string] => (finish && finish !== "nickel" ? [finish === "chrome" ? "chrome" : "metal", surfaceFinish(finish).swatch ?? NICKEL] : ["metal", NICKEL]);
const NICKEL = "#c6c2ba";

const isOpen = (f: DoorFeature | WindowFeature) => (f.openAngleDeg ?? 0) > 0;

function opening(k: Kit, f: WindowFeature | DoorFeature, face: number, t: Required<OpeningTrim>, wall: ExteriorWall, behind: Behind, clear: readonly [number, number]) {
  const x0 = f.offsetCm;
  const x1 = x0 + f.widthCm;
  const y0 = f.elevationCm;
  const y1 = y0 + f.heightCm;
  k.box(...behind, x0, x1, y0, y1, face + SKIN - 2, face + SKIN - 1);
  if (f.type === "window") {
    const r = { x0, x1, y0, y1 };
    if (f.style !== "frenchDoors" && f.style !== "slidingDoors") glazed(k, f, r, face, f.paneColumns, f.paneRows, behind);
    // open doors leave a clear way in
    else if (!isOpen(f)) glassDoors(k, f, r, face, behind);
    const past = t.surround === "none" ? 4 : t.surroundCm + 2;
    sill(k, t, wall, x0 - past, x1 + past, y0, face - 5, face + 6);
    return;
  }
  k.box("plastic", WHITE, x0, x0 + 6, y0, y1, face + 4, face + 12);
  k.box("plastic", WHITE, x1 - 6, x1, y0, y1, face + 4, face + 12);
  k.box("plastic", WHITE, x0, x1, y1 - 6, y1, face + 4, face + 12);
  k.box("render", STONE, x0 - 2, x1 + 2, -4, Math.max(0.5, y0), face - 6, face + 12);
  const fitted = facesOutdoors(f) ? f.fittings : undefined;
  if (fitted) {
    const beside = kits("metal", "dark", "white", "lit");
    fittingsOnWall(beside, onWall(f, clear, t.surround === "none" ? 9 : t.surroundCm + 5).at, fitted, face);
    put(k, beside, { ...FITTED, metal: fittings(f.handleFinish) });
  }
  if (isOpen(f)) return;
  if (f.garage) {
    garageFront(k, f.garage, f.color, x0 + 6, x1 - 6, y0, y1 - 6, face, behind);
    return;
  }
  const leaves = Math.max(1, f.leaves);
  const w = (x1 - x0 - 12) / leaves;
  const h = y1 - 6 - y0;
  for (let i = 0; i < leaves; i++) {
    const dir = leaves === 2 ? (i ? -1 : 1) : f.hinge === "left" ? 1 : -1;
    const leaf: LeafShape = { width: w - 0.8, height: h - 1, depth: 4, dir, glazing: f.glazing ?? "none", design: f.design ?? "two", handle: f.handle ?? "lever", wood: madeOf(f) === "wood", lines: linesOf(f), fittings: i ? fitted && { kickPlate: fitted.kickPlate } : fitted, out: -1 };
    const [cx, cy, z] = [x0 + 6 + (i + 0.5) * w, y0 + 1 + (h - 1) / 2, face + 9];
    const made = [madeOf(f), f.color] as const;
    put(k, leafParts(leaf), { ...FITTED, up: made, across: made, lead: leadOf(f), metal: fittings(f.handleFinish) }, cx, cy, z);
    for (const g of leafPanes(leaf)) k.box(paneFor(behind, f.glass), "#ffffff", cx + g.x0, cx + g.x1, cy + g.y0, cy + g.y1, z - 0.2, z + 0.2);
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
  glazed(k, f, { x0, x1, y0, y1 }, face, f.paneColumns, f.paneRows, behind);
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
    glazed(side, f, { x0: 0, x1: len, y0: f.elevationCm, y1: top }, -out, len > 110 ? 2 : 1, f.opens === "sash" ? 2 : 1, behind);
    k.absorb(side, new THREE.Matrix4().makeRotationY(Math.atan2(-(b.z - a.z), b.x - a.x)).setPosition(a.x, 0, a.z));
  }
  const e = out + 4;
  k.add("felt", "#5f6266", flat([{ x: x0 - e, z: -t * 0.5 }, { x: x0 + d - e * 0.41, z: -d - e }, { x: x1 - d + e * 0.41, z: -d - e }, { x: x1 + e, z: -t * 0.5 }], top, top + 14));
}

/**
 * The face of a wall in one piece, with its openings cut out. Everything meets edge to edge, so no thread of shadow shows between
 * the parts, and bricks carry on from one room to the next and up from floor to floor. `lo` and `hi`: only this much of its height, from its bottom.
 */
function skin(w: OutsideWall, holes: Rect[], face: number, floor: number, [lo, hi]: [number, number]): THREE.BufferGeometry {
  const height = w.y1 - w.y0;
  const cuts = (from: number, to: number, at: number[]) => [from, ...[...new Set(at)].filter((v) => v > from + 0.05 && v < to - 0.05).sort((a, b) => a - b), to].filter((v, i, all) => !i || v - all[i - 1] > 0.05 || v === to);
  const xs = cuts(w.x0, w.x1, holes.flatMap((h) => [h.x0, h.x1]));
  const ys = cuts(0, height, [lo, hi, ...holes.flatMap((h) => [h.y0, h.y1])]);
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
      if (!solid(i, j) || (ys[j] + ys[j + 1]) / 2 < lo || (ys[j] + ys[j + 1]) / 2 > hi) continue;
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

/** How much of the wall is clear on the left and right of an opening, up to a corner or the next opening. */
function clearBeside(w: OutsideWall, f: { id: string; offsetCm: number; widthCm: number; elevationCm: number; heightCm: number }): [number, number] {
  const [a, b, y0, y1] = [f.offsetCm, f.offsetCm + f.widthCm, f.elevationCm, f.elevationCm + f.heightCm];
  const others = [
    ...w.gaps.map((r) => ({ r, share: 1 })),
    // two windows side by side have half of what is between them each
    ...w.features.filter((x) => x.id !== f.id).map((x) => ({ r: openingRect(x)!, share: 0.5 })),
    ...w.rails.map((x) => ({ r: openingRect(x)!, share: 1 })),
  ].filter(({ r }) => r && r.y0 < y1 && r.y1 > y0);
  return [
    Math.min(a - w.x0, ...others.filter(({ r }) => r.x1 <= a + 1).map(({ r, share }) => (a - r.x1) * share)),
    Math.min(w.x1 - b, ...others.filter(({ r }) => r.x0 >= b - 1).map(({ r, share }) => (r.x0 - b) * share)),
  ].map((v) => Math.max(0, v)) as [number, number];
}

function wallKit(w: OutsideWall, room: OutsideRoom, design: ExteriorDesign, behind: Behind, ends: Ends): Kit | null {
  const floor = room.floor;
  const level = room.room.house.level;
  const stretches = stretchesOf(design, room.room.id, w.wall.id, placeOf(room, w));
  const t = w.thick;
  const face = -t;
  const holes = [...w.gaps, ...w.features.map((f) => openingRect(f)!), ...w.rails.flatMap((f) => (f.type === "railing" ? [{ ...openingRect(f)!, y1: w.y1 }] : []))].map((r) => ({ ...r, y0: r.y0 - w.y0, y1: r.y1 - w.y0 }));
  const solids = decomposeWall(w.x0 + 0.4, w.x1 - 0.4, w.y1 - w.y0, holes);
  if (!solids.length && !w.features.length && !w.rails.length) return null;
  const k = new Kit(3);
  const from = floor + w.y0;
  if (solids.length) for (const s of stretches) k.add(...wallLook(s.wall), skin(w, holes, face, floor, [s.from - from, s.to - from]), 0);
  if (design.band) {
    // where the halves meet, or else where each floor starts
    const at = stretches[0].half === "rest" ? -1 : design.upper && design.splitCm !== undefined ? design.splitCm - from : level > 0 ? 0 : -1;
    if (at >= 0 && at < w.y1 - w.y0 - 5) band(k, w, holes, stretches[0].wall, design.band, face, at);
  }
  if (design.plinth && level === 0) plinth(k, w, holes, stretches[0].wall, design.plinth, face);
  if (design.corners && isSeen(w)) cornerStones(k, w, holes, stretches[0].wall, design.corners, face, floor, ends);
  for (const f of w.features) {
    const trim = trimOf(design, f, level);
    const finish = stretchAt(stretches, floor + f.elevationCm).wall;
    const look = wallLook(finish);
    if (f.type === "bayWindow") bay(k, f, t, look, trim, finish, behind);
    else if (f.type === "window" && alcoveOf(f)) setBack(k, f, t, look, trim, finish, behind);
    else {
      const clear = clearBeside(w, f);
      opening(k, f, face, trim, finish, behind, clear);
      trimmings(k, f, trim, finish, design, face, w.y1, clear);
    }
  }
  for (const f of w.rails) {
    if (f.type !== "railing") continue;
    k.box(...behind, f.offsetCm, f.offsetCm + f.widthCm, 0, w.y1, face + SKIN - 2, face + SKIN - 1);
    k.box("render", STONE, f.offsetCm, f.offsetCm + f.widthCm, -2, 0.5, face, face + SKIN - 2);
    putRail(k, railingLayout(room.room, f, t), f.rail);
  }
  return k;
}

/** A rail, as it is indoors. */
function putRail(k: Kit, layout: RailLayout, rail: RailDress) {
  const c = railColours(rail.params, rail.accentColor);
  const made = (finish: SurfaceFinishId | undefined): MatName => (finish === "blackMetal" ? "metal" : finish && finish !== "plain" ? "wood" : "plastic");
  const posts = [made(rail.finish?.accent), rail.accentColor] as const;
  const looks: Record<RailPart, readonly [MatName, string]> = {
    posts,
    rail: [made(rail.params.railFinish), c.rail],
    bars: c.metalBars ? ["metal", c.bars] : rail.params.barColor ? ["plastic", c.bars] : posts,
    glass: ["glass", "#ffffff"],
  };
  for (const { part, geometry } of buildRail(layout, rail)) k.add(...looks[part], geometry, 0);
}

/** A balcony: its floor, with a rim under it, and its rail. */
function balconyKit(f: BalconyFeature, t: number): Kit {
  const k = new Kit(5);
  if (!isJuliet(f)) {
    k.box("render", f.floorColor, f.offsetCm, f.offsetCm + f.widthCm, -BALCONY_SLAB_CM, -0.5, -t - f.depthCm, -t, { vary: 0 });
  }
  putRail(k, balconyLayout(f, t), f.rail);
  return k;
}

/** Which ends of each wall are corners of the house that stick out, where another wall turns away from it. */
export function cornersOf(rooms: OutsideRoom[]): Map<OutsideWall, Ends> {
  const all = rooms.flatMap((r) => r.walls.filter(isSeen).map((w) => ({ w, level: r.room.house.level })));
  const at = (w: OutsideWall, u: number) => ({ x: w.wall.a.x + w.wall.dir.x * u - w.wall.normal.x * w.thick, z: w.wall.a.z + w.wall.dir.z * u - w.wall.normal.z * w.thick });
  const covered = (w: OutsideWall, u: number) => w.gaps.some((g) => g.y0 <= 0 && g.y1 >= w.y1 && u > g.x0 - 1 && u < g.x1 + 1);
  const out = new Map<OutsideWall, Ends>();
  for (const { w, level } of rooms.flatMap((r) => r.walls.map((x) => ({ w: x, level: r.room.house.level })))) {
    const end = (u: number, s: 1 | -1) => {
      if (covered(w, u - s * 5)) return false;
      const p = at(w, u);
      return all.some(({ w: o, level: l }) => {
        if (l !== level || o === w || -(o.wall.normal.x * w.wall.dir.x + o.wall.normal.z * w.wall.dir.z) * s < 0.7) return false;
        return [[o.x0, 1], [o.x1, -1]].some(([v, t]) => !covered(o, v + t * 5) && Math.hypot(at(o, v).x - p.x, at(o, v).z - p.z) < 4);
      });
    };
    out.set(w, { x0: end(w.x0, -1), x1: end(w.x1, 1) });
  }
  return out;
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
  const ends = cornersOf(rooms);
  for (const [i, room] of rooms.entries()) {
    const behind: Behind = lit ? ["glow", LAMPLIT[i % LAMPLIT.length]] : ["felt", DARK];
    for (const wall of room.walls) {
      const k = wallKit(wall, room, design, behind, ends.get(wall)!);
      if (!k) continue;
      const placed = new Kit(1);
      const { a, dir } = wall.wall;
      placed.absorb(k, new THREE.Matrix4().makeRotationY(-Math.atan2(dir.z, dir.x)).setPosition(a.x, room.floor, a.z));
      take(placed, { room, wall });
      for (const f of wall.rails) {
        if (f.type !== "balcony") continue;
        const out = new Kit(1);
        out.absorb(balconyKit(f, wall.thick), new THREE.Matrix4().makeRotationY(-Math.atan2(dir.z, dir.x)).setPosition(a.x, room.floor, a.z));
        take(out, { room, wall: null, on: wall });
      }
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
