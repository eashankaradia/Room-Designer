import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { FRAMES, cornerCm, frameChoice, frameCm, frameDepthCm, framesFor, mostFrameCm, mountCm, resizeAbout, setFrameDepth, setFrameDesign, sizeForPicture, turnTo } from "../src/lib/furniture/frames";
import { GALLERY_LAYOUTS, arrangeGallery, fillGallery, frameAlike, galleryOf } from "../src/lib/furniture/gallery";
import { mould } from "../src/components/viewport/furniture/frame/moulding";
import type { FurniturePlacement, ProceduralParams } from "../src/lib/types";

const room = createRoom("p", { ...DEFAULT_ROOM_INPUT });
const piece = (id: string, params: Partial<ProceduralParams> = {}): FurniturePlacement => {
  const p = placementFromPreset(PRESETS.find((x) => x.id === id)!, room);
  return { ...p, params: { ...p.params, ...params } };
};
const choose = (f: FurniturePlacement, design: Parameters<typeof setFrameDesign>[1]): FurniturePlacement => {
  const to = setFrameDesign(f, design);
  return { ...f, ...to.extra, params: { ...f.params, ...to.params } };
};

describe("frames", () => {
  it("keeps the thickness frames had before they had designs", () => {
    expect(frameCm(piece("mirror"))).toBe(4);
    expect(frameCm(piece("mirror", { shape: "round" }))).toBe(3);
    expect(frameCm(piece("mirror", { frameWidth: "none" }))).toBe(0);
    expect(frameCm(piece("art-print"))).toBeCloseTo(2.2);
    expect(frameCm(piece("art-print", { frameWidth: "wide" }))).toBeCloseTo(5.72);
    expect(frameCm(piece("art-canvas"))).toBe(0);
  });

  it("takes an exact thickness, as far as there is still something to look at", () => {
    const f = piece("mirror", { frameCm: 7.5 });
    expect(frameCm(f)).toBe(7.5);
    expect(frameCm(piece("mirror", { frameCm: 500 }))).toBe(mostFrameCm(f));
    expect(mostFrameCm(f) * 2).toBeLessThan(f.widthCm);
  });

  it("sets the depth where each kind of piece keeps it", () => {
    // its back stays on the wall, whichever wall that is
    const wall = { ...piece("mirror"), depthCm: 3, xCm: 200, zCm: 1.5, rotationDeg: 0 };
    expect(setFrameDepth(wall, 6).extra).toEqual({ depthCm: 6, xCm: 200, zCm: 3 });
    expect(setFrameDepth({ ...wall, xCm: 1.5, zCm: 200, rotationDeg: 270 }, 6).extra).toEqual({ depthCm: 6, xCm: 3, zCm: 200 });
    const leaning = piece("mirror-leaning", setFrameDepth(piece("mirror-leaning"), 6).params);
    expect(frameDepthCm(leaning)).toBe(6);
    expect(leaning.depthCm).toBe(25);
  });

  it("shows the design that was picked, for every kind of piece", () => {
    for (const id of ["mirror", "art-print", "art-canvas", "decor-photoFrame"]) {
      const f = piece(id);
      for (const d of framesFor(f)) if (!(id.startsWith("decor") && d.id === "floating")) expect(frameChoice(choose(f, d.id))).toBe(d.id);
    }
    expect(frameChoice(choose(piece("art-print"), "canvas"))).toBe("canvas");
    expect(frameChoice(choose(piece("art-canvas"), "box"))).toBe("box");
    expect(mountCm(choose(piece("art-print"), "canvas"))).toBe(0);
  });

  it("stays inside the piece's size, in every design and shape", () => {
    for (const d of FRAMES)
      for (const shape of ["rect", "round", "arch"] as const) {
        const box = new THREE.Box3();
        for (const r of mould(shape, 60, 90, d, 6, -2, 2, 0)) {
          const pos = r.geometry.getAttribute("position");
          expect(pos.count, d.id).toBeLessThan(60000);
          for (let i = 0; i < pos.count * 3; i++) if (!Number.isFinite(pos.array[i])) throw new Error(`${d.id} ${shape} has a hole in it`);
          const g = r.geometry.clone().rotateZ(r.turn);
          g.computeBoundingBox();
          box.union(g.boundingBox!);
        }
        expect(box.max.x, `${d.id} ${shape}`).toBeLessThan(30.05);
        expect(box.max.y, `${d.id} ${shape}`).toBeLessThan(45.05);
        expect(box.min.y, `${d.id} ${shape}`).toBeGreaterThan(-45.05);
        expect(box.max.z, `${d.id} ${shape}`).toBeLessThan(2.3);
        expect(box.max.x, `${d.id} ${shape}`).toBeGreaterThan(29);
      }
  });

  it("faces outwards", () => {
    for (const shape of ["rect", "round", "arch"] as const)
      for (const r of mould(shape, 60, 90, FRAMES[0], 6, -2, 2, 0)) {
        const n = r.geometry.getAttribute("normal");
        let z = 0;
        for (let i = 0; i < n.count; i++) z += n.getZ(i);
        expect(z).toBeGreaterThan(0);
      }
  });
});

