import { wallsOf } from "@/lib/geometry/shape";
import { FAR_PAVEMENT_CM, kerbDrop, streetOf } from "@/lib/garden/street";
import type { Room } from "@/lib/types";

/** The road and pavement past a front garden or driveway, in the place's own plan coordinates (cm). */
export function StreetPlan({ room, rooms, beyond, dataSelect }: { room: Room; rooms: Room[]; beyond: number; dataSelect?: string }) {
  const run = streetOf(room, rooms, beyond);
  const w = run && wallsOf(room).find((x) => x.id === run.side);
  if (!run || !w) return null;
  const turn = (Math.atan2(w.dir.z, w.dir.x) * 180) / Math.PI;
  const L = run.to - run.from;
  const mid = (run.kerb + run.farKerb) / 2;
  const row = (out0: number, out1: number, fill: string) => <rect x={run.from} y={-out1} width={L} height={out1 - out0} fill={fill} />;
  return (
    <g transform={`translate(${w.a.x} ${w.a.z}) rotate(${turn})`} data-testid="street-plan" data-select={dataSelect} className={dataSelect ? "cursor-pointer" : undefined}>
      {run.kerb > 0 && row(0, run.kerb, "#d9d5cc")}
      {row(run.kerb, run.farKerb, "#a3a3a4")}
      {row(run.farKerb, run.farKerb + FAR_PAVEMENT_CM, "#d9d5cc")}
      {run.farKerb - run.kerb >= 450 && <line x1={run.from} x2={run.to} y1={-mid} y2={-mid} stroke="#f4f2ec" strokeWidth={10} strokeDasharray="200 400" />}
      {[run.kerb, run.farKerb].map((o) => <line key={o} x1={run.from} x2={run.to} y1={-o} y2={-o} stroke="#86837c" strokeWidth={8} />)}
      {run.drops.map(([a, b], i) => kerbDrop(run, (a + b) / 2) > 0 && <line key={i} x1={a} x2={b} y1={-run.kerb} y2={-run.kerb} stroke="#e9e5db" strokeWidth={8} />)}
    </g>
  );
}
