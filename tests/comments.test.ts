import { describe, expect, it } from "vitest";
import { createFeature, createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import * as D from "../src/lib/designs";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import { commentPins, selectionOf, targetName, targetOf, whenSaid } from "../src/lib/share/commentTarget";
import type { CommentTarget, RoomComment } from "../src/lib/share/comments";
import type { Room } from "../src/lib/types";

const empty = createRoom("p", DEFAULT_ROOM_INPUT);
const sofa = placementFromPreset(PRESETS.find((p) => p.category === "sofa")!, empty);
const door = createFeature("door", "north", empty);
const room: Room = { ...empty, furniture: [sofa], features: [door] };
const wall: CommentTarget = { kind: "wall", id: "north" };
const onSofa: CommentTarget = { kind: "furniture", id: sofa.id };
let n = 0;
const said = (target: CommentTarget, more: Partial<RoomComment> = {}): RoomComment => ({ id: `c${n++}`, roomId: room.id, designId: room.activeDesignId, target, author: "Mum", body: "Hm", at: "", mine: false, ...more });

describe("what a comment is about", () => {
  it("names it in plain words", () => {
    expect(targetName(room, onSofa)).toBe("the sofa");
    expect(targetName(room, wall)).toBe("the north wall");
    expect(targetName(room, { kind: "feature", id: door.id })).toBe("the door");
    expect(targetName(room, { kind: "room", id: null })).toBe("the room");
    expect(targetName(room, { kind: "furniture", id: "gone" })).toBeNull();
    expect(targetName(room, { kind: "wall", id: "gone" })).toBeNull();
  });

  it("still names a piece from a design that isn't on screen", () => {
    const first = room.activeDesignId;
    const other = D.addDesign(room, "Empty", "current").room;
    const cleared = { ...other, furniture: [] };
    expect(targetName(cleared, onSofa, first)).toBe("the sofa");
    expect(targetName(cleared, onSofa)).toBeNull();
  });

  it("goes from a selection and back", () => {
    for (const t of [onSofa, wall, { kind: "feature", id: door.id } as CommentTarget]) expect(targetOf(selectionOf(t))).toEqual(t);
    expect(targetOf(null)).toEqual({ kind: "room", id: null });
  });
});

describe("pins", () => {
  it("puts one pin above each thing, with how many comments it has", () => {
    const pins = commentPins(room, [said(onSofa), said(onSofa), said(wall), said({ kind: "room", id: null }), said(onSofa, { roomId: "elsewhere" }), said({ kind: "furniture", id: "gone" })]);
    expect(pins.map((p) => [p.target.kind, p.count])).toEqual([["furniture", 2], ["wall", 1]]);
    expect(pins[0].at[0]).toBe(sofa.xCm);
    expect(pins[0].at[1]).toBeGreaterThan(sofa.heightCm);
  });

  it("leaves out furniture commented on in another design, but not walls", () => {
    expect(commentPins(room, [said(onSofa, { designId: "other" }), said(wall, { designId: "other" })]).map((p) => p.target.kind)).toEqual(["wall"]);
  });
});

it("says when in words", () => {
  const now = Date.parse("2026-12-24T12:00:00Z");
  const ago = (min: number) => whenSaid(new Date(now - min * 60000).toISOString(), now);
  expect([ago(0), ago(5), ago(61), ago(180)]).toEqual(["just now", "5 min ago", "an hour ago", "3 hours ago"]);
  expect(ago(3 * 1440)).toMatch(/21/);
});