describe("shapes and corners", () => {
  const boxOf = (shape: "rect" | "round" | "arch" | "organic", corners?: Parameters<typeof mould>[8]) => {
    const box = new THREE.Box3();
    for (const r of mould(shape, 80, 110, FRAMES[1], 6, 0, 4, 1, corners)) {
      expect([...r.geometry.getAttribute("position").array].every(Number.isFinite)).toBe(true);
      const m = new THREE.Mesh(r.geometry);
      m.rotation.z = r.turn;
      box.expandByObject(m);
    }
    return box;
  };
  it("keeps every shape and corner inside the size of the piece", () => {
    for (const b of [boxOf("rect", { radius: 20 }), boxOf("rect", { radius: 3 }), boxOf("rect", { radius: 0, joint: "straight" }), boxOf("organic")]) {
      expect(b.max.x - b.min.x).toBeGreaterThan(79.4);
      expect(b.max.x - b.min.x).toBeLessThan(80.1);
      expect(b.max.y - b.min.y).toBeGreaterThan(109.4);
      expect(b.max.y - b.min.y).toBeLessThan(110.1);
    }
  });
  it("rounds a picture's frame only outside the picture", () => {
    const f = piece("art-print", { cornerCm: 30, frameCm: 4 });
    expect(cornerCm(f)).toBe(4);
  });
});

describe("sizes of pictures", () => {
  it("fits the frame to a photo about the same middle", () => {
    const f = piece("art-print");
    const [w, h] = sizeForPicture(f, 1.5);
    const g = { ...f, ...resizeAbout(f, w, h) };
    const rim = 2 * (frameCm(f) + mountCm(f));
    expect((w - rim) / (h - rim)).toBeCloseTo(1.5, 5);
    expect(g.elevationCm + g.heightCm / 2).toBeCloseTo(f.elevationCm + f.heightCm / 2, 0);
  });
  it("turns a picture on its side and back", () => {
    const [w, h] = turnTo({ widthCm: 50, heightCm: 70 }, "landscape");
    expect([w, h]).toEqual([70, 50]);
    expect(turnTo({ widthCm: w, heightCm: h }, "portrait")).toEqual([50, 70]);
  });
});

describe("gallery walls", () => {
  const start = () => {
    const f = piece("art-print", { frameDesign: "beaded" });
    return { f, r: { ...room, furniture: [f] } };
  };
  it("hangs every layout flat on the wall, inside it and without overlaps", () => {
    const { f, r } = start();
    for (const l of GALLERY_LAYOUTS) {
      const all = arrangeGallery(r, f, l);
      expect(all).toHaveLength(l.cells.length);
      expect(new Set(all.map((o) => o.id)).size).toBe(all.length);
      // the preset hangs on a wall along x or z
      const flat = Math.abs(Math.cos((f.rotationDeg * Math.PI) / 180)) > 0.5;
      const mid = (o: FurniturePlacement) => (flat ? o.xCm : o.zCm);
      for (const o of all) {
        expect(flat ? o.zCm : o.xCm).toBeCloseTo(flat ? f.zCm : f.xCm, 1);
        expect(mid(o) - o.widthCm / 2).toBeGreaterThan(0);
        expect(mid(o) + o.widthCm / 2).toBeLessThan(flat ? r.lengthCm : r.widthCm);
        expect(o.elevationCm).toBeGreaterThan(30);
        expect(o.elevationCm + o.heightCm).toBeLessThan(r.ceilingHeightCm);
        expect(o.params.frameDesign).toBe("beaded");
        for (const b of all)
          if (b !== o) expect(Math.abs(mid(b) - mid(o)) >= (b.widthCm + o.widthCm) / 2 || Math.abs(b.elevationCm + b.heightCm / 2 - o.elevationCm - o.heightCm / 2) >= (b.heightCm + o.heightCm) / 2, `${l.id}`).toBe(true);
      }
    }
  });
  it("changes from one layout to another, keeping what was hung and leaving locked pictures alone", () => {
    const { f, r } = start();
    const nine = { ...r, furniture: arrangeGallery(r, f, GALLERY_LAYOUTS[3]) };
    nine.furniture[8] = { ...nine.furniture[8], locked: true };
    const three = arrangeGallery(nine, nine.furniture[0], GALLERY_LAYOUTS[0]);
    expect(three).toHaveLength(4);
    expect(three).toContain(nine.furniture[8]);
    expect(three[0].id).toBe(f.id);
  });
  it("frames them alike and fills them with photos by shape", () => {
    const { f, r } = start();
    const g = { ...r, furniture: arrangeGallery(r, f, GALLERY_LAYOUTS[6]) };
    const first = { ...g.furniture[0], color: "#123456", params: { ...g.furniture[0].params, frameDesign: undefined, frameCm: 2 } };
    g.furniture[0] = first;
    const alike = { ...g, furniture: frameAlike(g, first) };
    for (const o of alike.furniture) expect([o.color, o.params.frameCm, o.params.frameDesign]).toEqual(["#123456", 2, undefined]);
    const filled = fillGallery(alike, first, [{ key: "wide", aspect: 1.6 }, { key: "tall", aspect: 0.6 }]);
    const by = (k: string) => filled.find((o) => o.params.artImageKey === k)!;
    expect(by("wide").widthCm / by("wide").heightCm).toBeGreaterThan(by("tall").widthCm / by("tall").heightCm);
    expect(galleryOf(alike, first)).toHaveLength(7);
  });
});
