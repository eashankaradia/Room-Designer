import { beforeEach, describe, expect, it } from "vitest";
import { createFeature, createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { validateFeatures } from "../src/lib/geometry/validation";
import { evenSpacing } from "../src/lib/geometry/wallSpace";
import { useProjectStore } from "../src/lib/store/projectStore";
import type { ArchitecturalFeature, FeatureType, Room } from "../src/lib/types";

const blank = (over: Partial<Room> = {}): Room => ({ ...createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Kitchen" }), ...over });
const add = (room: Room, type: FeatureType, wall = "north", patch: Partial<ArchitecturalFeature> = {}): Room => ({
  ...room,
  features: [...room.features, { ...createFeature(type, wall, room), ...patch } as ArchitecturalFeature],
});
const spans = (r: Room) => r.features.map((f) => [f.offsetCm, f.widthCm]);

describe("several windows on one wall", () => {
  it("puts the first in the middle and each one after it in the clear", () => {
    let r = add(blank(), "window");
    expect(spans(r)).toEqual([[190, 120]]);
    r = add(add(r, "window"), "window");
    expect(spans(r)).toEqual([[190, 120], [345, 120], [35, 120]]);
    expect(validateFeatures(r)).toEqual([]);
  });

  it("makes a new window narrower when the gaps are small", () => {
    const r = add(add(blank({ lengthCm: 300 }), "window"), "window");
    expect(spans(r)[1]).toEqual([220, 70]);
    expect(validateFeatures(r)).toEqual([]);
  });

  it("keeps clear of doors but not of a radiator under it", () => {
    const door = add(add(blank(), "door", "north", { offsetCm: 210 }), "window");
    expect(validateFeatures(door)).toEqual([]);
    expect(spans(add(add(blank(), "radiator"), "window"))[1]).toEqual([190, 120]);
  });

  it("still adds one to a full wall, and says that it overlaps", () => {
    const r = add(add(blank({ lengthCm: 130 }), "window"), "window");
    expect(r.features).toHaveLength(2);
    expect(validateFeatures(r).some((w) => w.kind === "overlap")).toBe(true);
  });

  it("puts a bay window beside a window", () => {
    expect(validateFeatures(add(add(blank(), "window"), "bayWindow"))).toEqual([]);
  });

  it("evens out the gaps, unless a door is in the way or one is locked", () => {
    const two = add(add(blank(), "window"), "window");
    expect([...evenSpacing(two, "north")!.values()]).toEqual([86.7, 293.3]);
    expect(evenSpacing(add(blank(), "window"), "north")).toBeNull();
    expect(evenSpacing(add(two, "door", "north", { offsetCm: 100 }), "north")).toBeNull();
    expect(evenSpacing({ ...two, features: two.features.map((f) => ({ ...f, locked: true })) }, "north")).toBeNull();
  });

  describe("in the app", () => {
    const store = () => useProjectStore.getState();
    beforeEach(() => useProjectStore.setState({ rooms: [add(blank(), "window")] }));

    it("copies a window to the right, then to wherever there is room", () => {
      const { id, features } = store().rooms[0];
      store().duplicateFeature(id, features[0].id);
      store().duplicateFeature(id, features[0].id);
      expect(spans(store().rooms[0])).toEqual([[190, 120], [320, 120], [35, 120]]);
      expect(validateFeatures(store().rooms[0])).toEqual([]);
    });

    it("moves the windows up for a copy the same size when no gap is wide enough", () => {
      const { id, features } = store().rooms[0];
      store().duplicateFeature(id, features[0].id);
      store().spaceWindows(id, "north");
      store().duplicateFeature(id, features[0].id);
      expect(spans(store().rooms[0])).toEqual([[35, 120], [345, 120], [190, 120]]);
      useProjectStore.temporal.getState().undo();
      expect(spans(store().rooms[0])).toEqual([[86.7, 120], [293.3, 120]]);
    });

    it("makes the copy narrower when they can't move", () => {
      const { id, features } = store().rooms[0];
      store().duplicateFeature(id, features[0].id);
      store().spaceWindows(id, "north");
      store().updateFeature(id, features[0].id, { locked: true });
      store().duplicateFeature(id, features[0].id);
      const [a, b, c] = store().rooms[0].features;
      expect([a.offsetCm, b.offsetCm]).toEqual([86.7, 293.3]);
      expect(c.widthCm).toBeLessThan(120);
      expect(validateFeatures(store().rooms[0])).toEqual([]);
    });

    it("spaces them evenly in one step", () => {
      const { id, features } = store().rooms[0];
      store().duplicateFeature(id, features[0].id);
      store().spaceWindows(id, "north");
      expect(spans(store().rooms[0])).toEqual([[86.7, 120], [293.3, 120]]);
      useProjectStore.temporal.getState().undo();
      expect(spans(store().rooms[0])).toEqual([[190, 120], [320, 120]]);
    });
  });
});
