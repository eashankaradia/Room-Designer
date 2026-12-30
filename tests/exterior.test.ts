import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { houseFromOutside } from "../src/lib/garden/outside";
import { entranceOf, facingOf, frontOf, isSeen, openingLooks, READY_MADE, readyMadeFor, sideFacing, sideOf, placeOf, reachFor, stretchAt, stretchesOf, stretchesWithin, swapHalves, withFront, withHalf, withHalves, withOpeningLooks, withWalls, type WallReach } from "../src/lib/exterior/design";
import { completeWall, EXTERIOR_MATERIALS, inMaterial } from "../src/lib/exterior/walls";
import { brickUnits, wallSurface } from "../src/lib/exterior/surface";
import { completeRoof, LEAN_RISE_CM, roofParts, slopeOf } from "../src/lib/exterior/roof";
import { detailBrick, trimOf, trimsFor, withTrim, withTrimOnWindows } from "../src/lib/exterior/trim";
import { cornersOf } from "../src/components/viewport/garden/buildHouse";
import { useProjectStore } from "../src/lib/store/projectStore";
import { daylightLux, glazing } from "../src/lib/daylight";
import { apertures, uncoveredRect } from "../src/lib/realisticLight";
import type { ExteriorDesign, Room, WindowFeature } from "../src/lib/types";

