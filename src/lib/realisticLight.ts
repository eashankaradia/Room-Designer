import type { ArchitecturalFeature, DoorGlazing, GlassKind, Room, RoomLighting, WindowDressing } from "./types";
import { surfaceM2, wallsOf, type ShapeRoom } from "./geometry/shape";
import { wallFrame, type Rect, type WallFrame } from "./geometry/room";
import { dressingOpenness, sunPlanAzimuth } from "./daylight";
import { alcoveOf } from "./windowAlcove";
import { glassLets } from "./joineryChoices";

/**
 * Realistic daylight: only what comes in through the glass.
 *
 * Every pane of glass to the outside (windows, bay windows, glass doors, and
 * the glass in a front or back door) is an "aperture". Light reaches a point in the room three ways:
 *  - sky: each aperture is a patch of bright sky seen through the glass, so
 *    points near and in front of a window get the most (summed over small
 *    patches of the glass with the cosine law, as a lit panel would);
 *  - sun: when it's sunny and the sun is on the window's side, a straight
 *    line from the point towards the sun that passes through the glass puts
 *    the point in a sun patch;
 *  - bounce: everything that comes in spread evenly off pale walls and
 *    ceiling (the same estimate the light map uses for lamps).
 *
 * All values are lux. Furniture doesn't shade here; the 3D view adds real
 * shadows for the sun.
 */

/** Light let through by clear double glazing. */
export const GLASS_T = 0.7;
/** Brightness of an overcast sky on open ground at full daylight (lux, horizontal). */
export const SKY_LUX = 10000;
/** Share of that reaching a vertical window (half the sky, a little ground light). */
export const SKY_VERTICAL = 0.45;
/** Typical reflectance of pale walls and ceiling. */
export const REFLECTANCE = 0.5;
/** Sun through a window lands on the floor first, which reflects less than pale walls. */
export const FLOOR_REFLECTANCE = 0.3;

export type SkyKind = "sunny" | "overcast";

export interface Aperture {
  featureId: string;
  kind: "window" | "bay" | "door";
  wall: string;
  /** Glass rectangle on the wall, wall-local cm (u along the wall, y up). */
  rect: Rect;
  /** Share of light that gets past curtains, blinds and any tint in the glass, 0..1. */
  openness: number;
  /** The same for curtains and blinds alone, when the glass isn't clear. */
  uncovered?: number;
  /** Blinds come down from the top; curtains close in from the sides. */
  closesFrom: "top" | "sides" | null;
  /** How far behind the wall's face the glass is, for a window in an alcove: its sides then get in the way of light from the side. */
  setBackCm?: number;
}

/** Where the glass sits in a door leaf, as fractions of the leaf (matches the 3D model). */
export const DOOR_GLASS: Record<Exclude<DoorGlazing, "none">, { w: number; y0: number; y1: number; across?: number; down?: number; gap?: number }> = {
  top: { w: 0.68, y0: 0.66, y1: 0.9 },
  half: { w: 0.68, y0: 0.5, y1: 0.9 },
  full: { w: 0.68, y0: 0.12, y1: 0.9 },
  strip: { w: 0.18, y0: 0.14, y1: 0.88 },
  pairTop: { w: 0.68, y0: 0.66, y1: 0.9, across: 2 },
  pair: { w: 0.68, y0: 0.5, y1: 0.9, across: 2 },
  pairLong: { w: 0.68, y0: 0.12, y1: 0.9, across: 2 },
  squares: { w: 0.24, y0: 0.44, y1: 0.9, down: 3, gap: 0.08 },
  slots: { w: 0.52, y0: 0.32, y1: 0.89, down: 4, gap: 0.12 },
};
/** Width of the upright between two panels or panes side by side in a door, whose panels are `wide` across together. */
export const muntinCm = (wide: number) => Math.min(9, wide * 0.18);

