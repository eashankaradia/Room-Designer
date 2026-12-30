import { describe, expect, it } from "vitest";
import { addMenuSections, searchAddMenu, sectionItems } from "@/lib/furniture/addMenu";
import { presetsFor } from "@/lib/furniture/catalog";

const inside = addMenuSections(false);
const names = (q: string) => searchAddMenu(inside, q).hits.flatMap((h) => h.items.map((p) => p.name));
const titles = (q: string) => searchAddMenu(inside, q).sections.map((s) => s.title);

describe("the Add menu", () => {
  it("offers every piece, indoors and in the garden", () => {
    for (const garden of [false, true]) {
      const offered = new Set(addMenuSections(garden).flatMap(sectionItems).map((p) => p.id));
      expect(presetsFor(garden).filter((p) => !offered.has(p.id)).map((p) => p.name)).toEqual([]);
    }
  });

  it("has no empty headings, no repeats inside a section and no two sections alike", () => {
    for (const s of [...inside, ...addMenuSections(true)]) {
      expect(s.groups.every((g) => g.items.length > 0)).toBe(true);
      const ids = sectionItems(s).map((p) => p.id);
      expect(new Set(ids).size, s.title).toBe(ids.length);
      expect(new Set(s.groups.map((g) => g.title)).size, s.title).toBe(s.groups.length);
    }
    expect(new Set(inside.map((s) => s.id)).size).toBe(inside.length);
  });

  it("gives only the generic box no section of its own", () => {
    expect(inside.find((s) => s.id === "other")!.groups.flatMap((g) => g.items.map((p) => p.id))).toEqual(["box"]);
  });

  it("finds a section by its title", () => {
    expect(titles("bedroom")).toEqual(["Bedroom"]);
    expect(titles("Living room")).toEqual(["Living room"]);
    expect(titles("storage")).toEqual(["Shelves and storage"]);
  });

  it("offers a section named in full on its own, without picking out a few of its pieces", () => {
    for (const q of ["living room", "home office"]) {
      expect(titles(q)).toHaveLength(1);
      expect(names(q)).toEqual([]);
    }
  });

  it("has a place for everyday pieces in the rooms they belong to", () => {
    const has = (id: string, name: RegExp) => expect(sectionItems(inside.find((s) => s.id === id)!).some((p) => name.test(p.name)), `${id} ${name}`).toBe(true);
    has("living", /rocking chair/i);
    has("children", /bunk bed/i);
    has("bathroom", /towel rail/i);
    has("laundry", /airer/i);
    has("christmas", /christmas tree/i);
    for (const name of [/treadmill/i, /power rack/i, /kettlebells/i, /punch bag on a stand/i, /yoga mat/i, /gym floor/i]) has("gym", name);
  });

  it("finds pieces by the heading they are under", () => {
    expect(names("wardrobes")).toContain("Armoire on legs");
    expect(names("jewellery")).toContain("Watch box");
  });

  it("finds pieces by name, singular or plural, each once", () => {
    expect(names("lamps")).toContain("Floor lamp");
    const tables = names("dressing table");
    expect(tables.filter((n) => n === "Dressing table with mirror")).toHaveLength(1);
    expect(names("coffee").every((n) => /coffee/i.test(n))).toBe(true);
  });

  it("puts a piece that needs its section's title after those that don't", () => {
    expect(names("bedroom stool")).toContain("Dressing table stool");
    expect(names("bathroom mirror")[0]).toBe("Bathroom mirror cabinet");
  });

  it("offers nothing for an empty or unknown search", () => {
    expect(searchAddMenu(inside, "  ")).toEqual({ sections: [], hits: [] });
    expect(searchAddMenu(inside, "zeppelin")).toEqual({ sections: [], hits: [] });
  });
});
