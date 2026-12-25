import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import * as D from "../src/lib/designs";
import type { Room } from "../src/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Living room" });
const preset = (id: string) => PRESETS.find((p) => p.id === id)!;

describe("room designs", () => {
  it("starts every room with a starter design", () => {
    const r = room();
    expect(r.designs).toHaveLength(1);
    expect(r.designs[0].isBase).toBe(true);
    expect(r.activeDesignId).toBe(r.designs[0].id);
  });

  it("new designs from the starter keep only owned pieces; switching restores each design", () => {
    let r = room();
    const sofa = { ...placementFromPreset(preset("sofa-3"), r), owned: true };
    const table = placementFromPreset(preset("coffee-rect"), r);
    r = { ...r, furniture: [sofa, table], floorMaterial: "walnut" };
    const starterId = r.activeDesignId;

    const a = D.addDesign(r, "Option A", "starter");
    r = a.room;
    expect(r.furniture.map((f) => f.id)).toEqual([sofa.id]);
    expect(r.floorMaterial).toBe("walnut");
    r = { ...r, floorMaterial: "dark-oak", furniture: [...r.furniture, placementFromPreset(preset("tv-unit"), r)] };

    r = D.switchDesign(r, starterId);
    expect(r.furniture).toHaveLength(2);
    expect(r.floorMaterial).toBe("walnut");
    r = D.switchDesign(r, a.id);
    expect(r.furniture).toHaveLength(2);
    expect(r.furniture.some((f) => f.category === "tvUnit")).toBe(true);
    expect(r.floorMaterial).toBe("dark-oak");
    expect(r.lengthCm).toBe(room().lengthCm);
  });

  it("copies the current design, and never deletes the starter", () => {
    let r = room();
    r = { ...r, furniture: [placementFromPreset(preset("sofa-3"), r)] };
    const b = D.addDesign(r, "", "current");
    expect(b.room.furniture).toHaveLength(1);
    expect(b.room.designs[1].name).toBe("Design 2");
    const starter = b.room.designs[0].id;
    expect(D.deleteDesign(b.room, starter).designs).toHaveLength(2);
    const after = D.deleteDesign(b.room, b.id);
    expect(after.designs).toHaveLength(1);
    expect(after.activeDesignId).toBe(starter);
  });

  it("brings newly owned pieces from the starter into a design", () => {
    let r = room();
    const starterId = r.activeDesignId;
    const a = D.addDesign(r, "A", "starter");
    r = D.switchDesign(a.room, starterId);
    r = { ...r, furniture: [{ ...placementFromPreset(preset("armchair"), r), owned: true }] };
    r = D.switchDesign(r, a.id);
    expect(r.furniture).toHaveLength(0);
    r = D.addOwnedFromStarter(r);
    expect(r.furniture).toHaveLength(1);
    expect(D.addOwnedFromStarter(r).furniture).toHaveLength(1);
  });
});

describe("piece options", () => {
  it("cycles alternatives in place, keeping the back edge against the wall", () => {
    const r = room();
    const unit = { ...placementFromPreset(preset("tv-unit"), r), xCm: 200, zCm: 20, depthCm: 40, rotationDeg: 0 };
    const deeper = { ...D.optionOf(unit), name: "Deep unit", depthCm: 50, widthCm: 160 };
    const two = D.addOption(unit, deeper);
    expect(two.name).toBe("Deep unit");
    expect(two.zCm - two.depthCm / 2).toBeCloseTo(0); // back still on the north wall
    expect(two.optionIndex).toBe(1);
    const back = D.showOption(two, "next");
    expect(back.name).toBe(unit.name);
    expect(back.zCm).toBeCloseTo(20);
    expect(back.xCm).toBe(200);
  });

  it("keeps edits to the option on screen and can drop options", () => {
    const r = room();
    const unit = placementFromPreset(preset("tv-unit"), r);
    let p = D.addOption(unit, { ...D.optionOf(unit), name: "B" });
    p = { ...p, color: "#123456" };
    p = D.showOption(p, "prev");
    p = D.showOption(p, "next");
    expect(p.color).toBe("#123456");
    const one = D.removeOption(p, 0);
    expect(one.options).toBeUndefined();
    expect(one.name).toBe("B");
  });
});

