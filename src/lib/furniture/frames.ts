import type { FrameDesign, FurniturePlacement, ProceduralParams, SurfaceFinishId } from "../types";

/**
 * Frames round mirrors, pictures and photos: the designs, how thick and deep
 * each is, and the shape of its moulding. The same shape draws the 3D frame
 * (viewport/furniture/frame) and the little pictures in the panel.
 */

/** Height of a moulding, 0 (the wall) to 1 (its front). `u` runs from the outside edge (0) to the glass (1), `s` along the frame from the nearest corner in cm. */
interface At {
  u: number;
  s: number;
  /** Frame thickness, cm. */
  f: number;
  /** Length of one repeat of the pattern, cm, stretched a little so that a whole number fit. */
  repeat: number;
  /** Does this run end in square corners? */
  corners: boolean;
}

export interface FrameDef {
  id: FrameDesign;
  label: string;
  /** Usual thickness: a share of the shorter side, and the most it comes to, cm. */
  share: number;
  most: number;
  /** Usual depth from the wall, cm. */
  deep: number;
  height: (at: At) => number;
  /** Where across the frame the shape is measured. */
  steps: (f: number) => number[];
  /** Patterned along its length: one repeat in cm, and how many places it is measured in each. */
  pattern?: { repeat: (f: number) => number; each: number };
  /** How far the outside edge is cut in, as a share of the thickness. */
  edge?: (at: At) => number;
  /** A row of beads: how far across, and their radius as a share of the thickness. */
  beads?: { u: number; r: number };
  only?: "mirror" | "picture";
}

const even = (n: number) => () => Array.from({ length: n + 1 }, (_, i) => i / n);
const dome = (x: number) => Math.sqrt(Math.max(0, 1 - x * x));
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const near = (x: number, wide: number) => Math.exp(-((x / wide) ** 2));

/** Two points this close make a step rather than a slope. */
const STEP = 0.0005;
const flatSteps = (f: number) => {
  const e = Math.min(0.2, 0.16 / f);
  return [0, e * 0.35, e, 1 - e, 1 - e * 0.35, 1];
};
/** Flat across, with the sharp edges taken off. */
const eased = (u: number, f: number) => {
  const e = Math.min(0.2, 0.16 / f);
  const to = Math.min(u, 1 - u) / e;
  return to >= 1 ? 1 : 0.94 + 0.06 * dome(1 - to);
};
const gallery = (u: number) => {
  if (u < 0.16) return 0.8 + 0.2 * dome((u - 0.08) / 0.08);
  if (u < 0.22) return 0.74;
  if (u < 0.6) return 0.74 - 0.36 * Math.sin((Math.PI / 2) * ((u - 0.22) / 0.38));
  if (u < 0.66) return 0.32;
  if (u < 0.86) return 0.36 + 0.2 * dome((u - 0.76) / 0.1);
  return 0.36 - 0.1 * ((u - 0.86) / 0.14);
};
const wobble = (s: number, u: number) => Math.sin(s * 0.9 + u * 2) * 0.4 + Math.sin(s * 0.31 + 1.7 + u * 5) * 0.35 + Math.sin(u * 23 + s * 0.13) * 0.25;

/** Carved leaves: scrolls along each side, and a shell in every corner. */
function carving({ u, s, f, repeat, corners }: At) {
  const p = s / repeat;
  const v = (p - Math.floor(p)) * 2 - 1;
  const mid = u - 0.4;
  const spread = 0.3 * dome(v) + 0.03;
  const leaf = clamp(1 - Math.abs(mid) / spread);
  const veins = 0.72 + 0.28 * Math.cos((v * 5 - Math.abs(mid) * 16) * Math.PI);
  let h = 0.36 + 0.4 * Math.sqrt(leaf) * veins + 0.24 * near(v, 0.16) * near(mid, 0.12);
  h = Math.max(h, 0.3 + 0.3 * dome((u - 0.9) / 0.09), u < 0.12 ? 0.5 + 0.2 * dome((u - 0.06) / 0.06) : 0);
  if (corners) {
    // measured from the corner of the glass, a fan opening outwards
    const x = (s - f) / f;
    const y = u - 1;
    const r = Math.hypot(x, y);
    const fan = 1 - smooth(1.05, 1.3, r);
    const ribs = Math.abs(Math.cos(Math.atan2(y, x) * 9));
    h = h * (1 - fan) + fan * (0.42 + (0.32 + 0.26 * ribs) * smooth(0.05, 0.9, r) * (1 - 0.35 * smooth(0.95, 1.25, r)));
  }
  return h;
}

