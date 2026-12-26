import type { FurniturePlacement, Room } from "./types";
import { wallFrame } from "./geometry/room";
import { bounceLux, emittersOf, type Emitter } from "./lightMap";
import { apertures, daylightBounce, daylightSetup, GLASS_T, inSunThrough, windowLuminance, type SkyKind } from "./realisticLight";
import { kelvinToRgb, lightOf } from "./lighting";

/**
 * The light a mirror sends back into the room under realistic lighting.
 *
 * A mirror gives back about 92% of the light that falls on it. We add up the
 * light arriving at the glass (the room's bounce light, the sky through each
 * window it can see, the sun if it falls on it, and every light that is on),
 * and send 92% of it back out as a soft panel the size of the glass. That is
 * the same total light a real mirror throws back, spread evenly rather than
 * as sharp beams, so the wall opposite and the furniture in front pick up a
 * glow, and a mirror opposite a window or a lamp lights the room noticeably.
 */

export const MIRROR_REFLECTANCE = 0.92;
/** The sun falling on a mirror is sent back as a glow at most this bright (lux on the glass), matching the sun patch cap. */
export const MIRROR_SUN_MAX_LUX = 1800;
const DAYLIGHT_K = 5600;
const SUN_K = 4600;
const TV_K = 7000;

export interface MirrorPose {
  /** Centre of the glass, plan cm, and its height above the floor, cm. */
  x: number;
  z: number;
  y: number;
  /** Unit vector the glass faces, in plan axes (x east, y up, z south). */
  n: [number, number, number];
  /** Size of the glass, cm (for the cones of the reflected lights). */
  w?: number;
  h?: number;
}

/** Reflect a point (plan cm) in the mirror's plane. */
function reflectPoint(p: MirrorPose, q: [number, number, number]): [number, number, number] {
  const d = (q[0] - p.x) * p.n[0] + (q[1] - p.y) * p.n[1] + (q[2] - p.z) * p.n[2];
  return [q[0] - 2 * d * p.n[0], q[1] - 2 * d * p.n[1], q[2] - 2 * d * p.n[2]];
}

/** Cone half-angle that just fills a mirror of this size, from a point `dist` cm away. */
function coneFor(p: MirrorPose, dist: number) {
  const r = ((p.w ?? 80) + (p.h ?? 80)) / 4;
  return Math.min(1.2, Math.atan(r / Math.max(1, dist)));
}

/**
 * What the mirror shows of a bright source (a lamp, a window, the sun), as a
 * light placed where that source's reflection appears to be, behind the glass,
 * shining out only through the glass. Plan cm, y up.
 */
export interface MirrorImage {
  kind: "lamp" | "window" | "sun";
  pos: [number, number, number];
  /** Candela towards the mirror (already reduced to the 92% the glass returns). */
  candela: number;
  /** Half-angle of the cone that just fills the glass, radians. */
  angle: number;
  kelvin: number;
}

export interface MirrorGlowResult {
  /** Light falling on the glass, lux. */
  lux: number;
  /** Luminance of the glow panel, cd/m². */
  luminance: number;
  /** Colour of the glow, linear RGB 0..1, brightest channel 1. */
  rgb: [number, number, number];
  /** Luminance of the even, diffuse part (light bounced round the room), cd/m². */
  diffuseLuminance: number;
  /** Colour of the diffuse part. */
  diffuseRgb: [number, number, number];
  /** The bright things it reflects, strongest first; any left out are in the diffuse part. */
  images: MirrorImage[];
}

export const MAX_IMAGES = 4;
/** And at most this many between all the mirrors of a room: every light is worked out for every pixel. */
const ROOM_IMAGES = 6;

/** Mirrors on these pieces: hung ones, mirrored doors, a dressing table's. */
export function mirrorCount(furniture: Pick<FurniturePlacement, "category" | "params">[]): number {
  return furniture.reduce((n, f) => {
    if (f.category === "mirror") return n + 1;
    if (f.category === "mirrorCabinet") return n + Math.max(1, f.params.sections ?? 1);
    if (f.category === "dressingTable") return n + (f.params.withMirror !== false ? 1 : 0);
    return n + (f.params.mirrorDoors?.length ?? 0);
  }, 0);
}
/** How many bright things each of a room's mirrors throws back as lights of their own. */
export const imagesEach = (mirrors: number) => Math.min(MAX_IMAGES, Math.max(1, Math.floor(ROOM_IMAGES / Math.max(1, mirrors))));
/** How far behind the glass the sun's reflection is placed, cm (far enough that its beam is nearly parallel). */
const SUN_IMAGE_CM = 1500;

