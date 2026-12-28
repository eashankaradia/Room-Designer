import type { DressingTableDesign, FurniturePlacement, LegStyle, MirrorLights, ProceduralParams, TableMirrorShape } from "../types";
import type { FurniturePreset } from "./catalog";
import { archOutline } from "./mirrorShape";

/**
 * Dressing tables: their designs, the mirror and the lights on it. A table with
 * a mirror quotes its height to the top of the mirror; without one, the height
 * is the tabletop.
 */

/** Height of the tabletop below a mirror, and of the whole table with its usual mirror, cm. */
const TOP_CM = 76;
const WITH_MIRROR_CM = 140;

export const MIRROR_LIGHTS: Record<MirrorLights, string> = { none: "None", bulbs: "Bulbs", strips: "Light strips" };
export const MIRROR_SHAPES: Record<TableMirrorShape, string> = { rect: "Square", round: "Round", arch: "Arched", triple: "Three-part" };

interface DesignDef {
  label: string;
  note: string;
  mirror: TableMirrorShape;
  /** How much of the table's width the mirror may take, and the most it is wide, cm. */
  share: number;
  most: number;
  /** Height to the top of the mirror when it is put on, cm. */
  heightCm: number;
  /** Stands on legs that can be changed, and those it comes with. */
  legs?: LegStyle;
  /** What its storage is called: the left and the right of it, or `middle` as well. */
  holds?: Array<[key: "left" | "right" | "middle", name: string, kind: "drawer" | "shelf"]>;
  /** The mirror's switch, when more than a mirror goes with it. */
  mirrorSwitch?: [label: string, description: string];
}

const DRAWERS: DesignDef["holds"] = [["left", "Left drawer", "drawer"], ["right", "Right drawer", "drawer"]];
const ONE_DRAWER: DesignDef["holds"] = [["middle", "Drawer", "drawer"]];

export const TABLE_DESIGNS: Record<DressingTableDesign, DesignDef> = {
  classic: { label: "Classic", note: "Two drawers on four legs, with a mirror on top.", mirror: "rect", share: 0.6, most: 70, heightCm: WITH_MIRROR_CM, legs: "tapered" },
  hollywood: { label: "Hollywood", note: "Drawers down both sides and a big mirror, like a film star's dressing room.", mirror: "rect", share: 0.78, most: 110, heightCm: 150, holds: [["left", "Left drawers", "drawer"], ["middle", "Middle drawer", "drawer"], ["right", "Right drawers", "drawer"]] },
  french: { label: "French", note: "Curved legs, a shaped front and a three-part mirror that shows you from the sides.", mirror: "triple", share: 0.42, most: 50, heightCm: 142, holds: ONE_DRAWER },
  deco: { label: "Art Deco", note: "Rounded, fluted cupboards at each end and a large round mirror.", mirror: "round", share: 0.7, most: 85, heightCm: 146, holds: [["left", "Left cupboard", "shelf"], ["middle", "Middle drawer", "drawer"], ["right", "Right cupboard", "shelf"]] },
  curved: { label: "Curved", note: "One smooth curve from the floor, over the top and down again, with a slim drawer under it.", mirror: "arch", share: 0.5, most: 60, heightCm: 145, holds: ONE_DRAWER },
  scandi: { label: "Scandinavian", note: "Light and simple, with an open cubby, a drawer and a round mirror.", mirror: "round", share: 0.62, most: 65, heightCm: 135, legs: "splayed", holds: [["right", "Right drawer", "drawer"]] },
  floating: { label: "Floating", note: "Fixed to the wall with nothing underneath, so the floor stays clear. Good in a small room.", mirror: "round", share: 0.7, most: 70, heightCm: 142, holds: DRAWERS },
  liftUp: { label: "Lift-up mirror", note: "The middle of the top lifts to show a mirror and trays for make-up. Shut, it is a plain desk.", mirror: "rect", share: 0.44, most: 55, heightCm: 116, legs: "tapered", holds: [["middle", "Under the lid", "drawer"], ["left", "Left drawer", "drawer"], ["right", "Right drawer", "drawer"]], mirrorSwitch: ["Lid up", "Shows the mirror and the make-up trays"] },
  kidney: { label: "Kidney-shaped", note: "A curved top with a gathered fabric skirt to the floor, and room to hide things behind it.", mirror: "triple", share: 0.36, most: 45, heightCm: 132, holds: [["left", "Behind the skirt, left", "shelf"], ["right", "Behind the skirt, right", "shelf"]] },
  shelves: { label: "Shelves by the mirror", note: "Open shelves on each side of the mirror for perfume and jewellery.", mirror: "rect", share: 0.5, most: 80, heightCm: 150, legs: "tapered", mirrorSwitch: ["Mirror and shelves", "They stand on the table together"] },
  steel: { label: "Steel frame", note: "A timber top on a slim steel frame, with a drawer and a rack underneath.", mirror: "arch", share: 0.5, most: 60, heightCm: 146, holds: [["right", "Drawer", "drawer"]] },
};

