import type { ExteriorRoof, ExteriorWall, RoofCoveringId, WallId } from "../types";
import type { OutsideRoom } from "../garden/outside";
import { pointInPolygon } from "../geometry/shape";

/**
 * The roofs over a house, worked out from the rooms under them: nothing about
 * them is drawn by hand, so they follow when a room moves. Until a shape is
 * chosen every roof is flat.
 */

export interface RoofCoveringDef {
  id: RoofCoveringId;
  name: string;
  color: string;
  colors: { name: string; hex: string }[];
  /** Only on a flat roof, or only on a sloping one. */
  on: "flat" | "slope";
  /** The least slope it keeps the rain out at, degrees. */
  least: number;
}

const c = (name: string, hex: string) => ({ name, hex });
export const ROOF_COVERINGS: RoofCoveringDef[] = [
  { id: "clayTile", name: "Plain clay tiles", color: "#8f4a35", colors: [c("Red", "#8f4a35"), c("Orange", "#a85f3f"), c("Brown", "#6b463a"), c("Antique", "#7c5444")], on: "slope", least: 15 },
  { id: "pantile", name: "Pantiles", color: "#a65a3c", colors: [c("Terracotta", "#a65a3c"), c("Red", "#8f4431"), c("Black", "#33353a"), c("Brown", "#6b463a")], on: "slope", least: 12 },
  { id: "concreteTile", name: "Concrete tiles", color: "#5b4a44", colors: [c("Brown", "#5b4a44"), c("Slate grey", "#575b60"), c("Red", "#7d4538"), c("Black", "#3a3c3f")], on: "slope", least: 12 },
  { id: "slate", name: "Natural slate", color: "#4f555d", colors: [c("Blue grey", "#4f555d"), c("Dark grey", "#3e4246"), c("Purple", "#564c57"), c("Green grey", "#5d655f")], on: "slope", least: 15 },
  { id: "shingle", name: "Cedar shingles", color: "#96735a", colors: [c("Cedar", "#96735a"), c("Silvered", "#8f8a80"), c("Dark", "#5f4a3c")], on: "slope", least: 14 },
  { id: "seamedMetal", name: "Standing seam metal", color: "#4a4f53", colors: [c("Anthracite", "#4a4f53"), c("Zinc", "#8e9496"), c("Copper", "#a0684a"), c("Verdigris", "#7fa392")], on: "slope", least: 5 },
  { id: "membrane", name: "Smooth membrane", color: "#5a5d61", colors: [c("Grey", "#5a5d61"), c("Dark grey", "#3c3f42"), c("Light grey", "#a5a7a6")], on: "flat", least: 0 },
  { id: "sedum", name: "Green roof", color: "#6f7d4a", colors: [c("Green", "#6f7d4a"), c("Autumn", "#8d6f4c")], on: "flat", least: 0 },
];
const COVERINGS = new Map(ROOF_COVERINGS.map((x) => [x.id, x]));
export const roofCovering = (id: RoofCoveringId) => COVERINGS.get(id) ?? ROOF_COVERINGS[0];

export const PITCH: [number, number] = [15, 55];
export const ROOF_TRIM = "#eeece6";

/** A roof with everything it leaves out filled in. */
export function completeRoof(r?: ExteriorRoof): Required<ExteriorRoof> {
  const shape = r?.shape ?? "flat";
  const on = shape === "flat" ? "flat" : "slope";
  const covering = r?.covering && roofCovering(r.covering).on === on ? r.covering : on === "flat" ? "membrane" : "clayTile";
  return {
    shape,
    pitchDeg: Math.min(PITCH[1], Math.max(PITCH[0], r?.pitchDeg ?? 35)),
    overhangCm: r?.overhangCm ?? 30,
    covering,
    color: (covering === r?.covering && r?.color) || roofCovering(covering).color,
    trimColor: r?.trimColor ?? ROOF_TRIM,
    gutterColor: r?.gutterColor ?? "#2b2d2f",
    gutters: r?.gutters ?? shape !== "flat",
    chimneys: r?.chimneys ?? 0,
    weathering: r?.weathering ?? 0.35,
  };
}

/* ------------------------------- Where they go ------------------------------ */

