import { describe, expect, it } from "vitest";
import { ARCHITECTURE_CATEGORIES, PRESETS, type FurniturePreset } from "../src/lib/furniture/catalog";
import { cupboardsFor, fitsInside, placeOn, shelfChoices, standingOn } from "../src/lib/furniture/placeOn";
import { WHOLE, canOpen, hasThings, insideShelves, isOnTop, labelFor, storageSpaces, strays, withContents } from "../src/lib/furniture/storage";
import { STUFF, STUFF_BY_KIND, stuffFor } from "../src/lib/furniture/stuff";
import { fillChoices, filledWith } from "../src/lib/furniture/autofill";
import { hiddenOnTop, piecesOn, standOn, techFor, thingsFor } from "../src/lib/furniture/onTop";
import { standingAnywhere } from "../src/lib/geometry/shelves";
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
    expect(storageSpaces(w).some((s) => s.visible && !isOnTop(s.key))).toBe(false);
    expect(storageSpaces(open(w)).every((s) => s.kind === "drawer" || s.visible)).toBe(true);
  });
});

describe("contents and labels", () => {
  it("says a label, or else the things", () => {
    const w = wardrobe();
    const first = storageSpaces(w).find((s) => !isOnTop(s.key))!;
    const key = first.key;
    const kinds = stuffFor(first.kind).flatMap((g) => g.items);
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

describe("on top", () => {
  const top = (p: FurniturePlacement) => storageSpaces(p).find((s) => isOnTop(s.key))!;
  const boxes = (p: FurniturePlacement) => ({ ...p, params: withContents(p, top(p).key, { things: [{ kind: "storageBoxes" }] }) });

  it("gives closed storage a top to put things on, at its full height", () => {
    for (const c of ["wardrobe", "chestOfDrawers", "sideboard", "bedsideTable", "tvUnit", "kitchenWall", "kitchenTall", "cabinet"])
      for (const p of PRESETS.filter((q) => q.category === c)) {
        if (p.params?.wardrobeDoors === "open" || p.params?.cabinet === "arched" || !storageSpaces(piece(p)).length) continue;
        expect(top(piece(p)), p.name).toMatchObject({ y: p.heightCm, visible: true, drawn: true });
      }
  });

  it("isn't a shelf inside, and leaves the example clothes where they are", () => {
    const w = wardrobe();
    expect(insideShelves(w).some((s) => isOnTop(s.key))).toBe(false);
    expect(hasThings(boxes(w))).toBe(false);
  });

  it("has a top over each side of a corner wardrobe", () => {
    const tops = storageSpaces(pick((p) => p.category === "wardrobe" && !!p.params?.corner)).filter((s) => isOnTop(s.key));
    expect(tops.map((s) => s.name)).toEqual(["Back, on top", "Side, on top"]);
  });

  it("puts the person's own pieces there, and notices them", () => {
    const vase = piece(PRESETS.find((p) => p.id === "vase")!, { id: "vase", name: "Vase", xCm: 50, zCm: 50 });
    for (const f of [pick((p) => p.category === "chestOfDrawers"), wardrobe(), pick((p) => p.id === "bookcase-lit")]) {
      const s = storageSpaces(f).find((x) => /on top$/i.test(x.name));
      if (!s) continue;
      const room = { furniture: [f, vase], ceilingHeightCm: 260 } as unknown as Room;
      expect(thingsFor(f, s, room).map((o) => o.id), f.name).toEqual(["vase"]);
      const put = { ...vase, ...standOn(vase, f, s, room) };
      expect(put.elevationCm).toBeCloseTo(f.heightCm, 0);
      expect(piecesOn(f, s, { furniture: [f, put] }).map((o) => o.id)).toEqual(["vase"]);
      expect(Object.keys(JSON.parse(standingAnywhere(f, [put])))).toEqual([s.key]);
    }
  });

  it("says when things there can't be seen", () => {
    const c = pick((p) => p.category === "chestOfDrawers");
    const wide = piece(PRESETS.find((p) => p.id === "vase")!, { id: "tv", xCm: c.xCm, zCm: c.zCm, widthCm: c.widthCm, elevationCm: c.heightCm });
    expect(hiddenOnTop(c, top(c), { furniture: [c], ceilingHeightCm: 240 })).toBe(null);
    expect(hiddenOnTop(c, top(c), { furniture: [c, wide], ceilingHeightCm: 240 })).toBe("full");
    expect(hiddenOnTop(c, top(c), { furniture: [c], ceilingHeightCm: c.heightCm + 5 })).toBe("ceiling");
  });

  it("is filled too, but opens the doors to show what went inside, and leaves a TV unit's top for the TV", () => {
    const c = pick((p) => p.id === "cabinet-tall");
    const theme = fillChoices({ name: "Lounge", furniture: [] }, c).best[0];
    const full = filledWith({ ...c, params: { ...c.params, doorStyle: "shaker" } }, [], theme, 2);
    expect(full.doorsOpen).toBe(true);
    const tv = pick((p) => p.category === "tvUnit");
    expect(Object.keys(filledWith(tv, [], theme, 2).contents ?? {}).some(isOnTop)).toBe(false);
  });
});

describe("tech on shelves and storage", () => {
  const room = (...furniture: FurniturePlacement[]) => ({ furniture, lengthCm: 500, widthCm: 400, ceilingHeightCm: 260 }) as unknown as Room;
  const offered = (f: FurniturePlacement, key: string) => techFor(f, storageSpaces(f).find((s) => s.key === key)!, room(f)).flatMap((g) => g.items);
  const topOf = (f: FurniturePlacement) => storageSpaces(f).find((s) => /on top$/i.test(s.name))!;

  it("offers every kind of tech on top, and it stays there", () => {
    const ids = ["cabinet-tall", "fridge-freezer", "cabinet-wall-long", ...["sideboard", "chestOfDrawers", "tvUnit"].map((c) => PRESETS.find((p) => p.category === c)!.id), ...PRESETS.filter((p) => p.category === "bookcase" && p.heightCm < 160).map((p) => p.id)];
    expect(ids.length).toBeGreaterThan(6);
    for (const id of ids) {
      const preset = PRESETS.find((p) => p.id === id)!;
      const f = piece(preset, { id: "store", elevationCm: id.includes("wall") ? 60 : 0 });
      const s = topOf(f);
      if (!s) continue;
      const items = offered(f, s.key);
      for (const want of ["laptop", "decor-speaker", "decor-gamesConsole", "decor-smartSpeaker", "decor-router"]) expect(items.map((n) => n.id), `${id}: ${want}`).toContain(want);
      for (const n of items) expect(standingOn(n.item, { furniture: [f, n.item] })?.id, `${id}: ${n.label}`).toBe("store");
    }
  });

  it("offers a TV of a size that fits, and on a shelf only what fits under the next one", () => {
    const f = pick((p) => p.category === "sideboard");
    const tv = offered(f, topOf(f).key).find((n) => n.id === "tv")!;
    expect(tv.item.widthCm).toBeLessThanOrEqual(f.widthCm + 10);
    const b = pick((p) => p.category === "bookcase");
    for (const s of storageSpaces(b).filter((x) => x.drawn && !/on top$/i.test(x.name))) for (const n of offered(b, s.key)) expect(n.item.heightCm, `${s.name}: ${n.label}`).toBeLessThanOrEqual(s.clear + 0.5);
  });

  it("goes beside what stands there, on either side of a corner wardrobe too, whichever way it is turned", () => {
    for (const rotationDeg of [0, 90, 215]) {
      const w = { ...pick((p) => p.category === "wardrobe" && !!p.params?.corner), rotationDeg };
      for (const s of storageSpaces(w).filter((x) => isOnTop(x.key))) {
        const first = offered(w, s.key).find((n) => n.id === "decor-speaker")!.item;
        const two = techFor(w, s, room(w, first)).flatMap((g) => g.items).find((n) => n.id === "decor-smartSpeaker")!.item;
        expect(piecesOn(w, s, room(w, first, two))).toHaveLength(2);
        expect(Math.hypot(first.xCm - two.xCm, first.zCm - two.zCm)).toBeGreaterThan(13);
      }
    }
  });
});
