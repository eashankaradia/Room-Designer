import type { BayWindowFeature, DoorCanopy, DoorFeature, ExteriorDesign, ExteriorWall, OpeningHead, OpeningSurround, OpeningTrim, OutsideShutters, SillMaterial, WindowFeature } from "../types";
import { alcoveOf } from "../windowAlcove";

/**
 * The trimmings round windows and doors outside: sills, what spans the top,
 * surrounds, canopies and porches. They belong to the scheme, as none of them
 * is seen from indoors.
 */

type Opening = WindowFeature | BayWindowFeature | DoorFeature;
type Named<T> = { value: T; label: string }[];

export const TRIM_STONE = "#cfc6b8";
const WHITE = "#eeece6";

export const SILLS: Named<SillMaterial> = [
  { value: "stone", label: "Stone" },
  { value: "brick", label: "Brick on edge" },
  { value: "slate", label: "Slate" },
  { value: "painted", label: "Painted" },
  { value: "timber", label: "Timber" },
  { value: "none", label: "None" },
];
export const HEADS: Named<OpeningHead> = [
  { value: "none", label: "Plain" },
  { value: "soldier", label: "Upright bricks" },
  { value: "stone", label: "Stone lintel" },
  { value: "keystone", label: "Stone with a keystone" },
  { value: "timber", label: "Timber beam" },
  { value: "fanned", label: "Fanned bricks" },
  { value: "hood", label: "Moulded ledge" },
  { value: "pediment", label: "Pediment" },
];
export const SURROUNDS: Named<OpeningSurround> = [
  { value: "none", label: "None" },
  { value: "band", label: "Plain band" },
  { value: "moulded", label: "Moulded" },
  { value: "blocks", label: "Stone blocks" },
  { value: "brick", label: "Brick" },
  { value: "pilasters", label: "Columns" },
];
export const SHUTTERS: Named<OutsideShutters> = [
  { value: "none", label: "None" },
  { value: "louvred", label: "Slatted" },
  { value: "panelled", label: "Panelled" },
  { value: "boarded", label: "Boarded" },
];
/** How wide a surround can be, in cm, and is unless chosen. */
export const SURROUND_CM = { least: 5, most: 25, usual: 10 };
export const CANOPIES: Named<DoorCanopy> = [
  { value: "none", label: "None" },
  { value: "flat", label: "Flat" },
  { value: "pitched", label: "Pitched" },
  { value: "porch", label: "Porch" },
];

const SILL_COLOR: Record<SillMaterial, string> = { stone: TRIM_STONE, brick: "", slate: "#4f555d", painted: WHITE, timber: "#8a623f", none: "" };
const HEAD_COLOR: Record<OpeningHead, string> = { none: "", soldier: "", stone: TRIM_STONE, keystone: TRIM_STONE, timber: "#6d4c33", fanned: "", hood: WHITE, pediment: WHITE };
const SURROUND_COLOR: Record<OpeningSurround, string> = { none: WHITE, band: WHITE, moulded: WHITE, blocks: TRIM_STONE, brick: "", pilasters: WHITE };

const isDoorway = (f: Opening) => f.type === "door" || (f.type === "window" && (f.style === "frenchDoors" || f.style === "slidingDoors"));

/** What can be put on an opening. Bays and boxed-out windows only have a sill; nobody walks out of a window. */
export function trimsFor(f: Opening, level: number): { sill: boolean; head: boolean; surrounds: OpeningSurround[]; canopies: DoorCanopy[]; dressed: boolean } {
  const plain = f.type !== "bayWindow" && !(f.type === "window" && alcoveOf(f));
  const way = isDoorway(f);
  return {
    sill: f.type !== "door" && f.elevationCm > 3,
    head: plain,
    surrounds: !plain ? [] : way ? ["none", "band", "moulded", "blocks", "brick", "pilasters"] : ["none", "band", "moulded", "blocks", "brick"],
    canopies: !way || !plain ? [] : f.type === "door" && f.garage ? ["none", "flat"] : level === 0 ? ["none", "flat", "pitched", "porch"] : ["none", "flat", "pitched"],
    // shutters, and unless it is walked through, a window box
    dressed: f.type === "window" && plain && f.style !== "slidingDoors" && f.style !== "glassWall",
  };
}

