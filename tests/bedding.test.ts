import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { MADE_BEDS, bedFrame, linenLook, linenOf, madeUpAs, makeUp, padsOf, sleptIn } from "../src/lib/furniture/bedding";
import { copyLook } from "../src/lib/furniture/looks";
import { setPart } from "../src/lib/furniture/parts";
import { drape, pillow, type Block, type Hang } from "../src/components/viewport/furniture/bedding/cloth";

const room = createRoom("p", DEFAULT_ROOM_INPUT);
const beds = PRESETS.filter((p) => p.category === "bed").map((p) => placementFromPreset(p, room));
const king = beds.find((b) => b.name.startsWith("King"))!;

describe("making a bed up", () => {
  it("keeps beds from before as they were made: same pillows, cushions and throw", () => {
    expect(linenOf(king)).toMatchObject({ cover: "duvet", count: 2, cushions: "none", throw: "none" });
    expect(linenOf({ ...king, params: { ...king.params, bedCushions: true, bedThrow: true, pillowCount: 4 } })).toMatchObject({ count: 4, cushions: "trio", throw: "foot" });
    expect(linenLook(king, "duvet").color).toBe(king.accentColor);
  });

  it("gives the duvet, sheet and pillows colours of their own", () => {
    let params = { ...king.params, ...setPart(king.params, "duvet", { color: "#112233", print: "stripe", printColor: "#ffffff" }) };
    params = { ...params, ...setPart(params, "sheet", { color: "#445566" }) };
    params = { ...params, ...setPart(params, "pillows", { color: "#778899" }) };
    const f = { ...king, params };
    expect([linenLook(f, "duvet").color, linenLook(f, "sheet").color, linenLook(f, "pillows").color]).toEqual(["#112233", "#445566", "#778899"]);
    // the reverse goes with the duvet until it is given its own, but is plain
    expect(linenLook(f, "reverse")).toMatchObject({ color: "#112233", print: undefined, own: false });
    // and none of it changes the bed itself
    expect(f.accentColor).toBe(king.accentColor);
    expect(copyLook(f, beds[0]).params?.parts?.sheet).toEqual({ color: "#445566" });
  });

  it("makes every bed up every ready-made way, and knows which it is", () => {
    for (const b of beds)
      for (const m of MADE_BEDS) {
        const f = { ...b, params: { ...b.params, parts: { headboard: { color: "#123456" } }, bedThrow: true } };
        const made = { ...f, params: { ...f.params, ...makeUp(f, m) } };
        expect(made.params.parts?.headboard, m.id).toEqual({ color: "#123456" });
        expect(linenOf(made).throw, m.id).toBe(m.linen.throw ?? "none");
        expect(madeUpAs(made), `${b.name} ${m.id}`).toBe(m.id);
      }
    expect(madeUpAs({ ...king, params: { ...king.params, ...makeUp(king, MADE_BEDS[0]), pillowCount: 1 } })).toBeUndefined();
  });

  it("keeps pillows and cushions on the mattress and out of the headboard", () => {
    for (const b of beds)
      for (const m of MADE_BEDS) {
        const f = { ...b, params: { ...b.params, ...makeUp(b, m) } };
        const bed = bedFrame(f);
        for (const p of padsOf(f, linenOf(f), 7).pads) {
          const t = (p.tilt * Math.PI) / 180;
          const what = `${b.name} ${m.id} ${p.kind}`;
          expect(p.z - (p.l / 2) * Math.cos(t), what).toBeGreaterThanOrEqual(bed.mz0 - 0.5);
          expect(p.z + (p.l / 2) * Math.cos(t), what).toBeLessThan(bed.mz0 + bed.md * 0.72);
          expect(Math.abs(p.x) + p.w / 2, what).toBeLessThanOrEqual(bed.mw / 2 + 6);
          expect(p.y - (p.l / 2) * Math.sin(t), what).toBeGreaterThanOrEqual(bed.mTop - 0.5);
        }
      }
  });

  it("lies flat with no cushions while someone sleeps in it", () => {
    const f = { ...king, params: { ...king.params, ...makeUp(king, MADE_BEDS.find((m) => m.id === "luxe")!) } };
    const { pads } = padsOf(f, sleptIn(linenOf(f), 2), 3);
    expect(pads.map((p) => [p.kind, p.tilt])).toEqual([["pillow", 0], ["pillow", 0]]);
  });
});

describe("cloth over a mattress", () => {
  const b = bedFrame(king);
  const block: Block = { half: b.mw / 2, foot: b.mz0 + b.md, top: b.mTop, round: 5.5, rail: 6, railFoot: 8, railY: b.frameTop };
  const cover = (hang: Hang, hemY: number) => drape({ block, hang, hemY, from: () => b.mz0 + 50, thick: 5, crease: 2, billow: 1.5, fold: 1.4, seed: 3 });

  it("never sinks into the mattress or pokes far out of the bed", () => {
    for (const [hang, hem] of [["tucked", b.frameTop], ["short", b.frameTop + 1.5], ["long", 16]] as const) {
      const pos = cover(hang, hem).geometry.getAttribute("position");
      let low = Infinity;
      for (let i = 0; i < pos.count; i++) {
        const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
        expect(Number.isFinite(x + y + z)).toBe(true);
        low = Math.min(low, y);
        // well inside the mattress, seen from above, it has to be over the top of it
        if (Math.abs(x) < block.half - 5.5 && z < block.foot - 5.5) expect(y).toBeGreaterThan(block.top);
        expect(Math.abs(x)).toBeLessThan(b.w / 2 + 8);
        expect(z).toBeLessThan(b.d / 2 + 8);
      }
      expect(low, hang).toBeGreaterThan(hem - 6);
      expect(low, hang).toBeLessThan(hem + 6);
    }
  });

  it("lets the next layer lie on it without cutting in", () => {
    const duvet = cover("short", b.frameTop + 1.5);
    const throwOver = drape({ block, hang: "short", hemY: b.frameTop + 4, from: () => 20, to: () => 70, under: duvet.surface, thick: 1.2, crease: 1, billow: 0.7, fold: 0.7, seed: 91 });
    for (let x = -90; x <= 90; x += 3) for (let z = 20; z <= 70; z += 3) expect(throwOver.surface(x, z)).toBeGreaterThan(duvet.surface(x, z));
  });

  it("stuffs a pillow to its size", () => {
    for (const edge of ["plain", "oxford", "frill", "piped"] as const) {
      const { geometry } = pillow({ w: 70, l: 46, t: 19, edge, crease: 1, seed: 4 });
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      expect(max.x - min.x, edge).toBeGreaterThan(62);
      expect(max.x - min.x, edge).toBeLessThan(72);
      expect(max.y - min.y, edge).toBeGreaterThan(14);
      expect(max.y - min.y, edge).toBeLessThan(26);
    }
  });
});
