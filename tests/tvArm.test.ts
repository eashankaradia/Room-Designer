import { describe, expect, it } from "vitest";
import { createRoom } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { ARM_PIVOT_CM, armLines, maxOut, maxTurn, pulledSetting, tvPose } from "../src/lib/furniture/tvArm";
import { mountTvAs, mountTvOnWall, turnToFace, tvMountKind } from "../src/lib/furniture/tvMount";
import { analyseLayout, footprintParts } from "../src/lib/geometry/furniture";
import { defaultRoomLighting } from "../src/lib/lighting";
import { emittersOf } from "../src/lib/lightMap";
import { inTheWay } from "../src/lib/people/floor";
import type { FurniturePlacement, ProceduralParams, Room } from "../src/lib/types";

const room = (furniture: FurniturePlacement[] = []): Room => ({ ...createRoom("p", { name: "Living", lengthCm: 500, widthCm: 400, ceilingHeightCm: 240 } as Parameters<typeof createRoom>[1]), features: [], furniture });
const make = (id: string, over: Partial<FurniturePlacement> = {}) => ({ ...placementFromPreset(PRESETS.find((p) => p.id === id)!, room()), id, ...over });
/** A 65" TV in the middle of a wall, on a pull-out bracket. */
const armTv = (params: Partial<ProceduralParams> = {}, wall = "north") => {
  const tv = make("tv-65-arm");
  const on = { ...tv, ...mountTvOnWall(tv, room(), { wall }).patch };
  return { ...on, params: { ...on.params, ...params } };
};
const points = (p: FurniturePlacement) => footprintParts(p).flat();

describe("pull-out TV brackets", () => {
  it("swaps the bracket without moving the TV along or off the wall", () => {
    for (const wall of ["north", "east", "south", "west"]) {
      const flat = { ...make("tv-65-wall"), ...mountTvOnWall(make("tv-65-wall"), room(), { wall }).patch };
      const out = { ...flat, ...mountTvAs(flat, room(), "arm") };
      expect(tvMountKind(out)).toBe("arm");
      expect(out.params.tvPulled).toBe(true);
      expect(out.elevationCm).toBe(flat.elevationCm);
      const back = { ...out, ...mountTvAs(out, room(), "wall") };
      expect([back.xCm, back.zCm, back.depthCm]).toEqual([flat.xCm, flat.zCm, flat.depthCm]);
      expect(tvPose(back)).toBeNull();
    }
  });

  it("puts the screen as far from each wall as asked", () => {
    const off: Record<string, (q: { x: number; z: number }) => number> = { north: (q) => q.z, south: (q) => 400 - q.z, west: (q) => q.x, east: (q) => 500 - q.x };
    for (const wall of Object.keys(off)) {
      const screen = footprintParts(armTv({ tvOutCm: 50 }, wall))[1].map(off[wall]);
      expect(Math.min(...screen)).toBeCloseTo(50, 0);
      expect(Math.max(...screen)).toBeCloseTo(54, 0);
    }
  });

  it("never swings a corner into the wall, whatever the size", () => {
    for (const w of [72.9, 97, 123.8, 146, 190, 219])
      for (const tvOutCm of [15, 30, 45, 70])
        for (const tvTurnDeg of [-60, 60]) {
          const tv = { ...armTv({ tvOutCm, tvTurnDeg }), widthCm: w };
          expect(Math.min(...points(tv).map((q) => q.z))).toBeGreaterThanOrEqual(-0.01);
          expect(pulledSetting(tv).outCm).toBeLessThanOrEqual(maxOut(w));
        }
    expect(maxTurn(190, 20)).toBeLessThan(maxTurn(123.8, 20));
  });

  it("keeps the folded arms behind the screen and joined at both ends", () => {
    const tv = armTv({ tvPulled: false });
    for (const line of armLines(tv, null)) for (const [x] of line) expect(Math.abs(x)).toBeLessThan(tv.widthCm / 2);
    for (const line of armLines(armTv({ tvOutCm: 70 }), tvPose(armTv({ tvOutCm: 70 })))) expect(Math.abs(line[2][0])).toBe(ARM_PIVOT_CM);
  });

  it("turns to face a seat, and stops where the bracket does", () => {
    const tv = armTv({ tvOutCm: 60 });
    expect(turnToFace(tv, { xCm: 250, zCm: 350 })).toBe(0);
    const left = turnToFace(tv, { xCm: 100, zCm: 300 });
    expect(left).toBeGreaterThan(20);
    expect(turnToFace(tv, { xCm: 400, zCm: 300 })).toBe(-left);
    expect(turnToFace(tv, { xCm: 0, zCm: 60 })).toBe(maxTurn(tv.widthCm, 60));
    // the turned screen really points at it
    const turned = { ...tv, params: { ...tv.params, tvOn: true, tvTurnDeg: left } };
    const e = emittersOf({ furniture: [turned] }, defaultRoomLighting())[0];
    const [dx, dz] = [100 - e.x, 300 - e.z];
    expect((e.front![0] * dx + e.front![1] * dz) / Math.hypot(dx, dz)).toBeGreaterThan(0.99);
    expect(e.z).toBeCloseTo(62, -1);
  });

  it("is checked for clashes, and got round, where it is pulled out to", () => {
    const tall = make("tv-unit", { category: "bookcase", xCm: 250, zCm: 60, widthCm: 80, depthCm: 30, heightCm: 180, elevationCm: 0, rotationDeg: 0, params: {} });
    const clash = (tv: FurniturePlacement) => analyseLayout(room([tv, tall])).some((i) => i.kind === "collision");
    expect(clash(armTv({ tvOutCm: 50 }))).toBe(true);
    expect(clash(armTv({ tvPulled: false }))).toBe(false);
    expect(inTheWay(armTv())).toBe(true);
    expect(inTheWay(armTv({ tvPulled: false }))).toBe(false);
  });
});