type Table = Pick<FurniturePlacement, "category" | "params">;
type Sized = Table & Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm">;

export const tableDesign = (p: Pick<FurniturePlacement, "params">): DressingTableDesign => p.params.tableDesign ?? "classic";
export const tableDef = (p: Pick<FurniturePlacement, "params">): DesignDef => TABLE_DESIGNS[tableDesign(p)];
/** The mirror's shape. The one in a lift-up lid is the lid's own shape. */
export const tableMirror = (p: Pick<FurniturePlacement, "params">): TableMirrorShape => (tableDesign(p) === "liftUp" ? "rect" : p.params.tableMirror ?? tableDef(p).mirror);

const hasMirror = (p: Table) => p.category === "dressingTable" && p.params.withMirror !== false;

/** Does this dressing table's mirror have lights on it? */
export const hasMirrorLights = (p: Table) => hasMirror(p) && (p.params.mirrorLights ?? "none") !== "none";

/** Height of the tabletop: things stand on it, not on top of the mirror. */
export const dressingTop = (p: Table & Pick<FurniturePlacement, "heightCm">) => (hasMirror(p) ? Math.min(p.heightCm, TOP_CM) : p.heightCm);

/** How wide each set of shelves beside the mirror is, cm. */
export const sideShelfCm = (p: Pick<FurniturePlacement, "widthCm">) => Math.min(24, p.widthCm * 0.2);

/** Depth of the case that holds the drawers under the top, cm. */
export const CASE_CM = 14;
/** Thickness of the top, cm. */
export const TABLE_TOP_CM = 2.5;

/** The shelves either side of the mirror on a table that has them: where each set stands, and the top of each of its boards. */
export function sideShelves(p: Sized) {
  if (tableDesign(p) !== "shelves" || !dressingMirror(p)) return null;
  const w = p.widthCm / 2;
  const each = sideShelfCm(p);
  const y0 = dressingTop(p);
  const n = Math.max(1, Math.round((p.heightCm - y0) / 26));
  const z0 = -p.depthCm / 2;
  return { sides: [[-w, -w + each], [w - each, w]] as const, z0, z1: z0 + Math.min(16, p.depthCm * 0.45), y0, y1: p.heightCm, boards: Array.from({ length: n + 1 }, (_, i) => y0 + 1.6 + ((p.heightCm - y0 - 1.6) * i) / n) };
}

/** The parts of a table you can see things in: an open cubby, or the shelves beside the mirror. */
export function openTableSpaces(p: Sized): Array<{ key: string; name: string; x0: number; x1: number; z0: number; z1: number; y: number; clear: number }> {
  if (tableDesign(p) === "scandi") {
    const y = dressingTop(p) - TABLE_TOP_CM - CASE_CM + 1.6;
    return [{ key: "left", name: "Open cubby", x0: -p.widthCm / 2 + 2, x1: -1, z0: -p.depthCm / 2 + 1.6, z1: p.depthCm / 2 - 2, y, clear: CASE_CM - 1.8 }];
  }
  const s = sideShelves(p);
  if (!s) return [];
  return s.sides.flatMap(([x0, x1], i) =>
    s.boards.slice(0, -1).map((y, row) => ({ key: `${i ? "r" : "l"}${row}`, name: `${i ? "Right" : "Left"} shelves, ${row === 0 ? "bottom" : row === s.boards.length - 2 ? "top" : "middle"}`, x0: x0 + 1.4, x1: x1 - 1.4, z0: s.z0 + 0.8, z1: s.z1, y, clear: s.boards[row + 1] - y - 1.8 })),
  );
}

