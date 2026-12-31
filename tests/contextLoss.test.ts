import { describe, expect, it } from "vitest";
import { MOST_LOSSES, recentLosses } from "@/components/ui/SafeBoundary";

describe("a 3D view the device keeps giving up on", () => {
  it("counts only losses close together", () => {
    const quick = [0, 5_000, 10_000].reduce<number[]>(recentLosses, []);
    expect(quick.length).toBe(MOST_LOSSES);
    const slow = [0, 90_000, 180_000].reduce<number[]>(recentLosses, []);
    expect(slow).toEqual([180_000]);
  });
});
