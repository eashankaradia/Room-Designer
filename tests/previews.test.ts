import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ARCHITECTURE_PRESETS, FURNITURE_PRESETS, GARDEN_PRESETS, PRESETS } from "@/lib/furniture/catalog";
import { pieceFacts, pieceNote, sizeLine, tooBigFor } from "@/lib/furniture/pieceInfo";
import { previewStamp, previewUrl } from "@/lib/furniture/previews";

const stamps: Record<string, string> = JSON.parse(readFileSync("public/previews/stamps.json", "utf8"));
const byId = (id: string) => PRESETS.find((p) => p.id === id)!;

describe("pictures of the pieces", () => {
  // when this fails: start the app, then run node scripts/previews/make.mjs, which draws only what is missing or changed
  it("has an up-to-date picture of every piece", () => {
    const stale = PRESETS.filter((p) => stamps[p.id] !== previewStamp(p) || !existsSync(`public${previewUrl(p)}`));
    expect(stale.map((p) => p.id)).toEqual([]);
  });

  it("keeps none for pieces that are gone, and keeps them light", () => {
    const files = readdirSync("public/previews").filter((f) => f.endsWith(".webp"));
    expect(files.filter((f) => !byId(f.slice(0, -5)))).toEqual([]);
    expect(files.filter((f) => statSync(`public/previews/${f}`).size > 60_000)).toEqual([]);
  });

  it("tells a changed piece from one written in another order", () => {
    const sofa = byId("sofa-3");
    expect(previewStamp({ ...sofa, params: Object.fromEntries(Object.entries(sofa.params).reverse()) })).toBe(previewStamp(sofa));
    expect(previewStamp({ ...sofa, color: "#123456" })).not.toBe(previewStamp(sofa));
    expect(previewStamp({ ...sofa, widthCm: 211 })).not.toBe(previewStamp(sofa));
  });
});

describe("what is said about a piece", () => {
  it("has whole, sensible words for every piece", () => {
    for (const p of [...FURNITURE_PRESETS, ...GARDEN_PRESETS, ...ARCHITECTURE_PRESETS]) {
      const said = [pieceNote(p), sizeLine(p), ...pieceFacts(p).flat()].join(" ");
      expect(said, p.id).not.toMatch(/undefined|NaN|null|colour is/);
    }
  });

  it("leaves out which colour is which, and keeps the rest", () => {
    expect(pieceNote(byId("dressing-shoeRack"))).toBe("");
    expect(pieceNote(byId("dressing-island"))).toMatch(/jewellery under a glass top.*walk all round it\.$/);
    expect(pieceNote(byId("bookcase-ladder"))).toMatch(/^Leans back/);
  });

  it("gives the numbers that matter for the kind of piece", () => {
    const facts = (id: string) => Object.fromEntries(pieceFacts(byId(id)));
    expect(facts("sofa-corner")).toMatchObject({ Width: "274 cm", "Seat height": "49 cm" });
    expect(facts("sofa-corner")).not.toHaveProperty("Depth opened out");
    expect(facts("recliner")["Depth opened out"]).toBe("160 cm");
    expect(facts("lamp-floor").Light).toMatch(/lumens, /);
    expect(facts("tv-65-wall")).toMatchObject({ Screen: "65 inches", "Goes on": "The wall, 80 cm up" });
  });

  it("says when a piece can't fit in the room", () => {
    const room = { lengthCm: 300, widthCm: 200, ceilingHeightCm: 240 };
    expect(tooBigFor({ widthCm: 190, depthCm: 290, heightCm: 80 }, room)).toBeNull();
    expect(tooBigFor({ widthCm: 310, depthCm: 60, heightCm: 80 }, room)).toMatch(/bigger than the floor/);
    expect(tooBigFor({ widthCm: 100, depthCm: 60, heightCm: 250 }, room)).toMatch(/^It is 10 cm taller than the ceiling/);
    expect(tooBigFor({ widthCm: 100, depthCm: 60, heightCm: 400 }, room, true)).toBeNull();
  });
});
