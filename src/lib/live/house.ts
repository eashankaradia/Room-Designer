import { isProjector } from "../furniture/projection";
import type { ArchitecturalFeature, FurniturePlacement, LightSettings, Room, RoomLighting, Season, WindowDressing } from "../types";
import { seasonalSun } from "../daylight";
import { isGarden } from "../garden/boundaries";
import { LAMP_META, isLight, lampOf, lightOf } from "../lighting";
import { PRESETS, placementFromPreset } from "../furniture/catalog";
import { ASLEEP, IN_BED, TV_DOINGS, membersOf, planHour, type Doing, type Member, type Plan } from "./cast";
import { VIBE_ORDER, isDark, isNight, vibeAt, type Moment } from "./day";
import { isOn, switched } from "../furniture/switches";

/**
 * The rooms of a home as they are at a moment of the day: the sun where it is,
 * curtains drawn when it's dark, the lights and TVs that would be on, and the
 * people who live there. These are copies to look at: nothing is saved.
 */

/** So many different days before they come round again. */
export const DAYS = 3;

/** How a room's own lights are used. Kelvin: no whiter than this. */
interface Lamps {
  which: "all" | "low" | "bedside" | "none";
  level: number;
  kelvin: number;
}
const OFF: Lamps = { which: "none", level: 0, kelvin: 6500 };

function lampsFor(room: Room, m: Moment, doings: Doing[]): Lamps {
  const dark = isDark(m);
  const vibe = vibeAt(m);
  const passage = /hall|landing|stair|corridor|entrance|porch/i.test(room.name);
  if (isGarden(room)) return dark && !isNight(m.hour) && m.hour >= 12 ? { which: "all", level: 0.8, kelvin: 6500 } : OFF;
  if (!doings.length) {
    if (!dark) return OFF;
    // a lamp left on for whoever comes through
    if (passage) return { which: "low", level: isNight(m.hour) ? 0.12 : 0.5, kelvin: 2700 };
    const lounge = room.furniture.some((f) => f.category === "sofa");
    return lounge && !isNight(m.hour) && m.hour >= 12 && m.hour < 22 ? { which: "low", level: 0.45, kelvin: 2700 } : OFF;
  }
  if (doings.every((d) => ASLEEP.has(d))) return OFF;
  // a room without windows needs its lights on all day
  const glass = room.features.some((f) => f.type === "window" || f.type === "bayWindow");
  if (!dark && glass) return OFF;
  if (doings.every((d) => IN_BED.has(d))) return { which: "bedside", level: 0.4, kelvin: 2300 };
  const busy = doings.some((d) => ["cook", "wash", "brush", "eat", "work", "draw", "dress", "mirror"].includes(d));
  if (vibe === "film" && doings.some((d) => TV_DOINGS.has(d))) return { which: "low", level: 0.15, kelvin: 2300 };
  if (vibe === "cosy" && !busy) return { which: "low", level: 0.6, kelvin: 2300 };
  if (vibe === "bedtime") return { which: "low", level: 0.4, kelvin: 2300 };
  if (vibe === "friends") return { which: "all", level: 0.9, kelvin: 2700 };
  if (busy) return { which: "all", level: 1, kelvin: 6500 };
  return m.hour >= 20 || m.hour < 7 ? { which: "low", level: 0.75, kelvin: 2700 } : { which: "all", level: 0.75, kelvin: 3000 };
}

/** Which of a room's lights that means, and how bright, allowing for rooms that only have a ceiling light. */
function pickLamps(room: Room, l: Lamps): { on: Set<string>; level: number } {
  const lights = room.furniture.filter(isLight);
  if (l.which === "none") return { on: new Set(), level: 0 };
  const low = lights.filter((f) => !LAMP_META[lampOf(f)].overhead);
  const all = new Set(lights.map((f) => f.id));
  if (l.which === "all" || !lights.length) return { on: all, level: l.level };
  if (!low.length) return { on: all, level: l.level * 0.45 };
  if (l.which === "bedside") {
    const beds = room.furniture.filter((f) => f.category === "bed");
    const near = low.filter((f) => beds.some((b) => Math.hypot(b.xCm - f.xCm, b.zCm - f.zCm) < Math.hypot(b.widthCm, b.depthCm) / 2 + 60));
    if (near.length) return { on: new Set(near.map((f) => f.id)), level: l.level };
  }
  return { on: new Set(low.map((f) => f.id)), level: l.level };
}

