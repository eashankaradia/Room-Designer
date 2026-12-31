import { isStrips, linesOn, lineWeight } from "@/lib/glassLines";
import type { GlassLines } from "@/lib/types";
import type { Kit } from "./joinery";

type P2 = readonly [number, number];
const BAR_CM = 2.4;
const STRIP_CM = 0.9;

/** The pattern of lines on one piece of glass: bars shaped like the frame's own, `front` proud of its middle, or flat strips on both faces. */
export function drawLines(k: Record<"up" | "across" | "lead", Kit>, g: { x0: number; x1: number; y0: number; y1: number }, z: number, lines: GlassLines, heft: number, front: number) {
  const strips = isStrips(lines);
  const half = ((strips ? STRIP_CM : BAR_CM * heft) * lineWeight(lines)) / 2;
  for (const [ax, ay, bx, by] of linesOn(lines, g.x1 - g.x0, g.y1 - g.y0)) {
    const long = Math.hypot(bx - ax, by - ay);
    const [ux, uy] = [(bx - ax) / long, (by - ay) / long];
    // a little way into the frame, or on past where two of them meet
    const on = strips ? 0.1 : 0.5;
    const [x0, y0, x1, y1] = [g.x0 + ax - ux * on, g.y0 + ay - uy * on, g.x0 + bx + ux * on, g.y0 + by + uy * on];
    // no two that cross have their faces in the same plane, or they would flicker
    const back = Math.abs(uy) < 0.01 ? 0.08 : ux * uy > 0.01 ? 0.05 : ux * uy < -0.01 ? 0.11 : 0;
    const flat = (kit: Kit, w: number, deep: number) => kit.bar("z", [[x0 + uy * w, y0 - ux * w], [x1 + uy * w, y1 - ux * w], [x1 - uy * w, y1 + ux * w], [x0 - uy * w, y0 + ux * w]], z - deep, z + deep);
    if (strips) flat(k.lead, half, 0.8 - back / 2);
    else if (Math.abs(ux) > 0.01 && Math.abs(uy) > 0.01) {
      flat(k.up, half, 0.7 - back / 2);
      flat(k.up, half * 0.5, front - back);
    } else {
      const h = front - back;
      const s: P2[] = [[-half, -0.7], [-half, 0.7], [-half * 0.4, h], [half * 0.4, h], [half, 0.7], [half, -0.7], [half * 0.4, -h], [-half * 0.4, -h]];
      if (Math.abs(uy) > 0.5) k.up.bar("y", s.map(([u, v]): P2 => [x0 + u, z + v]), Math.min(y0, y1), Math.max(y0, y1));
      else k.across.bar("x", s.map(([u, v]): P2 => [z + v, y0 + u]), x0, x1);
    }
  }
}
