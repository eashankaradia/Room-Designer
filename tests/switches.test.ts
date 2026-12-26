import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { styledSources } from "../src/lib/furniture/lights";
import { MONITOR_SIZES, lightBarLayout, monitorLayout, monitorSize } from "../src/lib/furniture/screens";
import { glowIds, glowOf, isOn, lightsRoom, powerOf, switched } from "../src/lib/furniture/switches";
import { applyPreset, isLight, lampOf, lightOf } from "../src/lib/lighting";
import { directLux, emittersOf } from "../src/lib/lightMap";
import { roomAt } from "../src/lib/live/house";
import { buildKitchen } from "../src/components/viewport/furniture/kitchen/buildKitchen";
import { buildHousehold } from "../src/components/viewport/furniture/household/buildHousehold";
import { buildAccessory } from "../src/components/viewport/furniture/dressing/buildAccessory";
import { buildSmall, type SmallKind } from "../src/components/viewport/furniture/household/buildSmall";
import type { DressingDecor } from "../src/lib/furniture/dressing";
import type { FurniturePlacement } from "../src/lib/types";

const room = { ...createRoom("p", DEFAULT_ROOM_INPUT), lighting: applyPreset("ambientEvening") };
const place = (id: string, over: Partial<FurniturePlacement> = {}) => ({ ...placementFromPreset(PRESETS.find((p) => p.id === id)!, room), id, xCm: 200, zCm: 200, elevationCm: 0, rotationDeg: 0, ...over });
const byParam = (key: "decor" | "household" | "appliance", value: string) => placementFromPreset(PRESETS.find((p) => p.params[key] === value)!, room);
const on = (p: FurniturePlacement): FurniturePlacement => ({ ...p, params: switched(p, true) });
const off = (p: FurniturePlacement): FurniturePlacement => ({ ...p, params: switched(p, false) });
const lumens = (p: FurniturePlacement) => emittersOf({ furniture: [p] }, room.lighting).reduce((n, e) => n + e.lumens, 0);

describe("things with a screen or a light", () => {
  it("can all be switched: every piece drawn with a lit part has a switch", () => {
    const lit = (parts: Array<{ mat: string }>) => parts.some((q) => ["glow", "ember", "display"].includes(q.mat));
    const missed: string[] = [];
    for (const preset of PRESETS) {
      const p = placementFromPreset(preset, room);
      const size = { w: p.widthCm, d: p.depthCm, h: p.heightCm };
      let parts: Array<{ mat: string }> = [];
      if (p.category === "household") parts = buildHousehold(p, []);
      else if (p.params.kitchenDesign) parts = buildKitchen(p.params.kitchenDesign, p, false);
      else if (p.category === "decoration" && p.params.decor) {
        for (const build of [() => buildAccessory(p.params.decor as DressingDecor, size), () => buildSmall(p.params.decor as SmallKind, size)]) {
          try {
            parts = parts.concat(build());
          } catch {
            // drawn by the other one, or by hand
          }
        }
      }
      if (lit(parts) && !powerOf(p)) missed.push(preset.id);
    }
    expect(missed).toEqual([]);
  });

  it("give the room light when on and none when off", () => {
    for (const p of [place("monitor"), place("laptop"), byParam("decor", "candles"), byParam("decor", "fishTank"), byParam("decor", "smartDisplay"), byParam("decor", "projector"), byParam("household", "christmasTree"), byParam("household", "woodStove"), byParam("appliance", "extractor")]) {
      expect(lumens(on(p)), p.name).toBeCloseTo(glowOf(p)!.lumens, 3);
      expect(lumens(off(p)), p.name).toBe(0);
      expect(Math.hypot(...glowOf(p)!.dir)).toBeCloseTo(1, 2);
    }
  });

  it("start as they usually are", () => {
    expect(isOn(place("monitor"))).toBe(false);
    expect(isOn(byParam("decor", "candles"))).toBe(false);
    expect(isOn(byParam("household", "christmasTree"))).toBe(true);
    expect(powerOf(byParam("household", "piano"))).toBeNull();
    expect(lightsRoom(byParam("decor", "router"))).toBe(false);
  });

  it("light the room in 3D from the same pieces whether they are on or off", () => {
    const furniture = Array.from({ length: 9 }, (_, i) => place("monitor", { id: `m${i}`, widthCm: 50 + i }));
    const ids = glowIds(furniture);
    expect(ids.size).toBe(6);
    expect(ids.has("m8") && !ids.has("m0")).toBe(true);
    expect([...glowIds(furniture.map(on))].sort()).toEqual([...ids].sort());
  });

  it("a monitor lights what it faces, not what is behind it", () => {
    const p = on(place("monitor", { elevationCm: 74 }));
    const [e] = emittersOf({ furniture: [p] }, room.lighting);
    expect(directLux(e, 200, 260, 74)).toBeGreaterThan(5);
    expect(directLux(e, 200, 140, 74)).toBe(0);
  });

  it("come on in the live day when somebody is using them", () => {
    const desk = { ...room, furniture: [place("monitor"), byParam("decor", "candles")] };
    const at = (hour: number, doing: "work" | "chat", vibe: "everyday" | "cosy") => roomAt(desk, { hour, day: 0, season: "winter", vibe } as never, new Map([["a", { roomId: desk.id, doing }]]), []).furniture.map(isOn);
    expect(at(10, "work", "everyday")).toEqual([true, false]);
    expect(at(20, "chat", "cosy")).toEqual([false, true]);
  });
});

describe("computer monitors", () => {
  it("have a screen of the size they are sold as", () => {
    for (const { inches, wide } of MONITOR_SIZES) {
      const p = place("monitor", { ...monitorSize(inches, wide), params: { screenInches: inches, screenWide: wide } });
      const { glass, y0 } = monitorLayout(p);
      expect(Math.hypot(glass.w, glass.h) / 2.54).toBeCloseTo(inches, 0);
      expect(y0).toBeGreaterThan(8);
    }
  });

  it("take a light bar, which lights the desk and not the screen", () => {
    const p = place("monitor-light-bar", { elevationCm: 74 });
    expect(isLight(p) && lampOf(p)).toBe("screenBar");
    expect(isLight(place("monitor"))).toBe(false);
    const [bar] = styledSources(p)!;
    expect(bar.at[2]).toBeGreaterThan(monitorLayout(p).z);
    expect(bar.dir[2]).toBeGreaterThan(0);
    expect(lightBarLayout(p).w).toBeLessThan(p.widthCm);
    const lux = emittersOf({ furniture: [p] }, room.lighting).reduce((n, e) => n + directLux(e, 200, 225, 74), 0);
    expect(lux).toBeGreaterThan(200);
    // each has its own switch
    expect(lumens({ ...p, light: { ...lightOf(p), on: false } })).toBe(0);
    expect(lumens({ ...on(p), light: { ...lightOf(p), on: false } })).toBeCloseTo(glowOf(p)!.lumens, 3);
  });
});
