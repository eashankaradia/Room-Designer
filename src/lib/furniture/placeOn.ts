import type { FurnitureCategory, FurniturePlacement, Room } from "../types";
import { againstWall, footprint, holdsThings, isAccessory, partsOverlap, footprintParts, polygonsOverlap, surfaceHeight } from "../geometry/furniture";
import { sofaLayout } from "./sofa";
import { bathLayout } from "./bathroom";
import { isShelving, rowNames } from "./shelving";
import { canOpen, insideShelves } from "./storage";
import { fitsShelf as fitsSpace, hasInside, shelfUnder, standSpaces } from "../geometry/shelves";
import { tvInMediaWall } from "./mediaWallTv";
import { mountTvOnWall } from "./tvMount";
import { onItsStand, takesTv, tvInside } from "./tvPlaces";
import { isTvPanel, tvOnPanel } from "./tvPanel";
import { aimAcross, isProjector } from "./projection";
import { nearestWallTo, offWall } from "../geometry/wallPlace";

/**
 * Putting small things on other pieces: a cushion on the sofa, a lamp on the
 * bedside table, a TV on its unit, a plant on the sideboard. The piece goes onto
 * the target's top (or seat, or mattress), turned the same way, on a free spot
 * clear of anything already standing there.
 */

/** Pieces that usually sit on something else. */
export function sitsOnThings(p: Pick<FurniturePlacement, "category" | "params" | "heightCm">): boolean {
  if (isAccessory(p)) return true;
  if (p.category === "tv") return true;
  if (p.category === "plant") return p.heightCm <= 100 && !p.params.hanging;
  if (p.category === "lighting") return p.params.lamp === "table";
  if (p.category === "bin") return p.heightCm <= 35;
  if (p.category === "other") return p.heightCm <= 60;
  return false;
}

/** Things that hang on a wall but can stand on a shelf instead. */
const canLean = (p: Pick<FurniturePlacement, "category">) => p.category === "wallArt" || p.category === "mirror";

/** Fixed in place, laid on the floor, hung up or alive: these never go on a shelf, whatever their size. */
const NEVER_ON_SHELVES = new Set<FurnitureCategory>(["person", "curtains", "rug", "doormat", "car", "staircase", "mediaWall", "tvPanel", "shelf", "kitchenWall", "worktop", "mirrorCabinet", "toilet", "bath", "shower", "bathroomSink", "gardenArea", "gardenWall"]);

/** Could it stand on a shelf it fits on? Anything loose can: a stool, a box, a big plant, a picture leaning at the back. */
function canGoOnShelves(p: FurniturePlacement): boolean {
  if (sitsOnThings(p) || canLean(p)) return true;
  if (NEVER_ON_SHELVES.has(p.category) || p.params.mount === "wall" || p.params.hanging || p.category === "tv") return false;
  if (p.category === "lighting") return p.params.lamp === "floor";
  return !(p.category === "appliance" && p.params.appliance === "extractor");
}

/** The piece as it is when it stands on something: a picture or mirror comes off the wall and leans at the back, and a TV gets its stand. */
function standing(p: FurniturePlacement): FurniturePlacement {
  if (p.category === "tv") return onItsStand(p);
  if (!canLean(p) || p.params.mount === "leaning") return p;
  return { ...p, params: { ...p.params, mount: "leaning" }, ...(p.category === "mirror" ? { depthCm: Math.max(p.depthCm, Math.round(p.heightCm * 0.14)) } : {}) };
}

const fitsAShelf = (p: FurniturePlacement, t: FurniturePlacement) => standSpaces(t).some((s) => fitsSpace(p, s));

/** Can this go on (or in) that piece? */
export function goesOn(item: FurniturePlacement, t: FurniturePlacement, furniture: FurniturePlacement[]): boolean {
  // a TV hangs in the alcove (or on the front), whatever its size, unless another is there
  if (item.category === "tv" && t.category === "mediaWall") return item.id !== t.id && (tvInMediaWall(t, furniture)?.id ?? item.id) === item.id;
  // or on a TV panel with no TV on it yet
  if (item.category === "tv" && isTvPanel(t)) return (tvOnPanel(t, furniture)?.id ?? item.id) === item.id;
  if (item.id === t.id || !isSurface(t, item)) return false;
  if (isShelving(t) && canGoOnShelves(item) && fitsAShelf(standing(item), t)) return true;
  // small things go on anything with a top, but a media wall has none
  return sitsOnThings(item) && t.category !== "mediaWall";
}

