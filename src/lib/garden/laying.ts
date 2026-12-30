import type { AreaEdge, BedEdge, FloorMaterialId, Laying, LayPattern, LayFinish } from "../types";
import { herringbonePlanks, mulberry32 } from "../materials/patterns";
import type { Pt } from "../geometry/shape";

/**
 * How paving and decking are laid: the size of each slab, block or board, the
 * gaps between them, the pattern and its direction. Pure geometry: the texture
 * draws these units at their real size, and quantities are counted from them.
 */

export type LayKind = "paving" | "deck";

interface LayDef {
  kind: LayKind;
  /** Usual slab length and width, or board length and width, cm. */
  size: [number, number];
  thicknessCm: number;
  joint: number;
  jointColor: string;
  pattern: LayPattern;
  finish: LayFinish;
  /** Colours it's commonly sold in. */
  colors: Array<[name: string, hex: string]>;
  /** Sizes it's commonly sold in. */
  sizes: Array<[number, number]>;
  /** How much one unit differs from the next, 0..1. */
  vary: number;
}

const SLABS: Array<[number, number]> = [[60, 60], [90, 60], [120, 60], [120, 120]];
const BOARDS: Array<[number, number]> = [[360, 12], [360, 14.5], [240, 12], [240, 9]];
const BLOCKS: Array<[number, number]> = [[20, 10], [21, 5], [24, 16]];

export const LAID: Partial<Record<FloorMaterialId, LayDef>> = {
  "porcelain-paving": { kind: "paving", size: [90, 60], thicknessCm: 2, joint: 0.5, jointColor: "#6f6d69", pattern: "staggered", finish: "smooth", colors: [["Silver", "#b7b5b0"], ["Ivory", "#d9d2c3"], ["Sand", "#c7b08f"], ["Charcoal", "#55575a"], ["Black", "#333537"]], sizes: SLABS, vary: 0.3 },
  "sandstone-paving": { kind: "paving", size: [60, 60], thicknessCm: 2.2, joint: 1.1, jointColor: "#857a65", pattern: "mixed", finish: "riven", colors: [["Buff", "#c2ab87"], ["Mint", "#cfc7ae"], ["Autumn", "#a98568"], ["Raj green", "#8f8d74"], ["Kandla grey", "#93969a"]], sizes: SLABS, vary: 1 },
  "limestone-paving": { kind: "paving", size: [90, 60], thicknessCm: 2.2, joint: 0.8, jointColor: "#6d6f6e", pattern: "staggered", finish: "smooth", colors: [["Blue-grey", "#7f878b"], ["Cream", "#d8cfba"], ["Black", "#3d4144"], ["Tan", "#bda787"]], sizes: SLABS, vary: 0.55 },
  "travertine-paving": { kind: "paving", size: [60, 40], thicknessCm: 3, joint: 0.5, jointColor: "#b9a98c", pattern: "mixed", finish: "textured", colors: [["Classic", "#d6c3a0"], ["Ivory", "#e2d8c3"], ["Walnut", "#b0906c"], ["Silver", "#b5afa4"]], sizes: [[60, 40], [60, 60], [90, 60], [40, 40]], vary: 0.7 },
  "slate-paving": { kind: "paving", size: [90, 60], thicknessCm: 2, joint: 0.9, jointColor: "#3f4245", pattern: "staggered", finish: "riven", colors: [["Blue-black", "#5c646a"], ["Black", "#3b3f43"], ["Rust", "#7c6350"], ["Green", "#66716a"]], sizes: SLABS, vary: 0.8 },
  "natural-stone-paving": { kind: "paving", size: [70, 60], thicknessCm: 4, joint: 2, jointColor: "#8b8374", pattern: "random", finish: "riven", colors: [["York stone", "#ae9b79"], ["Grey", "#8f908d"], ["Purbeck", "#b4a98f"], ["Ironstone", "#96704c"]], sizes: [[45, 40], [70, 60], [100, 90]], vary: 1 },
  "block-paving": { kind: "paving", size: [20, 10], thicknessCm: 5, joint: 0.3, jointColor: "#453c35", pattern: "staggered", finish: "textured", colors: [["Brindle", "#8f6a58"], ["Red", "#a1573f"], ["Buff", "#b99b72"], ["Charcoal", "#55534f"], ["Silver", "#a19f9a"]], sizes: BLOCKS, vary: 0.8 },
  "brick-paving": { kind: "paving", size: [21, 5], thicknessCm: 6.5, joint: 0.5, jointColor: "#5d5146", pattern: "herringbone", finish: "textured", colors: [["Red", "#a4553c"], ["Antique", "#8b5a48"], ["Buff", "#b98f63"], ["Dutch grey", "#6e6761"]], sizes: [[21, 5], [21.5, 10.25], [20, 5], [25, 5]], vary: 1 },
  "brushed-concrete": { kind: "paving", size: [200, 200], thicknessCm: 10, joint: 1, jointColor: "#696661", pattern: "straight", finish: "textured", colors: [["Grey", "#aeaba4"], ["Pale", "#cfccc4"], ["Dark", "#6e6d6a"]], sizes: [[100, 100], [200, 200], [300, 300]], vary: 0.4 },
  pavement: { kind: "paving", size: [60, 60], thicknessCm: 5, joint: 0.9, jointColor: "#605d56", pattern: "staggered", finish: "textured", colors: [["Grey", "#a8a59e"], ["Buff", "#c0b08f"], ["Charcoal", "#5f5f5e"], ["Red", "#9c6856"]], sizes: [[45, 45], [60, 60], [60, 90]], vary: 0.6 },
  "deck-softwood": { kind: "deck", size: [360, 12], thicknessCm: 2.8, joint: 0.6, jointColor: "#17120e", pattern: "staggered", finish: "grooved", colors: [["Natural", "#a5794f"], ["Green-treated", "#8f8558"], ["Dark brown", "#6a4a34"], ["Silver grey", "#9a958c"]], sizes: BOARDS, vary: 1 },
  "deck-oak": { kind: "deck", size: [240, 14], thicknessCm: 2.5, joint: 0.6, jointColor: "#17120e", pattern: "staggered", finish: "smooth", colors: [["Oak", "#b48a5a"], ["Light oak", "#c9a877"], ["Silvered", "#a8a196"]], sizes: BOARDS, vary: 0.9 },
  "deck-teak": { kind: "deck", size: [240, 12], thicknessCm: 2.5, joint: 0.5, jointColor: "#17120e", pattern: "staggered", finish: "oiled", colors: [["Teak", "#a06f3f"], ["Honey", "#b98549"], ["Silvered", "#a39d92"]], sizes: BOARDS, vary: 0.8 },
  "deck-cedar": { kind: "deck", size: [360, 14], thicknessCm: 2.8, joint: 0.6, jointColor: "#17120e", pattern: "staggered", finish: "smooth", colors: [["Cedar", "#ab6c48"], ["Pale cedar", "#c08c63"], ["Silvered", "#a29b91"]], sizes: BOARDS, vary: 1 },
  "deck-composite": { kind: "deck", size: [360, 14.5], thicknessCm: 2.4, joint: 0.5, jointColor: "#121110", pattern: "staggered", finish: "grooved", colors: [["Stone grey", "#6f6a66"], ["Light grey", "#a5a29c"], ["Oak", "#a98359"], ["Walnut", "#6d4f3b"]], sizes: BOARDS, vary: 0.35 },
  "deck-composite-dark": { kind: "deck", size: [360, 14.5], thicknessCm: 2.4, joint: 0.5, jointColor: "#0b0b0b", pattern: "staggered", finish: "smooth", colors: [["Charcoal", "#3c3b3b"], ["Black", "#29292a"], ["Espresso", "#463730"]], sizes: BOARDS, vary: 0.35 },
};

