import { describe, expect, it } from "vitest";
import { createFeature, createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { againstWall } from "../src/lib/geometry/furniture";
import { wallById } from "../src/lib/geometry/shape";
import { alignAcross, alignUp, centreBetween, flatDrag, gapAbove, gapLeft, gapRight, gapsOf, onWallForFlat, relationTo, wallContext } from "../src/lib/geometry/wallNeighbours";
import { flatWallView } from "../src/lib/views";
import type { FurniturePlacement, Room } from "../src/lib/types";

function setup() {
  const r = createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Lounge", lengthCm: 500, widthCm: 400 });
  r.features = [];
  const door = { ...createFeature("door", "north", r), offsetCm: 50, widthCm: 90, elevationCm: 0, heightCm: 200, label: "Door 1" };
  const win = { ...createFeature("window", "north", r), offsetCm: 380, widthCm: 100, elevationCm: 90, heightCm: 120, label: "Window 1" };
  r.features = [door, win];
  const m = placementFromPreset(PRESETS.find((p) => p.id === "mirror")!, r);
  const mirror: FurniturePlacement = { ...m, id: "mirror", ...againstWall(m, r, "north"), elevationCm: 100 };
  const sb = placementFromPreset(PRESETS.find((p) => p.category === "sideboard")!, r);
  const sideboard: FurniturePlacement = { ...sb, id: "sb", ...againstWall(sb, r, "north") };
  return { r, mirror, sideboard };
}

const withPieces = (r: Room, ...ps: FurniturePlacement[]): Room => ({ ...r, furniture: ps });
const apply = (p: FurniturePlacement, patch: Partial<FurniturePlacement>) => ({ ...p, ...patch });

describe("placing things relative to each other on a wall", () => {
  it("finds the door and window either side of a mirror, and sets exact gaps", () => {
    const { r, mirror } = setup();
    const room = withPieces(r, mirror);
    const ctx = wallContext(room, mirror)!;
    expect(ctx.wall.id).toBe("north");
    expect(ctx.left?.name).toBe("Door 1");
    expect(ctx.right?.name).toBe("Window 1");

    const m2 = apply(mirror, gapLeft(ctx, mirror, 30));
    const c2 = wallContext(withPieces(r, m2), m2)!;
    expect(gapsOf(c2).left).toBeCloseTo(30);
    expect(c2.self.x0).toBeCloseTo(170);

    const m3 = apply(mirror, gapRight(ctx, mirror, 25));
    expect(wallContext(withPieces(r, m3), m3)!.self.x1).toBeCloseTo(355);

    const m4 = apply(mirror, centreBetween(ctx, mirror));
    const g4 = gapsOf(wallContext(withPieces(r, m4), m4)!);
    expect(g4.left).toBeCloseTo(g4.right);
    // stays flush on the wall
    expect(m4.zCm).toBeCloseTo(mirror.zCm);
  });

  it("only counts neighbours level with the piece: a mirror above a sideboard isn't beside it", () => {
    const { r, mirror, sideboard } = setup();
    const sb = apply(sideboard, { xCm: 260 });
    const room = withPieces(r, mirror, sb);
    const ctx = wallContext(room, mirror)!;
    expect(ctx.things.map((t) => t.name)).toContain("sideboard");
    expect(ctx.left?.name).toBe("Door 1");
    const sbThing = ctx.things.find((t) => t.name === "sideboard")!;
    // centre the mirror over the sideboard, 20 cm above it
    const m2 = apply(mirror, { ...alignAcross(ctx, mirror, sbThing, "centre"), elevationCm: gapAbove(mirror, sbThing, 20, r.ceilingHeightCm) });
    const c2 = wallContext(withPieces(r, m2, sb), m2)!;
    expect((c2.self.x0 + c2.self.x1) / 2).toBeCloseTo((sbThing.x0 + sbThing.x1) / 2);
    expect(m2.elevationCm).toBeCloseTo(sb.heightCm + 20);
    expect(relationTo(c2, sbThing)).toEqual({ across: "Centred on it", up: "20 cm above it" });
  });

  it("lines up tops with a window and left edges with a door", () => {
    const { r, mirror } = setup();
    const ctx = wallContext(withPieces(r, mirror), mirror)!;
    const win = ctx.things.find((t) => t.name === "Window 1")!;
    expect(alignUp(mirror, win, "top", r.ceilingHeightCm)).toBeCloseTo(210 - mirror.heightCm);
    const door = ctx.things.find((t) => t.name === "Door 1")!;
    const m2 = apply(mirror, alignAcross(ctx, mirror, door, "left"));
    expect(wallContext(withPieces(r, m2), m2)!.self.x0).toBeCloseTo(50);
  });

  it("isn't on a wall when pulled out into the room", () => {
    const { r, mirror } = setup();
    expect(wallContext(withPieces(r, mirror), { ...mirror, zCm: 100 })).toBeNull();
  });

  it("drags flat on a wall, snapping to the door's edge and the window's top", () => {
    const { r, mirror, sideboard } = setup();
    const room = withPieces(r, mirror, apply(sideboard, { xCm: 250, zCm: 300, rotationDeg: 90 }));
    const w = wallById(room, "north")!;
    expect(onWallForFlat(room, w, room.furniture[1])).toBe(false);
    // butt the mirror up to the door's right edge (140), from a little off
    const d = flatDrag(room, w, mirror, 140 + 35 + 3, 89, { hangs: true, tolCm: 5 });
    expect(d.xCm).toBeCloseTo(175);
    expect(d.elevationCm).toBeCloseTo(90); // bottoms level with the window
    expect(d.zCm).toBeCloseTo(mirror.zCm);
    const free = flatDrag(room, w, mirror, 178, 89, { hangs: true, tolCm: 5, free: true });
    expect(free.xCm).toBeCloseTo(178);
    // floor pieces keep their height
    expect(flatDrag(room, w, sideboard, 250, 120, { hangs: false, tolCm: 5 }).elevationCm).toBe(0);
  });

  it("shows the whole wall flat, straight on", () => {
    const { r } = setup();
    const v = flatWallView(r, "north", { width: 1200, height: 800 })!;
    expect(v.projection).toBe("orthographic");
    expect(v.position[0]).toBeCloseTo(v.target[0]);
    expect(v.position[1]).toBeCloseTo(v.target[1]);
    // from inside the room, in front of the north wall
    expect(v.position[2]).toBeLessThan(2);
    expect(v.zoom! * 5 * 1.15).toBeLessThanOrEqual(1200);
  });
});

describe("floor lamps and floor plants slide along any wall", () => {
  const lampOn = (r: Room, x: number, z: number, rotationDeg = 0) => ({ ...placementFromPreset(PRESETS.find((p) => p.id === "lamp-floor")!, r), id: "lamp", xCm: x, zCm: z, rotationDeg });

  it("counts a floor lamp against the east, south and west walls whichever way it's turned", () => {
    const { r } = setup();
    for (const [x, z, wall, rot] of [[480, 200, "east", 0], [250, 380, "south", 90], [28.3, 200, "west", 45], [250, 20, "north", 180]] as const) {
      const lamp = lampOn(r, x, z, rot);
      const ctx = wallContext(withPieces(r, lamp), lamp);
      expect(ctx?.wall.id).toBe(wall);
      // slides along that wall and stays the same distance off it
      const moved = apply(lamp, gapLeft(ctx!, lamp, 100));
      const c2 = wallContext(withPieces(r, moved), moved)!;
      expect(c2.wall.id).toBe(wall);
      expect(gapsOf(c2).left).toBeCloseTo(100);
      expect(c2.self.x1 - c2.self.x0).toBeCloseTo(rot % 90 ? 56.6 : 40, 0);
    }
  });

  it("measures a turned lamp's span from its footprint and keeps a plant off the wall where it stood", () => {
    const { r } = setup();
    const lamp = { ...lampOn(r, 500 - 20 * (Math.cos(Math.PI / 6) + Math.sin(Math.PI / 6)), 200, 30), widthCm: 40, depthCm: 40 };
    const ctx = wallContext(withPieces(r, lamp), lamp)!;
    expect(ctx.wall.id).toBe("east");
    expect(ctx.self.x1 - ctx.self.x0).toBeCloseTo(40 * (Math.cos(Math.PI / 6) + Math.sin(Math.PI / 6)), 0);
    const plant = { ...placementFromPreset(PRESETS.find((p) => p.id === "plant")!, r), id: "plant", xCm: 250, zCm: 400 - 27.5 - 3 };
    const pc = wallContext(withPieces(r, plant), plant)!;
    expect(pc.wall.id).toBe("south");
    const wall = wallById(r, "south")!;
    const f = flatDrag(withPieces(r, plant), wall, plant, 100, 0, { hangs: false, tolCm: 0, free: true });
    expect(f.zCm).toBeCloseTo(plant.zCm);
  });

  it("in a corner, prefers the wall being looked at", () => {
    const { r } = setup();
    const lamp = lampOn(r, 480, 380);
    const room = withPieces(r, lamp);
    expect(wallContext(room, lamp, "east")?.wall.id).toBe("east");
    expect(wallContext(room, lamp, "south")?.wall.id).toBe("south");
  });

  it("doesn't count a lamp in the middle of the room, or a table lamp", () => {
    const { r } = setup();
    const lamp = lampOn(r, 250, 200);
    expect(wallContext(withPieces(r, lamp), lamp)).toBeNull();
    const t = { ...placementFromPreset(PRESETS.find((p) => p.id === "lamp-table")!, r), id: "t", xCm: 485, zCm: 200 };
    expect(wallContext(withPieces(r, t), t)).toBeNull();
  });
});
