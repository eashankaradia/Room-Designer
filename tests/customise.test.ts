import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { copyFronts, frontDesign, otherStorage } from "../src/lib/furniture/fronts";
import { LOOKS, alike, applyLook, copyLook, currentLook, hasLooks, scaled } from "../src/lib/furniture/looks";
import { partLook, partsOf, setPart } from "../src/lib/furniture/parts";
import { SURFACE_FINISHES } from "../src/lib/materials/surfaces";

const room = createRoom("p", DEFAULT_ROOM_INPUT);
const piece = (id: string) => placementFromPreset(PRESETS.find((p) => p.id === id)!, room);
const finishes = new Set(SURFACE_FINISHES.map((f) => f.id));

describe("parts with their own colour", () => {
  it("follows the piece until it is given its own, and again once that is taken off", () => {
    const sofa = piece("sofa-3");
    const cushions = partsOf(sofa).find((d) => d.id === "cushions")!;
    expect(partLook(sofa, cushions)).toMatchObject({ color: sofa.color, own: false });
    const params = { ...sofa.params, ...setPart(sofa.params, "cushions", { color: "#112233", finish: "velvet" }) };
    expect(partLook({ ...sofa, params }, cushions)).toEqual({ color: "#112233", finish: "velvet", own: true });
    expect(setPart(params, "cushions", null).parts).toBeUndefined();
  });

  it("only offers parts the piece has", () => {
    const sofa = piece("sofa-3");
    const ids = (params: object) => partsOf({ ...sofa, params: { ...sofa.params, ...params } }).map((d) => d.id);
    expect(ids({})).not.toContain("throw");
    expect(ids({ throwOver: true, scatter: 2 })).toEqual(["cushions", "scatter", "throw"]);
  });

  it("lets a padded back differ from the seat, and offers none on a chair without one", () => {
    const chair = piece("sofa-3");
    const ids = (params: object) => partsOf({ ...chair, category: "diningChair", params }).map((d) => d.id);
    expect(ids({ seating: "panel", seatCover: "fabric", backCover: "fabric" })).toEqual(["back"]);
    expect(ids({ seating: "panel", seatCover: "fabric", backCover: "wood" })).toEqual([]);
    expect(ids({})).toEqual([]);
  });

  it("never lists a part twice", () => {
    for (const p of PRESETS) {
      const ids = partsOf(p).map((d) => d.id);
      expect(new Set(ids).size, p.id).toBe(ids.length);
    }
  });
});

describe("ready-made looks", () => {
  it("dresses every piece it is offered on, in materials that exist, without resizing it", () => {
    for (const preset of PRESETS.filter(hasLooks)) {
      const f = placementFromPreset(preset, room);
      for (const l of LOOKS) {
        const patch = applyLook(f, l);
        expect(Object.keys(patch).sort()).toEqual(["accentColor", "color", "finish", "params"]);
        expect(finishes.has(patch.finish!.main!) && finishes.has(patch.finish!.accent!), `${preset.id} ${l.id}`).toBe(true);
        // two looks can come out the same on a small thing, such as a black metal mirror
        const now = LOOKS.find((x) => x.id === currentLook({ ...f, ...patch }))!;
        expect(applyLook(f, now), `${preset.id} ${l.id}`).toMatchObject({ color: patch.color, accentColor: patch.accentColor, finish: patch.finish });
      }
    }
  });

  it("is not offered on people, plants or screens", () => {
    for (const p of PRESETS.filter((x) => ["person", "plant", "tv"].includes(x.category))) expect(hasLooks(p), p.id).toBe(false);
  });

  it("keeps a plinth a plinth, and glass doors glass", () => {
    const unit = piece("sideboard");
    const f = { ...unit, params: { ...unit.params, legs: "plinth" as const, doorStyle: "glass" as const } };
    for (const l of LOOKS) expect(applyLook(f, l).params).toMatchObject({ legs: "plinth", doorStyle: "glass" });
  });
});

describe("matching others", () => {
  it("copies the design and colours but not the size, or what makes each one its own", () => {
    const a = { ...piece("sofa-3"), id: "a", color: "#123456" };
    a.params = { ...a.params, armStyle: "rolled", scatter: 2, corner: "left" };
    const b = { ...piece("sofa-2"), id: "b" };
    const next = { ...b, ...copyLook(a, b) };
    expect(next).toMatchObject({ color: "#123456", widthCm: b.widthCm });
    expect(next.params).toMatchObject({ armStyle: "rolled", scatter: 2 });
    expect(next.params.corner).toBe(b.params.corner);
  });

  it("leaves locked pieces and other kinds of thing alone", () => {
    const a = { ...piece("sofa-3"), id: "a" };
    const others = [a, { ...a, id: "b" }, { ...a, id: "c", locked: true }, { ...piece("sideboard"), id: "d" }];
    expect(alike(a, others).map((f) => f.id)).toEqual(["b"]);
  });

  it("scales all three measurements together", () => {
    expect(scaled({ widthCm: 200, depthCm: 100, heightCm: 80 }, 1.1)).toEqual({ widthCm: 220, depthCm: 110, heightCm: 88 });
  });

  it("puts one piece's doors and handles on other kinds of storage, in their own colours", () => {
    const board = { ...piece("sideboard"), id: "a", accentColor: "#d9b25a" };
    board.params = { ...board.params, doorStyle: "fluted", handle: "ring" };
    const wardrobe = { ...piece("wardrobe"), id: "b" };
    const drawers = { ...piece("chest"), id: "c" };
    expect(otherStorage(board, [board, wardrobe, drawers, { ...piece("sofa-3"), id: "d" }]).map((f) => f.id)).toEqual(["b", "c"]);
    const next = { ...wardrobe, params: copyFronts(board, wardrobe) };
    expect(frontDesign(next)).toEqual({ doorStyle: "fluted", handle: "ring" });
    expect(next.params.parts?.handles?.color).toBe("#d9b25a");
    expect(next.params.parts?.fronts).toBeUndefined();
    expect(next.params.sections).toBe(wardrobe.params.sections);
  });

  it("never puts mirrored doors where they can't go", () => {
    const wardrobe = { ...piece("wardrobe-sliding-mirror"), id: "a" };
    const board = { ...piece("sideboard"), id: "b" };
    expect(copyFronts(wardrobe, board).doorStyle).toBe(board.params.doorStyle);
  });
});
