import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { addDesign, switchDesign, designContent } from "../src/lib/designs";
import { merge3, mergeRoom } from "../src/lib/cloud/merge";
import type { FurniturePlacement, Room } from "../src/lib/types";

const piece = (id: string, xCm = 100): FurniturePlacement => ({ id, name: id, category: "sofa", xCm, zCm: 100, rotationDeg: 0, elevationCm: 0, widthCm: 200, depthCm: 90, heightCm: 85 }) as unknown as FurniturePlacement;
const clone = <T>(x: T): T => structuredClone(x);

describe("three-way merge", () => {
  it("takes whichever side changed", () => {
    expect(merge3({ a: 1, b: 1 }, { a: 2, b: 1 }, { a: 1, b: 3 })).toEqual({ a: 2, b: 3 });
  });
  it("lets this device win only when both changed the same value", () => {
    expect(merge3({ a: 1 }, { a: 2 }, { a: 3 })).toEqual({ a: 2 });
  });
  it("merges lists of things by id, keeping additions from both sides and honouring deletes", () => {
    const base = [{ id: "a", v: 1 }, { id: "b", v: 1 }, { id: "c", v: 1 }];
    const local = [{ id: "a", v: 2 }, { id: "b", v: 1 }, { id: "x", v: 1 }]; // changed a, deleted c, added x
    const remote = [{ id: "a", v: 1 }, { id: "c", v: 1 }, { id: "y", v: 1 }]; // deleted b, added y
    expect(merge3(base, local, remote)).toEqual([{ id: "a", v: 2 }, { id: "x", v: 1 }, { id: "y", v: 1 }]);
  });
  it("keeps a thing one side deleted if the other side changed it", () => {
    const base = [{ id: "a", v: 1 }];
    expect(merge3(base, [], [{ id: "a", v: 5 }])).toEqual([{ id: "a", v: 5 }]);
  });
  it("ignores key order", () => {
    expect(merge3({ a: 1, b: 2 }, { b: 2, a: 1 }, { a: 1, b: 2, c: 3 })).toEqual({ a: 1, b: 2, c: 3 });
  });
});

describe("merging a room changed by two people", () => {
  const start = (): Room => {
    let r = createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Living room" });
    r = { ...r, furniture: [piece("sofa")] };
    return r;
  };

  it("keeps a design one person added while the other moved a piece in another design", () => {
    const base = start();
    // Neelam adds a design (and has it open)
    const neelam = addDesign(clone(base), "Neelam's idea", "current").room;
    // Eashan, still on the starter, moves the sofa
    const eashan: Room = { ...clone(base), furniture: [piece("sofa", 250)] };
    const merged = mergeRoom(base, eashan, neelam);
    expect(merged.designs.map((d) => d.name)).toContain("Neelam's idea");
    expect(merged.activeDesignId).toBe(eashan.activeDesignId);
    expect(merged.furniture[0].xCm).toBe(250);
    // Neelam's design started as a copy before the move, so it keeps the sofa where it was
    const hers = merged.designs.find((d) => d.name === "Neelam's idea")!;
    expect(designContent(merged, hers.id)!.furniture[0].xCm).toBe(100);
  });

  it("merges pieces added by both people to the same design", () => {
    const base = start();
    const a: Room = { ...clone(base), furniture: [...base.furniture, piece("chair")] };
    const b: Room = { ...clone(base), furniture: [...base.furniture, piece("lamp")] };
    const merged = mergeRoom(base, a, b);
    expect(merged.furniture.map((f) => f.id).sort()).toEqual(["chair", "lamp", "sofa"]);
  });

  it("keeps each device on its own open design while merging the other's edits to it", () => {
    let base = start();
    base = addDesign(base, "Second", "current").room; // second design open
    const secondId = base.activeDesignId;
    const starterId = base.designs.find((d) => d.isBase)!.id;
    // Eashan switches to the starter and adds a chair there
    let eashan = switchDesign(clone(base), starterId);
    eashan = { ...eashan, furniture: [...eashan.furniture, piece("chair")] };
    // Neelam stays on Second and moves the sofa
    const neelam: Room = { ...clone(base), furniture: [piece("sofa", 300)] };
    const merged = mergeRoom(base, eashan, neelam);
    expect(merged.activeDesignId).toBe(starterId);
    expect(merged.furniture.map((f) => f.id).sort()).toEqual(["chair", "sofa"]);
    expect(designContent(merged, secondId)!.furniture[0].xCm).toBe(300);
  });
});
