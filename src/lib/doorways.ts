import type { ArchitecturalFeature, DoorFeature, Room, RoomLighting, WindowFeature } from "./types";
import type { Rect } from "./geometry/room";
import { houseRect } from "./house";
import { isShareable, otherSide } from "./sharedDoors";
import { DOOR_GLASS, GLASS_T, REFLECTANCE, SKY_VERTICAL, apertures, daylightBounce, type DaylightSetup } from "./realisticLight";
import { bounceLux, emittersOf } from "./lightMap";
import { isGarden } from "./garden/boundaries";
import { NIGHT_LUX, lampLux } from "./garden/outdoorLight";
import { surfaceM2 } from "./geometry/shape";
import { isLight, lightOf } from "./lighting";

/**
 * Doorways into the next room: doors (and French or sliding doors) shared
 * with another room in the house. Open one, or look through its glass, and
 * you see that room as it is, lit by its own lights and windows, and its
 * light comes through into this room.
 *
 * The next room's light is treated as a glowing panel filling the doorway:
 * its walls and ceiling have a luminance of bounce / π (the even, bounced
 * light in the room times the walls' reflectance, over π), and the doorway
 * lets through as much of that as is open, plus what gets through any glass.
 */

export type DoorLike = DoorFeature | WindowFeature;

/** Lining of a door frame, as the 3D model builds it. */
const LINING = 2;

/** How much of a door's opening is open (0..1) and how much is glass when shut (0..1). */
export function doorOpening(f: DoorLike): { open: number; glass: number } {
  if (f.type === "door") {
    const deg = Math.min(90, Math.max(0, f.openAngleDeg));
    if (f.garage) return { open: deg / 90, glass: 0 };
    // the gap at the free edge grows as 1 - cos; light also gets round the edge of the leaf
    const open = deg <= 0 ? 0 : Math.min(1, 1 - Math.cos((deg * Math.PI) / 180) + 0.15 * Math.sin((deg * Math.PI) / 180));
    const g = f.glazing && f.glazing !== "none" ? DOOR_GLASS[f.glazing] : null;
    return { open, glass: g ? g.w * (g.y1 - g.y0) : 0 };
  }
  const leaves = Math.max(1, f.leaves ?? 2);
  if (f.style === "slidingDoors") {
    const pct = Math.min(100, Math.max(0, f.openAngleDeg ?? 0)) / 100;
    return { open: (pct * (leaves - 1)) / leaves, glass: 0.82 };
  }
  const deg = Math.min(90, Math.max(0, f.openAngleDeg ?? 0));
  return { open: Math.min(1, deg / 90), glass: 0.75 };
}

/** Share of the doorway's light that comes through (open part, plus the glass in the shut part). */
export function doorTransmission(f: DoorLike): number {
  const { open, glass } = doorOpening(f);
  return open + (1 - open) * glass * GLASS_T;
}

/** Can you see through it: open, ajar, or glazed. */
export const seeThrough = (f: DoorLike) => {
  const { open, glass } = doorOpening(f);
  return open > 0 || glass > 0;
};

/** Is it open (or ajar)? */
export const isOpen = (f: DoorLike) => doorOpening(f).open > 0;

/** The clear opening of a doorway on its wall, wall-local cm. */
export function openingOf(f: DoorLike): Rect {
  if (f.type === "door") return { x0: f.offsetCm + LINING, x1: f.offsetCm + f.widthCm - LINING, y0: f.elevationCm, y1: f.elevationCm + f.heightCm - LINING };
  return { x0: f.offsetCm, x1: f.offsetCm + f.widthCm, y0: f.elevationCm, y1: f.elevationCm + f.heightCm };
}

/** Every door, French door and sliding door in a room that opens and closes. */
export function doorsOf(room: Pick<Room, "features">): DoorLike[] {
  return (room.features as ArchitecturalFeature[]).filter((f): f is DoorLike => f.type === "door" || (f.type === "window" && (f.style === "frenchDoors" || f.style === "slidingDoors")));
}

/** The angle (or per cent for sliding doors) that counts as fully open. */
export const OPEN_VALUE = (f: DoorLike) => (f.type === "window" && f.style === "slidingDoors" ? 100 : 90);

/* ------------------------------ The house frame ------------------------------ */

/** Turn a plan vector by `deg` the way three.js turns about Y (rotation.y = deg). */
export function turnY(x: number, z: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: x * c + z * s, z: -x * s + z * c };
}

/**
 * Where the next room sits when this room is drawn on its own (centred on the
 * origin, unturned): its centre (cm, from this room's centre) and the turn
 * (degrees, three.js rotation.y) to draw it with.
 */
export function placeNextTo(room: Pick<Room, "lengthCm" | "widthCm" | "house">, next: Pick<Room, "lengthCm" | "widthCm" | "house">) {
  const a = houseRect(room);
  const b = houseRect(next);
  const d = { x: (b.x0 + b.x1) / 2 - (a.x0 + a.x1) / 2, z: (b.z0 + b.z1) / 2 - (a.z0 + a.z1) / 2 };
  // the house turns a room by rotation.y = -rotationDeg; undo this room's turn
  const at = turnY(d.x, d.z, room.house.rotationDeg);
  return { x: at.x, z: at.z, turnDeg: -(next.house.rotationDeg - room.house.rotationDeg) };
}

/**
 * The next room's lighting at the same moment as this room: the same daylight
 * and sun (it's the same house), with its own lights and dimmers.
 */
export function sameMoment(next: RoomLighting, here: RoomLighting): RoomLighting {
  return { ...next, daylight: here.daylight, sunAzimuthDeg: here.sunAzimuthDeg, sunElevationDeg: here.sunElevationDeg, sunKelvin: here.sunKelvin, sunTime: here.sunTime };
}

