import { describe, expect, it } from "vitest";
import { createRoom } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { fitPanel, inFrontOfPanels, panelBehind, panelStrips, placeNewPanel, settlePanels, tvOnPanel } from "../src/lib/furniture/tvPanel";
import { placeOn } from "../src/lib/furniture/placeOn";
import { mountTvOnWall } from "../src/lib/furniture/tvMount";
import { analyseLayout } from "../src/lib/geometry/furniture";
import { moveResting } from "../src/lib/geometry/rest";
import { wallBehind } from "../src/lib/geometry/wallNeighbours";
import type { FurniturePlacement, Room } from "../src/lib/types";

const room = (furniture: FurniturePlacement[] = []): Room => ({ ...createRoom("p", { name: "Living", lengthCm: 500, widthCm: 400, ceilingHeightCm: 240 } as Parameters<typeof createRoom>[1]), features: [], furniture });
const make = (id: string, over: Partial<FurniturePlacement> = {}) => ({ ...placementFromPreset(PRESETS.find((p) => p.id === id)!, room()), id, ...over });
const get = (all: FurniturePlacement[], id: string) => all.find((f) => f.id === id)!;
const tvUnit = () => make("tv-unit", { xCm: 250, zCm: 20, rotationDeg: 0 });
const wallTv = (r: Room) => {
  const tv = make("tv-65-wall");
  return { ...tv, ...mountTvOnWall(tv, r).patch };
};
const update = (all: FurniturePlacement[], id: string, patch: Partial<FurniturePlacement>, carry = true) => settlePanels(all, moveResting(all, id, patch), carry ? id : undefined, moveResting as never);

/** A TV unit, a wall TV above it, and a panel added behind the TV. */
function setUp() {
  const r = room([tvUnit()]);
  r.furniture = [...r.furniture, wallTv(r)];
  const panel = placeNewPanel(make("tv-panel-slats"), r);
  r.furniture = settlePanels(r.furniture, [...r.furniture, panel]);
  return r;
}

