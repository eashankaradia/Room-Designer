import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { applyPreset, switchLights } from "../src/lib/lighting";
import { bounceLux, directLux, emittersOf, lightMap, luxAt } from "../src/lib/lightMap";
import type { Room } from "../src/lib/types";

const lamp = (r: Room, lampKind: string) => {
  const p = PRESETS.find((x) => x.category === "lighting" && x.params.lamp === lampKind)!;
  return placementFromPreset(p, r);
};

describe("light map", () => {
  it("follows the inverse-square law straight under a bulb", () => {
    const e = { id: "a", kind: "point" as const, x: 0, z: 0, y: 200, candela: 100, lumens: 1257 };
    expect(directLux(e, 0, 0, 0)).toBeCloseTo(25, 5); // 100 cd at 2 m
    expect(directLux(e, 0, 0, 100)).toBeCloseTo(100, 5); // 1 m
    expect(directLux(e, 0, 0, 250)).toBe(0); // surface above the bulb
  });

  it("is brighter under a ceiling light than in the corners, and dark with lights off", () => {
    let r = createRoom("p", DEFAULT_ROOM_INPUT);
    r = { ...r, lighting: applyPreset("warmEvening") };
    const light = { ...lamp(r, "ceiling"), xCm: r.lengthCm / 2, zCm: r.widthCm / 2 };
    r = { ...r, furniture: [light] };
    const centre = luxAt(r, r.lengthCm / 2, r.widthCm / 2);
    const corner = luxAt(r, 10, 10);
    expect(centre).toBeGreaterThan(corner * 1.5);
    expect(centre).toBeGreaterThan(40);
    const map = lightMap(r);
    expect(map.max).toBeGreaterThan(map.average);
    expect(map.min).toBeLessThan(map.average);
    const off = switchLights(r.furniture, r.lighting, null, false);
    expect(lightMap({ ...r, ...off }).average).toBe(0);
  });

  it("counts bounced light from the total lumens", () => {
    const r = createRoom("p", { ...DEFAULT_ROOM_INPUT, lengthCm: 400, widthCm: 400, ceilingHeightCm: 250 });
    const surface = 2 * (16 + 10 + 10);
    expect(bounceLux(r, [{ id: "a", kind: "point", x: 0, z: 0, y: 0, candela: 0, lumens: 1000 }])).toBeCloseTo((1000 * 0.5) / (surface * 0.5), 5);
  });

  it("only lights up the spotlight's beam", () => {
    let r = createRoom("p", DEFAULT_ROOM_INPUT);
    r = { ...r, lighting: applyPreset("warmEvening") };
    const spot = { ...lamp(r, "spot"), xCm: 100, zCm: 100 };
    r = { ...r, furniture: [spot] };
    const [e] = emittersOf(r, r.lighting);
    expect(directLux(e, 100, 100, 0)).toBeGreaterThan(50);
    expect(directLux(e, 400, 300, 0)).toBe(0);
  });
});

describe("switching lights", () => {
  it("switching a light on in daylight turns the room's fittings up so it shines", () => {
    let r = createRoom("p", DEFAULT_ROOM_INPUT);
    const l = { ...lamp(r, "ceiling"), light: { on: false, lumens: 1600, kelvin: 3000 } };
    r = { ...r, furniture: [l], lighting: { ...applyPreset("daylight"), overhead: false } };
    expect(r.lighting.fixtures).toBe(0);
    const next = switchLights(r.furniture, r.lighting, l.id, true);
    expect(next.furniture[0].light!.on).toBe(true);
    expect(next.lighting.fixtures).toBe(1);
    expect(next.lighting.overhead).toBe(true);
    expect(emittersOf({ furniture: next.furniture }, next.lighting)).toHaveLength(1);
    // switching off leaves the room's settings alone
    const off = switchLights(next.furniture, next.lighting, l.id, false);
    expect(off.lighting).toBe(next.lighting);
  });
});
