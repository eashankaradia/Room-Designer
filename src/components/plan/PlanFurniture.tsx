"use client";

import * as React from "react";
import type { FurniturePlacement, Room } from "@/lib/types";
import { CATEGORY_META } from "@/lib/furniture/catalog";
import { footprintParts, partsGap, wallClearances, type SpatialIssue } from "@/lib/geometry/furniture";
import { stairLayout } from "@/lib/furniture/stairs";
import { sofaLayout } from "@/lib/furniture/sofa";
import { useUIStore } from "@/lib/store/uiStore";

const STROKE = "#2a2724";
const SELECTED = "#b07a3e";
const SEVERITY: Record<SpatialIssue["severity"], string> = { error: "#c2412d", warning: "#c48a2c", info: STROKE };

type Px = (n: number) => number;

/**
 * Top-down symbols for furniture. Each piece is drawn at its true footprint
 * (cm), rotated clockwise about its centre; the front edge is marked.
 */
export function PlanPiece({ p, selected, severity, px, showLabel }: { p: FurniturePlacement; selected: boolean; severity?: SpatialIssue["severity"]; px: Px; showLabel: boolean }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const stroke = selected ? SELECTED : severity && severity !== "info" ? SEVERITY[severity] : STROKE;
  const sw = px(selected ? 2.2 : severity && severity !== "info" ? 1.8 : 1);
  const thin = px(0.7);
  const fill = p.color;
  const round = p.params.shape === "round" || p.params.shape === "oval";
  const meta = CATEGORY_META[p.category];

  let body: React.ReactNode;
  switch (p.category) {
    case "rug":
      body = round ? (
        <ellipse cx={0} cy={0} rx={w / 2} ry={d / 2} fill={fill} fillOpacity={0.55} stroke={stroke} strokeWidth={sw} strokeDasharray={`${px(5)} ${px(3)}`} />
      ) : (
        <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={2} fill={fill} fillOpacity={0.55} stroke={stroke} strokeWidth={sw} strokeDasharray={`${px(5)} ${px(3)}`} />
      );
      break;
    case "sofa":
    case "armchair": {
      const lay = sofaLayout(p);
      const rect = (r: { x0: number; x1: number; z0: number; z1: number }) => ({ x: r.x0, y: r.z0, width: r.x1 - r.x0, height: r.z1 - r.z0 });
      body = (
        <>
          {lay.openParts.map((r, i) => (
            <rect key={`o${i}`} {...rect(r)} fill={fill} fillOpacity={0.25} stroke={STROKE} strokeWidth={thin} strokeDasharray={`${px(3)} ${px(2)}`} />
          ))}
          {/* outline of the L (or rectangle), then the seat divisions inside it */}
          {lay.parts.map((r, i) => (
            <rect key={`p${i}`} {...rect(r)} fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          ))}
          {lay.parts.length > 1 && <rect {...rect(lay.parts[1])} x={lay.parts[1].x0 + sw} width={lay.parts[1].x1 - lay.parts[1].x0 - 2 * sw} y={lay.parts[1].z0 - sw * 1.5} height={sw * 3} fill={fill} />}
          {lay.backs.map((r, i) => (
            <rect key={`b${i}`} {...rect(r)} fill="none" stroke={STROKE} strokeWidth={thin} />
          ))}
          {lay.arms.map((r, i) => (
            <rect key={`a${i}`} {...rect(r)} fill="none" stroke={STROKE} strokeWidth={thin} />
          ))}
          {lay.seats.map((st, i) => (
            <g key={`s${i}`}>
              <rect {...rect(st.rect)} fill="none" stroke={STROKE} strokeWidth={thin} strokeOpacity={0.55} />
              {st.recliner && (
                <text x={(st.rect.x0 + st.rect.x1) / 2} y={(st.rect.z0 + st.rect.z1) / 2} fontSize={px(9)} textAnchor="middle" dominantBaseline="middle" fill={STROKE} opacity={0.7}>
                  R
                </text>
              )}
            </g>
          ))}
        </>
      );
      break;
    }
    case "bed": {
      const pillowD = Math.min(35, d * 0.18);
      const head = 8;
      const twoPillows = w >= 120;
      const pw = twoPillows ? w / 2 - 12 : w - 16;
      body = (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={3} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-w / 2} y1={-d / 2 + head} x2={w / 2} y2={-d / 2 + head} stroke={STROKE} strokeWidth={thin} />
          {(twoPillows ? [-w / 4, w / 4] : [0]).map((cx) => (
            <rect key={cx} x={cx - pw / 2} y={-d / 2 + head + 4} width={pw} height={pillowD} rx={6} fill="#fbf9f5" stroke={STROKE} strokeWidth={thin} />
          ))}
          <line x1={-w / 2} y1={-d / 2 + d * 0.42} x2={w / 2} y2={-d / 2 + d * 0.42} stroke={STROKE} strokeWidth={thin} />
        </>
      );
      break;
    }
    case "lighting":
    case "plant":
    case "decoration":
      body = round || p.category !== "decoration" ? (
        <>
          <ellipse cx={0} cy={0} rx={w / 2} ry={d / 2} fill={fill} fillOpacity={p.params.lamp === "pendant" ? 0.25 : 0.9} stroke={stroke} strokeWidth={sw} strokeDasharray={p.params.lamp === "pendant" ? `${px(3)} ${px(2)}` : undefined} />
          {p.category === "lighting" && <circle cx={0} cy={0} r={Math.min(w, d) * 0.12} fill="none" stroke={STROKE} strokeWidth={thin} />}
        </>
      ) : (
        <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={fill} stroke={stroke} strokeWidth={sw} />
      );
      break;
    case "person": {
      // shoulders and head from above; a seated person's knees point forward
      const sit = p.params.pose === "sit";
      const H = p.heightCm;
      body = (
        <>
          {sit && <rect x={-0.11 * H} y={-0.09 * H} width={0.22 * H} height={0.3 * H} rx={0.05 * H} fill={p.accentColor} fillOpacity={0.8} stroke={stroke} strokeWidth={thin} />}
          <ellipse cx={0} cy={sit ? -0.09 * H : 0} rx={0.14 * H} ry={0.07 * H} fill={fill} stroke={stroke} strokeWidth={sw} />
          <circle cx={0} cy={sit ? -0.09 * H : 0} r={0.055 * H} fill="#d8c3ad" stroke={stroke} strokeWidth={thin} />
          {p.params.pose === "walk" && <path d={`M ${-0.05 * H} ${0.12 * H} L 0 ${0.18 * H} L ${0.05 * H} ${0.12 * H}`} fill="none" stroke={stroke} strokeWidth={sw} />}
        </>
      );
      break;
    }
    case "barStool":
      body = <ellipse cx={0} cy={0} rx={w / 2} ry={d / 2} fill={fill} stroke={stroke} strokeWidth={sw} />;
      break;
    case "coffeeTable":
    case "diningTable":
    case "bedsideTable":
    case "sideTable":
      body = round ? (
        <ellipse cx={0} cy={0} rx={w / 2} ry={d / 2} fill={fill} stroke={stroke} strokeWidth={sw} />
      ) : (
        <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={1.5} fill={fill} stroke={stroke} strokeWidth={sw} />
      );
      break;
    case "curtains":
      body = (
        <path
          d={curtainPath(w, d)}
          fill="none"
          stroke={selected ? SELECTED : STROKE}
          strokeWidth={px(selected ? 2.4 : 1.6)}
        />
      );
      break;
    case "kitchenWall":
      // wall cupboards: dashed outline over whatever is below, as on a kitchen plan
      body = <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={selected ? fill : "none"} fillOpacity={0.35} stroke={stroke} strokeWidth={sw} strokeDasharray={`${px(5)} ${px(3)}`} />;
      break;
    case "staircase": {
      // every tread, then the walking line with an arrow pointing up the stairs
      const lay = stairLayout(p);
      const pts: [number, number][] = [];
      lay.flights.forEach((f, i) => {
        const a = f.treads[0];
        const b = f.treads[f.treads.length - 1];
        if (!a || !b) return;
        const c = (t: typeof a): [number, number] => [(t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2];
        if (i === 0) pts.push(f.dir.z !== 0 ? [c(a)[0], a.z1] : [a.x1, c(a)[1]]);
        else pts.push(c(lay.treads.find((t) => t.landing)!));
        pts.push(c(b));
      });
      const last = pts[pts.length - 1];
      const prev = pts[pts.length - 2] ?? last;
      const ang = Math.atan2(last[1] - prev[1], last[0] - prev[0]);
      const ah = 12;
      body = (
        <>
          {lay.treads.map((t, i) => (
            <rect key={i} x={t.x0} y={t.z0} width={t.x1 - t.x0} height={t.z1 - t.z0} fill={fill} fillOpacity={t.landing ? 0.5 : 0.35} stroke={stroke} strokeWidth={i === 0 ? sw : thin} />
          ))}
          <polyline points={pts.map((q) => q.join(",")).join(" ")} fill="none" stroke={STROKE} strokeWidth={px(1.2)} />
          <path d={`M ${last[0]} ${last[1]} L ${last[0] - ah * Math.cos(ang - 0.45)} ${last[1] - ah * Math.sin(ang - 0.45)} M ${last[0]} ${last[1]} L ${last[0] - ah * Math.cos(ang + 0.45)} ${last[1] - ah * Math.sin(ang + 0.45)}`} stroke={STROKE} strokeWidth={px(1.2)} fill="none" />
          <circle cx={pts[0][0]} cy={pts[0][1] - 4} r={2.5} fill={STROKE} />
        </>
      );
      break;
    }
    case "worktop":
      body = <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={fill} stroke={stroke} strokeWidth={sw} />;
      break;
    case "appliance":
      if (p.params.appliance === "extractor") {
        body = <rect x={-w / 2} y={-d / 2} width={w} height={d} fill="none" stroke={stroke} strokeWidth={sw} strokeDasharray={`${px(5)} ${px(3)}`} />;
        break;
      }
      if (p.params.appliance === "hob") {
        body = (
          <>
            <rect x={-w / 2} y={-d / 2} width={w} height={d} fill="#1d1e20" stroke={stroke} strokeWidth={sw} />
            {[[-0.24, -0.2, 9], [0.24, -0.2, 7], [-0.24, 0.22, 7], [0.24, 0.22, 9]].map(([fx, fz, r], i) => (
              <circle key={i} cx={fx * w} cy={fz * d} r={r} fill="none" stroke="#8a8d91" strokeWidth={thin} />
            ))}
          </>
        );
        break;
      }
      if (p.params.appliance === "sink") {
        const two = (p.params.bowls ?? 1) === 2;
        body = (
          <>
            <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={2} fill="#d9dcde" stroke={stroke} strokeWidth={sw} />
            {(two ? [[-w / 2 + 3, w * 0.1], [w * 0.1 + 3, w / 2 - 3]] : [[-w / 2 + 3, w / 2 - 3]]).map(([a, b], i) => (
              <rect key={i} x={a} y={-d / 2 + 9} width={b - a} height={d - 12} rx={3} fill="#eef0f1" stroke={STROKE} strokeWidth={thin} />
            ))}
            <circle cx={two ? -w * 0.2 : 0} cy={-d / 2 + 4.5} r={1.8} fill={STROKE} />
          </>
        );
        break;
      }
      body = (
        <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={fill} stroke={stroke} strokeWidth={sw} />
      );
      break;
    default:
      // cabinets, wardrobes, TV units, mirrors and anything else: a box with its front marked
      body = (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={fill} stroke={stroke} strokeWidth={sw} />
          {(p.category === "wardrobe" || p.category === "sideboard" || p.category === "chestOfDrawers" || p.category === "tvUnit") && (
            <line x1={-w / 2} y1={-d / 2} x2={w / 2} y2={d / 2} stroke={STROKE} strokeWidth={thin} />
          )}
        </>
      );
  }

  const shaped = (p.category === "sofa" || p.category === "armchair") && ((p.params.corner ?? "none") !== "none" || (p.params.chaise ?? "none") !== "none");
  const showFront = !meta.underlay && !shaped && p.category !== "curtains" && p.category !== "worktop" && p.category !== "kitchenWall" && !(p.category === "appliance" && (p.params.appliance === "hob" || p.params.appliance === "sink")) && !(round && (p.category === "coffeeTable" || p.category === "diningTable" || p.category === "sideTable" || p.category === "lighting" || p.category === "plant")) && p.category !== "barStool" && p.category !== "staircase";
  const labelSize = px(10);
  return (
    <g data-select={`furniture:${p.id}`} className={p.locked ? "cursor-pointer" : "cursor-move"} opacity={p.elevationCm > 0 && meta.wallMounted ? 0.85 : 1}>
      <g transform={`translate(${p.xCm} ${p.zCm}) rotate(${p.rotationDeg})`}>
        {body}
        {showFront && <line x1={-w / 2 + 2} y1={d / 2} x2={w / 2 - 2} y2={d / 2} stroke={stroke} strokeWidth={px(selected ? 3 : 2)} strokeLinecap="round" />}
      </g>
      {showLabel && (
        <text
          x={p.xCm}
          y={p.zCm}
          fontSize={labelSize}
          textAnchor="middle"
          dominantBaseline="central"
          fill={STROKE}
          fontWeight={500}
          pointerEvents="none"
          paintOrder="stroke"
          stroke="#fbf9f5"
          strokeWidth={px(3)}
          strokeLinejoin="round"
        >
          {p.name}
        </text>
      )}
    </g>
  );
}