export const FRAMES: FrameDef[] = [
  { id: "plain", label: "Plain", share: 0.06, most: 4, deep: 3, height: ({ u, f }) => eased(u, f), steps: flatSteps },
  { id: "rounded", label: "Rounded", share: 0.055, most: 4, deep: 3.5, height: ({ u }) => 0.35 + 0.65 * dome(2 * u - 1), steps: () => Array.from({ length: 17 }, (_, i) => (1 - Math.cos((Math.PI * i) / 16)) / 2) },
  { id: "bevelled", label: "Bevelled", share: 0.09, most: 8, deep: 4, height: ({ u }) => (u < 0.18 ? 1 : u < 0.9 ? 1 - 0.62 * ((u - 0.18) / 0.72) : 0.38), steps: () => [0, 0.18, 0.9, 1] },
  { id: "scooped", label: "Scooped", share: 0.09, most: 8, deep: 4.5, height: ({ u }) => (u < 0.1 ? 1 : u < 0.82 ? 1 - 0.68 * Math.sin((Math.PI / 2) * ((u - 0.1) / 0.72)) : 0.32 + 0.16 * dome((u - 0.91) / 0.09)), steps: () => [0, 0.1, 0.16, 0.24, 0.32, 0.42, 0.52, 0.64, 0.74, 0.82, 0.835, 0.87, 0.91, 0.95, 0.985, 1] },
  { id: "stepped", label: "Stepped", share: 0.08, most: 7, deep: 4, height: ({ u }) => (u < 0.36 ? 1 : u < 0.7 ? 0.7 : 0.42), steps: () => [0, 0.36 - STEP, 0.36, 0.7 - STEP, 0.7, 1] },
  { id: "gallery", label: "Gallery", share: 0.11, most: 10, deep: 5, height: ({ u }) => gallery(u), steps: () => [0, 0.02, 0.05, 0.08, 0.11, 0.14, 0.16 - STEP, 0.16, 0.22, 0.28, 0.35, 0.42, 0.5, 0.6 - STEP, 0.6, 0.66, 0.675, 0.7, 0.73, 0.76, 0.79, 0.82, 0.845, 0.86, 1] },
  { id: "reeded", label: "Reeded", share: 0.075, most: 7, deep: 3.5, height: ({ u, f }) => { const n = Math.max(3, Math.min(9, Math.round(f / 0.9))); return 0.6 + 0.4 * dome(2 * ((u * n) % 1) - 1) * (u < 1 ? 1 : 0); }, steps: (f) => { const n = Math.max(3, Math.min(9, Math.round(f / 0.9))); return even(n * 8)(); } },
  { id: "beaded", label: "Beaded", share: 0.085, most: 7, deep: 4, height: ({ u }) => (u < 0.42 ? 0.72 + 0.28 * dome((u - 0.21) / 0.21) : u < 0.86 ? 0.45 : 0.62), steps: () => [0, 0.02, 0.06, 0.12, 0.21, 0.3, 0.36, 0.4, 0.42, 0.42 + STEP, 0.86 - STEP, 0.86, 1], beads: { u: 0.64, r: 0.19 } },
  { id: "rope", label: "Rope", share: 0.055, most: 5, deep: 4, height: ({ u, s, repeat }) => { const d = dome(2 * u - 1); return 0.3 + 0.7 * d * (0.7 + 0.3 * Math.abs(Math.sin(Math.PI * (s / repeat + (u - 0.5) * 1.3)))); }, steps: () => Array.from({ length: 15 }, (_, i) => (1 - Math.cos((Math.PI * i) / 14)) / 2), pattern: { repeat: (f) => f * 0.62, each: 8 } },
  { id: "ornate", label: "Ornate", share: 0.14, most: 14, deep: 6, height: carving, steps: even(26), pattern: { repeat: (f) => f * 1.5, each: 26 }, edge: ({ s, repeat }) => 0.07 * (1 - Math.abs(Math.cos((Math.PI * s) / repeat))) },
  { id: "scalloped", label: "Scalloped", share: 0.11, most: 9, deep: 3.5, height: ({ u }) => 0.5 + 0.5 * dome(1.6 * u - 0.6), steps: () => [0, 0.02, 0.06, 0.12, 0.2, 0.3, 0.42, 0.55, 0.7, 0.85, 1], pattern: { repeat: (f) => Math.max(3, f * 1.5), each: 14 }, edge: ({ s, repeat }) => 0.5 * (1 - Math.abs(Math.cos((Math.PI * s) / repeat)) ** 0.7) },
  { id: "bamboo", label: "Bamboo", share: 0.045, most: 3.5, deep: 3.5, height: ({ u, s, repeat }) => { const at = Math.abs(((s / repeat) % 1) - 0.5) * repeat; return 0.3 + dome(2 * u - 1) * (0.56 + 0.14 * near(at, 0.4) + 0.04 * near(at - 1, 0.9)); }, steps: () => Array.from({ length: 13 }, (_, i) => (1 - Math.cos((Math.PI * i) / 12)) / 2), pattern: { repeat: () => 15, each: 40 } },
  { id: "rustic", label: "Rustic", share: 0.11, most: 9, deep: 4, height: ({ u, s, f }) => eased(u, f) * (0.9 + 0.1 * wobble(s, u)), steps: (f) => [...flatSteps(f).slice(0, 3), 0.16, 0.28, 0.4, 0.52, 0.64, 0.76, 0.86, ...flatSteps(f).slice(3)].sort((a, b) => a - b), pattern: { repeat: () => 8, each: 6 }, edge: ({ s, corners }) => 0.05 * (1 + Math.sin(s * 0.7) * Math.cos(s * 0.23 + 1)) * (corners ? smooth(0, 4, s) : 1) },
  { id: "sculptural", label: "Sculptural", share: 0.12, most: 12, deep: 6, height: ({ u, s, repeat }) => { const d = dome(2 * u - 1); return 0.2 + d * (0.56 + 0.24 * Math.cos((2 * Math.PI * s) / repeat + (u - 0.5) * 2.4)); }, steps: () => Array.from({ length: 17 }, (_, i) => (1 - Math.cos((Math.PI * i) / 16)) / 2), pattern: { repeat: (f) => f * 2.6, each: 22 }, edge: ({ s, repeat }) => 0.16 * (1 - Math.cos((2 * Math.PI * s) / repeat)) },
  { id: "panes", label: "Window panes", share: 0.05, most: 4, deep: 3, height: ({ u, f }) => eased(u, f), steps: flatSteps, only: "mirror" },
  { id: "sunburst", label: "Sunburst", share: 0.22, most: 40, deep: 3, height: ({ u }) => 0.35 + 0.65 * dome(2 * u - 1), steps: even(10), only: "mirror" },
  { id: "floating", label: "Floating", share: 0.025, most: 2, deep: 5, height: () => 1, steps: () => [0, 1], only: "picture" },
];

