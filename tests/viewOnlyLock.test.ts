import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import * as D from "../src/lib/designs";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { lightOf } from "../src/lib/lighting";
import { useProjectStore } from "../src/lib/store/projectStore";

const lamp = PRESETS.find((p) => p.category === "lighting")!;
const at = (pathname: string) => vi.stubGlobal("window", { location: { pathname, origin: "" } });
const room = () => useProjectStore.getState().rooms[0];

/** A room whose design on screen was locked by its owner; nobody is signed in here. */
beforeEach(() => {
  const r = createRoom("p", DEFAULT_ROOM_INPUT);
  const locked = D.setDesignLock({ ...r, furniture: [placementFromPreset(lamp, r)] }, r.activeDesignId, true, "u-owner");
  useProjectStore.setState({ rooms: [locked], activeRoomId: locked.id });
});
afterEach(() => vi.unstubAllGlobals());

describe("a locked design on a view-only link", () => {
  beforeEach(() => at("/s/00000000-0000-4000-8000-000000000001"));

  it("lets a visitor switch the lights and change the time of day", () => {
    const { switchLights, setLighting } = useProjectStore.getState();
    const was = lightOf(room().furniture[0]).on;
    switchLights(room().id, null, !was);
    expect(lightOf(room().furniture[0]).on).toBe(!was);
    setLighting(room().id, { ...room().lighting, daylight: 0 });
    expect(room().lighting.daylight).toBe(0);
  });

  it("still refuses every other change", () => {
    const before = room();
    const s = useProjectStore.getState();
    s.deleteFurniture(before.id, before.furniture[0].id);
    s.updateFurniture(before.id, before.furniture[0].id, { xCm: before.furniture[0].xCm + 50 });
    s.updateRoom(before.id, { name: "Mine now" });
    expect(room()).toBe(before);
  });
});

it("in the app, a design someone else locked still keeps its lights as they are", () => {
  at("/");
  const before = room();
  useProjectStore.getState().switchLights(before.id, null, !lightOf(before.furniture[0]).on);
  expect(room().furniture).toEqual(before.furniture);
});
