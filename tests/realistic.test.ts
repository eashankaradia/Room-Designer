import { describe, expect, it } from "vitest";
import { apertures, daylightBounce, daylightField, daylightSetup, uncoveredRect } from "../src/lib/realisticLight";
import { lightMap } from "../src/lib/lightMap";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import type { DoorFeature, Room, WindowFeature } from "../src/lib/types";

const base = (): Room => createRoom("p", DEFAULT_ROOM_INPUT);
const win = (wall: string, closedPct = 0, kind: "curtains" | "roller" | "none" = "none"): WindowFeature =>
  ({
    id: `w-${wall}`, type: "window", label: "Window", wall, offsetCm: 100, elevationCm: 90, widthCm: 160, heightCm: 120,
    paneColumns: 2, paneRows: 1, sillDepthCm: 10, frameColor: "#fff",
    dressing: { kind, color: "#ddd", length: "floor", closedPct, extendCm: 15, hardwareColor: "#222" },
  }) as WindowFeature;
const door = (glazing: DoorFeature["glazing"], leaves: 1 | 2 = 1): DoorFeature =>
  ({ id: "d", type: "door", label: "Door", wall: "east", offsetCm: 60, elevationCm: 0, widthCm: 80 * leaves, heightCm: 200, leaves, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#fff", glazing, leadsOutside: true }) as DoorFeature;
// midday sun in the south, plan top = north
const noon = (r: Room): Room => ({ ...r, lighting: { ...r.lighting, daylight: 1, sunAzimuthDeg: 180, sunElevationDeg: 40 } });

describe("realistic daylight", () => {
  it("finds the glass in windows and in door leaves, but not solid doors", () => {
    const r = { ...base(), features: [win("south"), door("half", 2), { ...door("none"), id: "d2", wall: "west" }] };
    const aps = apertures(r);
    expect(aps.filter((a) => a.kind === "window")).toHaveLength(1);
    const glass = aps.filter((a) => a.kind === "door");
    expect(glass).toHaveLength(2); // one pane per leaf
    expect(glass[0].rect.y0).toBeGreaterThan(90); // top half only
    expect(glass[0].rect.x1).toBeLessThan(glass[1].rect.x0);
  });

  it("glass in a door into the rest of the house lets no daylight in", () => {
    const inside = { ...door("full"), leadsOutside: false };
    const shared = { ...door("full"), sharedId: "x" };
    expect(apertures({ features: [inside] })).toHaveLength(0);
    expect(apertures({ features: [shared] })).toHaveLength(0);
    expect(apertures({ features: [{ ...door("full"), leadsOutside: undefined }] })).toHaveLength(0);
  });

  it("a room with no glass gets no daylight at all", () => {
    const r = noon({ ...base(), features: [door("none")] });
    const f = daylightField(r, "sunny");
    expect(f.at(200, 200, 75)).toBe(0);
  });

  it("is brighter near the window than across the room", () => {
    const r = noon({ ...base(), features: [win("south")] });
    const f = daylightField(r, "overcast");
    const W = r.widthCm;
    const near = f.at(320, W - 60, 75);
    const far = f.at(320, 60, 75);
    expect(near).toBeGreaterThan(far * 2);
    expect(far).toBeGreaterThan(f.bounce - 1e-6);
  });

  it("lets the sun in only through a window on the sun's side", () => {
    const south = noon({ ...base(), features: [win("south")] });
    const north = noon({ ...base(), features: [win("north")] });
    const s = daylightField(south, "sunny");
    const n = daylightField(north, "sunny");
    // the south wall runs east to west, so the window is at plan x 240-400
    // somewhere on the floor in front of the south window is in a sun patch
    let sunPatch = 0;
    for (let z = 0; z < south.widthCm; z += 10) sunPatch = Math.max(sunPatch, s.at(320, z, 0));
    expect(sunPatch).toBeGreaterThan(10000);
    let northMax = 0;
    for (let z = 0; z < north.widthCm; z += 10) northMax = Math.max(northMax, n.at(320, z, 0));
    expect(northMax).toBeLessThan(2000);
    // cloudy: no sun patch
    let cloudy = 0;
    const c = daylightField(south, "overcast");
    for (let z = 0; z < south.widthCm; z += 10) cloudy = Math.max(cloudy, c.at(320, z, 0));
    expect(cloudy).toBeLessThan(3000);
  });

  it("follows which way the room faces", () => {
    // turn the room so its south wall faces north: the midday sun no longer comes in
    const r = noon({ ...base(), features: [win("south")], compass: { wall: "south", bearingDeg: 0 } });
    expect(daylightBounce(r, daylightSetup(r, r.lighting, "sunny"))).toBeLessThan(daylightBounce(noon({ ...base(), features: [win("south")] }), daylightSetup(noon(base()), noon(base()).lighting, "sunny")));
  });

  it("closing curtains and blinds cuts the light and shrinks the sun patch", () => {
    const open = noon({ ...base(), features: [win("south", 0, "roller")] });
    const half = noon({ ...base(), features: [win("south", 50, "roller")] });
    const shut = noon({ ...base(), features: [win("south", 100, "curtains")] });
    const avg = (r: Room) => lightMap(r, 75, undefined, daylightField(r, "sunny").at).average;
    expect(avg(half)).toBeLessThan(avg(open));
    expect(avg(shut)).toBeLessThan(avg(half));
    const blind = apertures(half)[0];
    expect(uncoveredRect(blind)!.y1).toBeCloseTo(90 + 120 * blind.openness);
    const shutRect = uncoveredRect(apertures(shut)[0]);
    expect(shutRect === null || shutRect.x1 - shutRect.x0 < 10).toBe(true);
  });

  it("is pitch dark at night with the lights off", () => {
    const r = { ...base(), features: [win("south")], lighting: { ...base().lighting, daylight: 0, fixtures: 0 } };
    const m = lightMap(r, 0, undefined, daylightField(r, "sunny").at);
    expect(m.max).toBe(0);
  });
});
