import { describe, expect, it } from "vitest";
import { ROWS, SHOWS, SLIDE_S, TRIP_S, menuAt } from "../src/lib/art/streamingMenu";

const place = (t: number) => {
  const m = menuAt(t);
  return { row: m.row + (m.down ? m.slide : 0), along: m.along + (m.down ? 0 : m.slide) };
};

describe("the streaming menu on a TV", () => {
  it("only has shows that exist, and rows long enough to scroll", () => {
    for (const row of ROWS) {
      expect(row.shows.every((s) => SHOWS[s])).toBe(true);
      expect(new Set(row.shows).size).toBe(row.shows.length);
      expect(row.along).toBeLessThan(row.shows.length);
    }
  });
  it("scrolls along every row and down through them all", () => {
    const far = ROWS.map(() => 0);
    for (let t = 0; t < TRIP_S; t += 0.05) {
      const m = menuAt(t);
      far[m.row] = Math.max(far[m.row], m.along);
    }
    expect(far).toEqual(ROWS.map((row) => row.along));
  });
  it("never jumps, also when it starts again at the top", () => {
    for (let t = 0; t < TRIP_S * 2; t += 0.01) {
      const a = place(t);
      const b = place(t + 0.01);
      const down = (b.row - a.row + ROWS.length) % ROWS.length;
      expect(Math.min(down, ROWS.length - down)).toBeLessThan(0.1);
      // going down lands on the start of the next row
      if (Math.floor(a.row) === Math.floor(b.row) && !menuAt(t).down) expect(Math.abs(b.along - a.along)).toBeLessThan(0.1);
    }
  });
  it("keeps still most of the time, so a phone can rest, and says for how long", () => {
    let still = 0;
    let n = 0;
    for (let t = 0.003; t < TRIP_S; t += 0.01, n++) {
      const m = menuAt(t);
      if (!m.still) continue;
      still++;
      expect(m.slide).toBe(0);
      expect(menuAt(t + m.still + SLIDE_S / 2).slide).toBeGreaterThan(0.5);
    }
    expect(still / n).toBeGreaterThan(0.6);
  });
});
