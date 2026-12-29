import type { BedLinen, BedPrint, FurniturePlacement, PartId, PartLook, ProceduralParams, SurfaceFinishId } from "../types";
import { LINEN_WHITE } from "./parts";

/**
 * How a bed is made up: what lies on it, in which order, and how each layer
 * looks. The shapes are drawn in components/viewport/furniture/bedding.
 */
type Bed = Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm" | "params">;
type Look = Pick<FurniturePlacement, "color" | "accentColor" | "finish" | "params">;

/** With someone in it: the cushions are off, the pillows lie flat and the covers are pulled up. */
export const sleptIn = (l: Made, across: number): Made => ({ ...l, pillows: "flat", count: Math.min(l.count, across), euros: false, cushions: "none", made: "neat", fill: "light" });

export const MATTRESS_CM = 22;

/** Where the parts of the bed itself are, in its own frame (cm): head towards -Z. */
export function bedFrame(p: Bed) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const style = p.params.headboard ?? "panel";
  const base = p.params.bedBase ?? "frame";
  const framed = base === "frame";
  const legH = framed ? 8 : 3;
  const frameTop = Math.min(framed ? 32 : 40, h * 0.35);
  const head = style === "none" ? 2 : style === "wingback" ? 10 : 8;
  const mw = w - (framed ? 12 : 2);
  const md = d - head - (framed ? 10 : 2);
  const mz0 = -d / 2 + head + (framed ? 2 : 0);
  return { w, d, h, style, base, framed, legH, frameTop, head, mw, md, mz0, mTop: frameTop + MATTRESS_CM, across: w >= 120 ? 2 : 1 };
}
export type BedFrame = ReturnType<typeof bedFrame>;

export type Made = Required<BedLinen> & { count: number };

/** How this bed is made up, with everything left out filled in. */
export function linenOf(p: Bed): Made {
  const l = p.params.linen ?? {};
  const across = p.widthCm >= 120 ? 2 : 1;
  const count = Math.max(0, Math.min(across * 2, p.params.pillowCount ?? across));
  return {
    cover: l.cover ?? "duvet",
    made: l.made ?? "turned",
    fill: l.fill ?? "medium",
    drop: l.drop === "long" && !canHangLong(p) ? "short" : (l.drop ?? "short"),
    crease: l.crease ?? "soft",
    pillows: l.pillows ?? (count > across ? "propped" : "flat"),
    edge: l.edge ?? "plain",
    euros: l.euros ?? false,
    cushions: l.cushions ?? (p.params.bedCushions ? "trio" : "none"),
    throw: l.throw ?? (p.params.bedThrow ? "foot" : "none"),
    tassels: l.tassels ?? false,
    valance: (l.valance ?? false) && canHaveValance(p),
    count,
  };
}

/** Drawers in the base need to open. */
export const canHaveValance = (p: Pick<FurniturePlacement, "params">) => p.params.bedBase !== "drawers";

/** A four-poster's posts stand where a long cover would hang. */
export const canHangLong = (p: Pick<FurniturePlacement, "params">) => p.params.headboard !== "fourPoster";

export type LinenPart = Extract<PartId, "duvet" | "reverse" | "sheet" | "pillows" | "euros" | "scatter" | "frontCushion" | "throw" | "valance" | "trim">;

/** What a layer looks like. One without a look of its own takes after another, so a bed always goes together. */
export function linenLook(p: Look, id: LinenPart): PartLook & { own: boolean } {
  const own = p.params.parts?.[id];
  if (own) return { ...own, own: true };
  const plain = (l: PartLook): PartLook => ({ color: l.color, finish: l.finish });
  const after = (): PartLook => {
    switch (id) {
      case "duvet":
        return { color: p.accentColor, finish: p.finish?.accent };
      case "reverse":
        return plain(linenLook(p, "duvet"));
      case "pillows":
        return { color: LINEN_WHITE };
      case "sheet":
      case "valance":
        return plain(linenLook(p, "pillows"));
      case "euros":
        return linenLook(p, "duvet");
      case "frontCushion":
        return linenLook(p, "scatter");
      default:
        return { color: p.color, finish: p.finish?.main };
    }
  };
  const l = after();
  return { color: l.color, finish: l.finish, print: l.print, printColor: l.printColor, own: false };
}

