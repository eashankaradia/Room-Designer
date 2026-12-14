import { describe, expect, it } from "vitest";
import { compassPoint, daylightLux, glazing, planUpBearing, sunPlanAzimuth, sunPosition, wallBearing } from "../src/lib/daylight";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import type { Room, WindowFeature } from "../src/lib/types";

const withWindow = (closedPct: number, kind: "curtains" | "none" = "curtains"): Room => {
  const r = createRoom("p", DEFAULT_ROOM_INPUT);
  const w = {
    id: "w", type: "window", label: "Window 1", wall: "south", offsetCm: 100, elevationCm: 90, widthCm: 160, heightCm: 120,
    paneColumns: 2, paneRows: 1, sillDepthCm: 10, frameColor: "#fff",
    dressing: { kind, color: "#ddd", length: "floor", closedPct, extendCm: 15, hardwareColor: "#222" },
  } as WindowFeature;
  return { ...r, features: [w] };
};

describe("compass", () => {
  it("a window wall facing 30° turns the plan so the sun comes from the right side", () => {
    const compass = { wall: "south" as const, bearingDeg: 30 };
    expect(planUpBearing(compass)).toBe(210);
    expect(wallBearing(compass, "south")).toBe(30);
    expect(wallBearing(compass, "east")).toBe(300);
    expect(compassPoint(30)).toBe("NNE");
    // a sun due south-west (225) is almost straight behind the plan's top (210) on the plan
    expect(sunPlanAzimuth(225, compass)).toBe(15);
    expect(planUpBearing(undefined)).toBe(0);
  });

  it("puts the sun roughly where it is in the UK", () => {
    const noonJune = sunPosition(6, 12);
    expect(noonJune.azimuthDeg).toBeGreaterThan(170);
    expect(noonJune.azimuthDeg).toBeLessThan(190);
    expect(noonJune.elevationDeg).toBeGreaterThan(58);
    expect(noonJune.elevationDeg).toBeLessThan(64);
    expect(sunPosition(12, 12).elevationDeg).toBeLessThan(18);
    expect(sunPosition(6, 18).azimuthDeg).toBeGreaterThan(260); // evening sun in the west
    expect(sunPosition(12, 20).elevationDeg).toBeLessThan(0);
  });
});

describe("curtains and daylight", () => {
  it("closing curtains cuts the daylight that gets in", () => {
    const open = withWindow(0);
    const closed = withWindow(100);
    expect(glazing(open).openness).toBe(1);
    expect(glazing(closed).openness).toBeCloseTo(0.05, 5);
    const a = daylightLux(open, 1).lux;
    expect(a).toBeGreaterThan(50);
    expect(daylightLux(closed, 1).lux).toBeLessThan(a * 0.1);
    expect(daylightLux(open, 0).lux).toBe(0);
  });
});

describe("season and time of day", () => {
  it("lights a summer afternoon brightly and a winter evening not at all", async () => {
    const { seasonalSun } = await import("../src/lib/daylight");
    const summer = seasonalSun("summer", 15);
    expect(summer.up).toBe(true);
    expect(summer.daylight).toBeGreaterThan(1);
    expect(summer.sunAzimuthDeg).toBeGreaterThan(190); // south-west in the afternoon
    const winter = seasonalSun("winter", 18);
    expect(winter.up).toBe(false);
    expect(winter.daylight).toBe(0);
    expect(seasonalSun("winter", 12).sunKelvin).toBeLessThan(summer.sunKelvin);
  });
});
