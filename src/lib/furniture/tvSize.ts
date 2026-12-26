/**
 * Real-world size of a 16:9 TV from its diagonal: panel plus a slim bezel; on a
 * stand it gains about 7 cm of height and 25 cm of footprint depth.
 */
export function tvSize(inches: number, mount: "wall" | "stand" | "arm") {
  const diag = inches * 2.54;
  const w = diag * (16 / Math.hypot(16, 9)) + 2;
  const h = diag * (9 / Math.hypot(16, 9)) + 2;
  return {
    widthCm: Math.round(w * 10) / 10,
    heightCm: Math.round((h + (mount === "stand" ? 7 : 0)) * 10) / 10,
    // a pull-out bracket folded flat still holds the TV a little further off the wall
    depthCm: mount === "stand" ? 25 : mount === "arm" ? 10 : 6,
  };
}