/* --------------------------- Where the pillows go -------------------------- */

export interface Pad {
  kind: "euro" | "pillow" | "cushion";
  part: LinenPart;
  /** Across, from head to foot when lying down, and thickness. */
  w: number;
  l: number;
  t: number;
  /** Its middle, and how far it is stood up: 0 lies flat, 90 bolt upright. A little turn (degrees) as things land. */
  x: number;
  y: number;
  z: number;
  tilt: number;
  turn: number;
  seed: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Every pillow and cushion, and how far down the bed the ones to sleep on reach. `coverY`: how high the covers are above the mattress. */
export function padsOf(p: Bed, l: Made, coverY: number): { pads: Pad[]; reach: number } {
  const f = bedFrame(p);
  const pads: Pad[] = [];
  let seed = 40;
  const loose = l.made === "unmade" ? 1 : l.made === "relaxed" ? 0.45 : 0.12;
  const nudge = () => Math.sin(++seed * 91.7) * loose;
  let back = f.mz0 + 0.8;
  let stand = -Infinity;
  /** A row standing up, leaning on whatever is behind it. */
  const row = (kind: Pad["kind"], part: LinenPart, ws: number[], len: number, t: number, tilt: number, gap: number) => {
    const [c, s] = [Math.cos(rad(tilt)), Math.sin(rad(tilt))];
    const total = ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1);
    let x = -total / 2;
    // each row stands clear of the foot of the one behind it
    const z = Math.max(back + (len / 2) * c + (t / 2) * s, kind === "cushion" ? stand + t * 0.62 - (len / 2) * c : -Infinity);
    // cushions reach down onto the covers, twice as thick where they are folded back
    const y0 = f.mTop + (kind === "cushion" && l.cover !== "none" && l.made !== "folded" ? coverY * (l.made === "neat" ? 1 : 1.8) + 0.5 : 0);
    for (const w of ws) {
      pads.push({ kind, part, w, l: len, t, x: x + w / 2 + nudge() * 2, y: y0 + (len / 2) * s + (t / 2) * c * 0.7, z, tilt, turn: nudge() * 5, seed });
      x += w + gap;
    }
    back += Math.min(t * 0.78, 11) / s;
    stand = z + (len / 2) * c;
    return z + (len / 2) * c + t * 0.3;
  };
  const side = (f.mw - 6) / f.across;
  let reach = f.mz0 + 6;
  if (l.euros) {
    const size = Math.min(62, side, Math.max(40, f.h - f.mTop + 8));
    const n = Math.max(1, Math.floor((f.mw + 4) / size));
    reach = row("euro", "euros", Array.from({ length: Math.min(3, n) }, () => size), size, 17, 76, 0.5);
  }
  const pw = Math.min(74, side - 1);
  const pl = 46;
  const rows = [Math.min(l.count, f.across), Math.max(0, l.count - f.across)].filter((n) => n > 0);
  if (l.pillows === "propped") {
    rows.forEach((n, i) => (reach = row("pillow", "pillows", Array.from({ length: n }, () => pw), pl, 19, 66 - i * 6, side - pw)));
  } else if (rows.length) {
    // lying down, any more on top of the first
    const z = back + pl / 2 + 1;
    rows.forEach((n, i) => {
      for (let k = 0; k < n; k++)
        pads.push({ kind: "pillow", part: "pillows", w: pw, l: pl, t: 19, x: (k - (n - 1) / 2) * side + nudge() * 3, y: f.mTop + 5.4 + i * 10, z: z + i * 2 + nudge() * 2, tilt: i * 3, turn: nudge() * 7, seed });
    });
    reach = stand = z + pl / 2;
    back = z + (rows.length > 1 ? 6 : 1);
  }
  const wide = f.across === 2;
  const set: Record<Made["cushions"], number[][]> = {
    none: [],
    one: [[-1]],
    pair: wide ? [[46, 46]] : [[46], [-1]],
    trio: wide ? [[46, 46], [-1]] : [[46], [40], [-1]],
    five: wide ? [[52, 52], [44, 44], [-1]] : [[46], [40], [-1]],
  };
  set[l.cushions].forEach((r) => {
    // the long one in front
    if (r[0] < 0) row("cushion", "frontCushion", [Math.min(wide ? 66 : 48, f.mw * 0.5)], 30, 15, 63, 0);
    else row("cushion", "scatter", r, r[0], 17, 64, Math.min(14, Math.max(1, f.mw * 0.08)));
  });
  return { pads, reach };
}

