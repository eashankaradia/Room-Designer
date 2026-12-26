import type { FurniturePlacement, Room } from "../types";
import { standSpaces, standingAnywhere } from "../geometry/shelves";
import { isShelving } from "./shelving";
import { putOn, standingOn, thingsFor } from "./placeOn";
import { isOnTop, type StorageSpace } from "./storage";

/** The person's own pieces on top of their storage: a lamp on the chest of drawers, a TV on the sideboard. */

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
  const taken = (JSON.parse(standingAnywhere(f, room.furniture) || "{}") as Record<string, Array<[number, number]>>)[top.key];
  if (!taken) return null;
  const [x0, x1] = freeRun(top, taken);
  return x1 - x0 < LEAST_ROOM_CM ? "full" : null;
}

const EPS = 1.5;
const at = (f: FurniturePlacement, top: StorageSpace) => f.elevationCm + top.y;

/** What of theirs stands there now. */
export const piecesOnTop = (f: FurniturePlacement, top: StorageSpace, room: Pick<Room, "furniture">): FurniturePlacement[] =>
  room.furniture.filter((o) => o.id !== f.id && Math.abs(o.elevationCm - at(f, top)) < EPS && standingOn(o, room)?.id === f.id);

/** The change that stands `item` there. */
export function putOnTop(item: FurniturePlacement, f: FurniturePlacement, top: StorageSpace, room: Room): Partial<FurniturePlacement> {
  const row = isShelving(f) ? standSpaces(f).find((s) => Math.abs(s.y - top.y) < EPS)?.row : undefined;
  return putOn(item, f, room, row);
}

/** What else in the room would stand there, the nearest first. */
export const thingsForTop = (f: FurniturePlacement, top: StorageSpace, room: Room): FurniturePlacement[] =>
  thingsFor(f, room).filter((o) => {
    const put = { ...o, ...putOnTop(o, f, top, room) };
    return piecesOnTop(f, top, { furniture: room.furniture.map((x) => (x.id === o.id ? put : x)) }).includes(put);
  });
