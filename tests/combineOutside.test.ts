import { beforeEach, describe, expect, it } from "vitest";
import { createGarageDoor, createRoom } from "../src/lib/defaults";
import { addDesign, switchDesign } from "../src/lib/designs";
import { placementFromPreset, PRESETS } from "../src/lib/furniture/catalog";
import { boundaryIn, boundaryOf } from "../src/lib/garden/boundaries";
import { canCombine, combine, halfOf } from "../src/lib/garden/combine";
import { drivesIn, driveways, hasDrive } from "../src/lib/garden/drives";
import { createGarage, createGarden, DEFAULT_DRIVEWAY, DEFAULT_FRONT_GARDEN, DEFAULT_GARAGE } from "../src/lib/garden/garden";
import { defaultStreet, streetOf } from "../src/lib/garden/street";
import { areaCm2, shapeFromCorners } from "../src/lib/geometry/shape";
import { withShape } from "../src/lib/geometry/shapeEdit";
import { roomToHouse } from "../src/lib/house";
import { houseWalls } from "../src/lib/sharedDoors";
import { useProjectStore } from "../src/lib/store/projectStore";
import type { Room } from "../src/lib/types";

const store = () => useProjectStore.getState();
let projectId = "";
const place = (r: Room, xCm: number, zCm: number): Room => ({ ...r, house: { xCm, zCm, rotationDeg: 0, level: 0 } });
const thing = (r: Room, id: string, xCm: number, zCm: number) => ({ ...placementFromPreset(PRESETS.find((p) => p.id === id)!, r), id: `${id}-${xCm}`, xCm, zCm });
const inHouse = (r: Room, id: string) => {
  const f = r.furniture.find((x) => x.id === id)!;
  const p = roomToHouse(r, f.xCm, f.zCm);
  return [Math.round(p.x), Math.round(p.z)];
};
const preset = (c: string) => PRESETS.find((p) => p.category === c)!.id;

/** A long driveway across the front, with an L-shaped garden under its left end that runs 10 cm into it, and the garage at its right end. */
let drive: Room, garden: Room, garage: Room;
beforeEach(() => {
  useProjectStore.setState({ projects: [], rooms: [], activeProjectId: null, activeRoomId: null, inspiration: [] } as never);
  projectId = store().ensureProject();
  const lounge = place(createRoom(projectId, { name: "Lounge", lengthCm: 800, widthCm: 600, ceilingHeightCm: 240, wallThicknessCm: 10, skirtingHeightCm: 10, floorMaterial: "natural-oak", wallColor: "#fff" }), 200, 0);
  drive = place(createGarden(projectId, { ...DEFAULT_DRIVEWAY, lengthCm: 1500, widthCm: 300, street: false }, []), -220, -310);
  drive = { ...drive, boundary: boundaryIn("open"), boundaries: { east: boundaryIn("house") }, features: [{ ...createGarageDoor("east", drive), id: "big", sharedId: "door", offsetCm: 30 }] };
  drive.furniture = [thing(drive, preset("car"), 1200, 150)];
  garden = createGarden(projectId, { ...DEFAULT_FRONT_GARDEN, street: false, lengthCm: 400, widthCm: 700 }, []);
  garden = place(withShape(garden, shapeFromCorners([[0, 0], [400, 0], [400, 300], [200, 300], [200, 700], [0, 700]].map(([xCm, zCm]) => ({ xCm, zCm })))), -210, -20);
  garden = { ...garden, boundary: boundaryIn("brick"), furniture: [thing(garden, "garden-area-path", 100, 400)] };
  garage = place(createGarage(projectId, { ...DEFAULT_GARAGE, side: "west", acrossCm: 300, deepCm: 600 }, []), 1292, -310);
  garage.features = [{ ...createGarageDoor("west", garage), id: "door", offsetCm: 30, sharedId: "door" }];
  useProjectStore.setState({ rooms: [lounge, drive, garden, garage], activeRoomId: drive.id });
});

