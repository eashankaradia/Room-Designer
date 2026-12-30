import { otherSide } from "../sharedDoors";
import type { Room, WindowFeature } from "../types";
import { boundaryOf, isGarden } from "./boundaries";
import { HOUSE_BEHIND_CM } from "./outside";

/** Windows of the house drawn in a garden's house wall have ids starting with this. They belong to their own room, so they can't be edited from the garden. */
export const SEEN_WINDOW = "seen:";

/**
 * A garden with the windows of the rooms behind its house wall drawn in it, so
 * the back of the house looks like the back of the house. Doors onto the garden
 * are already shared with it.
 */
export function withHouseWindows(garden: Room, rooms: Room[]): Room {
  if (!isGarden(garden)) return garden;
  const seen: WindowFeature[] = [];
  for (const r of rooms) {
    if (r.id === garden.id || r.projectId !== garden.projectId || isGarden(r) || r.house.level !== garden.house.level) continue;
    for (const f of r.features) {
      if (f.type !== "window" || f.sharedId) continue;
      const side = otherSide(r, f, [garden], HOUSE_BEHIND_CM);
      if (!side || boundaryOf(garden, side.wall).style !== "house" || f.elevationCm + f.heightCm > garden.ceilingHeightCm - 2) continue;
      const taken = [...garden.features, ...seen].some((o) => o.wall === side.wall && o.offsetCm < side.offsetCm + f.widthCm && side.offsetCm < o.offsetCm + o.widthCm);
      if (!taken) seen.push({ ...f, id: `${SEEN_WINDOW}${r.id}:${f.id}`, wall: side.wall, offsetCm: side.offsetCm, dressing: undefined, alcoveCm: undefined, swing: f.swing === "inward" ? "outward" : "inward" });
    }
  }
  return seen.length ? { ...garden, features: [...garden.features, ...seen] } : garden;
}
