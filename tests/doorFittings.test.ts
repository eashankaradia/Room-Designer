import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { kits, leafParts, type Kit } from "@/components/viewport/features/joinery";
import { fittingsOnWall } from "@/components/viewport/features/doorFittings";
import { clearOf, DOOR_GLAZINGS, DOOR_HANDLES, facesOutdoors, FIGURES, leafHoles, LETTERS, onLeaf, onWall, READY_DOORS } from "@/lib/doorFittings";
import { DOOR_DESIGNS } from "@/lib/joineryChoices";
import { apertures, doorPanes } from "@/lib/realisticLight";
import { doorOpening } from "@/lib/doorways";
import type { DoorFeature, DoorFittings, Room } from "@/lib/types";

const [W, H] = [85, 202];
const door = (more: Partial<DoorFeature> = {}): DoorFeature => ({ id: "d", type: "door", label: "Front door", wall: "south", offsetCm: 60, elevationCm: 0, widthCm: 90, heightCm: 205, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#222222", leadsOutside: true, ...more });
const boxOf = (...ks: Kit[]) => ks.filter((k) => !k.empty).reduce((b, k) => b.union(new THREE.Box3().setFromBufferAttribute(k.build().getAttribute("position") as THREE.BufferAttribute)), new THREE.Box3());
const ALL: DoorFittings = { post: "middle", bell: "video", knocker: "ring", peephole: true, lock: "keypad", number: "12A", kickPlate: true };

describe("glass in doors", () => {
  it("two tall panes leave a peephole between them at eye height", () => {
    const panes = doorPanes("pair", W, H);
    expect(panes).toHaveLength(2);
    expect(panes[1].x0 - panes[0].x1).toBeGreaterThan(8);
    expect(panes[0].x0).toBeCloseTo(-panes[1].x1);
    const { at, misses } = onLeaf({ design: "four", glazing: "pair", handle: "lever", width: W, height: H }, { peephole: true });
    expect(at.peephole).toBe(152);
    expect(misses).toEqual([]);
    expect(onLeaf({ design: "four", glazing: "half", handle: "lever", width: W, height: H }, { peephole: true }).misses).toEqual(["peephole"]);
  });
  it("lets daylight in through every pane, and no more than its size", () => {
    expect(apertures({ features: [door({ glazing: "pair" })] })).toHaveLength(2);
    const slots = apertures({ features: [door({ glazing: "slots" })] });
    expect(slots).toHaveLength(1);
    expect(slots[0].openness).toBeLessThan(0.6);
    expect(doorOpening(door({ glazing: "pair" })).glass).toBeLessThan(doorOpening(door({ glazing: "half" })).glass);
  });
});

describe("on the door", () => {
  const kinds = DOOR_DESIGNS.flatMap((d) => DOOR_GLAZINGS.flatMap((g) => [["middle", "low"] as const].flat().map((post) => [d.value, g.value, post] as const)));
  it.each(kinds)("%s with %s glass and letters %s: nothing lies over glass or over anything else", (design, glazing, post) => {
    const { at, misses } = onLeaf({ design, glazing, handle: "lever", width: W, height: H }, { ...ALL, post });
    const spans = [
      at.post && [at.post.y - LETTERS.high / 2, at.post.y + LETTERS.high / 2, LETTERS.long],
      at.peephole !== undefined && [at.peephole - 1.5, at.peephole + 1.5, 3],
      at.knocker !== undefined && [at.knocker - 8.5, at.knocker + 8.5, 8],
      at.number !== undefined && [at.number - 4, at.number + 4, 18],
      at.kickPlate !== undefined && [at.kickPlate, at.kickPlate + 14, 70],
    ].filter(Boolean) as [number, number, number][];
    expect(spans.length + misses.length).toBe(5);
    const glass = leafHoles(design, glazing, W, H).holes.filter((h) => h.glass);
    for (const [a, b, wide] of spans) {
      expect(a > 0 && b < H).toBe(true);
      for (const h of glass) if (a < h.y1 && b > h.y0) expect(h.across === 2 && wide <= 9).toBe(true);
    }
    spans.sort((p, q) => p[0] - q[0]).forEach((s, i) => i && expect(s[0]).toBeGreaterThan(spans[i - 1][1]));
  });
  it("ready-made doors have room for all they come with", () => {
    for (const { name, look } of READY_DOORS) {
      expect(onLeaf({ ...look, width: W, height: H }, look.fittings).misses, name).toEqual([]);
      expect(onWall(door({ fittings: look.fittings }), [60, 60]).misses, name).toEqual([]);
    }
  });
  it.each(DOOR_HANDLES.map((h) => h.value))("handle %s: drawn whole, facing the way outdoors is", (handle) => {
    const shape = { width: W, height: H, depth: 4, dir: 1 as const, design: "flush" as const, glazing: "none" as const, handle, wood: false, fittings: ALL };
    for (const out of [1, -1] as const) {
      const k = leafParts({ ...shape, out });
      const b = boxOf(k.metal, k.dark, k.white);
      expect([b.min.x, b.max.x, b.min.y, b.max.y].every(Number.isFinite)).toBe(true);
      expect(b.max.x).toBeLessThan(W / 2 + 0.2);
      expect(b.min.y).toBeGreaterThan(-H / 2);
      // the keys of the lock are outdoors
      expect(Math.sign(boxOf(k.white).max.z)).toBe(out);
    }
  });
  it("has every figure a number can have", () => {
    for (const c of "0123456789ABCDEF") for (const s of FIGURES[c]) expect(s.length > 1 && s.flat().every((v) => v >= 0 && v <= 1)).toBe(true);
  });
});

describe("beside the door", () => {
  it("the bell is by the handle unless told otherwise, or where there is room", () => {
    const f = door({ fittings: { bell: "video" } });
    expect(onWall(f, [50, 50]).at.bell!.x).toBeGreaterThan(150);
    expect(onWall({ ...f, fittings: { bell: "video", bellSide: "right" } }, [50, 50]).at.bell!.x).toBeLessThan(60);
    expect(onWall(f, [50, 5]).at.bell!.x).toBeLessThan(60);
    expect(onWall(f, [5, 5]).misses).toEqual(["bell"]);
  });
  it("box, bell and plaque on the same side stay clear of each other, outside the wall", () => {
    const f = door({ fittings: { bell: "videoSlim", post: "box", number: "12", numberAt: "plaque" } });
    const { at } = onWall(f, [0, 60]);
    expect(at.box!.y + 18).toBeLessThan(at.bell!.y - 7);
    expect(at.bell!.y + 8).toBeLessThan(at.number!.y - 7);
    const k = kits("metal", "dark", "white", "lit");
    fittingsOnWall(k, at, f.fittings!, -12);
    expect(boxOf(k.metal, k.dark, k.white, k.lit).max.z).toBeLessThan(-11);
  });
  it("measures the clear wall up to windows and corners", () => {
    const f = door();
    const win = { id: "w", type: "window", wall: "south", offsetCm: 170, widthCm: 60, elevationCm: 90, heightCm: 100 };
    expect(clearOf({ lengthCm: 300, widthCm: 300, features: [f, win] } as unknown as Room, f)).toEqual([60, 20]);
  });
  it("is only for doors with an outdoor side", () => {
    expect(facesOutdoors(door())).toBe(true);
    expect(facesOutdoors(door({ sharedId: "s" }))).toBe(false);
    expect(facesOutdoors(door({ sharedId: "s", toGarden: true }))).toBe(true);
  });
});
