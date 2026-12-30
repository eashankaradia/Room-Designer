import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/viewport/garden/gardenMaterials", () => ({ leafMaterial: () => new THREE.MeshBasicMaterial(), matFor: () => new THREE.MeshBasicMaterial() }));

import { buildItem } from "@/components/viewport/garden/buildItem";
import { placementFromPreset } from "@/lib/furniture/catalog";
import { GARDEN_ITEMS, gardenPresets } from "@/lib/garden/items";
import { GARDEN_OPTIONS, gardenLook, isUsual, lookPatch, optionsFor, type LookValue } from "@/lib/garden/options";
import { growthFactor, seasonLook, sizeAt } from "@/lib/garden/seasons";
import type { FurniturePlacement, GardenKind, Season } from "@/lib/types";

const garden = { lengthCm: 1000, widthCm: 1000, ceilingHeightCm: 240, furniture: [] };
const presets = gardenPresets();
const placed = (kind: string, look?: Record<string, LookValue>): FurniturePlacement => {
  const p = placementFromPreset(presets.find((q) => q.params.garden === kind)!, garden);
  return { ...p, id: "one", params: { ...p.params, ...(look ? { look } : {}) } };
};
const measure = (p: FurniturePlacement, season?: Season) => {
  const box = new THREE.Box3();
  let triangles = 0;
  for (const { geometry } of buildItem(p, season)) {
    const pos = geometry.attributes.position.array;
    for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) throw new Error("a corner that is nowhere");
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
    triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
  }
  return { box, triangles };
};

describe("what can be chosen about garden items", () => {
  it("each choice can be drawn, stays in its space, and is light enough for a phone", () => {
    for (const kind of Object.keys(GARDEN_OPTIONS) as GardenKind[]) {
      for (const o of optionsFor(placed(kind))) {
        const values: LookValue[] = o.type === "choice" ? o.choices.map(([id]) => id) : o.type === "size" ? [o.min, o.max] : o.type === "switch" ? [true, false] : ["#112233"];
        for (const value of values) {
          // choices that only matter with another one are tried with it
          const base = Object.fromEntries(optionsFor(placed(kind)).flatMap((q) => (q.type === "choice" ? [[q.id, q.choices.map(([id]) => id)]] : [])));
          const withs = o.when ? ((base.roof ?? base.layout ?? []) as string[]).map((r) => ({ [base.roof ? "roof" : "layout"]: r })).filter((l) => o.when!(l)) : [{}];
          for (const extra of withs) {
            const p = placed(kind, { ...extra, [o.id]: value });
            const { box, triangles } = measure(p);
            const what = `${kind} ${o.id}=${value} ${JSON.stringify(extra)}`;
            const slack = kind === "pergola" ? 30 : value === "green" ? 14 : 7;
            expect(Math.max(-box.min.x, box.max.x), `${what} width`).toBeLessThan(p.widthCm / 2 + slack);
            expect(Math.max(-box.min.z, box.max.z), `${what} depth`).toBeLessThan(p.depthCm / 2 + slack);
            expect(box.max.y, `${what} height`).toBeLessThan(p.heightCm + (kind === "pergola" ? 30 : value === "green" ? 18 : 12));
            expect(box.max.y, `${what} height`).toBeGreaterThan(p.heightCm - 5);
            expect(box.min.y, `${what} foot`).toBeGreaterThan(-8);
            expect(triangles, `${what} triangles`).toBeLessThan(32000);
          }
        }
      }
    }
  });

  it("really changes the model", () => {
    const shape = (p: FurniturePlacement) => {
      const { box, triangles } = measure(p);
      return JSON.stringify([box, triangles, buildItem(p).reduce((n, { geometry }) => { const a = geometry.attributes.position.array; for (let i = 0; i < a.length; i += 3) n += Math.abs(a[i] * 3 + a[i + 1] * 5 + a[i + 2] * 7); return n; }, 0).toFixed(2), buildItem(p).length]);
    };
    for (const kind of ["pergola", "shed", "summerHouse", "outdoorSofa", "gazebo", "outdoorKitchen", "logStore"] as const)
      for (const o of optionsFor(placed(kind))) {
        if (o.when || o.type === "color" || ["frame", "body"].includes(o.id)) continue;
        const v: LookValue = o.type === "choice" ? o.choices[1][0] : o.type === "size" ? o.max : !o.usual;
        expect(shape(placed(kind, { [o.id]: v })), `${kind} ${o.id}`).not.toBe(shape(placed(kind)));
      }
  });

  it("draws an item as usual when nothing is chosen, or something unknown is", () => {
    const p = placed("pergola", { roof: "thatch", post: "wide", gone: true });
    expect(gardenLook(p)).toEqual(gardenLook(placed("pergola")));
    expect(isUsual(p, ["roof", "post"])).toBe(true);
    expect(isUsual(placed("pergola", { roof: "glass" }), ["roof"])).toBe(false);
  });

  it("brings a new material in a colour of its own, unless one was picked, and a sofa at a depth it can be", () => {
    const pergola = placed("pergola");
    expect(lookPatch(pergola, "frame", "metal")).toMatchObject({ color: "#3d4245", params: { look: { frame: "metal" } } });
    expect(lookPatch({ ...pergola, color: "#ff0000" }, "frame", "metal").color).toBeUndefined();
    expect(lookPatch({ ...pergola, color: "#3d4245" }, "frame", "timber").color).toBe(pergola.color);
    const sofa = placed("outdoorSofa");
    expect(lookPatch(sofa, "layout", "straight").depthCm).toBeLessThan(100);
    expect(lookPatch({ ...sofa, depthCm: 82 }, "layout", "left").depthCm).toBe(sofa.depthCm);
  });

  it("stands any plant in the ground in a pot, keeping its size", () => {
    for (const kind of ["oliveTree", "lavender", "fern", "acer"]) {
      const p = placed(kind, { potted: true });
      const { box } = measure(p);
      expect(Math.abs(box.max.y - p.heightCm), kind).toBeLessThan(2);
      expect(box.min.y, kind).toBeGreaterThan(-1);
    }
  });
});

