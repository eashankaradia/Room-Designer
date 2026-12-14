import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { againstWall } from "../src/lib/geometry/furniture";
import { seatsIn } from "../src/lib/furniture/people";
import { alongWall, distanceToWall, seatView, slideAlongWall, wallView } from "../src/lib/views";

const room = () => createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Lounge", lengthCm: 500, widthCm: 400 });

describe("views", () => {
  it("faces a wall from the far side of the room", () => {
    const r = room();
    expect(distanceToWall(r, 250, 1, 0, 1)).toBeCloseTo(399);
    const v = wallView(r, "north", 1.6)!;
    // camera beyond the south side (scene z positive), looking straight at the north wall (scene z = -2)
    expect(v.position[2]).toBeGreaterThan(2);
    expect(v.target[2]).toBeCloseTo(-2);
    expect(v.position[0]).toBeCloseTo(v.target[0]);
    expect(v.position[1]).toBeCloseTo(v.target[1]);
    expect(v.name).toBe("Facing the north wall");
  });

  it("sits on a sofa and looks the way it faces", () => {
    const r = room();
    const sofa = { ...placementFromPreset(PRESETS.find((p) => p.id === "sofa-3")!, r), xCm: 250, zCm: 350, rotationDeg: 180 };
    const seat = seatsIn({ furniture: [sofa] })[1];
    const v = seatView(r, seat);
    // facing north: the target is further north (smaller z) than the eye
    expect(v.target[2]).toBeLessThan(v.position[2]);
    expect(v.position[1]).toBeGreaterThan(1);
  });

  it("slides a piece along the wall its back is on", () => {
    const r = room();
    const unit = { ...placementFromPreset(PRESETS.find((p) => p.category === "sideboard")!, r) };
    const placed = { ...unit, ...againstWall(unit, r, "south") };
    const at = alongWall(r, placed)!;
    expect(at.wall).toBe("south");
    const moved = { ...placed, ...slideAlongWall(r, placed, "south", 20) };
    expect(alongWall(r, moved)!.leftCm).toBeCloseTo(20);
    // the south wall's left corner, seen from inside, is the east end
    expect(moved.xCm + moved.widthCm / 2).toBeCloseTo(480);
    expect(alongWall(r, { ...placed, zCm: placed.zCm - 50 })).toBeNull();
  });
});
