import type { FurniturePlacement, Room } from "../types";
import { momentHour, seasonalSun, type DayMoment } from "../daylight";
import { editLighting, isLight, lightOf } from "../lighting";

/**
 * Showing a garden off: the home as it would be by day, in the evening sun or
 * at night. Only for looking at: these are copies, and nothing is saved.
 */

export type PresentMoment = Extract<DayMoment, "midday" | "golden" | "night">;
export const PRESENT_MOMENTS: { id: PresentMoment; label: string }[] = [
  { id: "midday", label: "Day" },
  { id: "golden", label: "Golden hour" },
  { id: "night", label: "Night" },
];

const alight = (f: FurniturePlacement): FurniturePlacement => (isLight(f) ? { ...f, light: { ...lightOf(f), on: true, timer: undefined } } : f);

const kept = new WeakMap<Room, Partial<Record<string, Room>>>();

/** A room at that time of its own season; at night every light in it is on. The same room gives back the same copy. */
export function presentAs(room: Room, moment: PresentMoment, season = room.lighting.sunTime?.season ?? "summer"): Room {
  const copies = kept.get(room) ?? {};
  kept.set(room, copies);
  return (copies[`${moment} ${season}`] ??= make(room, moment, season));
}

function make(room: Room, moment: PresentMoment, season: NonNullable<Room["lighting"]["sunTime"]>["season"]): Room {
  const hour = momentHour(season, moment);
  const { up, ...sun } = seasonalSun(season, hour);
  void up;
  const night = moment === "night";
  const lighting = editLighting(room.lighting, { ...sun, sunTime: { season, hour }, ...(night ? { fixtures: Math.max(1, room.lighting.fixtures), overhead: true } : {}) });
  return { ...room, lighting, furniture: night ? room.furniture.map(alight) : room.furniture };
}

const homes = new WeakMap<Room[], Partial<Record<string, Room[]>>>();

/** Every room of the home then, in the season of the garden being shown. */
export function presentHome(rooms: Room[], moment: PresentMoment, season: NonNullable<Room["lighting"]["sunTime"]>["season"] = "summer"): Room[] {
  const copies = homes.get(rooms) ?? {};
  homes.set(rooms, copies);
  return (copies[`${moment} ${season}`] ??= rooms.map((r) => presentAs(r, moment, season)));
}
