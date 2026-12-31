import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildLittleBox } from "../src/components/viewport/furniture/littleBoxes/buildLittleBox";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { addMenuSections, searchAddMenu, sectionItems } from "../src/lib/furniture/addMenu";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { DECOR, DECOR_BY_KIND, guessDecor } from "../src/lib/furniture/decor";
import { VALET_KINDS, guessDressing } from "../src/lib/furniture/dressing";
import { LITTLE_BOXES, hasHingedLid, swapBox } from "../src/lib/furniture/littleBoxes";
import { isSurface, placeOn, sitsOnThings, standingOn } from "../src/lib/furniture/placeOn";
import { storageSpaces } from "../src/lib/furniture/storage";
import { moveResting } from "../src/lib/geometry/rest";
import { guessCategory } from "../src/lib/products/retailers";
import type { FurniturePlacement, Room } from "../src/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Bedroom" });
const add = (r: Room, id: string, patch: Partial<FurniturePlacement> = {}) => {
  const p = { ...placementFromPreset(PRESETS.find((x) => x.id === id)!, r), ...patch };
  r.furniture.push(p);
  return p;
};

describe("little boxes", () => {
  it("builds each at the size it says, whole, and light enough for a phone, open and shut", () => {
    const wrong: string[] = [];
    for (const kind of LITTLE_BOXES)
      for (const open of [false, true]) {
        const { widthCm: w, depthCm: d, heightCm: h } = DECOR_BY_KIND[kind];
        const parts = buildLittleBox(kind, { w, d, h, open });
        const box = new THREE.Box3();
        let triangles = 0;
        for (const { geometry: g } of parts) {
          expect(g.attributes.position.array.every(Number.isFinite), kind).toBe(true);
          g.computeBoundingBox();
          box.union(g.boundingBox!);
          triangles += g.attributes.position.count / 3;
        }
        const s = box.getSize(new THREE.Vector3());
        if (!open) for (const [got, want] of [[s.x, w], [s.y, h], [s.z, d]]) if (Math.abs(got / want - 1) > 0.1) wrong.push(`${kind} is ${got.toFixed(1)}, not ${want}`);
        if (triangles > 25000) wrong.push(`${kind} has ${triangles} triangles`);
        const hinged = hasHingedLid({ category: "decoration", params: { decor: kind } });
        if (open) expect(s.y > h * 1.1, `${kind} opens`).toBe(hinged);
      }
    expect(wrong).toEqual([]);
  });

  it("has them all under one heading, and finds them by searching", () => {
    expect(DECOR.filter((d) => d.group === "boxes").map((d) => d.kind)).toEqual([...LITTLE_BOXES]);
    const inside = addMenuSections(false);
    const group = inside.find((s) => s.id === "home-items")!.groups.find((g) => /little boxes/i.test(g.title))!;
    expect(group.items).toHaveLength(LITTLE_BOXES.length);
    const names = (q: string) => searchAddMenu(inside, q).hits.flatMap((h) => h.items.map((p) => p.name));
    expect(names("little boxes")).toContain("Wooden trinket box");
    expect(names("valet tables")).toEqual(expect.arrayContaining(["Round valet table", "Valet table with a drawer"]));
    expect(sectionItems(inside.find((s) => s.id === "bedroom")!).map((p) => p.id)).toContain("dressing-valetTable");
  });

  it("changes one for another, keeping a name and colours of the person's own", () => {
    const [from, to] = [DECOR_BY_KIND.trinketBox, { ...DECOR_BY_KIND.marbleBox, kind: "marbleBox" as const }];
    expect(swapBox({ ...from }, from, to)).toMatchObject({ params: { decor: "marbleBox", lidOpen: undefined }, rest: { widthCm: 16, name: to.name, color: to.color, finish: { main: "marble" } } });
    const own = swapBox({ ...from, name: "Nan's box", color: "#123456" }, from, to).rest;
    expect(own).not.toHaveProperty("name");
    expect(own).not.toHaveProperty("color");
  });

  it("can be labelled with what is in them", () => {
    const r = room();
    expect(storageSpaces(add(r, "decor-trinketBox")).map((s) => s.name)).toEqual(["Inside"]);
    expect(storageSpaces(add(r, "decor-tissueBox"))).toEqual([]);
    expect(storageSpaces(add(r, "dressing-valetChest"))).toHaveLength(4);
  });
});

describe("valet tables", () => {
  it("hold boxes in the tray, inside its rim and below the hanger, and carry them along", () => {
    for (const kind of VALET_KINDS) {
      const r = room();
      const table = add(r, `dressing-${kind}`, { xCm: 200, zCm: 200 });
      const box = add(r, "decor-ringBox", { xCm: 60, zCm: 60 });
      expect(isSurface(table) && sitsOnThings(box)).toBe(true);
      Object.assign(box, placeOn(box, table, r));
      expect(standingOn(box, r)?.id, kind).toBe(table.id);
      const drop = table.heightCm - box.elevationCm;
      if (kind === "valetTableHanger") expect(box.elevationCm).toBeCloseTo(67.3, 1);
      else expect(drop > 1 && drop < 3, `${kind} ${drop}`).toBe(true);
      expect(moveResting(r.furniture, table.id, { xCm: 240 }).find((o) => o.id === box.id)!.xCm).toBeCloseTo(box.xCm + 40, 0);
    }
  });

  it("are recognised by name when imported", () => {
    expect(guessCategory("Walnut valet table")).toBe("dressingRoom");
    expect(guessDressing("Walnut valet table")).toBe("valetTable");
    expect(guessDressing("Oak valet stand")).toBe("valetStand");
    expect(guessCategory("Leather valet tray")).toBe("decoration");
    expect(guessDecor("Leather valet tray")).toBe("valetTray");
    expect(guessDecor("Personalised trinket box")).toBe("trinketBox");
  });
});
