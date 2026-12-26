import { describe, expect, it } from "vitest";
import { activeIssues, activeWarnings, roomNotices, withDismissed, withRestored } from "../src/lib/geometry/notices";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { createFeature, createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import type { Room } from "../src/lib/types";

const room = (): Room => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Living room" });
const sofa = (r: Room, xCm: number, zCm: number) => {
  const p = { ...placementFromPreset(PRESETS.find((x) => x.category === "sofa")!, r), xCm, zCm, rotationDeg: 0 };
  r.furniture.push(p);
  return p;
};
/** Two windows overlapping on one wall: a warning on each, about the same thing. */
const overlapping = () => {
  const r = room();
  r.features = [
    { ...createFeature("window", "north", r), id: "w1", offsetCm: 100, widthCm: 100 },
    { ...createFeature("window", "north", r), id: "w2", offsetCm: 150, widthCm: 100 },
  ];
  return r;
};
/** A sofa across two doors side by side. */
const twoDoors = () => {
  const r = room();
  r.features = [
    { ...createFeature("door", "north", r), id: "d1", offsetCm: 150, widthCm: 80 },
    { ...createFeature("door", "north", r), id: "d2", offsetCm: 250, widthCm: 80 },
  ];
  const s = sofa(r, 240, 60);
  return { r, s };
};

describe("things to look at", () => {
  it("lists an overlap of two windows once, and dismissing it clears both", () => {
    const r = overlapping();
    expect(activeWarnings(r)).toHaveLength(2);
    const { showing } = roomNotices(r);
    expect(showing).toHaveLength(1);
    r.dismissedChecks = withDismissed(r, showing);
    expect(activeWarnings(r)).toHaveLength(0);
    expect(roomNotices(r).showing).toHaveLength(0);
    expect(roomNotices(r).dismissed).toHaveLength(1);
  });

  it("a different problem with the same window still shows", () => {
    const r = overlapping();
    r.dismissedChecks = withDismissed(r, roomNotices(r).showing);
    r.features[0].elevationCm = 230;
    expect(roomNotices(r).showing.map((n) => n.message).join()).toContain("ceiling");
  });

  it("dismisses one door at a time when a piece is in the way of two", () => {
    const { r } = twoDoors();
    const doors = roomNotices(r).showing.filter((n) => n.message.includes("in the way"));
    expect(doors).toHaveLength(2);
    r.dismissedChecks = withDismissed(r, [doors[0]]);
    expect(activeIssues(r).filter((i) => i.kind === "door")).toHaveLength(1);
  });

  it("keeps what was dismissed before, and shows them again one by one", () => {
    const { r, s } = twoDoors();
    r.dismissedChecks = [`door:${s.id}`];
    expect(activeIssues(r).filter((i) => i.kind === "door")).toHaveLength(0);
    const [first] = roomNotices(r).dismissed;
    r.dismissedChecks = withRestored(r, first);
    expect(roomNotices(r).showing.map((n) => n.key)).toContain(first.key);
    expect(roomNotices(r).dismissed).toHaveLength(1);
  });
});