export const isLaid = (id: FloorMaterialId) => !!LAID[id];
export const isDeck = (id: FloorMaterialId) => LAID[id]?.kind === "deck";

export const PATTERNS: Array<{ id: LayPattern; name: string; for: LayKind[] }> = [
  { id: "straight", name: "Straight grid", for: ["paving", "deck"] },
  { id: "staggered", name: "Staggered", for: ["paving", "deck"] },
  { id: "herringbone", name: "Herringbone", for: ["paving", "deck"] },
  { id: "mixed", name: "Mixed sizes", for: ["paving"] },
  { id: "random", name: "Random stone", for: ["paving"] },
];
export const FINISHES: Array<{ id: LayFinish; name: string; for: LayKind[]; roughness: number; bump: number }> = [
  { id: "polished", name: "Polished", for: ["paving"], roughness: 0.22, bump: 0.3 },
  { id: "smooth", name: "Smooth", for: ["paving", "deck"], roughness: 0.6, bump: 0.8 },
  { id: "textured", name: "Textured", for: ["paving"], roughness: 0.85, bump: 1.6 },
  { id: "riven", name: "Rough split stone", for: ["paving"], roughness: 0.92, bump: 3 },
  { id: "grooved", name: "Grooved", for: ["deck"], roughness: 0.8, bump: 1.8 },
  { id: "oiled", name: "Oiled", for: ["deck"], roughness: 0.45, bump: 0.9 },
];
export const finishDef = (id: LayFinish) => FINISHES.find((f) => f.id === id) ?? FINISHES[1];

