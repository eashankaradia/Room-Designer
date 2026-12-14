import { describe, expect, it } from "vitest";
import { diff, emptySnapshot, isEmpty, mergeFirst, snapshot, type Doc } from "../src/lib/cloud/rows";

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

  it("first sign-in keeps the account's copy and adds rooms only on this device", () => {
    const cloud = doc({ rooms: [room("r1", "From phone")] });
    const local = doc({ rooms: [room("r1", "Old"), room("r9")] });
    const m = mergeFirst(local, cloud);
    expect(m.rooms.map((r) => r.name)).toEqual(["From phone", "r9"]);
    expect(isEmpty(doc())).toBe(true);
  });
});
