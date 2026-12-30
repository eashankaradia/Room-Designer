import type { FurniturePlacement } from "@/lib/types";
import { GARDEN_BY_KIND } from "@/lib/garden/items";
import { steppingStones } from "@/lib/garden/ground";
import { isShaped, sideWallDef, stepOutline, stepsIn, surfaceOf, wayUp } from "@/lib/garden/terrain";
import { areaPolygon, inset, outlineOf, toPlan } from "@/lib/geometry/areaShape";
import { pointInPolygon } from "@/lib/geometry/shape";
import { floorMaterial } from "@/lib/materials/floors";
import { mulberry32 } from "@/lib/materials/patterns";

/** A garden piece from above, in its own frame (cm): crowns for trees, water for ponds, a line of fence. */
export function GardenSymbol({ p, stroke, sw, thin }: { p: FurniturePlacement; stroke: string; sw: number; thin: number }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const round = p.params.shape === "round";
  const own = outlineOf(p) ? areaPolygon(p) : null;
  const outline = (fill: string, opacity: number, dash?: string) =>
    own ? (
      <polygon points={own.map((q) => `${q.x.toFixed(1)},${q.z.toFixed(1)}`).join(" ")} fill={fill} fillOpacity={opacity} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} />
    ) : round ? (
      <ellipse cx={0} cy={0} rx={w / 2} ry={d / 2} fill={fill} fillOpacity={opacity} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} />
    ) : (
      <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={fill} fillOpacity={opacity} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} />
    );
  if (p.category === "gardenWall") return outline(p.color, 1);
  if (p.category === "gardenArea") {
    const ground = p.params.laying?.color ?? floorMaterial(p.params.ground ?? "sandstone-paving").swatch;
    if (p.params.area === "pond") return outline("#8fb8c6", 0.8);
    if (p.params.area === "flowerBed") return <>{outline("#8a6b4f", 0.55)}{dots(p, p.accentColor)}</>;
    if (p.params.area === "steppingStones") {
      return (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} fill="transparent" stroke="none" />
          {steppingStones(w, d).map((s, i) => (
            <ellipse key={i} cx={s.x} cy={s.z} rx={s.r} ry={s.r * 0.86} fill={ground} stroke={stroke} strokeWidth={sw} />
          ))}
        </>
      );
    }
    if (p.params.area === "steps") return <Flight p={p} fill={ground} stroke={stroke} sw={sw} />;
    return (
      <>
        {outline(ground, 0.75)}
        <Levels p={p} stroke={stroke} sw={sw} />
      </>
    );
  }
  const item = p.params.garden ? GARDEN_BY_KIND[p.params.garden] : undefined;
  // a climber: a strip of leaves along its wall
  if (item?.heading && (item.onWallCm !== undefined || item.kind === "lowHedge" || item.kind === "pleachedTree")) return <>{outline(p.color, 0.75)}{bears(item.parts?.[1]) && dots(p, p.accentColor)}</>;
  if (item?.heading && round) return <path d={crown(p)} fill={p.color} fillOpacity={item.overhead ? 0.5 : 0.8} stroke={stroke} strokeWidth={sw} />;
  if (p.params.garden === "flowers" || (item?.heading && !round && bears(item.parts?.[1]))) return <>{outline(p.color, 0.35)}{dots(p, p.accentColor)}</>;
  // things you can walk under are drawn see-through with a dashed edge
  if (item?.overhead) return outline(p.color, 0.25, `${sw * 5} ${sw * 4}`);
  return (
    <>
      {outline(p.color, 0.85)}
      {!round && <rect x={-w / 2 + w * 0.08} y={-d / 2 + d * 0.08} width={w * 0.84} height={d * 0.84} fill={p.accentColor} fillOpacity={0.35} stroke="none" />}
      {!round && <line x1={-w * 0.3} y1={d / 2} x2={w * 0.3} y2={d / 2} stroke={stroke} strokeWidth={thin * 3} />}
    </>
  );
}

const dotted = (pts: { x: number; z: number }[]) => pts.map((q) => `${q.x.toFixed(1)},${q.z.toFixed(1)}`).join(" ");

/** An arrow pointing up a slope or a flight of steps. */
function Up({ from, to, stroke, sw }: { from: { x: number; z: number }; to: { x: number; z: number }; stroke: string; sw: number }) {
  const l = Math.hypot(to.x - from.x, to.z - from.z) || 1;
  const [ux, uz] = [(to.x - from.x) / l, (to.z - from.z) / l];
  const s = Math.min(l / 3, sw * 9);
  return <path d={`M ${from.x} ${from.z} L ${to.x} ${to.z} M ${to.x - s * (ux + uz * 0.5)} ${to.z - s * (uz - ux * 0.5)} L ${to.x} ${to.z} L ${to.x - s * (ux - uz * 0.5)} ${to.z - s * (uz + ux * 0.5)}`} fill="none" stroke={stroke} strokeWidth={sw * 1.3} />;
}

/** How high the ground is, written the right way up however the area is turned. */
function Height({ p, cm, at = { x: 0, z: 0 }, stroke, sw }: { p: FurniturePlacement; cm: number; at?: { x: number; z: number }; stroke: string; sw: number }) {
  return (
    <text transform={`translate(${at.x} ${at.z}) rotate(${-p.rotationDeg})`} textAnchor="middle" dominantBaseline="central" fontSize={sw * 11} fill={stroke} stroke="#fff" strokeOpacity={0.7} strokeWidth={sw * 2.5} paintOrder="stroke" style={{ pointerEvents: "none" }}>
      {cm > 0 ? "+" : "\u2212"}
      {Math.abs(Math.round(cm))}
    </text>
  );
}

