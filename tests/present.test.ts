import { describe, expect, it } from "vitest";
import { createRoom } from "@/lib/defaults";
import { PRESENT_MOMENTS, presentAs, presentHome } from "@/lib/garden/present";
import { layOut } from "@/lib/garden/styles";
import { effectiveLevel, isLight } from "@/lib/lighting";
import type { Room } from "@/lib/types";

const garden = (): Room => {
  const r = { ...createRoom("p", { name: "Garden", lengthCm: 1000, widthCm: 1200, ceilingHeightCm: 240, wallThicknessCm: 12, skirtingHeightCm: 0, floorMaterial: "lawn", wallColor: "#ffffff" }), kind: "garden" as const };
  let n = 0;
  return { ...r, ...layOut(r, [r], "entertaining", () => `n${n++}`) };
};

describe("showing a garden off", () => {
  it("goes from bright to dark, without touching the garden", () => {
    const g = garden();
    const was = JSON.stringify(g);
    const [day, golden, night] = PRESENT_MOMENTS.map((m) => presentAs(g, m.id).lighting);
    expect(day.daylight).toBeGreaterThan(golden.daylight);
    expect(golden.daylight).toBeGreaterThan(night.daylight);
    expect(golden.sunKelvin).toBeLessThan(day.sunKelvin);
    expect(night.daylight).toBe(0);
    expect(JSON.stringify(g)).toBe(was);
  });
  it("has every light on at night, whatever its switch or timer says", () => {
    const g = garden();
    g.lighting = { ...g.lighting, fixtures: 0 };
    g.furniture = g.furniture.map((f, i) => (f.light ? { ...f, light: { ...f.light, on: i % 2 === 0, timer: { from: 6, to: 7 } } } : f));
    const n = presentAs(g, "night");
    const lights = n.furniture.filter(isLight);
    expect(lights.length).toBeGreaterThan(0);
    for (const l of lights) expect(effectiveLevel(l, n.lighting)).toBeGreaterThan(0);
  });
  it("gives back the same copies, so nothing is drawn again for no reason", () => {
    const rooms = [garden(), garden()];
    expect(presentHome(rooms, "golden")).toBe(presentHome(rooms, "golden"));
    expect(presentHome(rooms, "golden")[0]).toBe(presentAs(rooms[0], "golden"));
    expect(presentAs(rooms[0], "midday", "winter")).not.toBe(presentAs(rooms[0], "midday"));
  });
});
