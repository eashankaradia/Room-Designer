import { describe, expect, it } from "vitest";
import { sofaLayout, type LRect } from "../src/lib/furniture/sofa";
import { footprintParts, partsOverlap, footprint, bounds } from "../src/lib/geometry/furniture";
import { PRESETS, placementFromPreset, tvSize } from "../src/lib/furniture/catalog";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { kelvinToRgb, applyPreset, editLighting, effectiveLevel, defaultLight, pointCandela, spotCandela } from "../src/lib/lighting";
import { migrateRoomV4 } from "../src/lib/store/projectStore";
import { panelSplit, resolveWallFinish, WALLPAPERS, PANELLING, DECORATIVE } from "../src/lib/materials/walls";
import type { FurniturePlacement, Room } from "../src/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Living room" });
const preset = (id: string) => PRESETS.find((p) => p.id === id)!;
const inside = (rects: LRect[], x: number, z: number) => rects.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);

describe("sofa layouts", () => {
  const base = { widthCm: 274, depthCm: 241, heightCm: 83, category: "sofa" as const };

  it("puts a right-hand chaise at +X (as you face the sofa) and leaves the rest free", () => {
    const lay = sofaLayout({ ...base, depthCm: 160, params: { chaise: "right", seatDepthCm: 95 } });
    expect(lay.parts).toHaveLength(2);
    expect(inside(lay.parts, 120, 70)).toBe(true); // chaise end, front right
    expect(inside(lay.parts, -120, 70)).toBe(false); // in front of the left seats
    const left = sofaLayout({ ...base, depthCm: 160, params: { chaise: "left", seatDepthCm: 95 } });
    expect(inside(left.parts, -120, 70)).toBe(true);
    expect(inside(left.parts, 120, 70)).toBe(false);
  });

  it("builds the Jax corner sofa as an L with free floor inside it", () => {
    const p = { ...placementFromPreset(preset("sofa-corner"), room()), xCm: 250, zCm: 200, rotationDeg: 0 };
    const lay = sofaLayout(p);
    expect(lay.parts).toHaveLength(2);
    expect(lay.sectionDepth).toBe(106);
    expect(inside(lay.parts, 120, 100)).toBe(true); // the return, at the right
    expect(inside(lay.parts, -100, 100)).toBe(false); // inside the L
    // a 60 cm table tucked inside the L does not collide with the sofa
    const table = footprint({ xCm: 250 - 60, zCm: 200 + 60, widthCm: 60, depthCm: 60, rotationDeg: 0 });
    expect(partsOverlap(footprintParts(p), [table])).toBe(false);
    // but it does collide with the plain bounding box
    expect(partsOverlap([footprint(p)], [table])).toBe(true);
  });

  it("marks chosen seats as recliners and adds footrest floor when open", () => {
    const params = { recliners: [0, 2], seatDepthCm: 95 };
    const closed = sofaLayout({ widthCm: 220, depthCm: 95, heightCm: 85, category: "sofa", params });
    expect(closed.seats.filter((s) => s.recliner)).toHaveLength(2);
    expect(closed.openParts).toHaveLength(0);
    const open = sofaLayout({ widthCm: 220, depthCm: 95, heightCm: 85, category: "sofa", params: { ...params, reclined: true, openDepthCm: 160 } });
    expect(open.openParts).toHaveLength(2);
    expect(Math.max(...open.openParts.map((r) => r.z1))).toBeCloseTo(160 - 95 / 2);
  });

  it("matches plan and 3D because the rotated footprint comes from the same layout", () => {
    const p = { ...placementFromPreset(preset("sofa-corner"), room()), xCm: 200, zCm: 200, rotationDeg: 90 } as FurniturePlacement;
    const b = bounds(footprintParts(p).flat());
    expect(b.maxX - b.minX).toBeCloseTo(241);
    expect(b.maxZ - b.minZ).toBeCloseTo(274);
  });
});

describe("TVs", () => {
  it("sizes a 65 inch panel from its diagonal", () => {
    const t = tvSize(65, "wall");
    expect(t.widthCm).toBeCloseTo(145.9, 0);
    expect(t.heightCm).toBeCloseTo(82.7, 0);
    expect(tvSize(65, "stand").depthCm).toBeGreaterThan(t.depthCm);
  });
});

describe("lighting", () => {
  it("turns colour temperature into warm and cool colours", () => {
    const warm = kelvinToRgb(2700);
    const cool = kelvinToRgb(6500);
    expect(warm[0]).toBeGreaterThan(warm[2]);
    expect(cool[2]).toBeGreaterThan(warm[2]);
  });

  it("switches presets and marks manual edits as custom", () => {
    const evening = applyPreset("warmEvening");
    expect(evening.preset).toBe("warmEvening");
    expect(evening.daylight).toBeLessThan(applyPreset("brightDay").daylight);
    expect(editLighting(evening, { exposure: 1.2 }).preset).toBe("custom");
  });

  it("respects each light's switch and the overhead switch", () => {
    const L = { ...applyPreset("warmEvening"), overhead: false };
    const pendant = { params: { lamp: "pendant" as const }, light: defaultLight("pendant") };
    const floor = { params: { lamp: "floor" as const }, light: defaultLight("floor") };
    expect(effectiveLevel(pendant, L)).toBe(0);
    expect(effectiveLevel(floor, L)).toBeGreaterThan(0);
    expect(effectiveLevel({ ...floor, light: { ...floor.light, on: false } }, L)).toBe(0);
  });

  it("concentrates a narrow spot more than a bare bulb", () => {
    expect(spotCandela(500, 30)).toBeGreaterThan(pointCandela(500));
  });
});

describe("wall finishes", () => {
  it("migrates the old single wall colour into a paint finish", () => {
    const old: Partial<Room> = { ...room() };
    delete old.wallFinish;
    delete old.lighting;
    delete old.views;
    const migrated = migrateRoomV4({ ...old, wallColor: "#112233", wallFinishes: { north: { color: "#445566" } } } as unknown as Room);
    expect(migrated.wallFinish).toMatchObject({ kind: "paint", color: "#112233" });
    expect(resolveWallFinish(migrated, "north").color).toBe("#445566");
    expect(resolveWallFinish(migrated, "south").color).toBe("#112233");
    expect(migrated.lighting.preset).toBeDefined();
    expect(migrated.views).toEqual([]);
    expect("wallColor" in migrated).toBe(false);
  });

  it("splits panelled walls at the dado height and never above the ceiling", () => {
    expect(panelSplit({ kind: "panelling", color: "#fff", panelling: "shaker", panelHeightCm: 90 }, 240)).toBe(90);
    expect(panelSplit({ kind: "paint", color: "#fff" }, 240)).toBeNull();
    const full = panelSplit({ kind: "panelling", color: "#fff", panelling: "shaker", panelHeightCm: 400 }, 240);
    expect(full === null || full <= 240).toBe(true);
  });

  it("defines every pattern with a real tile size", () => {
    for (const d of [...WALLPAPERS, ...PANELLING, ...DECORATIVE]) {
      expect(d.tileWCm).toBeGreaterThan(0);
      expect(d.tileHCm).toBeGreaterThanOrEqual(0);
    }
  });
});