/* ------------------------------ Ready-made beds ----------------------------- */

export interface MadeBed {
  id: string;
  label: string;
  linen: BedLinen;
  /** Pillows for each person. */
  pillowsEach: 1 | 2;
  parts: Partial<Record<LinenPart, PartLook>>;
}

const c = (color: string, finish?: SurfaceFinishId, print?: BedPrint, printColor?: string): PartLook => ({ color, ...(finish && { finish }), ...(print && { print, printColor }) });

export const MADE_BEDS: MadeBed[] = [
  { id: "hotel", label: "Crisp hotel", pillowsEach: 2, linen: { made: "neat", fill: "plump", drop: "tucked", crease: "pressed", pillows: "propped", edge: "piped", cushions: "one", throw: "foot" }, parts: { duvet: c("#f7f5f0"), pillows: c("#f9f7f3"), trim: c("#4a4f57"), frontCushion: c("#4a4f57", "velvet"), throw: c("#4a4f57", "velvet") } },
  { id: "linen", label: "Washed linen", pillowsEach: 2, linen: { made: "turned", drop: "long", crease: "rumpled", pillows: "propped", throw: "corner", tassels: true }, parts: { duvet: c("#d8cdbb", "linen"), reverse: c("#efe8db", "linen"), pillows: c("#efe8db", "linen"), throw: c("#a98f72", "wool") } },
  { id: "cosy", label: "Cosy winter", pillowsEach: 2, linen: { made: "turned", fill: "plump", drop: "long", crease: "soft", pillows: "propped", cushions: "trio", throw: "half" }, parts: { duvet: c("#8c8279", "wool"), reverse: c("#e9e1d5"), pillows: c("#e9e1d5"), scatter: c("#efe7da", "boucle"), frontCushion: c("#a2512f", "velvet"), throw: c("#efe7da", "knit") } },
  { id: "stripe", label: "Scandi stripe", pillowsEach: 1, linen: { made: "relaxed", crease: "soft", drop: "long", pillows: "flat", cushions: "one" }, parts: { duvet: c("#f4f1ea", undefined, "ticking", "#6e7f8d"), reverse: c("#f4f1ea"), pillows: c("#f4f1ea", undefined, "ticking", "#6e7f8d"), sheet: c("#f4f1ea"), frontCushion: c("#c99a2e", "linen") } },
  { id: "floral", label: "Country floral", pillowsEach: 2, linen: { made: "turned", crease: "soft", drop: "long", pillows: "propped", edge: "frill", cushions: "pair", valance: true }, parts: { duvet: c("#f6f1e6", undefined, "floral", "#b9707a"), reverse: c("#dfe5d6"), pillows: c("#f6f1e6", undefined, "floral", "#b9707a"), sheet: c("#f6f1e6"), scatter: c("#dfe5d6", undefined, "gingham", "#8fa07c"), valance: c("#f6f1e6") } },
  { id: "botanical", label: "Botanical", pillowsEach: 2, linen: { made: "turned", crease: "soft", pillows: "propped", edge: "oxford", cushions: "one", throw: "foot" }, parts: { duvet: c("#f3f1e8", undefined, "leaves", "#5f7a62"), reverse: c("#a9b8a2"), pillows: c("#f7f5ee"), frontCushion: c("#5f7a62", "velvet"), throw: c("#5f7a62", "linen") } },
  { id: "quilt", label: "Heirloom quilt", pillowsEach: 2, linen: { cover: "quilt", made: "neat", drop: "long", crease: "soft", pillows: "stacked", edge: "oxford", throw: "none" }, parts: { duvet: c("#e8dfcf"), pillows: c("#faf7f1") } },
  { id: "luxe", label: "Velvet luxe", pillowsEach: 2, linen: { made: "neat", fill: "plump", drop: "long", crease: "pressed", pillows: "propped", euros: true, cushions: "trio", throw: "foot", tassels: true }, parts: { duvet: c("#efe7dc"), euros: c("#2f5a4c", "velvet"), pillows: c("#f7f3ec"), scatter: c("#2f5a4c", "velvet"), frontCushion: c("#c9a45c", "velvet"), throw: c("#2f5a4c", "velvet") } },
  { id: "moody", label: "Dark and moody", pillowsEach: 2, linen: { made: "corner", crease: "rumpled", drop: "long", pillows: "propped", cushions: "pair" }, parts: { duvet: c("#3b3f45", "linen"), reverse: c("#6b5f57", "linen"), pillows: c("#575b60", "linen"), sheet: c("#8d8781", "linen"), scatter: c("#8a4b32", "velvet") } },
  { id: "blankets", label: "Wool blankets", pillowsEach: 1, linen: { cover: "blanket", made: "turned", drop: "tucked", crease: "pressed", pillows: "flat", throw: "none" }, parts: { duvet: c("#7a8c97", "waffle"), sheet: c("#faf8f3"), pillows: c("#faf8f3") } },
  { id: "stars", label: "Starry night", pillowsEach: 1, linen: { made: "relaxed", crease: "soft", pillows: "flat", cushions: "one" }, parts: { duvet: c("#2c3e5c", undefined, "stars", "#f3e3a8"), reverse: c("#c9d8e4"), pillows: c("#c9d8e4", undefined, "stars", "#ffffff"), sheet: c("#eef3f6"), frontCushion: c("#f3d98a", "boucle") } },
  { id: "bare", label: "Just the sheet", pillowsEach: 1, linen: { cover: "none", pillows: "flat" }, parts: {} },
];