/** This room's daylight setup seen from the next room (its sun direction turned into that room's plan). */
export function setupFor(setup: DaylightSetup, turnDeg: number): DaylightSetup {
  const [x, y, z] = setup.sunDir;
  // the next room is drawn turned by turnDeg; a direction in this room's plan turns back by -turnDeg into its plan
  const t = turnY(x, z, -turnDeg);
  return { ...setup, sunDir: [t.x, y, t.z] };
}

/* ------------------------------ Light coming through ------------------------------ */

export interface RoomGlow {
  /** Luminance of the room's walls and ceiling, cd/m². */
  luminance: number;
  /** Colour temperature of that light. */
  kelvin: number;
}

/** How bright a room looks from its doorway: the even light in it, as luminance. */
export function roomGlow(room: Room, lighting: RoomLighting, setup: DaylightSetup | null): RoomGlow {
  if (isGarden(room)) {
    // outdoors there's no ceiling to bounce light: what you see is the sky and the lit ground
    const lamps = lampLux(room.furniture, lighting, (room.lengthCm * room.widthCm) / 10000) * 0.3;
    const day = setup ? SKY_VERTICAL * Math.max(setup.skyLux, NIGHT_LUX) : 0;
    return { luminance: (day + lamps) / Math.PI, kelvin: day > lamps ? 6000 : 2500 };
  }
  const day = setup ? daylightBounce(room, setup, apertures(room)) : 0;
  const emitters = emittersOf(room, lighting);
  const lamps = bounceLux(room, emitters);
  let lm = 0;
  let k = 0;
  for (const p of room.furniture) {
    const e = emitters.filter((x) => x.id === p.id).reduce((n, x) => n + x.lumens, 0);
    if (e > 0) {
      lm += e;
      k += e * (isLight(p) ? lightOf(p).kelvin : 6500);
    }
  }
  const lampK = lm > 0 ? k / lm : 2700;
  const total = day + lamps;
  const kelvin = total > 0 ? (day * 5600 + lamps * lampK) / total : 4000;
  return { luminance: total / Math.PI, kelvin };
}

export interface Doorway {
  feature: DoorLike;
  /** The same door as the next room holds it. */
  twin: DoorLike;
  next: Room;
  /** The next room's lighting at this moment. */
  lighting: RoomLighting;
  /** Clear opening on this room's wall, wall-local cm. */
  rect: Rect;
  /** Share of the next room's light that gets through, 0..1. */
  transmission: number;
  seeThrough: boolean;
  glow: RoomGlow;
  /** Where the next room is drawn from this room's centre (cm) and how it's turned. */
  place: { x: number; z: number; turnDeg: number };
}

/** Every doorway from this room into another room in the house. */
export function doorwaysOf(room: Room, rooms: Room[], setup: DaylightSetup | null): Doorway[] {
  const out: Doorway[] = [];
  for (const f of room.features) {
    if (!f.sharedId || !isShareable(f)) continue;
    const next = rooms.find((r) => r.id !== room.id && r.projectId === room.projectId && r.features.some((x) => x.sharedId === f.sharedId));
    if (!next) continue;
    const twin = next.features.find((x) => x.sharedId === f.sharedId) as DoorLike;
    const place = placeNextTo(room, next);
    const lighting = sameMoment(next.lighting, room.lighting);
    out.push({
      feature: f,
      twin,
      next,
      lighting,
      rect: openingOf(f),
      // the glass of a door to the garden already counts as a window; only the open part is extra
      transmission: isGarden(next) ? doorOpening(f).open * (1 - GLASS_T * doorOpening(f).glass) : doorTransmission(f),
      seeThrough: seeThrough(f),
      glow: roomGlow(next, lighting, setup && setupFor(setup, place.turnDeg)),
      place,
    });
  }
  return isGarden(room) ? out : [...out, ...windowsOntoGarden(room, rooms, setup)];
}

/** Windows that look onto a garden of this home: you see the garden through them. Their daylight is already counted as a window's. */
function windowsOntoGarden(room: Room, rooms: Room[], setup: DaylightSetup | null): Doorway[] {
  const gardens = rooms.filter((r) => r.projectId === room.projectId && isGarden(r));
  if (!gardens.length) return [];
  const out: Doorway[] = [];
  for (const f of room.features) {
    if (f.type !== "window" || f.sharedId) continue;
    const side = otherSide(room, f, gardens);
    if (!side) continue;
    const next = side.room;
    const place = placeNextTo(room, next);
    const lighting = sameMoment(next.lighting, room.lighting);
    out.push({
      feature: f,
      twin: { ...f, wall: side.wall, offsetCm: side.offsetCm },
      next,
      lighting,
      rect: openingOf(f),
      transmission: 0,
      seeThrough: true,
      glow: roomGlow(next, lighting, setup && setupFor(setup, place.turnDeg)),
      place,
    });
  }
  return out;
}

/** Light area of a doorway, m². */
export const doorwayM2 = (d: Pick<Doorway, "rect">) => ((d.rect.x1 - d.rect.x0) * (d.rect.y1 - d.rect.y0)) / 10000;

/**
 * Light from the next rooms spread evenly round this one (lux), the same way
 * daylight and lamps are bounced: what comes through the doorway, reflected
 * off pale walls and ceiling again and again.
 */
export function doorwayBounce(room: Room, doorways: Doorway[]): number {
  let flux = 0;
  for (const d of doorways) flux += Math.PI * d.glow.luminance * doorwayM2(d) * d.transmission;
  return (flux * REFLECTANCE) / (surfaceM2(room) * (1 - REFLECTANCE));
}
