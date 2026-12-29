import { TV_PANEL_CM, onScreen, tvPose } from "./furniture/tvArm";
import type { FurniturePlacement, Room, RoomLighting } from "./types";
import { pointInRoom, surfaceM2, type ShapeRoom } from "./geometry/shape";
import { TV_NITS, effectiveLevel, isLight, lightOf, pointCandela, spotCandela } from "./lighting";
import { styledSources } from "./furniture/lights";
import { glowOf, isOn } from "./furniture/switches";
import { shutIn } from "./geometry/shelves";

/**
 * How much light the room's fittings put on a surface, in lux, worked out from
 * each bulb's lumens with the inverse-square law (the same falloff the 3D view
 * renders), plus an even share of light bounced off walls and ceiling.
 *
 * It is an estimate: lamp shades are treated as letting light out evenly,
 * furniture doesn't cast shadows here, and daylight isn't included.
 */

/** Typical reflectance of light-coloured walls and ceiling, used for the bounce estimate. */
export const ROOM_REFLECTANCE = 0.5;

export interface Emitter {
  id: string;
  kind: "point" | "spot" | "lambert" | "lambertDown" | "lambertFront";
  /** Plan position and height above the floor, cm. */
  x: number;
  z: number;
  y: number;
  /** Candela straight down the axis (spot, lambertDown) or in every direction (point), at the current level. */
  candela: number;
  /** Lumens actually emitted right now (for the bounce estimate). */
  lumens: number;
  /** Spot: half beam angle in radians. Spot and lambert (a light bar aimed any way): the axis it shines along, as a unit vector (x, y, z) in plan axes, y up. */
  half?: number;
  axis?: [number, number, number];
  /** Colour temperature, for what isn't a light fitting. */
  kelvin?: number;
  /** lambertFront (a TV screen): the way it faces in plan, a unit vector (x, z). */
  front?: [number, number];
}

/** Height of a fitting's bulb above the floor, matching the 3D models. */
export function bulbHeightCm(p: FurniturePlacement): number {
  const h = p.heightCm;
  switch (p.params.lamp ?? "floor") {
    case "spot":
      return p.elevationCm + 0.2;
    case "strip":
      return p.elevationCm;
    case "ceiling":
      return p.elevationCm + (h - Math.min(4, h * 0.2)) * 0.35;
    case "pendant":
      return p.elevationCm + h * 0.35;
    case "wall":
      return p.elevationCm + h / 2;
    case "table":
      return p.elevationCm + h * 0.7;
    case "bollard":
      return p.elevationCm + h * 0.9;
    case "lantern":
      return p.elevationCm + h * 0.4;
    case "festoon":
      return p.elevationCm + h * 0.88;
    case "firePit":
      return p.elevationCm + h + 14;
    default:
      return p.elevationCm + h - Math.min(35, h * 0.22) / 2;
  }
}

