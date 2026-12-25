import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { KITCHEN_RECIPES, buildKitchen } from "../src/components/viewport/furniture/kitchen/buildKitchen";
import { addMenuSections, searchAddMenu } from "../src/lib/furniture/addMenu";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { KITCHEN_DESIGNS, TAP_STYLES, guessAppliance, isWorktopThing, kitchenFit, readCuts, topPieces } from "../src/lib/furniture/kitchenware";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { isSurface, placeOn, sitsOnThings } from "../src/lib/furniture/placeOn";
import { isWallPiece } from "../src/lib/geometry/drag";
import { guessCategory } from "../src/lib/products/retailers";
import type { FurniturePlacement, Room, TapStyle } from "../src/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Kitchen" });
const add = (r: Room, id: string, patch: Partial<FurniturePlacement> = {}) => {
  const p = { ...placementFromPreset(PRESETS.find((x) => x.id === id)!, r), ...patch };
  r.furniture.push(p);
  return p;
};
const area = (cs: Array<{ x0: number; x1: number; z0: number; z1: number }>) => cs.reduce((n, c) => n + (c.x1 - c.x0) * (c.z1 - c.z0), 0);

describe("kitchen appliances in different designs", () => {
  it("has a model for every design, each its own size, with few enough triangles for a phone", () => {
    expect([...KITCHEN_RECIPES].sort()).toEqual(KITCHEN_DESIGNS.map((d) => d.design).sort());
    const wrong: string[] = [];
    for (const d of KITCHEN_DESIGNS)
      for (const set of d.appliance === "sink" ? [true, false] : [false])
        for (const k of [1, 1.25]) {
          const [w, dp, h] = d.size.map((v) => v * k);
          const parts = buildKitchen(d.design, { widthCm: w, depthCm: dp, heightCm: h, color: d.color, params: { tap: d.tap } }, set);
          const box = new THREE.Box3();
          let tris = 0;
          for (const { geometry } of parts) {
            const at = geometry.attributes.position;
            expect(at.array.every(Number.isFinite), d.design).toBe(true);
            geometry.computeBoundingBox();
            box.union(geometry.boundingBox!);
            tris += at.count / 3;
          }
          const s = box.getSize(new THREE.Vector3());
          // a sink's bowl goes below the worktop, and one standing on the floor is raised
          const slack = isWorktopThing(d.appliance) ? 0.12 : 0.06;
          const tall = d.appliance === "sink" ? h : s.y;
          for (const [way, got, want] of [["wide", s.x, w], ["deep", s.z, dp], ["high", tall, h]] as const) if (Math.abs(got - want) > Math.max(1.2, want * slack) && !(d.design === "undermountSink" && way === "deep")) wrong.push(`${d.design} is ${got.toFixed(1)} ${way}, not ${want.toFixed(1)}`);
          if (d.appliance !== "sink" && Math.abs(box.min.y) > 0.6) wrong.push(`${d.design} starts at ${box.min.y.toFixed(1)}`);
          if (tris > 40000) wrong.push(`${d.design} has ${tris} triangles`);
        }
    expect(wrong).toEqual([]);
  });

  it("fits every tap on a sink", () => {
    for (const tap of Object.keys(TAP_STYLES) as TapStyle[]) {
      const parts = buildKitchen("drainerSink", { widthCm: 96, depthCm: 50, heightCm: 32, color: "#cccccc", params: { tap } }, true);
      const box = new THREE.Box3();
      for (const { geometry } of parts) {
        geometry.computeBoundingBox();
        box.union(geometry.boundingBox!);
      }
      expect(Math.abs(box.max.y - 32), tap).toBeLessThan(1.5);
    }
  });

  it("takes chimney hoods up to the ceiling, on the wall or over an island", () => {
    for (const ceilingHeightCm of [230, 270]) {
      const r = { ...room(), ceilingHeightCm };
      const wall = add(r, "appliance-mantelHood");
      expect(wall.elevationCm + wall.heightCm).toBe(ceilingHeightCm);
      expect(isWallPiece(wall)).toBe(true);
      const island = add(r, "appliance-islandHood");
      expect(island.elevationCm + island.heightCm).toBe(ceilingHeightCm);
      expect(isWallPiece(island)).toBe(false);
    }
  });

  it("stands a pan on a range cooker, and a kettle on a worktop", () => {
    const r = room();
    const range = add(r, "appliance-rangeClassic", { xCm: 200, zCm: 31 });
    expect(isSurface(range)).toBe(true);
    const pan = add(r, "decor-fryingPan");
    expect(placeOn(pan, range, r).elevationCm).toBe(92);
    expect(sitsOnThings(add(r, "appliance-domeKettle"))).toBe(true);
  });
});

