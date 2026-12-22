import { describe, expect, it } from "vitest";
import { createFeature, createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { doorwaysOf } from "../src/lib/doorways";
import { floorsFor } from "../src/lib/materials/floors";
import { houseBounds, houseRect } from "../src/lib/house";
import { presetsFor } from "../src/lib/furniture/catalog";
import { reconcileSharedDoors } from "../src/lib/sharedDoors";
import { BOUNDARIES, boundaryIn, boundaryOf, isFenceSide, sideHeight } from "../src/lib/garden/boundaries";
import { createGarden, DEFAULT_GARDEN, likelySide } from "../src/lib/garden/garden";
import { coversGrass, groundUnder, steppingStones } from "../src/lib/garden/ground";
import { withHouseWindows } from "../src/lib/garden/houseWindows";
import { GARDEN_AREAS, GARDEN_ITEMS, gardenPresets, gardenTop } from "../src/lib/garden/items";
import { NIGHT_LUX, groundLux, outdoorExposure, outdoorLight } from "../src/lib/garden/outdoorLight";
import type { FurniturePlacement, Room, RoomLighting, WindowFeature } from "../src/lib/types";

const kitchen = (): Room => {
  const r = createRoom("home", { ...DEFAULT_ROOM_INPUT, name: "Kitchen", lengthCm: 500, widthCm: 320 });
  const win = createFeature("window", "south", r) as WindowFeature;
  const french: WindowFeature = { ...win, id: "fd", style: "frenchDoors", offsetCm: 60, widthCm: 180, elevationCm: 0, heightCm: 210 };
  const plain: WindowFeature = { ...win, id: "w1", offsetCm: 300, widthCm: 110, elevationCm: 95, heightCm: 110 };
  return { ...r, house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0 }, features: [french, plain] };
};
const home = () => {
  const k = kitchen();
  const rooms = reconcileSharedDoors([k, createGarden("home", DEFAULT_GARDEN, [k])], "home", {});
  return { rooms, kitchen: rooms[0], garden: rooms[1] };
};
const light = (l: Partial<RoomLighting>): RoomLighting => ({ ...createRoom("home", DEFAULT_ROOM_INPUT).lighting, ...l });

describe("a new garden", () => {
  it("goes on the side with the patio doors, against the house", () => {
    const k = kitchen();
    expect(likelySide([k])).toBe("south");
    const g = createGarden("home", DEFAULT_GARDEN, [k]);
    expect(houseRect(g).z0).toBeCloseTo(houseBounds([k]).z1, 0);
    expect(boundaryOf(g, "north").style).toBe("house");
    expect(boundaryOf(g, "south").style).toBe("closeboard");
  });

  it.each(["north", "east", "south", "west"] as const)("touches the house on the %s side without overlapping it", (side) => {
    const k = kitchen();
    const g = houseRect(createGarden("home", { ...DEFAULT_GARDEN, side }, [k]));
    const r = houseRect(k);
    expect(g.x0 < r.x1 && g.x1 > r.x0 && g.z0 < r.z1 && g.z1 > r.z0).toBe(false);
  });

  it("has no house wall when there is no house", () => {
    const g = createGarden("home", DEFAULT_GARDEN, []);
    expect(["north", "east", "south", "west"].every((w) => isFenceSide(g, w))).toBe(true);
  });

  it("shares the patio doors, and is seen through the other windows", () => {
    const { rooms, kitchen: k, garden } = home();
    expect(garden.features.map((f) => f.sharedId)).toEqual(["fd"]);
    const views = doorwaysOf(k, rooms, null);
    expect(views.map((d) => [d.feature.id, d.next.id])).toEqual([["fd", garden.id], ["w1", garden.id]]);
    // the window's daylight is counted as a window's, not twice
    expect(views[1].transmission).toBe(0);
  });

  it("shows the kitchen window in the house wall, only while drawing", () => {
    const { rooms, garden } = home();
    const drawn = withHouseWindows(garden, rooms);
    expect(drawn.features).toHaveLength(2);
    expect(garden.features).toHaveLength(1);
    expect(withHouseWindows(rooms[0], rooms)).toBe(rooms[0]);
  });
});

