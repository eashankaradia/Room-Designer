import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { Kit, doorLeaf, hingeHeights, kits, windowParts } from "@/components/viewport/features/joinery";
import { drawLines } from "@/components/viewport/features/glassLines";
import { linesOf, linesOn, LINE_PATTERNS, panesPerSash, shownLines, withLines } from "@/lib/glassLines";
import { SHADOW_SIDE, clothMaterial } from "@/components/viewport/features/cloth";
import { pleatGeometry } from "@/components/viewport/features/WindowDressing";
import { DOOR_DESIGNS, DOOR_PANELS, WINDOW_STYLES, windowStyleOf } from "@/lib/joineryChoices";
import { maxAbove, railHeight, railOf } from "@/lib/curtains";
import { choiceOf, readChoice } from "@/lib/blackout";
import { defaultDressing } from "@/lib/defaults";
import type { CurtainHeading, WindowFeature, WindowOpening } from "@/lib/types";

const createWindow = (): WindowFeature => ({ id: "w", type: "window", label: "w", wall: "north", offsetCm: 0, widthCm: 100, elevationCm: 90, heightCm: 120, paneColumns: 1, paneRows: 1, sillDepthCm: 4, frameColor: "#ffffff" });
const boxOf = (...ks: Kit[]) => {
  const b = new THREE.Box3();
  for (const k of ks) if (!k.empty) b.union(new THREE.Box3().setFromBufferAttribute(k.build().getAttribute("position") as THREE.BufferAttribute));
  return b;
};
/** Every face points the way it shades, or it would be see-through from the front. */
const facesOut = (k: Kit) => {
  const g = k.build();
  const p = g.getAttribute("position");
  const n = g.getAttribute("normal");
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    const face = b.fromBufferAttribute(p, i + 1).sub(a).cross(c.fromBufferAttribute(p, i + 2).sub(a));
    if (face.dot(new THREE.Vector3().fromBufferAttribute(n, i)) < -1e-6) return false;
  }
  return p.count > 0 && Array.from(p.array).every(Number.isFinite) && Array.from(n.array).every(Number.isFinite);
};

describe("shaped parts", () => {
  it("face outwards and keep their size", () => {
    const k = new Kit().box(0, 10, 0, 20, -3, 0);
    expect(facesOut(k)).toBe(true);
    const size = boxOf(k).getSize(new THREE.Vector3());
    expect(size.toArray().map((v) => Math.round(v * 100) / 100)).toEqual([10, 20, 3]);
    // the volume inside its faces is the box's, less its eased edges
    const p = k.build().getAttribute("position");
    let volume = 0;
    for (let i = 0; i < p.count; i += 3) volume += new THREE.Vector3().fromBufferAttribute(p, i).dot(new THREE.Vector3().fromBufferAttribute(p, i + 1).cross(new THREE.Vector3().fromBufferAttribute(p, i + 2))) / 6;
    expect(volume).toBeGreaterThan(595);
    expect(volume).toBeLessThanOrEqual(600);
  });
});

