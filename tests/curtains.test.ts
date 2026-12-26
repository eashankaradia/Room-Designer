import { describe, expect, it } from "vitest";
import { POLE_COLOR, TRACK_COLOR, curtainSpan, curtainWidth, extendForWidth, hangingColor, maxCurtainWidth, openCurtainWidth } from "@/lib/curtains";
import { defaultDressing } from "@/lib/defaults";

const mid = { offsetCm: 140, widthCm: 120, wallCm: 400 };

describe("curtain width", () => {
  it("is centred on the window at the width asked for", () => {
    const s = curtainSpan({ extendCm: extendForWidth(200, mid) }, mid);
    expect(s).toEqual({ x0: 100, x1: 300, widthCm: 200 });
  });
  it("moves over in a corner instead of going through the wall", () => {
    const corner = { offsetCm: 10, widthCm: 120, wallCm: 400 };
    const s = curtainSpan({ hanging: "track", extendCm: 40 }, corner);
    expect(s).toEqual({ x0: 1, x1: 201, widthCm: 200 });
  });
  it("still covers a window hard up in a corner", () => {
    const s = curtainSpan({ extendCm: 0 }, { offsetCm: 0, widthCm: 120, wallCm: 400 });
    expect(s).toEqual({ x0: 0, x1: 120, widthCm: 120 });
  });
  it("goes wall to wall at most, and a track gets nearer the walls than a pole", () => {
    expect(curtainSpan({ hanging: "track", extendCm: 999 }, mid)).toEqual({ x0: 1, x1: 399, widthCm: 398 });
    expect(maxCurtainWidth({}, mid)).toBe(383);
  });
});

describe("each curtain", () => {
  it("keeps its old width when none was chosen", () => expect(openCurtainWidth({}, 200)).toBe(32));
  it("uses the chosen width when open and meets in the middle when closed", () => {
    expect(curtainWidth({ openWidthCm: 50, closedPct: 0 }, 200)).toBe(50);
    expect(curtainWidth({ openWidthCm: 50, closedPct: 100 }, 200)).toBe(100);
    expect(openCurtainWidth({ openWidthCm: 150 }, 200)).toBe(100);
  });
});

describe("pole or track", () => {
  it("swaps the starting colour but leaves a chosen one", () => {
    expect(hangingColor(POLE_COLOR, "track")).toBe(TRACK_COLOR);
    expect(hangingColor(TRACK_COLOR, "pole")).toBe(POLE_COLOR);
    expect(hangingColor("#b08d57", "track")).toBe("#b08d57");
  });
  it("stays when swapping curtains for sheers, and goes with a blind", () => {
    const c = { ...defaultDressing("curtains"), hanging: "track" as const, openWidthCm: 40 };
    expect(defaultDressing("sheers", c)).toMatchObject({ hanging: "track", openWidthCm: 40 });
    expect(defaultDressing("roller", c).hanging).toBeUndefined();
  });
});
