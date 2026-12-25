import { describe, expect, it } from "vitest";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import type { ArchitecturalFeature, FurniturePlacement } from "../src/lib/types";
import { pointInRoom } from "../src/lib/geometry/shape";
import { partsOverlap, footprint, footprintParts } from "../src/lib/geometry/furniture";
import { figureOf, formatFeetInches, fromFeetInches, toFeetInches } from "../src/lib/people/figure";
import { Floor, inTheWay, type FloorRoom } from "../src/lib/people/floor";
import { placesIn } from "../src/lib/people/places";
import { Crowd, seeded, type Act } from "../src/lib/people/life";

const piece = (id: string, x: number, z: number, more: Partial<FurniturePlacement> = {}): FurniturePlacement => {
  const preset = PRESETS.find((p) => p.id === id)!;
  return { ...placementFromPreset(preset, { lengthCm: 600, widthCm: 500, ceilingHeightCm: 240, furniture: [] }), id, xCm: x, zCm: z, ...more, params: { ...preset.params, ...more.params } };
};

/** 6 x 5 m with the north-east quarter cut out. */
const L = { points: [[0, 0], [330, 0], [330, 230], [600, 230], [600, 500], [0, 500]].map(([xCm, zCm]) => ({ xCm, zCm })), wallIds: ["n", "n2", "n3", "east", "south", "west"] };
const door = { id: "door", type: "door", label: "Door", wall: "west", offsetCm: 60, elevationCm: 0, widthCm: 80, heightCm: 200, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#fff" } as ArchitecturalFeature;

const girl = (x: number, z: number, id = "girl") => piece("person-walking", x, z, { id, params: { pose: "walk", figure: "girl" } });
const guy = (x: number, z: number, id = "guy") => piece("person-walking", x, z, { id, heightCm: 183, params: { pose: "walk" } });
const lounge = (people: FurniturePlacement[]): FloorRoom => ({
  lengthCm: 600,
  widthCm: 500,
  shape: L,
  features: [door],
  furniture: [
    piece("sofa-3", 180, 450, { rotationDeg: 180 }),
    piece("armchair", 520, 440, { rotationDeg: 135 }),
    piece("wardrobe", 200, 32),
    { ...piece("armchair", 0, 0), id: "tall", category: "mirror", xCm: 460, zCm: 233, widthCm: 60, depthCm: 4, heightCm: 170, elevationCm: 5, params: {} },
    { ...piece("armchair", 0, 0), id: "round", category: "mirror", xCm: 2, zCm: 330, rotationDeg: 270, widthCm: 60, depthCm: 4, heightCm: 60, elevationCm: 120, params: {} },
    ...people,
  ],
});

/** Minutes of life, checked at every step. */
function watch(room: FloorRoom, minutes: number, seed: number) {
  const crowd = new Crowd(room, seeded(seed));
  const acts = new Map<string, Set<Act>>(crowd.people.map((p) => [p.id, new Set()]));
  const seats = new Set<string>();
  const wrong = { outside: 0, inFurniture: 0, close: 0, jump: 0 };
  const saw = { together: 0, doors: new Set<string>() };
  const solid = room.furniture.filter(inTheWay).flatMap((f) => footprintParts(f));
  const dt = 1 / 20;
  let last = crowd.people.map((p) => ({ x: p.x, z: p.z }));
  for (let t = 0; t < minutes * 60; t += dt) {
    crowd.step(dt);
    crowd.people.forEach((p, i) => {
      acts.get(p.id)!.add(p.act);
      if (!pointInRoom(room as never, p)) wrong.outside++;
      if (p.seat && p.sit === 1) seats.add(p.seat);
      const upright = p.act !== "sit" && p.sit === 0;
      if (!p.still && upright && (!crowd.floor.nearest(p, 8) || partsOverlap(solid, [footprint({ xCm: p.x, zCm: p.z, widthCm: 20, depthCm: 20, rotationDeg: 0 })]))) wrong.inFurniture++;
      if (Math.hypot(p.x - last[i].x, p.z - last[i].z) > 12) wrong.jump++;
    });
    last = crowd.people.map((p) => ({ x: p.x, z: p.z }));
    const [a, b] = crowd.people;
    if (b && a.sit === 0 && b.sit === 0 && Math.hypot(a.x - b.x, a.z - b.z) < 25) wrong.close++;
    if (b && a.sit === 1 && b.sit === 1 && [a.act, b.act].includes("talk")) saw.together++;
    for (const id of crowd.doors.keys()) saw.doors.add(id);
  }
  return { crowd, acts, seats, wrong, saw };
}

describe("heights in feet and inches", () => {
  it("goes there and back", () => {
    for (let feet = 2; feet <= 7; feet++)
      for (let inches = 0; inches < 12; inches += 0.5) {
        if (feet * 12 + inches > 90) continue;
        expect(toFeetInches(fromFeetInches(feet, inches))).toEqual({ feet, inches });
      }
    expect(formatFeetInches(170)).toBe("5 ft 7 in");
    // never "5 ft 12 in"
    expect(toFeetInches(182.8)).toEqual({ feet: 6, inches: 0 });
  });
  it("stays within reason", () => {
    expect(toFeetInches(fromFeetInches(9, 0))).toEqual({ feet: 7, inches: 6 });
    expect(toFeetInches(fromFeetInches(0, 5))).toEqual({ feet: 2, inches: 0 });
  });
  it("gives short people a child's build, and people from before a guy's", () => {
    expect(figureOf({ heightCm: 175, params: { pose: "walk" } })).toBe("guy");
    expect(figureOf({ heightCm: 165, params: { figure: "girl" } })).toBe("girl");
    expect(figureOf({ heightCm: 120, params: { figure: "girl" } })).toBe("little-girl");
  });
});

describe("the floor people walk on", () => {
  const floor = new Floor(lounge([]));
  it("follows the room's real outline", () => {
    expect(floor.free({ x: 480, z: 100 })).toBe(false); // the corner that isn't part of the room
    expect(floor.free({ x: 260, z: 250 })).toBe(true);
    expect(floor.free({ x: 180, z: 450 })).toBe(false); // the sofa
  });
  it("gets to a sofa behind a coffee table", () => {
    const room = lounge([]);
    const close = { ...room, furniture: [...room.furniture, piece("coffee-rect", 180, 450 - 47.5 - 32 - 30)] };
    const seats = placesIn(close, new Floor(close)).seats.filter((s) => Math.abs(s.xCm - 180) < 100 && s.zCm > 400);
    expect(seats.length).toBe(placesIn(room, floor).seats.filter((s) => Math.abs(s.xCm - 180) < 100 && s.zCm > 400).length);
    expect(seats.length).toBeGreaterThan(1);
  });
  it("goes round corners and furniture", () => {
    const from = { x: 290, z: 100 };
    const path = floor.path(from, { x: 540, z: 330 })!;
    expect(path.length).toBeGreaterThan(1);
    let here = from;
    for (const p of path) {
      expect(floor.clear(here, p)).toBe(true);
      here = p;
    }
  });
});

describe("people in a room", () => {
  it("stay on the floor of an L-shaped room, sit on different seats, use both mirrors and the doors", () => {
    const { acts, seats, wrong, saw } = watch(lounge([girl(480, 90)]), 12, 3);
    expect(wrong).toEqual({ outside: 0, inFurniture: 0, close: 0, jump: 0 });
    expect(seats.size).toBeGreaterThan(2);
    for (const act of ["walk", "sit", "mirror", "outfit", "reach"] as Act[]) expect(acts.get("girl")).toContain(act);
    expect(saw.doors).toContain("door");
    expect([...saw.doors].some((d) => d.startsWith("wardrobe:"))).toBe(true);
  });

  it("two of them talk and sit together, without walking through each other", () => {
    for (const seed of [1, 2, 3]) {
      const { acts, wrong, saw } = watch(lounge([girl(100, 200), guy(450, 330)]), 8, seed);
      expect(wrong).toEqual({ outside: 0, inFurniture: 0, close: 0, jump: 0 });
      for (const id of ["girl", "guy"]) for (const act of ["talk", "listen"] as Act[]) expect(acts.get(id)).toContain(act);
      expect(saw.together).toBeGreaterThan(20);
    }
  });

  it("someone standing or sitting stays put, but answers", () => {
    const stands = piece("person-standing", 400, 350, { id: "stands" });
    const { crowd, acts } = watch(lounge([stands, girl(100, 200)]), 5, 5);
    expect(crowd.get("stands")).toMatchObject({ x: 400, z: 350, still: true });
    expect(acts.get("stands")).toContain("talk");
  });

  it("does nothing drastic with no floor to stand on, and carries on when the room changes", () => {
    const tiny: FloorRoom = { lengthCm: 40, widthCm: 40, features: [], furniture: [girl(20, 20)] };
    const c = new Crowd(tiny, seeded(1));
    c.step(0.1);
    expect(c.lively).toBe(false);
    const crowd = new Crowd(lounge([girl(100, 200)]), seeded(1));
    for (let i = 0; i < 100; i++) crowd.step(0.05);
    const at = { x: crowd.people[0].x, z: crowd.people[0].z };
    const moved = lounge([girl(100, 200)]);
    crowd.setRoom({ ...moved, furniture: [...moved.furniture, piece("coffee-rect", at.x, at.z)] });
    crowd.step(0.05);
    expect(crowd.floor.free(crowd.people[0])).toBe(true);
  });
});

describe("chairs that are tucked in", () => {
  // a desk against the north wall with an office chair under it, and a table with four chairs
  const study = (people: FurniturePlacement[], extra: FurniturePlacement[] = []): FloorRoom => ({
    lengthCm: 600,
    widthCm: 500,
    features: [],
    furniture: [
      piece("desk", 140, 30, { id: "desk" }),
      piece("office-chair", 140, 70, { id: "office", rotationDeg: 180 }),
      piece("dining-rect", 420, 300, { id: "table" }),
      piece("dining-chair", 380, 245, { id: "c1" }),
      piece("dining-chair", 460, 245, { id: "c2" }),
      piece("dining-chair", 380, 355, { id: "c3", rotationDeg: 180 }),
      piece("dining-chair", 460, 355, { id: "c4", rotationDeg: 180 }),
      ...extra,
      ...people,
    ],
  });

  it("are pulled out to sit down, drawn up, and tucked in again afterwards", () => {
    for (const seed of [1, 2, 3]) {
      const room = study([girl(250, 150), guy(250, 420)]);
      const crowd = new Crowd(room, seeded(seed));
      const seats = new Map(crowd.places.seats.map((s) => [s.id, s]));
      expect([...seats.values()].map((s) => s.pieceId).sort()).toEqual(["c1", "c2", "c3", "c4", "office"]);
      const used = new Set<string>();
      const acts = new Set<Act>();
      let last = new Map<string, { x: number; z: number }>();
      let alone = 0;
      for (let i = 0; i < 20 * 60 * 8; i++) {
        crowd.step(1 / 20);
        for (const p of crowd.people) {
          acts.add(p.act);
          const s = p.seat ? seats.get(p.seat) : undefined;
          if (p.sit === 1 && s?.chair) {
            used.add(s.pieceId);
            // on the chair, wherever that is, and never inside the table
            const by = crowd.slides.get(s.pieceId) ?? { x: 0, z: 0 };
            expect(Math.hypot(p.x - s.xCm - by.x, p.z - s.zCm - by.z)).toBeLessThan(0.01);
          }
        }
        for (const [id, by] of crowd.slides) {
          const was = last.get(id) ?? { x: 0, z: 0 };
          expect(Math.hypot(by.x - was.x, by.z - was.z)).toBeLessThan(8);
          if (!crowd.people.some((p) => p.moved.includes(id))) alone++;
        }
        last = new Map(crowd.slides);
      }
      expect(alone).toBe(0); // no chair is left standing out
      expect(used).toContain("office");
      expect(used.size).toBeGreaterThan(2);
      expect(acts).toContain("haul");
      expect(acts).toContain("work");
    }
  });

  it("work the same for the designed chairs, with arms, wings or wraparound backs", () => {
    const room = study([girl(250, 150), guy(250, 420)]);
    const designs: Record<string, string> = { c1: "chair-fabric-oak", c2: "chair-carver", c3: "chair-wingback", c4: "chair-tub" };
    room.furniture = room.furniture.map((f) => (designs[f.id] ? piece(designs[f.id], f.id === "c1" || f.id === "c3" ? 375 : 465, f.zCm, { id: f.id, rotationDeg: f.rotationDeg }) : f));
    const crowd = new Crowd(room, seeded(2));
    const used = new Set<string>();
    for (let i = 0; i < 20 * 60 * 15; i++) {
      crowd.step(1 / 20);
      for (const p of crowd.people) if (p.sit === 1 && p.seat) used.add(crowd.places.seats.find((s) => s.id === p.seat)!.pieceId);
    }
    expect([...used].filter((id) => designs[id]).sort()).toEqual(["c1", "c2", "c3", "c4"]);
  });

  it("sit someone who was put on one clear of the desk, and go back when they are taken off", () => {
    const sitter = piece("person-standing", 140, 70, { id: "sitter", rotationDeg: 180, params: { pose: "sit", sitCm: 48 } });
    const crowd = new Crowd(study([sitter]), seeded(1));
    // desk's front edge is at 60
    expect(crowd.get("sitter")!.z).toBeGreaterThanOrEqual(78);
    expect(crowd.slides.get("office")).toEqual(crowd.slides.get("sitter"));
    crowd.hold({ ...sitter, xCm: 250, zCm: 200, params: { pose: "stand" } }, false);
    expect(crowd.slides.size).toBe(0);
  });
});

