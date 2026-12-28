import { describe, expect, it } from "vitest";
import { createRoom } from "../src/lib/defaults";
import { PRESETS, placementFromPreset, tvSize } from "../src/lib/furniture/catalog";
import { applyLook, LOOKS } from "../src/lib/furniture/looks";
import { hasHollows, mediaFrontAt, mediaWallHollows, mediaWallLayout } from "../src/lib/furniture/mediaWall";
import { asDesign, designNow, MEDIA_WALL_DESIGNS } from "../src/lib/furniture/mediaWallDesigns";
import { mediaWallBehind, settleTvWalls } from "../src/lib/furniture/mediaWallTv";
import { pieceNote } from "../src/lib/furniture/pieceInfo";
import { putOn } from "../src/lib/furniture/placeOn";
import { storageSpaces } from "../src/lib/furniture/storage";
import { analyseLayout } from "../src/lib/geometry/furniture";
import { moveResting } from "../src/lib/geometry/rest";
import type { FurniturePlacement, ProceduralParams, Room } from "../src/lib/types";

const room = (furniture: FurniturePlacement[] = []): Room => ({ ...createRoom("p", { name: "Living", lengthCm: 700, widthCm: 400, ceilingHeightCm: 240 } as Parameters<typeof createRoom>[1]), features: [], furniture });
const make = (id: string, over: Partial<FurniturePlacement> = {}) => ({ ...placementFromPreset(PRESETS.find((p) => p.id === id)!, room()), id, ...over });
const wall = (id: string, params: ProceduralParams = {}, over: Partial<FurniturePlacement> = {}) => {
  const f = make(id, { xCm: 350, rotationDeg: 0, ...over });
  return { ...f, zCm: f.depthCm / 2, params: { ...f.params, ...params } };
};
const put = (r: Room, id: string, patch: Partial<FurniturePlacement>) => (r.furniture = settleTvWalls(r.furniture, moveResting(r.furniture, id, patch), id, moveResting));
const get = (r: Room, id: string) => r.furniture.find((f) => f.id === id)!;
type Rect = { x0: number; x1: number; y0: number; y1: number };
const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 - 0.01 && a.x1 > b.x0 + 0.01 && a.y0 < b.y1 - 0.01 && a.y1 > b.y0 + 0.01;

const ids = MEDIA_WALL_DESIGNS.map((d) => d.id);
const options: ProceduralParams[] = [{}, { mediaFloat: true }, { mediaShape: "curved" }, { mediaShape: "chimney" }, { mediaLines: true, fireWrap: true, fire: true }, { mediaColumns: 3 }, { mediaLeft: "logs", mediaRight: "cupboard" }, { mediaShape: "curved", lowUnit: "drawers", fire: true, fireWide: true }];

