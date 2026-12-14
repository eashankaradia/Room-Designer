import { nanoid } from "nanoid";
import type { FurniturePlacement, KitchenBuiltIn, Room, WallId } from "../types";
import { PRESETS, placementFromPreset } from "./catalog";
import { wallById, type Wall } from "../geometry/shape";
import { facingRotation } from "../geometry/wallPlace";

/**
 * Fitted kitchens, built from ordinary placements so every unit can still be
 * moved, resized, recoloured or deleted on its own. UK sizes: 60 cm deep base
 * units 87 cm high (15 cm plinth), 4 cm worktops on top, wall units 33 cm deep
 * from 145 cm, tall units 220 cm.
 */

export const BASE_H = 87;
export const WORKTOP_T = 4;
export const WALL_UNIT_FROM = 145;

export interface KitchenStyle {
  /** Door and carcass colour. */
  unitColor: string;
  worktopColor: string;
  handle: "bar" | "knob" | "none";
  handleColor: string;
}

export const KITCHEN_COLOURS = [
  { name: "White", value: "#f3f1ec" },
  { name: "Cream", value: "#ebe3d2" },
  { name: "Sage", value: "#a9b49a" },
  { name: "Grey", value: "#9a9c9b" },
  { name: "Navy", value: "#2f3b4d" },
  { name: "Black", value: "#2a2a2a" },
  { name: "Oak", value: "#b88b5a" },
];

export const WORKTOP_COLOURS = [
  { name: "White quartz", value: "#ece9e3" },
  { name: "Grey stone", value: "#8d8f8f" },
  { name: "Black", value: "#232323" },
  { name: "Oak", value: "#b8864f" },
  { name: "Walnut", value: "#6e4a30" },
  { name: "Concrete", value: "#b4b0a8" },
];

export const DEFAULT_KITCHEN_STYLE: KitchenStyle = { unitColor: "#f3f1ec", worktopColor: "#ece9e3", handle: "bar", handleColor: "#b9b4ac" };

export interface RunOptions {
  wall: WallId;
  /** Where the run starts, from the wall's left corner as seen from inside (cm). */
  fromCm: number;
  lengthCm: number;
  wallUnits: boolean;
  /** A sink (with a dishwasher beside it) about a third of the way along. */
  sink: boolean;
  /** A hob with an oven under it about two thirds of the way along, and a hood above. */
  hob: boolean;
  /** A tall unit at the start of the run (larder, built-in oven or fridge freezer). */
  tallStart: "none" | "larder" | "oven" | "fridge";
  tallEnd: "none" | "larder" | "oven" | "fridge";
}

const preset = (id: string) => {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`missing preset ${id}`);
  return p;
};

/** Unit widths filling a run: 60s, with any remainder as one narrower (30-59) or wider (up to 89) unit at the end. */
export function unitWidths(lengthCm: number): number[] {
  const L = Math.round(lengthCm * 10) / 10;
  if (L < 15) return [];
  if (L < 30) return [L];
  const n = Math.floor(L / 60);
  const rem = Math.round((L - n * 60) * 10) / 10;
  if (n === 0) return [L];
  const out = Array(n).fill(60) as number[];
  if (rem >= 30) out.push(rem);
  else if (rem > 0) out[out.length - 1] = 60 + rem;
  return out;
}

/** A unit standing with its back on a wall, `along` cm from the wall's left corner to its centre. */
function onWall(w: Wall, p: FurniturePlacement, along: number, out = 0): FurniturePlacement {
  const off = out + p.depthCm / 2;
  return {
    ...p,
    xCm: Math.round((w.a.x + w.dir.x * along + w.normal.x * off) * 10) / 10,
    zCm: Math.round((w.a.z + w.dir.z * along + w.normal.z * off) * 10) / 10,
    rotationDeg: facingRotation(w),
  };
}

