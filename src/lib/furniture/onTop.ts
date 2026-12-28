import type { DecorKind, FurniturePlacement, Room } from "../types";
import { standSpaces, standingAnywhere } from "../geometry/shelves";
import { FURNITURE_PRESETS, placementFromPreset, type FurniturePreset } from "./catalog";
import { DECOR_BY_KIND } from "./decor";
import { fitsInside, goesOn, standingOn } from "./placeOn";
import { isOnTop, thingsIn, type StorageSpace } from "./storage";
import { TV_SIZES, onItsStand } from "./tvPlaces";
import { runToPiece } from "./wardrobe";

/** Whole pieces standing on storage, on its top or a shelf: a lamp on the chest of drawers, a speaker on the bookcase, any tech. */

/** Taller than this it isn't something you would stand on a shelf. */
const TALLEST_CM = 120;

/** With less room than this beside what stands there, or up to the ceiling, things aren't drawn. */
export const LEAST_ROOM_CM = 8;

/** The widest stretch of a shelf that nothing stands on. */
export function freeRun(s: StorageSpace, taken: Array<[number, number]>): [number, number] {
  let best: [number, number] = [0, 0];
  let from = s.x0;
  for (const [a, b] of [...taken].sort((p, q) => p[0] - q[0]).concat([[s.x1, s.x1]])) {
    if (a - from > best[1] - best[0]) best = [from, a];
    from = Math.max(from, b);
  }
  return best;
}

/** Why things put there can't be seen, if they can't. */
export function hiddenOnTop(f: FurniturePlacement, top: StorageSpace, room: Pick<Room, "furniture" | "ceilingHeightCm">): "ceiling" | "full" | null {
  if (isOnTop(top.key) && room.ceilingHeightCm - at(f, top) - 1 < LEAST_ROOM_CM) return "ceiling";
  const taken = takenOf(f, top, room.furniture);
  if (!taken) return null;
  const [x0, x1] = freeRun(top, taken);
  return x1 - x0 < LEAST_ROOM_CM ? "full" : null;
}

const EPS = 1.5;
const at = (f: FurniturePlacement, top: StorageSpace) => f.elevationCm + top.y;

const takenOf = (f: FurniturePlacement, space: StorageSpace, others: FurniturePlacement[]) => (JSON.parse(standingAnywhere(f, others) || "{}") as Record<string, Array<[number, number]>>)[space.key];

/** Can a person's own pieces stand in this space: a top, or a shelf that is drawn? */
export const takesPieces = (space: StorageSpace) => space.kind === "shelf" && space.drawn;

/** What of theirs stands there now. */
export const piecesOn = (f: FurniturePlacement, space: StorageSpace, room: Pick<Room, "furniture">): FurniturePlacement[] =>
  room.furniture.filter((o) => o.id !== f.id && Math.abs(o.elevationCm - at(f, space)) < EPS && !!takenOf(f, space, [o]) && standingOn(o, room)?.id === f.id);

/** The change that stands `item` there, beside what is there already. Null when it doesn't fit, or wouldn't stay. */
export function standOn(item: FurniturePlacement, f: FurniturePlacement, space: StorageSpace, room: Room): Partial<FurniturePlacement> | null {
  const y = at(f, space);
  const open = standSpaces(f).find((s) => Math.abs(s.y - space.y) < EPS && s.x0 < space.x1 && s.x1 > space.x0)?.clear === Infinity || isOnTop(space.key);
  const clear = open ? Math.min(TALLEST_CM, room.ceilingHeightCm - y) : space.clear;
  const others = room.furniture.filter((o) => o.id !== item.id);
  const taken = takenOf(f, space, others) ?? [];
  const [x0, x1] = freeRun(space, taken);
  const it = { ...item, ...(item.category === "tv" ? onItsStand(item) : {}) };
  const deep = Math.abs(space.z1 - space.z0);
  // on a top, a little may stick out at each end
  const spare = open && !taken.length ? 10 : 0.5;
  if (it.heightCm > clear + 0.5 || it.widthCm > x1 - x0 + spare || it.depthCm > deep + 6) return null;
  // something wide goes in the middle; the rest go to the ends, so there is room for more (and a speaker each side of a TV)
  const wide = it.widthCm > (x1 - x0) * 0.6 && !thingsIn(f, space.key).length;
  const x = wide || it.widthCm + 3 > x1 - x0 ? (x0 + x1) / 2 : x0 <= space.x0 ? x0 + 1.5 + it.widthCm / 2 : x1 - 1.5 - it.widthCm / 2;
  const z = (space.z0 + space.z1) / 2;
  const p = space.run ? runToPiece(space.run, x, z) : { x, z };
  const r = (f.rotationDeg * Math.PI) / 180;
  const round = (v: number) => Math.round(v * 10) / 10;
  const put = {
    ...(it.category === "tv" ? { params: it.params, widthCm: it.widthCm, depthCm: it.depthCm, heightCm: it.heightCm } : {}),
    xCm: round(f.xCm + p.x * Math.cos(r) - p.z * Math.sin(r)),
    zCm: round(f.zCm + p.x * Math.sin(r) + p.z * Math.cos(r)),
    rotationDeg: round((((f.rotationDeg - ((space.run?.yaw ?? 0) * 180) / Math.PI) % 360) + 360) % 360),
    elevationCm: round(y),
  };
  const placed = { ...it, ...put };
  return piecesOn(f, space, { furniture: [...others, placed] }).includes(placed) ? put : null;
}

