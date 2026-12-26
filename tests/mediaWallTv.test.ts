import { describe, expect, it } from "vitest";
import { createRoom } from "../src/lib/defaults";
import { PRESETS, placementFromPreset, tvSize } from "../src/lib/furniture/catalog";
import { mediaWallHollows, mediaWallLayout } from "../src/lib/furniture/mediaWall";
import { depthBehind, mediaWallBehind, recessFor, settleTvWalls, tvInMediaWall } from "../src/lib/furniture/mediaWallTv";
import { goesOn, hangUp, putOn, shelfChoices, standingOn, surfacesFor, thingsFor } from "../src/lib/furniture/placeOn";
import { storageSpaces } from "../src/lib/furniture/storage";
import { mountTvAs, mountTvOnWall } from "../src/lib/furniture/tvMount";
import { dragPlacement } from "../src/lib/geometry/drag";
import { analyseLayout } from "../src/lib/geometry/furniture";
import { moveResting, removeResting } from "../src/lib/geometry/rest";
import { onWallForFlat, wallBehind } from "../src/lib/geometry/wallNeighbours";
import { wallById } from "../src/lib/geometry/shape";
import type { FurniturePlacement, Room } from "../src/lib/types";

const room = (furniture: FurniturePlacement[] = []): Room => ({ ...createRoom("p", { name: "Living", lengthCm: 600, widthCm: 400, ceilingHeightCm: 240 } as Parameters<typeof createRoom>[1]), features: [], furniture });
const make = (id: string, over: Partial<FurniturePlacement> = {}) => ({ ...placementFromPreset(PRESETS.find((p) => p.id === id)!, room()), id, ...over });
const get = (r: Room, id: string) => r.furniture.find((f) => f.id === id)!;
/** As the store does it. */
const update = (r: Room, id: string, patch: Partial<FurniturePlacement>) => (r.furniture = settleTvWalls(r.furniture, moveResting(r.furniture, id, patch), "widthCm" in patch || "heightCm" in patch ? undefined : id, moveResting));
const drag = (r: Room, id: string, x: number, z: number) => {
  const d = dragPlacement(get(r, id), r, x, z, { pxToCm: 0.2, floating: false });
  update(r, id, { xCm: d.xCm, zCm: d.zCm, elevationCm: d.elevationCm, rotationDeg: d.rotationDeg });
};
const wall = (id = "media-wall-full", over: Partial<FurniturePlacement> = {}) => make(id, { xCm: 300, zCm: 20, rotationDeg: 0, ...over });
const errors = (r: Room) => analyseLayout(r).filter((i) => i.severity === "error").map((i) => i.message);
const back = (p: FurniturePlacement) => p.zCm - p.depthCm / 2;

const inAlcove = (r: Room, tvId: string, wallId: string) => {
  const w = get(r, wallId);
  const tv = get(r, tvId);
  const o = mediaWallLayout(w).tv!;
  expect(mediaWallBehind(tv, r.furniture)?.hollow?.key).toBe("alcove");
  expect(back(tv)).toBeCloseTo(o.depth, 0);
  expect(tv.xCm).toBeCloseTo(w.xCm + (o.x0 + o.x1) / 2, 0);
  expect(tv.elevationCm + tv.heightCm / 2).toBeCloseTo((o.y0 + o.y1) / 2, 0);
};

