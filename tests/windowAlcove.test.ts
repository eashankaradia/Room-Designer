import { describe, expect, it } from "vitest";
import { createFeature, createRoom, DEFAULT_ROOM_INPUT } from "@/lib/defaults";
import { placementFromPreset, PRESETS } from "@/lib/furniture/catalog";
import { placeOn, surfacesFor } from "@/lib/furniture/placeOn";
import { dragPlacement } from "@/lib/geometry/drag";
import { analyseLayout } from "@/lib/geometry/furniture";
import { moveResting } from "@/lib/geometry/rest";
import { wallFrame, wallToPlan } from "@/lib/geometry/room";
import { apertures, daylightSetup, inSunThrough, skyLuxAt } from "@/lib/realisticLight";
import type { FurniturePlacement, Room, WindowFeature } from "@/lib/types";
import { alcoveOf, followSill, onSills, sillPieces, sillUnder, wallBackAt, withSills } from "@/lib/windowAlcove";

const roomWith = (patch: Partial<WindowFeature> = {}, wall = "north"): Room => {
  const r = createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Test", lengthCm: 500, widthCm: 400 });
  const win = { ...(createFeature("window", wall, r) as WindowFeature), id: "w", offsetCm: 150, widthCm: 160, elevationCm: 90, heightCm: 110, sillDepthCm: 4, alcoveCm: 30, ...patch };
  return { ...r, features: [win], furniture: [] };
};
const vase = (r: Room, at: Partial<FurniturePlacement> = {}): FurniturePlacement => ({ ...placementFromPreset(PRESETS.find((p) => p.id === "vase")!, r), id: "vase", ...at });
const win = (r: Room) => r.features[0] as WindowFeature;

describe("windows in an alcove", () => {
  it("only plain windows go back, and a deep alcove reaches past the wall", () => {
    const r = roomWith();
    expect(alcoveOf(win(r))).toBe(30);
    expect(wallBackAt(win(r), 12)).toBe(40);
    expect(wallBackAt(win(r), 60)).toBe(60);
    expect(alcoveOf({ ...win(r), style: "frenchDoors" })).toBe(0);
    expect(wallBackAt({ ...win(r), alcoveCm: undefined }, 12)).toBe(12);
  });

  it.each(["north", "east", "south", "west"])("the sill on the %s wall runs from the window out over the wall", (wall) => {
    const r = roomWith({}, wall);
    const [sill] = sillPieces(r);
    const f = wallFrame(r, wall);
    const mid = wallToPlan(f, 230, -13);
    expect(sill.xCm).toBeCloseTo(mid.x);
    expect(sill.zCm).toBeCloseTo(mid.z);
    expect(sill.depthCm).toBe(34);
    const p = vase(r);
    const on = { ...p, ...placeOn(p, sill, r) };
    expect(on.elevationCm).toBeCloseTo(91.5);
    expect(sillUnder({ ...r }, on)?.id).toBe("w");
    expect(analyseLayout({ ...r, furniture: [on] })).toEqual([]);
  });

  it("is somewhere to put things, and dragging a vase over it stands it there", () => {
    const r = roomWith();
    const p = vase(r, { xCm: 250, zCm: 200, elevationCm: 0 });
    const room = { ...r, furniture: [p] };
    expect(surfacesFor(p, { furniture: withSills(room) }).map((s) => s.name)).toEqual([`${win(r).label} sill`]);
    const d = dragPlacement(p, room, 230, -15, { pxToCm: 0.5, floating: false });
    expect(d.elevationCm).toBeCloseTo(91.5);
    expect(dragPlacement(p, room, 230, 60, { pxToCm: 0.5, floating: false }).elevationCm).toBe(0);
    // and it stays there when it is nudged along
    const on = { ...p, xCm: 230, zCm: -15, elevationCm: 91.5 };
    const moved = onSills(r, [on], (all) => moveResting(all, "vase", { xCm: 260 }));
    expect(moved).toHaveLength(1);
    expect(moved[0].elevationCm).toBeCloseTo(91.5);
  });

  it("things on the sill go with the window, and come down in the room when the alcove goes", () => {
    const r = roomWith();
    const p = vase(r, { xCm: 230, zCm: -15, elevationCm: 91.5 });
    const to = (patch: Partial<WindowFeature>) => {
      const after = followSill(r, { ...r, features: [{ ...win(r), ...patch }] }, "w", [p]);
      // the sill itself never ends up among the furniture
      expect(after.map((f) => f.id)).toEqual(["vase"]);
      return after[0];
    };
    expect(to({ offsetCm: 200 })).toMatchObject({ xCm: 280, zCm: -15 });
    expect(to({ elevationCm: 60 }).elevationCm).toBeCloseTo(61.5);
    const shallow = to({ alcoveCm: 12 });
    expect(sillUnder(roomWith({ alcoveCm: 12 }), shallow)).toBeTruthy();
    for (const gone of [to({ alcoveCm: undefined }), followSill(r, { ...r, features: [] }, "w", [p])[0]]) {
      expect(gone.elevationCm).toBe(0);
      expect(gone.zCm - gone.depthCm / 2).toBeGreaterThanOrEqual(0.9);
    }
    const same = [p];
    expect(followSill(r, { ...r, features: [{ ...win(r), frameColor: "#000" }] }, "w", same)).toBe(same);
  });

  it("the alcove's sides keep some of the light out", () => {
    const flat = roomWith({ alcoveCm: undefined }, "south");
    const deep = roomWith({}, "south");
    const sky = (r: Room, x: number, z: number) => skyLuxAt(apertures(r)[0], wallFrame(r, "south"), 1000, x, z, 0);
    expect(apertures(flat)[0].setBackCm).toBeUndefined();
    expect(sky(deep, 270, 300)).toBeLessThan(sky(flat, 270, 300));
    expect(sky(deep, 270, 300)).toBeGreaterThan(0);
    // close under the window and hard to one side, the sides of the alcove hide it
    expect(sky(deep, 20, 385)).toBeLessThan(sky(flat, 20, 385) * 0.5);
    // low, slanting sun that got in at the edge of a flush window is stopped by the alcove's side
    const sun = { ...daylightSetup(flat, flat.lighting, "sunny"), sunDir: [0.6, 0.4, 0.693] as [number, number, number], sunLux: 50000 };
    const f = wallFrame(flat, "south");
    let more = 0;
    for (let x = 10; x < 500; x += 10)
      for (let z = 10; z < 400; z += 10) {
        const a = inSunThrough(apertures(flat)[0], f, sun, x, z, 0);
        const b = inSunThrough(apertures(deep)[0], f, sun, x, z, 0);
        expect(b && !a).toBe(false);
        if (a && !b) more++;
      }
    expect(more).toBeGreaterThan(0);
  });
});
