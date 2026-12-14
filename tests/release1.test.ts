import { describe, expect, it } from "vitest";
import { isHanded, mirrorHand, turnRound } from "../src/lib/furniture/flip";
import { dressingOpenness } from "../src/lib/daylight";
import { defaultDressing, defaultRadiatorCover } from "../src/lib/defaults";
import { featureDepth } from "../src/lib/geometry/room";
import { guessCategory } from "../src/lib/products/retailers";
import { PRESETS, CATEGORY_META } from "../src/lib/furniture/catalog";
import type { RadiatorFeature } from "../src/lib/types";

describe("flip", () => {
  it("turns a piece round on the spot", () => {
    expect(turnRound({ rotationDeg: 0 })).toEqual({ rotationDeg: 180 });
    expect(turnRound({ rotationDeg: 270 })).toEqual({ rotationDeg: 90 });
  });
  it("swaps a chaise to the other end and leaves symmetric pieces alone", () => {
    const sofa = { params: { chaise: "left" as const, arms: "both" as const } };
    expect(isHanded(sofa)).toBe(true);
    expect(mirrorHand(sofa).params).toEqual({ chaise: "right", arms: "both" });
    expect(isHanded({ params: { arms: "both" } })).toBe(false);
    expect(mirrorHand({ params: { corner: "right" } }).params).toEqual({ corner: "left" });
  });
});

describe("blinds", () => {
  it("lets less light in with a blind behind drawn-back curtains", () => {
    const curtains = { ...defaultDressing("curtains"), closedPct: 0 };
    expect(dressingOpenness(curtains)).toBe(1);
    const withBlind = { ...curtains, blind: { ...defaultDressing("venetian"), closedPct: 100 } };
    expect(dressingOpenness(withBlind)).toBeCloseTo(0.2);
    expect(dressingOpenness({ ...defaultDressing("shutters"), closedPct: 100 })).toBeCloseTo(0.15);
  });
  it("starts shutters open", () => {
    expect(defaultDressing("shutters").closedPct).toBe(0);
  });
});

describe("radiator cover", () => {
  const rad: RadiatorFeature = { id: "r", type: "radiator", label: "Radiator", wall: "north", offsetCm: 50, elevationCm: 15, widthCm: 100, heightCm: 60, depthCm: 10, style: "panel", color: "#fff" };
  it("boxes the radiator in with clearance", () => {
    const c = defaultRadiatorCover(rad);
    expect(c.widthCm).toBe(110);
    expect(c.heightCm).toBe(83);
    expect(c.depthCm).toBe(22);
    expect(featureDepth({ ...rad, cover: c })).toBe(22);
    expect(featureDepth(rad)).toBe(10);
  });
});

describe("new products", () => {
  it("recognises the new types from product names", () => {
    expect(guessCategory("Bosch Series 6 washing machine")).toBe("appliance");
    expect(guessCategory("Ergonomic office chair, mesh back")).toBe("officeChair");
    expect(guessCategory("Kyle dressing table")).toBe("dressingTable");
    expect(guessCategory("Oak writing desk")).toBe("desk");
    expect(guessCategory("Velvet footstool")).toBe("footstool");
    expect(guessCategory("Simplehuman pedal bin 30L")).toBe("bin");
    expect(guessCategory("Coir doormat")).toBe("doormat");
    expect(guessCategory("Boucle cushion")).toBe("cushion");
    expect(guessCategory("Dell 27 inch monitor")).toBe("monitor");
    expect(guessCategory("Hallway storage bench")).toBe("bench");
  });
  it("has at least one generic piece of every new type", () => {
    for (const c of ["desk", "officeChair", "dressingTable", "footstool", "bench", "bin", "doormat", "cushion", "monitor", "laptop", "appliance"] as const) {
      expect(PRESETS.some((p) => p.category === c), c).toBe(true);
      expect(CATEGORY_META[c].label).toBeTruthy();
    }
  });
});

import { analyseLayout as analyse } from "../src/lib/geometry/furniture";
import { dragPlacement } from "../src/lib/geometry/drag";
import { createRoom as mkRoom, DEFAULT_ROOM_INPUT as DRI } from "../src/lib/defaults";
import { PRESETS as P, placementFromPreset as fromPreset } from "../src/lib/furniture/catalog";

describe("accessories", () => {
  it("may overlap furniture and drop onto it", () => {
    const r = mkRoom("p", { ...DRI, name: "Lounge" });
    const sofa = { ...fromPreset(P.find((p) => p.id === "sofa-3")!, r), xCm: 200, zCm: 200 };
    const cushion = { ...fromPreset(P.find((p) => p.category === "cushion")!, r), xCm: 150, zCm: 200 };
    const room = { ...r, furniture: [sofa, cushion] };
    expect(analyse(room).filter((i) => i.kind === "collision")).toEqual([]);
    const moved = dragPlacement(cushion, room, 240, 200, { pxToCm: 1 });
    expect(moved.elevationCm).toBe(sofa.params.seatHeightCm);
    expect(moved.xCm).toBe(240);
  });
});