export interface Box {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** What is at the end of a ridge: open air, another roof it runs into, or a taller part of the house. */
export type RoofEnd = "open" | "roof" | "wall";

export interface RoofPart {
  box: Box;
  /** Which way the ridge runs, or the way along the wall a lean-to stands against. */
  along: "x" | "z";
  /** The ends of the ridge, lower coordinate first. */
  ends: [RoofEnd, RoofEnd];
  /** Where it runs into another roof, the side of the house under that one: its eaves stop there. */
  meets: [number, number];
  /** The taller wall it leans on: on the lower side across (-1) or the higher (1). */
  lean: -1 | 1 | 0;
  /** Top of the walls it stands on, cm above the ground floor. */
  base: number;
  /** Rooms under it, by id. */
  rooms: string[];
  /** The biggest of its storey. */
  main: boolean;
}

/** Slivers narrower than this between rooms are roofed over as one. */
const SLIVER_CM = 45;
/** A lean-to rises no further up the wall it stands against, to stay under the windows. */
export const LEAN_RISE_CM = 80;

const uniq = (v: number[]) => [...v].sort((a, b) => a - b).filter((x, i, all) => !i || x - all[i - 1] > 2);

/** Runs of a line of cells that should count as covered: whatever has a room both before and after it. */
function between(cells: boolean[], may: (i: number) => boolean) {
  const first = cells.indexOf(true);
  const last = cells.lastIndexOf(true);
  return cells.map((v, i) => v || (first >= 0 && i > first && i < last && may(i)));
}

/** The roofs a house needs, storey by storey, the biggest first in each. */
export function roofParts(rooms: OutsideRoom[]): RoofPart[] {
  const out: RoofPart[] = [];
  const floors = uniq(rooms.map((r) => r.floor));
  if (!rooms.length) return out;
  const xs = uniq(rooms.flatMap((r) => r.edge.map((p) => p.x)));
  const zs = uniq(rooms.flatMap((r) => r.edge.map((p) => p.z)));
  const [nx, nz] = [xs.length - 1, zs.length - 1];
  const mid = (v: number[], i: number) => (v[i] + v[i + 1]) / 2;
  const onFloor = floors.map((f) => rooms.filter((r) => Math.abs(r.floor - f) < 1));
  const covers = onFloor.map((list) => Array.from({ length: nx }, (_, i) => Array.from({ length: nz }, (_, j) => list.some((r) => pointInPolygon(r.edge, { x: mid(xs, i), z: mid(zs, j) }, 0)))));
  // undrawn space inside a storey is roofed with it: slivers between rooms, and places with rooms on both sides that stand on the storey below (a landing)
  for (let l = 0; l < covers.length; l++) {
    const grid = covers[l];
    for (let pass = 0; pass < 2; pass++) {
      const small = (v: number[]) => (i: number) => v[i + 1] - v[i] < SLIVER_CM;
      const below = (i: number, j: number) => l > 0 && covers[l - 1][i][j];
      for (let j = 0; j < nz; j++) between(grid.map((col) => col[j]), (i) => small(xs)(i) || below(i, j)).forEach((v, i) => (grid[i][j] = v));
      for (let i = 0; i < nx; i++) grid[i] = between(grid[i], (j) => small(zs)(j) || below(i, j));
    }
  }
  for (let l = 0; l < covers.length; l++) {
    const above = covers[l + 1];
    const open = covers[l].map((col, i) => col.map((v, j) => v && !above?.[i][j]));
    const left = open.map((col) => [...col]);
    const base = floors[l] + Math.max(...onFloor[l].map((r) => r.top));
    const mine: { i0: number; i1: number; j0: number; j1: number }[] = [];
    const area = (r: (typeof mine)[number], grid: boolean[][]) => {
      let n = 0;
      for (let i = r.i0; i <= r.i1; i++) for (let j = r.j0; j <= r.j1; j++) if (grid[i][j]) n += (xs[i + 1] - xs[i]) * (zs[j + 1] - zs[j]);
      return n;
    };
    // every biggest-possible rectangle of open roof
    const whole: typeof mine = [];
    for (let i0 = 0; i0 < nx; i0++)
      for (let j0 = 0; j0 < nz; j0++) {
        if (!open[i0][j0]) continue;
        let most = nz;
        for (let i1 = i0; i1 < nx && open[i1][j0]; i1++) {
          let j1 = j0;
          while (j1 + 1 < nz && open[i1][j1 + 1]) j1++;
          most = Math.min(most, j1);
          whole.push({ i0, i1, j0, j1: most });
        }
      }
    for (let n = 0; n < 24; n++) {
      // the most new roof first; of those that cover the same, the bigger, which runs on into the roof it joins
      let best: { r: (typeof mine)[number]; fresh: number; all: number } | null = null;
      for (const r of whole) {
        const fresh = area(r, left);
        const all = area(r, open);
        if (!best || fresh > best.fresh + 1 || (fresh > best.fresh - 1 && all > best.all)) best = { r, fresh, all };
      }
      if (!best || best.fresh < 1500) break;
      mine.push(best.r);
      for (let i = best.r.i0; i <= best.r.i1; i++) for (let j = best.r.j0; j <= best.r.j1; j++) left[i][j] = false;
    }
    const done: RoofPart[] = [];
    mine.forEach((r, n) => {
      const box: Box = { x0: xs[r.i0], x1: xs[r.i1 + 1], z0: zs[r.j0], z1: zs[r.j1 + 1] };
      /** How much of a side stands against the storey above, 0 to 1. */
      const share = (side: "x0" | "x1" | "z0" | "z1") => {
        const lengthwise = side[0] === "z";
        const [from, to, v] = lengthwise ? [r.i0, r.i1, xs] : [r.j0, r.j1, zs];
        const line = side === "x0" ? r.i0 - 1 : side === "x1" ? r.i1 + 1 : side === "z0" ? r.j0 - 1 : r.j1 + 1;
        let got = 0;
        for (let k = from; k <= to; k++) if (lengthwise ? above?.[k]?.[line] : above?.[line]?.[k]) got += v[k + 1] - v[k];
        return got / (v[to + 1] - v[from]);
      };
      const [w, d] = [box.x1 - box.x0, box.z1 - box.z0];
      const s = { x0: share("x0"), x1: share("x1"), z0: share("z0"), z1: share("z1") };
      const against = (["z0", "z1", "x0", "x1"] as const).filter((k) => s[k] > 0.5).sort((a, b) => (b[0] === "z" ? w : d) - (a[0] === "z" ? w : d))[0];
      const along: "x" | "z" = against ? (against[0] === "z" ? "x" : "z") : w >= d ? "x" : "z";
      const lean = against ? (against[1] === "0" ? -1 : 1) : 0;
      const meets: [number, number] = [box[`${along}0`], box[`${along}1`]];
      const ends = ([`${along}0`, `${along}1`] as ("x0" | "x1" | "z0" | "z1")[]).map((side, n): RoofEnd => {
        if (s[side] > 0.5) return "wall";
        // running into a bigger roof: on to the middle of it, where its ridge is
        for (const p of done) {
          if (p.along === along || lean || p.lean) continue;
          const [a0, a1, b0, b1] = along === "x" ? [p.box.z0, p.box.z1, box.z0, box.z1] : [p.box.x0, p.box.x1, box.x0, box.x1];
          if (b0 < a0 - 1 || b1 > a1 + 1) continue;
          const [lo, hi] = along === "x" ? [p.box.x0, p.box.x1] : [p.box.z0, p.box.z1];
          const at = box[side];
          if (at < lo - 1 || at > hi + 1) continue;
          const other = side[1] === "0" ? box[`${along}1`] : box[`${along}0`];
          if (other >= lo - 1 && other <= hi + 1) continue;
          meets[n] = n ? lo : hi;
          box[side] = (lo + hi) / 2;
          return "roof";
        }
        return "open";
      }) as [RoofEnd, RoofEnd];
      const under = onFloor[l].filter((o) => {
        const px = o.edge.map((p) => p.x);
        const pz = o.edge.map((p) => p.z);
        return Math.min(...px) < box.x1 - 5 && Math.max(...px) > box.x0 + 5 && Math.min(...pz) < box.z1 - 5 && Math.max(...pz) > box.z0 + 5;
      });
      done.push({ box, along, ends, meets, lean, base, rooms: under.map((o) => o.room.id), main: n === 0 });
    });
    out.push(...done);
  }
  return out;
}

/** The slope a part gets: as chosen, but a lean-to stays under the windows above it. */
export function slopeOf(p: RoofPart, roof: Required<ExteriorRoof>): number {
  const slope = Math.tan((roof.pitchDeg * Math.PI) / 180);
  if (!p.lean) return slope;
  const deep = p.along === "x" ? p.box.z1 - p.box.z0 : p.box.x1 - p.box.x0;
  return Math.min(slope, LEAN_RISE_CM / (deep + roof.overhangCm));
}

/** The highest point of the house, chimneys and all, cm above the ground floor. */
export function houseTop(rooms: OutsideRoom[], design: { roof?: ExteriorRoof }): number {
  const roof = completeRoof(design.roof);
  const flat = Math.max(0, ...rooms.map((r) => r.floor + r.top + 20));
  if (roof.shape === "flat") return flat;
  const ridge = (p: RoofPart) => p.base + 15 + slopeOf(p, roof) * ((p.along === "x" ? p.box.z1 - p.box.z0 : p.box.x1 - p.box.x0) / (p.lean ? 1 : 2) + roof.overhangCm);
  return Math.max(flat, ...roofParts(rooms).map(ridge)) + (roof.chimneys ? 120 : 0);
}

/** The room wall under a side of a roof, whose finish its gable carries on. */
export function wallUnder(rooms: OutsideRoom[], p: RoofPart, side: "x0" | "x1" | "z0" | "z1"): { roomId: string; wall: WallId; level: number } | null {
  const across = side[0] as "x" | "z";
  const other = across === "x" ? "z" : "x";
  const out = side[1] === "0" ? -1 : 1;
  const m = (p.box[`${other}0`] + p.box[`${other}1`]) / 2;
  let best: { roomId: string; wall: WallId; level: number; far: number } | null = null;
  for (const r of rooms) {
    if (Math.abs(r.floor + r.top - p.base) > 60) continue;
    for (const w of r.walls) {
      if (-w.wall.normal[across] * out < 0.9) continue;
      const at = w.wall.a[across] - w.wall.normal[across] * w.thick;
      if (Math.abs(at - p.box[side]) > 12) continue;
      const [a, b] = [w.wall.a[other], w.wall.a[other] + w.wall.dir[other] * w.wall.length].sort((x, y) => x - y);
      const far = Math.max(0, a - m, m - b);
      if (!best || far < best.far) best = { roomId: r.room.id, wall: w.wall.id, level: r.room.house.level, far };
    }
  }
  return best;
}

export const chimneyBrick = (wall: ExteriorWall): ExteriorWall => (/Brick|Stone/.test(wall.material) ? wall : { material: "redBrick", color: "#95503a" });