describe("a TV in a media wall", () => {
  it("works out which recess a TV needs from its size", () => {
    for (const n of [32, 43, 55, 65, 75, 77, 98]) expect(recessFor(tvSize(n, "wall"))).toBe(n);
  });

  it("goes in with one tap, whether it stands or hangs, and the recess is cut to it", () => {
    for (const id of ["tv-55-stand", "tv-65-wall", "tv-65-arm"]) {
      const r = room([wall(), make(id, { xCm: 100, zCm: 300 })]);
      update(r, id, putOn(get(r, id), get(r, "media-wall-full"), r));
      inAlcove(r, id, "media-wall-full");
      expect(get(r, "media-wall-full").params.recessInches).toBe(get(r, id).params.screenInches);
      expect(errors(r)).toEqual([]);
      expect(wallBehind(r, get(r, id))?.id).toBe("north");
    }
  });

  it("goes in when dragged over the recess, slides out along the front, and back to the wall past the end", () => {
    const r = room([wall("media-wall-fire", { zCm: 17.5, xCm: 200 }), make("tv-65-wall", { xCm: 520 })]);
    drag(r, "tv-65-wall", 230, 5);
    inAlcove(r, "tv-65-wall", "media-wall-fire");
    drag(r, "tv-65-wall", 300, 5);
    expect(back(get(r, "tv-65-wall"))).toBeCloseTo(35, 0);
    expect(onWallForFlat(r, wallById(r, "north")!, get(r, "tv-65-wall"))).toBe(true);
    drag(r, "tv-65-wall", 520, 5);
    expect(back(get(r, "tv-65-wall"))).toBeCloseTo(0, 0);
  });

  it("goes along when the media wall is moved, turned or resized, and back to the wall without it", () => {
    const r = room([wall(), make("tv-65-wall")]);
    update(r, "tv-65-wall", mountTvOnWall(get(r, "tv-65-wall"), r).patch);
    inAlcove(r, "tv-65-wall", "media-wall-full");
    update(r, "media-wall-full", { xCm: 250 });
    inAlcove(r, "tv-65-wall", "media-wall-full");
    update(r, "media-wall-full", { heightCm: 200, depthCm: 50, zCm: 25 });
    inAlcove(r, "tv-65-wall", "media-wall-full");
    const before = r.furniture;
    update(r, "media-wall-full", { rotationDeg: 90, xCm: 575, zCm: 200 });
    expect(get(r, "tv-65-wall").rotationDeg).toBe(90);
    expect(mediaWallBehind(get(r, "tv-65-wall"), r.furniture)?.hollow?.key).toBe("alcove");
    r.furniture = settleTvWalls(before, before.filter((f) => f.category === "tv"));
    expect(back(get(r, "tv-65-wall"))).toBeCloseTo(0, 0);
  });

  it("the recess follows the screen size, and a TV too big for it hangs on the front", () => {
    const r = room([wall("media-wall-shelves", { zCm: 17.5 }), make("tv-65-wall")]);
    update(r, "tv-65-wall", mountTvOnWall(get(r, "tv-65-wall"), r).patch);
    const size = (n: number) => update(r, "tv-65-wall", { ...tvSize(n, "wall"), params: { ...get(r, "tv-65-wall").params, screenInches: n } });
    size(75);
    expect(get(r, "media-wall-shelves").params.recessInches).toBe(75);
    inAlcove(r, "tv-65-wall", "media-wall-shelves");
    size(98);
    expect(mediaWallBehind(get(r, "tv-65-wall"), r.furniture)).toMatchObject({ hollow: null, depthCm: 35 });
    expect(errors(r)).toEqual([]);
  });

  it("swaps brackets and comes down onto a stand without ending up inside the wall", () => {
    const r = room([wall(), make("tv-65-wall")]);
    update(r, "tv-65-wall", mountTvOnWall(get(r, "tv-65-wall"), r).patch);
    update(r, "tv-65-wall", mountTvAs(get(r, "tv-65-wall"), r, "arm"));
    inAlcove(r, "tv-65-wall", "media-wall-full");
    update(r, "tv-65-wall", mountTvAs(get(r, "tv-65-wall"), r, "stand"));
    expect(back(get(r, "tv-65-wall"))).toBeGreaterThanOrEqual(40);
  });

  it("leaves everything alone that a change has nothing to do with, and takes one TV", () => {
    const r = room([wall(), make("tv-65-wall", { xCm: 300, zCm: 3, elevationCm: 100 }), make("vase"), make("tv-55-stand")]);
    update(r, "vase", { xCm: 100, zCm: 200 });
    expect(get(r, "tv-65-wall").zCm).toBe(3);
    update(r, "tv-65-wall", putOn(get(r, "tv-65-wall"), get(r, "media-wall-full"), r));
    expect(tvInMediaWall(get(r, "media-wall-full"), r.furniture)?.id).toBe("tv-65-wall");
    expect(goesOn(get(r, "tv-55-stand"), get(r, "media-wall-full"), r.furniture)).toBe(false);
  });
});

