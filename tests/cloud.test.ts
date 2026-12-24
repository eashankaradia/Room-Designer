import { describe, expect, it } from "vitest";
import { diff, emptySnapshot, homeToOpen, isEmpty, keepSame, mergeFirst, snapshot, type Doc } from "../src/lib/cloud/rows";

const doc = (over: Partial<Doc> = {}): Doc => ({ projects: [], rooms: [], products: [], schemes: [], inspiration: [], ...over });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const room = (id: string, name = id): any => ({ id, name, projectId: "h1" });

describe("cloud rows", () => {
  it("uploads everything the first time and nothing when unchanged", () => {
    const d = doc({ projects: [{ id: "h1", name: "Home" } as never], rooms: [room("r1")] });
    expect(diff(emptySnapshot(), d).count).toBe(2);
    expect(diff(snapshot(d), d).count).toBe(0);
  });

  it("sends only the changed room and deletes removed ones", () => {
    const before = doc({ rooms: [room("r1"), room("r2")] });
    const after = doc({ rooms: [room("r1", "Lounge")] });
    const d = diff(snapshot(before), after);
    expect(d.upserts.rd_rooms.map((r) => r.id)).toEqual(["r1"]);
    expect(d.upserts.rd_rooms[0].home_id).toBe("h1");
    expect(d.deletes.rd_rooms).toEqual(["r2"]);
  });

  it("keeps this device's own objects where the account says the same in another order", () => {
    const local = doc({ rooms: [room("r1"), room("r2")] });
    const shuffled = (r: object) => Object.fromEntries(Object.entries(r).reverse()) as never;
    const same = keepSame(local, doc({ rooms: local.rooms.map(shuffled) }));
    expect(same.rooms).toBe(local.rooms);
    // one changed elsewhere: only that one is replaced
    const theirs = keepSame(local, doc({ rooms: [shuffled(local.rooms[0]), room("r2", "Lounge")] }));
    expect(theirs.rooms[0]).toBe(local.rooms[0]);
    expect(theirs.rooms[1].name).toBe("Lounge");
    expect(diff(snapshot(theirs), theirs).count).toBe(0);
    // added and removed elsewhere
    expect(keepSame(local, doc({ rooms: [room("r2"), room("r3")] })).rooms.map((r) => r.id)).toEqual(["r2", "r3"]);
  });

  it("first sign-in keeps the account's copy and adds rooms only on this device", () => {
    const cloud = doc({ rooms: [room("r1", "From phone")] });
    const local = doc({ rooms: [room("r1", "Old"), room("r9")] });
    const m = mergeFirst(local, cloud);
    expect(m.rooms.map((r) => r.name)).toEqual(["From phone", "r9"]);
    expect(isEmpty(doc())).toBe(true);
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const home = (id: string, name: string): any => ({ id, name });

  it("signing in on a new device drops the empty home it started with and opens the real one", () => {
    const cloud = doc({ projects: [home("h0", "Flat"), home("h1", "43 Example Road")], rooms: [room("r1")] });
    const m = mergeFirst(doc({ projects: [home("new", "My Home")] }), cloud);
    expect(m.projects.map((p) => p.id)).toEqual(["h0", "h1"]);
    expect(homeToOpen(m, "new")).toBe("h1");
  });

  it("keeps a home made on this device if it was named or has a room, and stays on it", () => {
    const cloud = doc({ projects: [home("h1", "43 Example Road")], rooms: [room("r1")] });
    const named = mergeFirst(doc({ projects: [home("n", "Cottage")] }), cloud);
    expect(named.projects.map((p) => p.id)).toEqual(["h1", "n"]);
    expect(homeToOpen(named, "n")).toBe("n");
    const used = mergeFirst(doc({ projects: [home("u", "My Home")], rooms: [{ ...room("r2"), projectId: "u" }] }), cloud);
    expect(used.projects.map((p) => p.id)).toEqual(["h1", "u"]);
    expect(homeToOpen(used, "u")).toBe("u");
  });

  it("an empty home already saved to the account no longer hides the one with rooms", () => {
    const d = doc({ projects: [home("e", "My Home"), home("h1", "43 Example Road")], rooms: [room("r1")] });
    expect(homeToOpen(d, "e")).toBe("h1");
    expect(homeToOpen(doc({ projects: [home("e", "My Home")] }), "e")).toBe("e");
    expect(homeToOpen(doc(), null)).toBeNull();
  });
});
