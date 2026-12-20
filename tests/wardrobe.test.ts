import { describe, expect, it } from "vitest";
import { wardrobeLayout, wardrobePresets, runToPiece } from "../src/lib/furniture/wardrobe";
import { footprintParts } from "../src/lib/geometry/furniture";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { mirrorHand } from "../src/lib/furniture/flip";
import type { FurniturePlacement } from "../src/lib/types";

const piece = (params: FurniturePlacement["params"], w = 100, d = 60, h = 200): FurniturePlacement => ({
  id: "w",
  name: "Wardrobe",
  category: "wardrobe",
  modelKind: "procedural",
  xCm: 200,
  zCm: 200,
  elevationCm: 0,
  rotationDeg: 0,
  widthCm: w,
  depthCm: d,
  heightCm: h,
  color: "#fff",
  accentColor: "#000",
  params,
});

describe("wardrobe layout", () => {
  it("pairs hinged doors so they meet in the middle, a spare door on its own", () => {
    const two = wardrobeLayout(piece({ wardrobeDoors: "hinged", sections: 2 })).runs[0].doors;
    expect(two.map((d) => d.hinge)).toEqual(["left", "right"]);
    const three = wardrobeLayout(piece({ sections: 3 }, 150)).runs[0].doors;
    expect(three.map((d) => d.hinge)).toEqual(["left", "right", "right"]);
    expect(three[2].x1).toBeCloseTo(75);
  });

  it("an older wardrobe with no type is a hinged one", () => {
    const lay = wardrobeLayout(piece({ fronts: "doors", sections: 2, legs: "plinth" }));
    expect(lay.doors).toBe("hinged");
    expect(lay.runs[0].doors).toHaveLength(2);
  });

  it("sliding doors overlap on two tracks, and open by sliding the first behind the next", () => {
    const lay = wardrobeLayout(piece({ wardrobeDoors: "sliding", sections: 2, doorsOpen: true }, 180, 65, 220));
    const [a, b] = lay.runs[0].doors;
    expect(a.track).not.toBe(b.track);
    expect(a.x1).toBeGreaterThan(b.x0);
    expect(a.x0 + a.slideBy).toBeCloseTo(b.x0);
    expect(b.slideBy).toBe(0);
  });

  it("marks chosen doors as mirrors", () => {
    const doors = wardrobeLayout(piece({ sections: 3, mirrorDoors: [1] }, 150)).runs[0].doors;
    expect(doors.map((d) => d.style)).toEqual(["flat", "mirror", "flat"]);
    const all = wardrobeLayout(piece({ sections: 2, doorStyle: "mirror" })).runs[0].doors;
    expect(all.every((d) => d.style === "mirror")).toBe(true);
  });

  it("puts drawers under hinged doors", () => {
    const lay = wardrobeLayout(piece({ sections: 2, drawers: 2 }));
    expect(lay.drawerCount).toBe(2);
    expect(lay.doorY0).toBeCloseTo(lay.baseH + 2 * lay.drawerH);
  });
});

describe("corner wardrobe", () => {
  const corner = (side: "left" | "right") => piece({ wardrobeDoors: "hinged", corner: side, armDepthCm: 60 }, 200, 180, 220);

  it("covers an L of floor, leaving the inside of the L free", () => {
    const p = corner("right");
    const parts = footprintParts(p);
    expect(parts).toHaveLength(2);
    // the inside corner of the L (front left) is free floor
    const inside = { x: p.xCm - 60, z: p.zCm + 60 };
    const inAny = parts.some((poly) => {
      const xs = poly.map((v) => v.x);
      const zs = poly.map((v) => v.z);
      return inside.x > Math.min(...xs) && inside.x < Math.max(...xs) && inside.z > Math.min(...zs) && inside.z < Math.max(...zs);
    });
    expect(inAny).toBe(false);
  });

  it("the return faces into the L, and the doors either side of the corner hinge away from it", () => {
    const lay = wardrobeLayout(corner("right"));
    const [back, side] = lay.runs;
    // back run's doors stop where the return starts
    expect(back.doorX1).toBeCloseTo(100 - 60);
    expect(back.doors.at(-1)!.hinge).toBe("left");
    // the return's front points to -X (into the L)
    const front = runToPiece({ ...side, cx: 0, cz: 0 }, 0, 1);
    expect(front.x).toBeCloseTo(-1);
    expect(front.z).toBeCloseTo(0);
    // its first door is at the back, by the corner, and hinges away from it
    const first = runToPiece(side, side.doors[0].x0, 0);
    expect(first.z).toBeLessThan(0);
    expect(side.doors[0].hinge).toBe("right");
    // doors are numbered on from the back run
    expect(side.doors[0].index).toBe(back.doors.length);
  });

  it("a left corner is the mirror image, and Flip swaps it", () => {
    const lay = wardrobeLayout(corner("left"));
    expect(lay.parts[1].x0).toBeCloseTo(-100);
    expect(lay.runs[0].doors[0].hinge).toBe("right");
    expect(mirrorHand(corner("left")).params?.corner).toBe("right");
  });
});

describe("wardrobe presets", () => {
  it("offers corner, sliding, mirror and open rail wardrobes, all placeable", () => {
    const list = wardrobePresets();
    expect(list.some((p) => p.params.corner === "right")).toBe(true);
    expect(list.some((p) => p.params.wardrobeDoors === "sliding" && p.params.doorStyle === "mirror")).toBe(true);
    expect(list.some((p) => p.params.wardrobeDoors === "open")).toBe(true);
    for (const pre of PRESETS.filter((p) => p.category === "wardrobe")) {
      const placed = placementFromPreset(pre, { lengthCm: 500, widthCm: 400, ceilingHeightCm: 250, furniture: [] });
      expect(wardrobeLayout(placed).runs.length).toBeGreaterThan(0);
    }
  });
});