/** The mirror in the table's own frame (cm): its size, frame and where it stands. Null if it has none, or no height left for one. */
export function dressingMirror(p: Sized) {
  const y = dressingTop(p);
  if (!hasMirror(p) || p.heightCm <= y + 10) return null;
  const def = tableDef(p);
  const shape = tableMirror(p);
  const h = p.heightCm - y - 2;
  // a round one is as wide as it is tall where there is room; an arched one is always taller than wide
  const tall = shape === "round" ? h : shape === "arch" ? h * 0.9 : Infinity;
  // the wings of a three-part one need room too, and so do shelves beside it
  const between = p.widthCm - (tableDesign(p) === "shelves" ? 2 * sideShelfCm(p) + 4 : 0);
  const w = Math.min(p.widthCm * def.share, between * (shape === "triple" ? 0.44 : 1), def.most, tall);
  // lights sit on the frame, so it is wide enough to hold them
  const band = hasMirrorLights(p) ? Math.min(5.5, w * 0.12) : Math.min(4, w * 0.06);
  return { w, h, d: 2.5, y, z: -p.depthCm / 2 + 4, band, shape };
}

/** The two side panels of a three-part mirror: hinged to the middle one, a little lower, turned in towards you. */
export function mirrorWings(m: { w: number; h: number }) {
  return { w: m.w * 0.52, h: m.h * 0.9, turn: 0.6 };
}

/** What changes when the mirror is put on or taken off: the table itself keeps its height. */
export function setDressingMirror(p: Table & Pick<FurniturePlacement, "heightCm">, withMirror: boolean) {
  const heightCm = withMirror ? Math.max(p.heightCm, tableDef(p).heightCm) : dressingTop(p);
  return { params: { withMirror }, extra: { heightCm } };
}

/** What changes when a table is made into another design: it keeps its width, depth, colours and lights. */
export function setTableDesign(p: Sized, design: DressingTableDesign) {
  const def = TABLE_DESIGNS[design];
  const params: Partial<ProceduralParams> = { tableDesign: design === "classic" ? undefined : design, tableMirror: undefined, pedestal: "none", ...(def.legs ? { legs: def.legs } : {}) };
  return { params, extra: { heightCm: hasMirror(p) ? def.heightCm : p.heightCm } };
}

type Pt = [number, number];
type LitMirror = { w: number; h: number; band: number; shape?: TableMirrorShape };

/** Points `gap` apart or a little more along an open or closed line. */
function along(line: Pt[], gap: number): Pt[] {
  const steps = line.slice(1).map((b, i) => Math.hypot(b[0] - line[i][0], b[1] - line[i][1]));
  const total = steps.reduce((a, b) => a + b, 0);
  const n = Math.max(2, Math.floor(total / gap));
  const out: Pt[] = [];
  let i = 0;
  let gone = 0;
  for (let k = 0; k <= n; k++) {
    const at = (total * k) / n;
    while (i < steps.length - 1 && gone + steps[i] < at) gone += steps[i++];
    const t = steps[i] ? Math.min(1, (at - gone) / steps[i]) : 0;
    out.push([line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t]);
  }
  return out;
}

/** The edge of a round or arched mirror taken in by `by`, from the bottom middle of the mirror; arched ones without their bottom edge. */
export function mirrorEdge(m: LitMirror, by: number): Pt[] {
  const w = m.w - 2 * by;
  const h = m.h - 2 * by;
  if (m.shape === "round") return Array.from({ length: 65 }, (_, i): Pt => [(w / 2) * Math.sin((i / 32) * Math.PI), m.h / 2 - (h / 2) * Math.cos((i / 32) * Math.PI)]);
  // the outline starts bottom left, bottom right, then goes up and over
  const [left, ...rest] = archOutline(w, h).map(([x, y]): Pt => [x, y + m.h / 2]);
  return [...rest, left];
}

/** Bulbs round the frame, up both sides and along the top (all the way round a round one), from the mirror's bottom middle. */
export function mirrorBulbs(m: LitMirror): Pt[] {
  if (m.shape === "round" || m.shape === "arch") {
    const pts = along(mirrorEdge(m, m.band / 2), 11);
    // all the way round, the last would sit on the first
    return m.shape === "round" ? pts.slice(0, -1) : pts;
  }
  const x = (m.w - m.band) / 2;
  const y0 = m.band / 2;
  const y1 = m.h - m.band / 2;
  const up = Math.max(2, Math.round((y1 - y0) / 11));
  const across = Math.max(2, Math.round((2 * x) / 12));
  const sides = Array.from({ length: up + 1 }, (_, i) => y0 + ((y1 - y0) * i) / up).flatMap((y): Array<[number, number]> => [[-x, y], [x, y]]);
  return [...sides, ...Array.from({ length: across - 1 }, (_, i): [number, number] => [-x + (2 * x * (i + 1)) / across, y1])];
}