export const frameDef = (id: FrameDesign | undefined) => FRAMES.find((d) => d.id === id) ?? FRAMES[0];
export const framesFor = (f: Pick<FurniturePlacement, "category">) => FRAMES.filter((d) => !d.only || (d.only === "mirror") === (f.category === "mirror"));

type Input = Pick<FurniturePlacement, "category" | "params" | "widthCm" | "heightCm" | "depthCm">;

export const isPhotoFrame = (f: Pick<FurniturePlacement, "category" | "params">) => f.category === "decoration" && f.params.decor === "photoFrame";
export const hasFrame = (f: Pick<FurniturePlacement, "category" | "params">) => f.category === "mirror" || f.category === "wallArt" || isPhotoFrame(f);
/** A canvas has bare edges unless it floats inside a frame. */
export const isBareCanvas = (f: Pick<FurniturePlacement, "category" | "params">) => f.category === "wallArt" && f.params.artFrame === "canvas" && f.params.frameDesign !== "floating";

/** The thickest a frame can be and still leave something to look at. */
export const mostFrameCm = (f: Input) => Math.round(Math.min(f.widthCm, f.heightCm) * (f.params.frameDesign === "sunburst" ? 0.38 : 0.35) * 10) / 10;

/** Thickness of the frame seen from the front, cm. */
export function frameCm(f: Input): number {
  if (isBareCanvas(f)) return 0;
  const p = f.params;
  const small = Math.min(f.widthCm, f.heightCm);
  const most = mostFrameCm(f);
  if (p.frameCm !== undefined) return Math.min(p.frameCm, most);
  const size = p.frameWidth ?? "standard";
  if (size === "none") return 0;
  if (p.frameDesign && p.frameDesign !== "plain") {
    const d = frameDef(p.frameDesign);
    return Math.min(most, Math.min(small * d.share, d.most) * { slim: 0.6, standard: 1, wide: 1.6 }[size]);
  }
  // as they were before frames had designs
  if (f.category === "mirror") {
    if (size === "slim") return Math.min(1.5, small * 0.04);
    if (size === "wide") return Math.min(9, small * 0.14);
    return p.shape === "round" || p.shape === "oval" ? Math.min(3, most) : Math.min(4, f.widthCm * 0.06);
  }
  const by = { slim: 0.5, standard: 1, wide: 2.6 }[size];
  if (isPhotoFrame(f)) return Math.min(most, by * Math.min(1.6, f.widthCm * 0.1));
  return Math.min(most, by * (p.artFrame === "box" ? Math.min(3.5, small * 0.08) : Math.min(2.2, small * 0.06)));
}

