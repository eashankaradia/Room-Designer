import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildSeating } from "@/components/viewport/furniture/seating/buildSeating";
import { PRESETS, placementFromPreset } from "@/lib/furniture/catalog";
import { SEATING_KINDS, SEAT_LEGS, coverPatch, hasBack, legChoices, seatTop, seatingLabels, seatingLook, seatingPatch, seatingPresets, stoolHeight, type SeatingCategory } from "@/lib/furniture/seating";
import { seatsIn } from "@/lib/furniture/people";
import { swivels } from "@/lib/furniture/swivel";
import { surfaceHeight } from "@/lib/geometry/furniture";
import type { FurniturePlacement, SeatingKind } from "@/lib/types";

const place = (id: string, over: Partial<FurniturePlacement> = {}): FurniturePlacement => ({ ...placementFromPreset(PRESETS.find((p) => p.id === id)!, { lengthCm: 500, widthCm: 500, ceilingHeightCm: 240, furniture: [] }), ...over });
const with_ = (p: FurniturePlacement, patch: Partial<FurniturePlacement>): FurniturePlacement => ({ ...p, ...patch });

function sizeOf(p: FurniturePlacement) {
  const box = new THREE.Box3();
  const parts = buildSeating(p);
  for (const { geometry } of parts) {
    expect(Array.from(geometry.attributes.position.array).every(Number.isFinite)).toBe(true);
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
  }
  return { parts, box };
}

describe("dining chairs and stools", () => {
  it("offers wooden legs with a fabric seat and back, for a chair and for a stool", () => {
    for (const c of ["diningChair", "barStool"] as SeatingCategory[]) {
      const fit = seatingPresets(c).filter((p) => {
        const l = seatingLook(p);
        return l.seat === "fabric" && l.back === "fabric" && !l.metalLegs;
      });
      expect(fit.length).toBeGreaterThan(2);
    }
  });

  it("builds every design on every kind of legs to the size it says, in a few meshes", () => {
    for (const category of ["diningChair", "barStool"] as SeatingCategory[])
      for (const kind of Object.keys(SEATING_KINDS) as SeatingKind[]) {
        if (!SEATING_KINDS[kind].for.includes(category)) continue;
        const base = with_(place(category === "barStool" ? "stool-fabric-oak" : "chair-fabric-oak"), {});
        const p = with_(base, seatingPatch(base, kind));
        for (const seatLegs of legChoices(p)) {
          const q = with_(p, { params: { ...p.params, seatLegs, seatArms: true } });
          const { parts, box } = sizeOf(q);
          const name = `${category} ${kind} ${seatLegs}`;
          expect(parts.length, name).toBeLessThanOrEqual(4);
          expect(box.max.x - box.min.x, name).toBeCloseTo(q.widthCm, 1);
          expect(box.max.z - box.min.z, name).toBeCloseTo(q.depthCm, 1);
          expect(box.min.y, name).toBeGreaterThan(-1);
          expect(box.min.y, name).toBeLessThan(0.6);
          expect(Math.abs(box.max.y - q.heightCm), name).toBeLessThan(2.5);
        }
      }
    expect(Object.keys(SEAT_LEGS)).toHaveLength(8);
  });

  it("seats people, and rests things, on the top of the seat", () => {
    for (const p of [...seatingPresets("diningChair"), ...seatingPresets("barStool")]) {
      const f = place(p.id);
      expect(seatsIn({ furniture: [f] })[0].seatCm, p.id).toBe(seatTop(f));
      expect(surfaceHeight(f), p.id).toBe(seatTop(f));
    }
    // a stool with no back is all seat, even after its height is typed in
    expect(seatsIn({ furniture: [place("stool-round", { heightCm: 70 })] })[0].seatCm).toBe(70);
  });

  it("leaves chairs and stools placed before these designs as they were", () => {
    expect(seatingLook(place("dining-chair")).kind).toBe("panel");
    expect(place("dining-chair").params.seating).toBeUndefined();
    expect(seatsIn({ furniture: [place("dining-chair")] })[0].seatCm).toBe(46);
  });

  it("raises a stool with its back", () => {
    const s = place("stool-fabric-oak");
    const up = with_(s, stoolHeight(s, 75));
    expect(seatTop(up)).toBe(75);
    expect(up.heightCm - seatTop(up)).toBe(s.heightCm - seatTop(s));
    expect(with_(place("stool-round"), stoolHeight(place("stool-round"), 45)).heightCm).toBe(45);
    expect(seatingLook(with_(s, stoolHeight(s, 45))).footrest).toBe("none");
  });

  it("changes design without losing the fabric, the legs or the seat height", () => {
    const c = place("chair-fabric-oak", { color: "#aa3344" });
    const n = with_(c, seatingPatch(c, "curved"));
    expect([n.color, n.params.seatLegs, seatTop(n), n.finish?.main]).toEqual(["#aa3344", "tapered", seatTop(c), "linen"]);
    expect(n.name).toBe("Curved back chair");
    expect(with_(n, seatingPatch(n, "tub")).name).toBe("Tub chair");
    // a plain chair turns into the design as it comes
    const old = place("dining-chair");
    const padded = with_(old, seatingPatch(old, "panel"));
    expect(padded.name).toBe("Fabric chair, oak legs");
    expect(seatingLabels(padded).main).toBe("Seat & back fabric");
    expect(with_(place("dining-chair", { name: "Gran's chair" }), seatingPatch(place("dining-chair", { name: "Gran's chair" }), "panel")).name).toBe("Gran's chair");
  });

  it("takes the colour of the legs when the last fabric goes, and fabric again when it comes back", () => {
    const c = place("chair-spindle");
    const soft = with_(c, coverPatch(c, { seatCover: "fabric" }));
    expect(soft.finish?.main).toBe("linen");
    expect(soft.color).not.toBe(c.color);
    const bare = with_(soft, coverPatch(soft, { seatCover: "wood" }));
    expect([bare.color, bare.finish?.main]).toEqual([c.accentColor, "ash"]);
  });

  it("turns on its base when it has a swivel one", () => {
    expect(swivels(place("stool-swivel"))).toBe(true);
    expect(swivels(place("stool-round"))).toBe(false);
  });

  it("only leaves out the back of stools", () => {
    expect(hasBack(place("dining-chair"))).toBe(true);
    expect(hasBack(place("bar-stool"))).toBe(false);
    expect(hasBack(place("stool-saddle"))).toBe(false);
    expect(hasBack(place("stool-tub"))).toBe(true);
  });
});
