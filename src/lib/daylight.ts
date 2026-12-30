import type { ArchitecturalFeature, Room, RoomCompass, Season, WallId, WindowDressing, WindowDressingKind } from "./types";
import { glassLets } from "./joineryChoices";
import { blackedOut, blackoutStops } from "./blackout";
import { surfaceM2, wallById, type ShapeRoom } from "./geometry/shape";

/**
 * Daylight and orientation: which way the room faces, where the sun is, and
 * how much daylight the windows let in with their curtains and blinds.
 */

/** Bearing each wall looks out towards when the plan's top is north. */
const WALL_OUT: Record<string, number> = { north: 0, east: 90, south: 180, west: 270 };

export const norm360 = (d: number) => ((d % 360) + 360) % 360;

/** Which way a wall looks out of the room, clockwise from the plan's top (degrees). */
export function wallOutDeg(wall: WallId, room?: ShapeRoom): number {
  const w = room ? wallById(room, wall) : undefined;
  if (w) return norm360(Math.round(((Math.atan2(-w.normal.x, w.normal.z) * 180) / Math.PI) * 10) / 10);
  return WALL_OUT[wall] ?? 0;
}

/** The compass bearing of the plan's "up" (the north wall's outward direction). 0 when no compass is set. */
export function planUpBearing(compass: RoomCompass | undefined, room?: ShapeRoom): number {
  return compass ? norm360(compass.bearingDeg - wallOutDeg(compass.wall, room)) : 0;
}

/** The compass bearing a wall faces, looking out. */
export function wallBearing(compass: RoomCompass | undefined, wall: WallId, room?: ShapeRoom): number {
  return norm360(planUpBearing(compass, room) + wallOutDeg(wall, room));
}

/** Sun azimuth relative to the plan (clockwise from the plan's top), from a true compass azimuth. */
export function sunPlanAzimuth(sunCompassDeg: number, compass: RoomCompass | undefined, room?: ShapeRoom): number {
  return norm360(sunCompassDeg - planUpBearing(compass, room));
}

const POINTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const compassPoint = (deg: number) => POINTS[Math.round(norm360(deg) / 22.5) % 16];

/**
 * Where the sun is (azimuth clockwise from north, elevation above the horizon)
 * on the 15th of a month at a local solar hour, for a latitude (UK by default).
 * Standard declination / hour-angle formulas, good to a degree or two.
 */
export function sunPosition(month: number, hour: number, latDeg = 51.5): { azimuthDeg: number; elevationDeg: number } {
  const day = Math.round(30.4 * (month - 1) + 15);
  const decl = (23.44 * Math.PI) / 180 * Math.sin(((2 * Math.PI) / 365) * (day - 81));
  const lat = (latDeg * Math.PI) / 180;
  const ha = ((hour - 12) * 15 * Math.PI) / 180;
  const sinEl = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
  const el = Math.asin(sinEl);
  const cosAz = (Math.sin(decl) - Math.sin(el) * Math.sin(lat)) / (Math.cos(el) * Math.cos(lat));
  let az = Math.acos(Math.max(-1, Math.min(1, cosAz)));
  if (ha > 0) az = 2 * Math.PI - az;
  return { azimuthDeg: Math.round((az * 180) / Math.PI), elevationDeg: Math.round((el * 180) / Math.PI) };
}

/** How much light a dressing stops when fully closed. */
export const DRESSING_BLOCK: Record<WindowDressingKind, number> = { none: 0, curtains: 0.95, sheers: 0.4, roman: 0.9, roller: 0.9, venetian: 0.8, vertical: 0.8, pleated: 0.85, shutters: 0.85 };

type Glazed = Extract<ArchitecturalFeature, { type: "window" | "bayWindow" }>;
const isGlazed = (f: ArchitecturalFeature): f is Glazed => f.type === "window" || f.type === "bayWindow";

/** Share of a window's light that gets past its curtains or blind, 0..1. */
export function windowOpenness(f: Glazed): number {
  return dressingOpenness(f.dressing);
}

/** Share of light a dressing lets through, including a blind hung inside curtains. */
export function dressingOpenness(d: WindowDressing | undefined): number {
  if (!d || d.kind === "none") return 1;
  const own = 1 - (Math.min(100, Math.max(0, d.closedPct)) / 100) * (blackoutStops(d) ?? DRESSING_BLOCK[d.kind]);
  return own * (d.blind ? dressingOpenness(d.blind) : 1);
}