/** Pieces that lean or stand say how deep the frame is themselves; on a wall it is the depth of the piece. */
const ownDepth = (f: Pick<FurniturePlacement, "category" | "params">) => isPhotoFrame(f) || f.params.mount === "leaning";
export function frameDepthCm(f: Input): number {
  if (isPhotoFrame(f)) return Math.min(f.params.frameDepthCm ?? 1.6, f.depthCm * 0.6);
  if (f.params.mount === "leaning") return Math.min(f.params.frameDepthCm ?? 3, Math.max(1, f.depthCm - 2));
  return Math.max(f.category === "mirror" ? 1 : 1.5, f.depthCm);
}
/** What to change to make a frame this deep. On a wall its back stays where it is, so it grows into the room and not into the wall. */
export function setFrameDepth(f: Input & Pick<FurniturePlacement, "rotationDeg" | "xCm" | "zCm">, cm: number): { params: Partial<ProceduralParams>; extra: Partial<FurniturePlacement> } {
  if (ownDepth(f)) return { params: { frameDepthCm: cm }, extra: {} };
  const out = (cm - f.depthCm) / 2;
  const turn = (f.rotationDeg * Math.PI) / 180;
  const at = (v: number) => Math.round(v * 100) / 100;
  return { params: {}, extra: { depthCm: cm, xCm: at(f.xCm - Math.sin(turn) * out), zCm: at(f.zCm + Math.cos(turn) * out) } };
}

/** What changes when a frame design is picked. The thickness goes back to what suits the design. */
export function setFrameDesign(f: Parameters<typeof setFrameDepth>[0], design: FrameDesign | "box" | "canvas") {
  const id = design === "box" || design === "canvas" ? undefined : design;
  const deep = design === "box" || design === "canvas" ? 4 : isPhotoFrame(f) ? Math.min(2.4, frameDef(id).deep * 0.5) : frameDef(id).deep;
  const depth = setFrameDepth(f, deep);
  return {
    params: {
      frameDesign: id === "plain" ? undefined : id,
      frameCm: undefined,
      ...(f.params.frameWidth === "none" ? { frameWidth: undefined } : {}),
      ...(f.category === "wallArt" ? { artFrame: design === "canvas" || design === "floating" ? ("canvas" as const) : design === "box" ? ("box" as const) : ("thin" as const) } : {}),
      // rays only make sense round a circle
      ...(design === "sunburst" ? { shape: "round" as const } : {}),
      ...depth.params,
    },
    extra: depth.extra,
  };
}

/** Which of the choices above a piece has now. */
export const frameChoice = (f: Pick<FurniturePlacement, "category" | "params">): FrameDesign | "box" | "canvas" =>
  isBareCanvas(f) ? "canvas" : f.params.frameDesign ?? (f.category === "wallArt" && f.params.artFrame === "box" ? "box" : "plain");

/** How wide the card border round a picture is, cm (0 for none). */
export function mountCm(f: Input): number {
  if (f.category === "mirror" || (f.category === "wallArt" && (f.params.artFrame === "canvas" || !f.params.artMount)) || f.params.artMount === false) return 0;
  const side = frameCm(f) + borderCm(f);
  const room = 0.3 * Math.min(f.widthCm - 2 * side, f.heightCm - 2 * side);
  const usual = isPhotoFrame(f) ? Math.min(1.6, f.widthCm * 0.08) : Math.max(3, Math.round(Math.min(f.widthCm, f.heightCm) * 0.14));
  return Math.max(0, Math.min(f.params.mountCm ?? usual, room));
}

