import { describe, expect, it } from "vitest";
import { createFeature, createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { doorwaysOf } from "../src/lib/doorways";
import { floorsFor } from "../src/lib/materials/floors";
import { houseBounds, houseRect, roomToHouse } from "../src/lib/house";
import { turnY } from "../src/lib/doorways";
import { presetsFor } from "../src/lib/furniture/catalog";
import { reconcileSharedDoors } from "../src/lib/sharedDoors";
import { BOUNDARIES, boundaryIn, boundaryOf, isFenceSide, sideHeight } from "../src/lib/garden/boundaries";
import { createGarden, DEFAULT_GARDEN, likelySide } from "../src/lib/garden/garden";
import { coversGrass, groundUnder, steppingStones } from "../src/lib/garden/ground";
import { gardensTogether, houseFromOutside, houseInRoom, inTheWay, keepInView, openingsOntoGardens, realHouseSides, storeyAbove } from "../src/lib/garden/outside";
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
    // only the doors are a doorway: a window's daylight is counted as a window's, not twice
    expect(doorwaysOf(k, rooms, null).map((d) => d.feature.id)).toEqual(["fd"]);
    expect(openingsOntoGardens(k, rooms).map((o) => [o.opening.id, o.gardens.map((g) => g.id)])).toEqual([["fd", [garden.id]], ["w1", [garden.id]]]);
  });

  it("shows the kitchen window in the house wall, only while drawing", () => {
    const { rooms, garden } = home();
    const drawn = withHouseWindows(garden, rooms);
    expect(drawn.features).toHaveLength(2);
    expect(garden.features).toHaveLength(1);
    expect(withHouseWindows(rooms[0], rooms)).toBe(rooms[0]);
  });
});