function Flight({ p, fill, stroke, sw }: { p: FurniturePlacement; fill: string; stroke: string; sw: number }) {
  const n = stepsIn(p);
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <polygon key={i} points={dotted(stepOutline(p, i))} fill={fill} fillOpacity={0.75} stroke={stroke} strokeWidth={sw} />
      ))}
      <Up from={{ x: 0, z: p.depthCm * 0.38 }} to={{ x: 0, z: -p.depthCm * 0.38 }} stroke={stroke} sw={sw} />
    </>
  );
}

const fromTopLeft = (p: FurniturePlacement, q: { x: number; z: number }) => {
  const at = toPlan(p, q);
  return at.x + at.z;
};

/** Where an area isn't flat on the lawn: its banks and walls, the way it slopes, and how high it is. */
function Levels({ p, stroke, sw }: { p: FurniturePlacement; stroke: string; sw: number }) {
  const shaped = isShaped(p);
  const wall = sideWallDef(p.params.sideWall).widthCm;
  if (!shaped && !wall && p.heightCm + p.elevationCm < 10) return null;
  const t = p.params.terrain ?? {};
  const poly = areaPolygon(p);
  const surface = surfaceOf(p);
  const edge = t.bankCm ? inset(poly, t.bankCm) : wall ? inset(poly, wall) : [];
  const d = t.slope?.riseCm ? wayUp(t.slope.towardsDeg + (t.slope.riseCm < 0 ? 180 : 0)) : null;
  const run = d ? Math.min(p.widthCm / 2 / Math.max(0.01, Math.abs(d.x)), p.depthCm / 2 / Math.max(0.01, Math.abs(d.z))) * 0.7 : 0;
  const points = outlineOf(p)?.points.some((q) => q.upCm);
  // out of the way of what stands in the middle: by the corner at the top left of the plan
  const from = poly.reduce((m, q) => (fromTopLeft(p, q) < fromTopLeft(p, m) ? q : m));
  const far = Math.hypot(from.x, from.z) || 1;
  const pull = Math.max(0, 1 - (sw * 26 + wall * 1.4 + (t.bankCm ?? 0)) / far);
  const corner = { x: from.x * pull, z: from.z * pull };
  return (
    <>
      {edge.length > 0 && <polygon points={dotted(edge)} fill="none" stroke={stroke} strokeWidth={sw} strokeDasharray={t.bankCm ? `${sw * 4} ${sw * 3}` : undefined} />}
      {d && <Up from={{ x: -d.x * run, z: -d.z * run }} to={{ x: d.x * run, z: d.z * run }} stroke={stroke} sw={sw} />}
      {points && !d ? (
        poly.length <= 12 && poly.map((q, i) => <Height key={i} p={p} cm={p.elevationCm + surface.at(q)} at={{ x: q.x * 0.82, z: q.z * 0.82 }} stroke={stroke} sw={sw} />)
      ) : d ? (
        [-0.85, 0.85].map((k) => <Height key={k} p={p} cm={p.elevationCm + surface.at({ x: d.x * run * k * 1.4, z: d.z * run * k * 1.4 })} at={{ x: d.x * run * k + d.z * sw * 14, z: d.z * run * k - d.x * sw * 14 }} stroke={stroke} sw={sw} />)
      ) : (
        <Height p={p} cm={p.elevationCm + (surface.low < -0.5 ? surface.low : surface.top)} at={corner} stroke={stroke} sw={sw} />
      )}
    </>
  );
}

/** Is a plant's second colour something to dot about (flowers, fruit), rather than its bark or pot? */
const bears = (part?: string) => !!part && !["Bark", "Stems", "Leaf edges", "Plants", "Vegetables", "Herbs"].includes(part);

/** The scalloped edge a tree or shrub has on a garden plan. */
function crown(p: FurniturePlacement) {
  const n = Math.max(7, Math.min(16, Math.round(p.widthCm / 22)));
  const at = (i: number, k: number) => {
    const a = (i / n) * Math.PI * 2;
    return `${((Math.cos(a) * p.widthCm) / 2) * k} ${((Math.sin(a) * p.depthCm) / 2) * k}`;
  };
  let d = `M ${at(0, 0.9)}`;
  for (let i = 0; i < n; i++) d += ` Q ${at(i + 0.5, 1.12)} ${at(i + 1, 0.9)}`;
  return `${d} Z`;
}

function dots(p: FurniturePlacement, color: string) {
  const rand = mulberry32(4);
  const own = outlineOf(p) ? areaPolygon(p) : null;
  const n = Math.min(60, Math.max(6, Math.round((p.widthCm * p.depthCm) / 700)));
  return Array.from({ length: n }, (_, i) => {
    const x = (rand() - 0.5) * p.widthCm * 0.88;
    const z = (rand() - 0.5) * p.depthCm * 0.8;
    if (own && !pointInPolygon(own, { x, z }, -4)) return null;
    return <circle key={i} cx={x} cy={z} r={4 + rand() * 4} fill={i % 3 ? color : "#6f8f4a"} fillOpacity={0.85} stroke="none" />;
  });
}
