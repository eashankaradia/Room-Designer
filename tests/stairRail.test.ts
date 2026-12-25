import { describe, expect, it } from "vitest";
import { stairLayout } from "../src/lib/furniture/stairs";
import { RAIL_LOOKS, lookOf, lookPatch, nosingAt, railLayout, spindlesAlong, treadTopAt } from "../src/lib/furniture/stairRail";
import type { FurniturePlacement, ProceduralParams } from "../src/lib/types";

const stair = (params: ProceduralParams, w = 90, d = 300, h = 260) => ({ widthCm: w, depthCm: d, heightCm: h, params });
const turn = (params: ProceduralParams) => stair({ stairWidthCm: 90, ...params }, 190, 230);

describe("stair rails", () => {
  it("runs 90 cm above every step's front edge, on the asked-for side", () => {
    const p = stair({ stairShape: "straight", banister: "left" });
    const L = stairLayout(p);
    const { banisters: [r], heightCm, posts } = railLayout(p);
    expect(heightCm).toBe(90);
    expect(r.at.x).toBeLessThan(0);
    L.flights[0].treads.forEach((t, i) => expect(nosingAt(r, i * r.going)).toBeCloseTo(t.top));
    expect(posts).toHaveLength(2);
    expect(posts[0].y0).toBe(0);
  });

  it("stands spindles on the step below them, under 10 cm apart", () => {
    const p = stair({ stairShape: "straight" });
    const [r] = railLayout(p).banisters;
    const at = spindlesAlong(r, 12);
    at.slice(1).forEach((s, i) => expect(s - at[i] - 3.2).toBeLessThan(10));
    const treads = stairLayout(p).treads;
    for (const s of at) {
      const z = r.at.z + r.dir.z * s;
      expect(treadTopAt(r, s)).toBeCloseTo(treads.find((t) => z <= t.z1 && z >= t.z0)!.top);
    }
  });

  for (const stairShape of ["turnLeft", "turnRight"] as const) {
    const inner = stairShape === "turnLeft" ? "left" : "right";
    it(`${stairShape}: the inside rails meet at one post, the outside goes level round the landing`, () => {
      const landing = stairLayout(turn({ stairShape })).treads.find((t) => t.landing)!;
      const a = railLayout(turn({ stairShape, banister: inner }));
      expect(a.banisters).toHaveLength(2);
      expect(a.posts).toHaveLength(3);
      const end = (i: 0 | 1) => { const r = a.banisters[i]; const s = i ? r.s0 : r.s1; return [r.at.x + r.dir.x * s, r.at.z + r.dir.z * s]; };
      end(0).forEach((v, k) => expect(v).toBeCloseTo(end(1)[k]));

      const b = railLayout(turn({ stairShape, banister: inner === "left" ? "right" : "left" }));
      expect(b.banisters.map((r) => r.slope > 0)).toEqual([true, false, false, true]);
      expect(b.banisters[1].y0).toBeCloseTo(landing.top);
      expect(nosingAt(b.banisters[0], b.banisters[0].s1)).toBeCloseTo(landing.top);
      b.banisters.slice(1).forEach((r, i) => {
        const q = b.banisters[i];
        expect(q.at.x + q.dir.x * q.s1).toBeCloseTo(r.at.x + r.dir.x * r.s0);
        expect(q.at.z + q.dir.z * q.s1).toBeCloseTo(r.at.z + r.dir.z * r.s0);
      });
    });
    it(`${stairShape}: every rail stays within the staircase's footprint`, () => {
      const L = railLayout(turn({ stairShape, banister: "both" }));
      for (const r of L.banisters) for (const s of [r.s0, r.s1]) {
        expect(Math.abs(r.at.x + r.dir.x * s)).toBeLessThanOrEqual(95.01);
        expect(Math.abs(r.at.z + r.dir.z * s)).toBeLessThanOrEqual(115.01);
      }
    });
  }

  it("puts a wall handrail only where there is no banister, and stops it at the ceiling", () => {
    const L = railLayout(stair({ banister: "left", wallHandrail: true }));
    expect(L.handrails).toHaveLength(1);
    const r = L.handrails[0];
    expect(r.at.x).toBeGreaterThan(0);
    expect(r.out.x).toBe(1);
    expect(nosingAt(r, r.s1) + 90).toBeLessThan(260);
    expect(railLayout(stair({ banister: "both", wallHandrail: true })).handrails).toHaveLength(0);
  });

  it("a look keeps the side, adds a rail where there was none, and is recognised afterwards", () => {
    const f = { params: { banister: "left" }, accentColor: "#f1eee8" } as FurniturePlacement;
    for (const l of RAIL_LOOKS) {
      const after = lookPatch(f, l);
      expect(after.params.banister).toBe("left");
      expect(lookOf(after)).toBe(l);
    }
    expect(lookPatch({ ...f, params: { banister: "none" } }, RAIL_LOOKS[0]).params.banister).toBe("right");
  });
});