/** The room's lights that are giving out light now, as emitters. */
export function emittersOf(room: Pick<Room, "furniture"> & Partial<Room>, lighting: RoomLighting, only?: string): Emitter[] {
  const out: Emitter[] = [];
  for (const p of room.furniture) {
    if (only && p.id !== only) continue;
    // shut in a cupboard, nothing gets out
    const on = isOn(p) && !shutIn(p, room.furniture);
    if (p.category === "tv" && on) {
      // the lit screen: a flat panel of light facing the room
      const stand = (p.params.tvMount ?? "stand") === "stand";
      const y0 = stand ? Math.min(7, p.heightCm * 0.15) : 0;
      const areaM2 = (Math.max(0, p.widthCm - 2) * Math.max(0, p.heightCm - y0 - 2)) / 10000;
      const rot = (p.rotationDeg * Math.PI) / 180;
      const candela = TV_NITS * areaM2;
      // pulled out on its bracket, it shines from there and the way it is turned
      const pose = tvPose(p);
      if (pose) {
        const face = onScreen(pose, 0, TV_PANEL_CM);
        const way = rot + (pose.turnDeg * Math.PI) / 180;
        const [c, s] = [Math.cos(rot), Math.sin(rot)];
        out.push({ id: p.id, kind: "lambertFront", x: p.xCm + face.x * c - face.z * s, z: p.zCm + face.x * s + face.z * c, y: p.elevationCm + p.heightCm / 2, candela, lumens: Math.PI * candela, front: [-Math.sin(way), Math.cos(way)] });
        continue;
      }
      out.push({ id: p.id, kind: "lambertFront", x: p.xCm, z: p.zCm, y: p.elevationCm + (y0 + p.heightCm) / 2, candela, lumens: Math.PI * candela, front: [-Math.sin(rot), Math.cos(rot)] });
      continue;
    }
    const glow = on ? glowOf(p, room) : null;
    if (glow) {
      const rot = (p.rotationDeg * Math.PI) / 180;
      const [c, s] = [Math.cos(rot), Math.sin(rot)];
      const [ax, ay, az] = glow.at;
      const [dx, dy, dz] = glow.dir;
      const axis: [number, number, number] = [dx * c - dz * s, dy, dx * s + dz * c];
      const at = { id: p.id, x: p.xCm + ax * c - az * s, z: p.zCm + ax * s + az * c, y: p.elevationCm + ay, lumens: glow.lumens, kelvin: glow.kelvin };
      if (glow.kind === "point") out.push({ ...at, kind: "point", candela: pointCandela(glow.lumens) });
      else if (glow.kind === "panel") out.push({ ...at, kind: "lambert", candela: glow.lumens / Math.PI, axis });
      else out.push({ ...at, kind: "spot", candela: spotCandela(glow.lumens, glow.beamDeg ?? 40), half: ((glow.beamDeg ?? 40) * Math.PI) / 360, axis });
    }
    if (!isLight(p)) continue;
    const level = effectiveLevel(p, lighting);
    const light = lightOf(p);
    const lumens = light.lumens * level;
    if (lumens <= 0) continue;
    const styled = styledSources(p);
    if (styled) {
      const rot = (p.rotationDeg * Math.PI) / 180;
      const c = Math.cos(rot);
      const s = Math.sin(rot);
      for (const src of styled) {
        const n = src.kind === "bar" ? Math.max(1, Math.min(6, Math.round((src.widthCm ?? 0) / 25))) : 1;
        const lm = (lumens * src.share) / n;
        const axis: [number, number, number] = [src.dir[0] * c - src.dir[2] * s, src.dir[1], src.dir[0] * s + src.dir[2] * c];
        for (let i = 0; i < n; i++) {
          const lx = src.at[0] + (n > 1 ? ((i + 0.5) / n - 0.5) * src.widthCm! : 0);
          const at = { id: p.id, x: p.xCm + lx * c - src.at[2] * s, z: p.zCm + lx * s + src.at[2] * c, y: p.elevationCm + src.at[1], lumens: lm };
          if (src.kind === "point") out.push({ ...at, kind: "point", candela: pointCandela(lm) });
          else if (src.kind === "bar") out.push({ ...at, kind: "lambert", candela: lm / Math.PI, axis });
          else out.push({ ...at, kind: "spot", candela: spotCandela(lm, src.beamDeg ?? 40), half: ((src.beamDeg ?? 40) * Math.PI) / 360, axis });
        }
      }
      continue;
    }
    const kind = p.params.lamp ?? "floor";
    const y = bulbHeightCm(p);
    if (kind === "spot") {
      const tilt = ((light.tiltDeg ?? 0) * Math.PI) / 180;
      const rot = (p.rotationDeg * Math.PI) / 180;
      // straight down, tilted towards the fitting's front (front = (-sin, cos) in plan)
      const axis: [number, number, number] = [-Math.sin(rot) * Math.sin(tilt), -Math.cos(tilt), Math.cos(rot) * Math.sin(tilt)];
      out.push({ id: p.id, kind: "spot", x: p.xCm, z: p.zCm, y, candela: spotCandela(lumens, light.beamDeg ?? 40), lumens, half: (((light.beamDeg ?? 40) * Math.PI) / 180) / 2, axis });
    } else if (kind === "strip") {
      // a line of downward-facing Lambertian emitters along the strip
      const n = Math.max(1, Math.min(12, Math.round(p.widthCm / 25)));
      const rot = (p.rotationDeg * Math.PI) / 180;
      for (let i = 0; i < n; i++) {
        const u = -p.widthCm / 2 + ((i + 0.5) * p.widthCm) / n;
        out.push({ id: p.id, kind: "lambertDown", x: p.xCm + u * Math.cos(rot), z: p.zCm + u * Math.sin(rot), y, candela: lumens / n / Math.PI, lumens: lumens / n });
      }
    } else {
      out.push({ id: p.id, kind: "point", x: p.xCm, z: p.zCm, y, candela: pointCandela(lumens), lumens });
    }
  }
  return out;
}

/** Direct illuminance (lux) from one emitter on a horizontal surface at (x, z), height h (all cm). */
export function directLux(e: Emitter, x: number, z: number, h: number): number {
  const dx = (x - e.x) / 100;
  const dz = (z - e.z) / 100;
  const dy = (e.y - h) / 100;
  if (dy <= 0.01) return 0; // the bulb is at or below the surface
  const d2 = dx * dx + dy * dy + dz * dz;
  const d = Math.sqrt(d2);
  const cosIn = dy / d; // angle of incidence on a horizontal surface
  if (e.kind === "point") return (e.candela * cosIn) / d2;
  if (e.kind === "lambertDown") return (e.candela * cosIn * cosIn) / d2;
  if (e.kind === "lambertFront") {
    const cosF = (dx * e.front![0] + dz * e.front![1]) / d;
    return cosF > 0 ? (e.candela * cosF * cosIn) / d2 : 0;
  }
  if (e.kind === "lambert") {
    const [ax, ay, az] = e.axis!;
    const cosF = (dx * ax - dy * ay + dz * az) / d;
    return cosF > 0 ? (e.candela * cosF * cosIn) / d2 : 0;
  }
  // spot: full intensity inside the core of the beam, fading over the penumbra (as rendered)
  const [ax, ay, az] = e.axis!;
  const cosA = (dx * ax - dy * ay + dz * az) / d; // ay is negative (pointing down); the surface is below
  const a = Math.acos(Math.min(1, Math.max(-1, cosA)));
  const inner = e.half! * 0.55;
  if (a >= e.half!) return 0;
  const f = a <= inner ? 1 : 1 - (a - inner) / (e.half! - inner);
  return (e.candela * f * cosIn) / d2;
}

