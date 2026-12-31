import { describe, expect, it } from "vitest";
import { defaultDressing } from "@/lib/defaults";
import { applyPreset, isShining, switchLights } from "@/lib/lighting";
import { switchAt } from "@/lib/tapSwitch";
import { glowIds } from "@/lib/furniture/switches";
import { flicker } from "@/lib/furniture/flicker";
import { changeRoom, lightChoices, namedLights, roomControls } from "@/lib/roomControls";
import type { Room } from "@/lib/types";

const piece = (id: string, category: string, params = {}, more = {}) => ({ id, category, params, ...more });
const room = {
  features: [
    { id: "w1", type: "window", dressing: { ...defaultDressing("curtains"), closedPct: 0, blind: { ...defaultDressing("roller"), closedPct: 100 } } },
    { id: "w2", type: "window" },
    { id: "d1", type: "door", openAngleDeg: 0 },
    { id: "d2", type: "window", style: "slidingDoors", openAngleDeg: 0 },
  ],
  furniture: [piece("tv", "tv"), piece("pc", "monitor", { on: true }), piece("sofa", "sofa"), piece("pair", "curtains")],
} as unknown as Room;

describe("working the whole room at once", () => {
  it("counts what is on and open", () => {
    // the blind is down behind the curtains, so that window counts as covered
    expect(roomControls(room)).toEqual({ lights: { count: 0, on: 0 }, candles: { count: 0, on: 0 }, screens: { count: 2, on: 1 }, curtains: { count: 2, on: 1 }, doors: { count: 2, on: 0 } });
  });

  it("closes every curtain and opens every door, each as far as it goes", () => {
    const now = changeRoom(room, { curtainsOpen: false, doorsOpen: true });
    const c = roomControls(now);
    expect([c.curtains.on, c.doors.on]).toEqual([0, 2]);
    expect(now.features.map((f) => (f as { openAngleDeg?: number }).openAngleDeg)).toEqual([undefined, undefined, 90, 100]);
    expect(roomControls(changeRoom(now, { curtainsOpen: true, doorsOpen: false }))).toMatchObject({ curtains: { on: 2 }, doors: { on: 0 } });
  });

  it("leaves alone what is already so, and everything else", () => {
    const on = changeRoom(room, { screensOn: true });
    expect(roomControls(on).screens.on).toBe(2);
    expect(on.furniture[1]).toBe(room.furniture[1]);
    expect(on.furniture[2]).toBe(room.furniture[2]);
    expect(on.features).toEqual(room.features);
  });
});

describe("choosing the lights", () => {
  const lit = (r: Room) => r.furniture.filter((f) => f.category === "lighting" && isShining(f, r.lighting)).map((f) => f.id);
  const candles = { widthCm: 26, depthCm: 10, heightCm: 20 };
  const den = {
    features: [],
    // by day the room's lights are all turned down
    lighting: applyPreset("daylight"),
    furniture: [piece("pendant", "lighting", { lamp: "pendant" }), piece("floor", "lighting", { lamp: "floor" }), piece("table", "lighting", { lamp: "table" }), piece("candles", "decoration", { decor: "candles" }, candles)],
  } as unknown as Room;

  it("names each light, numbering those alike, and switches one alone", () => {
    const two = { ...den, furniture: [...den.furniture, piece("table2", "lighting", { lamp: "table" })] } as unknown as Room;
    expect(namedLights(two).map((l) => [l.id, l.name, l.overhead, l.on])).toEqual([
      ["pendant", "Pendant", true, false],
      ["floor", "Floor lamp", false, false],
      ["table", "Table lamp 1", false, false],
      ["table2", "Table lamp 2", false, false],
    ]);
    const one = { ...two, ...switchLights(two.furniture, two.lighting, "table2", true, true) };
    expect(namedLights(one).filter((l) => l.on).map((l) => l.id)).toEqual(["table2"]);
  });

  it("puts on all of them, only the lamps, or none", () => {
    expect(lightChoices(den)).toEqual({ choices: ["all", "lamps", "none"], now: "none" });
    const all = changeRoom(den, { lights: "all" });
    expect([lit(all), lightChoices(all).now]).toEqual([["pendant", "floor", "table"], "all"]);
    const lamps = changeRoom(all, { lights: "lamps" });
    expect([lit(lamps), lightChoices(lamps).now]).toEqual([["floor", "table"], "lamps"]);
    expect(lit(changeRoom(den, { lights: "lamps" }))).toEqual(["floor", "table"]);
    expect(lit(changeRoom(lamps, { lights: "none" }))).toEqual([]);
  });

  it("lights the candles by themselves", () => {
    const r = changeRoom(den, { candlesOn: true });
    expect([roomControls(r).candles, lit(r)]).toEqual([{ count: 1, on: 1 }, []]);
    expect(r.furniture[0]).toBe(den.furniture[0]);
  });

  it("has nothing to choose between where every light is a lamp", () => {
    expect(lightChoices({ ...den, furniture: den.furniture.slice(1) }).choices).toEqual(["all", "none"]);
  });

  it("one light tapped by day comes on alone", () => {
    const r = { ...den, ...switchLights(den.furniture, den.lighting, "floor", true, true) };
    expect(lit(r)).toEqual(["floor"]);
    expect(lit({ ...r, ...switchLights(r.furniture, r.lighting, "pendant", true, true) })).toEqual(["pendant", "floor"]);
  });

  it("knows which switch a tap is on", () => {
    const at = (category: string, params = {}, up?: number) => switchAt(piece("x", category, params, { widthCm: 61, depthCm: 20, heightCm: 46 }) as never, up);
    expect([at("lighting", { lamp: "floor" }), at("tv"), at("sofa"), at("decoration", { decor: "candles" })]).toEqual(["light", "power", null, "power"]);
    expect([at("monitor", { lightBar: true }, 20), at("monitor", { lightBar: true }, 45.5)]).toEqual(["power", "light"]);
  });

  it("keeps room for candlelight beside brighter things", () => {
    const screens = Array.from({ length: 8 }, (_, i) => piece(`m${i}`, "monitor", {}, { widthCm: 60, depthCm: 20, heightCm: 46 }));
    const ids = glowIds([...screens, ...den.furniture] as never);
    expect([ids.size, ids.has("candles")]).toEqual([6, true]);
  });

  it("wavers gently, never out", () => {
    const all = Array.from({ length: 4000 }, (_, i) => flicker(i * 0.05, 3));
    expect(Math.max(...all.map(Math.abs))).toBeLessThanOrEqual(1);
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(0.6);
  });
});