describe("windows", () => {
  it.each(["casement", "sash", "fixed"] as WindowOpening[])("%s ones fill their opening exactly, at any size", (opens) => {
    for (const [w, h, columns, rows] of [[110, 120, 2, 1], [90, 150, 3, 4], [25, 30, 1, 1], [600, 240, 6, 1]]) {
      const k = windowParts({ x0: 40, x1: 40 + w, y0: 90, y1: 90 + h, z: -15, depth: 7, columns, rows, opens });
      const b = boxOf(k.up, k.across, k.seal);
      expect([b.min.x, b.max.x, b.min.y, b.max.y].map((v) => Math.round(v * 100) / 100)).toEqual([40, 40 + w, 90, 90 + h]);
      expect(facesOut(k.up)).toBe(true);
    }
  });
  it.each([0.62, 1.4])("still fill it with frames %f as wide, and lead stays on the glass", (heft) => {
    for (const opens of ["casement", "sash", "fixed"] as WindowOpening[]) {
      const o = { x0: 40, x1: 150, y0: 90, y1: 210, z: 0, depth: 7, columns: 2, rows: 2, opens, heft, lines: { pattern: "diamond" as const } };
      const k = windowParts(o);
      const b = boxOf(k.up, k.across, k.seal, k.lead);
      expect([b.min.x, b.max.x, b.min.y, b.max.y].map((v) => Math.round(v * 100) / 100)).toEqual([40, 150, 90, 210]);
      expect(facesOut(k.up) && facesOut(k.lead)).toBe(true);
    }
    const lead = new Kit();
    drawLines({ up: lead, across: lead, lead }, { x0: 0, x1: 40, y0: 0, y1: 100 }, 0, { pattern: "diamond" }, 1, 1);
    const b = boxOf(lead);
    expect(b.min.y).toBeGreaterThan(-1.5);
    expect(b.max.y).toBeLessThan(101.5);
    expect(facesOut(lead)).toBe(true);
  });
  it.each(LINE_PATTERNS.map((p) => p.value))("%s lines stay on the glass, at any size and either way they are made", (pattern) => {
    for (const [w, h] of [[20, 25], [48, 110], [200, 60]]) {
      const lines = linesOn({ pattern }, w, h);
      expect(lines.length).toBeGreaterThan(0);
      for (const [x0, y0, x1, y1] of lines) for (const [v, most] of [[x0, w], [x1, w], [y0, h], [y1, h]]) expect(v > -0.01 && v < most + 0.01).toBe(true);
      for (const made of ["bars", "strips"] as const) {
        const k = kits("up", "across", "lead");
        drawLines(k, { x0: 0, x1: w, y0: 0, y1: h }, 0, { pattern, made }, 1, 2);
        const b = boxOf(k.up, k.across, k.lead);
        expect(b.min.x > -2.5 && b.max.x < w + 2.5 && b.min.y > -2.5 && b.max.y < h + 2.5).toBe(true);
        for (const kit of [k.up, k.across, k.lead]) if (!kit.empty) expect(facesOut(kit)).toBe(true);
        expect(k.lead.empty).toBe(made === "bars");
      }
    }
  });
  it("lines take the place of the panes' own bars, and the frames stay", () => {
    const f = { ...createWindow(), widthCm: 110, paneColumns: 4, paneRows: 3 };
    // two frames of two by three
    expect(shownLines(f)).toEqual({ pattern: "grid", across: 2, down: 3 });
    const next = { ...f, ...withLines(f, { pattern: "border" }) };
    expect(next).toMatchObject({ paneColumns: 2, paneRows: 1, lines: { pattern: "border" } });
    const none = { ...f, ...withLines(f, undefined) };
    expect([none.paneColumns, none.paneRows, shownLines(none)]).toEqual([2, 1, undefined]);
    const sash = { ...f, opens: "sash" as const, paneColumns: 3, paneRows: 4 };
    expect(shownLines(sash)).toEqual({ pattern: "grid", across: 3, down: 2 });
    expect(withLines(sash, undefined)).toMatchObject({ paneColumns: 1, paneRows: 2 });
    // leaded glass from before is diamonds, and can be taken off
    const leaded = { ...none, glass: "leaded" as const };
    expect(linesOf(leaded)?.pattern).toBe("diamond");
    expect(shownLines({ ...leaded, ...withLines(leaded, undefined) })).toBeUndefined();
  });
  it("puts narrow panes together in one sash", () => {
    expect(panesPerSash(110, 2)).toBe(1);
    expect(panesPerSash(110, 4)).toBe(2);
    expect(panesPerSash(60, 3)).toBe(3);
  });
  it("knows its style, and saved windows are casements", () => {
    expect(windowStyleOf({ paneColumns: 2, paneRows: 1 })).toBe("double");
    expect(windowStyleOf(WINDOW_STYLES.georgianSash)).toBe("georgianSash");
    expect(windowStyleOf({ paneColumns: 7, paneRows: 5 })).toBeNull();
  });
});

