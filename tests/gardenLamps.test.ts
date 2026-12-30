import { outdoorLight } from "@/lib/garden/outdoorLight";
import type { RoomLighting } from "@/lib/types";
import { describe, expect, it } from "vitest";
import { GARDEN_PRESETS, newLight, placementFromPreset } from "@/lib/furniture/catalog";
import { DAY_MOMENTS, momentHour, seasonalSun, sunHeight } from "@/lib/daylight";
import { styledSources } from "@/lib/furniture/lights";
import { DEFAULT_GARDEN, createGarden } from "@/lib/garden/garden";
import { GARDEN_LAMPS, timerAllows } from "@/lib/garden/lamps";
import { emittersOf } from "@/lib/lightMap";
import { editLighting, effectiveLevel, lightOf } from "@/lib/lighting";
import type { Season } from "@/lib/types";

const garden = createGarden("home", DEFAULT_GARDEN, []);
const at = (season: Season, hour: number) => {
  const { up, ...sun } = seasonalSun(season, hour);
  void up;
  return editLighting(garden.lighting, { ...sun, sunTime: { season, hour }, fixtures: 1 });
};
const lamp = (id: string) => placementFromPreset(GARDEN_PRESETS.find((p) => p.id === id)!, garden);

describe("garden lights", () => {
  it("are all in the garden's list, with light that adds up", () => {
    for (const l of GARDEN_LAMPS) {
      const p = lamp(l.id);
      expect(newLight(p.params).lumens).toBeGreaterThan(50);
      const s = styledSources(p);
      if (l.lamp !== "strip") expect(s!.reduce((n, q) => n + q.share, 0)).toBeCloseTo(1, 6);
      expect(emittersOf({ furniture: [p] }, at("summer", 23)).length).toBeGreaterThan(0);
    }
  });

  it("aim the way they are tilted and turned", () => {
    const p = lamp("garden-light-uplight");
    expect(styledSources(p)![0].dir).toEqual([0, 1, 0]);
    const q = { ...p, rotationDeg: 90, light: { ...lightOf(p), tiltDeg: 90, beamDeg: 20 } };
    const [e] = emittersOf({ furniture: [q] }, at("summer", 23));
    // its front faces west when it is turned a quarter
    expect(e.axis![0]).toBeCloseTo(-1, 5);
    expect(e.half).toBeCloseTo(Math.PI / 18, 5);
  });
});

describe("timers", () => {
  const dusk = { timer: { from: "dusk" as const, to: "dawn" as const } };
  it("follow the sun", () => {
    expect(timerAllows(dusk, at("summer", 13))).toBe(false);
    expect(timerAllows(dusk, at("summer", 22.5))).toBe(true);
    expect(timerAllows(dusk, at("winter", 17))).toBe(true);
    expect(timerAllows(dusk, at("summer", 17))).toBe(false);
  });
  it("go off at their time, also past midnight", () => {
    const eleven = { timer: { from: "dusk" as const, to: 23 } };
    expect(timerAllows(eleven, at("winter", 20))).toBe(true);
    expect(timerAllows(eleven, at("winter", 23.5))).toBe(false);
    const late = { timer: { from: 20, to: 1 } };
    expect([19, 21, 23.5].map((h) => timerAllows(late, at("autumn", h)))).toEqual([false, true, true]);
    expect(timerAllows({ timer: { from: "dusk", to: 1 } }, at("autumn", 23))).toBe(true);
  });
  it("only matter while the light is switched on", () => {
    const p = lamp("garden-light-mushroom");
    const night = at("summer", 23);
    expect(effectiveLevel({ ...p, light: { ...lightOf(p), ...dusk } }, night)).toBe(1);
    expect(effectiveLevel({ ...p, light: { ...lightOf(p), ...dusk, on: false } }, night)).toBe(0);
    expect(effectiveLevel({ ...p, light: { ...lightOf(p), ...dusk } }, at("summer", 12))).toBe(0);
  });
});

describe("times of day", () => {
  it("follow the sun through the year", () => {
    for (const season of ["spring", "summer", "autumn", "winter"] as Season[]) {
      const hours = DAY_MOMENTS.map((m) => momentHour(season, m.id));
      expect([...hours].sort((a, b) => a - b)).toEqual(hours);
      expect(sunHeight(season, hours[1])).toBeGreaterThan(5);
      expect(seasonalSun(season, hours[3]).up).toBe(false);
      expect(seasonalSun(season, hours[4]).daylight).toBe(0);
    }
    expect(momentHour("winter", "golden")).toBeLessThan(16);
    expect(momentHour("summer", "golden")).toBeGreaterThan(18.5);
  });

  it("gets darker outside all the way from sunset to night, without a jump", () => {
    const at = (daylight: number) => outdoorLight({ daylight, sunElevationDeg: 2 } as RoomLighting, "sunny").skyLux;
    expect(Math.abs(at(0.0401) / at(0.0399) - 1)).toBeLessThan(0.05);
    const dusk = at(seasonalSun("summer", momentHour("summer", "dusk")).daylight);
    expect(dusk).toBeLessThan(40);
    expect(dusk).toBeGreaterThan(at(0) * 2);
  });
});