describe("sinks and cookers set into a worktop", () => {
  const top = (r: Room, rotationDeg = 0) => add(r, "worktop-300", { xCm: 200, zCm: 31, elevationCm: 87, rotationDeg });

  it("cuts a hole for a sink, right through the front for a Belfast one", () => {
    const r = room();
    const t = top(r);
    const sink = add(r, "appliance-undermountSink", { xCm: 150, zCm: 31, elevationCm: 91 });
    expect(readCuts(kitchenFit(t, r.furniture))).toEqual([{ x0: -77.5, x1: -22.5, z0: -13, z1: 23.5 }]);
    expect(kitchenFit(sink, r.furniture)).toBe("in");
    const belfast = add(r, "appliance-belfastSink", { xCm: 260, zCm: 31, elevationCm: 91 });
    expect(readCuts(kitchenFit(t, r.furniture))[1]).toEqual({ x0: 30, x1: 90, z0: -20, z1: 31 });
    expect(kitchenFit(belfast, r.furniture)).toBe("in");
  });

  it("finds the same hole whichever way the worktop runs", () => {
    for (const deg of [90, 180, 270]) {
      const r = room();
      const t = top(r, deg);
      const a = (deg * Math.PI) / 180;
      // 50 cm to the left along the worktop, turned with it
      add(r, "appliance-undermountSink", { xCm: 200 - 50 * Math.cos(a), zCm: 31 - 50 * Math.sin(a), elevationCm: 91, rotationDeg: deg });
      expect(readCuts(kitchenFit(t, r.furniture)), `${deg}`).toEqual([{ x0: -77.5, x1: -22.5, z0: -13, z1: 23.5 }]);
    }
  });

  it("leaves the worktop whole when the sink is on the floor or turned at an angle, and for a kettle", () => {
    const r = room();
    const t = top(r);
    const floor = add(r, "appliance-roundSink", { xCm: 150, zCm: 31, elevationCm: 0 });
    add(r, "appliance-roundSink", { xCm: 200, zCm: 31, elevationCm: 91, rotationDeg: 20 });
    add(r, "appliance-domeKettle", { xCm: 260, zCm: 31, elevationCm: 91 });
    expect(kitchenFit(t, r.furniture)).toBe("");
    expect(kitchenFit(floor, r.furniture)).toBe("");
  });

  it("makes way for a cooker, and works in an island", () => {
    const r = room();
    const t = top(r);
    add(r, "appliance-cookerSlim", { xCm: 200, zCm: 30 });
    expect(readCuts(kitchenFit(t, r.furniture))).toEqual([{ x0: -30, x1: 30, z0: -31, z1: 29 }]);
    const island = add(r, "household-islandShaker", { xCm: 200, zCm: 220 });
    add(r, "appliance-undermountSink", { xCm: 200, zCm: 230, elevationCm: 91 });
    expect(readCuts(kitchenFit(island, r.furniture))).toHaveLength(1);
  });

  it("fills exactly what is left of the top", () => {
    const whole = { x0: -150, x1: 150, z0: -31, z1: 31 };
    const cuts = [{ x0: -77, x1: -22, z0: -13, z1: 23 }, { x0: 30, x1: 90, z0: -20, z1: 31 }];
    expect(area(topPieces(whole, cuts))).toBeCloseTo(area([whole]) - area(cuts));
    expect(topPieces(whole, [])).toEqual([whole]);
  });
});

describe("finding kitchen things", () => {
  const inside = addMenuSections(false);
  const names = (q: string) => searchAddMenu(inside, q).hits.flatMap((h) => h.items.map((p) => p.name));

  it("finds them by name and by heading in the Add menu", () => {
    expect(names("belfast")).toContain("Belfast sink");
    expect(names("range cooker")).toContain("Traditional range cooker (110 cm)");
    expect(names("cooker hoods")).toContain("Chimney cooker hood (60 cm)");
    expect(names("island")).toContain("Waterfall kitchen island");
    expect(names("splashback")).toHaveLength(names("splashbacks").length);
  });

  it("gives an imported appliance its own model", () => {
    const look = (n: string) => [guessCategory(n), guessAppliance(n)?.appliance, guessAppliance(n)?.kitchenDesign];
    expect(look("Bosch Series 6 washing machine")).toEqual(["appliance", "washer", undefined]);
    expect(look("Butler sink 600mm")).toEqual(["appliance", "sink", "belfastSink"]);
    expect(look("Smeg 50's style kettle")).toEqual(["appliance", "kettle", undefined]);
    expect(look("Rangemaster 110cm dual fuel range cooker")).toEqual(["appliance", "cooker", "rangeClassic"]);
    expect(look("Nespresso Vertuo pod coffee machine")).toEqual(["appliance", "coffeeMachine", "podMachine"]);
    expect(look("Angled 80cm cooker hood")).toEqual(["appliance", "extractor", "angledHood"]);
  });
});