describe("fences and walls", () => {
  it("each side can have its own", () => {
    const { garden } = home();
    const g = { ...garden, boundaries: { ...garden.boundaries, east: boundaryIn("brick") } };
    expect(boundaryOf(g, "east").style).toBe("brick");
    expect(boundaryOf(g, "west").style).toBe("closeboard");
    expect(sideHeight(g, "north")).toBe(g.ceilingHeightCm);
  });

  it("keeps a height you set, not a style's usual height", () => {
    expect(boundaryIn("picket", boundaryIn("closeboard")).heightCm).toBe(90);
    expect(boundaryIn("brick", { ...boundaryIn("closeboard"), heightCm: 150 }).heightCm).toBe(150);
  });

  it("a door in a fence is a gate as tall as the fence; in the house wall it is a door", () => {
    const { garden } = home();
    const gate = createFeature("door", "west", garden);
    expect(gate.label).toMatch(/^Gate/);
    expect(gate.heightCm).toBe(180);
    expect(createFeature("door", "north", garden).label).toMatch(/^Door/);
  });
});

describe("the sun", () => {
  it("is brighter at midday than at dusk, and gone when cloudy", () => {
    const noon = outdoorLight(light({ sunElevationDeg: 60, daylight: 1 }), "sunny");
    const dusk = outdoorLight(light({ sunElevationDeg: 4, daylight: 0.25 }), "sunny");
    const cloudy = outdoorLight(light({ sunElevationDeg: 60, daylight: 1 }), "overcast");
    expect(groundLux(noon)).toBeGreaterThan(groundLux(dusk) * 4);
    expect(cloudy.sunLux).toBe(0);
    expect(cloudy.skyLux).toBeGreaterThan(NIGHT_LUX);
  });

  it("the eye adapts, but night still looks darker than day", () => {
    const drawn = (lux: number) => lux * outdoorExposure(lux);
    expect(outdoorExposure(100)).toBeGreaterThan(outdoorExposure(50000));
    expect(drawn(80000)).toBeGreaterThan(drawn(1000));
    expect(drawn(1000)).toBeGreaterThan(drawn(10));
  });
});

describe("the ground", () => {
  const area = (p: Partial<FurniturePlacement>) => ({ id: "a", category: "gardenArea", xCm: 200, zCm: 200, widthCm: 200, depthCm: 100, heightCm: 15, elevationCm: 0, rotationDeg: 0, params: { area: "plain" }, ...p }) as FurniturePlacement;

  it("things on decking stand on top of it", () => {
    expect(groundUnder({ xCm: 280, zCm: 240 }, [area({})])).toBe(15);
    expect(groundUnder({ xCm: 280, zCm: 290 }, [area({})])).toBe(0);
    expect(groundUnder({ xCm: 200, zCm: 290 }, [area({ rotationDeg: 90 })])).toBe(15);
    expect(groundUnder({ xCm: 200, zCm: 200 }, [area({ params: { area: "pond" } })])).toBe(0);
  });

  it("grass grows between stepping stones but not on them", () => {
    const run = area({ widthCm: 60, depthCm: 400, params: { area: "steppingStones" } });
    const s = steppingStones(60, 400)[0];
    expect(coversGrass(run, 200 + s.x, 200 + s.z)).toBe(true);
    expect(coversGrass(run, 200 + 200, 200)).toBe(false);
  });
});

describe("the catalogue", () => {
  it("has one entry for each thing, area and fence, with real sizes and ids of its own", () => {
    const presets = presetsFor(true);
    const ids = presets.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(gardenPresets()).toHaveLength(GARDEN_ITEMS.length + GARDEN_AREAS.length);
    for (const b of BOUNDARIES.filter((x) => x.freestanding)) expect(ids).toContain(`garden-wall-${b.id}`);
    for (const p of presets) expect(Math.min(p.widthCm, p.depthCm, p.heightCm), p.id).toBeGreaterThan(0);
  });

  it("keeps garden things out of rooms and offers ground, not floors, outside", () => {
    expect(presetsFor(false).some((p) => p.category === "garden" || p.category === "gardenArea" || p.category === "gardenWall")).toBe(false);
    expect(floorsFor(true).some((f) => f.id === "lawn")).toBe(true);
    expect(floorsFor(false).some((f) => f.id === "lawn")).toBe(false);
    for (const a of GARDEN_AREAS) expect(floorsFor(true).some((f) => f.id === a.ground), a.id).toBe(true);
  });

  it("a taller table keeps its top in proportion", () => {
    const i = GARDEN_ITEMS.find((x) => x.topCm !== undefined)!;
    expect(gardenTop({ category: "garden", heightCm: i.heightCm * 2, params: { garden: i.kind } })).toBeCloseTo(i.topCm! * 2, 0);
  });
});