/** Light bounced off walls and ceiling, spread evenly (lux). */
export function bounceLux(room: ShapeRoom & Pick<Room, "ceilingHeightCm">, emitters: Emitter[], reflectance = ROOM_REFLECTANCE): number {
  const surface = surfaceM2(room);
  const lumens = emitters.reduce((n, e) => n + e.lumens, 0);
  return (lumens * reflectance) / (surface * (1 - reflectance));
}

export interface LightMap {
  /** Cell size in cm. */
  cell: number;
  cols: number;
  rows: number;
  /** Lux per cell, row-major from the north-west corner. NaN where the cell is outside a shaped room. */
  lux: Float32Array;
  bounce: number;
  average: number;
  min: number;
  max: number;
  /** Height of the surface measured, cm. */
  heightCm: number;
}

/**
 * The light map. With `daylight` (realistic lighting), what comes in through
 * the windows is added at every point.
 */
export function lightMap(room: Room, heightCm = 0, only?: string, daylight?: (x: number, z: number, h: number) => number): LightMap {
  const emitters = emittersOf(room, room.lighting, only);
  const cell = Math.max(5, Math.ceil(Math.max(room.lengthCm, room.widthCm) / 120));
  const cols = Math.max(1, Math.round(room.lengthCm / cell));
  const rows = Math.max(1, Math.round(room.widthCm / cell));
  const cx = room.lengthCm / cols;
  const cz = room.widthCm / rows;
  const bounce = bounceLux(room, emitters);
  const lux = new Float32Array(cols * rows);
  let sum = 0;
  let n = 0;
  let min = Infinity;
  let max = 0;
  for (let r = 0; r < rows; r++) {
    const z = (r + 0.5) * cz;
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.5) * cx;
      if (room.shape && !pointInRoom(room, { x, z }, 0)) {
        lux[r * cols + c] = NaN;
        continue;
      }
      n++;
      let v = bounce + (daylight ? daylight(x, z, heightCm) : 0);
      for (const e of emitters) v += directLux(e, x, z, heightCm);
      lux[r * cols + c] = v;
      sum += v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  return { cell: cx, cols, rows, lux, bounce, average: n ? sum / n : 0, min: emitters.length || daylight ? min : 0, max, heightCm };
}

/** Lux at a point (cm), for readouts. */
export function luxAt(room: Room, x: number, z: number, heightCm = 0): number {
  const emitters = emittersOf(room, room.lighting);
  return bounceLux(room, emitters) + emitters.reduce((n, e) => n + directLux(e, x, z, heightCm), 0);
}

/** Rough guide to what a light level is good for at home. */
export const LUX_BANDS: Array<{ upTo: number; label: string; color: [number, number, number] }> = [
  { upTo: 20, label: "Very dim", color: [24, 26, 48] },
  { upTo: 50, label: "Dim, mood lighting", color: [52, 48, 110] },
  { upTo: 150, label: "Relaxing, watching TV", color: [140, 70, 140] },
  { upTo: 300, label: "General living", color: [222, 112, 74] },
  { upTo: 500, label: "Reading, cooking", color: [246, 182, 64] },
  { upTo: Infinity, label: "Bright work light", color: [255, 244, 170] },
];

export function bandOf(lux: number) {
  return LUX_BANDS.find((b) => lux < b.upTo) ?? LUX_BANDS[LUX_BANDS.length - 1];
}

/** A smooth colour for a lux value on a log scale between the band colours. */
export function luxColor(lux: number): [number, number, number] {
  const stops = [0, 20, 50, 150, 300, 500, 1000];
  const cols = [[10, 10, 24], ...LUX_BANDS.map((b) => b.color)] as Array<[number, number, number]>;
  const v = Math.max(0, lux);
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i]) {
      const a = Math.log1p(stops[i - 1]);
      const b = Math.log1p(stops[i]);
      const t = (Math.log1p(v) - a) / (b - a);
      return cols[i - 1].map((c, k) => Math.round(c + (cols[i][k] - c) * t)) as [number, number, number];
    }
  }
  return cols[cols.length - 1];
}
