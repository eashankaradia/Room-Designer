import { beforeEach, describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "@/lib/defaults";
import { fitStairsToCeiling } from "@/lib/designs";
import { addMenuSections, searchAddMenu, sectionItems } from "@/lib/furniture/addMenu";
import { FURNITURE_PRESETS, GARDEN_PRESETS, PRESETS, hangsOnWall, placementFromPreset, presetsFor } from "@/lib/furniture/catalog";
import { HOME_SYSTEMS } from "@/lib/furniture/homeSystems";
import { analyseLayout } from "@/lib/geometry/furniture";
import { isWallPiece } from "@/lib/geometry/drag";
import { isShining } from "@/lib/lighting";
import { useProjectStore } from "@/lib/store/projectStore";
import { switchedLights, tapSwitch } from "@/lib/tapSwitch";
import type { FurniturePlacement, Room } from "@/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Room" });
const add = (r: Room, id: string, patch: Partial<FurniturePlacement> = {}) => {
  const p = { ...placementFromPreset(PRESETS.find((x) => x.id === id)!, r), ...patch };
  r.furniture.push(p);
  return p;
};

describe("switches, heating and the smart home", () => {
  let r: Room;
  beforeEach(() => {
    r = room();
  });

  it("works every light in the room from its wall switch", () => {
    const sw = add(r, "household-lightSwitch");
    expect(switchedLights(sw, r)).toBeNull(); // nothing to switch yet
    const lamps = [add(r, FURNITURE_PRESETS.find((p) => p.params.lamp === "pendant")!.id), add(r, FURNITURE_PRESETS.find((p) => p.params.lamp === "floor")!.id)];
    useProjectStore.setState({ rooms: [r], activeRoomId: r.id } as never);
    const now = () => useProjectStore.getState().rooms.find((x) => x.id === r.id)!;
    const shining = () => lamps.map((l) => { const n = now(); return isShining(n.furniture.find((f) => f.id === l.id)!, n.lighting); });
    if (switchedLights(sw, now())) expect(tapSwitch(r.id, sw.id)).toBe(true);
    expect(shining()).toEqual([false, false]);
    expect(tapSwitch(r.id, sw.id)).toBe(true);
    expect(shining()).toEqual([true, true]);
    expect(tapSwitch(r.id, sw.id)).toBe(true);
    expect(shining()).toEqual([false, false]);
  });

  it("puts wall pieces on a wall and ceiling pieces against the ceiling", () => {
    for (const d of HOME_SYSTEMS) {
      const p = add(room(), `household-${d.kind}`);
      if (d.wallAtCm) {
        expect(isWallPiece(p), d.kind).toBe(true);
        expect(p.elevationCm, d.kind).toBe(d.wallAtCm);
      } else if (d.toCeiling) expect([p.elevationCm, p.heightCm], d.kind).toEqual([0, r.ceilingHeightCm]);
      else if (d.onCeiling) expect(p.elevationCm + p.heightCm, d.kind).toBeCloseTo(r.ceilingHeightCm);
      else expect(p.elevationCm, d.kind).toBe(0);
    }
  });

  it("keeps ceiling pieces against a ceiling that moves, in every design", () => {
    const hatch = add(r, "household-loftHatch");
    const ladder = add(r, "household-loftLadder");
    const chair = add(r, FURNITURE_PRESETS.find((p) => p.category === "diningChair")!.id);
    r.designs = r.designs.map((d) => ({ ...d, furniture: r.furniture }));
    const taller = fitStairsToCeiling({ ...r, ceilingHeightCm: 310 });
    for (const list of [taller.furniture, ...taller.designs.map((d) => d.furniture)]) {
      const of = (id: string) => list.find((f) => f.id === id)!;
      expect(of(hatch.id).elevationCm + of(hatch.id).heightCm).toBe(310);
      expect(of(ladder.id)).toMatchObject({ elevationCm: 0, heightCm: 310 });
      expect(of(chair.id)).toEqual(chair);
    }
  });

  it("says nothing about a socket behind a sofa or a switch beside the door", () => {
    const sofa = add(r, FURNITURE_PRESETS.find((p) => p.category === "sofa")!.id, { xCm: 200, zCm: 48, rotationDeg: 0 });
    const socket = add(r, "household-plugSocketDouble", { xCm: 200, zCm: 0.75, rotationDeg: 0 });
    const smoke = add(r, "household-smokeAlarm", { xCm: sofa.xCm, zCm: sofa.zCm });
    expect(analyseLayout(r).filter((i) => i.ids.includes(socket.id) || i.ids.includes(smoke.id))).toEqual([]);
  });

  it("offers them in the Add menu under names people use", () => {
    const sections = addMenuSections(false);
    const listed = new Set(sections.flatMap(sectionItems).map((p) => p.id));
    for (const d of HOME_SYSTEMS) expect(listed.has(`household-${d.kind}`), d.kind).toBe(true);
    const found = (q: string) => JSON.stringify(searchAddMenu(sections, q));
    for (const [q, id] of [["light switch", "household-lightSwitch"], ["plug", "household-plugSocketDouble"], ["thermostat", "household-thermostat"], ["doorbell", "household-videoIntercom"], ["water heater", "household-waterHeater"], ["loft hatch", "household-loftHatch"], ["attic hole", "household-loftHatch"], ["outlet", "household-plugSocket"], ["smoke", "household-smokeAlarm"], ["air con", "household-airCon"]])
      expect(found(q).includes(`"${id}"`), q).toBe(true);
  });

  it("offers outdoor fittings and the new lights in a garden", () => {
    const ids = presetsFor(true).map((p) => p.id);
    for (const k of ["outdoorTap", "outdoorSocket", "meterBox", "alarmBox"]) expect(ids).toContain(`household-${k}`);
    expect(ids).not.toContain("household-thermostat");
    const wall = (id: string) => hangsOnWall(GARDEN_PRESETS.find((p) => p.id === id)!);
    expect(["flood", "coach", "step", "deck", "post"].map((k) => wall(`garden-light-${k}`))).toEqual([true, true, true, false, false]);
  });
});