/** Glass area (m²), how much of it is letting light in after curtains and blinds, and the share behind blackout fabric. */
export function glazing(room: Pick<Room, "features">) {
  let glass = 0;
  let open = 0;
  let black = 0;
  let lit = 0;
  for (const f of room.features) {
    if (!isGlazed(f)) continue;
    const a = (f.widthCm * f.heightCm) / 10000;
    glass += a;
    open += a * windowOpenness(f);
    lit += a * windowOpenness(f) * glassLets(f.glass);
    black += a * blackedOut(f.dressing);
  }
  return { glassM2: glass, openM2: open, /** as much clear glass as would let in the same light */ litM2: lit, openness: glass > 0 ? open / glass : 0, blackout: glass > 0 ? black / glass : 0 };
}

/**
 * Average daylight inside, lux, from the BRE average daylight factor:
 * DF = T·Aw·θ / (A·(1 − R²)), with clear double glazing (T 0.7), a typical
 * view of the sky (θ 65°), pale surfaces (R 0.5), under an overcast sky of
 * 10,000 lux scaled by the scene's daylight level.
 */
export function daylightLux(room: ShapeRoom & Pick<Room, "features" | "ceilingHeightCm">, daylight: number): { lux: number; dfPct: number } {
  const A = surfaceM2(room);
  const { litM2 } = glazing(room);
  const df = (0.7 * litM2 * 65) / (A * (1 - 0.25));
  return { lux: (df / 100) * 10000 * Math.min(1.5, Math.max(0, daylight)), dfPct: df };
}

export const SEASON_MONTH: Record<Season, number> = { winter: 12, spring: 4, summer: 6, autumn: 10 };
export const SEASON_LABEL: Record<Season, string> = { winter: "Winter", spring: "Spring", summer: "Summer", autumn: "Autumn" };

/** How high the sun is at a UK clock time (degrees; negative once it has set). */
export const sunHeight = (season: Season, clockHour: number) => sunPosition(SEASON_MONTH[season], clockHour - (season === "winter" ? 0 : 1)).elevationDeg;

/** Times of day people picture a garden at, by where the sun is rather than by the clock. */
export type DayMoment = "midday" | "golden" | "sunset" | "dusk" | "night";
export const DAY_MOMENTS: { id: DayMoment; label: string }[] = [
  { id: "midday", label: "Midday" },
  { id: "golden", label: "Golden hour" },
  { id: "sunset", label: "Sunset" },
  { id: "dusk", label: "Dusk" },
  { id: "night", label: "Night" },
];
const SUN_AT: Record<Exclude<DayMoment, "midday">, number> = { golden: 12, sunset: 1, dusk: -4, night: -9 };

/** The clock time of one of them, to the quarter hour: golden hour is before half past four in winter and after eight in June. */
export function momentHour(season: Season, moment: DayMoment): number {
  if (moment === "midday") return season === "winter" ? 12 : 13;
  let hour = 13;
  while (hour < 23.75 && sunHeight(season, hour) > SUN_AT[moment]) hour += 0.25;
  return hour;
}

/**
 * Daylight for a season and UK clock time: where the sun is, how bright the
 * day is and how warm its light looks. British Summer Time is allowed for
 * (clocks are an hour ahead of the sun from spring to autumn).
 */
export function seasonalSun(season: Season, clockHour: number) {
  const solar = clockHour - (season === "winter" ? 0 : 1);
  const { azimuthDeg, elevationDeg } = sunPosition(SEASON_MONTH[season], solar);
  // overcast-sky brightness rises quickly after sunrise and levels off by mid-morning
  const daylight = elevationDeg <= -6 ? 0 : elevationDeg <= 0 ? 0.04 * (1 + elevationDeg / 6) : Math.min(1.3, 0.12 + elevationDeg / 40);
  const sunKelvin = elevationDeg < 5 ? 2300 : elevationDeg < 15 ? 3500 : elevationDeg < 30 ? 4800 : 5800;
  const ambient = elevationDeg <= 0 ? 0.08 : Math.min(0.75, 0.25 + elevationDeg / 100);
  return { sunAzimuthDeg: azimuthDeg, sunElevationDeg: Math.max(2, Math.min(75, elevationDeg)), daylight, sunKelvin, ambient, up: elevationDeg > 0 };
}
