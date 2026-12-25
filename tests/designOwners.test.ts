import { describe, expect, it } from "vitest";
import { createRoom, DEFAULT_ROOM_INPUT } from "../src/lib/defaults";
import { designOwners } from "../src/lib/cloud/household";
import { mergeRoom } from "../src/lib/cloud/merge";
import { snapshotKey } from "../src/lib/designSnapshots";
import * as D from "../src/lib/designs";

const room = () => D.addDesign(createRoom("p", { ...DEFAULT_ROOM_INPUT, name: "Living room" }), "Lamb's design", "starter").room;

describe("whose design it is", () => {
  it("is whoever made it until someone says otherwise, and a starter room is nobody's", () => {
    expect(designOwners({ createdBy: "n" }, "e")).toEqual(["n"]);
    expect(designOwners({}, "e")).toEqual(["e"]);
    expect(designOwners({ isBase: true }, "e")).toEqual([]);
    expect(designOwners({ createdBy: "e", owners: ["n"] }, "e")).toEqual(["n"]);
    expect(designOwners({ createdBy: "e", owners: [] }, "e")).toEqual([]);
    expect(designOwners({ isBase: true, owners: ["e", "n"] }, "e")).toEqual(["e", "n"]);
  });

  it("can't be changed on a design someone else locked", () => {
    const r = D.setDesignLock(room(), room().activeDesignId, true, "e");
    const locked = D.setDesignLock(r, r.activeDesignId, true, "e");
    const after = D.setDesignOwners(locked, locked.activeDesignId, ["n"]);
    expect(D.keepLockedDesigns(locked, after, "n")).toBe(locked);
    expect(D.keepLockedDesigns(locked, after, "e")).toBe(after);
  });

  it("survives someone else changing the room at the same time", () => {
    const base = room();
    const here = D.setDesignOwners(base, base.activeDesignId, ["n"]);
    const there = D.renameDesign(base, base.activeDesignId, "Calm");
    expect(D.activeDesign(mergeRoom(base, here, there))).toMatchObject({ name: "Calm", owners: ["n"] });
  });
});

describe("pictures of designs", () => {
  it("are drawn again only when what they show changes", () => {
    const r = room();
    const id = r.activeDesignId;
    const key = snapshotKey(D.roomInDesign(r, id), []);
    const elsewhere = D.setDesignOwners(D.switchDesign(r, D.baseDesign(r).id), id, ["n"]);
    expect(snapshotKey(D.roomInDesign({ ...elsewhere, name: "Lounge" }, id), [])).toBe(key);
    expect(snapshotKey({ ...D.roomInDesign(r, id), floorMaterial: "dark-oak" }, [])).not.toBe(key);
  });
});
