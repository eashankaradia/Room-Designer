"use client";

import * as React from "react";
import type { FurniturePlacement, Room } from "@/lib/types";
import { CATEGORY_META } from "@/lib/furniture/catalog";
import { footprint, polygonGap, wallClearances, type SpatialIssue } from "@/lib/geometry/furniture";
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
      const back = Math.min(22, d * 0.25);
      const armW = Math.min(20, w * 0.15);
      const arms = p.params.arms ?? "both";
      const seatD = p.params.chaise && p.params.chaise !== "none" ? Math.min(p.params.seatDepthCm ?? d, d) : d;
      const chaiseW = Math.min(w * 0.4, 95);
      const outline =
        p.params.chaise === "right"
          ? `M ${-w / 2} ${-d / 2} H ${w / 2} V ${d / 2} H ${w / 2 - chaiseW} V ${-d / 2 + seatD} H ${-w / 2} Z`
          : p.params.chaise === "left"
            ? `M ${-w / 2} ${-d / 2} H ${w / 2} V ${-d / 2 + seatD} H ${-w / 2 + chaiseW} V ${d / 2} H ${-w / 2} Z`
            : `M ${-w / 2} ${-d / 2} H ${w / 2} V ${d / 2} H ${-w / 2} Z`;
      body = (
        <>
          <path d={outline} fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          <line x1={-w / 2} y1={-d / 2 + back} x2={w / 2} y2={-d / 2 + back} stroke={STROKE} strokeWidth={thin} />
          {(arms === "both" || arms === "left") && <line x1={-w / 2 + armW} y1={-d / 2 + back} x2={-w / 2 + armW} y2={-d / 2 + seatD} stroke={STROKE} strokeWidth={thin} />}
          {(arms === "both" || arms === "right") && <line x1={w / 2 - armW} y1={-d / 2 + back} x2={w / 2 - armW} y2={-d / 2 + seatD} stroke={STROKE} strokeWidth={thin} />}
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
    case "coffeeTable":
    case "diningTable":
    case "bedsideTable":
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

  const showFront = !meta.underlay && p.category !== "curtains" && !(round && (p.category === "coffeeTable" || p.category === "diningTable" || p.category === "lighting" || p.category === "plant"));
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
  const fp = footprint(item);
  let nearest: { distance: number; from: { x: number; z: number }; to: { x: number; z: number } } | null = null;
  for (const o of room.furniture) {
    if (o.id === item.id || CATEGORY_META[o.category].underlay || CATEGORY_META[item.category].underlay) continue;
    const g = polygonGap(fp, footprint(o));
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