/** The panes in a door leaf this big: x from its middle, y from its foot. */
export function doorPanes(glazing: DoorGlazing | undefined, width: number, height: number): Rect[] {
  if (!glazing || glazing === "none") return [];
  const { w, y0, y1, across = 1, down = 1, gap = 0 } = DOOR_GLASS[glazing];
  const wide = width * w;
  const [bar, cw, ch] = [muntinCm(wide), (wide - muntinCm(wide) * (across - 1)) / across, (y1 - y0 - gap * (down - 1)) / down];
  return Array.from({ length: across * down }, (_, n) => {
    const [i, j] = [n % across, Math.floor(n / across)];
    const [x, y] = [-wide / 2 + i * (cw + bar), y0 + j * (ch + gap)];
    return { x0: x, x1: x + cw, y0: y * height, y1: (y + ch) * height };
  });
}

const BLINDS = new Set(["roman", "roller", "venetian", "pleated"]);
function closesFrom(d: WindowDressing | undefined): Aperture["closesFrom"] {
  if (!d || d.kind === "none") return null;
  return BLINDS.has(d.kind) ? "top" : "sides";
}

const letIn = (uncovered: number, glass: GlassKind | undefined) => (glass ? { openness: uncovered * glassLets(glass), uncovered } : { openness: uncovered });

/** Every pane of glass in the room that lets daylight in. */
export function apertures(room: Pick<Room, "features"> & Partial<Pick<Room, "ceilingHeightCm">>): Aperture[] {
  const out: Aperture[] = [];
  for (const f of room.features as ArchitecturalFeature[]) {
    if (f.type === "window") {
      out.push({ featureId: f.id, kind: "window", wall: f.wall, rect: { x0: f.offsetCm, x1: f.offsetCm + f.widthCm, y0: f.elevationCm, y1: f.elevationCm + f.heightCm }, ...letIn(dressingOpenness(f.dressing), f.glass), closesFrom: closesFrom(f.dressing), ...(alcoveOf(f) ? { setBackCm: alcoveOf(f) } : {}) });
    } else if (f.type === "railing" && f.outside) {
      out.push({ featureId: f.id, kind: "window", wall: f.wall, rect: { x0: f.offsetCm, x1: f.offsetCm + f.widthCm, y0: 0, y1: room.ceilingHeightCm ?? 240 }, openness: 1, closesFrom: null });
    } else if (f.type === "bayWindow") {
      out.push({ featureId: f.id, kind: "bay", wall: f.wall, rect: { x0: f.offsetCm, x1: f.offsetCm + f.widthCm, y0: f.elevationCm, y1: f.elevationCm + f.heightCm }, ...letIn(dressingOpenness(f.dressing), f.glass), closesFrom: closesFrom(f.dressing) });
    } else if (f.type === "door" && ((f.leadsOutside && !f.sharedId) || f.toGarden) && f.glazing && f.glazing !== "none") {
      // only a front or back door lets daylight in; a door into the rest of the house doesn't
      // leaves as the 3D model builds them: inside the lining, split evenly
      const lining = 3;
      const leafW = (f.widthCm - 2 * lining) / f.leaves;
      const leafH = f.heightCm - lining - 1;
      for (let i = 0; i < f.leaves; i++) {
        const cx = f.offsetCm + lining + leafW * (i + 0.5);
        const panes = doorPanes(f.glazing, leafW, leafH);
        const y = f.elevationCm + 1;
        const push = (r: Rect, share: number) => out.push({ featureId: f.id, kind: "door", wall: f.wall, rect: { x0: cx + r.x0, x1: cx + r.x1, y0: y + r.y0, y1: y + r.y1 }, ...letIn(share, f.glass), closesFrom: null });
        if (panes.length < 3) panes.forEach((r) => push(r, 1));
        // each of these is a light of its own, so many small panes shine as one, dimmed by the door between them
        else {
          const all = { x0: panes[0].x0, x1: panes[0].x1, y0: panes[0].y0, y1: panes[panes.length - 1].y1 };
          push(all, panes.reduce((sum, r) => sum + r.y1 - r.y0, 0) / (all.y1 - all.y0));
        }
      }
    }
  }
  return out.filter((a) => a.rect.x1 - a.rect.x0 > 0.5 && a.rect.y1 - a.rect.y0 > 0.5);
}

/**
 * The part of an aperture still uncovered, for the sun's shadow: a blind
 * lowered from the top, curtains drawn in from both sides. Sheer fabrics let
 * some through, which this can't show, so the opening shrinks by how much
 * light is stopped.
 */
