"use client";

import * as THREE from "three";
import type { FurniturePlacement } from "@/lib/types";
import { garageLayout, type GarageBlock, type GarageLayout, type GarageMat, type ToolArea } from "@/lib/furniture/garage";
import { dressKit, placeAt, type DressKit, type DressMat } from "../dressing/shapes";
import { GARAGE_SMALL } from "../household/garageSmall";
import { C, pick, wheel } from "../household/parts";
import { bicycle, hangTools } from "./tools";

/**
 * Everything in a piece of garage storage that never moves, from its layout
 * (lib/furniture/garage.ts): one mesh per material, however many shelves,
 * boxes, tools or bikes there are. Doors and drawers are drawn by GarageModel.
 */

/** The worktop and the tool board have materials of their own: they borrow two of the kit's slots. */
const SLOT: Record<GarageMat, DressMat> = { main: "main", accent: "accent", metal: "metal", top: "fabric", board: "white" };

type Piece = Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm" | "heightCm">;

export interface BuiltGarage {
  lay: GarageLayout;
  parts: ReturnType<DressKit["merged"]>;
  /** Wire shelves and mesh boards, and the holes of a pegboard: flat sheets whose picture has gaps in it. */
  wire: THREE.BufferGeometry | null;
  holes: THREE.BufferGeometry | null;
}

export function buildGarage(p: Piece): BuiltGarage {
  const lay = garageLayout(p);
  const full = p.params.filled !== false;
  const k = dressKit(lay.kind.length * 5 + 1);
  const wires: number[][] = [];
  const holes: number[][] = [];
  const mesh = lay.areas.some((a) => a.style === "mesh");

  for (const b of lay.blocks) {
    if (b.wire) wireShelf(k, b, wires);
    else if (mesh && lay.areas.some((a) => a.x0 === b.x0 && a.x1 === b.x1 && a.y1 === b.y1 && Math.abs(a.z - b.z1) < 0.01)) meshBoard(k, b, wires);
    else k.box(SLOT[b.mat], C, b.x0, b.x1, b.y0, b.y1, b.z0, b.z1);
  }
  for (const a of lay.areas) {
    dressBoard(k, a, holes);
    if (full) hangTools(k, a, p.params.toolSet ?? "hand");
  }
  if (lay.wheels) castors(k, p, lay.wheels);
  if (lay.kind === "workbench" && p.params.vice) vice(k, p, lay.worktop!);
  if (lay.kind === "toolChest") {
    // a rail to push it by
    const [x, y] = [p.widthCm / 2, p.heightCm - 12];
    for (const z of [-1, 1]) k.box("metal", C, x - 0.2, x + 4, y - 1, y + 1, z * p.depthCm * 0.32 - 1, z * p.depthCm * 0.32 + 1);
    k.rod("metal", C, [x + 4, y, -p.depthCm * 0.38], [x + 4, y, p.depthCm * 0.38], 1.3, 1.3, 14);
  }
  if (lay.kind === "binWall") lay.cells.forEach((c, i) => bin(k, c, i, full));
  else if (full) lay.cells.forEach((c) => tote(k, c));
  if (lay.kind === "bikeHooks") bikesOnHooks(k, p, lay, full);
  if (lay.kind === "bikeStand") bikesInStand(k, p, lay, full);
  if (lay.kind === "wallRack" && full) longThings(k, p, lay);
  return { lay, parts: k.merged(), wire: sheets(wires), holes: sheets(holes) };
}

/** A flat sheet facing +Z or up, with its picture repeating every `each` cm: [corner, two edges, sizes in repeats]. */
const upright = (x0: number, x1: number, y0: number, y1: number, z: number, each: number) => [x0, y0, z, x1 - x0, 0, 0, 0, y1 - y0, 0, (x1 - x0) / each, (y1 - y0) / each];
const level = (x0: number, x1: number, y: number, z0: number, z1: number, each: number) => [x0, y, z1, x1 - x0, 0, 0, 0, 0, z0 - z1, (x1 - x0) / each, (z1 - z0) / each];