/** Candela an emitter sends in direction (dx, dy, dz) (unit vector away from the emitter, y up). */
function candelaToward(e: Emitter, dx: number, dy: number, dz: number): number {
  switch (e.kind) {
    case "point":
      return e.candela;
    case "lambertDown":
      return dy < 0 ? e.candela * -dy : 0;
    case "lambertFront": {
      const c = dx * e.front![0] + dz * e.front![1];
      return c > 0 ? e.candela * c : 0;
    }
    case "lambert": {
      const [ax, ay, az] = e.axis!;
      return e.candela * Math.max(0, dx * ax + dy * ay + dz * az);
    }
    case "spot": {
      const [ax, ay, az] = e.axis!;
      const a = Math.acos(Math.min(1, Math.max(-1, dx * ax + dy * ay + dz * az)));
      const inner = e.half! * 0.55;
      if (a >= e.half!) return 0;
      return e.candela * (a <= inner ? 1 : 1 - (a - inner) / (e.half! - inner));
    }
  }
}

/** Lux from one emitter on a surface at pose p. */
export function emitterLuxOn(e: Emitter, p: MirrorPose): number {
  // from the emitter to the glass, metres
  const dx = (p.x - e.x) / 100;
  const dy = (p.y - e.y) / 100;
  const dz = (p.z - e.z) / 100;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 < 1e-4) return 0;
  const d = Math.sqrt(d2);
  // the light has to arrive on the front of the glass
  const cosIn = -(dx * p.n[0] + dy * p.n[1] + dz * p.n[2]) / d;
  if (cosIn <= 0) return 0;
  return (candelaToward(e, dx / d, dy / d, dz / d) * cosIn) / d2;
}

function mix(acc: [number, number, number], kelvin: number, weight: number) {
  if (weight <= 0) return;
  const [r, g, b] = kelvinToRgb(kelvin);
  acc[0] += r * weight;
  acc[1] += g * weight;
  acc[2] += b * weight;
}

export function mirrorGlow(room: Room, sky: SkyKind, p: MirrorPose, most = MAX_IMAGES): MirrorGlowResult {
  const L = room.lighting;
  const setup = daylightSetup(room, L, sky);
  const aps = apertures(room);
  const emitters = emittersOf(room, L);
  const colour: [number, number, number] = [0, 0, 0];

  // even bounce light, from the windows and the lamps
  const dayBounce = daylightBounce(room, setup, aps);
  const lampBounce = bounceLux(room, emitters);
  mix(colour, DAYLIGHT_K, dayBounce);
  mix(colour, 2900, lampBounce);
  let lux = dayBounce + lampBounce;
  const diffuse: [number, number, number] = [colour[0], colour[1], colour[2]];
  const images: MirrorImage[] = [];

  // the lights that are on, straight onto the glass
  for (const e of emitters) {
    const v = emitterLuxOn(e, p);
    if (v <= 0) continue;
    lux += v;
    const fitting = room.furniture.find((f) => f.id === e.id);
    const kelvin = e.kelvin ?? (e.kind === "lambertFront" || !fitting ? TV_K : lightOf(fitting).kelvin);
    mix(colour, kelvin, v);
    const dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z;
    const d = Math.hypot(dx, dy, dz);
    const cd = MIRROR_REFLECTANCE * candelaToward(e, dx / d, dy / d, dz / d);
    if (cd > 0) images.push({ kind: "lamp", pos: reflectPoint(p, [e.x, e.y, e.z]), candela: cd, angle: coneFor(p, d), kelvin });
  }

  // the sky through each window, onto the glass
  const lum = windowLuminance(setup.skyLux);
  for (const a of aps) {
    const f = wallFrame(room, a.wall);
    const v = skyLuxOn(a.rect, a.openness, f, lum, p);
    lux += v;
    mix(colour, DAYLIGHT_K, v);
    if (v > 0) {
      // the window seen in the glass: a second window behind the mirror, shining out through it
      const u = (a.rect.x0 + a.rect.x1) / 2;
      const c: [number, number, number] = [f.originX + f.dirX * u, (a.rect.y0 + a.rect.y1) / 2, f.originZ + f.dirZ * u];
      const dx = p.x - c[0], dy = p.y - c[1], dz = p.z - c[2];
      const d = Math.hypot(dx, dy, dz);
      const cosW = (dx * f.normalX + dz * f.normalZ) / d;
      const areaM2 = ((a.rect.x1 - a.rect.x0) * (a.rect.y1 - a.rect.y0)) / 10000;
      const cd = MIRROR_REFLECTANCE * lum * a.openness * areaM2 * Math.max(0, cosW);
      if (cd > 0) images.push({ kind: "window", pos: reflectPoint(p, c), candela: cd, angle: coneFor(p, d), kelvin: DAYLIGHT_K });
    }
    // the sun, on whatever share of the glass it falls on through this window
    const sunIn = setup.sunLux * GLASS_T;
    const cos = setup.sunDir[0] * p.n[0] + setup.sunDir[1] * p.n[1] + setup.sunDir[2] * p.n[2];
    if (sunIn > 0 && cos > 0) {
      const share = sunlitShare(p, (x, y, z) => inSunThrough(a, f, setup, x, z, y));
      const s = Math.min(MIRROR_SUN_MAX_LUX, sunIn * cos * (a.closesFrom ? 1 : a.openness)) * share;
      lux += s;
      mix(colour, SUN_K, s);
      if (s > 0) {
        // sunlight bounced off the glass: a beam the size of the mirror, thrown back into the room
        const [sx, sy, sz] = setup.sunDir;
        const back = reflectPoint({ ...p, x: 0, y: 0, z: 0 }, [sx, sy, sz]); // where the reflected sun appears to be
        const pos: [number, number, number] = [p.x + back[0] * SUN_IMAGE_CM, p.y + back[1] * SUN_IMAGE_CM, p.z + back[2] * SUN_IMAGE_CM];
        // same lux in the beam as on the glass (it's a parallel beam), so candela = lux × distance² (m)
        const cd = MIRROR_REFLECTANCE * Math.min(MIRROR_SUN_MAX_LUX, s / cos) * (SUN_IMAGE_CM / 100) ** 2;
        images.push({ kind: "sun", pos, candela: cd, angle: coneFor(p, SUN_IMAGE_CM), kelvin: SUN_K });
      }
    }
  }

  const norm = (c: [number, number, number]): [number, number, number] => {
    const m = Math.max(c[0], c[1], c[2]);
    return m > 0 ? [c[0] / m, c[1] / m, c[2] / m] : [1, 1, 1];
  };
  // strongest first, by the light they put back at the mirror's distance
  images.sort((a, b) => b.candela / dist2(b, p) - a.candela / dist2(a, p));
  // too many to shine one by one: the weakest join the even glow, so no light goes missing
  let rest = 0;
  for (const i of images.splice(most)) {
    const v = i.candela / dist2(i, p) / MIRROR_REFLECTANCE;
    rest += v;
    mix(diffuse, i.kelvin, v);
  }
  return {
    lux,
    luminance: (MIRROR_REFLECTANCE * lux) / Math.PI,
    rgb: norm(colour),
    diffuseLuminance: (MIRROR_REFLECTANCE * (dayBounce + lampBounce + rest)) / Math.PI,
    diffuseRgb: norm(diffuse),
    images,
  };
}

