import { describe, expect, it } from "vitest";
import { cabinetLayout } from "@/lib/furniture/cabinets";
import { PRESETS, placementFromPreset } from "@/lib/furniture/catalog";
import { filledWith, fillChoices, fitsIn, hasAutoThings, roomUses, withoutAuto } from "@/lib/furniture/autofill";
import { mediaWallHollows, mediaWallLayout } from "@/lib/furniture/mediaWall";
import { gapsNow, openSpaces, shelvingLayout, withGap } from "@/lib/furniture/shelving";
import { storageSpaces, thingsIn } from "@/lib/furniture/storage";
import { STUFF, STUFF_BY_KIND } from "@/lib/furniture/stuff";
import type { FurniturePlacement, ProceduralParams } from "@/lib/types";

const BOX = { lengthCm: 600, widthCm: 500, ceilingHeightCm: 240, furniture: [] };
const piece = (id: string, params: Partial<ProceduralParams> = {}, over: Partial<FurniturePlacement> = {}): FurniturePlacement => {
  const f = placementFromPreset(PRESETS.find((p) => p.id === id)!, BOX);
  return { ...f, ...over, params: { ...f.params, ...params } };
};
const of = (category: FurniturePlacement["category"], xCm = 0, zCm = 0) => ({ ...placementFromPreset(PRESETS.find((p) => p.category === category)!, BOX), xCm, zCm });
const room = (name: string, furniture: FurniturePlacement[] = []) => ({ name, furniture });

describe("shelves and bookcases", () => {
  it("keeps every shelf inside the bookcase, whatever is chosen", () => {
    for (const p of PRESETS.filter((x) => x.category === "bookcase"))
      for (const legs of ["plinth", "none", "hairpin"] as const)
        for (const topStyle of ["flush", "cornice"] as const)
          for (const boardThickness of ["thin", "chunky"] as const) {
            const f = piece(p.id, { legs, topStyle, boardThickness, shelfSpacing: "tallBottom" });
            const lay = shelvingLayout(f);
            for (const b of [...lay.boards, ...lay.panels]) {
              expect(b.y0).toBeGreaterThanOrEqual(0);
              expect(b.y1).toBeLessThanOrEqual(f.heightCm + 0.01);
            }
            for (const s of lay.spaces) expect(s.clear).toBeGreaterThan(5);
          }
  });

  it("makes one space the height asked for and shares out the rest", () => {
    const f = piece("bookcase-lit");
    const gaps = gapsNow(f);
    const to = withGap(gaps, 0, gaps[0] + 12);
    const now = gapsNow({ ...f, params: { ...f.params, shelfSpacing: "own", shelfGaps: to } });
    expect(now[0]).toBeCloseTo(gaps[0] + 12, 0);
    expect(now.reduce((a, b) => a + b, 0)).toBeCloseTo(gaps.reduce((a, b) => a + b, 0), 0);
  });

  it("lets nothing stand where there is a door, drawer or basket", () => {
    const f = piece("bookcase-cubes-doors", { cells: { s0c0: "door", s1c1: "basket" } });
    const all = shelvingLayout(f).spaces.length;
    expect(openSpaces(f)).toHaveLength(all - 2);
    expect(storageSpaces(f).find((s) => s.key === "s0c0")).toMatchObject({ drawn: false, visible: false });
  });
});

describe("cabinets", () => {
  it("puts drawers above the doors, and a second tier of doors", () => {
    const lay = cabinetLayout(piece("cabinet-tall", { drawers: 1, drawersAt: "top", upperDoors: "glass" }));
    expect(lay.drawers[0].y0).toBeCloseTo(lay.doorY1);
    expect(lay.doors).toHaveLength(lay.across * 2);
    const [low, high] = [lay.doors.find((d) => !d.upper)!, lay.doors.find((d) => d.upper)!];
    expect(low.y1).toBeCloseTo(high.y0);
    expect(high.style).toBe("glass");
  });
});

describe("media walls", () => {
  it("gives each side its own choice", () => {
    const f = piece("media-wall-full", { mediaLeft: "cupboard", mediaRight: "plain", lowUnit: "drawers" });
    const L = mediaWallLayout(f);
    expect(L.shelves.map((s) => s.side)).toEqual(["left"]);
    expect(L.fronts.some((x) => x.key.startsWith("leftCupboard"))).toBe(true);
    expect(mediaWallHollows(f).some((h) => h.key.startsWith("right"))).toBe(false);
    for (const x of L.fronts) expect(x.x0 >= -f.widthCm / 2 && x.x1 <= f.widthCm / 2).toBe(true);
  });
});