const NOT_SURFACES = new Set<FurnitureCategory>(["rug", "doormat", "lighting", "curtains", "person", "wallArt", "mirror", "mirrorCabinet", "kitchenWall", "tv", "monitor", "laptop", "cushion", "decoration", "plant", "tvPanel", "staircase", "officeChair", "diningChair", "barStool", "shower", "gardenArea", "gardenWall", "car"]);

/** Can things be put on this piece (or this one: put there on purpose, things also go on a fridge or a floating unit, and a TV on a chair)? */
export function isSurface(o: FurniturePlacement, item?: Pick<FurniturePlacement, "category">): boolean {
  if (item && takesTv(o) && (item.category === "tv" || !["diningChair", "barStool", "officeChair"].includes(o.category))) return true;
  if (NOT_SURFACES.has(o.category)) return false;
  if (isShelving(o)) return true;
  if (o.category === "mediaWall") return false;
  if (o.params.mount === "wall") return false;
  if (!holdsThings(o)) return false;
  if (o.category === "appliance") return ["washer", "dryer", "dishwasher", "cooker"].includes(o.params.appliance ?? "");
  return true;
}

/** Can this go on one of the shelves behind the doors of `t` (a cupboard or wardrobe)? A TV can when any size of it would (see tvInside). */
export const fitsInside = (item: FurniturePlacement, t: FurniturePlacement, furniture: FurniturePlacement[] = []): boolean =>
  item.category === "tv" ? !!tvInside(item, t, furniture) : item.id !== t.id && canGoOnShelves(item) && !canLean(item) && insideShelves(t).some((s) => fitsShelf(item, s));
const fitsShelf = (item: FurniturePlacement, s: { x0: number; x1: number; z0: number; z1: number; clear: number }) => item.heightCm <= s.clear + 0.5 && item.widthCm <= s.x1 - s.x0 + 0.5 && item.depthCm <= s.z1 - s.z0 + 2;

/** Where on a piece something goes: a shelf counted from the bottom, or any free one behind its doors. */
export type Where = number | "inside";

/** Height of the top things rest on, above the piece's own base: a sofa's seat, a bed's mattress, a table's top. */
export function restingTop(t: FurniturePlacement): number {
  if (t.category === "sofa" || t.category === "armchair") return sofaLayout(t).seatHeight;
  if (t.category === "bed") return Math.min(32, t.heightCm * 0.3) + 22 + 4;
  return surfaceHeight(t);
}

interface Spot {
  /** Local position on the target (target frame, front +Z), turn relative to the target, height of the surface. */
  x: number;
  z: number;
  turn: number;
  y: number;
}