function unit(room: Room, id: string, style: KitchenStyle, over: Partial<FurniturePlacement> = {}): FurniturePlacement {
  const base = placementFromPreset(preset(id), room);
  const isWorktop = base.category === "worktop";
  const isAppliance = base.category === "appliance";
  return {
    ...base,
    id: nanoid(),
    color: isWorktop ? style.worktopColor : isAppliance ? base.color : style.unitColor,
    accentColor: isWorktop ? style.worktopColor : isAppliance ? base.accentColor : style.handleColor,
    params: isWorktop || isAppliance ? base.params : { ...base.params, handle: style.handle },
    ...over,
  };
}

const TALL_PRESET: Record<Exclude<RunOptions["tallStart"], "none">, string> = { larder: "kitchen-tall-larder", oven: "kitchen-tall-oven", fridge: "kitchen-tall-fridge" };

/**
 * A run of fitted units along one wall: tall units at either end if asked, base
 * units with a worktop between them, a sink with a dishwasher, a hob with an
 * oven under it and a hood over it, and wall units above. Nothing already in the
 * room is moved; the layout checks will point out anything in the way.
 */
export function buildRun(room: Room, opt: RunOptions, style: KitchenStyle = DEFAULT_KITCHEN_STYLE): FurniturePlacement[] {
  const w = wallById(room, opt.wall);
  if (!w) return [];
  const from = Math.max(0, Math.min(w.length, opt.fromCm));
  const to = Math.min(w.length, from + Math.max(0, opt.lengthCm));
  const out: FurniturePlacement[] = [];
  let a = from;
  let b = to;
  if (opt.tallStart !== "none" && b - a >= 60) {
    out.push(onWall(w, unit(room, TALL_PRESET[opt.tallStart], style), a + 30));
    a += 60;
  }
  if (opt.tallEnd !== "none" && b - a >= 60) {
    out.push(onWall(w, unit(room, TALL_PRESET[opt.tallEnd], style), b - 30));
    b -= 60;
  }
  const widths = unitWidths(b - a);
  if (!widths.length) return out;

  // which units hold the sink, dishwasher and oven
  const n = widths.length;
  const sinkAt = opt.sink ? Math.min(n - 1, Math.floor(n / 3)) : -1;
  const dishAt = opt.sink && n > 1 ? (sinkAt + 1 < n ? sinkAt + 1 : sinkAt - 1) : -1;
  let hobAt = opt.hob ? Math.min(n - 1, Math.max(0, Math.round((n * 2) / 3))) : -1;
  if (hobAt === sinkAt || hobAt === dishAt) hobAt = [...Array(n).keys()].reverse().find((i) => i !== sinkAt && i !== dishAt) ?? -1;

  let x = a;
  widths.forEach((uw, i) => {
    const built: KitchenBuiltIn = i === dishAt && uw >= 45 ? "dishwasher" : i === hobAt && uw >= 60 ? "oven" : "none";
    const id = built === "dishwasher" ? "kitchen-base-dishwasher" : built === "oven" ? "kitchen-base-oven" : uw >= 80 ? "kitchen-base-1000" : i % 3 === 2 ? "kitchen-base-drawers" : "kitchen-base-600";
    const u = unit(room, id, style, { widthCm: uw });
    if (uw >= 80 && built === "none") u.params = { ...u.params, sections: 2 };
    out.push(onWall(w, u, x + uw / 2));
    if (i === sinkAt) {
      const s = unit(room, uw >= 90 ? "sink-double" : "sink", style);
      s.widthCm = Math.min(s.widthCm, uw - 4);
      out.push(onWall(w, s, x + uw / 2, 6));
    }
    if (i === hobAt) {
      out.push(onWall(w, unit(room, "hob", style), x + uw / 2, 5));
      out.push(onWall(w, unit(room, "extractor", style, { elevationCm: 160, heightCm: Math.max(40, room.ceilingHeightCm - 160) }), x + uw / 2));
    }
    if (opt.wallUnits && i !== hobAt) {
      const wu = unit(room, uw >= 80 ? "kitchen-wall-1000" : "kitchen-wall-600", style, { widthCm: uw, elevationCm: WALL_UNIT_FROM });
      if (uw >= 80) wu.params = { ...wu.params, sections: 2 };
      out.push(onWall(w, wu, x + uw / 2));
    }
    x += uw;
  });
  out.push(onWall(w, unit(room, "worktop-300", style, { widthCm: Math.round((b - a) * 10) / 10, depthCm: 62, elevationCm: BASE_H }), (a + b) / 2));
  return out;
}

