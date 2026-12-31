import { doorPanes } from "./realisticLight";
import type { ArchitecturalFeature, BayWindowFeature, DoorFeature, GlassLinePattern, GlassLines, WindowFeature } from "./types";

/**
 * Lines on the glass of windows and glazed doors: shaped bars in the frame's
 * own colour, or thin strips such as lead. Each framed piece of glass has the
 * whole pattern, and it is the same from indoors and from outside.
 */

export type GlazedFeature = WindowFeature | BayWindowFeature | DoorFeature;
export const isGlazed = (f: ArchitecturalFeature): f is GlazedFeature => f.type === "window" || f.type === "bayWindow" || (f.type === "door" && !!f.glazing && f.glazing !== "none");

export const LINE_PATTERNS: Array<{ value: GlassLinePattern; label: string }> = [
  { value: "grid", label: "Georgian" },
  { value: "top", label: "Across the top" },
  { value: "border", label: "Border" },
  { value: "level", label: "Level" },
  { value: "upright", label: "Upright" },
  { value: "diamond", label: "Diamonds" },
  { value: "sunburst", label: "Sunburst" },
];

/** What can be counted in a pattern: how many panes side by side and one above the other, or how many rays. */
export const LINE_COUNTS: Record<GlassLinePattern, { across?: string; down?: string; most: number }> = {
  grid: { across: "Panes across", down: "Panes down", most: 8 },
  top: { across: "Panes across the top", most: 8 },
  border: { most: 0 },
  level: { down: "Panes down", most: 10 },
  upright: { across: "Panes across", most: 10 },
  diamond: { across: "Diamonds across", down: "Diamonds down", most: 14 },
  sunburst: { across: "Rays", most: 9 },
};

export const LEAD_COLOR = "#8d9293";
/** How much thicker or thinner than usual the lines are. */
export const lineWeight = (l: GlassLines) => (l.weight === "thin" ? 0.6 : l.weight === "thick" ? 1.6 : 1);
/** Thin strips, rather than shaped bars like the frame. */
export const isStrips = (l: GlassLines) => (l.made ?? (l.pattern === "diamond" || l.pattern === "sunburst" ? "strips" : "bars")) === "strips";

/** How many there are in a piece of glass this big, where that was left out. */
export function lineCounts(l: GlassLines, w: number, h: number): { across: number; down: number } {
  const usual: Record<GlassLinePattern, [number, number]> = {
    grid: [w / 25, h / 32],
    top: [w / 20, 1],
    border: [1, 1],
    level: [1, h / 30],
    upright: [w / 18, 1],
    diamond: [w / 13, h / 19],
    sunburst: [5, 1],
  };
  const [a, d] = usual[l.pattern];
  const { most } = LINE_COUNTS[l.pattern];
  const least = l.pattern === "diamond" ? 1 : 2;
  const whole = (own: number | undefined, v: number, on: boolean) => (on ? Math.max(1, Math.round(own ?? Math.min(Math.max(1, most), Math.max(least, v)))) : 1);
  return { across: whole(l.across, a, !!LINE_COUNTS[l.pattern].across), down: whole(l.down, d, !!LINE_COUNTS[l.pattern].down) };
}

export type Line = [x0: number, y0: number, x1: number, y1: number];

/** The lines on a piece of glass, from its bottom left corner. */
export function linesOn(l: GlassLines, w: number, h: number): Line[] {
  if (w < 4 || h < 4) return [];
  const { across, down } = lineCounts(l, w, h);
  const out: Line[] = [];
  const uprights = (from: number) => { for (let i = 1; i < across; i++) out.push([(w * i) / across, from, (w * i) / across, h]); };
  const levels = () => { for (let i = 1; i < down; i++) out.push([0, (h * i) / down, w, (h * i) / down]); };
  switch (l.pattern) {
    case "grid":
    case "level":
    case "upright":
      uprights(0);
      levels();
      break;
    case "top": {
      const y = h * 0.72;
      out.push([0, y, w, y]);
      uprights(y);
      break;
    }
    case "border": {
      const d = Math.min(w, h) * 0.17;
      out.push([d, 0, d, h], [w - d, 0, w - d, h], [0, d, w, d], [0, h - d, w, h - d]);
      break;
    }
    case "diamond": {
      const [dx, dy] = [w / across, h / down];
      const slope = dy / dx;
      for (const up of [1, -1]) {
        // y = up * slope * x + c, one through every corner along the side
        const [from, to] = up > 0 ? [-slope * w, h] : [0, h + slope * w];
        for (let c = from + dy; c < to - dy / 2; c += dy) {
          const xs = [0, h].map((v) => (v - c) / (up * slope)).sort((a, b) => a - b);
          const [a, b] = [Math.max(0, xs[0]), Math.min(w, xs[1])];
          if (b - a > 0.5) out.push([a, up * slope * a + c, b, up * slope * b + c]);
        }
      }
      break;
    }
    case "sunburst": {
      // rays from a half circle at the foot of the glass
      const m = w / 2;
      const r = Math.min(m, h) * 0.3;
      for (let i = 1; i <= across; i++) {
        const a = (Math.PI * i) / (across + 1);
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const far = Math.min(Math.abs(c) < 1e-6 ? Infinity : m / Math.abs(c), h / s);
        if (far > r + 1) out.push([m + c * r, s * r, m + c * far, s * far]);
      }
      const n = 12;
      const at = (i: number) => [m + Math.cos((Math.PI * i) / n) * r, Math.sin((Math.PI * i) / n) * r] as const;
      for (let i = 0; i < n; i++) out.push([...at(i), ...at(i + 1)]);
      break;
    }
  }
  return out;
}