/** Where a piece could go on a target, best first. */
function spotsOn(item: FurniturePlacement, t: FurniturePlacement, row?: Where): Spot[] {
  if (isShelving(t) || (row !== undefined && hasInside(t))) return shelfSpots(item, t, row);
  const iw = item.widthCm;
  const id = item.depthCm;
  if (t.category === "sofa" || t.category === "armchair") {
    const lay = sofaLayout(t);
    const y = lay.seatHeight;
    const spots: Spot[] = [];
    for (const s of lay.seats) {
      const cx = (s.rect.x0 + s.rect.x1) / 2;
      const cz = (s.rect.z0 + s.rect.z1) / 2;
      if (item.category !== "cushion") spots.push({ x: cx, z: cz, turn: 0, y });
      else if (s.facing === "front") spots.push({ x: cx, z: s.rect.z0 + id / 2 + 1, turn: 0, y }, { x: s.rect.x0 + iw / 2 + 2, z: s.rect.z0 + id / 2 + 1, turn: 0, y }, { x: s.rect.x1 - iw / 2 - 2, z: s.rect.z0 + id / 2 + 1, turn: 0, y });
      else if (s.facing === "towardLeft") spots.push({ x: s.rect.x1 - id / 2 - 1, z: cz, turn: 90, y });
      else spots.push({ x: s.rect.x0 + id / 2 + 1, z: cz, turn: -90, y });
    }
    return spots;
  }
  if (t.category === "bed") {
    const frameTop = Math.min(32, t.heightCm * 0.3);
    const mTop = frameTop + 22;
    const head = -t.depthCm / 2 + 8 + 2;
    if (item.category === "cushion") {
      const z = head + 42 + id / 2;
      const span = (t.widthCm - 12 - iw) / 2;
      return [0, -0.5, 0.5, -1, 1].map((f) => ({ x: f * span, z, turn: 0, y: mTop + 4 }));
    }
    return [{ x: 0, z: head + (t.depthCm - 20) * 0.55, turn: 0, y: mTop + 4 }];
  }
  const y = surfaceHeight(t);
  // the shelf at the end of a bath, not over the water; turned to lie along it when it's too wide to go across
  const end = t.category === "bath" ? bathLayout(t).shelf : null;
  if (end) {
    const [across, along] = [end.x1 - end.x0, end.z1 - end.z0];
    const turn = iw <= across ? 0 : 90;
    if (turn ? id <= across && iw <= along : id <= along) {
      // from the ends in, so that a second thing still has room
      const room = Math.max(0, (along - (turn ? iw : id)) / 2 - 2);
      return [-1, 1, 0, -0.6, 0.6, -0.3, 0.3].map((k) => ({ x: (end.x0 + end.x1) / 2, z: k * room, turn, y }));
    }
  }
  const hx = Math.max(0, (t.widthCm - iw) / 2);
  const hz = Math.max(0, (t.depthCm - id) / 2);
  const xs = [0, -0.6, 0.6, -1, 1, -0.3, 0.3, -0.85, 0.85];
  const zs = [0, -0.7, 0.7];
  return zs.flatMap((fz) => xs.map((fx) => ({ x: fx * hx, z: fz * hz, turn: 0, y })));
}

/**
 * Spots on shelving: along every shelf it fits on, the ones nearest eye level
 * first and the top of a unit last; only on the shelf `row` when that is asked for. Something too big for
 * every shelf goes on top.
 */
function shelfSpots(item: FurniturePlacement, t: FurniturePlacement, where?: Where): Spot[] {
  const all = where === "inside" ? standSpaces(t).filter((s) => fitsShelf(item, s) && s.clear !== Infinity) : standSpaces(t);
  const row = where === "inside" ? undefined : where;
  if (!all.length) return spotsOn(item, t);
  const asked = row === undefined ? all : all.filter((s) => s.row === row);
  const deep = asked.filter((s) => item.heightCm <= s.clear + 0.5 && item.widthCm <= s.x1 - s.x0 + 0.5);
  // where it doesn't stick out, if there is such a shelf
  const fit = deep.some((s) => fitsSpace(item, s)) ? deep.filter((s) => fitsSpace(item, s)) : deep;
  const from = fit.length ? fit : asked.filter((s) => s.y === Math.max(...asked.map((o) => o.y)));
  const EYE = 130;
  const inside = all.some((s) => s.clear !== Infinity);
  const off = (s: { y: number; clear: number }) => Math.abs(t.elevationCm + s.y - EYE) + (inside && s.clear === Infinity ? 1000 : 0);
  // moving to another shelf, it keeps its place along the shelf
  const r = (-t.rotationDeg * Math.PI) / 180;
  const here = (item.xCm - t.xCm) * Math.cos(r) - (item.zCm - t.zCm) * Math.sin(r);
  const keep = row !== undefined && shelfUnder(item, t);
  return [...from]
    .sort((a, b) => off(a) - off(b) || (keep ? Math.abs((a.x0 + a.x1) / 2 - here) - Math.abs((b.x0 + b.x1) / 2 - here) : Math.abs(a.x0 + a.x1) - Math.abs(b.x0 + b.x1)))
    .flatMap((s) => {
      const c = (s.x0 + s.x1) / 2;
      const hx = Math.max(0, (s.x1 - s.x0 - item.widthCm) / 2);
      const z = item.params.mount === "leaning" ? s.z0 + item.depthCm / 2 : (s.z0 + s.z1) / 2;
      const xs = [0, -0.6, 0.6, -1, 1, -0.3, 0.3, -0.85, 0.85].map((f) => c + f * hx);
      return (keep ? [Math.max(c - hx, Math.min(c + hx, here)), ...xs] : xs).map((x) => ({ x, z, turn: 0, y: s.y }));
    });
}

