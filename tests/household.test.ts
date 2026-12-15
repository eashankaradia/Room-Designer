import { describe, expect, it } from "vitest";
import { designOwner, isMine, nameFromEmail } from "../src/lib/cloud/household";
import { setCurrentUserId } from "../src/lib/cloud/me";
import { productMatches } from "../src/lib/products/library";
import { addDesign } from "../src/lib/designs";
import { createRoom } from "../src/lib/defaults";
import type { Product } from "../src/lib/types";

describe("households", () => {
  it("turns an email into a first name", () => {
    expect(nameFromEmail("neelam.karadia92@gmail.com")).toBe("Neelam");
    expect(nameFromEmail("EASHAN@x.com")).toBe("Eashan");
  });

  it("works out whose a design is and what Mine keeps", () => {
    expect(designOwner({ createdBy: "n" }, "e")).toBe("n");
    expect(designOwner({}, "e")).toBe("e");
    expect(isMine(undefined, "e")).toBe(true);
    expect(isMine("n", "e")).toBe(false);
    expect(isMine("e", "e")).toBe(true);
  });

  it("stamps new designs with the signed-in account", () => {
    const room = createRoom("p1", { name: "Lounge" } as never);
    setCurrentUserId("user-n");
    const { room: next, id } = addDesign(room, "Neelam's idea", "current");
    expect(next.designs.find((d) => d.id === id)?.createdBy).toBe("user-n");
    setCurrentUserId(null);
    const { room: again, id: id2 } = addDesign(next, "Offline", "current");
    expect(again.designs.find((d) => d.id === id2)?.createdBy).toBeUndefined();
  });
});

describe("product search", () => {
  const p = { name: "Harper 3 seater sofa", retailer: "John Lewis", brand: "", category: "sofa", colours: ["Sage green"], materials: ["Velvet"], notes: "" } as unknown as Product;
  it("matches every word across name, shop, type, colour and material", () => {
    expect(productMatches(p, "")).toBe(true);
    expect(productMatches(p, "green velvet")).toBe(true);
    expect(productMatches(p, "john sofa")).toBe(true);
    expect(productMatches(p, "SOFAS")).toBe(true);
    expect(productMatches(p, "oak")).toBe(false);
  });
});

describe("staircases are architecture", async () => {
  const { addToEveryDesign, fitStairsToCeiling } = await import("../src/lib/designs");
  const { ARCHITECTURE_PRESETS, FURNITURE_PRESETS, placementFromPreset } = await import("../src/lib/furniture/catalog");
  it("are offered as architecture, not furniture, and go into every design", () => {
    expect(ARCHITECTURE_PRESETS.every((p) => p.category === "staircase")).toBe(true);
    expect(FURNITURE_PRESETS.some((p) => p.category === "staircase")).toBe(false);
    let room = createRoom("p1", { name: "Hall" } as never);
    room = addDesign(room, "Two", "current").room;
    const stairs = placementFromPreset(ARCHITECTURE_PRESETS[0], room);
    const next = addToEveryDesign(room, stairs);
    expect(next.furniture.some((f) => f.id === stairs.id)).toBe(true);
    for (const d of next.designs.filter((d) => d.id !== next.activeDesignId)) expect(d.furniture.some((f) => f.id === stairs.id)).toBe(true);
    const taller = fitStairsToCeiling({ ...next, ceilingHeightCm: 275 });
    expect(taller.furniture.find((f) => f.id === stairs.id)?.heightCm).toBe(275);
    expect(taller.designs.every((d) => d.furniture.filter((f) => f.category === "staircase").every((f) => f.heightCm === 275))).toBe(true);
  });
});

describe("plans leave out accessories standing on pieces", () => {
  it("hides a table lamp on a side table but keeps a floor plant and the table", async () => {
    const { sitsOnAPiece } = await import("../src/lib/geometry/furniture");
    expect(sitsOnAPiece({ category: "lighting", params: { lamp: "table" }, heightCm: 45, elevationCm: 55 } as never)).toBe(true);
    expect(sitsOnAPiece({ category: "cushion", params: {}, heightCm: 45, elevationCm: 45 } as never)).toBe(true);
    expect(sitsOnAPiece({ category: "plant", params: {}, heightCm: 40, elevationCm: 0 } as never)).toBe(false);
    expect(sitsOnAPiece({ category: "sideTable", params: {}, heightCm: 55, elevationCm: 0 } as never)).toBe(false);
  });
});
