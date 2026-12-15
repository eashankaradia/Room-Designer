import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { PRESETS, placementFromPreset } from "../src/lib/furniture/catalog";
import * as D from "../src/lib/designs";
import type { Room } from "../src/lib/types";

const EASHAN = "u-eashan";
const NEELAM = "u-neelam";
const sofa = PRESETS.find((p) => p.id === "sofa-3")!;

/** A room with a starter and one design ("Eashan's idea") locked by Eashan and on screen. */
function lockedRoom(): Room {
  let r = createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Living room" });
  r = D.addDesign(r, "Eashan's idea", "starter").room;
  r = { ...r, furniture: [placementFromPreset(sofa, r)] };
  return D.setDesignLock(r, r.activeDesignId, true, EASHAN);
}

describe("locked designs", () => {
  it("locking needs an account, records who, and stores what's on screen", () => {
    const r = lockedRoom();
    const d = D.activeDesign(r);
    expect(d.lockedBy).toBe(EASHAN);
    expect(d.furniture).toHaveLength(1);
    const anon = createRoom("p", DEFAULT_ROOM_INPUT);
    expect(D.setDesignLock(anon, anon.activeDesignId, true, null)).toBe(anon);
  });

  it("only the person who locked it can unlock it", () => {
    const r = lockedRoom();
    expect(D.setDesignLock(r, r.activeDesignId, false, NEELAM)).toBe(r);
    expect(D.activeDesign(D.setDesignLock(r, r.activeDesignId, false, EASHAN)).lockedBy).toBeUndefined();
  });

  it("someone else can't move, add, delete or restyle anything in it", () => {
    const r = lockedRoom();
    const moved = { ...r, furniture: r.furniture.map((f) => ({ ...f, xCm: f.xCm + 50 })) };
    expect(D.keepLockedDesigns(r, moved, NEELAM)).toBe(r);
    expect(D.keepLockedDesigns(r, { ...r, furniture: [] }, NEELAM)).toBe(r);
    expect(D.keepLockedDesigns(r, { ...r, floorMaterial: "walnut" }, NEELAM)).toBe(r);
    expect(D.keepLockedDesigns(r, D.renameDesign(r, r.activeDesignId, "Mine now"), NEELAM)).toBe(r);
    const lockedId = r.activeDesignId;
    expect(D.keepLockedDesigns(r, D.deleteDesign(r, lockedId), NEELAM)).toBe(r);
    // nor can they quietly take the lock off
    expect(D.keepLockedDesigns(r, { ...r, designs: r.designs.map((d) => ({ ...d, lockedBy: undefined })) }, NEELAM)).toBe(r);
  });

  it("the person who locked it can still change it", () => {
    const r = lockedRoom();
    const moved = { ...r, furniture: [] };
    expect(D.keepLockedDesigns(r, moved, EASHAN)).toBe(moved);
  });

  it("when signed out, a locked design is read-only", () => {
    const r = lockedRoom();
    expect(D.activeLockedForMe(r, null)).toBe(true);
    expect(D.keepLockedDesigns(r, { ...r, furniture: [] }, null)).toBe(r);
  });

  it("someone else can switch away, come back, and make their own copy to change", () => {
    const r = lockedRoom();
    const lockedId = r.activeDesignId;
    const starter = D.baseDesign(r).id;
    const away = D.switchDesign(r, starter);
    expect(D.keepLockedDesigns(r, away, NEELAM)).toBe(away);
    const back = D.switchDesign(away, lockedId);
    expect(D.keepLockedDesigns(away, back, NEELAM)).toBe(back);

    const copy = D.addDesign(back, "Eashan's idea copy", "current");
    expect(D.keepLockedDesigns(back, copy.room, NEELAM)).toBe(copy.room);
    const mine = copy.room.designs.find((d) => d.id === copy.id)!;
    expect(mine.lockedBy).toBeUndefined();
    expect(copy.room.furniture).toHaveLength(1);
    // their copy is theirs to change
    const edited = { ...copy.room, furniture: [] };
    expect(D.keepLockedDesigns(copy.room, edited, NEELAM)).toBe(edited);
    // and the original is untouched
    expect(D.designContent(edited, lockedId)!.furniture).toHaveLength(1);
  });

  it("other designs of the room stay editable for everyone", () => {
    const r = lockedRoom();
    const start = D.switchDesign(r, D.baseDesign(r).id);
    const edited = { ...start, floorMaterial: "walnut" as const };
    expect(D.keepLockedDesigns(start, edited, NEELAM)).toBe(edited);
  });

  it("keepLockedRooms refuses deleting a room that holds someone else's locked design", () => {
    const r = lockedRoom();
    const other = createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Hall" });
    const res = D.keepLockedRooms([r, other], [other], NEELAM);
    expect(res.roomKept).toBe(true);
    const ok = D.keepLockedRooms([r, other], [r], NEELAM);
    expect(ok.refused).toBe(false);
  });
});