/** The top of a table that isn't a rectangle, seen from above in its own frame (x, z), anticlockwise from the back left. Null for the rest. */
export function tableOutline(p: Pick<FurniturePlacement, "widthCm" | "depthCm" | "params">): Pt[] | null {
  const x = p.widthCm / 2;
  const z = p.depthCm / 2;
  const design = tableDesign(p);
  if (design === "deco") {
    // square at the wall, one big curve at each front corner
    const rx = Math.min(p.widthCm * 0.27, p.depthCm);
    const rz = p.depthCm * 0.86;
    const corner = Array.from({ length: 25 }, (_, i) => (i / 24) * (Math.PI / 2));
    return [[-x, -z], ...corner.map((a): Pt => [-x + rx - rx * Math.cos(a), z - rz + rz * Math.sin(a)]), ...corner.map((a): Pt => [x - rx + rx * Math.sin(a), z - rz + rz * Math.cos(a)]), [x, -z]];
  }
  if (design === "kidney") {
    const us = Array.from({ length: 81 }, (_, i) => Math.sin(((i / 80) * 2 - 1) * (Math.PI / 2)));
    const front = us.map((u) => Math.sqrt(1 - u ** 4) * (1 - 0.3 * Math.exp(-((u / 0.34) ** 2))));
    const most = Math.max(...front);
    // the two sides meet a little behind the middle
    const mid = -z * 0.25;
    return [...us.map((u, i): Pt => [u * x, mid + ((z - mid) * front[i]) / most]), ...us.slice(1, -1).reverse().map((u): Pt => [u * x, mid + (-z - mid) * (1 - u ** 6) ** (1 / 3)])];
  }
  return null;
}

const WHITE = "#f4f2ee";
const BRASS = "#c9a24a";

const preset = (design: Exclude<DressingTableDesign, "classic">, name: string, [widthCm, depthCm]: Pt, color: string, accentColor: string, finish?: FurniturePreset["finish"], params: ProceduralParams = {}): FurniturePreset => {
  const def = TABLE_DESIGNS[design];
  return { id: `dressing-table-${design}`, name, category: "dressingTable", widthCm, depthCm, heightCm: def.heightCm, color, accentColor, ...(finish ? { finish } : {}), params: { tableDesign: design, pedestal: "none", withMirror: true, ...(def.legs ? { legs: def.legs } : {}), ...params } };
};

export const dressingTablePresets = (): FurniturePreset[] => [
  preset("hollywood", "Hollywood dressing table", [135, 45], WHITE, BRASS, undefined, { mirrorLights: "bulbs" }),
  preset("french", "French dressing table, three-part mirror", [115, 46], "#efe9dd", "#b8934f"),
  preset("deco", "Art Deco dressing table", [130, 46], "#5d3d29", BRASS, { main: "walnut" }),
  preset("curved", "Curved dressing table, arched mirror", [115, 42], "#e4d9ca", BRASS),
  preset("scandi", "Scandinavian dressing table", [100, 42], "#d3b48c", "#d3b48c", { main: "oak", accent: "oak" }),
  preset("floating", "Floating dressing table", [100, 38], "#d8c3b8", BRASS, undefined, { mirrorLights: "strips" }),
  preset("liftUp", "Dressing table with lift-up mirror", [110, 48], "#8e938f", BRASS),
  preset("kidney", "Kidney-shaped dressing table with a skirt", [120, 56], "#d9b8b0", WHITE, { main: "linen" }),
  preset("shelves", "Dressing table with shelves by the mirror", [120, 42], WHITE, "#b58d62"),
  preset("steel", "Steel-framed dressing table", [110, 45], "#a87b4f", "#26221f", { main: "oak" }),
];

const NAME_HINTS: Array<[RegExp, DressingTableDesign]> = [
  [/hollywood/i, "hollywood"],
  [/french|louis|cabriole/i, "french"],
  [/deco\b/i, "deco"],
  [/kidney/i, "kidney"],
  [/(flip|lift)[- ]?(up|top)/i, "liftUp"],
  [/floating|wall[- ]?(hung|mounted)/i, "floating"],
  [/scandi/i, "scandi"],
  [/industrial|(steel|metal)[- ]?frame/i, "steel"],
];
/** The design a shop's name for a table points to, or the classic one. */
export const guessTableDesign = (name: string): DressingTableDesign => NAME_HINTS.find(([re]) => re.test(name))?.[1] ?? "classic";
