import { beforeEach, describe, expect, it, vi } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { cupboardsFor, goesOn, putInside, putOn, standingOn } from "../src/lib/furniture/placeOn";
import { insideShelves } from "../src/lib/furniture/storage";
import { switched } from "../src/lib/furniture/switches";
import { tvInside } from "../src/lib/furniture/tvPlaces";
import { tvSize } from "../src/lib/furniture/tvSize";
import { emittersOf } from "../src/lib/lightMap";
import { analyseLayout } from "../src/lib/geometry/furniture";
import { hasInside, onAShelf, shutIn } from "../src/lib/geometry/shelves";
import { useProjectStore } from "../src/lib/store/projectStore";
import type { FurniturePlacement } from "../src/lib/types";

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });

const base = createRoom("p", { ...DEFAULT_ROOM_INPUT, lengthCm: 800, widthCm: 800 });
const make = (id: string, over: Partial<FurniturePlacement> = {}) => ({ ...placementFromPreset(PRESETS.find((p) => p.id === id)!, base), id, xCm: 400, zCm: 400, rotationDeg: 0, ...over });
const tv = (inches: number, mount: "stand" | "wall" = "stand") => make("tv-55-stand", { id: "tv", ...tvSize(inches, mount), xCm: 100, zCm: 700, elevationCm: mount === "wall" ? 90 : 0, params: { screenInches: inches, tvMount: mount } });
const state = () => useProjectStore.getState();
const furniture = () => state().rooms[0].furniture;
const get = (id: string) => furniture().find((f) => f.id === id)!;
const start = (...pieces: FurniturePlacement[]) => useProjectStore.setState({ rooms: [{ ...base, furniture: pieces }], activeRoomId: base.id });
const move = (id: string) => {
  const t = get(id);
  const { patch, cupboard } = putInside(get("tv"), t, state().rooms[0]);
  state().updateFurniture(base.id, "tv", patch, cupboard && { id, patch: cupboard });
};

describe("a TV on other things", () => {
  const ANY = new Set(["sofa", "armchair", "coffeeTable", "tvUnit", "sideboard", "diningTable", "diningChair", "barStool", "bed", "bedsideTable", "wardrobe", "chestOfDrawers", "shelf", "bookcase", "sideTable", "desk", "officeChair", "dressingTable", "footstool", "bench", "bin", "kitchenBase", "kitchenTall", "worktop", "mediaWall", "tvPanel", "cabinet", "household", "garageStorage", "dressingRoom", "appliance"]);
  it("goes on nearly every kind of furniture, and stays there", () => {
    const not = new Map<string, number>();
    const went = new Set<string>();
    for (const { category, id } of PRESETS.filter((p) => ANY.has(p.category))) {
      const t = make(id);
      const item = tv(32);
      if (!goesOn(item, t, [t, item])) {
        not.set(category, (not.get(category) ?? 0) + 1);
        continue;
      }
      went.add(category);
      const room = { ...base, furniture: [t, item] };
      start(t, item);
      state().updateFurniture(base.id, "tv", putOn(item, t, room));
      if (category !== "mediaWall" && category !== "tvPanel") expect(standingOn(get("tv"), { furniture: furniture() })?.id, id).toBe(id);
      expect(analyseLayout(state().rooms[0]).filter((i) => i.kind === "collision"), id).toEqual([]);
    }
    expect([...ANY].filter((c) => !went.has(c))).toEqual([]);
    // every one of these but the odd thing with no top: an arched cabinet, a rail, a hob
    for (const c of not.keys()) expect(["cabinet", "household", "garageStorage", "dressingRoom", "appliance"]).toContain(c);
    expect(not.get("cabinet")).toBe(3);
  });

  it("goes on a chair, a fridge and a floating unit, which nothing else is offered", () => {
    for (const p of PRESETS.filter((q) => q.id === "cabinet-wall-long" || q.params.appliance === "fridgeFreezer" || q.category === "barStool").slice(0, 8)) {
      const t = placementFromPreset(p, base);
      expect(goesOn(tv(32), t, [t]), p.id).toBe(true);
    }
  });

  it("comes off the wall and gets its stand", () => {
    const desk = make("desk");
    const item = tv(43, "wall");
    const patch = putOn(item, desk, { ...base, furniture: [desk, item] });
    expect(patch.params?.tvMount).toBe("stand");
    expect(patch.heightCm).toBe(tvSize(43, "stand").heightCm);
    expect(patch.elevationCm).toBeCloseTo(desk.heightCm, 0);
  });
});

describe("a TV in a cupboard", () => {
  const cupboards = PRESETS.map((p) => placementFromPreset(p, base)).filter(hasInside);
  it("goes in every wardrobe, cabinet and unit with a door wide enough, at a size that fits", () => {
    expect(cupboards.length).toBeGreaterThan(15);
    for (const t of cupboards) {
      const fit = tvInside(tv(55), t, []);
      const spaces = insideShelves(t);
      const widest = Math.max(...spaces.map((s) => s.x1 - s.x0));
      if (widest > 50 && !t.params.builtIn && t.params.cabinet !== "modular" && spaces[0].z1 - spaces[0].z0 >= 24) expect(fit, t.name).not.toBeNull();
      if (!fit) continue;
      expect(insideShelves(fit.cupboard).some((s) => fit.tv.widthCm <= s.x1 - s.x0 + 0.5 && fit.tv.heightCm <= s.clear + 0.5), t.name).toBe(true);
    }
  });

  beforeEach(() => start(make("wardrobe-triple", { id: "robe" }), tv(32)));

  it("opens the doors, takes out the shelves in its way, and puts them back when it leaves", () => {
    const robe = furniture()[0];
    move("robe");
    expect(get("robe").params.doorsOpen).toBe(true);
    expect(onAShelf(get("tv"), get("robe"))).toBe(true);
    expect(get("tv").params.screenInches).toBe(32);
    expect(get("robe").params.noShelves).toHaveLength(1);
    // moving the wardrobe takes it along
    state().updateFurniture(base.id, "robe", { xCm: robe.xCm + 50 });
    expect(onAShelf(get("tv"), get("robe"))).toBe(true);
    expect(get("robe").params.noShelves).toHaveLength(1);
    state().updateFurniture(base.id, "tv", { xCm: 100, zCm: 700, elevationCm: 0 });
    expect(get("robe").params.noShelves).toBeUndefined();
    expect(insideShelves(get("robe"))).toHaveLength(insideShelves(robe).length);
  });

  it("becomes the biggest one that fits when it is too big, and leaves a locked cupboard's shelves alone", () => {
    start(make("wardrobe-triple", { id: "robe" }), tv(65));
    expect(cupboardsFor(get("tv"), state().rooms[0]).map((o) => o.id)).toEqual(["robe"]);
    move("robe");
    expect(get("tv").params.screenInches).toBeLessThan(65);
    const locked = { ...make("wardrobe-triple"), locked: true };
    expect(tvInside(tv(32), locked, [])?.cupboard ?? locked).toBe(locked);
  });

  it("lights the room only while the doors are open", () => {
    move("robe");
    state().updateFurniture(base.id, "tv", { params: switched(get("tv"), true) });
    expect(shutIn(get("tv"), furniture())).toBe(false);
    expect(emittersOf({ furniture: furniture() }, base.lighting).length).toBe(1);
    state().updateFurniture(base.id, "robe", { params: { ...get("robe").params, doorsOpen: false } });
    expect(shutIn(get("tv"), furniture())).toBe(true);
    expect(emittersOf({ furniture: furniture() }, base.lighting).length).toBe(0);
  });
});
