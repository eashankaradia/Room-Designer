import { describe, expect, it } from "vitest";
import { SHOWERS } from "../src/lib/furniture/bathroom";
import { mirrorHand } from "../src/lib/furniture/flip";
import { copyLook } from "../src/lib/furniture/looks";
import { partLook, partsOf } from "../src/lib/furniture/parts";
import { WALK_IN_DESIGNS, WALK_IN_OPTIONS, applyWalkInDesign, currentWalkInDesign, panelCm, panelRange, tileJoints, walkInLayout, walkInOf } from "../src/lib/furniture/walkIn";
import type { FurniturePlacement, WalkIn } from "../src/lib/types";

const shower = (walkIn?: WalkIn, more: Partial<FurniturePlacement> = {}): FurniturePlacement => {
  const t = SHOWERS.walkIn;
  return { id: "s", name: t.name, category: "shower", modelKind: "procedural", xCm: 0, zCm: 0, elevationCm: 0, rotationDeg: 0, widthCm: t.widthCm, depthCm: t.depthCm, heightCm: t.heightCm, color: t.color, accentColor: t.accentColor, params: { ...t.params, ...(walkIn && { walkIn }) }, ...more } as FurniturePlacement;
};

describe("walk-in showers", () => {
  it("one saved before there were choices keeps its glass, tray and shower where they were", () => {
    const l = walkInLayout(shower());
    expect(l.panes).toHaveLength(1);
    expect(l.panes[0]).toMatchObject({ along: "x", at: 41, from: -70 });
    expect(l.panes[0].to).toBeCloseTo(16.8);
    expect(l.showerAt).toBeCloseTo(-26.6);
    expect([l.trayCm, l.backT, l.endT, l.seat, l.hold]).toEqual([3, 0, 0, undefined, undefined]);
    expect(partsOf(shower())).toEqual([]);
  });

  it("everything stays inside the shower, whatever is chosen, at any size and either way round", () => {
    for (const [widthCm, depthCm] of [[80, 70], [140, 90], [220, 120]])
      for (const fittingSide of ["left", "right"] as const)
        for (const layout of WALK_IN_OPTIONS.layout)
          for (const store of WALK_IN_OPTIONS.store)
            for (const seat of WALK_IN_OPTIONS.seat)
              for (const at of WALK_IN_OPTIONS.at) {
                const f = shower({ layout: layout.value, store: store.value, seat: seat.value, at: at.value, lining: "both" }, { widthCm, depthCm });
                f.params.fittingSide = fittingSide;
                const l = walkInLayout(f);
                const says = [widthCm, fittingSide, layout.value, store.value, seat.value, at.value].join(" ");
                const [x, z] = [widthCm / 2 + 0.01, depthCm / 2 + 0.01];
                for (const p of l.panes) {
                  expect(p.to, says).toBeGreaterThan(p.from);
                  expect(Math.max(Math.abs(p.from), Math.abs(p.to)), says).toBeLessThanOrEqual(p.along === "x" ? x : z);
                }
                expect(Math.abs(l.showerAt), says).toBeLessThan(x);
                if (l.hold) expect(Math.max(-l.hold.x0, l.hold.x1), says).toBeLessThan(x);
                if (l.seat) {
                  expect(Math.max(-l.seat.x0, l.seat.x1), says).toBeLessThanOrEqual(x);
                  expect(Math.max(-l.seat.z0, l.seat.z1), says).toBeLessThanOrEqual(z);
                }
              }
  });

  it("the other way round is a mirror image", () => {
    const f = shower({ layout: "turned", store: "niche", seat: "bench", lining: "both" });
    const a = walkInLayout(f);
    const b = walkInLayout({ ...f, ...mirrorHand(f) });
    expect(b.showerAt).toBeCloseTo(-a.showerAt);
    expect(b.hold!.x0).toBeCloseTo(-a.hold!.x1);
    expect(b.seat!.x0).toBeCloseTo(-a.seat!.x1);
    expect(b.panes[0].from).toBeCloseTo(-a.panes[0].to);
  });

  it("puts right what can't be together", () => {
    expect(walkInOf(shower({ layout: "corner", at: "end", lining: "both" }))).toMatchObject({ at: "back", lining: "back" });
    expect(walkInOf(shower({ store: "niche" })).lining).toBe("back");
  });

  it("the glass always leaves a way in", () => {
    expect(panelCm(shower({ panelCm: 500 }))).toBe(95);
    expect(panelCm(shower({ layout: "pair", panelCm: 500 }))).toBe(47.5);
    for (const widthCm of [40, 60, 100]) {
      const [lo, hi] = panelRange(shower({}, { widthCm }));
      expect(lo).toBeLessThanOrEqual(hi);
    }
  });

  it("tile joints go round the niche", () => {
    const hole = { x0: 40, x1: 100, y0: 105, y1: 137 };
    expect(tileJoints("slab", 140, 197, hole)).toEqual([]);
    for (const t of ["large", "metro", "upright", "square"] as const) {
      const all = tileJoints(t, 140, 197, hole);
      expect(all.length, t).toBeGreaterThan(3);
      expect(all.length, t).toBeLessThan(400);
      expect(all.some((r) => r.x0 < hole.x1 - 0.01 && r.x1 > hole.x0 + 0.01 && r.y0 < hole.y1 - 0.01 && r.y1 > hole.y0 + 0.01), t).toBe(false);
    }
  });

  it("ready-made designs are told apart, keep the size, side and glass length, and change back to none once altered", () => {
    const f = shower({ panelCm: 80 });
    f.params.fittingSide = "right";
    for (const d of WALK_IN_DESIGNS) {
      const g = { ...f, ...applyWalkInDesign(f, d) };
      expect(currentWalkInDesign(g)).toBe(d.id);
      expect(panelCm(g)).toBe(80);
      expect(g.params.fittingSide).toBe("right");
      expect(currentWalkInDesign({ ...g, color: "#123456" })).toBeUndefined();
    }
    expect(currentWalkInDesign(shower())).toBe("simple");
  });

  it("offers colours only for the parts it has", () => {
    const f = shower({ lining: "both", tiles: "metro", store: "ledge", seat: "bench", slats: true });
    expect(partsOf(f).map((p) => p.label)).toEqual(["Wall tiles", "Grout", "Long shelf", "Seat and slats"]);
    expect(partLook(f, partsOf(f)[3])).toMatchObject({ finish: "teak", own: false });
  });

  it("matching it to another type of shower keeps its own make-up", () => {
    const walk = shower({ seat: "bench" });
    const box = { ...shower(), id: "b", params: { ...SHOWERS.enclosure.params } };
    expect(copyLook(box, walk).params!.walkIn).toEqual({ seat: "bench" });
    expect(copyLook(walk, { ...shower({ glass: "smoked" }), id: "c" }).params!.walkIn).toEqual({ seat: "bench" });
  });
});
