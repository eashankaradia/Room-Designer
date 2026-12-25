import { describe, expect, it } from "vitest";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { createRoom } from "../src/lib/defaults";
import type { ArchitecturalFeature, FurniturePlacement, Room } from "../src/lib/types";
import { pointInRoom } from "../src/lib/geometry/shape";
import { isLight, lightOf } from "../src/lib/lighting";
import { DOINGS, type Doing, type Plan, type Task } from "../src/lib/live/cast";
import { VIBES, VIBE_ORDER, hourLabel, isDark, type Moment } from "../src/lib/live/day";
import { DAYS, homeAt, householdOf } from "../src/lib/live/house";
import { DayCrowd } from "../src/lib/people/day";
import { seeded, type Act } from "../src/lib/people/life";

const piece = (preset: string, id: string, x: number, z: number, more: Partial<FurniturePlacement> = {}): FurniturePlacement => {
  const p = PRESETS.find((q) => q.id === preset);
  if (!p) throw new Error(preset);
  return { ...placementFromPreset(p, { lengthCm: 600, widthCm: 500, ceilingHeightCm: 240, furniture: [] }), id, xCm: x, zCm: z, elevationCm: more.elevationCm ?? 0, ...more, params: { ...p.params, ...more.params } };
};
const byCategory = (c: string, id: string, x: number, z: number, more: Partial<FurniturePlacement> = {}) => piece(PRESETS.find((p) => p.category === c)!.id, id, x, z, more);
const door = (id: string) => ({ id, type: "door", label: "Door", wall: "west", offsetCm: 60, elevationCm: 0, widthCm: 80, heightCm: 200, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#fff" }) as ArchitecturalFeature;
const window_ = (id: string) =>
  ({ id, type: "window", label: "Window", wall: "north", offsetCm: 200, elevationCm: 90, widthCm: 150, heightCm: 120, frameColor: "#fff", dressing: { kind: "curtains", closedPct: 30, color: "#ccc", hardwareColor: "#333", length: "floor", extendCm: 20 } }) as unknown as ArchitecturalFeature;

const room = (id: string, name: string, furniture: FurniturePlacement[]): Room => ({
  ...createRoom("home", { name, lengthCm: 600, widthCm: 500, ceilingHeightCm: 240 } as Parameters<typeof createRoom>[1]),
  id,
  features: [door(`${id}-door`), window_(`${id}-window`)],
  furniture,
});
const home = (people = true) => [
  room("lounge", "Lounge", [
    piece("sofa-3", "sofa", 300, 440, { rotationDeg: 180 }),
    piece("armchair", "chair", 90, 300, { rotationDeg: 270 }),
    piece("tv-55-stand", "tv", 300, 30),
    byCategory("lighting", "lamp", 520, 440),
    ...(people ? [piece("person-girl", "girl", 300, 250), piece("person-walking", "guy", 200, 250)] : []),
  ]),
  room("bedroom", "Bedroom", [byCategory("bed", "bed", 300, 390, { rotationDeg: 180, widthCm: 150, depthCm: 200 }), piece("wardrobe", "wardrobe", 500, 35)]),
];
const at = (hour: number, vibe: Moment["vibe"] = "everyday", day = 0): Moment => ({ hour, vibe, day, season: "winter" });
const doing = (p: Plan) => [...p.values()].map((t) => t.doing);

describe("the house through a day", () => {
  const rooms = home();
  const before = JSON.stringify(rooms);
  const h = householdOf(rooms, "winter");

  it("gives everyone something to do every hour, in a real room, whatever the vibe", () => {
    const seen = new Set<Doing>();
    for (let day = 0; day < DAYS; day++)
      for (const vibe of VIBE_ORDER)
        for (let hour = 0; hour < 24; hour++) {
          const { plan } = homeAt(h, at(hour, vibe, day));
          expect(plan.size).toBe(2);
          for (const [id, t] of plan) {
            seen.add(t.doing);
            expect(DOINGS[t.doing]).toBeDefined();
            // the people who are ever in a room are drawn there from the start, so nothing is built when they come in
            expect(h.visitors.get(t.roomId)!.map((p) => p.id)).toContain(id);
          }
        }
    expect(seen.size).toBeGreaterThan(14);
  });

  it("draws the curtains and lights the lamps when it gets dark, and opens up by day", () => {
    for (let hour = 0; hour < 24; hour++) {
      const m = at(hour);
      const { rooms: now, plan } = homeAt(h, m);
      for (const r of now) {
        const w = r.features.find((f) => f.type === "window") as { dressing: { closedPct: number } };
        if (isDark(m)) expect(w.dressing.closedPct).toBe(100);
        const here = [...plan.values()].filter((t) => t.roomId === r.id);
        if (here.length && here.every((t) => t.doing === "sleep")) expect(r.furniture.filter(isLight).some((f) => lightOf(f).on)).toBe(false);
      }
    }
    const lamp = (hour: number) => lightOf(homeAt(h, at(hour, "cosy")).rooms[0].furniture.find((f) => f.id === "lamp")!).on;
    expect(lamp(12)).toBe(false);
    expect(lamp(19)).toBe(true);
    const noon = homeAt(h, at(12)).rooms[0].features.find((f) => f.type === "window") as { dressing: { closedPct: number } };
    expect(noon.dressing.closedPct).toBe(0);
  });

  it("has a TV that plays only while someone watches it", () => {
    let on = 0;
    for (let hour = 0; hour < 24; hour++) {
      const { rooms: now, plan } = homeAt(h, at(hour));
      const watched = doing(plan).some((d) => ["lieTv", "reclineTv", "gaming"].includes(d));
      expect(!!now[0].furniture.find((f) => f.id === "tv")!.params.tvOn).toBe(watched);
      on += Number(watched);
    }
    expect(on).toBeGreaterThan(0);
  });

  it("follows the vibe that was picked", () => {
    expect(doing(homeAt(h, at(VIBES.film.hour, "film")).plan).every((d) => d === "reclineTv" || d === "lieTv")).toBe(true);
    expect(doing(homeAt(h, at(VIBES.bedtime.hour, "bedtime")).plan).every((d) => d === "bedRead" || d === "bedPhone")).toBe(true);
    expect(doing(homeAt(h, at(3)).plan)).toEqual(["sleep", "sleep"]);
  });

  it("brings in stand-ins when nobody lives here, and leaves the home as it was", () => {
    const empty = householdOf(home(false), "winter");
    expect(empty.standIns).toBe(true);
    expect(homeAt(empty, at(19)).plan.size).toBe(2);
    expect(JSON.stringify(rooms)).toBe(before);
    expect(hourLabel(0)).toBe("Midnight");
    expect(hourLabel(15)).toBe("3 pm");
  });
});

describe("acting it out", () => {
  const [lounge, bedroom] = home();
  const people = lounge.furniture.filter((f) => f.category === "person");
  const crowdIn = (r: Room, seed = 3) => new DayCrowd({ ...r, furniture: [...r.furniture.filter((f) => f.category !== "person"), ...people] }, seeded(seed));
  const tasks = (roomId: string, a: Doing, b?: Doing) => new Map<string, Task>([["girl", { roomId, doing: a }], ...(b ? [["guy", { roomId, doing: b }] as [string, Task]] : [])]);

  it.each([
    ["lounge", "lieTv", "sit"], ["lounge", "liePhone", "phone"], ["lounge", "lieRead", "read"], ["lounge", "nap", "sleep"], ["bedroom", "sleep", "sleep"], ["bedroom", "bedRead", "read"],
  ] as Array<[string, Doing, Act]>)("in the %s, %s means lying down", (where, what, act) => {
    const r = where === "lounge" ? lounge : bedroom;
    const c = crowdIn(r);
    c.setTasks(tasks(where, what), true);
    const acts = new Set<Act>();
    for (let i = 0; i < 600; i++) {
      c.step(1 / 20);
      acts.add(c.get("girl")!.act);
    }
    const a = c.get("girl")!;
    expect(a.lie).toBe(1);
    expect(a.y).toBeGreaterThan(30);
    expect([...acts]).toContain(act);
  });

  it.each(["reclineTv", "gaming", "phone", "tea", "read", "laptop"] as Doing[])("%s is done sitting down", (what) => {
    const c = crowdIn(lounge);
    c.setTasks(tasks("lounge", what, "phone"), true);
    expect(c.get("girl")!.sit).toBe(1);
    expect(c.get("guy")!.sit).toBe(1);
    expect(c.people[0].seat).not.toBe(c.people[1].seat);
  });

  it("nobody leaves the room or jumps, whatever they are given to do", () => {
    const c = crowdIn(lounge);
    const all = Object.keys(DOINGS) as Doing[];
    c.setTasks(tasks("lounge", "potter", "phone"), true);
    let last = c.people.map((p) => ({ x: p.x, z: p.z, gone: p.gone }));
    all.forEach((d, i) => {
      c.setTasks(tasks("lounge", d, all[(i * 7 + 3) % all.length]), false);
      for (let k = 0; k < 500; k++) {
        c.step(1 / 20);
        c.people.forEach((p, j) => {
          expect(p.gone || p.lie > 0 || pointInRoom(lounge as never, p)).toBe(true);
          if (!p.gone && !last[j].gone) expect(Math.hypot(p.x - last[j].x, p.z - last[j].z)).toBeLessThan(16);
        });
        last = c.people.map((p) => ({ x: p.x, z: p.z, gone: p.gone }));
      }
    });
  });

  it("someone wanted elsewhere leaves by the door before coming in over there", () => {
    const where = new Map<string, string>();
    const only = (r: Room) => ({ ...r, furniture: [...r.furniture.filter((f) => f.category !== "person"), people[0]] });
    const a = new DayCrowd(only(lounge), seeded(1), where);
    const b = new DayCrowd(only(bedroom), seeded(2), where);
    for (const c of [a, b]) c.setTasks(tasks("lounge", "tea"), true);
    expect([a.get("girl")!.gone, b.get("girl")!.gone]).toEqual([false, true]);
    for (const c of [a, b]) c.setTasks(tasks("bedroom", "sleep"), false);
    for (let i = 0; i < 700; i++) {
      a.step(1 / 20);
      b.step(1 / 20);
      expect(a.get("girl")!.gone || b.get("girl")!.gone).toBe(true);
    }
    expect([a.get("girl")!.gone, b.get("girl")!.gone]).toEqual([true, false]);
    expect(b.get("girl")!.lie).toBe(1);
  });
});