describe("other things in a media wall", () => {
  it("stands things in the alcove and on every shelf, takes them along, and drops them when it goes", () => {
    const r = room([wall(), make("vase", { xCm: 100, zCm: 300 })]);
    const w = () => get(r, "media-wall-full");
    update(r, "vase", putOn(get(r, "vase"), w(), r));
    expect(standingOn(get(r, "vase"), r)?.id).toBe("media-wall-full");
    const choices = shelfChoices(get(r, "vase"), w())!;
    expect(choices.options.map((o) => o.name)).toEqual(expect.arrayContaining(["Alcove", "Bottom shelf", "Top shelf"]));
    for (const o of choices.options) {
      update(r, "vase", putOn(get(r, "vase"), w(), r, o.row));
      expect(shelfChoices(get(r, "vase"), w())!.row, o.name).toBe(o.row);
      expect(errors(r)).toEqual([]);
    }
    const y = get(r, "vase").elevationCm;
    const x = get(r, "vase").xCm;
    update(r, "media-wall-full", { xCm: 260 });
    expect(get(r, "vase").xCm).toBeCloseTo(x - 40);
    expect(get(r, "vase").elevationCm).toBeCloseTo(y);
    expect(removeResting(r.furniture, "media-wall-full").find((f) => f.id === "vase")!.elevationCm).toBe(0);
  });

  it("hangs a picture at the back of the alcove, and a small one over a side shelf", () => {
    const r = room([wall()]);
    const pic = PRESETS.find((p) => p.category === "wallArt")!.id;
    r.furniture.push(make(pic, { xCm: 560, widthCm: 60, heightCm: 40, elevationCm: 125 }));
    drag(r, pic, 300, 5);
    expect(mediaWallBehind(get(r, pic), r.furniture)?.hollow?.key).toBe("alcove");
    const side = mediaWallHollows(get(r, "media-wall-full")).find((h) => h.key === "right2")!;
    update(r, pic, { widthCm: 20, heightCm: 20 });
    update(r, pic, { xCm: 300 + (side.x0 + side.x1) / 2, elevationCm: side.y0 + 5 });
    expect(mediaWallBehind(get(r, pic), r.furniture)?.hollow?.key).toBe("right2");
    expect(depthBehind(get(r, pic), r.furniture)).toBeCloseTo(side.depth);
    expect(errors(r)).toEqual([]);
  });

  it("keeps books and labels on the side shelves, not in the alcove", () => {
    const names = storageSpaces(wall()).map((s) => s.name);
    expect(names).toContain("Left, bottom shelf");
    expect(names.join()).not.toMatch(/alcove/i);
    expect(storageSpaces(wall("media-wall-fire"))).toEqual([]);
  });

  it("offers what would fit, TV first, and copes with no recess and no shelves", () => {
    const r = room([wall(), make("sofa-3"), make("vase"), make("tv-65-wall", { xCm: 597, zCm: 300, rotationDeg: 90 })]);
    expect(thingsFor(get(r, "media-wall-full"), r).map((f) => f.id)).toEqual(["tv-65-wall", "vase"]);
    update(r, "media-wall-full", { params: { recessInches: 0 } });
    expect(thingsFor(get(r, "media-wall-full"), r).map((f) => f.id)).toEqual(["tv-65-wall"]);
    update(r, "tv-65-wall", putOn(get(r, "tv-65-wall"), get(r, "media-wall-full"), r));
    expect(mediaWallBehind(get(r, "tv-65-wall"), r.furniture)).toMatchObject({ hollow: null });
    update(r, "media-wall-full", { xCm: 280 });
    for (const f of r.furniture) expect(Number.isFinite(f.elevationCm) && Number.isFinite(f.xCm)).toBe(true);
  });
});

describe("anything on shelves and bookcases", () => {
  it("takes a stool, a big plant or a toaster, but not a sofa, and only where it fits", () => {
    const r = room([make("bookcase-cubes-large", { xCm: 300, zCm: 19.5, rotationDeg: 0 }), make("shelf-floating", { xCm: 500 }), make("sofa-3")]);
    const box = make("bedside", { id: "box", xCm: 100, zCm: 300, widthCm: 30, depthCm: 30, heightCm: 30 });
    r.furniture.push(box);
    const cubes = get(r, "bookcase-cubes-large");
    expect(goesOn(box, cubes, r.furniture)).toBe(true);
    expect(goesOn(get(r, "sofa-3"), cubes, r.furniture)).toBe(false);
    expect(surfacesFor(get(r, "sofa-3"), r)).toEqual([]);
    update(r, "box", putOn(box, cubes, r));
    expect(standingOn(get(r, "box"), r)?.id).toBe(cubes.id);
    expect(errors(r)).toEqual([]);
    // along its shelf it stays; off the end it is on the floor again; back over the bookcase it goes in
    const y = get(r, "box").elevationCm;
    drag(r, "box", 280, 20);
    expect(get(r, "box").elevationCm).toBeCloseTo(y, 0);
    drag(r, "box", 450, 200);
    expect(get(r, "box").elevationCm).toBe(0);
    drag(r, "box", 318, 20);
    expect(standingOn(get(r, "box"), r)?.id).toBe(cubes.id);
    // passing under a wall shelf doesn't lift it
    drag(r, "box", 450, 200);
    drag(r, "box", 500, 16);
    expect(get(r, "box").elevationCm).toBe(0);
  });

  it("leans a picture on a ledge, moves with it, and hangs back up", () => {
    const pic = PRESETS.find((p) => p.category === "wallArt")!.id;
    const r = room([make("shelf-ledge", { xCm: 300 }), make(pic, { xCm: 80, widthCm: 40, heightCm: 50 })]);
    update(r, pic, putOn(get(r, pic), get(r, "shelf-ledge"), r));
    expect(standingOn(get(r, pic), r)?.id).toBe("shelf-ledge");
    expect(back(get(r, pic))).toBeLessThan(2);
    const x = get(r, pic).xCm;
    update(r, "shelf-ledge", { xCm: 340 });
    expect(get(r, pic).xCm).toBeCloseTo(x + 40);
    update(r, pic, hangUp(get(r, pic), r)!);
    expect(get(r, pic).params.mount).toBe("wall");
    expect(back(get(r, pic))).toBeCloseTo(0, 0);
    expect(errors(r)).toEqual([]);
  });
});
