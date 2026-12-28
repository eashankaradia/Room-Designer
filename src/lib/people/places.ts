import type { FurniturePlacement, Room } from "../types";
import { dressingMirror } from "../furniture/dressingTable";
import { runToPiece, wardrobeLayout } from "../furniture/wardrobe";
import { seatsIn, type Seat } from "../furniture/people";
import { doorsOf, isOpen, type DoorLike } from "../doorways";
import { surfaceHeight } from "../geometry/furniture";
import { wallFrame, wallToPlan } from "../geometry/room";
import type { Pt } from "../geometry/shape";
import { chairMove, type ChairMove } from "./chairs";
import { lyingIn, type Lying } from "./lying";
import type { Floor, FloorRoom } from "./floor";

/** What there is to do in a room: seats, mirrors, doors and things to use, each with a place to stand that can be walked to. */

export interface Point extends Pt {
  y: number;
}

export interface SeatPlace extends Seat {
  id: string;
  /** Where you stand before sitting down. */
  stand: Pt;
  area: number;
  /** A chair that is moved to sit on it. */
  chair?: ChairMove;
}

export interface MirrorPlace {
  id: string;
  at: Point;
  /** Which way the glass faces. */
  normal: Pt;
  widthCm: number;
  /** Tall enough to see a whole outfit in. */
  full: boolean;
  stand: Pt;
  area: number;
}

export type Doing = "use" | "read" | "tend" | "cook" | "look" | "open";

export interface ThingPlace {
  id: string;
  doing: Doing;
  category?: FurniturePlacement["category"];
  /** What the hands or eyes go to. */
  at: Point;
  stand: Pt;
  area: number;
  /** For "open": what swings, as in liveOpen. */
  opens?: string;
}

export interface DoorPlace {
  id: string;
  handle: Point;
  stand: Pt;
  area: number;
  /** It is open already, so it gets closed and opened again. */
  open: boolean;
  /** How far it can be swung without hitting whoever opens it, 0 to 1. */
  most: number;
  /** Where to look once it is open. */
  through: Point;
}

export interface LyingPlace extends Lying {
  stand: Pt;
  area: number;
  /** Where they sit first, and facing which way. */
  edge: Pt;
  facing: number;
}

export interface Places {
  /** Beds, and sofas long enough to lie on. */
  lying: LyingPlace[];
  seats: SeatPlace[];
  mirrors: MirrorPlace[];
  things: ThingPlace[];
  doors: DoorPlace[];
}

/** From a piece's own frame (front +Z) to the plan. */
function toPlan(p: Pick<FurniturePlacement, "xCm" | "zCm" | "rotationDeg">, x: number, z: number): Pt {
  const a = (p.rotationDeg * Math.PI) / 180;
  return { x: p.xCm + x * Math.cos(a) - z * Math.sin(a), z: p.zCm + x * Math.sin(a) + z * Math.cos(a) };
}
const turned = (p: Pick<FurniturePlacement, "rotationDeg">, x: number, z: number) => toPlan({ xCm: 0, zCm: 0, rotationDeg: p.rotationDeg }, x, z);

/** The first of these places someone can stand, allowing a small step to the side. */
function standAt(floor: Floor, spots: Pt[], near = 12): { stand: Pt; area: number } | null {
  for (const s of spots) {
    const stand = floor.nearest(s, near);
    if (stand) return { stand, area: floor.areaAt(stand) };
  }
  return null;
}

export function seatPlaces(room: FloorRoom, floor: Floor): SeatPlace[] {
  const out: SeatPlace[] = [];
  seatsIn(room).forEach((s, i) => {
    const id = `${s.pieceId}:${i}`;
    const moves = chairMove(room, floor, s);
    if (moves?.stand) return void out.push({ ...s, id, stand: moves.stand, area: floor.areaAt(moves.stand), chair: moves.move });
    const a = (s.rotationDeg * Math.PI) / 180;
    const ahead = (f: number, side: number): Pt => ({ x: s.xCm - Math.sin(a) * f + Math.cos(a) * side, z: s.zCm + Math.cos(a) * f + Math.sin(a) * side });
    // in front if there's room, otherwise from the side (a chair tucked under a table)
    const at = standAt(floor, [ahead(50, 0), ahead(62, 0), ahead(75, 0), ahead(15, 48), ahead(15, -48), ahead(0, 60), ahead(0, -60), ahead(45, 45), ahead(45, -45)], 14);
    if (at) out.push({ ...s, ...at, id, chair: moves?.move });
  });
  return out;
}

