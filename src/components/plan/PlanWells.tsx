import { stairLayout } from "@/lib/furniture/stairs";
import { wallFrame, wallToPlan } from "@/lib/geometry/room";
import { cutsIn } from "@/lib/stairwells";
import type { Room } from "@/lib/types";
import { railed } from "@/lib/wallRail";

/** On a room's plan: the openings in its floor where stairs come up, with the steps going down in them. `line`: a thin line's width, in cm. */
export function PlanWells({ room, line }: { room: Room; line: number }) {
  return (
    <g pointerEvents="none" data-testid="plan-wells">
      {(room.wells?.up ?? []).map((w) => {
        const cuts = cutsIn(room, w.parts);
        if (!cuts.length) return null;
        const L = stairLayout(w.stair);
        const clip = `well-${room.id}-${w.stair.id}`;
        const { a, b, dir } = w.arrival;
        const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        // an arrow going down from the edge
        const at = (back: number, side: number) => `${m.x - dir.x * back - dir.z * side} ${m.z - dir.z * back + dir.x * side}`;
        return (
          <g key={w.stair.id} data-testid="plan-well">
            <clipPath id={clip}>
              {cuts.map((c, i) => <polygon key={i} points={c.map((p) => `${p.x},${p.z}`).join(" ")} />)}
            </clipPath>
            <g clipPath={`url(#${clip})`}>
              <polygon points={w.outline.map((p) => `${p.x},${p.z}`).join(" ")} fill="#fbf9f5" stroke="#2a2724" strokeWidth={line * 3} />
              <g transform={`translate(${w.stair.xCm} ${w.stair.zCm}) rotate(${w.stair.rotationDeg})`}>
                {L.treads.map((t, i) => <rect key={i} x={t.x0} y={t.z0} width={t.x1 - t.x0} height={t.z1 - t.z0} fill="none" stroke="#8a7d6d" strokeWidth={line} strokeDasharray={`${line * 5} ${line * 3}`} />)}
              </g>
              <path d={`M ${at(6, 0)} L ${at(70, 0)} M ${at(58, 7)} L ${at(70, 0)} L ${at(58, -7)}`} fill="none" stroke="#2a2724" strokeWidth={line * 1.5} />
            </g>
          </g>
        );
      })}
    </g>
  );
}

/** Where stairs arrive through a wall of the room: the wall is open there. In a handrail's opening there is no wall to open. */
export function PlanGaps({ room }: { room: Room }) {
  const t = room.wallThicknessCm;
  return (
    <g pointerEvents="none" data-testid="plan-gaps">
      {(room.wells?.gaps ?? []).filter((g) => !railed(room, g)).map((g, i) => {
        const f = wallFrame(room, g.wall);
        const pts = [wallToPlan(f, g.x0, 0), wallToPlan(f, g.x1, 0), wallToPlan(f, g.x1, -t), wallToPlan(f, g.x0, -t)];
        return <polygon key={i} points={pts.map((p) => `${p.x},${p.z}`).join(" ")} fill="#fbf9f5" stroke="#2a2724" strokeWidth={0.8} />;
      })}
    </g>
  );
}
