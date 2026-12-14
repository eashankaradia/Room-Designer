import { describe, expect, it } from "vitest";
import { colourName, mockupPrompt } from "../src/lib/mockup/prompt";
import { photoView } from "../src/lib/views";
import { createRoom } from "../src/lib/defaults";

describe("mock-up prompt", () => {
  it("names colours plainly", () => {
    expect(colourName("#f4f2ee")).toMatch(/white/);
    expect(colourName("#3c3e40")).toBe("charcoal");
    expect(colourName("#a3b096")).toBe("sage green");
  });
  it("tells the AI to keep the layout and lists the furniture", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const room: any = { ...createRoom("h1", { name: "Lounge", lengthCm: 500, widthCm: 320, ceilingHeightCm: 240, wallThicknessCm: 12, skirtingHeightCm: 12 } as never), furniture: [{ id: "s", category: "sofa", name: "Jax corner sofa", productId: "p1", color: "#888", accentColor: "#888", widthCm: 274, depthCm: 241, heightCm: 83, params: {} }] };
    const p = mockupPrompt(room, "Facing the north wall");
    expect(p).toMatch(/Do not add, remove or move anything/);
    expect(p).toMatch(/Jax corner sofa \(sofa\), 274×241×83 cm/);
    expect(p).toMatch(/Facing the north wall/);
  });
});

it("a photo view stands inside the room, looking at the wall", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const room: any = createRoom("h1", { name: "Lounge", lengthCm: 500, widthCm: 320, ceilingHeightCm: 240, wallThicknessCm: 12, skirtingHeightCm: 12 } as never);
  const v = photoView(room, "north")!;
  // scene z runs -1.6..1.6 m; the eye is just inside the south wall
  expect(v.position[2]).toBeGreaterThan(1.2);
  expect(v.position[2]).toBeLessThan(1.6);
  expect(v.target[2]).toBeCloseTo(-1.6);
});

it("offers a view from each inside corner of a rectangle", async () => {
  const { cornerViews } = await import("../src/lib/views");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const room: any = createRoom("h1", { name: "Lounge", lengthCm: 500, widthCm: 320, ceilingHeightCm: 240, wallThicknessCm: 12, skirtingHeightCm: 12 } as never);
  const v = cornerViews(room);
  expect(v).toHaveLength(4);
  for (const c of v) {
    expect(Math.abs(c.position[0])).toBeLessThan(2.5);
    expect(Math.abs(c.position[2])).toBeLessThan(1.6);
  }
});

it("with room photos, the prompt says which image is the layout and which are real", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const room: any = { ...createRoom("h1", { name: "Lounge", lengthCm: 500, widthCm: 320, ceilingHeightCm: 240, wallThicknessCm: 12, skirtingHeightCm: 12 } as never), furniture: [] };
  const p = mockupPrompt(room, "From the corner", 2);
  expect(p).toMatch(/Images 2 to 3 are real photos/);
  expect(p).toMatch(/layout and furniture only from image 1/);
});