export interface PeninsulaOptions {
  wall: WallId;
  /** Where the peninsula meets the wall: its near edge, from the wall's left corner (cm). */
  fromCm: number;
  /** How far it runs into the room (cm). */
  lengthCm: number;
  /** Which way the cupboards face, as you stand at the wall looking into the room. */
  cupboardsFace: "left" | "right";
  /** Breakfast bar overhang on the other side (0 for none). */
  overhangCm: number;
  stools: number;
}

/**
 * A peninsula: base units running out from a wall, a worktop over them, and a
 * breakfast bar overhang with stools on the other side.
 */
export function buildPeninsula(room: Room, opt: PeninsulaOptions, style: KitchenStyle = DEFAULT_KITCHEN_STYLE): FurniturePlacement[] {
  const w = wallById(room, opt.wall);
  if (!w) return [];
  const over = Math.max(0, opt.overhangCm);
  const depth = 60 + 2 + over;
  // "left" as you stand at the wall facing into the room is the wall's -dir side... the wall's dir runs left to right
  // seen from inside facing the wall, so facing away from it, left is +dir.
  const facePlus = opt.cupboardsFace === "left";
  const front = facePlus ? w.dir : { x: -w.dir.x, z: -w.dir.z };
  const rot = ((Math.atan2(-front.x, front.z) * 180) / Math.PI + 360) % 360;
  const a0 = Math.max(0, opt.fromCm);
  // along-wall positions (from the left corner) of the units' centre line and of the worktop's centre
  const unitsAlong = facePlus ? a0 + over + 30 : a0 + 2 + 30;
  const topAlong = a0 + depth / 2;
  const at = (along: number, outCm: number) => ({
    xCm: Math.round((w.a.x + w.dir.x * along + w.normal.x * outCm) * 10) / 10,
    zCm: Math.round((w.a.z + w.dir.z * along + w.normal.z * outCm) * 10) / 10,
  });
  const out: FurniturePlacement[] = [];
  let s = 0;
  unitWidths(opt.lengthCm).forEach((uw, i) => {
    const u = unit(room, uw >= 80 ? "kitchen-base-1000" : i % 2 ? "kitchen-base-drawers" : "kitchen-base-600", style, { widthCm: uw, rotationDeg: rot });
    if (uw >= 80) u.params = { ...u.params, sections: 2 };
    out.push({ ...u, ...at(unitsAlong, s + uw / 2) });
    s += uw;
  });
  // the worktop runs the peninsula's length, turned to lie across the wall's normal
  const topRot = (facingRotation(w) + 90) % 360;
  out.push(unit(room, "worktop-bar", style, { widthCm: Math.round(opt.lengthCm), depthCm: depth, elevationCm: BASE_H, rotationDeg: topRot, ...at(topAlong, opt.lengthCm / 2) }));
  if (over >= 20 && opt.stools > 0) {
    const stool = PRESETS.find((p) => p.category === "barStool");
    if (stool) {
      const n = Math.min(opt.stools, Math.max(1, Math.floor(opt.lengthCm / 50)));
      // tucked under the overhang, just clear of the cupboards' backs
      const half = stool.depthCm / 2 + 2;
      const stoolAlong = facePlus ? a0 + over - half : a0 + depth - over + half;
      const back = rot; // stools sit at the back of the cupboards, facing the same way
      for (let i = 0; i < n; i++) {
        const sp = placementFromPreset(stool, room);
        out.push({ ...sp, id: nanoid(), rotationDeg: back, ...at(stoolAlong, (opt.lengthCm * (i + 0.5)) / n) });
      }
    }
  }
  return out;
}