export function uncoveredRect(a: Aperture): Rect | null {
  const open = a.uncovered ?? a.openness;
  if (open >= 0.999 || !a.closesFrom) return a.rect;
  if (open <= 0.02) return null;
  const { x0, x1, y0, y1 } = a.rect;
  if (a.closesFrom === "top") return { x0, x1, y0, y1: y0 + (y1 - y0) * open };
  const mid = (x0 + x1) / 2;
  const half = ((x1 - x0) / 2) * open;
  return { x0: mid - half, x1: mid + half, y0, y1 };
}

/** How strong the sun is right now (lux on a surface facing it), allowing for the air it passes through. */
export function sunNormalLux(elevationDeg: number, daylight: number): number {
  if (elevationDeg <= 0.5 || daylight <= 0) return 0;
  const s = Math.sin((elevationDeg * Math.PI) / 180);
  return 75000 * Math.exp(-0.2 / s) * Math.min(1.2, daylight);
}

export interface DaylightSetup {
  /** Horizontal sky brightness outside, lux. */
  skyLux: number;
  /** Sun strength on a surface facing it, lux (0 when overcast or the sun is down). */
  sunLux: number;
  /** Unit vector towards the sun in plan axes (x east on the plan, y up, z down the plan). */
  sunDir: [number, number, number];
  sunElevationDeg: number;
}

export function daylightSetup(room: Pick<Room, "compass"> & ShapeRoom, lighting: RoomLighting, sky: SkyKind): DaylightSetup {
  const az = (sunPlanAzimuth(lighting.sunAzimuthDeg, room.compass, room) * Math.PI) / 180;
  const el = (lighting.sunElevationDeg * Math.PI) / 180;
  const daylight = Math.max(0, lighting.daylight);
  return {
    skyLux: SKY_LUX * Math.min(1.5, daylight),
    sunLux: sky === "sunny" ? sunNormalLux(lighting.sunElevationDeg, daylight) : 0,
    sunDir: [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)],
    sunElevationDeg: lighting.sunElevationDeg,
  };
}

/** Luminance of the sky seen through a window from inside (cd/m²), before curtains. */
export const windowLuminance = (skyLux: number) => (GLASS_T * SKY_VERTICAL * skyLux) / Math.PI;

/** Sun falling on the glass of a wall (lux), 0 when the sun is behind it. */
export function sunOnWall(setup: DaylightSetup, f: WallFrame): number {
  const cos = -(setup.sunDir[0] * f.normalX + setup.sunDir[2] * f.normalZ);
  return cos > 0 ? setup.sunLux * cos : 0;
}

/** Light bounced round the room from everything that comes in through the glass (lux, even). */
export function daylightBounce(room: Room, setup: DaylightSetup, aps = apertures(room)): number {
  let reflected = 0;
  for (const a of aps) {
    const f = wallFrame(room, a.wall);
    const area = ((a.rect.x1 - a.rect.x0) * (a.rect.y1 - a.rect.y0)) / 10000;
    const sky = SKY_VERTICAL * setup.skyLux * REFLECTANCE;
    const sun = sunOnWall(setup, f) * FLOOR_REFLECTANCE;
    reflected += area * GLASS_T * a.openness * (sky + sun);
  }
  return reflected / (surfaceM2(room) * (1 - REFLECTANCE));
}

/** Does a line from (x, h, z) towards the sun leave the room through this aperture? */
export function inSunThrough(a: Aperture, f: WallFrame, setup: DaylightSetup, x: number, z: number, h: number): boolean {
  const [sx, sy, sz] = setup.sunDir;
  const toward = sx * f.normalX + sz * f.normalZ; // < 0: heading out through the wall
  if (toward >= -1e-4 || sy <= 0) return false;
  // distance (along the inward normal) from the wall's inner face to the point
  const n = (x - f.originX) * f.normalX + (z - f.originZ) * f.normalZ;
  if (n < 0) return false;
  const t = n / -toward;
  const hx = x + sx * t;
  const hz = z + sz * t;
  const hy = h + sy * t;
  const u = (hx - f.originX) * f.dirX + (hz - f.originZ) * f.dirZ;
  const through = (r: Rect | null, pu: number, py: number) => !!r && pu >= r.x0 && pu <= r.x1 && py >= r.y0 && py <= r.y1;
  if (!through(uncoveredRect(a), u, hy)) return false;
  if (!a.setBackCm) return true;
  // on through the alcove to the glass
  const on = a.setBackCm / -toward;
  return through(a.rect, u + (sx * f.dirX + sz * f.dirZ) * on, hy + sy * on);
}