describe("the house and garden together", () => {
  const win = (r: Room, wall: string, id: string, at: Partial<WindowFeature> = {}): WindowFeature => ({ ...(createFeature("window", "south", r) as WindowFeature), id, wall, offsetCm: 60, widthCm: 100, ...at });
  const room = (name: string, xCm: number, zCm: number, level = 0): Room => ({ ...createRoom("home", { ...DEFAULT_ROOM_INPUT, name, lengthCm: 400, widthCm: 300, wallThicknessCm: 12 }), id: name, house: { xCm, zCm, rotationDeg: 0, level }, features: [] });

  it("a window sees a garden it doesn't touch, unless the house is in the way or it faces away", () => {
    const a = room("a", 0, 0);
    a.features = [win(a, "east", "east"), win(a, "west", "west"), win(a, "south", "south")];
    const b = room("b", 0, 312);
    // 1.5 m of nothing between the house and the garden, and every side of it open
    const g = { ...createGarden("home", { ...DEFAULT_GARDEN, side: "east", againstHouse: false }, [a, b]), house: { xCm: 562, zCm: 0, rotationDeg: 0 as const, level: 0 } };
    expect(openingsOntoGardens(a, [a, b, g]).map((o) => o.opening.id)).toEqual(["east"]);
    const c = room("c", 412, 0);
    expect(openingsOntoGardens(a, [a, b, c, { ...g, house: { ...g.house, xCm: 824 } }])).toEqual([]);
  });

  it("an upstairs window looks down on it", () => {
    const { rooms } = home();
    const up = room("up", 0, 0, 1);
    up.features = [win(up, "south", "s"), win(up, "north", "n")];
    expect(openingsOntoGardens(up, [...rooms, up]).map((o) => o.opening.id)).toEqual(["s"]);
    const garden = rooms[1];
    expect(storeyAbove(garden, "north", [...rooms, up])).toBe(false); // it stops short of the wall
    expect(storeyAbove(garden, "north", [...rooms, { ...up, widthCm: 320 }])).toBe(true);
  });

  it("draws outside walls only, with their windows, and not where the garden draws the house wall", () => {
    const a = room("a", 0, 0);
    const b = room("b", 412, 0);
    a.features = [win(a, "south", "s"), win(a, "east", "inside")];
    const g = createGarden("home", DEFAULT_GARDEN, [a, b]);
    const covered = (rs: ReturnType<typeof houseFromOutside>, name: string, side: string) => {
      const w = rs.find((r) => r.room.id === name)!.walls.find((x) => x.wall.id === side)!;
      return { hidden: w.gaps.some((q) => q.x0 <= 0 && q.x1 >= w.wall.length && q.y0 <= 0 && q.y1 >= 240), features: w.features.map((f) => f.id) };
    };
    const open = houseFromOutside([a, b, g], [{ ...g, boundaries: {}, boundary: boundaryIn("open") }]);
    expect(covered(open, "a", "south")).toEqual({ hidden: false, features: ["s"] });
    expect(covered(open, "a", "east")).toEqual({ hidden: true, features: [] });
    expect(covered(open, "b", "west").hidden).toBe(true);
    expect(covered(houseFromOutside([a, b, g], [g]), "a", "south")).toEqual({ hidden: true, features: [] });
    expect(covered(houseFromOutside([a, b, g], [g], true), "a", "south").hidden).toBe(false);
  });

  it("shows the house itself, windows and all, where a garden's house sides stand a little off it", () => {
    const a = room("a", 0, 0);
    a.features = [win(a, "south", "s"), win(a, "east", "e")];
    const flush = { ...createGarden("home", DEFAULT_GARDEN, [a]), boundaries: { north: boundaryIn("house") } };
    expect(realHouseSides(flush, [a, flush]).size).toBe(0);
    // 8 cm further from the wall than one lined up with it, and no wider than the room
    const g = { ...flush, lengthCm: 420, house: { ...flush.house, xCm: -10, zCm: 320 } };
    expect(realHouseSides(g, [a, g]).get("north")).toEqual([{ roomId: "a", wall: "south" }]);
    const south = () => houseFromOutside([a, g], [g])[0].walls.find((w) => w.wall.id === "south")!;
    expect(south().gaps).toEqual([]);
    expect(south().features.map((f) => f.id)).toEqual(["s"]);
    // with a door of its own the garden draws that side, with the room's windows in it
    const door = { ...createFeature("door", "north", g), offsetCm: 20, widthCm: 80 };
    const own = { ...g, features: [door] };
    expect(realHouseSides(own, [a, own]).size).toBe(0);
    expect(withHouseWindows(own, [a, own]).features).toHaveLength(2);
    // too far off, or along too little of the side, it isn't this wall
    expect(realHouseSides({ ...g, house: { ...g.house, zCm: 420 } }, [a, g]).size).toBe(0);
    expect(realHouseSides({ ...g, lengthCm: 900 }, [a, g]).size).toBe(0);
  });

  it("the house steps out of the way when it is between you and the garden", () => {
    const { rooms, garden } = home();
    const [house] = houseFromOutside(rooms, [garden]);
    const c = keepInView(garden);
    const behind = { x: 250, y: 500, z: -900 };
    const inFront = { x: 250, y: 500, z: 2000 };
    expect(inTheWay(house, behind, c)).toBe(true);
    expect(inTheWay(house, inFront, c)).toBe(false);
  });

  it("joins gardens that touch, and puts the house where the plan has it", () => {
    const { rooms, garden } = home();
    const b = houseRect(garden);
    const drive = { ...garden, id: "drive", house: { ...garden.house, xCm: b.x1 + 10 } };
    const far = { ...garden, id: "far", house: { ...garden.house, xCm: b.x1 + 3000 } };
    expect(gardensTogether(garden, [...rooms, drive, far]).map((g) => g.id)).toEqual([garden.id, "drive"]);
    for (const rotationDeg of [0, 90, 180, 270] as const) {
      const r = { ...garden, house: { ...garden.house, rotationDeg } };
      const at = houseInRoom(r);
      const p = roomToHouse(r, 120, 340);
      const q = turnY(p.x, p.z, at.turnDeg);
      expect(at.x + q.x).toBeCloseTo(120);
      expect(at.z + q.z).toBeCloseTo(340);
    }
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