describe("combining the driveway and front garden", () => {
  it("keeps the ground of both, with the driveway laid in it", () => {
    const one = combine(garden, drive)!;
    expect(one.id).toBe(garden.id);
    // 10 cm of overlap along 400 cm
    expect(areaCm2(one)).toBeCloseTo(areaCm2(garden) + areaCm2(drive) - 400 * 10, -2);
    expect(hasDrive(one)).toBe(true);
    const xs = drivesIn(one)[0].map((p) => p.x);
    expect([Math.round(Math.min(...xs)), Math.round(Math.max(...xs))]).toEqual([-220, 1280]);
    expect(one.furniture.find((f) => f.params.drive)!.params.ground).toBe(drive.floorMaterial);
    expect(one.floorMaterial).toBe(garden.floorMaterial);
  });

  it("leaves everything where it was in the house", () => {
    const one = combine(garden, drive)!;
    const [car, path] = [drive.furniture[0].id, garden.furniture[0].id];
    expect(inHouse(one, car)).toEqual(inHouse(drive, car));
    expect(inHouse(one, path)).toEqual(inHouse(garden, path));
  });

  it("keeps the garage door joined, and the fences as they were", () => {
    store().combineOutside(garden.id, drive);
    expect(store().rooms).toHaveLength(3);
    const one = store().rooms.find((r) => r.id === garden.id)!;
    const door = one.features.find((f) => f.sharedId)!;
    const wall = houseWalls(one).find((w) => w.id === door.wall)!;
    expect(Math.round(wall.a.x)).toBe(1280);
    expect(store().rooms.find((r) => r.id === garage.id)!.features[0].sharedId).toBe(door.sharedId);
    const styles = houseWalls(one).map((w) => [Math.round(w.a.z + (w.dir.z * w.length) / 2), Math.round(w.a.x + (w.dir.x * w.length) / 2), boundaryOf(one, w.id).style] as const);
    expect(styles.find(([z]) => z === -310)![2]).toBe("open");
    expect(styles.find(([, x]) => x === 1280)![2]).toBe("house");
    expect(styles.find(([z]) => z === 680)![2]).toBe("brick");
  });

  it("is undone in one go, and moves saved inspiration over", () => {
    useProjectStore.setState({ inspiration: [{ id: "pin", roomId: drive.id }] } as never);
    const before = store().rooms;
    useProjectStore.temporal.getState().clear();
    store().combineOutside(garden.id, drive);
    expect(store().inspiration[0].roomId).toBe(garden.id);
    useProjectStore.temporal.getState().undo();
    expect(store().rooms).toEqual(before);
  });

  it("keeps every design of both", () => {
    const gravel: Room = { ...addDesign(drive, "Gravel", "current").room, floorMaterial: "gravel" };
    const first = gravel.designs.find((d) => d.id !== gravel.activeDesignId)!;
    const back = switchDesign(gravel, first.id);
    const one = combine(garden, back)!;
    expect(one.designs.length).toBe(garden.designs.length + 1);
    const grounds = one.designs.map((d) => (d.id === one.activeDesignId ? one.furniture : d.furniture!).find((f) => f.params.drive)!.params.ground);
    expect(grounds).toContain("gravel");
    expect(grounds).toContain(drive.floorMaterial);
  });

  it("lowers the kerb only where the driveway meets the road", () => {
    // the garden along the road, with the driveway beside it going up to it
    const g = place(createGarden(projectId, { ...DEFAULT_FRONT_GARDEN, street: false, lengthCm: 500, widthCm: 400 }, []), 0, 0);
    const d = place(createGarden(projectId, { ...DEFAULT_DRIVEWAY, street: false, lengthCm: 300, widthCm: 400 }, []), 500, 0);
    const one = combine({ ...g, street: defaultStreet("north", false) }, { ...d, street: defaultStreet("north", true) })!;
    expect(one.street!.droppedKerb).toBe(true);
    const run = streetOf(one, [one], 0)!;
    expect(run.to - run.from).toBeCloseTo(800);
    expect(run.drops.map((x) => x.map(Math.round))).toEqual([[500, 800]]);
  });

  it("turns a fence between the two into a piece of its own", () => {
    const g = place(createGarden(projectId, { ...DEFAULT_FRONT_GARDEN, street: false, lengthCm: 500, widthCm: 400 }, []), 0, 0);
    const d = place(createGarden(projectId, { ...DEFAULT_DRIVEWAY, street: false, lengthCm: 300, widthCm: 400 }, []), 500, 0);
    const one = combine({ ...g, boundaries: { east: boundaryIn("hedge") } }, { ...d, boundary: boundaryIn("open"), boundaries: {} })!;
    const fences = one.furniture.filter((f) => f.category === "gardenWall");
    expect(fences).toHaveLength(1);
    expect(fences[0].widthCm).toBeCloseTo(400);
    expect(Math.abs(fences[0].xCm - 500)).toBeLessThan(60);
  });

  it("opens the garden's wall where a new driveway is drawn over it", () => {
    const g = { ...place(createGarden(projectId, { ...DEFAULT_FRONT_GARDEN, street: false, lengthCm: 700, widthCm: 500 }, []), 0, 0), boundary: boundaryIn("brick"), boundaries: {} };
    const d = { ...place(createGarden(projectId, { ...DEFAULT_DRIVEWAY, street: false, lengthCm: 340, widthCm: 500 }, []), 550, 0), boundary: boundaryIn("open"), boundaries: {}, street: defaultStreet("north", true) };
    const one = combine(g, d, true)!;
    expect(one.furniture.filter((f) => f.category === "gardenWall")).toEqual([]);
    const top = houseWalls(one).filter((w) => w.normal.z > 0.99).map((w) => [Math.round(w.length), boundaryOf(one, w.id).style]);
    expect(top).toEqual([[550, "brick"], [340, "open"]]);
    const [[from, to]] = streetOf(one, [one], 0)!.drops;
    expect(Math.round(to - from)).toBe(340);
    // one already there keeps every wall
    expect(combine(g, d)!.furniture.filter((f) => f.category === "gardenWall")).toHaveLength(1);
  });

  it("only offers it when the two meet, and closes a small gap", () => {
    expect(halfOf(drive, store().rooms)?.garden.id).toBe(garden.id);
    expect(canCombine({ ...garden, house: { ...garden.house, zCm: 200 } }, drive)).toBe(false);
    const near = combine({ ...garden, house: { ...garden.house, zCm: 5 } }, drive)!;
    expect(areaCm2(near)).toBeGreaterThan(areaCm2(garden) + areaCm2(drive));
    expect(canCombine(garden, garage)).toBe(false);
  });

  it("still puts a garage door on the driveway inside it", () => {
    const one = combine(garden, drive)!;
    const [d] = driveways([one]);
    expect([Math.round(d.lengthCm), Math.round(d.widthCm), Math.round(d.house.xCm)]).toEqual([1500, 300, -220]);
  });
});