describe("plants through the year", () => {
  const plants = GARDEN_ITEMS.filter((i) => i.heading);
  const colours = (p: FurniturePlacement, season?: Season) => seasonLook(p, season ?? "summer");

  it("draws every plant in every season", () => {
    for (const { kind } of plants)
      for (const season of ["winter", "spring", "summer", "autumn"] as const) {
        const p = placed(kind);
        const { box } = measure(p, season);
        expect(box.isEmpty(), `${kind} in ${season}`).toBe(false);
        expect(box.max.y, `${kind} in ${season}`).toBeLessThan(p.heightCm * 1.06 + 1);
      }
  }, 60000);

  it("turns and drops leaves, but not an evergreen's", () => {
    expect(colours(placed("oak"), "winter")!.leaf("#5c7a3a")).toBeNull();
    expect(colours(placed("oak"), "autumn")!.leaf("#5c7a3a")).not.toBe("#5c7a3a");
    expect(colours(placed("oak"), "summer")!.leaf("#5c7a3a")).toBe("#5c7a3a");
    for (const p of plants.filter((i) => i.heading === "evergreen")) expect(colours(placed(p.kind), "winter")!.leaf("#335533"), p.name).not.toBeNull();
  });

  it("has flowers only when they are out", () => {
    expect(colours(placed("tulips"), "spring")).toMatchObject({ bloom: true });
    expect(colours(placed("tulips"), "summer")).toMatchObject({ bloom: false, down: true });
    expect(colours(placed("cherryBlossom"), "summer")!.blossomAs).toBeTruthy();
    expect(colours(placed("cherryBlossom"), "winter")!.blossomAs).toBeNull();
    expect(seasonLook(placed("shed"), "winter")).toBeNull();
  });

  it("knows how big a plant starts and ends", () => {
    const oak = placed("oak");
    expect(sizeAt(oak, "young").heightCm).toBeLessThan(sizeAt(oak, "grown").heightCm);
    expect(sizeAt(oak, "mature").heightCm).toBeGreaterThan(sizeAt(oak, "grown").heightCm);
    expect(growthFactor(placed("shed"), "mature")).toBe(1);
  });
});