/** The shelves this piece could stand on, for picking one: null unless it is on shelving with more than one. */
export function shelfChoices(item: FurniturePlacement, on: FurniturePlacement | null): { row: number; options: Array<{ row: number; name: string }> } | null {
  if (!on || !(isShelving(on) || hasInside(on))) return null;
  const row = shelfUnder(item, on)?.row;
  if (row === undefined) return null;
  const spaces = standSpaces(on);
  const names = isShelving(on) ? rowNames(on) : [...insideShelves(on).map((s) => s.name), ...(spaces.some((s) => s.clear === Infinity) ? ["On top"] : [])];
  const options = names
    .map((name, i) => ({ row: i, name }))
    .filter((o) => o.row === row || spaces.some((s) => s.row === o.row && item.heightCm <= s.clear + 0.5));
  return options.length > 1 ? { row, options } : null;
}

const norm = (d: number) => Math.round((((d % 360) + 360) % 360) * 10) / 10;

function toWorld(t: FurniturePlacement, s: Spot) {
  const r = (t.rotationDeg * Math.PI) / 180;
  const c = Math.cos(r);
  const sn = Math.sin(r);
  return { xCm: Math.round((t.xCm + s.x * c - s.z * sn) * 10) / 10, zCm: Math.round((t.zCm + s.x * sn + s.z * c) * 10) / 10, rotationDeg: norm(t.rotationDeg + s.turn), elevationCm: Math.round((t.elevationCm + s.y) * 10) / 10 };
}

/** The patch that puts `item` on `target`: a free spot on its top (or on shelf `row`, or a free one inside), turned to match. */
export function placeOn(item: FurniturePlacement, target: FurniturePlacement, room: Pick<Room, "furniture">, row?: Where): Pick<FurniturePlacement, "xCm" | "zCm" | "rotationDeg" | "elevationCm"> {
  const tParts = footprintParts(target);
  const all = spotsOn(item, target, row);
  // the middle of an L-shaped piece is over nothing
  const over = tParts.length > 1 ? all.filter((s) => partsOverlap([footprint({ ...toWorld(target, s), widthCm: 2, depthCm: 2 })], tParts)) : all;
  const spots = over.length ? over : all;
  const there = room.furniture.filter((o) => o.id !== item.id && o.id !== target.id && o.elevationCm > target.elevationCm + 1 && partsOverlap(footprintParts(o), tParts));
  for (const s of spots) {
    const w = toWorld(target, s);
    // a picture leaning at the back wants nothing standing in front of it
    const front = item.params.mount === "leaning" ? 60 : 0;
    const poly = footprint({ ...item, ...w, widthCm: item.widthCm - 0.5, depthCm: item.depthCm - 0.5 + front });
    // on shelves, a TV or picture hanging in the space is in the way too
    const level = (o: FurniturePlacement) => Math.abs(o.elevationCm - w.elevationCm) < 5 || (isShelving(target) && o.elevationCm < w.elevationCm + item.heightCm && w.elevationCm < o.elevationCm + o.heightCm);
    const busy = there.some((o) => level(o) && footprintParts(o).some((q) => polygonsOverlap(poly, q)));
    if (!busy) return w;
  }
  return toWorld(target, spots[0]);
}

/** The whole change that puts `item` on `target`: as placeOn, with a TV hung in a media wall's alcove and a picture or mirror taken off the wall to lean on a shelf. */
export function putOn(item: FurniturePlacement, target: FurniturePlacement, room: Room, row?: Where): Partial<FurniturePlacement> {
  if (item.category === "tv" && target.category === "mediaWall" && row === undefined) return mountTvOnWall(item, room, { media: target.id }).patch;
  if (item.category === "tv" && isTvPanel(target)) return mountTvOnWall(item, room, { panel: target.id }).patch;
  const it = standing(item);
  const at = placeOn(it, target, room, row);
  // a projector shines across the room, not at the wall in front of its nose
  if (isProjector(it)) at.rotationDeg = aimAcross(room, { ...it, ...at });
  return { ...at, ...(it === item ? {} : { params: it.params, widthCm: it.widthCm, depthCm: it.depthCm, heightCm: it.heightCm }) };
}

