import { describe, expect, it } from "vitest";
import { createFeature, createGlazing, createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import * as S from "../src/lib/geometry/shape";
import * as SE from "../src/lib/geometry/shapeEdit";
import { facingRotation, nearestWallTo, onWallPos } from "../src/lib/geometry/wallPlace";
import { floorAreaM2 } from "../src/lib/geometry/room";
import { analyseLayout } from "../src/lib/geometry/furniture";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import type { Room } from "../src/lib/types";

const room = (l = 600, w = 400): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Kitchen", lengthCm: l, widthCm: w });

describe("room outlines", () => {
  it("a plain room is a clockwise rectangle with compass walls", () => {
    const r = room();
    expect(S.wallIds(r)).toEqual(["north", "east", "south", "west"]);
    expect(S.areaCm2(r)).toBe(600 * 400);
    expect(S.perimeterCm(r)).toBe(2000);
    const north = S.wallById(r, "north")!;
    expect(north.normal).toEqual({ x: -0, z: 1 }); // points into the room (south)
    expect(S.wallName(r, "north")).toBe("North wall");
  });

  it("L-shape area, perimeter and point-in-room", () => {
    const r = SE.withShape(room(), S.templateShape("L", 600, 400));
    expect(S.areaCm2(r)).toBe(600 * 400 - 300 * 200);
    expect(S.perimeterCm(r)).toBe(2000);
    expect(S.pointInRoom(r, { x: 100, z: 350 })).toBe(true);
    expect(S.pointInRoom(r, { x: 500, z: 350 })).toBe(false);
    expect(floorAreaM2(r)).toBeCloseTo(18);
  });

  it("names walls by the way they face, numbering repeats", () => {
    const r = SE.withShape(room(), S.templateShape("L", 600, 400));
    const names = Object.values(S.defaultWallNames(r)).sort();
    expect(names).toContain("North wall");
    expect(names).toContain("South wall 1");
    expect(names).toContain("South wall 2");
    expect(names).toContain("East wall 1");
  });

  it("splitting a wall keeps features where they are", () => {
    const r0 = room();
    const door = { ...createFeature("door", "north", r0), offsetCm: 450 };
    const { room: r, newId } = SE.splitWall({ ...r0, features: [door] }, "north", 300);
    expect(S.wallIds(r)).toHaveLength(5);
    const moved = r.features[0];
    expect(moved.wall).toBe(newId);
    expect(moved.offsetCm).toBe(150);
  });

  it("moving a corner past the origin shifts furniture with the outline", () => {
    const r0 = room();
    const sofa = { ...placementFromPreset(PRESETS.find((p) => p.category === "sofa")!, r0), xCm: 300, zCm: 200 };
    const r1 = SE.moveCornerTo({ ...r0, furniture: [sofa] }, 0, { xCm: -50, zCm: 0 });
    expect(S.outline(r1)[0]).toEqual({ x: 0, z: 0 });
    expect(r1.lengthCm).toBe(650);
    expect(r1.furniture[0].xCm).toBe(350);
  });

  it("pushing a wall out keeps the other walls square", () => {
    const r = SE.pushWall(room(), "east", -100);
    expect(r.lengthCm).toBe(700);
    expect(S.wallsOf(r).every((w) => Math.abs(w.dir.x) === 1 || Math.abs(w.dir.z) === 1)).toBe(true);
  });

  it("setting one wall's exact length", () => {
    const L = SE.withShape(room(), S.templateShape("L", 600, 400));
    const r = SE.setWallLength(L, S.wallIds(L)[0], 640);
    expect(S.wallsOf(r)[0].length).toBeCloseTo(640);
    // every wall stays square and the room just gets longer
    expect(S.wallsOf(r).every((w) => Math.abs(w.dir.x) === 1 || Math.abs(w.dir.z) === 1)).toBe(true);
    expect(r.lengthCm).toBe(640);
    expect(S.areaCm2(r)).toBe(S.areaCm2(L) + 40 * 200);
    const rect = SE.setWallLength(room(), "east", 450);
    expect([rect.lengthCm, rect.widthCm]).toEqual([600, 450]);
  });

  it("typing a drawn wall's length moves the walls after it along, unchanged", () => {
    const pts = [{ xCm: 0, zCm: 0 }, { xCm: 400, zCm: 0 }, { xCm: 400, zCm: 300 }, { xCm: 100, zCm: 300 }];
    expect(S.setDrawnLength(pts, 0, 452.5)).toEqual([{ xCm: 0, zCm: 0 }, { xCm: 452.5, zCm: 0 }, { xCm: 452.5, zCm: 300 }, { xCm: 152.5, zCm: 300 }]);
    expect(S.setDrawnLength(pts, 2, 200)[3]).toEqual({ xCm: 200, zCm: 300 });
    // a slanted wall keeps its slant
    expect(S.setDrawnLength([{ xCm: 0, zCm: 0 }, { xCm: 30, zCm: 40 }], 0, 100)[1]).toEqual({ xCm: 60, zCm: 80 });
    expect(S.setDrawnLength(pts, 3, 200)).toEqual(pts);
  });

  it("rejects outlines that cross themselves", () => {
    expect(S.isValidOutline([{ xCm: 0, zCm: 0 }, { xCm: 100, zCm: 100 }, { xCm: 100, zCm: 0 }, { xCm: 0, zCm: 100 }])).toBe(false);
    expect(S.isValidOutline(S.templateShape("T", 600, 400).points)).toBe(true);
    expect(S.isValidOutline([{ xCm: 0, zCm: 0 }, { xCm: 2, zCm: 0 }, { xCm: 0, zCm: 300 }])).toBe(false);
  });

  it("a drawn rectangle becomes a plain room; drawing anticlockwise still works", () => {
    const r = SE.redrawRoom(room(), [{ xCm: 0, zCm: 0 }, { xCm: 0, zCm: 300 }, { xCm: 500, zCm: 300 }, { xCm: 500, zCm: 0 }]);
    expect(S.wallIds(r)).toEqual(["north", "east", "south", "west"]);
    expect([r.lengthCm, r.widthCm]).toEqual([500, 300]);
    expect(SE.isPlainRect(r)).toBe(true);
  });

  it("redrawing moves doors and windows to the nearest new wall", () => {
    const r0 = room();
    const win = { ...createFeature("window", "south", r0), offsetCm: 100 }; // south wall runs east to west seen from inside
    const drawn = SE.redrawRoom({ ...r0, features: [win], wallNames: { south: "Garden wall" } }, [
      { xCm: 0, zCm: 0 }, { xCm: 600, zCm: 0 }, { xCm: 600, zCm: 300 }, { xCm: 300, zCm: 300 }, { xCm: 300, zCm: 400 }, { xCm: 0, zCm: 400 },
    ]);
    const f = drawn.features[0];
    const w = S.wallById(drawn, f.wall)!;
    expect(w.normal.z).toBe(-1); // still a south-facing wall
    expect(Object.values(drawn.wallNames ?? {})).toContain("Garden wall");
  });
});

describe("placing against any wall", () => {
  it("faces into the room off an angled wall", () => {
    const r = SE.withShape(room(), { points: [{ xCm: 0, zCm: 0 }, { xCm: 400, zCm: 0 }, { xCm: 600, zCm: 200 }, { xCm: 600, zCm: 400 }, { xCm: 0, zCm: 400 }], wallIds: ["a", "b", "c", "d", "e"] });
    const w = S.wallById(r, "b")!;
    const rot = facingRotation(w);
    // front of a piece in plan is (-sinθ, cosθ): it should point along the wall's inward normal
    const th = (rot * Math.PI) / 180;
    expect(-Math.sin(th)).toBeCloseTo(w.normal.x);
    expect(Math.cos(th)).toBeCloseTo(w.normal.z);
    const pos = onWallPos(w, w.length / 2, 100, 50);
    expect(S.pointInRoom(r, { x: pos.xCm, z: pos.zCm })).toBe(true);
    expect(nearestWallTo(r, pos.xCm, pos.zCm).id).toBe("b");
  });

  it("flags furniture in the cut-out corner of an L-shaped room", () => {
    const r = SE.withShape(room(), S.templateShape("L", 600, 400));
    const table = { ...placementFromPreset(PRESETS.find((p) => p.category === "diningTable")!, r), xCm: 500, zCm: 330 };
    const issues = analyseLayout({ ...r, furniture: [table] });
    expect(issues.some((i) => i.kind === "outside")).toBe(true);
  });
});

describe("glazed doors and glass walls", () => {
  it("a glass wall fills the wall from floor to ceiling", () => {
    const r = room();
    const g = createGlazing("glassWall", "south", r);
    expect([g.offsetCm, g.widthCm, g.elevationCm, g.heightCm]).toEqual([0, 600, 0, r.ceilingHeightCm]);
    expect(g.type).toBe("window");
  });

  it("French doors stand on the floor and warn when furniture blocks them", () => {
    const r = room();
    const d = createGlazing("frenchDoors", "south", r);
    expect(d.elevationCm).toBe(0);
    // just outside the doors' walkway on the inside: outward doors need a clear walkway
    const chair = { ...placementFromPreset(PRESETS.find((p) => p.category === "armchair")!, r), xCm: 300, zCm: 360 };
    const issues = analyseLayout({ ...r, features: [d], furniture: [chair] });
    expect(issues.some((i) => i.kind === "door")).toBe(true);
  });
});