const room = (id: string, xCm: number, level = 0, over: Partial<Room> = {}): Room => ({ ...createRoom("home", { ...DEFAULT_ROOM_INPUT, name: id, lengthCm: 400, widthCm: 300, ceilingHeightCm: 240 }), id, house: { xCm, zCm: 0, rotationDeg: 0, level }, wallThicknessCm: 12, features: [], ...over });
const win = (id: string, wall: string) => ({ type: "window", id, wall, label: id, offsetCm: 100, widthCm: 120, elevationCm: 90, heightCm: 110, paneColumns: 2, paneRows: 1, sillDepthCm: 4, frameColor: "#ffffff" }) as Room["features"][number];
const door = (id: string, wall: string) => ({ type: "door", id, wall, label: id, offsetCm: 20, widthCm: 90, elevationCm: 0, heightCm: 205, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#112233", leadsOutside: true }) as Room["features"][number];

const home = () => [room("a", 0, 0, { features: [win("w1", "south"), door("front", "west")] }), room("b", 412), room("up", 0, 1, { features: [win("w2", "north")] })];
const finish = (d: ExteriorDesign, id: string, wall: string, level = 0) => stretchesOf(d, id, wall, { level, way: "south", y0: 0, y1: 240 })[0].wall;
const red: ExteriorDesign = { wall: { material: "redBrick", color: "#a4553c" } };

describe("the sides of the house", () => {
  it("takes the front from the front door, and left and right from facing it", () => {
    expect(frontOf(home())).toBe("west");
    expect(frontOf(home(), "south")).toBe("south");
    // looking at a front that faces south, west is on your left
    expect(sideFacing("west", "south")).toBe("left");
    expect(sideFacing("east", "south")).toBe("right");
    for (const s of ["front", "back", "left", "right"] as const) expect(sideFacing(facingOf(s, "east"), "east")).toBe(s);
  });

  it("finds the front door, on the outside of its wall", () => {
    const outside = houseFromOutside(home(), [], true);
    const at = entranceOf(outside, "south")!;
    expect(at.way).toBe("west");
    expect(at.x).toBeCloseTo(-12);
    expect(at.z).toBeGreaterThan(0);
    expect(entranceOf(outside.filter((r) => r.room.id === "b"), "south")).toBeNull();
  });

  it("reaches the walls that are seen, and never one between two rooms", () => {
    const outside = houseFromOutside(home(), [], true);
    const wallsWithin = (_: unknown, at: { roomId: string; wall: string }, reach: WallReach, front: "south") => stretchesWithin(outside, red, { ...at, y: 100 }, reach, front).map((x) => x.key);
    const at = { roomId: "a", wall: "south" };
    expect(wallsWithin(outside, at, "part", "south")).toEqual(["a/south"]);
    expect(wallsWithin(outside, at, "side", "south").sort()).toEqual(["a/south", "b/south", "up/south"]);
    expect(wallsWithin(outside, at, "floor", "south").sort()).toEqual(["a/north", "a/south", "a/west", "b/east", "b/north", "b/south"]);
    const inner = outside.find((r) => r.room.id === "a")!.walls.find((w) => w.wall.id === "east")!;
    expect(isSeen(inner)).toBe(false);
    expect(sideOf(inner, "south")).toBe("right");
  });
});

describe("finishes", () => {
  it("the last change wins, and one wall can go back to the house's own", () => {
    const stone = inMaterial("rubbleStone");
    const white = inMaterial("smoothRender");
    let d = withWalls(red, [{ key: "a/south", half: "bottom" }], "part", stone);
    expect(finish(d, "a", "south")).toEqual(stone);
    expect(finish(d, "a", "north")).toEqual(red.wall);
    d = withWalls(d, [{ key: "a/south", half: "bottom" }], "part", null);
    expect(d.walls).toBeUndefined();
    expect(withWalls({ ...red, walls: { "a/south": stone } }, [], "house", white)).toEqual({ wall: white, walls: undefined });
  });

  it("bonds repeat without a gap or an overlap", () => {
    for (const p of ["stretcher", "thirdBond", "flemish", "english", "stack"]) {
      const { wCm, hCm, units } = brickUnits(p);
      expect(units.reduce((n, u) => n + (u.x1 - u.x0) * (u.y1 - u.y0), 0)).toBeCloseTo(wCm * hCm);
      expect(units[0].y1 - units[0].y0).toBe(7.5);
    }
  });

  it("every material draws, near the colour that was picked", () => {
    for (const m of EXTERIOR_MATERIALS) {
      const s = wallSurface({ material: m.id, color: m.color }, 128);
      expect(s.color.length).toBe(s.w * s.h * 4);
      const want = parseInt(m.color.slice(1), 16);
      for (const [k, shift] of [16, 8, 0].entries()) {
        let sum = 0;
        for (let i = 0; i < s.w * s.h; i++) sum += s.color[i * 4 + k];
        // dark beams cover nearly half of a timber frame, and slats have dark gaps
        expect(Math.abs(sum / (s.w * s.h) - ((want >> shift) & 255)), `${m.id} ${k}`).toBeLessThan(m.id === "tudorFrame" ? 100 : m.id === "timberSlats" ? 60 : 45);
      }
      expect(completeWall({ material: m.id, color: m.color, pattern: "english" }).pattern).toBe(m.patterns?.includes("english") ? "english" : (m.patterns?.[0] ?? "stretcher"));
    }
  }, 30000);
});

describe("roofs", () => {
  const parts = (rooms: Room[]) => roofParts(houseFromOutside(rooms, [], true));
  const wide = (p: { box: { x0: number; x1: number; z0: number; z1: number } }) => [p.box.x1 - p.box.x0, p.box.z1 - p.box.z0].map(Math.round);

  it("covers rooms side by side with one roof, its ridge the long way", () => {
    const [p, ...more] = parts([room("a", 0), room("b", 412)]);
    expect(more).toEqual([]);
    expect(p.along).toBe("x");
    expect(p.ends).toEqual(["open", "open"]);
    expect(wide(p)).toEqual([836, 324]);
  });

  it("leans a lower roof on the taller part of the house, under its windows", () => {
    const all = parts([room("a", 0), room("up", 0, 1), room("b", 412)]);
    expect(all).toHaveLength(2);
    const low = all.find((p) => p.lean)!;
    expect([low.along, low.lean, low.rooms]).toEqual(["z", -1, ["b"]]);
    const roof = completeRoof({ shape: "gable", pitchDeg: 50 });
    expect(slopeOf(low, roof) * (wide(low)[0] + roof.overhangCm)).toBeLessThanOrEqual(LEAN_RISE_CM + 0.01);
    expect(all.find((p) => !p.lean)!.rooms).toEqual(["up"]);
  });

  it("runs a wing's ridge into the middle of the main roof", () => {
    const wing = room("w", 0, 0, { house: { xCm: 0, zCm: 312, rotationDeg: 0, level: 0 }, lengthCm: 250, widthCm: 250 });
    const all = parts([room("a", 0), room("b", 412), wing]);
    expect(all).toHaveLength(2);
    expect(all[1].along).toBe("z");
    expect([...all[1].ends].sort()).toEqual(["open", "roof"]);
    const main = all[0].box;
    expect([all[1].box.z0, all[1].box.z1]).toContain((main.z0 + main.z1) / 2);
  });

  it("roofs over a landing nobody has drawn upstairs", () => {
    const all = parts([room("a", 0), room("b", 412), room("c", 824), room("ua", 0, 1), room("uc", 824, 1)]);
    expect(all).toHaveLength(1);
    expect(wide(all[0])[0]).toBe(1248);
  });
});

describe("schemes", () => {
  const start = () => useProjectStore.setState({ projects: [{ id: "home", name: "Home", createdAt: "", updatedAt: "" }], rooms: home(), activeProjectId: "home", activeRoomId: "a" });
  const state = () => useProjectStore.getState();
  const frame = (roomId: string, id: string) => (state().rooms.find((r) => r.id === roomId)!.features.find((f) => f.id === id) as { frameColor?: string }).frameColor;

  it("switching never loses one: walls, windows and doors all come back", () => {
    start();
    state().setExterior("home", (d) => withWalls(d, [{ key: "a/south", half: "bottom" }], "part", inMaterial("ashlarStone")));
    state().updateFeature("a", "w1", { frameColor: "#010203" });
    const first = state().projects[0].activeExteriorId!;
    const dark = READY_MADE.find((r) => r.id === "render-dark")!;
    const second = state().addExterior("home", dark.name, readyMadeFor(dark, state().rooms, houseFromOutside(state().rooms, [], true)));
    expect(frame("a", "w1")).toBe(dark.windows);
    expect(frame("up", "w2")).toBe(dark.windows);
    state().updateFeature("up", "w2", { frameColor: "#aabbcc" });
    state().switchExterior("home", first);
    expect(frame("a", "w1")).toBe("#010203");
    expect(frame("up", "w2")).toBe("#ffffff");
    expect(state().projects[0].exteriors!.find((x) => x.id === first)!.design.walls).toEqual({ "a/south": inMaterial("ashlarStone") });
    state().switchExterior("home", second);
    expect(frame("a", "w1")).toBe(dark.windows);
    expect(frame("up", "w2")).toBe("#aabbcc");
  });

  it("deleting the one in use goes back to another, and the last one stays", () => {
    start();
    state().setExterior("home", (d) => d);
    const only = state().projects[0].activeExteriorId!;
    state().deleteExterior("home", only);
    expect(state().projects[0].exteriors).toHaveLength(1);
    const copy = state().addExterior("home", "Copy");
    state().deleteExterior("home", copy);
    expect(state().projects[0].activeExteriorId).toBe(only);
  });

  it("changes nothing about the rooms themselves", () => {
    start();
    const sizes = () => state().rooms.map((r) => [r.lengthCm, r.widthCm, r.house, r.furniture, r.features.map((f) => [f.offsetCm, f.widthCm, f.heightCm])]);
    const before = JSON.stringify(sizes());
    state().addExterior("home", "x", readyMadeFor(READY_MADE[4], state().rooms, houseFromOutside(state().rooms, [], true)));
    state().setOpenings("home", { frameColor: "#000000" });
    expect(JSON.stringify(sizes())).toBe(before);
  });
});

describe("trimmings", () => {
  const w1 = win("w1", "south") as Extract<Room["features"][number], { type: "window" }>;
  const w2 = win("w2", "north") as typeof w1;
  const front = door("front", "west") as Extract<Room["features"][number], { type: "door" }>;

  it("a house nobody has trimmed keeps its stone sills and nothing else", () => {
    expect(trimOf(red, w1, 0)).toMatchObject({ sill: "stone", head: "none", surround: "none", canopy: "none" });
    expect(trimOf(red, front, 0)).toMatchObject({ sill: "none", head: "none", canopy: "none" });
  });

  it("only offers and draws what an opening can have", () => {
    expect(trimsFor(w1, 0).canopies).toEqual([]);
    expect(trimsFor(front, 0).canopies).toContain("porch");
    // nothing for its posts to stand on upstairs
    expect(trimOf(withTrim(red, "front", { canopy: "porch" }), front, 1).canopy).toBe("none");
    expect(trimOf(withTrim(red, "w1", { sill: "slate" }), { ...w1, elevationCm: 0 }, 0).sill).toBe("none");
  });

  it("one window's details can go on all of them, and leave the doors and their canopies alone", () => {
    const doors = { ...w1, id: "patio", style: "frenchDoors" as const, elevationCm: 0 };
    let d = withTrim(withTrim(withTrim(red, "w1", { head: "soldier", sill: "brick" }), "w2", { head: "stone" }), "front", { surround: "pilasters" });
    d = withTrim(d, "patio", { canopy: "flat", head: "stone" });
    d = withTrimOnWindows(d, "w1", ["w1", "w2", "patio"]);
    for (const w of [w1, w2]) expect(trimOf(d, w, 0)).toMatchObject({ head: "soldier", sill: "brick" });
    expect(trimOf(d, front, 0)).toMatchObject({ surround: "pilasters", head: "none" });
    expect(trimOf(d, doors, 0)).toMatchObject({ canopy: "flat", head: "soldier" });
    expect(withTrim(withTrim(red, "w1", { head: "stone" }), "w1", null).trims).toBeUndefined();
    // shutters and boxes are for windows, and nobody steps over a box
    const dressed = { shutters: "louvred" as const, box: true, surround: "blocks" as const, surroundCm: 90 };
    expect(trimOf(withTrim(red, "w1", dressed), w1, 0)).toMatchObject({ shutters: "louvred", box: true, surround: "blocks", surroundCm: 25 });
    expect(trimOf(withTrim(red, "front", dressed), front, 0)).toMatchObject({ shutters: "none", box: false, surround: "blocks" });
    expect(trimOf(withTrim(red, "patio", dressed), doors, 0).box).toBe(false);
  });

  it("detail bricks match a brick wall, and are red on any other", () => {
    expect(detailBrick({ material: "buffBrick", color: "#c7a977" })).toMatchObject({ material: "buffBrick", color: "#c7a977" });
    expect(detailBrick({ material: "smoothRender", color: "#ffffff" }).material).toBe("redBrick");
  });
});

describe("frames and glass", () => {
  const w1 = home()[0].features[0] as WindowFeature;
  it("a scheme puts back the material of its windows, and never touches their glass", () => {
    const rooms = home().map((r) => ({ ...r, features: r.features.map((f) => (f.type === "window" ? { ...f, finish: "oak" as const, frame: "slim" as const, glass: "frosted" as const } : f)) }));
    const looks = openingLooks(rooms);
    const grey = READY_MADE.find((r) => r.metal)!;
    const dressed = withOpeningLooks(rooms, readyMadeFor(grey, rooms, houseFromOutside(rooms, [], true)).openings);
    expect(dressed[0].features[0]).toMatchObject({ metal: true, frame: "slim", glass: "frosted", frameColor: grey.windows });
    expect((dressed[0].features[0] as WindowFeature).finish).toBeUndefined();
    const back = withOpeningLooks(dressed, JSON.parse(JSON.stringify(looks)));
    expect(back[0].features[0]).toMatchObject({ finish: "oak", frame: "slim", glass: "frosted" });
    expect((back[0].features[0] as WindowFeature).metal).toBeUndefined();
    // schemes saved before there were materials leave them as they are
    expect(withOpeningLooks(rooms, { w1: { frameColor: "#ffffff" } })[0]).toBe(rooms[0]);
  });

  it("tinted glass lets in less light, but is no less uncovered", () => {
    const r = home()[0];
    const tinted = { ...r, features: [{ ...w1, glass: "tinted" as const }] };
    const clear = { ...r, features: [w1] };
    expect(daylightLux(tinted, 1).lux / daylightLux(clear, 1).lux).toBeCloseTo(0.55);
    expect(glazing(tinted).openness).toBe(1);
    const [a] = apertures(tinted);
    expect(a.openness).toBeCloseTo(0.55);
    expect(uncoveredRect({ ...a, closesFrom: "top" })).toEqual(a.rect);
    expect(apertures(clear)[0]).not.toHaveProperty("uncovered");
  });
});

describe("a top and a bottom half", () => {
  const outside = () => houseFromOutside(home(), [], true);
  const white = { material: "smoothRender" as const, color: "#eceae3" };
  const two: ExteriorDesign = { ...red, upper: white };

  it("meets between the floors unless given a height", () => {
    expect(finish(two, "a", "south").material).toBe("redBrick");
    expect(finish(two, "up", "south", 1).material).toBe("smoothRender");
    const cut = stretchesOf({ ...two, splitCm: 120 }, "a", "south", { level: 0, way: "south", y0: -4, y1: 240 });
    expect(cut.map((s) => [s.from, s.to, s.half, s.wall.material])).toEqual([[-4, 120, "bottom", "redBrick"], [120, 240, "top", "smoothRender"]]);
    expect(stretchAt(cut, 119).half).toBe("bottom");
    expect(stretchAt(cut, 121).half).toBe("top");
    // the whole of an upstairs wall is above it
    expect(stretchesOf({ ...two, splitCm: 120 }, "up", "south", { level: 1, way: "south", y0: 246, y1: 500 })).toHaveLength(1);
  });

  it("changes on one half never reach the other", () => {
    const at = { roomId: "a", wall: "south", y: 50 };
    expect(reachFor(two, "house")).toBe("half");
    expect(reachFor(red, "half")).toBe("house");
    const d: ExteriorDesign = { ...two, splitCm: 120 };
    const side = stretchesWithin(outside(), d, { ...at, y: 200 }, "side", "south");
    expect(side.every((s) => s.half === "top")).toBe(true);
    expect(side.map((s) => s.key).sort()).toEqual(["a/south^", "b/south^", "up/south"]);
    const green = { material: "tileHanging" as const, color: "#9c523a" };
    const own = withWalls(d, side, "side", green);
    expect(own.wall).toEqual(red.wall);
    expect(stretchesOf(own, "a", "south", { level: 0, way: "south", y0: 0, y1: 240 }).map((s) => s.wall.material)).toEqual(["redBrick", "tileHanging"]);
    // all of the top takes it, and none of its walls keeps another
    const all = withHalf(own, outside(), "top", white);
    expect(all).toMatchObject({ wall: red.wall, upper: white, walls: undefined });
    expect(withWalls(own, stretchesWithin(outside(), own, at, "half", "south"), "half", green)).toMatchObject({ wall: green, upper: white });
  });

  it("can be turned on, swapped and turned off", () => {
    const on = withHalves(red, true, true);
    expect(on.upper).toBeDefined();
    expect(on.splitCm).toBeUndefined();
    expect(withHalves(red, true, false).splitCm).toBe(120);
    expect(swapHalves(two)).toMatchObject({ wall: white, upper: red.wall });
    const off = withHalves({ ...two, splitCm: 120, walls: { "a/south^": white, "a/north": white } }, false, true);
    expect(off).toMatchObject({ wall: red.wall, upper: undefined, splitCm: undefined, walls: { "a/north": white } });
  });

  it("can be on some sides only, with the others in one finish", () => {
    const d: ExteriorDesign = { ...two, splitSides: ["south"] };
    const of = (x: ExteriorDesign, id: string, wall: string) => {
      const r = outside().find((o) => o.room.id === id)!;
      return stretchesOf(x, id, wall, placeOf(r, r.walls.find((w) => w.wall.id === wall)!)).map((s) => `${s.half} ${s.wall.material}`);
    };
    expect(of(d, "up", "south")).toEqual(["top smoothRender"]);
    expect(of(d, "up", "north")).toEqual(["rest redBrick"]);
    expect(of({ ...d, splitCm: 120 }, "a", "south")).toHaveLength(2);
    expect(of({ ...d, splitCm: 120 }, "a", "north")).toHaveLength(1);
    // the others can have a finish of their own, without touching the front
    const stone = { material: "ashlarStone" as const, color: "#cfc6b8" };
    const own = withHalf(d, outside(), "rest", stone);
    expect(of(own, "up", "north")).toEqual(["rest ashlarStone"]);
    expect(own).toMatchObject({ wall: red.wall, upper: white });
    const reached = stretchesWithin(outside(), d, { roomId: "up", wall: "north", y: 300 }, "half", "south");
    expect(reached.every((s) => s.half === "rest")).toBe(true);
    expect(withWalls(d, reached, "half", stone)).toMatchObject({ rest: stone, wall: red.wall, upper: white });
    // swapping leaves them, another front takes its sides with it, and off is off
    expect(swapHalves(d)).toMatchObject({ rest: red.wall, wall: white });
    expect(withFront(d, "south", "west")).toMatchObject({ front: "west", splitSides: ["west"] });
    expect(withHalves(own, false, true)).toMatchObject({ splitSides: undefined, rest: undefined });
  });

  it("finds the corners of the house, and not where two rooms' walls meet in a line", () => {
    const rooms = outside();
    const ends = cornersOf(rooms);
    const of = (id: string, wall: string) => ends.get(rooms.find((r) => r.room.id === id)!.walls.find((w) => w.wall.id === wall)!)!;
    expect([of("up", "south").x0, of("up", "south").x1]).toEqual([true, true]);
    expect(Object.values(of("a", "south")).filter(Boolean)).toHaveLength(1);
    expect(Object.values(of("b", "south")).filter(Boolean)).toHaveLength(1);
    expect(placeOf(rooms.find((r) => r.room.id === "up")!, rooms.find((r) => r.room.id === "up")!.walls[0]).y0).toBeGreaterThan(200);
  });
});