function mirrorPlaces(room: FloorRoom, floor: Floor): MirrorPlace[] {
  const out: MirrorPlace[] = [];
  const add = (id: string, at: Pt, normal: Pt, widthCm: number, y0: number, y1: number, clearCm: number) => {
    if (y1 < 110 || y0 > 175) return;
    const full = y0 < 65 && y1 > 135;
    const back = (full ? [135, 120, 150, 105, 90, 75] : [65, 55, 75, 90, 105]).map((d) => clearCm + d);
    const s = standAt(floor, back.map((d) => ({ x: at.x + normal.x * d, z: at.z + normal.z * d })), Math.min(18, widthCm / 3));
    if (s) out.push({ id, at: { ...at, y: (y0 + y1) / 2 }, normal, widthCm, full, ...s });
  };
  for (const f of room.furniture) {
    const n = turned(f, 0, 1);
    const front = toPlan(f, 0, f.depthCm / 2);
    if (f.category === "mirror" || f.category === "mirrorCabinet") add(f.id, front, n, f.widthCm, f.elevationCm, f.elevationCm + f.heightCm, 0);
    else if (f.category === "dressingTable") {
      const m = dressingMirror(f);
      if (m) add(f.id, front, n, m.w, f.elevationCm + m.y, f.elevationCm + m.y + m.h, 0);
    } else if (f.category === "wardrobe") {
      const lay = wardrobeLayout(f);
      for (const run of lay.runs)
        for (const d of run.doors) {
          if (d.style !== "mirror" || (d.open && d.hinge !== "slide")) continue;
          const c = runToPiece(run, (d.x0 + d.x1) / 2 + d.slideBy, run.depth / 2);
          const o = runToPiece({ cx: 0, cz: 0, yaw: run.yaw }, 0, 1);
          add(`${f.id}:${d.index}`, toPlan(f, c.x, c.z), turned(f, o.x, o.z), d.x1 - d.x0, f.elevationCm + lay.doorY0, f.elevationCm + lay.doorY1, 0);
        }
    }
  }
  return out;
}

const DOING: Partial<Record<FurniturePlacement["category"], Doing>> = {
  bookcase: "read",
  shelf: "use",
  plant: "tend",
  tv: "look",
  wallArt: "look",
  tvUnit: "use",
  sideboard: "use",
  cabinet: "use",
  chestOfDrawers: "use",
  bedsideTable: "use",
  sideTable: "use",
  desk: "use",
  dressingTable: "use",
  dressingRoom: "use",
  kitchenBase: "cook",
  kitchenTall: "use",
  worktop: "cook",
  appliance: "use",
  bathroomSink: "cook",
  decoration: "use",
};

function thingPlaces(room: FloorRoom, floor: Floor): ThingPlace[] {
  const out: ThingPlace[] = [];
  for (const f of room.furniture) {
    if (f.category === "wardrobe") {
      out.push(...wardrobeThings(f, floor));
      continue;
    }
    const doing = f.category === "garden" ? (f.params.garden === "bbq" || f.params.garden === "kettleBbq" || f.params.garden === "pizzaOven" ? "cook" : ["flowers", "lavender", "hydrangea", "raisedBed", "planter", "shrub", "birdBath"].includes(f.params.garden ?? "") ? "tend" : undefined) : f.category === "appliance" && ["cooker", "hob"].includes(f.params.appliance ?? "") ? "cook" : DOING[f.category];
    if (!doing || (f.category === "dressingRoom" && f.params.dressing === "chaise")) continue;
    const top = f.elevationCm + (f.category === "tv" || f.category === "wallArt" ? f.heightCm / 2 : Math.min(f.heightCm, surfaceHeight(f)));
    if (f.elevationCm > 190) continue;
    const w = f.widthCm / 2;
    const d = f.depthCm / 2;
    if (doing === "look") {
      const far = f.category === "tv" ? 190 : 120;
      const s = standAt(floor, [far, far - 30, far + 40, 80].map((n) => toPlan(f, 0, d + n)), 20);
      if (s) out.push({ id: f.id, doing, category: f.category, at: { ...toPlan(f, 0, d), y: top }, ...s });
      continue;
    }
    // the front, or any side of something that stands clear of the walls
    const y = Math.min(130, Math.max(70, top));
    const all = doing === "tend" || f.category === "decoration" || f.category === "sideTable";
    const reach = 32;
    const along = Math.max(0, w - 30);
    const sides: Array<[Pt, Pt]> = [
      [toPlan(f, 0, d + reach), toPlan(f, 0, d - 6)],
      [toPlan(f, along, d + reach), toPlan(f, along, d - 6)],
      [toPlan(f, -along, d + reach), toPlan(f, -along, d - 6)],
      ...(all ? ([[toPlan(f, w + reach, 0), toPlan(f, w - 6, 0)], [toPlan(f, -w - reach, 0), toPlan(f, -w + 6, 0)], [toPlan(f, 0, -d - reach), toPlan(f, 0, -d + 6)]] as Array<[Pt, Pt]>) : []),
    ];
    for (const [spot, hand] of sides) {
      const s = standAt(floor, [spot], 10);
      if (!s) continue;
      out.push({ id: f.id, doing, category: f.category, at: { ...hand, y }, ...s });
      break;
    }
  }
  // looking out of a window
  for (const f of room.features) {
    if (f.type !== "window" || (f.style && f.style !== "window" && f.style !== "glassWall")) continue;
    const frame = wallFrame(room, f.wall);
    const u = f.offsetCm + f.widthCm / 2;
    const s = standAt(floor, [40, 55, 75].map((n) => wallToPlan(frame, u, n)), 15);
    if (s) out.push({ id: f.id, doing: "look", at: { ...wallToPlan(frame, u, -300), y: 120 }, ...s });
  }
  return out;
}

