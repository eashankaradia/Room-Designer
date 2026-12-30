import type { FurniturePlacement } from "@/lib/types";
import { GARDEN_BY_KIND } from "@/lib/garden/items";
import { steppingStones } from "@/lib/garden/ground";
import { areaPolygon, outlineOf } from "@/lib/geometry/areaShape";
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
    return outline(ground, 0.75);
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