/** Materials frames are sold in: one tap sets the colour and the finish. */
export const FRAME_MATERIALS: Array<{ label: string; color: string; finish: SurfaceFinishId }> = [
  { label: "Natural oak", color: "#c9a77c", finish: "oak" },
  { label: "Dark walnut", color: "#7a5238", finish: "walnut" },
  { label: "Black", color: "#1f1d1b", finish: "plain" },
  { label: "White", color: "#f4f1ea", finish: "plain" },
  { label: "Brushed brass", color: "#b8934f", finish: "brass" },
  { label: "Gold", color: "#d9b25a", finish: "gold" },
  { label: "Silver", color: "#c9ccce", finish: "steel" },
  { label: "Chrome", color: "#dcdcdc", finish: "chrome" },
  { label: "Black metal", color: "#262422", finish: "blackMetal" },
  { label: "Bronze", color: "#5b4632", finish: "bronze" },
  { label: "Copper", color: "#b8714c", finish: "copper" },
  { label: "Reclaimed wood", color: "#94714f", finish: "reclaimed" },
];

/** How far a frame's corners are rounded, cm. A picture is square, so its frame rounds only outside it. */
export function cornerCm(f: Input): number {
  const want = f.params.cornerCm ?? 0;
  return Math.max(0, Math.min(want, mostCornerCm(f)));
}
export const mostCornerCm = (f: Input) => Math.round((f.category === "mirror" ? Math.min(f.widthCm, f.heightCm) * 0.45 : frameCm(f)) * 10) / 10;
/** Can this frame's sides meet other than in a mitre? */
export const hasJoints = (f: Input) => frameCm(f) > 0 && cornerCm(f) === 0 && (f.category !== "mirror" || (f.params.shape ?? "rect") === "rect") && f.params.frameDesign !== "sunburst" && f.params.frameDesign !== "floating";

/** Width of the thin border inside a frame, cm. */
export const borderCm = (f: Input) => (f.params.innerBorder && f.category !== "mirror" && f.params.artFrame !== "canvas" ? Math.min(0.9, Math.min(f.widthCm, f.heightCm) * 0.03) : 0);

/** A new size about the same middle. */
export function resizeAbout(f: Pick<FurniturePlacement, "heightCm" | "elevationCm">, widthCm: number, heightCm: number, hung = true) {
  const r = (v: number) => Math.round(v * 10) / 10;
  return { widthCm: r(widthCm), heightCm: r(heightCm), ...(hung ? { elevationCm: Math.max(0, r(f.elevationCm + (f.heightCm - heightCm) / 2)) } : {}) };
}
/** Upright, on its side or square, about as large as now. */
export const shapeOf = (f: Pick<FurniturePlacement, "widthCm" | "heightCm">) => (Math.abs(f.widthCm - f.heightCm) < 0.5 ? "square" : f.widthCm > f.heightCm ? "landscape" : "portrait");
export function turnTo(f: Pick<FurniturePlacement, "widthCm" | "heightCm">, to: ReturnType<typeof shapeOf>): [number, number] {
  const area = f.widthCm * f.heightCm;
  if (to === "square") return [Math.sqrt(area), Math.sqrt(area)];
  const now = Math.max(f.widthCm, f.heightCm) / Math.min(f.widthCm, f.heightCm);
  const long = now < 1.02 ? Math.sqrt(area * 1.25) : Math.max(f.widthCm, f.heightCm);
  return to === "portrait" ? [area / long, long] : [long, area / long];
}
/** The size that shows a whole picture of this shape (width over height), covering about as much wall as now. */
export function sizeForPicture(f: Input, aspect: number): [number, number] {
  const rim = 2 * (frameCm(f) + borderCm(f) + mountCm(f) + (f.params.frameDesign === "floating" ? 0.8 : 0));
  const area = Math.max(1, f.widthCm - rim) * Math.max(1, f.heightCm - rim);
  const h = Math.sqrt(area / aspect);
  return [h * aspect + rim, h + rim];
}

/** Frames sold in a metal or a wood are made of it, until a finish is chosen. */
const MADE_OF: Record<string, SurfaceFinishId> = { "#b8934f": "brass", "#c9b48d": "brass", "#d9b25a": "gold", "#c9a77c": "oak", "#b9824f": "oak", "#5b4632": "bronze" };
export const usualFinish = (f: Pick<FurniturePlacement, "category" | "params" | "color">): SurfaceFinishId | undefined => (hasFrame(f) && !isBareCanvas(f) ? MADE_OF[f.color.toLowerCase()] : undefined);

/** One repeat of the pattern, so that a whole number fit along `length`. */
export function fitRepeat(d: FrameDef, f: number, length: number) {
  const want = d.pattern?.repeat(f) ?? 1;
  return length / Math.max(1, Math.round(length / want));
}
