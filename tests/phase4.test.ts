import { finishParts, uprightRuns } from "../src/lib/geometry/walls";
import { describe, expect, it } from "vitest";
import { sofaLayout, type LRect } from "../src/lib/furniture/sofa";
import { footprintParts, partsOverlap, footprint, bounds } from "../src/lib/geometry/furniture";
import { PRESETS, placementFromPreset, tvSize } from "../src/lib/furniture/catalog";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { kelvinToRgb, applyPreset, editLighting, effectiveLevel, defaultLight, pointCandela, spotCandela } from "../src/lib/lighting";
import { migrateRoomV4 } from "../src/lib/store/projectStore";
import { finishLabel, panelSpan, panelSplit, resolveWallFinish, WALLPAPERS, PANELLING, DECORATIVE } from "../src/lib/materials/walls";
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

  it("stops tiles at their own height, and leaves tiles saved without one full height", () => {
    const tiles = { kind: "decorative", color: "#fff", decorative: "metroTile" } as const;
    expect(panelSplit({ ...tiles, decorativeHeightCm: 135 }, 240)).toBe(135);
    expect(panelSplit({ ...tiles, decorativeHeightCm: 0 }, 240)).toBeNull();
    // a height left over from panelling tried earlier doesn't cut tiles short
    expect(panelSplit({ ...tiles, panelHeightCm: 90 }, 240)).toBeNull();
    expect(finishLabel({ ...tiles, decorativeHeightCm: 135 }, 240)).toBe("Metro tiles up to 135 cm");
    expect(finishLabel(tiles, 240)).toBe("Metro tiles");
  });

  it("runs panelling part of the way along a wall, wherever it is put, and never past the corners", () => {
    const p = { kind: "panelling", color: "#fff", panelling: "shaker", panelWidthCm: 200 } as const;
    expect(panelSpan(p, 500)).toEqual([150, 350]);
    expect(panelSpan({ ...p, panelPlace: "left" }, 500)).toEqual([0, 200]);
    expect(panelSpan({ ...p, panelPlace: "right" }, 500)).toEqual([300, 500]);
    expect(panelSpan({ ...p, panelPlace: "custom", panelFromCm: 40 }, 500)).toEqual([40, 240]);
    expect(panelSpan({ ...p, panelPlace: "custom", panelFromCm: 450 }, 500)).toEqual([300, 500]);
    // panelling saved without a width, or wider than a short wall, covers the wall
    expect(panelSpan({ ...p, panelWidthCm: undefined }, 500)).toBeNull();
    expect(panelSpan(p, 180)).toBeNull();
    expect(panelSpan({ ...p, kind: "paint" }, 500)).toBeNull();
    expect(finishLabel({ ...p, panelHeightCm: 90 }, 240, 500)).toBe("Shaker panels up to 90 cm, 200 cm wide");
    expect(finishLabel(p, 240, 180)).toBe("Shaker panels");
  });

  it("cuts a wall round part-width panelling without losing any of it", () => {
    const rects = [{ x0: 0, x1: 120, y0: 0, y1: 240 }, { x0: 120, x1: 500, y0: 0, y1: 240 }];
    const parts = finishParts(rects, { x0: 100, x1: 300, y1: 90 });
    const area = (ps: typeof parts) => ps.reduce((n, { r }) => n + (r.x1 - r.x0) * (r.y1 - r.y0), 0);
    expect(area(parts)).toBe(500 * 240);
    expect(area(parts.filter((x) => x.covered))).toBe(200 * 90);
    // the strip at the end of the panelling stops at a door and carries on above a window
    expect(uprightRuns(100, 104, 90, [{ x0: 80, x1: 160, y0: 0, y1: 200 }])).toEqual([]);
    expect(uprightRuns(100, 104, 240, [{ x0: 80, x1: 160, y0: 90, y1: 200 }])).toEqual([[0, 90], [200, 240]]);
  });

  it("defines every pattern with a real tile size", () => {
    for (const d of [...WALLPAPERS, ...PANELLING, ...DECORATIVE]) {
      expect(d.tileWCm).toBeGreaterThan(0);
      expect(d.tileHCm).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("TV mounting", async () => {
  const { mountTvOnWall, standTv, moveTvAlongWall, tvWall } = await import("../src/lib/furniture/tvMount");
  const withUnit = () => {
    const r = room();
    const unit = { ...placementFromPreset(PRESETS.find((p) => p.category === "tvUnit")!, r), xCm: 200, zCm: 320 - 20, rotationDeg: 180 };
    r.furniture.push(unit);
    const tv = { ...placementFromPreset(preset("tv-65-wall"), r), xCm: 400, zCm: 100 };
    r.furniture.push(tv);
    return { r, unit, tv };
  };

  it("mounts the TV on the wall behind the TV unit, centred and above it", () => {
    const { r, unit, tv } = withUnit();
    const { patch } = mountTvOnWall(tv, r);
    const placed = { ...tv, ...patch };
    expect(tvWall(placed, r)).toBe("south");
    expect(placed.xCm).toBe(200);
    expect(placed.zCm).toBeCloseTo(320 - placed.depthCm / 2);
    expect(placed.elevationCm).toBeGreaterThanOrEqual(unit.elevationCm + unit.heightCm + 15);
    expect(r.lengthCm).toBe(500); // room untouched
  });

  it("without a unit, uses the nearest wall at seated eye level", () => {
    const r = room();
    const tv = { ...placementFromPreset(preset("tv-65-wall"), r), xCm: 480, zCm: 160 };
    const placed = { ...tv, ...mountTvOnWall(tv, r).patch };
    expect(tvWall(placed, r)).toBe("east");
    expect(placed.elevationCm + placed.heightCm / 2).toBeCloseTo(105, 0);
  });

  it("moves along or between walls and stays inside the wall", () => {
    const r = room();
    const tv = { ...placementFromPreset(preset("tv-65-wall"), r) };
    expect(moveTvAlongWall(tv, r, "west").zCm).toBe(160);
    expect(moveTvAlongWall(tv, r, "north", 0).xCm).toBeCloseTo(tv.widthCm / 2);
  });

  it("stands the TV on the unit when taken off the wall", () => {
    const { r, unit, tv } = withUnit();
    const { patch } = standTv(tv, r);
    expect(patch.elevationCm).toBe(unit.elevationCm + unit.heightCm);
    expect(patch.xCm).toBe(unit.xCm);
    expect(patch.params?.tvMount).toBe("stand");
  });
});