describe("TV panels", () => {
  it("goes behind the TV, and the TV hangs on its front", () => {
    const r = setUp();
    const panel = get(r.furniture, "tv-panel-slats");
    const tv = get(r.furniture, "tv-65-wall");
    expect(panel.xCm).toBeCloseTo(tv.xCm);
    expect(panel.widthCm).toBeGreaterThan(tv.widthCm);
    expect(panel.elevationCm).toBeGreaterThanOrEqual(50); // stops at the top of the TV unit
    expect(tv.zCm - tv.depthCm / 2).toBeCloseTo(panel.depthCm);
    expect(tvOnPanel(panel, r.furniture)?.id).toBe(tv.id);
    expect(analyseLayout(r).filter((i) => i.severity === "error")).toEqual([]);
    expect(wallBehind(r, tv)?.id).toBe("north");
  });

  it("takes the TV along when moved, but not when resized, and leaves a locked TV", () => {
    const { furniture } = setUp();
    const panel = get(furniture, "tv-panel-slats");
    const tv = get(furniture, "tv-65-wall");
    const slid = update(furniture, panel.id, { xCm: panel.xCm - 40, elevationCm: panel.elevationCm + 10 });
    expect(get(slid, tv.id).xCm).toBeCloseTo(tv.xCm - 40);
    expect(get(slid, tv.id).elevationCm).toBeCloseTo(tv.elevationCm + 10);
    // to the east wall
    const turned = update(furniture, panel.id, { xCm: 498, zCm: 200, rotationDeg: 90 });
    expect(get(turned, tv.id)).toMatchObject({ rotationDeg: 90 });
    expect(get(turned, tv.id).zCm).toBeCloseTo(200);
    expect(get(turned, tv.id).xCm + tv.depthCm / 2).toBeCloseTo(500 - panel.depthCm);
    const locked = furniture.map((f) => (f.id === tv.id ? { ...f, locked: true } : f));
    expect(get(update(locked, panel.id, { xCm: panel.xCm - 40 }), tv.id).xCm).toBe(tv.xCm);
    expect(get(update(furniture, panel.id, { heightCm: 240, elevationCm: 0 }, false), tv.id).elevationCm).toBe(tv.elevationCm);
  });

  it("brings the TV forward for a deeper panel and puts it back on the wall when the panel goes", () => {
    const { furniture } = setUp();
    const deep = update(furniture, "tv-panel-slats", { depthCm: 10, zCm: 5 }, false);
    const tv = get(deep, "tv-65-wall");
    expect(tv.zCm - tv.depthCm / 2).toBeCloseTo(10);
    expect(wallBehind(room(deep), tv)?.id).toBe("north");
    const gone = settlePanels(deep, deep.filter((f) => f.id !== "tv-panel-slats"));
    expect(get(gone, tv.id).zCm - tv.depthCm / 2).toBeCloseTo(0);
  });

  it("floor to ceiling, the unit stands in front with what is on it, and goes back when the panel is slid away", () => {
    const r = setUp();
    r.furniture = [...r.furniture, { ...make("vase"), xCm: 200, zCm: 22, elevationCm: 50 }];
    const panel = get(r.furniture, "tv-panel-slats");
    const full = update(r.furniture, panel.id, fitPanel(panel, r, "full", get(r.furniture, "tv-65-wall"))!, false);
    expect(get(full, panel.id)).toMatchObject({ elevationCm: 0, heightCm: 240 });
    expect(get(full, "tv-unit").zCm).toBeCloseTo(20 + panel.depthCm);
    expect(get(full, "vase").zCm).toBeCloseTo(22 + panel.depthCm);
    expect(get(full, "vase").elevationCm).toBe(50);
    expect(analyseLayout({ ...r, furniture: full }).filter((i) => i.kind === "collision")).toEqual([]);
    const away = update(full, panel.id, { xCm: 250, zCm: 398, rotationDeg: 180 });
    expect(get(away, "tv-unit").zCm).toBeCloseTo(20);
    expect(get(away, "vase").zCm).toBeCloseTo(22);
  });

  it("takes a wall shelf on the panel along, with what stands on it", () => {
    const r = setUp();
    const preset = PRESETS.find((p) => p.category === "shelf" && p.params.shelf !== "corner")!;
    const panel = { ...get(r.furniture, "tv-panel-slats"), elevationCm: 0, heightCm: 240, widthCm: 420 };
    const shelf = { ...placementFromPreset(preset, room()), id: "shelf", xCm: 100, zCm: panel.depthCm + preset.depthCm / 2, elevationCm: 150 };
    const vase = { ...make("vase"), ...placeOn({ ...make("vase"), heightCm: 15, widthCm: 10, depthCm: 10 }, shelf, r), heightCm: 15, widthCm: 10, depthCm: 10 };
    const all = [panel, get(r.furniture, "tv-65-wall"), shelf, vase];
    const slid = update(all, panel.id, { xCm: panel.xCm + 30, elevationCm: 5 });
    expect(get(slid, "shelf")).toMatchObject({ xCm: 130, elevationCm: 155 });
    expect(get(slid, "vase").xCm).toBeCloseTo(vase.xCm + 30);
    expect(get(slid, "vase").elevationCm).toBeCloseTo(vase.elevationCm + 5);
  });

  it("leaves pieces alone that are off the panel, facing another way or out in the room", () => {
    const panel = make("tv-panel-slats", { xCm: 250, zCm: 2, elevationCm: 0, heightCm: 240 });
    for (const p of [make("tv-unit", { xCm: 450, zCm: 20 }), make("tv-unit", { xCm: 250, zCm: 20, rotationDeg: 180 }), make("tv-unit", { xCm: 250, zCm: 60 })]) {
      expect(inFrontOfPanels(p, p, [panel])).toMatchObject({ xCm: p.xCm, zCm: p.zCm });
    }
    expect(settlePanels([], [make("tv-unit")]).length).toBe(1);
  });

  it("a new TV goes onto an empty panel, and the whole-wall size fills the wall", () => {
    const panel = make("tv-panel-marble", { xCm: 150, zCm: 1.5 });
    const r = room([tvUnit(), panel]);
    const all = settlePanels(r.furniture, [...r.furniture, wallTv(r)]);
    const tv = get(all, "tv-65-wall");
    expect(tv.xCm).toBeCloseTo(150);
    expect(panelBehind(tv, all)?.id).toBe(panel.id);
    expect(fitPanel(panel, r, "wall")).toMatchObject({ xCm: 250, widthCm: 500, elevationCm: 0, heightCm: 240 });
    expect(fitPanel(panel, r, "tv")).toBeNull();
  });

  it("fills the panel exactly with whole strips", () => {
    for (const span of [37, 160, 222.5]) {
      const s = panelStrips("slats", false, span);
      expect(s.count * s.pitch).toBeCloseTo(span);
      expect(s.pitch).toBeGreaterThan(3);
    }
  });
});