describe("house", () => {
  it("lays rooms out in a row a wall apart", () => {
    const places = D.defaultHousePlacements([
      { id: "a", lengthCm: 500, wallThicknessCm: 12 },
      { id: "b", lengthCm: 300, wallThicknessCm: 12 },
    ]);
    expect(places.get("a")!.xCm).toBe(0);
    expect(places.get("b")!.xCm).toBe(612);
  });

  it("migrates an old room into a starter design", () => {
    const r = room() as Partial<Room>;
    delete r.designs;
    delete r.house;
    const m = D.migrateRoomV5(r as Room);
    expect(m.designs[0].isBase).toBe(true);
    expect(m.house.level).toBe(0);
  });
});

describe("starter room holds only what you own", () => {
  it("marks pieces added to the starter as owned, but not people or pieces in other designs", () => {
    let r = room();
    expect(D.asAdded(r, placementFromPreset(preset("sofa-3"), r)).owned).toBe(true);
    expect(D.asAdded(r, placementFromPreset(preset("person-standing"), r)).owned).toBeUndefined();
    r = D.addDesign(r, "B", "current").room;
    expect(D.asAdded(r, placementFromPreset(preset("sofa-3"), r)).owned).toBeUndefined();
  });

  it("owning a piece in another design adds it to the starter", () => {
    let r = room();
    const starterId = r.activeDesignId;
    r = D.addDesign(r, "B", "starter").room;
    const lamp = placementFromPreset(preset("coffee-rect"), r);
    r = { ...r, furniture: [lamp] };
    r = D.setOwned(r, lamp.id, true);
    expect(r.furniture[0].owned).toBe(true);
    expect(r.designs.find((d) => d.id === starterId)!.furniture.map((f) => [f.id, f.owned])).toEqual([[lamp.id, true]]);
  });

  it("moves pieces you don't own out of the starter into a new design without losing any", () => {
    let r = room();
    const sofa = { ...placementFromPreset(preset("sofa-3"), r), owned: true };
    const table = placementFromPreset(preset("coffee-rect"), r);
    r = { ...r, furniture: [sofa, table] };
    expect(D.unownedInStarter(r).map((f) => f.id)).toEqual([table.id]);
    const starterId = r.activeDesignId;
    const moved = D.moveUnownedToNewDesign(r, "");
    r = moved.room;
    expect(r.activeDesignId).toBe(moved.id);
    expect(r.furniture.map((f) => f.id)).toEqual([sofa.id, table.id]);
    expect(r.designs.find((d) => d.id === starterId)!.furniture.map((f) => f.id)).toEqual([sofa.id]);
    expect(D.unownedInStarter(r)).toHaveLength(0);
    expect(D.markStarterOwned({ ...room(), furniture: [table] }).furniture[0].owned).toBe(true);
  });

  it("keeps a description on a design", () => {
    const r = room();
    const id = r.activeDesignId;
    expect(D.describeDesign(r, id, "  Green walls  ").designs[0].description).toBe("Green walls");
    expect(D.describeDesign(r, id, " ").designs[0].description).toBeUndefined();
  });

  it("steps round the designs in both directions", () => {
    let r = D.addDesign(room(), "Option A", "starter").room;
    r = D.addDesign(r, "Option B", "starter").room;
    const names = (step: 1 | -1) => {
      let x = r;
      return [1, 2, 3].map(() => {
        x = D.switchDesign(x, D.neighbourDesign(x, step)!.id);
        return D.activeDesign(x)!.name;
      });
    };
    const first = r.designs[0].name;
    expect(names(1)).toEqual([first, "Option A", "Option B"]);
    expect(names(-1)).toEqual(["Option A", first, "Option B"]);
  });
});

describe("owning a library product", () => {
  it("marks every placement owned and copies ones in other designs into the starter", () => {
    let room: Room = createRoom("p", DEFAULT_ROOM_INPUT);
    const piece = { id: "a", name: "Sofa", category: "sofa" as const, modelKind: "procedural" as const, productId: "prod1", xCm: 100, zCm: 100, elevationCm: 0, rotationDeg: 0, widthCm: 200, depthCm: 90, heightCm: 85, color: "#ccc", accentColor: "#333", params: {} };
    room = D.addDesign(room, "Ideas", "starter").room;
    room = { ...room, furniture: [...room.furniture, piece] };
    expect(D.inStarter(room, "prod1")).toBe(false);
    room = D.setProductOwned(room, "prod1", true);
    expect(room.furniture.find((f) => f.id === "a")?.owned).toBe(true);
    expect(D.inStarter(room, "prod1")).toBe(true);
  });
});
