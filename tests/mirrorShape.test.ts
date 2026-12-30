import { describe, expect, it } from "vitest";
import { archOutline, archShare, mirrorShape } from "../src/lib/furniture/mirrorShape";
import { PRESETS } from "../src/lib/furniture/catalog";
import { draftFromExtraction } from "../src/lib/products/library";
import { extractFromHtml } from "../src/lib/products/extract";

/** Area by the shoelace formula; positive when anticlockwise. */
const area = (pts: Array<[number, number]>) => pts.reduce((a, [x, y], i) => a + x * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * y, 0) / 2;

describe("arched mirrors", () => {
  it.each([[60, 90], [80, 180], [60, 30], [120, 40]])("fills exactly %i × %i cm", (w, h) => {
    const pts = archOutline(w, h);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([-w / 2, w / 2]);
    expect(Math.min(...ys)).toBeCloseTo(-h / 2);
    expect(Math.max(...ys)).toBeCloseTo(h / 2);
    expect(area(pts) / (w * h)).toBeCloseTo(archShare(w, h), 2);
    // no point twice in a row, which would upset the 3D mesh
    pts.forEach((p, i) => expect(Math.hypot(p[0] - pts[(i + 1) % pts.length][0], p[1] - pts[(i + 1) % pts.length][1])).toBeGreaterThan(0.01));
  });
  it("has a true half circle on top, and an even rim round the glass", () => {
    const top = (w: number, h: number) => archOutline(w, h).slice(2).map(([x, y]) => Math.hypot(x, y - (90 / 2 - 60 / 2)));
    top(60, 90).forEach((r) => expect(r).toBeCloseTo(30));
    top(53, 83).forEach((r) => expect(r).toBeCloseTo(26.5));
  });
  it("knows each mirror's shape", () => {
    expect(mirrorShape({ params: {} })).toBe("rect");
    expect(mirrorShape({ params: { shape: "oval" } })).toBe("round");
    expect(PRESETS.filter((p) => p.category === "mirror" && mirrorShape(p) === "arch").map((p) => p.id)).toEqual(["mirror-arch", "mirror-arch-leaning", "mirror-panes", "mirror-scalloped"]);
  });
  it("gives a product called an arched mirror an arched top", () => {
    const draft = (name: string) => draftFromExtraction(extractFromHtml(`<html><head><meta property="og:type" content="product"><meta property="og:title" content="${name}"></head><body></body></html>`, "https://shop.example.com/m"));
    expect(draft("Black Arched Wall Mirror").params.shape).toBe("arch");
    expect(draft("Arch Mirror").params.shape).toBe("arch");
    expect(draft("Archie Wall Mirror").params.shape).toBe("rect");
  });
});