/** What goes with putting `item` behind the doors of `target`: its own change, and the cupboard's, whose doors open and whose shelves come out for a TV that needs the room. */
export function putInside(item: FurniturePlacement, target: FurniturePlacement, room: Room): { patch: Partial<FurniturePlacement>; cupboard: Partial<FurniturePlacement> | null } {
  const fit = item.category === "tv" ? tvInside(item, target, room.furniture) : null;
  const it = fit?.tv ?? item;
  const into = fit?.cupboard ?? target;
  const size = it === item ? {} : { params: it.params, widthCm: it.widthCm, depthCm: it.depthCm, heightCm: it.heightCm };
  const open = canOpen(into) && !into.params.doorsOpen;
  return { patch: { ...placeOn(it, into, room, "inside"), ...size }, cupboard: open || into !== target ? { params: { ...into.params, ...(open ? { doorsOpen: true } : {}) } } : null };
}

/** A picture or mirror standing on something, hung back up on the nearest wall. Null for anything else. */
export function hangUp(item: FurniturePlacement, room: Room): Partial<FurniturePlacement> | null {
  if (!canLean(item) || item.params.mount !== "leaning" || item.elevationCm <= 0.5) return null;
  const w = nearestWallTo(room, item.xCm, item.zCm);
  const depthCm = item.category === "mirror" ? 3 : item.depthCm;
  const by = depthCm / 2 - offWall(w, { x: item.xCm, z: item.zCm });
  return { ...againstWall({ ...item, depthCm, xCm: item.xCm + w.normal.x * by, zCm: item.zCm + w.normal.z * by }, room, w.id), depthCm, params: { ...item.params, mount: "wall" } };
}

/** Everything in the room that could go on (or in) this piece and isn't there yet: TVs first, then the nearest. */
export function thingsFor(target: FurniturePlacement, room: Room): FurniturePlacement[] {
  const far = (o: FurniturePlacement) => Math.hypot(o.xCm - target.xCm, o.zCm - target.zCm) - (o.category === "tv" ? 1e5 : 0);
  return room.furniture
    .filter((o) => !o.locked && goesOn(o, target, room.furniture) && standingOn(o, room)?.id !== target.id && !(o.category === "tv" && (tvInMediaWall(target, room.furniture) ?? (isTvPanel(target) ? tvOnPanel(target, room.furniture) : null))?.id === o.id))
    .sort((a, b) => far(a) - far(b));
}

/** Pieces in the room this one could go on, nearest first. */
export function surfacesFor(item: FurniturePlacement, room: Pick<Room, "furniture">): FurniturePlacement[] {
  return room.furniture
    .filter((o) => goesOn(item, o, room.furniture) && !(o.elevationCm > 0 && partsOverlap(footprintParts(o), footprintParts(item)) && o.elevationCm >= item.elevationCm + item.heightCm - 1))
    .sort((a, b) => Math.hypot(a.xCm - item.xCm, a.zCm - item.zCm) - Math.hypot(b.xCm - item.xCm, b.zCm - item.zCm));
}

/** Cupboards and wardrobes this one could go inside, nearest first. */
export function cupboardsFor(item: FurniturePlacement, room: Pick<Room, "furniture">): FurniturePlacement[] {
  return room.furniture.filter((o) => fitsInside(item, o, room.furniture)).sort((a, b) => Math.hypot(a.xCm - item.xCm, a.zCm - item.zCm) - Math.hypot(b.xCm - item.xCm, b.zCm - item.zCm));
}

/** The piece this one is standing on now, if any. */
export function standingOn(item: FurniturePlacement, room: Pick<Room, "furniture">): FurniturePlacement | null {
  if (item.elevationCm <= 0.5) return null;
  const mine = footprintParts(item);
  let best: FurniturePlacement | null = null;
  for (const o of room.furniture) {
    if (o.id === item.id || !(isSurface(o, item) || hasInside(o)) || !partsOverlap(mine, footprintParts(o))) continue;
    if (isShelving(o) || (hasInside(o) && shelfUnder(item, o))) {
      if (shelfUnder(item, o) && (!best || o.elevationCm > best.elevationCm)) best = o;
      continue;
    }
    const ys = spotsOn(item, o).map((s) => o.elevationCm + s.y);
    if (ys.some((y) => Math.abs(y - item.elevationCm) < 1.5) && (!best || o.elevationCm > best.elevationCm)) best = o;
  }
  return best;
}