export const EDGES: Array<{ id: AreaEdge; name: string; for: LayKind[] }> = [
  { id: "plain", name: "Plain cut edge", for: ["paving", "deck"] },
  { id: "bullnose", name: "Rounded nosing", for: ["paving", "deck"] },
  { id: "border", name: "Contrasting border", for: ["paving", "deck"] },
];

export const LAY_LIMITS = {
  paving: { long: { min: 5, max: 300 }, wide: { min: 5, max: 300 }, joint: { min: 0, max: 5 } },
  deck: { long: { min: 60, max: 600 }, wide: { min: 5, max: 40 }, joint: { min: 0.2, max: 3 } },
} as const;

/** Everything about how a material is laid, with what hasn't been chosen filled in as it usually comes. Null for grass, gravel and the like. */
export function layingOf(id: FloorMaterialId, l: Laying = {}) {
  const d = LAID[id];
  if (!d) return null;
  return {
    kind: d.kind,
    vary: d.vary,
    thicknessCm: l.thicknessCm ?? d.thicknessCm,
    longCm: l.longCm ?? d.size[0],
    wideCm: l.wideCm ?? d.size[1],
    jointCm: l.jointCm ?? d.joint,
    jointColor: l.jointColor ?? d.jointColor,
    pattern: l.pattern ?? d.pattern,
    finish: l.finish ?? d.finish,
    color: l.color ?? d.colors[0][1],
    turnDeg: l.turnDeg ?? 0,
  };
}
export type LaidAs = NonNullable<ReturnType<typeof layingOf>>;

/** A border's colour: the one chosen, or a darker shade of what it goes round. */
export function borderColorOf(color: string, chosen?: string): string {
  return chosen ?? "#" + [1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * 0.6).toString(16).padStart(2, "0")).join("");
}

/** Has anything about how it's drawn been changed from the usual? */
export const isCustomLaid = (l?: Laying) => !!l && (["color", "longCm", "wideCm", "jointCm", "jointColor", "pattern", "finish", "turnDeg"] as const).some((k) => l[k] !== undefined);

/** Colours grass, gravel and other loose ground comes in; the first is as it's drawn. */
export const LOOSE_COLORS: Partial<Record<FloorMaterialId, Array<[name: string, hex: string]>>> = {
  gravel: [["Golden", "#b9a88a"], ["Grey", "#9a9b9b"], ["White", "#dcd9d0"], ["Slate blue", "#6d7780"], ["Pink", "#bb9a8b"]],
  "decorative-stone": [["Mixed cream", "#c9c3b6"], ["White", "#e4e2dc"], ["Grey", "#93969a"], ["Black", "#46494c"], ["Terracotta", "#b9775a"]],
  "resin-gravel": [["Golden", "#b79c74"], ["Silver", "#a5a5a2"], ["Red", "#a06b57"], ["Charcoal", "#5d5e60"]],
  bark: [["Natural", "#6f4c34"], ["Dark", "#4c3527"], ["Red", "#87492f"]],
  soil: [["Brown", "#5a4636"], ["Dark compost", "#3b2e25"], ["Clay", "#80604a"]],
  lawn: [["Fresh", "#6f8f45"], ["Deep green", "#4f7335"], ["Dry summer", "#a39b58"]],
  meadow: [["Fresh", "#7f9450"], ["Deep green", "#5f7a3d"], ["Late summer", "#ab9c5c"]],
  "artificial-grass": [["Natural", "#6c9440"], ["Dark", "#456b2f"], ["Bright", "#79ab43"]],
};

/** Edging for beds, and for lawns and gravel that need holding in. */
export const EDGINGS: Array<{ id: BedEdge; name: string; widthCm: number; color: string }> = [
  { id: "none", name: "No edging", widthCm: 0, color: "#8a6a4a" },
  { id: "timber", name: "Timber boards", widthCm: 3, color: "#8a6a4a" },
  { id: "sleepers", name: "Sleepers", widthCm: 10, color: "#6a4d36" },
  { id: "brick", name: "Brick", widthCm: 10, color: "#a4553c" },
  { id: "stone", name: "Stone", widthCm: 12, color: "#b3a78f" },
  { id: "steel", name: "Steel", widthCm: 0.8, color: "#6b4a38" },
];
export const edgingDef = (id: BedEdge) => EDGINGS.find((e) => e.id === id) ?? EDGINGS[1];

/** One slab or board: its corners (joint not taken off), cm. It may run past the edge of the repeat, and comes in again at the other side. */
export interface LayUnit {
  pts: Pt[];
  /** Its grain runs down (z) rather than across (x). */
  upright?: boolean;
}
export interface LayTile {
  /** What repeats, cm. */
  wCm: number;
  dCm: number;
  units: LayUnit[];
}