describe("doors", () => {
  it.each(DOOR_DESIGNS.map((d) => d.value))("%s keeps the size of the leaf", (design) => {
    const bands = DOOR_PANELS[design];
    for (let i = 0; i < bands.length; i++) expect(bands[i].from).toBeGreaterThan(i ? bands[i - 1].to : 0);
    if (!bands.length) return;
    const k = kits("up", "across");
    doorLeaf(k, 76, 202, 4, 52, bands.map((b) => ({ y0: (b.from - 0.5) * 202, y1: (b.to - 0.5) * 202, glass: false, across: b.across })));
    const size = boxOf(k.up, k.across).getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(76, 2);
    expect(size.y).toBeCloseTo(202, 2);
    expect(size.z).toBeLessThan(4.7);
    expect(facesOut(k.up) && facesOut(k.across)).toBe(true);
  });
  it("has hinges within the leaf", () => {
    for (const h of [60, 120, 202, 240]) for (const y of hingeHeights(h)) expect(y > 4 && y < h - 4).toBe(true);
  });
});

describe("curtains", () => {
  it.each(["pinch", "pencil", "eyelet", "wave"] as CurtainHeading[])("%s ones keep their drop, with no broken points", (heading) => {
    for (const [w, h] of [[12, 214], [90, 214], [200, 120], [60, 30]]) {
      const g = pleatGeometry(w, h, Math.max(3, Math.round(w / 10)), 6, undefined, heading);
      for (const name of ["position", "normal", "color"]) expect(Array.from(g.getAttribute(name).array).every(Number.isFinite), name).toBe(true);
      g.computeBoundingBox();
      expect(g.boundingBox!.max.y - g.boundingBox!.min.y).toBeCloseTo(h, 1);
      expect(g.boundingBox!.max.z).toBeLessThan(6);
    }
  });
  it("hang where they always did, unless told otherwise, and never through the ceiling", () => {
    expect(railHeight({}, 210, 240)).toBe(222);
    expect(railHeight({ hanging: "track" }, 210, 240)).toBe(218);
    expect(railHeight({}, 235, 240)).toBe(236);
    expect(railHeight({ aboveCm: 1000, hanging: "track" }, 210, 240)).toBe(238.5);
    expect(maxAbove({}, 260, 240)).toBe(0);
  });
  it("with eyelets go on a pole", () => expect(railOf({ heading: "eyelet", hanging: "track" })).toBe("pole"));
  it("let light glow through: the shader parts this changes are still there", () => {
    expect(SHADOW_SIDE).toContain("directionalShadowMatrix[ i ][ 0 ].z");
    expect(THREE.ShaderChunk.lights_physical_pars_fragment).toContain("#define RE_Direct\t");
    expect(clothMaterial("#fff").customProgramCacheKey()).toContain("cloth");
  });
});

describe("the list of curtains and blinds", () => {
  it("has wooden blinds, which stay so", () => {
    expect(readChoice("wooden:venetian")).toEqual({ kind: "venetian", blackout: false, wooden: true });
    expect(choiceOf({ kind: "venetian", wooden: true })).toBe("wooden:venetian");
    expect(choiceOf({ kind: "venetian" })).toBe("venetian");
  });
  it("keeps the fabric between curtains and a roman blind, but not a blind's wood", () => {
    const velvet = { ...defaultDressing("curtains"), finish: "velvet" as const, heading: "wave" as const };
    expect(defaultDressing("roman", velvet).finish).toBe("velvet");
    expect(defaultDressing("sheers", velvet).heading).toBe("wave");
    expect(defaultDressing("curtains", { ...defaultDressing("venetian"), wooden: true, finish: "oak" }).finish).toBeUndefined();
  });
});

describe("wood grain up a merged part", () => {
  it("finds the shared surface shader's grain to turn", async () => {
    const { grainUp } = await import("@/components/viewport/features/timber");
    const three = await import("three");
    const { makeTriplanar } = await import("@/components/viewport/surfaceMaterials");
    const m = grainUp(makeTriplanar(new three.MeshStandardMaterial(), 60));
    const shader = { uniforms: {}, vertexShader: three.ShaderLib.standard.vertexShader, fragmentShader: three.ShaderLib.standard.fragmentShader };
    m.onBeforeCompile(shader as never, null as never);
    expect(shader.vertexShader).toContain("const vec3 grain = vec3(1.0");
    expect(shader.vertexShader).not.toContain("attribute vec3 grain");
  });
});
