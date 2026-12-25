import type { FurniturePlacement, ProceduralParams, RailStyle, SurfaceFinishId } from "../types";
import { stairLayout } from "./stairs";

/**
 * Stair rails, in the staircase's local frame (cm, see stairs.ts).
 *
 * A banister stands on the open sides of the stair: posts, a handrail, and
 * spindles, bars, glass or a solid panel between them. A wall handrail is just
 * the rail, on brackets. Both follow the nosing line (the front edges of the
 * treads) and run level round a landing. The plan and the 3D model both draw
 * from this, so they always agree.
 */

export const RAIL_STYLES: Array<{ id: RailStyle; label: string }> = [
  { id: "spindles", label: "Square spindles" },
  { id: "turned", label: "Turned spindles" },
  { id: "metal", label: "Slim metal bars" },
  { id: "bars", label: "Long metal rails" },
  { id: "glass", label: "Glass" },
  { id: "panel", label: "Solid panel" },
];

/** UK building regs ask for at least 90 cm above the nosings. */
export const MIN_RAIL_CM = 90;
export const POST_CM = 8;
/** How far a banister's centre line sits in from the open edge of the treads. */
const BANISTER_IN = POST_CM / 2;
/** How far a wall handrail's centre line sits off the wall. */
const HANDRAIL_IN = 6;

type StairPiece = Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm" | "params">;
type Pt = { x: number; z: number };

/** One straight length of rail. A point `s` cm along it is `at + dir * s`; the nosing line there is `y0 + slope * s`. */
export interface RailRun {
  at: Pt;
  dir: Pt;
  s0: number;
  s1: number;
  y0: number;
  slope: number;
  /** Treads under the run, for standing spindles on; none on a landing. */
  going: number;
  rise: number;
  treads: number;
  /** Which way is off the stair: a wall handrail's brackets go this way. */
  out: Pt;
}

export interface RailPost extends Pt {
  y0: number;
  y1: number;
}

export interface RailLayout {
  heightCm: number;
  banisters: RailRun[];
  posts: RailPost[];
  handrails: RailRun[];
  /** Short upright pieces where a wall handrail steps up at a landing. */
  risers: RailPost[];
}

export const nosingAt = (r: RailRun, s: number) => r.y0 + r.slope * s;

/** What a spindle stands on, `s` cm along a run. */
export function treadTopAt(r: RailRun, s: number): number {
  if (!r.treads) return r.y0;
  return r.y0 + r.rise * Math.max(0, Math.min(r.treads - 1, Math.floor(s / r.going)));
}

const pointAt = (r: RailRun, s: number): Pt => ({ x: r.at.x + r.dir.x * s, z: r.at.z + r.dir.z * s });

/** The runs along one side of the stair, bottom to top, `inset` cm in from the edge. */
function sideRuns(p: StairPiece, side: "left" | "right", inset: number): RailRun[] {
  const L = stairLayout(p);
  const landing = L.treads.find((t) => t.landing);
  const runs: RailRun[] = [];
  L.flights.forEach((f, fi) => {
    const first = f.treads[0];
    if (!first) return;
    const going = f.dir.x !== 0 ? first.x1 - first.x0 : first.z1 - first.z0;
    const len = going * f.treads.length;
    const [a, b] = f[side];
    const mid = { x: (first.x0 + first.x1) / 2, z: (first.z0 + first.z1) / 2 };
    // out of the stair, square to the way it climbs
    const out = f.dir.x !== 0 ? { x: 0, z: Math.sign(a.z - mid.z) } : { x: Math.sign(a.x - mid.x), z: 0 };
    const along = Math.hypot(b.x - a.x, b.z - a.z);
    const outer = !!landing && along > len + 1; // this side goes round the outside of the landing
    // the outside of the upper flight starts at the landing's corner: skip the landing's own length
    const skip = outer && fi > 0 ? along - len : 0;
    const start = { x: a.x + f.dir.x * skip - out.x * inset, z: a.z + f.dir.z * skip - out.z * inset };
    const flight: RailRun = { at: start, dir: f.dir, s0: 0, s1: len, y0: f.y0, slope: L.riseCm / going, going, rise: L.riseCm, treads: f.treads.length, out };
    const level = (from: Pt, dir: Pt, length: number, o: Pt): RailRun => ({ at: from, dir, s0: 0, s1: length, y0: landing!.top, slope: 0, going: 0, rise: 0, treads: 0, out: o });
    if (outer && fi === 0) {
      runs.push(flight, level(pointAt(flight, len), f.dir, along - len - inset, out));
    } else if (outer) {
      runs.push(level({ x: a.x + f.dir.x * inset - out.x * inset, z: a.z + f.dir.z * inset - out.z * inset }, f.dir, skip - inset, out), flight);
    } else if (landing && L.flights.length > 1) {
      // the inside corner: both flights' rails meet at one post, just in from the corner
      runs.push(fi === 0 ? { ...flight, s1: len + inset } : { ...flight, s0: -inset });
    } else runs.push(flight);
  });
  return runs;
}

