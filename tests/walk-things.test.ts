import { beforeEach, describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { WINDOW_OPEN, roomToOpen, windowOpens } from "../src/lib/doorSwing";
import { interactionOf, targetNamed, type Target } from "../src/lib/interactions";
import { useProjectStore } from "../src/lib/store/projectStore";
import type { ArchitecturalFeature, DoorFeature, FurniturePlacement, Room, WindowFeature } from "../src/lib/types";
import { pace } from "../src/lib/walk";
import { held } from "../src/components/viewport/WalkPads";

const base = (): Room => ({ ...createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Lounge", lengthCm: 500, widthCm: 400 }), features: [], furniture: [] });
const piece = (id: string, xCm: number, zCm: number, more: Partial<FurniturePlacement> = {}): FurniturePlacement => ({ ...placementFromPreset(PRESETS.find((p) => p.id === id)!, base()), id, xCm, zCm, ...more });
const door = (more: Partial<DoorFeature> = {}): DoorFeature => ({ id: "door", type: "door", label: "Door", wall: "north", offsetCm: 200, elevationCm: 0, widthCm: 80, heightCm: 200, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#fff", ...more });
const pane = (more: Partial<WindowFeature> = {}): WindowFeature => ({ id: "win", type: "window", label: "Window", wall: "south", offsetCm: 100, elevationCm: 90, widthCm: 120, heightCm: 120, paneColumns: 2, paneRows: 1, sillDepthCm: 8, frameColor: "#fff", ...more });

const now = () => useProjectStore.getState().rooms[0];
const of = (t: Target) => interactionOf({ room: now(), rooms: useProjectStore.getState().rooms }, t);
const put = (features: ArchitecturalFeature[], furniture: FurniturePlacement[] = []) => useProjectStore.setState({ rooms: [{ ...base(), features, furniture }] });

describe("getting up to speed", () => {
  it("goes as far in a second at 10 pictures a second as at 120", () => {
    const run = (fps: number) => {
      let [speed, far] = [0, 0];
      for (let i = 0; i < fps; i++) {
        const p = pace(speed, 140, 1 / fps, 0.13);
        speed = p.speed;
        far += p.moved;
      }
      return far;
    };
    expect(run(10)).toBeCloseTo(run(120), 6);
    expect(run(60)).toBeLessThan(140);
    expect(run(60)).toBeGreaterThan(115);
  });
});

describe("the round pads", () => {
  it("holds one arrow straight out, two between them and none in the middle", () => {
    expect(held(0, -0.7)).toEqual(["up"]);
    expect(held(0.7, 0.1)).toEqual(["right"]);
    expect(held(-0.5, 0.5)).toEqual(["down", "left"]);
    expect(held(0.1, 0.1)).toEqual([]);
  });
});

describe("how far a door opens", () => {
  it("opens all the way with nothing by it, and stops at a sofa", () => {
    expect(roomToOpen({ ...base(), features: [door()] }, door())).toEqual({ value: 90, by: null });
    const sofa = piece("sofa-3", 240, 105);
    const r = roomToOpen({ ...base(), features: [door()], furniture: [sofa] }, door());
    expect(r.value).toBeLessThan(90);
    expect(r.value).toBeGreaterThanOrEqual(10);
    expect(r.by).toBe(sofa.name);
  });
});

describe("working things", () => {
  beforeEach(() => put([door(), pane({ dressing: { kind: "curtains", color: "#ccc", length: "floor", closedPct: 0, extendCm: 20, hardwareColor: "#333" } })], [piece("lamp-floor", 60, 60, { light: { on: true, kelvin: 2700, lumens: 800 } }), piece("sofa-3", 250, 300)]));

  it("switches a lamp, and offers its brightness and colour while it is on", () => {
    const lamp = now().furniture[0];
    if (!of({ on: "piece", id: lamp.id })!.abilities[0].state.includes("On")) of({ on: "piece", id: lamp.id })!.abilities[0].act!();
    const on = of({ on: "piece", id: lamp.id })!.abilities[0];
    expect(on.verb).toBe("Switch off");
    expect(on.controls.map((c) => c.label)).toEqual(["Power", "Brightness", "Colour"]);
    on.act!();
    expect(now().furniture[0].light!.on).toBe(false);
    expect(of({ on: "piece", id: lamp.id })!.abilities[0].controls).toHaveLength(1);
  });

  it("opens the door, and draws the curtains without touching the window", () => {
    of({ on: "feature", id: "door" })!.abilities[0].act!();
    expect((now().features[0] as DoorFeature).openAngleDeg).toBe(90);
    const t = targetNamed(now(), "dressing-win")!;
    of(t)!.abilities[0].act!();
    const w = now().features[1] as WindowFeature;
    expect(w.dressing!.closedPct).toBe(100);
    expect(w.openAngleDeg ?? 0).toBe(0);
  });

  it("opens the window when it is the glass that is tapped", () => {
    expect(windowOpens(pane())).toBe("casement");
    const it = of(targetNamed(now(), "pane-win")!)!;
    expect(it.abilities[0].part).toBe("window");
    it.abilities[0].act!();
    expect((now().features[1] as WindowFeature).openAngleDeg).toBe(WINDOW_OPEN.casement);
  });

  it("asks before sitting you down, and has nothing to say about a plain wall or a piece that has gone", () => {
    expect(of({ on: "piece", id: "sofa-3" })!.abilities[0].act).toBeNull();
    expect(targetNamed(now(), "wall-north")).toBeNull();
    expect(of({ on: "piece", id: "gone" })).toBeNull();
  });
});
