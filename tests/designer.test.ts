import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildHousehold } from "../src/components/viewport/furniture/household/buildHousehold";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { addMenuSections, searchAddMenu, sectionItems } from "../src/lib/furniture/addMenu";
import { cabinetLayout, cabinetPresets } from "../src/lib/furniture/cabinets";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { CLOCKS, clockDef, clockFace, clockPatch } from "../src/lib/furniture/clocks";
import { HOUSEHOLD } from "../src/lib/furniture/household";
import { nearestSeat, seatsIn } from "../src/lib/furniture/people";
import { bearingTo, swivels, turnOnBase, turnTo } from "../src/lib/furniture/swivel";
import { useProjectStore } from "../src/lib/store/projectStore";
import type { FurniturePlacement, Room } from "../src/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Room" });
const make = (r: Room, id: string, patch: Partial<FurniturePlacement> = {}) => ({ ...placementFromPreset(PRESETS.find((x) => x.id === id)!, r), ...patch });
const sizeOf = (parts: Array<{ geometry: THREE.BufferGeometry }>) => {
  const box = new THREE.Box3();
  for (const { geometry } of parts) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
  }
  return { box, size: box.getSize(new THREE.Vector3()) };
};

describe("wall clock designs", () => {
  it("draws each design at its size with every way of marking the hours", () => {
    for (const c of CLOCKS)
      for (const face of c.faces)
        for (const scale of [1, 1.3]) {
          const [w, d, h] = c.size.map((v) => v * scale);
          const { box, size } = sizeOf(buildHousehold({ category: "household", params: { household: "wallClock", mount: "wall", clock: c.style, clockFace: face }, widthCm: w, depthCm: d, heightCm: h }));
          const what = `${c.style} ${face} x${scale}`;
          expect(size.x, what).toBeGreaterThan(w * 0.85);
          expect(size.x, what).toBeLessThan(w * 1.03);
          expect(size.y, what).toBeGreaterThan(h * 0.85);
          expect(size.y, what).toBeLessThan(h * 1.03);
          // nothing sinks into the wall or stands out further than it says
          expect(box.min.z, what).toBeGreaterThan(-d / 2 - 0.6);
          expect(box.max.z, what).toBeLessThan(d / 2 + 0.6);
        }
  });

  it("offers every design in the Add menu, and keeps clocks from before as the plain one", () => {
    const items = searchAddMenu(addMenuSections(false), "wall clock").hits.flatMap((h) => h.items);
    expect(items.length).toBeGreaterThanOrEqual(CLOCKS.length);
    expect(clockDef({ params: { household: "wallClock" } }).style).toBe("classic");
    expect(clockFace({ params: { household: "wallClock", clock: "digital", clockFace: "roman" } })).toBe("plain");
  });

  it("changes design in place, keeping colours and a name you chose", () => {
    const r = room();
    const clock = make(r, PRESETS.find((x) => x.params.household === "wallClock" && !x.params.clock)!.id);
    const { params, rest } = clockPatch(clock, "sunburst");
    expect(params.clock).toBe("sunburst");
    expect(rest).toMatchObject({ widthCm: 75, heightCm: 75, name: "Sunburst wall clock", color: "#b8934f" });
    expect(Math.abs(rest.elevationCm! + 75 / 2 - clock.elevationCm - clock.heightCm / 2)).toBeLessThanOrEqual(0.5);
    const mine = clockPatch({ ...clock, name: "Gran's clock", color: "#ff0000" }, "sunburst").rest;
    expect(mine.name).toBeUndefined();
    expect(mine.color).toBeUndefined();
  });
});

describe("designer cabinets", () => {
  const presets = cabinetPresets().filter((p) => ["curved", "niche", "modular"].includes(p.params.cabinet!));
  it("keeps doors, drawers and open bays inside the cabinet and clear of each other", () => {
    expect(presets).toHaveLength(6);
    for (const p of presets)
      for (const s of [0.8, 1, 1.4]) {
        const lay = cabinetLayout({ ...p, widthCm: p.widthCm * s, heightCm: p.heightCm * s });
        const spans = [...lay.doors, ...lay.bays].map((b) => [b.x0, b.x1]).sort((a, b) => a[0] - b[0]);
        for (const [a, b] of spans) {
          expect(a, p.id).toBeGreaterThanOrEqual((-p.widthCm * s) / 2 - 0.01);
          expect(b, p.id).toBeLessThanOrEqual((p.widthCm * s) / 2 + 0.01);
          expect(b).toBeGreaterThan(a + 8);
        }
        spans.slice(1).forEach(([a], i) => expect(a, p.id).toBeGreaterThanOrEqual(spans[i][1] - 0.01));
      }
  });
  it("uses the same door and handle choices as the other cabinets", () => {
    const p = presets.find((x) => x.params.cabinet === "curved")!;
    const lay = cabinetLayout({ ...p, params: { ...p.params, doorStyle: "shaker", handle: "knob" } });
    expect(lay.doorStyle).toBe("shaker");
    expect(lay.handle).toBe("knob");
  });
  it("lists them under Designer pieces", () => {
    const s = addMenuSections(false).find((x) => x.title === "Designer pieces")!;
    const ids = sectionItems(s).map((i) => i.id);
    for (const p of presets) expect(ids).toContain(p.id);
    for (const d of HOUSEHOLD.filter((x) => x.group === "designer")) expect(ids).toContain(`household-${d.kind}`);
  });
});

