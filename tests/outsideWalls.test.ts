import { describe, expect, it } from "vitest";
import { createRoom } from "../src/lib/defaults";
import { isOutsideAt, outsideWalls } from "../src/lib/outsideWalls";
import type { HousePlacement, Room } from "../src/lib/types";

const mk = (name: string, xCm: number, zCm: number, lengthCm: number, widthCm: number, rest: Partial<Room> = {}, level = 0): Room => ({
  ...createRoom("home", { name, lengthCm, widthCm, ceilingHeightCm: 240, wallThicknessCm: 10 } as never),
  id: name,
  features: [],
  house: { xCm, zCm, rotationDeg: 0, level } as HousePlacement,
  ...rest,
});
const win = (wall: string, offsetCm: number) => ({ id: "w", type: "window", wall, offsetCm, widthCm: 60, heightCm: 100, elevationCm: 90 }) as unknown as Room["features"][number];
/** A wall's stretches in words, to the nearest cm. */
const say = (rooms: Room[], id: string, wall: string) => outsideWalls(rooms).get(id)![wall].runs.map((r) => `${r.outside ? "out" : "in"} ${Math.round(r.x0)}..${Math.round(r.x1)}`);

describe("which walls are on the outside", () => {
  it("one room is outside all round, out to its corners", () => {
    const rooms = [mk("a", 0, 0, 400, 300)];
    for (const [w, n] of [["north", 400], ["east", 300], ["south", 400], ["west", 300]] as const) expect(say(rooms, "a", w)).toEqual([`out -10..${n + 10}`]);
  });

  it("a shared wall is inside from both rooms, and the front stays outside right to the corners", () => {
    const rooms = [mk("a", 0, 0, 400, 300), mk("b", 410, 0, 200, 300)];
    expect(say(rooms, "a", "east")).toEqual(["in -10..310"]);
    expect(say(rooms, "b", "west")).toEqual(["in -10..310"]);
    expect(say(rooms, "a", "north")).toEqual(["out -10..410"]);
  });

  it("a wall half against a shorter room is outside for the rest of its length", () => {
    const rooms = [mk("a", 0, 0, 400, 300), mk("b", 410, 0, 200, 100)];
    // east runs north to south
    expect(say(rooms, "a", "east")).toEqual(["in -10..110", "out 110..310"]);
    const { covered } = outsideWalls(rooms).get("a")!.east;
    expect(covered).toEqual([{ x0: 0, x1: 100, y0: 0, y1: 240 }]);
  });

  it("the next room's wall doesn't hide the back where it has an opening or is lower", () => {
    const door = { id: "d", type: "door", wall: "west", offsetCm: 20, widthCm: 60, heightCm: 200, elevationCm: 0 } as unknown as Room["features"][number];
    const rooms = [mk("a", 0, 0, 400, 100), mk("b", 410, 0, 200, 100, { ceilingHeightCm: 220, features: [door] })];
    const { covered } = outsideWalls(rooms).get("a")!.east;
    // b's west wall runs the other way, so 20..80 from its left is 20..80 from the right here
    expect(covered.some((c) => 50 > c.x0 && 50 < c.x1 && 100 > c.y0 && 100 < c.y1)).toBe(false);
    expect(Math.max(...covered.map((c) => c.y1))).toBe(220);
  });

  it("a thin gap between rooms, and a space with rooms all round, are inside", () => {
    expect(say([mk("a", 0, 0, 400, 300), mk("b", 435, 0, 200, 300)], "a", "east")).toEqual(["in -10..310"]);
    const ring = [mk("n", 0, 0, 600, 200), mk("s", 0, 410, 600, 200), mk("w", 0, 210, 200, 190), mk("e", 400, 210, 200, 190)];
    expect(say(ring, "w", "east")).toEqual(["in -10..200"]);
    expect(say(ring, "n", "north")).toEqual(["out -10..610"]);
    // open on one side, it is a courtyard
    expect(say(ring.slice(0, 3), "w", "east")).toEqual(["in -10..0", "out 0..190", "in 190..200"]);
  });

  it("an undrawn landing over the hall is inside; over a bay, or with a window in it, the wall is outside", () => {
    const hall = mk("hall", 0, -210, 400, 200);
    const living = mk("living", 0, 0, 400, 300);
    const bed = mk("bed", 0, 0, 400, 300, {}, 1);
    expect(say([hall, living, bed], "bed", "north")).toEqual(["in -10..410"]);
    expect(say([hall, living, bed], "bed", "south")).toEqual(["out -10..410"]);
    expect(say([mk("hall", 0, -110, 400, 100), living, bed], "bed", "north")).toEqual(["out -10..410"]);
    expect(say([hall, living, { ...bed, features: [win("north", 100)] }], "bed", "north")).toEqual(["out -10..410"]);
  });

  it("a garage is outside the house: upstairs beside it stays outside", () => {
    const rooms = [mk("living", 0, 0, 400, 300), mk("garage", 410, 0, 300, 300, { outside: "garage" } as Partial<Room>), mk("bed", 0, 0, 400, 300, {}, 1)];
    expect(say(rooms, "living", "east")).toEqual(["in -10..310"]);
    expect(say(rooms, "bed", "east")).toEqual(["out -10..310"]);
  });

  it("works for a room turned round in the house, and gardens have no walls of the house", () => {
    const turned = mk("b", 410, 0, 300, 200, { house: { xCm: 410, zCm: 0, rotationDeg: 90, level: 0 } });
    const rooms = [mk("a", 0, 0, 400, 300), turned, mk("garden", 0, 310, 400, 400, { kind: "garden" })];
    const backs = outsideWalls(rooms);
    // turned clockwise, its south wall faces west, onto a
    expect(isOutsideAt(backs.get("b")!.south, 150)).toBe(false);
    expect(isOutsideAt(backs.get("b")!.north, 150)).toBe(true);
    expect(isOutsideAt(backs.get("a")!.south, 150)).toBe(true);
    expect(backs.has("garden")).toBe(false);
  });
});