/** The sun and sky at this time, for any room. */
export function skyAt(m: Pick<Moment, "hour" | "season">): Pick<RoomLighting, "daylight" | "sunAzimuthDeg" | "sunElevationDeg" | "sunKelvin" | "ambient" | "sunTime"> {
  const { up: _up, ...sun } = seasonalSun(m.season, m.hour);
  void _up;
  // the plain view has no real dark to it: let a little less of everything through at night
  return { ...sun, ambient: sun.daylight < 0.05 ? 0.05 : sun.ambient, sunTime: { season: m.season, hour: m.hour } };
}

const drawn = (d: WindowDressing, closedPct: number): WindowDressing => ({ ...d, closedPct, ...(d.blind ? { blind: { ...d.blind, closedPct } } : {}) });

/** Curtains that are a piece of furniture, not part of a window. */
function withDrawn(params: FurniturePlacement["params"], shut: boolean): FurniturePlacement["params"] {
  return { ...params, drawn: shut ? "closed" : "open" };
}

const sameLight = (a: LightSettings | undefined, b: LightSettings) => !!a && a.on === b.on && a.kelvin === b.kelvin;

/** The eye opens up as the light goes, so that short winter days and evenings by lamplight still look like something. */
const exposureAt = (m: Moment) => 1 + 0.7 * (1 - Math.min(1, seasonalSun(m.season, m.hour).daylight) ** 2);

const HEARTH = new Set(["woodStove", "fireSurround"]);
/** Should something with a screen or a light be on now? Null leaves it as it was set. */
function switchedTo(f: FurniturePlacement, m: Moment, doings: Doing[]): boolean | null {
  const awake = doings.some((d) => !ASLEEP.has(d));
  const evening = isDark(m) && !isNight(m.hour) && m.hour >= 12;
  if (f.category === "monitor" || f.category === "laptop") return doings.some((d) => d === "work");
  if (f.params.appliance === "extractor") return doings.includes("cook");
  if (f.params.decor === "candles") return evening && awake && ["cosy", "bedtime"].includes(vibeAt(m));
  if (f.params.decor === "vanityMirror") return doings.includes("mirror");
  if (isProjector(f)) return false;
  if (HEARTH.has(f.params.household ?? "")) return evening && awake;
  if (f.params.household === "christmasTree") return evening;
  return null;
}

/** One room at this moment. `people` are the ones who are ever in it: where each is now is in the plan. */
export function roomAt(room: Room, m: Moment, plan: Plan, people: FurniturePlacement[]): Room {
  const doings = [...plan.values()].filter((t) => t.roomId === room.id).map((t) => t.doing);
  const lamps = lampsFor(room, m, doings);
  const { on, level } = pickLamps(room, lamps);
  const tv = doings.some((d) => TV_DOINGS.has(d));
  // drawn when it gets dark, for a film, and until whoever sleeps here is up
  const shut = isDark(m) || vibeAt(m) === "film" || isNight(m.hour) || doings.some((d) => ASLEEP.has(d) && IN_BED.has(d));
  const furniture: FurniturePlacement[] = [];
  for (const f of room.furniture) {
    if (f.category === "person") continue;
    if (f.category === "tv") furniture.push(!!f.params.tvOn === tv ? f : { ...f, params: { ...f.params, tvOn: tv } });
    else if (f.category === "curtains") furniture.push({ ...f, params: withDrawn(f.params, shut) });
    else if (isLight(f)) {
      const own = lightOf(f);
      const light = { ...own, on: on.has(f.id), kelvin: Math.min(own.kelvin, lamps.kelvin) };
      furniture.push(sameLight(f.light, light) ? f : { ...f, light });
    } else furniture.push(f);
    // screens and small lights go with what people are doing, and fires and candles with the evening
    const last = furniture[furniture.length - 1];
    const to = switchedTo(last, m, doings);
    if (to !== null && isOn(last) !== to) furniture[furniture.length - 1] = { ...last, params: switched(last, to) };
  }
  const features = room.features.map((f): ArchitecturalFeature =>
    (f.type === "window" || f.type === "bayWindow") && f.dressing && f.dressing.kind !== "none" ? { ...f, dressing: drawn(f.dressing, shut ? 100 : 0) } : f,
  );
  return {
    ...room,
    features,
    furniture: [...furniture, ...people],
    lighting: { ...room.lighting, preset: "custom", ...skyAt(m), exposure: exposureAt(m), fixtures: level, overhead: true },
  };
}