/** Snap guides while dragging. */
export function PlanGuides({ px }: { px: Px }) {
  const guides = useUIStore((s) => s.guides);
  return (
    <g pointerEvents="none">
      {guides.map((g, i) => (
        <line key={i} x1={g.a.x} y1={g.a.z} x2={g.b.x} y2={g.b.z} stroke="#d0603a" strokeWidth={px(1.2)} strokeDasharray={`${px(6)} ${px(4)}`} />
      ))}
    </g>
  );
}

/** Distances from the selected piece to each wall and to its nearest neighbour. */
export function PlanMeasurements({ room, item, px }: { room: Room; item: FurniturePlacement; px: Px }) {
  const clear = wallClearances(item, room);
  const lines: Array<{ from: { x: number; z: number }; to: { x: number; z: number }; label: string; kind: "wall" | "piece" }> = [];
  for (const c of Object.values(clear)) if (c.distance > 0.5) lines.push({ from: c.from, to: c.to, label: `${Math.round(c.distance * 10) / 10}`, kind: "wall" });
  const fp = footprintParts(item);
  let nearest: { distance: number; from: { x: number; z: number }; to: { x: number; z: number } } | null = null;
  for (const o of room.furniture) {
    if (o.id === item.id || CATEGORY_META[o.category].underlay || CATEGORY_META[item.category].underlay) continue;
    const g = partsGap(fp, footprintParts(o));
    if (g.distance > 0.5 && (!nearest || g.distance < nearest.distance)) nearest = g;
  }
  if (nearest) lines.push({ from: nearest.from, to: nearest.to, label: `${Math.round(nearest.distance * 10) / 10}`, kind: "piece" });
  return (
    <g pointerEvents="none">
      {lines.map((l, i) => {
        // Long lines get their label near the selected piece, clear of other pieces' names.
        const len = Math.hypot(l.to.x - l.from.x, l.to.z - l.from.z);
        const t = len > px(140) ? Math.max(0.5 * px(60) / len, 0.3) : 0.5;
        const mx = l.from.x + (l.to.x - l.from.x) * Math.min(t, 0.5);
        const mz = l.from.z + (l.to.z - l.from.z) * Math.min(t, 0.5);
        const color = l.kind === "piece" ? "#3f6878" : "#9c7653";
        const text = `${l.label} cm`;
        return (
          <g key={i}>
            <line x1={l.from.x} y1={l.from.z} x2={l.to.x} y2={l.to.z} stroke={color} strokeWidth={px(1)} strokeDasharray={`${px(3)} ${px(2)}`} />
            <circle cx={l.from.x} cy={l.from.z} r={px(2)} fill={color} />
            <circle cx={l.to.x} cy={l.to.z} r={px(2)} fill={color} />
            <rect x={mx - px(text.length * 3.2 + 5)} y={mz - px(8)} width={px(text.length * 6.4 + 10)} height={px(16)} rx={px(8)} fill="#fcfbf9" stroke={color} strokeWidth={px(0.8)} />
            <text x={mx} y={mz} fontSize={px(10.5)} textAnchor="middle" dominantBaseline="central" fill={color} fontWeight={600} style={{ fontVariantNumeric: "tabular-nums" }}>
              {text}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function curtainPath(w: number, d: number) {
  const n = Math.max(2, Math.round(w / 12));
  const step = w / n;
  let path = `M ${-w / 2} 0`;
  for (let i = 0; i < n; i++) path += ` Q ${-w / 2 + (i + 0.5) * step} ${i % 2 ? d / 2 : -d / 2} ${-w / 2 + (i + 1) * step} 0`;
  return path;
}