/** Sides with a banister; the default matches staircases saved before rails had styles. */
export function banisterSides(params: ProceduralParams): Array<"left" | "right"> {
  const b = params.banister ?? "right";
  return b === "both" ? ["left", "right"] : b === "none" ? [] : [b];
}

export function railLayout(p: StairPiece): RailLayout {
  const heightCm = p.params.railHeightCm ?? 90;
  const out: RailLayout = { heightCm, banisters: [], posts: [], handrails: [], risers: [] };
  const open = banisterSides(p.params);
  for (const side of open) {
    const runs = sideRuns(p, side, BANISTER_IN);
    runs.forEach((r, i) => {
      const prev = runs[i - 1];
      if (!prev) {
        // the bottom post stands on the floor, inside the first step
        const at = pointAt(r, POST_CM / 2);
        out.posts.push({ ...at, y0: 0, y1: nosingAt(r, POST_CM / 2) + heightCm });
      } else {
        const turns = prev.dir.x !== r.dir.x || prev.dir.z !== r.dir.z;
        const a = nosingAt(prev, prev.s1);
        const b = nosingAt(r, r.s0);
        // a corner, or a step up between lengths of rail, needs a post
        if (turns || Math.abs(a - b) > 1) out.posts.push({ ...pointAt(r, r.s0), y0: Math.min(treadTopAt(prev, prev.s1), treadTopAt(r, r.s0)), y1: Math.max(a, b) + heightCm });
      }
      if (i === runs.length - 1) {
        const s = r.s1 - POST_CM / 2;
        out.posts.push({ ...pointAt(r, s), y0: treadTopAt(r, s), y1: nosingAt(r, s) + heightCm });
      }
      // the end lengths finish inside their posts, not on the far face
      out.banisters.push({ ...r, s0: prev ? r.s0 : POST_CM / 2, s1: i === runs.length - 1 ? r.s1 - POST_CM / 2 : r.s1 });
    });
  }
  if (p.params.wallHandrail) {
    // it is fixed to the wall, so it stops where the wall does
    const top = p.heightCm - 4;
    for (const side of (["left", "right"] as const).filter((s) => !open.includes(s))) {
      let prev: RailRun | null = null;
      for (const r of sideRuns(p, side, HANDRAIL_IN)) {
        const s1 = r.slope > 0 ? Math.min(r.s1, (top - heightCm - r.y0) / r.slope) : r.y0 + heightCm > top ? r.s0 : r.s1;
        if (s1 - r.s0 < 20) break;
        const run = { ...r, s1 };
        if (prev) {
          const a = nosingAt(prev, prev.s1) + heightCm;
          const b = nosingAt(run, run.s0) + heightCm;
          if (b - a > 1) out.risers.push({ ...pointAt(run, run.s0), y0: a, y1: b });
        }
        out.handrails.push(run);
        prev = run;
      }
    }
  }
  return out;
}

