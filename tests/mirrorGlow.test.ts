import { describe, expect, it } from "vitest";
import { mirrorGlow, MIRROR_REFLECTANCE, type MirrorPose } from "../src/lib/mirrorGlow";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import type { FurniturePlacement, Room, WindowFeature } from "../src/lib/types";

const base = (): Room => {
  const r = createRoom("p", DEFAULT_ROOM_INPUT);
  return { ...r, furniture: [], features: [], lighting: { ...r.lighting, daylight: 1, sunAzimuthDeg: 180, sunElevationDeg: 40, fixtures: 1, overhead: true } };
};
const southWindow = { id: "w", type: "window", label: "Window", wall: "south", offsetCm: 100, elevationCm: 90, widthCm: 160, heightCm: 120, paneColumns: 2, paneRows: 1, sillDepthCm: 10, frameColor: "#fff" } as WindowFeature;
const lamp = (x: number, z: number, on = true): FurniturePlacement =>
  ({ id: `l${x}`, name: "Floor lamp", category: "lighting", modelKind: "procedural", xCm: x, zCm: z, rotationDeg: 0, elevationCm: 0, widthCm: 40, depthCm: 40, heightCm: 160, color: "#fff", accentColor: "#222", params: { lamp: "floor" }, light: { on, kelvin: 2700, lumens: 800 } }) as FurniturePlacement;
// a mirror on the north wall, facing south into the room
const onNorth = (r: Room): MirrorPose => ({ x: r.lengthCm / 2, z: 2, y: 150, n: [0, 0, 1] });

describe("mirror glow (realistic lighting)", () => {
  it("a dark room gives a mirror nothing to send back", () => {
    const r = { ...base(), lighting: { ...base().lighting, daylight: 0, fixtures: 0 } };
    const g = mirrorGlow(r, "sunny", onNorth(r));
    expect(g.lux).toBe(0);
    expect(g.luminance).toBe(0);
  });

  it("sends back 92% of the light falling on it", () => {
    const r = { ...base(), features: [southWindow] };
    const g = mirrorGlow(r, "overcast", onNorth(r));
    expect(g.lux).toBeGreaterThan(0);
    expect(g.luminance).toBeCloseTo((MIRROR_REFLECTANCE * g.lux) / Math.PI, 6);
  });

  it("glows more facing a window than with its back to it", () => {
    const r = { ...base(), features: [southWindow] };
    const facing = mirrorGlow(r, "overcast", onNorth(r));
    const away = mirrorGlow(r, "overcast", { ...onNorth(r), z: r.widthCm - 2, n: [0, 0, -1] });
    expect(facing.lux).toBeGreaterThan(away.lux * 1.5);
  });

  it("a lamp in front of the mirror adds light; one behind its plane doesn't", () => {
    const r = base();
    const none = mirrorGlow(r, "overcast", onNorth(r)).lux;
    const front = mirrorGlow({ ...r, furniture: [lamp(r.lengthCm / 2, 80)] }, "overcast", onNorth(r)).lux;
    expect(front).toBeGreaterThan(none);
    // the same lamp, with the mirror turned to face the wall: only the even bounce light is left
    const behind = mirrorGlow({ ...r, furniture: [lamp(r.lengthCm / 2, 80)] }, "overcast", { ...onNorth(r), n: [0, 0, -1] }).lux;
    expect(behind).toBeLessThan(front);
  });

  it("takes the colour of the light on it: warm lamps at night, cooler by day", () => {
    const night = { ...base(), lighting: { ...base().lighting, daylight: 0 }, furniture: [lamp(250, 80)] };
    const g = mirrorGlow(night, "overcast", onNorth(night));
    expect(g.rgb[0]).toBe(1);
    expect(g.rgb[2]).toBeLessThan(0.7);
    const day = { ...base(), features: [southWindow], lighting: { ...base().lighting, fixtures: 0 } };
    const d = mirrorGlow(day, "overcast", onNorth(day));
    expect(d.rgb[2]).toBeGreaterThan(g.rgb[2]);
  });

  it("shows a window it faces as a reflected light behind the glass, aimed out through it", () => {
    const r = { ...base(), features: [southWindow] };
    const g = mirrorGlow(r, "overcast", { ...onNorth(r), w: 160, h: 120 });
    const win = g.images.find((i) => i.kind === "window");
    expect(win).toBeDefined();
    expect(win!.pos[2]).toBeLessThan(0); // behind the north wall
    expect(win!.angle).toBeGreaterThan(0);
  });

  it("throws back a beam of sunlight when the sun falls on it", () => {
    // low winter sun from the south reaches the north wall
    const r = { ...base(), features: [{ ...southWindow, elevationCm: 60, heightCm: 160 }], lighting: { ...base().lighting, sunElevationDeg: 12, fixtures: 0 } };
    const low = { ...onNorth(r), y: 80, w: 160, h: 100 };
    const g = mirrorGlow(r, "sunny", low);
    const sun = g.images.find((i) => i.kind === "sun");
    expect(sun).toBeDefined();
    // seen in the glass, the sun is as high as the real one, behind the north wall: so the beam heads down, back into the room
    expect(sun!.pos[1]).toBeGreaterThan(low.y);
    expect(sun!.pos[2]).toBeLessThan(0);
    expect(mirrorGlow(r, "overcast", low).images.some((i) => i.kind === "sun")).toBe(false);
  });
});
