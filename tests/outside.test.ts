import { beforeEach, describe, expect, it } from "vitest";
import { createRoom } from "../src/lib/defaults";
import { isOpen, doorwaysOf } from "../src/lib/doorways";
import { rollerSlats, sectionPlaces, upAndOverPlace } from "../src/lib/garageDoor";
import { boundaryOf } from "../src/lib/garden/boundaries";
import { DEFAULT_DRIVEWAY, DEFAULT_FRONT_GARDEN, DEFAULT_GARAGE, DEFAULT_GARDEN, frontSide } from "../src/lib/garden/garden";
import { KERB_CM, DROPPED_KERB_CM, kerbDrop, streetLeaders, streetOf } from "../src/lib/garden/street";
import { overlappingRooms, storeyOf } from "../src/lib/house";
import { useProjectStore } from "../src/lib/store/projectStore";
import type { WallSide } from "../src/lib/types";

const store = () => useProjectStore.getState();
const place = (id: string) => store().rooms.find((r) => r.id === id)!;

beforeEach(() => {
  useProjectStore.setState({ projects: [], rooms: [], activeProjectId: null, activeRoomId: null } as never);
  const projectId = store().ensureProject();
  const lounge = createRoom(projectId, { name: "Lounge", lengthCm: 700, widthCm: 500, ceilingHeightCm: 240, wallThicknessCm: 10, skirtingHeightCm: 10, floorMaterial: "natural-oak", wallColor: "#fff" });
  useProjectStore.setState({ rooms: [lounge], activeRoomId: lounge.id });
});

describe("places outside", () => {
  it("are on their own page of the plan but stand on the ground floor", () => {
    for (const id of [store().addGarden(DEFAULT_GARDEN), store().addGarden(DEFAULT_FRONT_GARDEN), store().addGarden(DEFAULT_DRIVEWAY), store().addGarage(DEFAULT_GARAGE)]) {
      expect(storeyOf(place(id))).toBe("outside");
      expect(place(id).house.level).toBe(0);
      store().moveRoomToFloor(id, 1);
      expect(place(id).house.level).toBe(0);
    }
  });

  it("takes the front as the side across from the back garden", () => {
    store().addGarden({ ...DEFAULT_GARDEN, side: "east" });
    expect(frontSide(store().rooms)).toBe("west");
  });

  for (const side of ["north", "south", "east", "west"] as WallSide[])
    for (const order of ["driveway first", "garage first"])
      it(`never overlap, ${side} side, ${order}`, () => {
        const drive = () => store().addGarden({ ...DEFAULT_DRIVEWAY, side });
        const garage = () => store().addGarage({ ...DEFAULT_GARAGE, side });
        store().addGarden({ ...DEFAULT_FRONT_GARDEN, side });
        const [d, g] = order === "driveway first" ? [drive(), garage()] : [garage(), drive()].reverse();
        expect(overlappingRooms(store().rooms)).toEqual([]);
        // the garage opens onto the driveway, whose side there is the garage's front
        const theirs = place(d).features.find((f) => f.type === "door" && f.garage);
        const own = place(g).features.find((f) => f.type === "door" && f.garage);
        expect(own?.sharedId).toBeTruthy();
        expect(theirs?.sharedId).toBe(own?.sharedId);
        expect(theirs && boundaryOf(place(d), theirs.wall).style).toBe("house");
      });
});

describe("a garage added to a house with a driveway in front of it", () => {
  for (const side of ["north", "south", "east", "west"] as WallSide[])
    it(`goes beside the house and the driveway meets it, ${side} side`, () => {
      const d = store().addGarden({ ...DEFAULT_DRIVEWAY, side });
      const before = place(d).house;
      const g = store().addGarage({ ...DEFAULT_GARAGE, side });
      expect(overlappingRooms(store().rooms)).toEqual([]);
      expect(place(d).features.some((f) => f.sharedId && f.sharedId === place(g).features[0].sharedId)).toBe(true);
      // it only slides along the front of the house
      expect(side === "north" || side === "south" ? place(d).house.zCm : place(d).house.xCm).toBe(side === "north" || side === "south" ? before.zCm : before.xCm);
    });
});

describe("a garage door", () => {
  it("opens on both sides at once, and you see through it", () => {
    const g = store().addGarage(DEFAULT_GARAGE);
    const d = store().addGarden(DEFAULT_DRIVEWAY);
    const door = place(g).features[0];
    store().updateFeature(g, door.id, { openAngleDeg: 90 });
    const other = place(d).features.find((f) => f.sharedId === door.sharedId)!;
    expect(other.type === "door" && isOpen(other) && other.swing).toBe("outward");
    expect(doorwaysOf(place(g), store().rooms, null)[0]).toMatchObject({ seeThrough: true, next: { id: d } });
  });

  it("is upright when shut and clear of the opening when up, never through the ceiling", () => {
    for (const s of sectionPlaces(208, 5, 30, 0)) expect(s).toMatchObject({ z: 0, lean: 0 });
    for (const s of sectionPlaces(208, 5, 30, 1)) {
      expect(s.y).toBeGreaterThan(208);
      expect(s.y).toBeLessThanOrEqual(238.01);
    }
    const up = upAndOverPlace(208, 1);
    expect(up.y).toBeCloseTo(208);
    expect(up.lean).toBeCloseTo(Math.PI / 2);
    expect(rollerSlats(208, 0)).toBe(27);
    expect(rollerSlats(208, 1)).toBe(0);
  });
});

describe("the road", () => {
  it("is one road past neighbouring places, lowered only at the driveway", () => {
    const f = store().addGarden(DEFAULT_FRONT_GARDEN);
    const d = store().addGarden(DEFAULT_DRIVEWAY);
    const rooms = store().rooms;
    expect(streetLeaders(rooms).map((r) => r.id)).toEqual([f]);
    const run = streetOf(place(f), rooms, 100)!;
    const twin = streetOf(place(d), rooms, 100)!;
    expect(run.to - run.from).toBe(twin.to - twin.from);
    expect(run.to - run.from).toBe(place(f).lengthCm + place(d).lengthCm + 200);
    expect(run.drops).toHaveLength(1);
    const [a, b] = run.drops[0];
    expect(b - a).toBe(place(d).lengthCm);
    expect(kerbDrop(run, (a + b) / 2)).toBe(KERB_CM - DROPPED_KERB_CM);
    expect(kerbDrop(run, a > 0 ? 100 : b + 200)).toBe(0);
  });
});