/** Evenly spaced positions along a run, no more than `gap` cm apart, clear of posts at its ends. */
export function spindlesAlong(r: RailRun, gap: number, clear = POST_CM / 2): number[] {
  const a = r.s0 + clear;
  const len = r.s1 - clear - a;
  const n = Math.max(0, Math.ceil(len / gap) - 1);
  return Array.from({ length: n }, (_, i) => a + (len * (i + 1)) / (n + 1));
}

/* ---------------------------------- colours --------------------------------- */

const METAL = "#2a2b2c";

/** Slim bars and glass fittings are dark metal, and wooden spindles match the posts, until given a colour. */
export function railColours(params: ProceduralParams, accentColor: string): { rail: string; bars: string; metalBars: boolean } {
  const metalBars = params.railStyle === "metal" || params.railStyle === "bars" || params.railStyle === "glass";
  return { rail: params.railColor ?? accentColor, bars: params.barColor ?? (metalBars ? METAL : accentColor), metalBars };
}

/** One-tap rails: style, colours and finishes together. Everything stays editable afterwards. */
export interface RailLook {
  id: string;
  label: string;
  accentColor: string;
  accent: SurfaceFinishId;
  params: Pick<ProceduralParams, "railStyle" | "railColor" | "railFinish" | "barColor" | "railShape" | "postTop">;
}

const look = (id: string, label: string, accentColor: string, accent: SurfaceFinishId, params: RailLook["params"]): RailLook => ({ id, label, accentColor, accent, params: { barColor: undefined, ...params } });

export const RAIL_LOOKS: RailLook[] = [
  look("oak-white", "White spindles, oak rail", "#f4f1ea", "plain", { railStyle: "spindles", railColor: "#c19a6b", railFinish: "oak", railShape: "square", postTop: "cap" }),
  look("oak-all", "All oak", "#c19a6b", "oak", { railStyle: "spindles", railColor: "#c19a6b", railFinish: "oak", railShape: "square", postTop: "plain" }),
  look("turned", "Traditional turned", "#f4f1ea", "plain", { railStyle: "turned", railColor: "#5d3d29", railFinish: "walnut", railShape: "round", postTop: "ball" }),
  look("metal-oak", "Black bars, oak rail", "#c19a6b", "oak", { railStyle: "metal", railColor: "#c19a6b", railFinish: "oak", railShape: "square", postTop: "plain" }),
  look("black", "All black metal", "#262422", "blackMetal", { railStyle: "bars", railColor: "#262422", railFinish: "blackMetal", railShape: "round", postTop: "plain" }),
  look("glass-oak", "Glass, oak rail", "#c19a6b", "oak", { railStyle: "glass", railColor: "#c19a6b", railFinish: "oak", railShape: "square", postTop: "plain" }),
  look("panel", "Solid panel, oak rail", "#f4f1ea", "plain", { railStyle: "panel", railColor: "#c19a6b", railFinish: "oak", railShape: "flat", postTop: "plain" }),
];

type Railed = Pick<FurniturePlacement, "params" | "accentColor" | "finish">;

/** The change that puts a look on a staircase, adding a rail first if it had none. */
export function lookPatch(f: Railed, l: RailLook): Pick<FurniturePlacement, "params" | "accentColor" | "finish"> {
  return { accentColor: l.accentColor, finish: { ...f.finish, accent: l.accent }, params: { ...f.params, ...l.params, banister: banisterSides(f.params).length ? (f.params.banister ?? "right") : "right" } };
}

/** The look a staircase has now, if it still matches one. */
export function lookOf(f: Railed): RailLook | undefined {
  if (!banisterSides(f.params).length) return undefined;
  return RAIL_LOOKS.find((l) => l.accentColor === f.accentColor && l.accent === (f.finish?.accent ?? "plain") && Object.entries(l.params).every(([k, v]) => f.params[k as keyof ProceduralParams] === v));
}
