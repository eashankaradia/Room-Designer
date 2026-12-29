import { describe, expect, it } from "vitest";
import { blackedOut, canBlackOut, choiceOf, isSealed, readChoice } from "../src/lib/blackout";
import { DRESSING_BLOCK, dressingOpenness, glazing } from "../src/lib/daylight";
import { createRoom, DEFAULT_ROOM_INPUT, defaultDressing } from "../src/lib/defaults";
import { daylightField } from "../src/lib/realisticLight";
import type { Room, WindowDressing, WindowDressingKind, WindowFeature } from "../src/lib/types";

const KINDS = (Object.keys(DRESSING_BLOCK) as WindowDressingKind[]).filter(canBlackOut);
const shut = (kind: WindowDressingKind, more: Partial<WindowDressing> = {}) => ({ ...defaultDressing(kind, undefined, true), closedPct: 100, ...more });
const roomWith = (dressing: WindowDressing): Room => ({
  ...createRoom("p", DEFAULT_ROOM_INPUT),
  features: [{ id: "w", type: "window", label: "Window 1", wall: "south", offsetCm: 100, elevationCm: 90, widthCm: 160, heightCm: 120, paneColumns: 2, paneRows: 1, sillDepthCm: 10, frameColor: "#fff", dressing } as WindowFeature],
});

describe("blackout curtains and blinds", () => {
  it("stop more light than the ordinary ones, and open fully", () => {
    expect(KINDS).toEqual(["curtains", "roman", "roller", "vertical", "pleated"]);
    for (const k of KINDS) {
      expect(dressingOpenness(shut(k)), k).toBeLessThan(dressingOpenness(shut(k, { blackout: undefined })));
      expect(dressingOpenness(shut(k, { closedPct: 0 })), k).toBe(1);
    }
  });

  it("stop everything in side channels, where they come with them", () => {
    expect(dressingOpenness(shut("roller", { sealed: true }))).toBe(0);
    expect(dressingOpenness(shut("curtains", { sealed: true }))).toBeLessThan(dressingOpenness(shut("curtains")));
    expect(isSealed(shut("roman", { sealed: true }))).toBe(false);
    expect(isSealed(shut("roller", { sealed: true, blackout: false }))).toBe(false);
  });

  it("leave a room dark by day in the realistic light", () => {
    const field = (d: WindowDressing) => daylightField(roomWith(d), "sunny").at(150, 150, 75);
    expect(field(shut("roller", { sealed: true }))).toBe(0);
    expect(field(shut("roller"))).toBeLessThan(field(shut("roller", { blackout: undefined })) / 3);
  });

  it("count behind curtains that are open", () => {
    const d: WindowDressing = { ...defaultDressing("sheers"), closedPct: 0, blind: shut("roller") };
    expect(blackedOut(d)).toBe(1);
    expect(glazing(roomWith(d)).blackout).toBe(1);
    expect(glazing(roomWith(defaultDressing("curtains"))).blackout).toBe(0);
  });

  it("change to and from blackout without losing the rest", () => {
    const mine: WindowDressing = { ...defaultDressing("curtains"), color: "#123456", extendCm: 33, hanging: "track", blind: defaultDressing("roller") };
    const { kind, blackout } = readChoice("blackout:curtains");
    const dark = defaultDressing(kind, mine, blackout);
    expect(dark).toEqual({ ...mine, blackout: true });
    expect(choiceOf(dark)).toBe("blackout:curtains");
    expect(defaultDressing("curtains", { ...dark, sealed: true })).toEqual(mine);
  });
});