const rect = (x: number, z: number, w: number, d: number): Pt[] => [{ x, z }, { x: x + w, z }, { x: x + w, z: z + d }, { x, z: z + d }];
/** 180 x 180 cm in units of a sixth: x, z, w, d. As packs of mixed slabs are laid. */
const MIXED = [[0, 0, 3, 2], [3, 0, 2, 2], [5, 0, 1, 2], [0, 2, 2, 2], [2, 2, 1, 1], [2, 3, 1, 1], [3, 2, 3, 2], [0, 4, 1, 2], [1, 4, 3, 2], [4, 4, 2, 1], [4, 5, 2, 1]];

/** A piece of the pattern that repeats without a seam: about 2.4 m of paving, or 1.8 m across the boards of a deck. */
export function layTile(l: Pick<LaidAs, "kind" | "pattern" | "longCm" | "wideCm">): LayTile {
  const span = l.kind === "deck" ? 180 : 240;
  const { longCm: L, wideCm: W } = l;
  const across = Math.max(2, Math.min(48, Math.round(span / L)));
  const rows = Math.max(2, Math.min(60, 2 * Math.round(span / W / 2)));
  if (l.pattern === "mixed") {
    // the smaller side is two parts of six
    const u = Math.max(5, Math.min(L, W) / 2);
    const n = Math.max(2, Math.round(span / (6 * u)));
    const units = Array.from({ length: n * n }, (_, i) => MIXED.map(([x, z, w, d]) => ({ pts: rect(((i % n) * 6 + x) * u, (Math.floor(i / n) * 6 + z) * u, w * u, d * u) }))).flat();
    return { wCm: 6 * u * n, dCm: 6 * u * n, units };
  }
  if (l.pattern === "random") return crazy(Math.sqrt(L * W), span);
  if (l.pattern === "herringbone") {
    // only closes up when the length is a whole number of widths
    const w = Math.min(L, W);
    const long = Math.max(2, Math.round(Math.min(Math.max(L, W), span / 2) / w)) * w;
    const n = Math.max(1, Math.round(span / (2 * long)));
    const one = herringbonePlanks(long, w);
    const units = Array.from({ length: n * n }, (_, i) => one.map((p) => ({ pts: rect(p.x + (i % n) * 2 * long, p.y + Math.floor(i / n) * 2 * long, p.w, p.h), upright: p.h > p.w }))).flat();
    return { wCm: 2 * long * n, dCm: 2 * long * n, units };
  }
  const stagger = l.pattern === "staggered";
  const units: LayUnit[] = [];
  for (let r = 0; r < rows; r++) {
    // boards end at joists, never two rows alike; slabs and bricks step by half
    const shift = !stagger ? 0 : l.kind === "deck" ? ((r * 5) % 8) / 8 : (r % 2) / 2;
    for (let c = 0; c < across; c++) units.push({ pts: rect((c + shift) * L, r * W, L, W) });
  }
  return { wCm: across * L, dCm: rows * W, units };
}

/** Irregular stones that fit together: each point's share of the ground, on a repeat. */
function crazy(size: number, span: number): LayTile {
  const n = Math.max(5, Math.min(12, Math.round(span / size)));
  const P = n * size;
  const rand = mulberry32(61);
  const seeds = Array.from({ length: n * n }, (_, i) => ({ x: ((i % n) + 0.5 + (rand() - 0.5) * 0.85) * size, z: (Math.floor(i / n) + 0.5 + (rand() - 0.5) * 0.85) * size }));
  const units = seeds.map((s) => {
    let cell = rect(s.x - 2 * size, s.z - 2 * size, 4 * size, 4 * size);
    for (const o of seeds)
      for (const dx of [-P, 0, P])
        for (const dz of [-P, 0, P]) {
          const q = { x: o.x + dx, z: o.z + dz };
          const [nx, nz] = [q.x - s.x, q.z - s.z];
          if ((!nx && !nz) || Math.hypot(nx, nz) > 4 * size) continue;
          const k = ((q.x + s.x) * nx + (q.z + s.z) * nz) / 2;
          cell = clip(cell, nx, nz, k);
        }
    return { pts: cell };
  });
  return { wCm: P, dCm: P, units };
}

/** The part of a convex shape where nx·x + nz·z <= k. */
function clip(pts: Pt[], nx: number, nz: number, k: number): Pt[] {
  const out: Pt[] = [];
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const [da, db] = [nx * a.x + nz * a.z - k, nx * b.x + nz * b.z - k];
    if (da <= 0) out.push(a);
    if (da < 0 !== db < 0 && da !== db) out.push({ x: a.x + ((b.x - a.x) * da) / (da - db), z: a.z + ((b.z - a.z) * da) / (da - db) });
  });
  return out;
}
