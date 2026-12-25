import { describe, expect, it } from "vitest";
import { ARCHITECTURE_CATEGORIES, PRESETS, type FurniturePreset } from "../src/lib/furniture/catalog";
import { cupboardsFor, fitsInside, placeOn, shelfChoices, standingOn } from "../src/lib/furniture/placeOn";
import { WHOLE, canOpen, hasThings, insideShelves, labelFor, storageSpaces, strays, withContents } from "../src/lib/furniture/storage";
import { STUFF, STUFF_BY_KIND, stuffFor } from "../src/lib/furniture/stuff";
import { drawStuff, stuffKit } from "../src/components/viewport/furniture/storage/buildStuff";
import type { FurniturePlacement, Room } from "../src/lib/types";

const piece = (preset: FurniturePreset, over: Partial<FurniturePlacement> = {}): FurniturePlacement => ({ modelKind: "procedural", rotationDeg: 0, elevationCm: 0, xCm: 200, zCm: 200, ...(preset as object), ...over }) as FurniturePlacement;
const pick = (test: (p: FurniturePreset) => boolean) => piece(PRESETS.find(test)!, { id: "store" });
const wardrobe = () => pick((p) => p.category === "wardrobe" && p.params?.wardrobeDoors === "hinged" && !p.params.corner);
const open = (p: FurniturePlacement): FurniturePlacement => ({ ...p, params: { ...p.params, doorsOpen: true } });

describe("what can be kept where", () => {
  it("gives every wardrobe, cabinet, chest, unit and shelf a place for things", () => {
    for (const c of ["wardrobe", "cabinet", "tvUnit", "sideboard", "bedsideTable", "chestOfDrawers", "bookcase", "shelf", "kitchenBase"])
      for (const p of PRESETS.filter((q) => q.category === c && !ARCHITECTURE_CATEGORIES.has(q.category))) {
        const appliance = c === "kitchenBase" && storageSpaces(piece(p)).length === 0;
        if (!appliance) expect(storageSpaces(piece(p)).length, p.name).toBeGreaterThan(0);
      }
  });

  it("gives each part its own key and name, inside the piece", () => {
    for (const preset of PRESETS) {
      const p = piece(preset);
      const spaces = storageSpaces(p);
      expect(new Set(spaces.map((s) => s.key)).size, preset.name).toBe(spaces.length);
      expect(new Set(spaces.map((s) => s.name)).size, `${preset.name}: ${spaces.map((s) => s.name).join(" / ")}`).toBe(spaces.length);
      for (const s of spaces) {
        expect(s.x1, `${preset.name} ${s.name}`).toBeGreaterThan(s.x0);
        expect(s.clear, `${preset.name} ${s.name}`).toBeGreaterThan(0);
        expect(s.y + s.clear, `${preset.name} ${s.name}`).toBeLessThanOrEqual(p.heightCm + 46);
      }
    }
  });

  it("has nothing to put in a sofa, a rug or a table", () => {
    for (const c of ["sofa", "rug", "diningTable", "person"]) for (const p of PRESETS.filter((q) => q.category === c)) expect(storageSpaces(piece(p))).toEqual([]);
  });

  it("shows what is behind doors only when they are open", () => {
    const w = wardrobe();
    expect(canOpen(w)).toBe(true);
    expect(storageSpaces(w).some((s) => s.visible)).toBe(false);
    expect(storageSpaces(open(w)).every((s) => s.kind === "drawer" || s.visible)).toBe(true);
  });
});

describe("contents and labels", () => {
  it("says a label, or else the things", () => {
    const w = wardrobe();
    const key = storageSpaces(w)[0].key;
    const kinds = stuffFor(storageSpaces(w)[0].kind).flatMap((g) => g.items);
    const full = { ...w, params: withContents(w, key, { things: [{ kind: kinds[0].kind }, { kind: kinds[1].kind }] }) };
    expect(hasThings(full)).toBe(true);
    expect(labelFor(full, key).toLowerCase()).toBe(`${kinds[0].label}, ${kinds[1].label}`.toLowerCase());
    const named = { ...full, params: withContents(full, key, { label: "Ours" }) };
    expect(labelFor(named, key)).toBe("Ours");
    expect(named.params.contents![key].things).toHaveLength(2);
  });

  it("leaves no trace when emptied again", () => {
    const w = wardrobe();
    const one = { ...w, params: withContents(w, WHOLE, { label: "Coats" }) };
    expect(withContents(one, WHOLE, { label: "  " })).toEqual(w.params);
  });

  it("keeps what was in a part that has gone, and says so", () => {
    const w = { ...wardrobe() };
    const drawers = { ...w, params: { ...w.params, drawers: 2 } };
    const key = storageSpaces(drawers).find((s) => s.kind === "drawer")!.key;
    const full = { ...drawers, params: withContents(drawers, key, { label: "Socks" }) };
    expect(strays(full)).toEqual([]);
    expect(strays({ ...full, params: { ...full.params, drawers: 0 } })).toEqual([key]);
  });
});

describe("the things", () => {
  it("draws every kind inside the place it is put, large or small", () => {
    for (const s of STUFF)
      for (const place of s.places)
        for (const [w, d, clear] of place === "rail" ? [[90, 50, 150], [30, 45, 90]] : place === "drawer" ? [[70, 38, 14], [30, 30, 9]] : [[80, 45, 35], [24, 22, 18]]) {
          const k = stuffKit(3);
          drawStuff(k, STUFF_BY_KIND[s.kind], { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2, y: 10, clear });
          const parts = k.merged();
          expect(parts.length, `${s.label} in a ${place}`).toBeGreaterThan(0);
          for (const { geometry } of parts) {
            geometry.computeBoundingBox();
            const b = geometry.boundingBox!;
            const at = `${s.label} in a ${place} ${w}x${d}x${clear}`;
            expect(Number.isFinite(b.min.x + b.max.y), at).toBe(true);
            expect(b.min.x, at).toBeGreaterThanOrEqual(-w / 2 - 2.5);
            expect(b.max.x, at).toBeLessThanOrEqual(w / 2 + 2.5);
            if (place !== "rail") expect(b.max.y, at).toBeLessThanOrEqual(10 + clear + 2);
            geometry.dispose();
          }
        }
  });
});

describe("standing a person's own things inside", () => {
  const vase = piece(PRESETS.find((p) => p.id === "vase")!, { id: "vase", xCm: 50, zCm: 50, widthCm: 14, depthCm: 14, heightCm: 20 });

  it("offers cupboards it fits in, and puts it on a shelf there", () => {
    const w = wardrobe();
    const room = { furniture: [w, vase] } as unknown as Room;
    expect(fitsInside(vase, w)).toBe(true);
    expect(cupboardsFor(vase, room).map((o) => o.id)).toEqual(["store"]);
    const put = { ...vase, ...placeOn(vase, w, room, "inside") };
    expect(insideShelves(w).some((s) => Math.abs(w.elevationCm + s.y - put.elevationCm) < 0.2)).toBe(true);
    expect(standingOn(put, { furniture: [w, put] })?.id).toBe("store");
    expect(shelfChoices(put, w)!.options.length).toBeGreaterThan(1);
  });

  it("doesn't offer one that is too big", () => {
    expect(fitsInside({ ...vase, widthCm: 300 }, wardrobe())).toBe(false);
  });
});