describe("media wall designs", () => {
  it("are all in the catalogue, each with something said about it", () => {
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(pieceNote(PRESETS.find((p) => p.id === id)!), id).toMatch(/\.$/);
  });

  it.each(ids)("%s keeps its openings apart and inside it, whatever is chosen, down to a small size", (id) => {
    for (const params of options)
      for (const widthCm of [make(id).widthCm, 220]) {
        const f = wall(id, params, { widthCm });
        const L = mediaWallLayout(f);
        const holes = [...[L.tv, L.fire].filter((o) => o !== null), ...L.shelves, ...L.logs, ...L.fronts];
        const said = `${JSON.stringify(params)} ${widthCm}`;
        for (const o of holes) {
          expect(o.x1 > o.x0 && o.y1 > o.y0, said).toBe(true);
          expect(o.x0 >= -widthCm / 2 - 0.01 && o.x1 <= widthCm / 2 + 0.01 && o.y0 >= L.base && o.y1 <= f.heightCm, said).toBe(true);
        }
        holes.forEach((a, i) => holes.slice(i + 1).forEach((b) => expect(overlap(a, b), said).toBe(false)));
        for (const flat of [...L.face, ...L.lines]) for (const o of holes) expect(overlap(flat, o), said).toBe(false);
        // the rounded ends never reach an opening
        for (const o of holes) expect(o.x0 >= -widthCm / 2 + L.round.left && o.x1 <= widthCm / 2 - L.round.right, said).toBe(true);
      }
  });

  it.each(ids)("%s takes the TV it is cut for", (id) => {
    const inches = make(id).params.recessInches!;
    const { widthCm, heightCm } = tvSize(inches, "wall");
    const tv = make("tv-65-wall", { id: "tv", xCm: 100, zCm: 300, widthCm, heightCm });
    const r = room([wall(id), { ...tv, params: { ...tv.params, screenInches: inches } }]);
    put(r, "tv", putOn(get(r, "tv"), get(r, id), r));
    expect(mediaWallBehind(get(r, "tv"), r.furniture)?.hollow?.key).toBe("alcove");
    expect(analyseLayout(r).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("hangs a picture on the set-back side of a chimney breast, not in mid-air in front of it", () => {
    const w = wall("media-wall-chimney", { mediaLeft: "doors" });
    expect(mediaFrontAt(w, -150)).toBeLessThan(w.depthCm);
    expect(mediaFrontAt(w, 0)).toBe(w.depthCm);
    const r = room([w, make("art-print", { id: "pic", widthCm: 30, heightCm: 40, depthCm: 3, xCm: 600, zCm: 1.5, rotationDeg: 0, elevationCm: 130 })]);
    put(r, "pic", { xCm: 350 - 150, zCm: 20 });
    expect(get(r, "pic").zCm - 1.5).toBeCloseTo(mediaFrontAt(w, -150), 0);
  });

  it("gives every shelf of every column a name and a key of its own", () => {
    const spaces = storageSpaces(wall("media-wall-library"));
    expect(new Set(spaces.map((s) => s.key)).size).toBe(spaces.length);
    expect(new Set(spaces.map((s) => s.name)).size).toBe(spaces.length);
    expect(mediaWallHollows(wall("media-wall-library")).length).toBe(1 + 2 * 2 * 4);
    expect(hasHollows(wall("media-wall-brick", { recessInches: 0 }))).toBe(false);
  });

  it("changes design in place, keeping its size, its TV and what is in it", () => {
    const contents = { left0: { things: [{ kind: "books" as const }] } };
    const f = wall("media-wall-full", { contents, recessInches: 55 }, { widthCm: 400 });
    expect(designNow(f)).toBe("media-wall-full");
    const to = { ...f, ...asDesign(f, "media-wall-library")! };
    expect(to).toMatchObject({ widthCm: 400, params: { recessInches: 55, contents, mediaColumns: 2, topStyle: "cornice" } });
    expect(to.params.fire).toBeUndefined();
    expect(designNow(to)).toBe("media-wall-library");
    expect(designNow({ ...to, color: "#123456" })).toBeUndefined();
    for (const id of ids) expect(designNow(wall(id)), id).toBe(id);
  });

  it("keeps the TV in its alcove through every change of design", () => {
    const { widthCm, heightCm } = tvSize(65, "wall");
    const r = room([wall("media-wall-curved"), make("tv-65-wall", { id: "tv", xCm: 100, zCm: 300, widthCm, heightCm })]);
    put(r, "tv", putOn(get(r, "tv"), get(r, "media-wall-curved"), r));
    for (const id of [...ids, ...[...ids].reverse()]) {
      put(r, "media-wall-curved", asDesign(get(r, "media-wall-curved"), id)!);
      const now = get(r, "tv");
      const alcove = mediaWallLayout(get(r, "media-wall-curved")).tv!;
      expect(mediaWallBehind(now, r.furniture)?.hollow?.key, `${id} ${JSON.stringify([now.xCm, now.zCm, now.elevationCm, alcove])}`).toBe("alcove");
    }
  });

  it("keeps stone looking like stone when it is given a look", () => {
    const look = LOOKS[0];
    expect(applyLook(wall("media-wall-stone"), look).params.parts?.feature).toEqual(look.stuff.stone);
  });
});