describe("what a room is used for", () => {
  const at = { id: "x", xCm: 0, zCm: 0 };
  it.each([
    ["Kitchen", "kitchen"],
    ["Master bedroom", "bedroom"],
    ["Master bathroom", "bathroom"],
    ["Leo's nursery", "kids"],
    ["Lounge", "living"],
    ["Home office", "study"],
    ["Hallway", "hall"],
    ["Utility room", "utility"],
    ["Dressing room", "dressing"],
    ["Garage", "garage"],
  ])("takes %s to be a %s", (name, use) => expect(roomUses(room(name), at)[0]).toBe(use));

  it("goes by the furniture when the name says nothing", () => {
    expect(roomUses(room("Room 1", [of("bed", 200), of("desk", 50)]), at)[0]).toBe("bedroom");
    expect(roomUses(room("Room 1", [of("toilet", 200)]), at)[0]).toBe("bathroom");
    expect(roomUses(room("Room 1"), at)).toEqual([]);
  });

  it("goes by what is nearest in an open-plan room", () => {
    const open = room("Kitchen living room", [of("sofa", 50), of("kitchenBase", 500)]);
    expect(roomUses(open, at)[0]).toBe("living");
    expect(roomUses(open, { id: "x", xCm: 480, zCm: 0 })[0]).toBe("kitchen");
  });

  it("keeps a bedroom a bedroom with a desk by the bookcase", () => expect(roomUses(room("Bedroom", [of("desk", 60), of("bed", 250)]), at)[0]).toBe("bedroom"));
});

describe("fill it for me", () => {
  const first = (name: string, f: FurniturePlacement) => fillChoices(room(name), f).best[0].id;
  it("offers what suits the room first", () => {
    const f = piece("bookcase-lit");
    expect(first("Kitchen", f)).toBe("kitchen");
    expect(first("Bathroom", f)).toBe("bathroom");
    expect(first("Bedroom", f)).toBe("bedroom");
    expect(first("Living room", piece("cabinet-shoe"))).toBe("shoes");
    expect(fillChoices(room("Bathroom"), f).best.map((t) => t.id)).not.toContain("pantry");
  });

  it("fills every kind of storage in every room with things that exist and fit", () => {
    const pieces = PRESETS.filter((p) => ["shelf", "bookcase", "cabinet", "mediaWall", "wardrobe", "chestOfDrawers", "sideboard", "kitchenBase"].includes(p.category));
    for (const name of ["Kitchen", "Bathroom", "Lounge", "Garage"])
      for (const p of pieces) {
        const f = piece(p.id);
        if (!storageSpaces(f).length) continue;
        for (const theme of fillChoices(room(name), f).best) {
          const params = filledWith(f, [], theme, 7);
          const now = { ...f, params };
          for (const s of storageSpaces(now))
            for (const t of thingsIn(now, s.key)) {
              expect(t.auto).toBe(true);
              expect(fitsIn(STUFF_BY_KIND[t.kind], s), `${p.id} ${s.name}: ${t.kind}`).toBe(true);
            }
        }
        expect(hasAutoThings({ params: filledWith(f, [], fillChoices(room(name), f).best[0], 7) }), `${name} ${p.id}`).toBe(true);
      }
  });

  it("names only things there are", () => {
    const { best, more } = fillChoices(room(""), piece("bookcase-lit"));
    const known = new Set(STUFF.map((s) => s.kind));
    for (const t of [...best, ...more]) for (const k of [...t.shelf, ...(t.drawer ?? []), ...(t.rail ?? []), ...(t.top ?? [])]) expect(known.has(k), k).toBe(true);
  });

  it("leaves what the person put in, labelled or stands there, and can be emptied again", () => {
    const f = piece("bookcase-lit", { contents: { s0c0: { things: [{ kind: "toys" }] }, s1c0: { label: "Mum's albums" } } });
    const theme = fillChoices(room("Lounge"), f).best[0];
    const full = { ...f, params: filledWith(f, [], theme, 3) };
    expect(thingsIn(full, "s0c0")).toEqual([{ kind: "toys" }]);
    expect(thingsIn(full, "s1c0")).toEqual([]);
    expect(thingsIn(full, "s1c1").length).toBeGreaterThan(0);
    expect(withoutAuto(full).contents).toEqual(f.params.contents);
    const again = filledWith(full, [], theme, 4);
    expect(again.contents).not.toEqual(full.params.contents);
  });

  it("opens the doors when that is the only way to see it", () => {
    const theme = fillChoices(room("Kitchen"), piece("cabinet-tall")).best[0];
    expect(filledWith(piece("cabinet-tall"), [], theme, 1).doorsOpen).toBe(true);
    expect(filledWith(piece("cabinet-display"), [], theme, 1).doorsOpen).toBeFalsy();
  });
});