/** Lux from the sky seen through one window, on a surface at pose p. */
function skyLuxOn(
  rect: { x0: number; x1: number; y0: number; y1: number },
  openness: number,
  f: ReturnType<typeof wallFrame>,
  luminance: number,
  p: MirrorPose,
): number {
  const Lw = luminance * openness;
  if (Lw <= 0) return 0;
  const w = rect.x1 - rect.x0;
  const h = rect.y1 - rect.y0;
  const nu = Math.max(2, Math.min(10, Math.ceil(w / 25)));
  const nv = Math.max(2, Math.min(10, Math.ceil(h / 25)));
  const dA = ((w / nu) * (h / nv)) / 10000;
  let e = 0;
  for (let i = 0; i < nu; i++) {
    const u = rect.x0 + ((i + 0.5) * w) / nu;
    const gx = f.originX + f.dirX * u;
    const gz = f.originZ + f.dirZ * u;
    for (let j = 0; j < nv; j++) {
      const gy = rect.y0 + ((j + 0.5) * h) / nv;
      // from the glass of the mirror to the window pane, metres
      const dx = (gx - p.x) / 100;
      const dy = (gy - p.y) / 100;
      const dz = (gz - p.z) / 100;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 1e-4) continue;
      const d = Math.sqrt(d2);
      const cosR = (dx * p.n[0] + dy * p.n[1] + dz * p.n[2]) / d; // the mirror faces the pane
      const cosW = -(dx * f.normalX + dz * f.normalZ) / d; // the pane faces the mirror (window normal points into the room)
      if (cosR <= 0 || cosW <= 0) continue;
      e += (Lw * cosR * cosW * dA) / d2;
    }
  }
  return e;
}

const dist2 = (i: MirrorImage, p: MirrorPose) => ((i.pos[0] - p.x) ** 2 + (i.pos[1] - p.y) ** 2 + (i.pos[2] - p.z) ** 2) / 10000;

/** Share of the glass (sampled on a 5 × 5 grid) where `lit` is true. */
function sunlitShare(p: MirrorPose, lit: (x: number, y: number, z: number) => boolean): number {
  const w = p.w ?? 0;
  const h = p.h ?? 0;
  // along the glass horizontally: the plan normal turned a quarter
  const hl = Math.hypot(p.n[0], p.n[2]) || 1;
  const ux = -p.n[2] / hl;
  const uz = p.n[0] / hl;
  const N = w > 0 || h > 0 ? 5 : 1;
  let n = 0;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const du = N > 1 ? (i / (N - 1) - 0.5) * w * 0.9 : 0;
      const dv = N > 1 ? (j / (N - 1) - 0.5) * h * 0.9 : 0;
      if (lit(p.x + ux * du, p.y + dv, p.z + uz * du)) n++;
    }
  }
  return n / (N * N);
}
