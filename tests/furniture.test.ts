import { describe, expect, it } from "vitest";
import { againstNearestWall, analyseLayout, bounds, footprint, polygonGap, polygonsOverlap, snapPosition } from "../src/lib/geometry/furniture";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { createFeature, createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import type { FurniturePlacement, Room } from "../src/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Living room" });
const preset = (id: string) => PRESETS.find((p) => p.id === id)!;
const place = (r: Room, id: string, patch: Partial<FurniturePlacement> = {}) => {
  const p = { ...placementFromPreset(preset(id), r), ...patch };
  r.furniture.push(p);
  return p;
};

describe("footprints", () => {
  it("keeps exact dimensions and rotates clockwise seen from above", () => {
    const p = { xCm: 100, zCm: 100, widthCm: 200, depthCm: 40, rotationDeg: 0 };
    expect(bounds(footprint(p))).toEqual({ minX: 0, maxX: 200, minZ: 80, maxZ: 120 });
    const turned = bounds(footprint({ ...p, rotationDeg: 90 }));
    expect(turned.maxX - turned.minX).toBeCloseTo(40);
    expect(turned.maxZ - turned.minZ).toBeCloseTo(200);
  });

  it("detects overlap and measures gaps between rotated pieces", () => {
    const a = footprint({ xCm: 0, zCm: 0, widthCm: 100, depthCm: 100, rotationDeg: 0 });
    const b = footprint({ xCm: 150, zCm: 0, widthCm: 100, depthCm: 100, rotationDeg: 0 });
    expect(polygonsOverlap(a, b)).toBe(false);
    expect(polygonGap(a, b).distance).toBeCloseTo(50);
    const c = footprint({ xCm: 90, zCm: 0, widthCm: 100, depthCm: 100, rotationDeg: 45 });
    expect(polygonsOverlap(a, c)).toBe(true);
    // touching edges are not a collision
    const d = footprint({ xCm: 100, zCm: 0, widthCm: 100, depthCm: 100, rotationDeg: 0 });
    expect(polygonsOverlap(a, d)).toBe(false);
  });
});

describe("snapping", () => {
  it("snaps flush to a wall within the threshold", () => {
    const r = room();
    const p = place(r, "tv-unit", { xCm: 250, zCm: 25, rotationDeg: 0 }); // 40 deep: flush would be z = 20
    expect(snapPosition(p, r, [], 8).zCm).toBe(20);
    expect(snapPosition({ ...p, zCm: 40 }, r, [], 8).zCm).toBe(40);
  });

  it("snaps alongside another piece", () => {
    const r = room();
    const a = place(r, "sideboard", { xCm: 200, zCm: 100 }); // spans x 120..280
    const b = place(r, "bedside", { xCm: 306, zCm: 160 }); // 45 wide: flush to a's right edge is 302.5
    expect(snapPosition(b, r, [a], 8).xCm).toBe(302.5);
  });

  it("puts a piece against the nearest wall facing into the room", () => {
    const r = room();
    const p = place(r, "sofa-3", { xCm: 250, zCm: 290 });
    const res = againstNearestWall(p, r);
    expect(res.wall).toBe("south");
    expect(res.rotationDeg).toBe(180);
    expect(res.zCm).toBe(320 - 95 / 2);
  });
});

describe("layout analysis", () => {
  it("reports collisions but ignores rugs under furniture", () => {
    const r = room();
    const sofa = place(r, "sofa-3", { xCm: 200, zCm: 200 });
    const table = place(r, "coffee-rect", { xCm: 200, zCm: 210 });
    place(r, "rug-medium", { xCm: 200, zCm: 200 });
    const issues = analyseLayout(r);
    expect(issues.filter((i) => i.kind === "collision")).toHaveLength(1);
    expect(issues[0].ids.sort()).toEqual([sofa.id, table.id].sort());
    expect(sofa.xCm).toBe(200); // never moved
  });

  it("allows a lamp resting on a table", () => {
    const r = room();
    place(r, "bedside", { xCm: 100, zCm: 100 });
    place(r, "lamp-table", { xCm: 100, zCm: 100, elevationCm: 55 });
    expect(analyseLayout(r).filter((i) => i.kind === "collision")).toHaveLength(0);
  });

  it("warns about blocked doors, windows, walls and tight walkways", () => {
    const r = room();
    const door = { ...createFeature("door", "south", r), offsetCm: 40 }; // south wall: runs from x=500 westward
    const win = { ...createFeature("window", "north", r) }; // centred, sill 90
    r.features = [door, win];
    place(r, "wardrobe", { xCm: 500 - 40 - 38, zCm: 320 - 40 }); // right in the door swing
    place(r, "sideboard", { xCm: 250, zCm: 22.5 }); // 80 tall, under a 90 cm sill: fine
    place(r, "plant", { xCm: 250, zCm: 30, elevationCm: 0 }); // 130 tall in front of the window
    place(r, "sofa-3", { xCm: 150, zCm: 150 });
    place(r, "armchair", { xCm: 150 + 105 + 41 + 30, zCm: 150 }); // 30 cm from the sofa
    place(r, "box", { xCm: 10, zCm: 160 }); // through the west wall
    const kinds = analyseLayout(r).map((i) => i.kind);
    expect(kinds).toContain("door");
    expect(kinds).toContain("window");
    expect(kinds).toContain("walkway");
    expect(kinds).toContain("outside");
    expect(analyseLayout(r).filter((i) => i.kind === "window")).toHaveLength(1);
  });

  it("flags pieces too large for the room", () => {
    const r = room();
    place(r, "box", { widthCm: 600 });
    expect(analyseLayout(r)[0].kind).toBe("tooLarge");
  });
});

describe("placing new pieces", () => {
  it("puts a new piece in clear floor space instead of on top of another", () => {
    const room = createRoom("p", { ...DEFAULT_ROOM_INPUT, lengthCm: 500, widthCm: 400 });
    const sofa = PRESETS.find((p) => p.id === "sofa-3")!;
    const first = placementFromPreset(sofa, room);
    expect([first.xCm, first.zCm]).toEqual([250, 200]);
    const withFirst = { ...room, furniture: [first] };
    const second = placementFromPreset(sofa, withFirst);
    expect(polygonsOverlap(footprint(first), footprint(second))).toBe(false);
    // rugs still go in the middle, under things
    const rug = placementFromPreset(PRESETS.find((p) => p.category === "rug")!, withFirst);
    expect([rug.xCm, rug.zCm]).toEqual([250, 200]);
  });
});