describe("swivel armchairs", () => {
  const spots = (r: Room) => {
    const chair = make(r, "household-swivelTub", { id: "c", xCm: 200, zCm: 200, rotationDeg: 0 });
    return chair;
  };

  it("finds them by searching for a swivel armchair", () => {
    const names = searchAddMenu(addMenuSections(false), "swivel armchair").hits.flatMap((h) => h.items).map((i) => i.name);
    expect(names).toContain("Swivel tub armchair");
    expect(names.length).toBeGreaterThanOrEqual(4);
  });

  it("points its front where the ring is dragged to", () => {
    const at = { xCm: 100, zCm: 100 };
    expect(bearingTo(at, 100, 200)).toBe(0);
    expect(bearingTo(at, 0, 100)).toBe(90);
    expect(bearingTo(at, 100, 0)).toBe(180);
    expect(bearingTo(at, 200, 100)).toBe(270);
    expect(turnTo(358, true)).toBe(0);
    expect(turnTo(-12, false)).toBe(348);
  });

  it("turns with whoever sits in it, and a cushion on it, but nobody standing by", () => {
    const r = room();
    const chair = spots(r);
    r.furniture = [chair];
    const seat = nearestSeat(r, 200, 200, 60)!;
    const person = PRESETS.find((x) => x.category === "person")!.id;
    const sitter = make(r, person, { id: "s", xCm: seat.xCm + 5, zCm: seat.zCm, rotationDeg: 0 });
    sitter.params = { ...sitter.params, pose: "sit" };
    const stander = make(r, person, { id: "t", xCm: 300, zCm: 200, rotationDeg: 0 });
    const list = turnOnBase([chair, sitter, stander], "c", 90);
    const by = (id: string) => list.find((f) => f.id === id)!;
    expect(by("c")).toMatchObject({ rotationDeg: 90, xCm: 200, zCm: 200 });
    expect(by("s").rotationDeg).toBe(90);
    expect(by("s").xCm).toBeCloseTo(200 - (seat.zCm - 200), 0);
    expect(by("s").zCm).toBeCloseTo(205, 0);
    expect(by("t")).toEqual(stander);
  });

  it("knows which seats turn on their base", () => {
    const r = room();
    expect(swivels(make(r, "household-steelChair"))).toBe(false);
    expect(swivels(make(r, PRESETS.find((x) => x.category === "officeChair")!.id))).toBe(true);
  });

  it("is one step to undo in the store", () => {
    const id = useProjectStore.getState().addRoom({ ...DEFAULT_ROOM_INPUT, name: "R" });
    const chair = spots(useProjectStore.getState().rooms.find((x) => x.id === id)!);
    useProjectStore.getState().addFurniture(id, chair);
    useProjectStore.getState().updateFurniture(id, "c", { rotationDeg: 45 });
    const now = () => useProjectStore.getState().rooms.find((x) => x.id === id)!.furniture.find((f) => f.id === "c")!.rotationDeg;
    expect(now()).toBe(45);
    useProjectStore.temporal.getState().undo();
    expect(now()).toBe(0);
  });

  it("seats three on the curved sofa, turned in towards each other", () => {
    const r = room();
    const seats = seatsIn({ furniture: [make(r, "household-curvedSofa", { rotationDeg: 0, xCm: 200, zCm: 200 })] });
    expect(seats).toHaveLength(3);
    const [left, , right] = seats;
    // their lines of sight cross in front of the sofa
    expect(-Math.sin((left.rotationDeg * Math.PI) / 180)).toBeGreaterThan(0);
    expect(-Math.sin((right.rotationDeg * Math.PI) / 180)).toBeLessThan(0);
  });
});