/** Light straight from the sky through the glass on a level surface at (x, z), height h. */
export function skyLuxAt(a: Aperture, f: WallFrame, luminance: number, x: number, z: number, h: number): number {
  const L = luminance * a.openness;
  if (L <= 0) return 0;
  const w = a.rect.x1 - a.rect.x0;
  const hgt = a.rect.y1 - a.rect.y0;
  const nu = Math.max(2, Math.min(10, Math.ceil(w / 25)));
  const nv = Math.max(2, Math.min(10, Math.ceil(hgt / 25)));
  const dA = (w / nu) * (hgt / nv) / 10000;
  let e = 0;
  const set = a.setBackCm ?? 0;
  // where the point is as seen from the wall, and how far along the way from glass to point the wall's face is
  const pu = (x - f.originX) * f.dirX + (z - f.originZ) * f.dirZ;
  const pn = (x - f.originX) * f.normalX + (z - f.originZ) * f.normalZ;
  const k = set ? set / (set + pn) : 0;
  for (let i = 0; i < nu; i++) {
    const u = a.rect.x0 + ((i + 0.5) * w) / nu;
    // the alcove's sides hide this part of the glass from here
    if (set && pn > 0 && (u + (pu - u) * k < a.rect.x0 || u + (pu - u) * k > a.rect.x1)) continue;
    const px = f.originX + f.dirX * u - f.normalX * set;
    const pz = f.originZ + f.dirZ * u - f.normalZ * set;
    for (let j = 0; j < nv; j++) {
      const py = a.rect.y0 + ((j + 0.5) * hgt) / nv;
      const dx = (x - px) / 100;
      const dz = (z - pz) / 100;
      const dy = (py - h) / 100; // the glass above the surface lights it
      if (dy <= 0) continue;
      if (set && pn > 0 && py + (h - py) * k < a.rect.y0) continue;
      const d2 = dx * dx + dy * dy + dz * dz;
      const d = Math.sqrt(d2);
      const cosW = (dx * f.normalX + dz * f.normalZ) / d;
      if (cosW <= 0) continue;
      e += (L * cosW * (dy / d) * dA) / d2;
    }
  }
  return e;
}

export interface DaylightField {
  setup: DaylightSetup;
  bounce: number;
  /** Lux at a point on a level surface (plan cm, height cm). */
  at: (x: number, z: number, h: number) => number;
}

/** Light through a doorway from the next room: its luminance, through the part of the doorway that lets it by. */
export interface Glow {
  wall: string;
  rect: Rect;
  /** cd/m² */
  luminance: number;
  /** 0..1 */
  transmission: number;
}

/**
 * Everything needed to read daylight anywhere in the room, plus light coming
 * through doorways from the next rooms (`glows`, with `glowBounce` lux of it
 * spread evenly).
 */
export function daylightField(room: Room, sky: SkyKind, glows: Glow[] = [], glowBounce = 0): DaylightField {
  const setup = daylightSetup(room, room.lighting, sky);
  const aps = apertures(room);
  const frames = new Map(wallsOf(room).map((w) => [w.id, wallFrame(room, w.id)]));
  const bounce = daylightBounce(room, setup, aps) + glowBounce;
  const lum = windowLuminance(setup.skyLux);
  const sunIn = setup.sunLux * Math.max(0, setup.sunDir[1]) * GLASS_T;
  return {
    setup,
    bounce,
    at(x, z, h) {
      let v = bounce;
      for (const a of aps) {
        const f = frames.get(a.wall);
        if (!f) continue;
        v += skyLuxAt(a, f, lum, x, z, h);
        if (sunIn > 0 && inSunThrough(a, f, setup, x, z, h)) v += sunIn * (a.closesFrom ? 1 : a.openness);
      }
      for (const g of glows) {
        const f = frames.get(g.wall);
        if (f) v += skyLuxAt({ featureId: "", kind: "door", wall: g.wall, rect: g.rect, openness: g.transmission, closesFrom: null }, f, g.luminance, x, z, h);
      }
      return v;
    },
  };
}
