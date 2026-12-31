import { POST_CM, railColours, type RailLayout } from "@/lib/furniture/stairRail";
import { wallFrame, wallToPlan } from "@/lib/geometry/room";
import type { BalconyFeature, RailingFeature, Room } from "@/lib/types";
import { balconyLayout, isJuliet, railingLayout } from "@/lib/wallRail";

/** A handrail where a wall was, or a balcony, on a plan: the opening or the balcony's floor, and the rail with its posts. `line`: a thin line's width, in cm. `paper`: what the plan is drawn on, where a wall is already drawn under the rail. */
export function PlanRail({ room, f, stroke, line, paper = "transparent" }: { room: Room; f: RailingFeature | BalconyFeature; stroke: string; line: number; paper?: string }) {
  const t = room.wallThicknessCm;
  const frame = wallFrame(room, f.wall);
  const P = (u: number, n: number) => wallToPlan(frame, u, n);
  const poly = (x0: number, x1: number, z0: number, z1: number) => [P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)].map((p) => `${p.x},${p.z}`).join(" ");
  const layout: RailLayout = f.type === "railing" ? railingLayout(room, f, t) : balconyLayout(f, t);
  const { rail } = railColours(f.rail.params, f.rail.accentColor);
  const [x0, x1] = [f.offsetCm, f.offsetCm + f.widthCm];
  return (
    <g data-testid={`plan-${f.type}`}>
      {f.type === "railing" && <polygon points={poly(x0, x1, 0, -t)} fill={paper} />}
      {f.type === "balcony" && !isJuliet(f) && <polygon points={poly(x0, x1, -t, -t - f.depthCm)} fill={f.floorColor} fillOpacity={0.45} stroke={stroke} strokeWidth={line} />}
      {layout.banisters.map((r, i) => {
        const [a, b] = [P(r.at.x + r.dir.x * r.s0, r.at.z + r.dir.z * r.s0), P(r.at.x + r.dir.x * r.s1, r.at.z + r.dir.z * r.s1)];
        return (
          <g key={i}>
            <line x1={a.x} y1={a.z} x2={b.x} y2={b.z} stroke={stroke} strokeWidth={5 + line * 2} />
            <line x1={a.x} y1={a.z} x2={b.x} y2={b.z} stroke={rail} strokeWidth={5} />
          </g>
        );
      })}
      {layout.posts.map((q, i) => <polygon key={i} points={poly(q.x - POST_CM / 2, q.x + POST_CM / 2, q.z - POST_CM / 2, q.z + POST_CM / 2)} fill={f.rail.accentColor} stroke={stroke} strokeWidth={line} />)}
    </g>
  );
}