/* ------------------------------ A window's own ----------------------------- */

/** Panes narrower than this share a sash with their neighbours, divided by slim bars. */
const LEAST_SASH_CM = 36;

/** How many columns of panes each opening part of a window has. */
export function panesPerSash(widthCm: number, columns: number): number {
  for (let k = 1; k < columns; k++) if (columns % k === 0 && (widthCm / columns) * k >= LEAST_SASH_CM) return k;
  return columns;
}

const LEADED: GlassLines = { pattern: "diamond", made: "strips" };
/** Lines chosen for it. Leaded glass was a kind of glass before there were other patterns. */
export const linesOf = (f: Pick<GlazedFeature, "lines" | "glass">): GlassLines | undefined => f.lines ?? (f.glass === "leaded" ? LEADED : undefined);

type Panes = { across: number; down: number };
/** The bars its panes make in each framed piece of glass. */
function paneBars(f: GlazedFeature): Panes {
  if (f.type !== "window") return { across: 1, down: 1 };
  const [columns, rows] = [f.paneColumns, f.paneRows].map((v) => Math.max(1, Math.round(v)));
  if (f.style === "frenchDoors" || f.style === "slidingDoors") return { across: columns, down: rows };
  if (f.style === "glassWall" || f.opens === "fixed") return { across: 1, down: rows };
  if (f.opens === "sash") return { across: columns, down: Math.max(1, Math.round(rows / 2)) };
  return { across: panesPerSash(f.widthCm, columns), down: rows };
}

/** The lines to be seen on it, whether chosen or made by its panes. */
export function shownLines(f: GlazedFeature): GlassLines | undefined {
  const own = linesOf(f);
  if (own) return own;
  const { across, down } = paneBars(f);
  return across * down > 1 ? { pattern: "grid", across, down } : undefined;
}

/** What to change on a window or door for it to have these lines, or none. Its frames stay as they are. */
export function withLines(f: GlazedFeature, lines: GlassLines | undefined): Partial<WindowFeature> {
  const patch: Partial<WindowFeature> = { lines, ...(f.glass === "leaded" && { glass: undefined }) };
  if (f.type !== "window") return patch;
  const { across, down } = paneBars(f);
  if (across * down === 1) return patch;
  const glassDoor = f.style === "frenchDoors" || f.style === "slidingDoors";
  return { ...patch, paneColumns: glassDoor ? 1 : Math.round(f.paneColumns / across), paneRows: !glassDoor && f.style !== "glassWall" && f.opens === "sash" ? 2 : 1 };
}

/** About how big each framed piece of glass is. */
export function glassSize(f: GlazedFeature): { w: number; h: number } {
  if (f.type === "door") {
    const [pane] = doorPanes(f.glazing, f.widthCm / Math.max(1, f.leaves), f.heightCm);
    return pane ? { w: pane.x1 - pane.x0, h: pane.y1 - pane.y0 } : { w: 1, h: 1 };
  }
  if (f.type === "bayWindow") return { w: Math.max(30, (f.widthCm - 2 * f.projectionCm) / 2 - 10), h: (f.opens === "sash" ? f.heightCm / 2 : f.heightCm) - 14 };
  const glassDoor = f.style === "frenchDoors" || f.style === "slidingDoors";
  const n = glassDoor ? (f.leaves ?? 2) : Math.max(1, f.paneColumns) / paneBars(f).across;
  return { w: f.widthCm / n - 12, h: (!glassDoor && f.opens === "sash" ? f.heightCm / 2 : f.heightCm) - 14 };
}