function sheets(list: number[][]): THREE.BufferGeometry | null {
  if (!list.length) return null;
  const pos: number[] = [];
  const uv: number[] = [];
  for (const [x, y, z, ax, ay, az, bx, by, bz, u, v] of list)
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      pos.push(x + ax * s + bx * t, y + ay * s + by * t, z + az * s + bz * t);
      uv.push(u * s, v * t);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function wireShelf(k: DressKit, b: GarageBlock, wires: number[][]) {
  for (const z of [b.z0, b.z1 - 0.7]) k.box("metal", C, b.x0, b.x1, b.y0, b.y1, z, z + 0.7);
  for (const x of [b.x0, b.x1 - 0.7]) k.box("metal", C, x, x + 0.7, b.y0, b.y1, b.z0 + 0.7, b.z1 - 0.7);
  wires.push(level(b.x0, b.x1, b.y1 - 0.1, b.z0, b.z1, 5));
}

function meshBoard(k: DressKit, b: GarageBlock, wires: number[][]) {
  const mat = SLOT[b.mat];
  for (const y of [b.y0, b.y1 - 1.5]) k.box(mat, C, b.x0, b.x1, y, y + 1.5, b.z0, b.z1);
  for (const x of [b.x0, b.x1 - 1.5]) k.box(mat, C, x, x + 1.5, b.y0 + 1.5, b.y1 - 1.5, b.z0, b.z1);
  wires.push(upright(b.x0 + 1, b.x1 - 1, b.y0 + 1, b.y1 - 1, b.z1 - 0.4, 5));
}

/** Holes, grooves or rails on the face of a tool board. */
function dressBoard(k: DressKit, a: ToolArea, holes: number[][]) {
  if (a.style === "peg") holes.push(upright(a.x0 + 1, a.x1 - 1, a.y0 + 1, a.y1 - 1, a.z + 0.06, 5));
  if (a.style === "slat") for (let y = a.y0 + 7.5; y < a.y1 - 2; y += 7.5) k.box("cloth", "#3a3a3a", a.x0, a.x1, y, y + 0.9, a.z - 0.1, a.z + 0.05);
  if (a.style === "rail") for (let y = a.y1 - 7; y > a.y0 + 4; y -= 34) k.box("metal", C, a.x0 + 1, a.x1 - 1, y, y + 3.4, a.z, a.z + 0.9);
}

function castors(k: DressKit, p: Piece, high: number) {
  const r = high * 0.42;
  for (const q of [-1, 1])
    for (const s of [-1, 1]) {
      const [x, z] = [q * (p.widthCm / 2 - 8), s * (p.depthCm / 2 - 9)];
      wheel(k, x, z, r, 3.2);
      k.box("metal", C, x - 2.6, x + 2.6, r * 1.9, high, z - 3, z + 3);
      for (const e of [-1, 1]) k.box("metal", C, x + e * 2.2 - 0.3, x + e * 2.2 + 0.3, r * 0.8, r * 1.95, z - 1.8, z + 1.8);
    }
}

function vice(k: DressKit, p: Piece, top: number) {
  const v = dressKit(3);
  GARAGE_SMALL.benchVice(v, { w: 18, d: 32, h: 18 });
  k.absorb(v, placeAt(-p.widthCm / 2 + 22, top, p.depthCm / 2 - 16));
}

type Cell = GarageLayout["cells"][number];

/** A lidded plastic box, hanging by its rim. */
function tote(k: DressKit, c: Cell) {
  const lid = Math.min(4, (c.y1 - c.y0) * 0.16);
  const y = c.y1 - lid;
  k.pad("main", C, c.x0 + 2, c.x1 - 2, c.y0, y, c.z0 + 2, c.z1 - 2, 2.2);
  k.pad("main", C, c.x0 + 0.4, c.x1 - 0.4, y - 3, y, c.z0 + 0.5, c.z1 - 0.5, 1);
  k.pad("accent", C, c.x0, c.x1, y, c.y1, c.z0, c.z1, 1.4);
  const cx = (c.x0 + c.x1) / 2;
  k.pad("cloth", "#26282a", cx - 6, cx + 6, y - 5, y - 2.4, c.z1 - 2.2, c.z1 - 0.1, 0.8);
  if (c.x1 - c.x0 > 24) k.box("cloth", "#f3f1ea", cx - 7, cx + 7, c.y0 + (y - c.y0) * 0.3, c.y0 + (y - c.y0) * 0.55, c.z1 - 2, c.z1 - 1.85);
}

/** An open-fronted parts bin on a louvred panel. */
function bin(k: DressKit, c: Cell, i: number, full: boolean) {
  const h = c.y1 - c.y0;
  const low = c.y0 + h * 0.5;
  const t = 0.4;
  k.box("main", C, c.x0, c.x1, c.y0, c.y0 + t, c.z0, c.z1);
  k.box("main", C, c.x0, c.x1, c.y0, low, c.z1 - t, c.z1);
  k.box("main", C, c.x0, c.x1, c.y0, c.y1, c.z0, c.z0 + t);
  const zm = c.z0 + (c.z1 - c.z0) * 0.6;
  for (const x of [c.x0, c.x1 - t]) {
    k.box("main", C, x, x + t, c.y0, low, c.z0, c.z1);
    k.box("main", C, x, x + t, low, c.y1, c.z0, zm);
  }
  k.box("cloth", "#f3f1ea", c.x0 + 1.4, c.x1 - 1.4, c.y0 + h * 0.12, c.y0 + h * 0.36, c.z1, c.z1 + 0.06);
  if (!full) return;
  // a heap of screws or nails: a rough mound, its bits only on top
  const color = pick(["#b9bcbe", "#c9a24a", "#8d9296", "#d8d3c8", "#a5713f"], i * 3);
  k.box("shiny", color, c.x0 + t, c.x1 - t, c.y0 + t, c.y0 + h * 0.4, c.z0 + t, c.z1 - t);
  for (let j = 0; j < 5; j++) {
    const [x, z] = [k.between(c.x0 + 2, c.x1 - 2), k.between(c.z0 + 2, c.z1 - 2)];
    const a = k.between(0, 6);
    k.rod("shiny", color, [x - Math.cos(a) * 1.4, c.y0 + h * 0.41, z - Math.sin(a) * 1.4], [x + Math.cos(a) * 1.4, c.y0 + h * 0.48, z + Math.sin(a) * 1.4], 0.28, 0.28, 5);
  }
}

function bikesOnHooks(k: DressKit, p: Piece, lay: GarageLayout, full: boolean) {
  const { heightCm: h, depthCm: d } = p;
  const back = -d / 2;
  const s = Math.min(1, (h - 12) / 172, (d - 4) / 104);
  lay.hooks.forEach((x, i) => {
    // neighbours hang a little lower, so their handlebars pass
    const drop = i % 2 ? Math.max(0, Math.min(16, h - 12 - 172 * s)) : 0;
    const top = h - 9 - drop;
    k.box("main", C, x - 2, x + 2, h - 40, h - 2, back, back + 3);
    k.rod("cloth", "#26282a", [x, top - 6 * s, back + 2], [x, top - 6 * s, back + 9], 1.1, 1.1, 10);
    k.rod("cloth", "#26282a", [x, top - 6 * s, back + 9], [x, top - 1, back + 12], 1.1, 1.1, 10);
    if (!full) return;
    // stood on its back wheel: along becomes up, up becomes out from the wall
    const turn = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, s, 0), new THREE.Vector3(0, 0, s), new THREE.Vector3(s, 0, 0));
    bicycle(k, new THREE.Matrix4().makeTranslation(x, top - 84 * s, back + 3.2).multiply(turn), "accent", "cloth");
  });
}