/** An opening's trimmings with everything left out filled in, and nothing it can't have. An empty colour means the wall's own brick. */
export function trimOf(design: Pick<ExteriorDesign, "windowTrim" | "trims">, f: Opening, level: number): Required<OpeningTrim> {
  const t: OpeningTrim = { ...(f.type === "door" ? undefined : design.windowTrim), ...design.trims?.[f.id] };
  const can = trimsFor(f, level);
  const sill = can.sill ? (t.sill ?? "stone") : "none";
  const head = can.head ? (t.head ?? "none") : "none";
  const surround = t.surround && can.surrounds.includes(t.surround) ? t.surround : "none";
  return {
    sill,
    sillColor: t.sillColor ?? SILL_COLOR[sill],
    head,
    headColor: t.headColor ?? HEAD_COLOR[head],
    surround,
    surroundColor: t.surroundColor ?? SURROUND_COLOR[surround],
    surroundCm: Math.min(SURROUND_CM.most, Math.max(SURROUND_CM.least, t.surroundCm ?? SURROUND_CM.usual)),
    shutters: can.dressed ? (t.shutters ?? "none") : "none",
    shutterColor: t.shutterColor ?? "#4d5f57",
    box: can.dressed && f.elevationCm > 30 && !!t.box,
    boxColor: t.boxColor ?? "#4a4038",
    flowerColor: t.flowerColor ?? "#c8465a",
    canopy: t.canopy && can.canopies.includes(t.canopy) ? t.canopy : "none",
    canopyColor: t.canopyColor ?? WHITE,
  };
}

/** The design with some of an opening's trimmings changed; `null` puts them back to the house's own. */
export function withTrim(design: ExteriorDesign, id: string, patch: OpeningTrim | null): ExteriorDesign {
  const trims = { ...design.trims };
  if (patch) trims[id] = { ...trims[id], ...patch };
  else delete trims[id];
  return { ...design, trims: Object.keys(trims).length ? trims : undefined };
}

/** Every window takes this one's sill, top and surround, and none keeps its own. */
export function withTrimOnWindows(design: ExteriorDesign, id: string, windowIds: string[]): ExteriorDesign {
  const own: OpeningTrim = { ...design.windowTrim, ...design.trims?.[id] };
  delete own.canopy;
  delete own.canopyColor;
  const trims = Object.fromEntries(
    Object.entries(design.trims ?? {}).flatMap(([k, t]) => {
      if (!windowIds.includes(k)) return [[k, t]];
      // glass doors are windows too, and keep their canopy
      return t.canopy ? [[k, { canopy: t.canopy, ...(t.canopyColor && { canopyColor: t.canopyColor }) }]] : [];
    }),
  );
  return { ...design, windowTrim: Object.keys(own).length ? own : undefined, trims: Object.keys(trims).length ? trims : undefined };
}

/** The bricks used for detail on a wall: its own, or red ones on a wall that has none. */
export const detailBrick = (wall: ExteriorWall, color?: string): ExteriorWall => {
  const own: ExteriorWall = /Brick/.test(wall.material) ? wall : { material: "redBrick", color: "#a4553c" };
  return { ...own, pattern: "stack", color: color || own.color };
};

/** The same bricks laid as a wall is. */
export const detailWall = (wall: ExteriorWall, color?: string): ExteriorWall => ({ ...detailBrick(wall, color), pattern: "stretcher" });

export const BAND_TIMBER = "#4a372b";

/** What a course round the foot of the house is made of. */
export function plinthWall(p: NonNullable<ExteriorDesign["plinth"]>, wall: ExteriorWall): ExteriorWall {
  if (p.style === "painted") return { material: "smoothRender", color: p.color ?? "#3b3d3f" };
  if (p.style === "stone") return { material: "ashlarStone", color: p.color ?? "#d2c3a2" };
  return p.color ? { material: "blueBrick", color: p.color } : { material: "blueBrick", color: "#4d5058", ...(wall.weathering !== undefined && { weathering: wall.weathering }) };
}
