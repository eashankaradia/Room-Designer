import { beforeEach, describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import * as D from "../src/lib/designs";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { effectiveLevel } from "../src/lib/lighting";
import { brightRoom, hasLight, startVisitorView } from "../src/lib/share/visitorStart";
import { useProjectStore } from "../src/lib/store/projectStore";
import { useUIStore } from "../src/lib/store/uiStore";
import type { ArchitecturalFeature, Room, WindowDressing } from "../src/lib/types";

const lamp = PRESETS.find((p) => p.category === "lighting")!;
const curtains: WindowDressing = { kind: "curtains", color: "#ccc", length: "floor", closedPct: 100, extendCm: 15, hardwareColor: "#222", blind: { kind: "roller", color: "#ccc", length: "sill", closedPct: 60, extendCm: 0, hardwareColor: "#222" } };
const win = { id: "w", type: "window", label: "Window", wall: "north", offsetCm: 50, elevationCm: 90, widthCm: 120, heightCm: 120, dressing: curtains } as unknown as ArchitecturalFeature;

/** Lights off, dimmer at nothing, curtains and blind closed, in two designs. */
function darkRoom(): Room {
  const r = createRoom("p", DEFAULT_ROOM_INPUT);
  const off = { ...placementFromPreset(lamp, r), light: { on: false, lumens: 800, kelvin: 2700 } };
  return D.addDesign({ ...r, features: [win], furniture: [off], lighting: { ...r.lighting, fixtures: 0, overhead: false } }, "Second", "current").room;
}

describe("how a shared link starts", () => {
  it("turns every light on in every design, and opens curtains and the blind inside them", () => {
    const dark = darkRoom();
    const copy = structuredClone(dark);
    const r = brightRoom(dark);
    for (const c of [r, ...r.designs.filter((d) => d.furniture.length)]) expect(effectiveLevel(c.furniture[0], c.lighting)).toBeGreaterThan(0);
    const d = (r.features[0] as { dressing: WindowDressing }).dressing;
    expect([d.closedPct, d.blind!.closedPct]).toEqual([0, 0]);
    expect(dark).toEqual(copy);
  });

  it("knows a room with no lights and no daylight would be black", () => {
    const r = darkRoom();
    expect(hasLight({ ...r, features: [], furniture: [] })).toBe(false);
    expect(hasLight({ ...r, furniture: [] })).toBe(true);
    expect(hasLight({ ...r, furniture: [], lighting: { ...r.lighting, daylight: 0 } })).toBe(false);
    expect(hasLight({ ...r, features: [] })).toBe(true);
  });

  describe("the view", () => {
    const lit = { ...darkRoom(), id: "lit" };
    const bare = { ...darkRoom(), id: "bare", features: [], furniture: [] };
    const realistic = () => useUIStore.getState().settings.realisticLighting;
    const open = (activeRoomId: string) => useProjectStore.setState({ activeRoomId });
    beforeEach(() => {
      useProjectStore.setState({ rooms: [lit, bare], activeRoomId: "lit" });
      useUIStore.getState().updateSettings({ realisticLighting: false, showDimensions: true });
    });

    it("starts realistic with measurements off, but plain in a room with nothing to light it", () => {
      const stop = startVisitorView();
      expect(realistic()).toBe(true);
      expect(useUIStore.getState().settings.showDimensions).toBe(false);
      open("bare");
      expect(realistic()).toBe(false);
      open("lit");
      expect(realistic()).toBe(true);
      stop();
    });

    it("leaves it alone once the visitor has chosen", () => {
      const stop = startVisitorView();
      useUIStore.getState().updateSettings({ realisticLighting: false });
      open("bare");
      open("lit");
      expect(realistic()).toBe(false);
      stop();
    });
  });
});