function bikesInStand(k: DressKit, p: Piece, lay: GarageLayout, full: boolean) {
  const { heightCm: h, depthCm: d } = p;
  const back = -d / 2;
  const s = Math.min(1, h / 104, (d - 2) / 169);
  lay.hooks.forEach((x, i) => {
    // two hoops hold each wheel
    for (const q of [-1, 1]) {
      const at = x + q * 4;
      const z1 = back + Math.min(48, d * 0.3) + 1.5;
      k.rod("main", C, [at, 2, back + 3.5], [at, 38, back + 14], 0.9, 0.9, 10);
      k.rod("main", C, [at, 38, back + 14], [at, 38, z1 - 12], 0.9, 0.9, 10);
      k.rod("main", C, [at, 38, z1 - 12], [at, 2, z1], 0.9, 0.9, 10);
    }
    if (!full) return;
    // every other one goes in backwards, so their handlebars pass
    const way = i % 2 ? -1 : 1;
    bicycle(k, placeAt(x, 0, back + 85 * s, (way * Math.PI) / 2).scale(new THREE.Vector3(s, s, s)), "accent", "cloth");
  });
}

/** Timber, pipes and a ladder lying along the arms of a wall rack. */
function longThings(k: DressKit, p: Piece, lay: GarageLayout) {
  const { widthCm: w, depthCm: d } = p;
  const [z0, z1] = [-d / 2 + 3.5, d / 2 - 2.5];
  const clear = (p.heightCm - 8) / lay.hooks.length - 6;
  const wood = ["#c99a5f", "#d8b483", "#b5844d", "#c7a06c"];
  lay.hooks.forEach((y, r) => {
    const way = r % 3;
    if (way === 1) {
      const n = Math.max(2, Math.floor((z1 - z0) / 5));
      for (let i = 0; i < n; i++) {
        const len = w * (0.46 - (i % 3) * 0.03);
        const z = z0 + 2 + i * ((z1 - z0 - 4) / Math.max(1, n - 1));
        k.rod(i % 2 ? "shiny" : "leather", i % 2 ? "#b87b4b" : "#e6e4de", [-len, y + 2, z], [len, y + 2, z], 1.9, 1.9, 14);
      }
      return;
    }
    if (way === 2 && clear > 8) {
      // a ladder on its side
      const len = w * 0.48;
      for (const z of [z0 + 1, z1 - 3.4]) k.box("shiny", "#c7cacc", -len, len, y, y + 6, z, z + 2.4);
      for (let x = -len + 14; x < len - 6; x += 27) k.rod("shiny", "#c7cacc", [x, y + 3, z0 + 2], [x, y + 3, z1 - 2], 1.4, 1.4, 10);
      return;
    }
    const rows = Math.max(1, Math.min(3, Math.floor(clear / 4)));
    for (let j = 0; j < rows; j++) {
      const across = 2 + ((r + j) % 2);
      const each = (z1 - z0) / across;
      for (let i = 0; i < across; i++) {
        const len = w * (0.48 - ((i * 2 + j) % 4) * 0.03);
        const slide = ((i + j) % 2 ? 1 : -1) * w * 0.012;
        k.box("cloth", pick(wood, i + j * 2 + r), -len + slide, len + slide, y + j * 3.6, y + j * 3.6 + 3.3, z0 + i * each + 0.3, z0 + (i + 1) * each - 0.5);
      }
    }
  });
}