const LINEN_PARTS: LinenPart[] = ["duvet", "reverse", "sheet", "pillows", "euros", "scatter", "frontCushion", "throw", "valance", "trim"];

/** Make the bed up one of the ready-made ways. The bed itself keeps its colours. */
export function makeUp(p: Bed, m: MadeBed): Pick<ProceduralParams, "linen" | "pillowCount" | "parts" | "bedCushions" | "bedThrow"> {
  const kept = Object.fromEntries(Object.entries(p.params.parts ?? {}).filter(([id]) => !LINEN_PARTS.includes(id as LinenPart)));
  const parts = { ...kept, ...m.parts };
  return { linen: { ...m.linen }, pillowCount: m.pillowsEach * (p.widthCm >= 120 ? 2 : 1), parts: Object.keys(parts).length ? parts : undefined, bedCushions: undefined, bedThrow: undefined };
}

/** The ready-made bed this one still is, if nothing has been changed since. */
export function madeUpAs(p: Bed): string | undefined {
  const flat = (x: Partial<ProceduralParams>) => JSON.stringify([Object.entries(x.linen ?? {}).sort(), x.pillowCount, LINEN_PARTS.map((id) => Object.entries(x.parts?.[id] ?? {}).sort())]);
  const now = flat(p.params);
  return MADE_BEDS.find((m) => flat(makeUp(p, m)) === now)?.id;
}
