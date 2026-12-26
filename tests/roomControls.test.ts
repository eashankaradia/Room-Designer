import { describe, expect, it } from "vitest";
import { defaultDressing } from "@/lib/defaults";
import { changeRoom, roomControls } from "@/lib/roomControls";
import type { Room } from "@/lib/types";

const piece = (id: string, category: string, params = {}, more = {}) => ({ id, category, params, ...more });
const room = {
  features: [
    { id: "w1", type: "window", dressing: { ...defaultDressing("curtains"), closedPct: 0, blind: { ...defaultDressing("roller"), closedPct: 100 } } },
    { id: "w2", type: "window" },
    { id: "d1", type: "door", openAngleDeg: 0 },
    { id: "d2", type: "window", style: "slidingDoors", openAngleDeg: 0 },
  ],
  furniture: [piece("tv", "tv"), piece("pc", "monitor", { on: true }), piece("sofa", "sofa"), piece("pair", "curtains")],
} as unknown as Room;

describe("working the whole room at once", () => {
  it("counts what is on and open", () => {
    // the blind is down behind the curtains, so that window counts as covered
    expect(roomControls(room)).toEqual({ lights: { count: 0, on: 0 }, screens: { count: 2, on: 1 }, curtains: { count: 2, on: 1 }, doors: { count: 2, on: 0 } });
  });

  it("closes every curtain and opens every door, each as far as it goes", () => {
    const now = changeRoom(room, { curtainsOpen: false, doorsOpen: true });
    const c = roomControls(now);
    expect([c.curtains.on, c.doors.on]).toEqual([0, 2]);
    expect(now.features.map((f) => (f as { openAngleDeg?: number }).openAngleDeg)).toEqual([undefined, undefined, 90, 100]);
    expect(roomControls(changeRoom(now, { curtainsOpen: true, doorsOpen: false }))).toMatchObject({ curtains: { on: 2 }, doors: { on: 0 } });
  });

  it("leaves alone what is already so, and everything else", () => {
    const on = changeRoom(room, { screensOn: true });
    expect(roomControls(on).screens.on).toBe(2);
    expect(on.furniture[1]).toBe(room.furniture[1]);
    expect(on.furniture[2]).toBe(room.furniture[2]);
    expect(on.features).toEqual(room.features);
  });
});
