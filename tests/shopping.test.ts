import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { emptyDraft, placementFromProduct, productFromDraft } from "../src/lib/products/library";
import * as D from "../src/lib/designs";
import { beforeBought, byShop, markBought, shoppingList, shoppingTotal, unmarkBought } from "../src/lib/shopping";
import type { FurniturePlacement, Product, Room } from "../src/lib/types";

const blank = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Living room" });
const generic = (id: string, r: Room) => placementFromPreset(PRESETS.find((p) => p.id === id)!, r);
const product = (name: string, over: Partial<Product> = {}): Product =>
  productFromDraft({ ...emptyDraft("diningChair"), name, retailer: "IKEA", widthCm: 45, depthCm: 50, heightCm: 80, price: { amount: 40, currency: "GBP" }, ...over });

/** A starter with an owned sofa, and a design open on top of it with more pieces. */
function setup(extra: (r: Room) => FurniturePlacement[]) {
  let r = blank();
  const sofa = { ...generic("sofa-3", r), owned: true };
  r = D.addDesign({ ...r, furniture: [sofa] }, "Ideas", "starter").room;
  r = { ...r, furniture: [...r.furniture, ...extra(r)] };
  return { r, sofa, id: r.activeDesignId };
}
const starterOf = (r: Room) => (D.onStarter(r) ? r.furniture : D.baseDesign(r).furniture);

describe("shopping list", () => {
  it("lists what isn't owned, counting repeats and leaving out people and stairs", () => {
    const chair = product("Chair");
    const { r, id } = setup((r) => [placementFromProduct(chair, r), placementFromProduct(chair, r), generic("tv-unit", r), { ...generic("armchair", r), category: "person" }, { ...generic("armchair", r), category: "staircase" }]);
    const lines = shoppingList(r, id, [chair]);
    expect(lines.map((l) => [l.name, l.ids.length])).toEqual([["Chair", 2], ["TV unit", 1]]);
    expect(shoppingTotal(lines)).toEqual({ totals: [{ currency: "GBP", amount: 80 }], priced: 2, unpriced: 1 });
    expect(byShop(lines).shops.map((s) => s.shop)).toEqual(["IKEA"]);
    expect(byShop(lines).generic).toHaveLength(1);
  });

  it("never adds different currencies together", () => {
    const a = product("A");
    const b = product("B", { price: { amount: 10, currency: "EUR" } });
    const { r, id } = setup((r) => [placementFromProduct(a, r), placementFromProduct(b, r)]);
    expect(shoppingTotal(shoppingList(r, id, [a, b])).totals).toEqual([{ currency: "GBP", amount: 40 }, { currency: "EUR", amount: 10 }]);
  });

  it("leaves out products marked as owned, and pieces a copied design shares with the starter", () => {
    const mine = product("Mine", { owned: true });
    const { r, id } = setup((r) => [placementFromProduct(mine, r)]);
    expect(shoppingList(r, id, [mine])).toEqual([]);
    // the same piece, bought in the starter after the copy was made
    let c = blank();
    c = { ...c, furniture: [generic("armchair", c)] };
    c = D.addDesign(c, "Copy", "current").room;
    expect(shoppingList(c, c.activeDesignId, [])).toHaveLength(1);
    c = D.markStarterOwned(c);
    expect(shoppingList(c, c.activeDesignId, [])).toEqual([]);
  });

  it("lists a new piece tried in the place of one you own", () => {
    const { r, sofa, id } = setup(() => []);
    const next = product("New sofa", { category: "sofa", widthCm: 220, price: { amount: 900, currency: "GBP" } });
    const { id: _id, ...option } = D.optionOf(placementFromProduct(next, r));
    void _id;
    const swapped = { ...r, furniture: r.furniture.map((f) => (f.id === sofa.id ? D.addOption(f, option) : f)) };
    expect(shoppingList(swapped, id, [next]).map((l) => l.name)).toEqual(["New sofa"]);

    const before = beforeBought(swapped, id, [sofa.id]);
    const done = markBought(swapped, id, [sofa.id]);
    expect(shoppingList(done, id, [next])).toEqual([]);
    const s = starterOf(done)[0];
    expect(s.name).toBe("New sofa");
    expect(s.options?.map((o) => o.name)).toEqual([sofa.name, "New sofa"]); // the old one isn't lost
    expect(starterOf(unmarkBought(done, id, before))).toEqual(starterOf(swapped));
  });

  it("still counts an owned generic piece as owned after renaming or resizing it", () => {
    const { r, id } = setup(() => []);
    const edit = (patch: Partial<FurniturePlacement>) => ({ ...r, furniture: r.furniture.map((f) => ({ ...f, ...patch })) });
    expect(shoppingList(edit({ name: "Grey sofa" }), id, [])).toEqual([]);
    expect(shoppingList(edit({ widthCm: 230 }), id, [])).toEqual([]);
  });

  it("ticking puts pieces in the starter and unticking takes them out again, whichever design is open", () => {
    const chair = product("Chair");
    const { r, id, sofa } = setup((r) => [placementFromProduct(chair, r), placementFromProduct(chair, r)]);
    for (const room of [r, D.switchDesign(r, D.baseDesign(r).id)]) {
      const ids = shoppingList(room, id, [chair])[0].ids;
      const before = beforeBought(room, id, ids);
      const done = markBought(room, id, ids);
      expect(shoppingList(done, id, [chair])).toEqual([]);
      expect(starterOf(done).map((f) => f.id)).toEqual([sofa.id, ...ids]);
      expect(starterOf(done).every((f) => f.owned)).toBe(true);
      const back = unmarkBought(done, id, before);
      expect(starterOf(back)).toEqual(starterOf(room));
      expect(shoppingList(back, id, [chair])[0].ids).toEqual(ids);
    }
  });
});