/** Somebody to be at home when nobody has been put in any room yet. */
function guests(rooms: Room[]): Member[] {
  const room = rooms.find((r) => !isGarden(r) && r.furniture.some((f) => f.category === "sofa")) ?? rooms.find((r) => !isGarden(r));
  if (!room) return [];
  return ["person-girl", "person-walking"].flatMap((id) => {
    const preset = PRESETS.find((p) => p.id === id);
    return preset ? [{ person: { ...placementFromPreset(preset, { ...room, furniture: [] }), id: `guest:${id}` }, homeId: null }] : [];
  });
}

/** Two people called the same are told apart by number. */
function named(members: Member[]): Member[] {
  const seen = new Map<string, number>();
  const many = new Set(members.map((x) => x.person.name).filter((n, i, all) => all.indexOf(n) !== i));
  return members.map((x) => {
    const name = x.person.name;
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return { ...x, person: { ...x.person, name: many.has(name) ? `${name} ${n}` : name, params: { ...x.person.params, pose: "walk" as const } } };
  });
}

/** Most people drawn at once: each is a moving body, and phones have to keep up. */
const MOST_PEOPLE = 6;

export interface Household {
  rooms: Room[];
  members: Member[];
  /** Nobody lives here yet: these two are standing in. */
  standIns: boolean;
  /** The people who are in each room at some point, whatever the vibe. They stay in the scene (out of sight) so that coming and going builds nothing. */
  visitors: Map<string, FurniturePlacement[]>;
}

export function householdOf(rooms: Room[], season: Season): Household {
  const own = membersOf(rooms).slice(0, MOST_PEOPLE);
  const members = named(own.length ? own : guests(rooms));
  const ids = new Map<string, Set<string>>(rooms.map((r) => [r.id, new Set()]));
  for (let day = 0; day < DAYS; day++)
    for (let hour = 0; hour < 24; hour++)
      for (const vibe of VIBE_ORDER) {
        const m = { hour, vibe, season, day };
        if (vibe !== "everyday" && vibeAt(m) === "everyday") continue;
        for (const [id, t] of planHour(rooms, members, m)) ids.get(t.roomId)?.add(id);
      }
  return {
    rooms,
    members,
    standIns: !own.length && members.length > 0,
    visitors: new Map(rooms.map((r) => [r.id, members.filter((x) => ids.get(r.id)!.has(x.person.id)).map((x) => x.person)])),
  };
}

/** The whole home at a moment: its rooms, and who is where doing what. Tasks that go on from the hour before stay the same objects. */
export function homeAt(h: Household, m: Moment, before?: Plan): { rooms: Room[]; plan: Plan } {
  const plan = planHour(h.rooms, h.members, m);
  if (before)
    for (const [id, t] of plan) {
      const was = before.get(id);
      if (was && was.roomId === t.roomId && was.doing === t.doing) plan.set(id, was);
    }
  return { plan, rooms: h.rooms.map((r) => roomAt(r, m, plan, h.visitors.get(r.id) ?? [])) };
}