/** What else in the room would stand there, the nearest first. */
export const thingsFor = (f: FurniturePlacement, space: StorageSpace, room: Room): FurniturePlacement[] =>
  room.furniture
    .filter((o) => o.id !== f.id && !o.locked && (goesOn(o, f, room.furniture) || (o.category !== "tv" && fitsInside(o, f, room.furniture))) && standingOn(o, room)?.id !== f.id && !!standOn(o, f, space, room))
    .sort((a, b) => Math.hypot(a.xCm - f.xCm, a.zCm - f.zCm) - Math.hypot(b.xCm - f.xCm, b.zCm - f.zCm));

/* ----------------------------------- Tech ---------------------------------- */

const TECH = ["monitor", "monitor-light-bar", "monitor-wide", "laptop"];
const GADGETS: DecorKind[] = ["airFryer", "blender", "standMixer", "foodProcessor", "slowCooker", "juicer", "sewingMachine"];
const TABLETOP = ["microwave", "coffeeMachine", "kettle", "toaster"];
const OTHER_TECH: DecorKind[] = ["printer", "keyboardMouse", "workRadio"];
const isTech = ({ id, params: { decor } }: FurniturePreset) => TECH.includes(id) || (!!decor && decor !== "records" && (["tech", "music"].includes(DECOR_BY_KIND[decor]?.group) || OTHER_TECH.includes(decor)));
const isGadget = ({ params: { decor, appliance } }: FurniturePreset) => (!!appliance && TABLETOP.includes(appliance)) || (!!decor && GADGETS.includes(decor));

export interface NewPiece {
  id: string;
  label: string;
  item: FurniturePlacement;
}

/** New tech that would stand there: the biggest TV that fits, monitors, speakers and so on, then what plugs in in a kitchen. */
export function techFor(f: FurniturePlacement, space: StorageSpace, room: Room): Array<{ group: string; items: NewPiece[] }> {
  if (!takesPieces(space)) return [];
  const make = (p: FurniturePreset): NewPiece[] => {
    const item = placementFromPreset(p, room);
    const put = standOn(item, f, space, room);
    return put ? [{ id: p.id, label: p.name, item: { ...item, ...put } }] : [];
  };
  const tv = () => {
    const base = placementFromPreset(FURNITURE_PRESETS.find((p) => p.id === "tv-55-stand")!, room);
    for (const inches of TV_SIZES.filter((n) => n <= 65).reverse()) {
      const item = onItsStand(base, inches);
      const put = standOn(item, f, space, room);
      if (put) return [{ id: "tv", label: `${inches}" TV`, item: { ...item, ...put, name: `${inches}" TV` } }];
    }
    return [];
  };
  return [
    { group: "Tech", items: [...tv(), ...FURNITURE_PRESETS.filter(isTech).flatMap(make)] },
    { group: "Kitchen gadgets", items: FURNITURE_PRESETS.filter(isGadget).flatMap(make) },
  ].filter((g) => g.items.length > 0);
}