/** Hinged wardrobe doors that can be opened by someone standing clear of them. Mirrored ones stay shut: a moving mirror is slow to draw. */
function wardrobeThings(f: FurniturePlacement, floor: Floor): ThingPlace[] {
  const lay = wardrobeLayout(f);
  const out: ThingPlace[] = [];
  for (const run of lay.runs)
    for (const d of run.doors) {
      if (d.hinge === "slide" || d.open || d.style === "mirror") continue;
      const edge = d.hinge === "left" ? d.x1 - 5 : d.x0 + 5;
      const away = d.hinge === "left" ? 1 : -1;
      const spot = (x: number, z: number) => {
        const c = runToPiece(run, x, run.depth / 2 + z);
        return toPlan(f, c.x, c.z);
      };
      const s = standAt(floor, [spot(edge + away * 12, 48), spot(edge + away * 4, 55)], 8);
      if (s) out.push({ id: `${f.id}:${d.index}`, doing: "open", category: f.category, at: { ...spot(edge, 3), y: f.elevationCm + Math.max(lay.doorY0 + 12, Math.min(lay.doorY1 - 12, 105)) }, opens: `${f.id}:${d.index}`, ...s });
    }
  return out;
}

function doorPlaces(room: FloorRoom, floor: Floor): DoorPlace[] {
  const out: DoorPlace[] = [];
  const add = (f: DoorLike) => {
    // too big to open by hand in passing
    if (f.type === "door" && f.garage) return;
    const frame = wallFrame(room, f.wall);
    const x0 = f.offsetCm;
    const x1 = x0 + f.widthCm;
    const two = f.type === "window" ? f.style === "frenchDoors" && f.leaves !== 1 : f.leaves === 2;
    const sliding = f.type === "window" && f.style === "slidingDoors";
    const hinge = f.type === "door" && !two ? f.hinge : "left";
    const into = !sliding && f.swing === "inward";
    const leaf = two || sliding ? f.widthCm / 2 : f.widthCm;
    const latch = two || sliding ? (x0 + x1) / 2 : hinge === "left" ? x1 - 9 : x0 + 9;
    const away = hinge === "left" ? 1 : -1;
    const open = isOpen(f);
    // beside the handle, out of the way of a leaf that swings in; or straight in front of one that doesn't
    const beside = [wallToPlan(frame, latch + away * 38, 34), wallToPlan(frame, latch + away * 32, 46)];
    const front = [wallToPlan(frame, latch - away * 8, 46), wallToPlan(frame, latch - away * 8, 58)];
    const clear = into && !two ? standAt(floor, beside, 8) : null;
    const s = clear ?? standAt(floor, front, 14);
    if (!s) return;
    out.push({
      id: f.id,
      handle: { ...wallToPlan(frame, latch, into ? 5 : 2), y: 100 },
      ...s,
      open,
      most: into && !clear ? Math.min(0.35, Math.max(0.2, 20 / leaf)) : 1,
      through: { ...wallToPlan(frame, (x0 + x1) / 2, -250), y: 140 },
    });
  };
  doorsOf(room as Room).forEach(add);
  return out;
}

function lyingPlaces(room: FloorRoom, floor: Floor): LyingPlace[] {
  return lyingIn(room).flatMap((l) => {
    for (const w of l.ways) {
      const s = standAt(floor, [w.stand], 18);
      if (s) return [{ ...l, ...s, edge: w.edge, facing: w.heading }];
    }
    return [];
  });
}

export function placesIn(room: FloorRoom, floor: Floor): Places {
  return { lying: lyingPlaces(room, floor), seats: seatPlaces(room, floor), mirrors: mirrorPlaces(room, floor), things: thingPlaces(room, floor), doors: doorPlaces(room, floor) };
}
