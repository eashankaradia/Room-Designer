import { describe, expect, it } from "vitest";
import { checkDimensions, parseDimensions, quantityToCm } from "../src/lib/products/dimensions";

const p = (...lines: string[]) => parseDimensions(lines);

describe("parseDimensions", () => {
  it("reads John Lewis style H x W x D", () => {
    expect(p("H55 x W200 x D40cm")).toMatchObject({ widthCm: 200, depthCm: 40, heightCm: 55 });
  });
  it("reads labelled specification rows", () => {
    expect(p("Width: 120 cm", "Depth: 40 cm", "Height: 75 cm")).toMatchObject({ widthCm: 120, depthCm: 40, heightCm: 75 });
  });
  it("reads Wayfair style number-first labels", () => {
    expect(p("Overall: 75cm H x 120cm W x 60cm D")).toMatchObject({ widthCm: 120, depthCm: 60, heightCm: 75 });
  });
  it("reads words after numbers", () => {
    expect(p("The sofa is 210cm wide, 95cm deep and 85cm high")).toMatchObject({ widthCm: 210, depthCm: 95, heightCm: 85 });
  });
  it("converts millimetres and inches", () => {
    expect(p("W 2000mm D 400mm H 550mm")).toMatchObject({ widthCm: 200, depthCm: 40, heightCm: 55 });
    expect(p('Width: 40" Depth: 20" Height: 30"')).toMatchObject({ widthCm: 101.6, depthCm: 50.8, heightCm: 76.2 });
  });
  it("ignores seat and package sizes but keeps seat height", () => {
    const r = p("Seat height: 45cm", "Package dimensions: W 220 x D 100 x H 90cm", "Dimensions: H85 x W210 x D95cm");
    expect(r).toMatchObject({ widthCm: 210, depthCm: 95, heightCm: 85, seatHeightCm: 45 });
  });
  it("uses an unlabelled triple only as a fallback, and flags the assumed order", () => {
    expect(p("Size 200 x 40 x 55 cm")).toMatchObject({ widthCm: 200, depthCm: 40, heightCm: 55, orderAssumed: true });
  });
  it("reads rug sizes", () => {
    expect(parseDimensions(["160 x 230cm"], { category: "rug" })).toMatchObject({ widthCm: 160, depthCm: 230 });
  });
  it("fills a rug's size from an unlabelled pair next to a labelled pile height", () => {
    expect(parseDimensions(["Size: 160 x 230cm", "Pile height: 1.5cm"], { category: "rug" })).toMatchObject({ widthCm: 160, depthCm: 230, heightCm: 1.5 });
  });
  it("reads IKEA style length and width", () => {
    expect(p("Length: 118 cm", "Width: 78 cm", "Height: 45 cm")).toMatchObject({ widthCm: 118, depthCm: 78, heightCm: 45 });
    expect(p("Length118 cm", "Width78 cm", "Height45 cm")).toMatchObject({ widthCm: 118, depthCm: 78, heightCm: 45 });
  });
  it("treats length as width when depth is given too", () => {
    expect(p("Length: 210cm, Depth: 95cm, Height: 85cm")).toMatchObject({ widthCm: 210, depthCm: 95, heightCm: 85 });
  });
  it("reads diameters", () => {
    expect(p("Diameter 80cm, Height 40cm")).toMatchObject({ widthCm: 80, depthCm: 80, heightCm: 40, diameterCm: 80 });
  });
  it("does not read letters inside words", () => {
    expect(p("Hand made in Wales, delivered in 2 weeks")).toEqual({});
  });
  it("flags when no unit is given", () => {
    expect(p("W200 D40 H55")).toMatchObject({ widthCm: 200, depthCm: 40, heightCm: 55, unitAssumed: true });
  });
});

describe("quantityToCm", () => {
  it("handles schema.org QuantitativeValue", () => {
    expect(quantityToCm({ value: 1200, unitCode: "MMT" })).toBe(120);
    expect(quantityToCm({ value: "75", unitText: "cm" })).toBe(75);
    expect(quantityToCm("30 in")).toBe(76.2);
  });
});

describe("checkDimensions", () => {
  it("warns about unlikely sizes without changing them", () => {
    expect(checkDimensions({ widthCm: 2000, depthCm: 90, heightCm: 85 }, "sofa")[0].message).toMatch(/centimetres/);
    expect(checkDimensions({ widthCm: 210, depthCm: 95, heightCm: 85 }, "sofa")).toEqual([]);
  });
});
