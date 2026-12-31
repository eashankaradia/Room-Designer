"use client";

import * as React from "react";
import type { FurniturePlacement, Room } from "@/lib/types";
import { TAP_DECK, cutFor, kitchenDesign } from "@/lib/furniture/kitchenware";
import { householdDef } from "@/lib/furniture/household";
import { isLightSwitch } from "@/lib/furniture/homeSystems";
import { CATEGORY_META, OUTDOOR_CATEGORIES } from "@/lib/furniture/catalog";
import { GardenSymbol } from "./GardenSymbol";
import { footprintParts, partsGap, wallClearances, type SpatialIssue } from "@/lib/geometry/furniture";
import { carDef } from "@/lib/furniture/cars";
import { stairLayout } from "@/lib/furniture/stairs";
import { hasBack, isSeating, seatingLook } from "@/lib/furniture/seating";
import { POST_CM, railLayout, type RailRun } from "@/lib/furniture/stairRail";
import { sofaLayout } from "@/lib/furniture/sofa";
import { LINING_LOOK, SEAT_LOOK, walkInLayout } from "@/lib/furniture/walkIn";
import { bathLayout, bathroomKind, type BathroomCategory } from "@/lib/furniture/bathroom";
import { tableOutline } from "@/lib/furniture/dressingTable";
import { wardrobeLayout } from "@/lib/furniture/wardrobe";
import { shelvingLayout } from "@/lib/furniture/shelving";
import { baysOf, garageAcross, garageKind, garageOnWall } from "@/lib/furniture/garage";
import { TV_PANEL_CM, armLines, tvPose } from "@/lib/furniture/tvArm";
import { ringRadius } from "@/lib/furniture/swivel";
import { lensOf, onWall, projectionOf } from "@/lib/furniture/projection";
import { isOn } from "@/lib/furniture/switches";
import { useUIStore } from "@/lib/store/uiStore";

const STROKE = "#2a2724";
const SELECTED = "#b07a3e";
const SEVERITY: Record<SpatialIssue["severity"], string> = { error: "#c2412d", warning: "#c48a2c", info: STROKE };

type Px = (n: number) => number;

/** The light of each projector that is on: from its lens to the picture on the wall. */
export function PlanProjections({ room, pieces, px }: { room: Room; pieces: FurniturePlacement[]; px: Px }) {
  return (
    <g pointerEvents="none">
      {pieces.map((p) => {
        const t = isOn(p) ? projectionOf(room, p) : null;
        if (!t) return null;
        const [lx, , lz] = lensOf(p);
        const r = (p.rotationDeg * Math.PI) / 180;
        const [a, b] = [t.rect.x0, t.rect.x1].map((u) => onWall(t.wall, u, 0, 1));
        return (
          <g key={p.id} data-testid="plan-projection">
            <polygon points={`${p.xCm + lx * Math.cos(r) - lz * Math.sin(r)},${p.zCm + lx * Math.sin(r) + lz * Math.cos(r)} ${a[0]},${a[2]} ${b[0]},${b[2]}`} fill="#6fa3c9" fillOpacity={0.16} />
            <line x1={a[0]} y1={a[2]} x2={b[0]} y2={b[2]} stroke="#4f86ad" strokeWidth={px(4)} />
          </g>
        );
      })}
    </g>
  );
}

/**
 * Top-down symbols for furniture. Each piece is drawn at its true footprint
 * (cm), rotated clockwise about its centre; the front edge is marked.
 */
export function PlanPiece({ p, selected, severity, px, showLabel, within }: { p: FurniturePlacement; selected: boolean; severity?: SpatialIssue["severity"]; px: Px; showLabel: boolean; /** A clip path to draw the piece (not its name) inside. */ within?: string }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const stroke = selected ? SELECTED : severity && severity !== "info" ? SEVERITY[severity] : STROKE;
  const sw = px(selected ? 2.2 : severity && severity !== "info" ? 1.8 : 1);
  const thin = px(0.7);
  const fill = p.color;
  const round = p.params.shape === "round" || p.params.shape === "oval";
  const meta = CATEGORY_META[p.category];
  // lights that are bars, tracks or stand out from a wall: drawn square, with their front marked where they have one
  const longLight = p.category === "lighting" && (p.params.lamp === "strip" || p.params.lamp === "picture" || ["bar", "row", "track", "swing", "upDown", "ring"].includes(p.params.lampStyle ?? ""));

  const pulled = tvPose(p);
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
      if (p.params.lampStyle === "arc") {
        // the foot, the arm reaching over, and the shade
        const r = Math.min(d / 2, w * 0.18);
        body = (
          <>
            <rect x={-w / 2} y={-d / 2} width={w} height={d} fill="transparent" />
            <line x1={-w / 2 + r} y1={0} x2={w / 2 - r} y2={0} stroke={stroke} strokeWidth={px(2.5)} />
            <circle cx={-w / 2 + r} cy={0} r={r} fill={p.accentColor} stroke={stroke} strokeWidth={sw} />
            <circle cx={w / 2 - r} cy={0} r={r} fill={fill} fillOpacity={0.6} stroke={stroke} strokeWidth={sw} />
          </>
        );
        break;
      }
      if (longLight) {
        body = <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={1} fill={fill} fillOpacity={p.params.lamp === "pendant" ? 0.4 : 0.9} stroke={stroke} strokeWidth={sw} />;
        break;
      }
    // falls through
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
    case "diningChair":
      body = p.params.seating ? <SeatingSymbol p={p} fill={fill} stroke={stroke} sw={sw} thin={thin} /> : <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={fill} stroke={stroke} strokeWidth={sw} />;
      break;
    case "barStool":
      body = p.params.seating ? <SeatingSymbol p={p} fill={fill} stroke={stroke} sw={sw} thin={thin} /> : <ellipse cx={0} cy={0} rx={w / 2} ry={d / 2} fill={fill} stroke={stroke} strokeWidth={sw} />;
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
    case "shelf": {
      // on the wall, over whatever is below: dashed, with a corner shelf's rounded front
      const right = p.params.corner === "right";
      const look = { fill, fillOpacity: selected ? 0.55 : 0.35, stroke, strokeWidth: sw, strokeDasharray: `${px(5)} ${px(3)}` };
      body =
        p.params.shelf === "corner" ? (
          <path d={right ? `M ${w / 2} ${-d / 2} L ${-w / 2} ${-d / 2} A ${w} ${d} 0 0 0 ${w / 2} ${d / 2} Z` : `M ${-w / 2} ${-d / 2} L ${w / 2} ${-d / 2} A ${w} ${d} 0 0 1 ${-w / 2} ${d / 2} Z`} {...look} />
        ) : (
          <rect x={-w / 2} y={-d / 2} width={w} height={d} {...look} />
        );
      break;
    }
    case "bookcase": {
      // the shelves seen from above, and the uprights between cubes
      const cells = shelvingLayout(p).spaces.filter((s) => s.row === 0);
      body = (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={fill} stroke={stroke} strokeWidth={sw} />
          {cells.map((c, i) => (
            <rect key={i} x={c.x0} y={c.z0 + 1} width={c.x1 - c.x0} height={c.z1 - c.z0 - 1} fill="none" stroke={STROKE} strokeWidth={thin} />
          ))}
        </>
      );
      break;
    }
    case "garageStorage":
      body = <GarageSymbol p={p} fill={fill} selected={selected} stroke={stroke} sw={sw} thin={thin} px={px} />;
      break;
    case "cabinet":
      body = (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={fill} fillOpacity={p.params.mount === "wall" ? 0.4 : 1} stroke={stroke} strokeWidth={sw} strokeDasharray={p.params.mount === "wall" ? `${px(5)} ${px(3)}` : undefined} />
          <line x1={-w / 2} y1={-d / 2} x2={w / 2} y2={d / 2} stroke={STROKE} strokeWidth={thin} />
        </>
      );
      break;
    case "staircase": {
      // every tread, then the walking line with an arrow pointing up the stairs
      const lay = stairLayout(p);
      const rails = railLayout(p);
      const railLine = (r: RailRun) => ({ x1: r.at.x + r.dir.x * r.s0, y1: r.at.z + r.dir.z * r.s0, x2: r.at.x + r.dir.x * r.s1, y2: r.at.z + r.dir.z * r.s1 });
      const pts: [number, number][] = [];
      lay.flights.forEach((f, i) => {
        const a = f.treads[0];
        const b = f.treads[f.treads.length - 1];
        if (!a || !b) return;
        const c = (t: typeof a): [number, number] => [(t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2];
        if (i === 0) pts.push(f.dir.z !== 0 ? [c(a)[0], a.z1] : [a.x1, c(a)[1]]);
        else {
          // over the landing in line with each flight, so a half turn goes out and back
          const landing = c(lay.treads.find((t) => t.landing)!);
          const was = pts[pts.length - 1];
          if (f.dir.z !== 0) pts.push([was[0], landing[1]], [c(a)[0], landing[1]]);
          else pts.push(landing);
        }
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
          {/* the banister with its posts, and a finer line for a handrail on the wall */}
          {rails.banisters.map((r, i) => (
            <line key={`b${i}`} {...railLine(r)} stroke={stroke} strokeWidth={4} />
          ))}
          {rails.posts.map((q, i) => (
            <rect key={`p${i}`} x={q.x - POST_CM / 2} y={q.z - POST_CM / 2} width={POST_CM} height={POST_CM} fill={stroke} />
          ))}
          {rails.handrails.map((r, i) => (
            <line key={`h${i}`} {...railLine(r)} stroke={stroke} strokeWidth={2} />
          ))}
        </>
      );
      break;
    }
    case "garden":
    case "gardenArea":
    case "gardenWall":
      body = <GardenSymbol p={p} stroke={stroke} sw={sw} thin={thin} />;
      break;
    case "worktop":
      body = <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={fill} stroke={stroke} strokeWidth={sw} />;
      break;
    case "appliance":
      if (kitchenDesign(p)) {
        body = <KitchenSymbol p={p} stroke={stroke} sw={sw} thin={thin} px={px} />;
        break;
      }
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
    case "tv":
      body = pulled ? (
        <>
          {armLines(p, pulled).map((pts, i) => (
            <polyline key={i} points={pts.map((q) => q.join(",")).join(" ")} fill="none" stroke={STROKE} strokeWidth={px(1.2)} strokeLinejoin="round" />
          ))}
          <rect x={-12} y={-d / 2} width={24} height={2} fill={STROKE} />
          <g transform={`translate(0 ${pulled.backZ}) rotate(${pulled.turnDeg})`}>
            <rect x={-w / 2} y={0} width={w} height={TV_PANEL_CM} fill={fill} stroke={stroke} strokeWidth={sw} />
            <line x1={-w / 2 + 2} y1={TV_PANEL_CM} x2={w / 2 - 2} y2={TV_PANEL_CM} stroke={stroke} strokeWidth={px(selected ? 3 : 2)} strokeLinecap="round" />
          </g>
        </>
      ) : (
        <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={fill} stroke={stroke} strokeWidth={sw} />
      );
      break;
    case "wardrobe":
      body = <WardrobeSymbol p={p} stroke={stroke} sw={sw} thin={thin} px={px} />;
      break;
    case "car":
      body = <CarSymbol p={p} stroke={stroke} sw={sw} thin={thin} />;
      break;
    case "household":
      body = round ? <ellipse cx={0} cy={0} rx={w / 2} ry={d / 2} fill={fill} stroke={stroke} strokeWidth={sw} /> : <HouseholdSymbol p={p} stroke={stroke} sw={sw} thin={thin} />;
      break;
    case "bathroomSink":
    case "toilet":
    case "bath":
    case "shower":
      body = <BathroomSymbol p={p} stroke={stroke} sw={sw} thin={thin} />;
      break;
    case "dressingTable": {
      const outline = tableOutline(p);
      body = outline ? <polygon points={outline.map((q) => q.join()).join(" ")} fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" /> : <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={fill} stroke={stroke} strokeWidth={sw} />;
      break;
    }
    default:
      // cabinets, wardrobes, TV units, mirrors and anything else: a box with its front marked
      body = (
        <>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={fill} stroke={stroke} strokeWidth={sw} />
          {(p.category === "sideboard" || p.category === "chestOfDrawers" || p.category === "tvUnit") && (
            <line x1={-w / 2} y1={-d / 2} x2={w / 2} y2={d / 2} stroke={STROKE} strokeWidth={thin} />
          )}
        </>
      );
  }

  const shaped = (p.category === "sofa" || p.category === "armchair") && ((p.params.corner ?? "none") !== "none" || (p.params.chaise ?? "none") !== "none");
  const showFront = !pulled && !householdDef(p)?.fitting && !householdDef(p)?.onCeiling && !(p.category === "dressingTable" && tableOutline(p)) && !OUTDOOR_CATEGORIES.has(p.category) && !meta.underlay && !shaped && p.category !== "car" && p.category !== "wardrobe" && p.category !== "curtains" && p.category !== "worktop" && p.category !== "kitchenWall" && p.category !== "shelf" && !(p.category === "appliance" && (p.params.appliance === "hob" || p.params.appliance === "sink")) && !(round && (p.category === "household" || p.category === "coffeeTable" || p.category === "diningTable" || p.category === "sideTable" || p.category === "lighting" || p.category === "plant")) && p.category !== "barStool" && !isSeating(p) && p.category !== "staircase" && p.category !== "toilet" && p.category !== "shower" && !(p.category === "bath" && p.params.bath === "freestanding");
  const labelSize = px(10);
  return (
    <g data-select={`furniture:${p.id}`} className={p.locked ? "cursor-pointer" : "cursor-move"} opacity={p.elevationCm > 0 && meta.wallMounted ? 0.85 : 1}>
      <g clipPath={within}>
        <g transform={`translate(${p.xCm} ${p.zCm}) rotate(${p.rotationDeg})`}>
          {body}
          {showFront && <line x1={-w / 2 + 2} y1={d / 2} x2={w / 2 - 2} y2={d / 2} stroke={stroke} strokeWidth={px(selected ? 3 : 2)} strokeLinecap="round" />}
        </g>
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

/** Garage storage from above: what is on the wall or the ceiling is dashed, over whatever stands below; its sections, boxes or bikes are marked. */
function GarageSymbol({ p, fill, selected, stroke, sw, thin, px }: { p: FurniturePlacement; fill: string; selected: boolean; stroke: string; sw: number; thin: number; px: Px }) {
  const { widthCm: w, depthCm: d } = p;
  const kind = garageKind(p);
  const over = kind === "overhead" || garageOnWall(kind);
  const n = kind === "wallSystem" ? baysOf(p).length : garageAcross(p);
  const bikes = kind === "bikeHooks" || kind === "bikeStand";
  const line = { stroke: STROKE, strokeWidth: thin };
  return (
    <>
      <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={fill} fillOpacity={over ? (selected ? 0.55 : 0.35) : 1} stroke={stroke} strokeWidth={sw} strokeDasharray={over ? `${px(5)} ${px(3)}` : undefined} />
      {kind === "overhead" && <path d={`M ${-w / 2} ${-d / 2} L ${w / 2} ${d / 2} M ${w / 2} ${-d / 2} L ${-w / 2} ${d / 2}`} {...line} />}
      {bikes
        ? Array.from({ length: n }, (_, i) => -w / 2 + (w * (i + 0.5)) / n).map((x) => (
            <g key={x} {...line} fill="none">
              <line x1={x} y1={-d / 2 + 4} x2={x} y2={d / 2 - 4} />
              <line x1={x - Math.min(20, w / n / 2 - 2)} y1={d * 0.1} x2={x + Math.min(20, w / n / 2 - 2)} y2={d * 0.1} />
            </g>
          ))
        : kind !== "binWall" && Array.from({ length: n - 1 }, (_, i) => -w / 2 + (w * (i + 1)) / n).map((x) => <line key={x} x1={x} y1={-d / 2} x2={x} y2={d / 2} {...line} />)}
      {(kind === "workbench" || kind === "racking") && <rect x={-w / 2 + 4} y={-d / 2 + 4} width={Math.max(1, w - 8)} height={Math.max(1, d - 8)} fill="none" {...line} />}
    </>
  );
}

/** A chair or stool from above: its seat, with its back behind it. */
function SeatingSymbol({ p, fill, stroke, sw, thin }: { p: FurniturePlacement; fill: string; stroke: string; sw: number; thin: number }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const look = seatingLook(p);
  const back = hasBack(p);
  const t = Math.min(back ? 6 : 0, d * 0.15);
  const wraps = ["curved", "tub", "wishbone", "shell"].includes(look.kind);
  const round = look.kind === "round" || look.kind === "tub";
  const inX = look.kind === "tub" || look.arms ? t : 0;
  return (
    <>
      <rect x={-w / 2} y={-d / 2} width={w} height={d} fill="transparent" />
      <rect x={-w / 2 + inX} y={-d / 2 + t} width={w - 2 * inX} height={d - t} rx={round ? Math.min(w - 2 * inX, d - t) / 2 : 6} fill={fill} stroke={stroke} strokeWidth={sw} />
      {back &&
        (wraps ? (
          <path d={`M ${-w / 2 + t / 2} ${look.kind === "tub" ? d * 0.15 : -d * 0.12} Q ${-w / 2 + t / 2} ${-d / 2 + t / 2} 0 ${-d / 2 + t / 2} Q ${w / 2 - t / 2} ${-d / 2 + t / 2} ${w / 2 - t / 2} ${look.kind === "tub" ? d * 0.15 : -d * 0.12}`} fill="none" stroke={stroke} strokeWidth={t * 0.8} strokeOpacity={0.55} strokeLinecap="round" />
        ) : (
          <rect x={-w / 2 + inX} y={-d / 2} width={w - 2 * inX} height={t} rx={2} fill={look.back === "fabric" ? fill : p.accentColor} stroke={stroke} strokeWidth={sw} />
        ))}
      {look.arms && [-1, 1].map((s) => <rect key={s} x={s < 0 ? -w / 2 : w / 2 - t} y={-d / 2 + t} width={t} height={d * 0.6} rx={2} fill={p.accentColor} stroke={stroke} strokeWidth={thin} />)}
    </>
  );
}

/** The ring round a selected piece that turns on its base: drag it anywhere to turn the piece. */
export function PlanTurnRing({ p, px }: { p: FurniturePlacement; px: Px }) {
  const r = ringRadius(p);
  return (
    <g transform={`translate(${p.xCm} ${p.zCm}) rotate(${p.rotationDeg})`} data-turn={p.id} className="cursor-grab">
      <circle r={r} fill="none" stroke="transparent" strokeWidth={px(26)} pointerEvents="stroke" />
      <circle r={r} fill="none" stroke="#a8683f" strokeWidth={px(2)} strokeOpacity={0.55} />
      <circle cx={0} cy={r} r={px(9)} fill="#a8683f" stroke="#fff" strokeWidth={px(2)} />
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

/** A car from above, its nose towards the front of the piece: bonnet, screens, roof, mirrors and lamps. */
function CarSymbol({ p, stroke, sw, thin }: { p: FurniturePlacement; stroke: string; sw: number; thin: number }) {
  const def = carDef(p);
  // drawn for the car's own size, then stretched to the piece's; y runs from the tail (-) to the nose (+)
  const b = def.bodyCm / 2;
  const L = def.size[1] / 2;
  const [screen, roof, back, tail] = def.kind === "golf" ? [L - 116, L - 188, 50 - L, 24 - L] : [L - 124, L - 206, 151 - L, 70 - L];
  const glass = { fill: "#39444b", stroke: STROKE, strokeWidth: thin };
  const line = { fill: "none", stroke: STROKE, strokeWidth: thin };
  return (
    <g transform={`scale(${p.widthCm / def.size[0]} ${p.depthCm / def.size[1]})`}>
      {[-1, 1].map((s) => (
        <ellipse key={s} cx={s * (def.size[0] / 2 - 10)} cy={L - 163} rx={10} ry={6} fill={p.color} stroke={stroke} strokeWidth={sw} />
      ))}
      <path d={`M ${-b + 16} ${-L + 8} Q 0 ${-L - 8} ${b - 16} ${-L + 8} Q ${b - 2} ${-L + 16} ${b} ${-L + 60} L ${b} ${L - 90} Q ${b - 3} ${L - 34} ${b - 18} ${L - 14} Q 0 ${L + 14} ${-b + 18} ${L - 14} Q ${-b + 3} ${L - 34} ${-b} ${L - 90} L ${-b} ${-L + 60} Q ${-b + 2} ${-L + 16} ${-b + 16} ${-L + 8} Z`} fill={p.color} stroke={stroke} strokeWidth={sw} />
      <path d={`M ${-b + 14} ${screen - 14} Q 0 ${screen + 14} ${b - 14} ${screen - 14} L ${b - 26} ${roof - 4} Q 0 ${roof + 8} ${-b + 26} ${roof - 4} Z`} {...glass} />
      <path d={`M ${-b + 22} ${back} Q 0 ${back - 5} ${b - 22} ${back} L ${b - 16} ${tail + 10} Q 0 ${tail - 6} ${-b + 16} ${tail + 10} Z`} {...glass} />
      {[-1, 1].map((s) => (
        <React.Fragment key={s}>
          <path d={`M ${s * (b - 8)} ${screen - 34} L ${s * (b - 20)} ${roof - 12} L ${s * (b - 19)} ${back + 4} L ${s * (b - 8)} ${back - 16} Z`} {...glass} />
          <path d={`M ${s * (b - 15)} ${screen - 4} Q ${s * (b - 18)} ${L - 60} ${s * 46} ${L - 16}`} {...line} />
          <ellipse cx={s * (b - 24)} cy={L - 21} rx={13} ry={5} transform={`rotate(${-s * 28} ${s * (b - 24)} ${L - 21})`} {...line} fill="#fbf9f5" />
        </React.Fragment>
      ))}
    </g>
  );
}

const SEAT_SYMBOLS: ReadonlySet<string> = new Set(["swivelTub", "swivelWing", "swivelCocoon", "loungeChair", "steelChair"]);

/** A curved sofa from above: a thick arc, its ends forward. */
function bend(w: number, d: number) {
  const t = d * 0.68;
  return `M ${-w / 2} ${d / 2 - t * 0.6} Q 0 ${-d / 2 - (d - t) * 0.95} ${w / 2} ${d / 2 - t * 0.6} L ${w * 0.36} ${d / 2} Q 0 ${d / 2 - (d - t) * 1.6} ${-w * 0.36} ${d / 2} Z`;
}

/** Gym things as wide as their barbell: most of that width is bar, so the frame is drawn inside a faint box. */
const BARBELLS: ReadonlySet<string> = new Set(["powerRack", "benchPress", "barbell"]);

/** What tells one gym machine from another from above. */
function GymDetail({ p, thin }: { p: FurniturePlacement; thin: number }) {
  const [w, d] = [p.widthCm, p.depthCm];
  const line = { stroke: isDarkHex(p.color) ? "#a4a8ab" : STROKE, strokeWidth: thin };
  const steel = { ...line, fill: "#c9ccce" };
  const pad = { ...line, fill: p.accentColor };
  const box = (x0: number, x1: number, z0: number, z1: number, look: React.SVGProps<SVGRectElement>, rx = 1) => <rect x={x0} y={z0} width={x1 - x0} height={z1 - z0} rx={rx} {...look} />;
  /** A loaded bar across the piece at z. */
  const loaded = (z: number) => (
    <>
      {box(-w / 2, w / 2, z - 1.5, z + 1.5, steel)}
      {[-1, 1].map((s) => <React.Fragment key={s}>{box(s * w * 0.34 - 6, s * w * 0.34 + 6, z - 22, z + 22, { ...line, fill: "#4a4e51" }, 3)}</React.Fragment>)}
    </>
  );
  const frame = { ...line, fill: p.color };
  switch (p.params.household) {
    case "walkingPad":
      return box(-w / 2 + 6, w / 2 - 6, -d / 2 + 24, d / 2 - 4, { ...line, fill: "#6a6c6e" });
    case "rowingMachine":
      return <>{box(-4, 4, -d * 0.2, d / 2 - 4, steel)}{box(-16, 16, d * 0.13, d * 0.23, pad, 6)}</>;
    case "crossTrainer":
      return <>{[-1, 1].map((s) => <React.Fragment key={s}>{box(s * 16 - 7, s * 16 + 7, -d * 0.02, d * 0.24, steel, 3)}</React.Fragment>)}</>;
    case "airBike":
      return <>{box(-5, 5, -d * 0.44, -d * 0.02, steel)}{box(-w / 2 + 4, w / 2 - 4, -d * 0.12, -d * 0.09, steel)}<ellipse cx={0} cy={d * 0.31} rx={15} ry={17} {...line} fill="#4a4e51" /></>;
    case "miniTrampoline":
      return <ellipse cx={0} cy={0} rx={w * 0.38} ry={d * 0.38} {...line} fill="#5a5e61" />;
    case "weightBench":
      return <>{box(-w * 0.27, w * 0.27, -d * 0.42, d * 0.04, pad, 4)}{box(-w * 0.27, w * 0.27, d * 0.06, d * 0.4, pad, 4)}</>;
    case "powerRack":
      return (
        <>
          {[-1, 1].map((s) => <React.Fragment key={s}>{box(s * w * 0.265 - 4, s * w * 0.265 + 4, -d / 2, d / 2, frame)}</React.Fragment>)}
          {box(-w * 0.265, w * 0.265, -d / 2 + 14, -d / 2 + 22, frame)}
          {loaded(d / 2 - 23)}
        </>
      );
    case "benchPress":
      return <>{box(-15, 15, -d / 2 + 12, d / 2, pad, 4)}{loaded(-d / 2 + 26)}</>;
    case "barbell":
      return loaded(0);
    case "cableMachine":
      return <>{[-1, 1].map((s) => <React.Fragment key={s}>{box(s * (w / 2 - 14) - 9, s * (w / 2 - 14) + 9, -d / 2 + 7, -d / 2 + 21, steel)}</React.Fragment>)}</>;
    case "multiGym":
      return <>{box(-10, 10, -d / 2 + 9, -d / 2 + 23, steel)}{box(-17, 17, -d / 2 + 46, -d / 2 + 88, pad, 4)}</>;
    case "reformer":
      return <>{box(-w / 2 + 6, w / 2 - 6, -d * 0.24, d * 0.2, pad, 3)}{box(-w / 2 + 3, w / 2 - 3, d / 2 - 30, d / 2 - 2, pad, 3)}</>;
    default:
      return null;
  }
}

/** What is on the ceiling or high on the wall is dashed, as plans show it; switches and sockets get a mark big enough to find. */
function SystemSymbol({ p, stroke, sw, thin }: { p: FurniturePlacement; stroke: string; sw: number; thin: number }) {
  const [w, d] = [p.widthCm, p.depthCm];
  const kind = p.params.household;
  const dash = { fill: "none", stroke, strokeWidth: sw, strokeDasharray: `${sw * 4} ${sw * 3}` };
  const line = { stroke: STROKE, strokeWidth: thin, fill: "none" };
  if (kind === "loftHatch" || kind === "loftHatchPanelled" || kind === "loftLadder")
    return (
      <>
        <rect x={-w / 2} y={-d / 2} width={w} height={d} {...dash} />
        <path d={kind === "loftLadder" ? Array.from({ length: 9 }, (_, i) => `M ${-w * 0.28} ${-d * 0.4 + (i * d) / 10} H ${w * 0.28}`).join(" ") + ` M ${-w * 0.28} ${-d / 2} V ${d * 0.45} M ${w * 0.28} ${-d / 2} V ${d * 0.45}` : `M ${-w / 2} ${-d / 2} L ${w / 2} ${d / 2} M ${w / 2} ${-d / 2} L ${-w / 2} ${d / 2}`} {...line} />
      </>
    );
  if (kind === "ceilingFan")
    return (
      <>
        <circle r={w / 2} {...dash} />
        {[0, 72, 144, 216, 288].map((a) => <rect key={a} x={-5} y={-w / 2 + 3} width={10} height={w / 2 - 14} rx={4} transform={`rotate(${a})`} {...line} />)}
        <circle r={9} {...line} />
      </>
    );
  const r = Math.max(5, Math.min(w, d) / 2);
  return (
    <>
      <circle r={r} fill="#fff" stroke={stroke} strokeWidth={sw} />
      <text fontSize={r * 1.3} textAnchor="middle" dominantBaseline="central" fill={stroke} transform={`rotate(${-p.rotationDeg})`}>
        {isLightSwitch(p) ? "S" : PLAN_MARKS[kind ?? ""] ?? "•"}
      </text>
    </>
  );
}
const PLAN_MARKS: Record<string, string> = { plugSocket: "⏚", plugSocketDouble: "⏚", plugSocketUsb: "⏚", smartPlug: "⏚", shaverSocket: "⏚", outdoorSocket: "⏚", cookerSwitch: "C", dataSocket: "D", thermostat: "T", dialThermostat: "T", heatingTimer: "T", smokeAlarm: "A", coAlarm: "A", domeCamera: "V", ceilingVent: "F", extractorFan: "F" };

/** Household pieces: a box, with what makes the bigger ones easy to tell apart (piano keys, bed pillows, a running belt). */
function HouseholdSymbol({ p, stroke, sw, thin }: { p: FurniturePlacement; stroke: string; sw: number; thin: number }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const line = { stroke: STROKE, strokeWidth: thin, fill: "none" };
  const kind = p.params.household;
  const def = householdDef(p);
  if (def?.fitting || def?.onCeiling) return <SystemSymbol p={p} stroke={stroke} sw={sw} thin={thin} />;
  return (
    <>
      {kind && SEAT_SYMBOLS.has(kind) ? (
        <>
          {/* a rounded seat with its back drawn round it */}
          <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={Math.min(w, d) * 0.42} fill={p.color} stroke={stroke} strokeWidth={sw} />
          <path d={`M ${-w / 2 + 9} ${d * 0.18} V ${-d / 2 + w * 0.32} A ${w / 2 - 9} ${w * 0.32 - 9} 0 0 1 ${w / 2 - 9} ${-d / 2 + w * 0.32} V ${d * 0.18}`} {...line} />
        </>
      ) : kind === "curvedSofa" ? (
        <path d={bend(w, d)} fill={p.color} stroke={stroke} strokeWidth={sw} />
      ) : kind === "pebbleTables" ? (
        <>
          <ellipse cx={-w * 0.16} cy={-d * 0.06} rx={w * 0.34} ry={d * 0.44} fill={p.color} stroke={stroke} strokeWidth={sw} />
          <ellipse cx={w * 0.275} cy={d * 0.19} rx={w * 0.225} ry={d * 0.31} fill={p.accentColor} fillOpacity={0.7} stroke={stroke} strokeWidth={sw} />
        </>
      ) : (
      <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={kind === "islandCurved" ? d / 2 : kind === "sculptedTable" ? d * 0.45 : kind === "dogBed" || kind === "beanbag" ? Math.min(w, d) * 0.25 : 1} fill={p.color} fillOpacity={kind && BARBELLS.has(kind) ? 0.12 : p.params.mount === "wall" ? 0.5 : 1} stroke={stroke} strokeWidth={sw} />
      )}
      <GymDetail p={p} thin={thin} />
      {kind === "islandShaker" && <line x1={-w / 2} x2={w / 2} y1={-d / 2 + d * 0.32} y2={-d / 2 + d * 0.32} {...line} strokeDasharray="4 3" />}
      {kind === "piano" && <rect x={-w / 2 + 6} y={d / 2 - 20} width={w - 12} height={15} {...line} fill="#fbf9f5" />}
      {kind === "poolTable" && <rect x={-w / 2 + 11} y={-d / 2 + 11} width={w - 22} height={d - 22} {...line} fill={p.accentColor} />}
      {kind === "bunkBed" && <rect x={-w / 2 + 12} y={-d / 2 + 10} width={w - 24} height={30} rx={6} {...line} fill="#fbf9f5" />}
      {kind === "cot" && <rect x={-w / 2 + 4} y={-d / 2 + 4} width={w - 8} height={d - 8} rx={3} {...line} fill="#fbf9f5" />}
      {kind === "treadmill" && <rect x={-w / 2 + 14} y={-d / 2 + 40} width={w - 28} height={d - 46} {...line} fill="#6a6c6e" />}
    </>
  );
}

/** Cookers, hobs, hoods, sinks and fridges in a design, as on a kitchen plan. */
function KitchenSymbol({ p, stroke, sw, thin, px }: { p: FurniturePlacement; stroke: string; sw: number; thin: number; px: (v: number) => number }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const kind = p.params.appliance;
  const line = { stroke: STROKE, strokeWidth: thin, fill: "none" };
  const cut = cutFor(p);
  if (kind === "extractor") {
    const look = { fill: "none", stroke, strokeWidth: sw, strokeDasharray: `${px(5)} ${px(3)}` };
    return p.params.kitchenDesign === "tubeHood" ? <ellipse cx={0} cy={0} rx={w / 2} ry={d / 2} {...look} /> : <rect x={-w / 2} y={-d / 2} width={w} height={d} {...look} />;
  }
  if (kind === "sink" && cut) {
    const round = p.params.kitchenDesign === "roundSink";
    const n = p.params.bowls === 2 ? 2 : 1;
    const drains = p.params.kitchenDesign === "drainerSink" || p.params.kitchenDesign === "graniteSink";
    const right = drains ? cut.x0 + (cut.x1 - cut.x0) * (n === 2 ? 0.58 : 0.5) : cut.x1;
    const z0 = Math.max(cut.z0, -d / 2 + TAP_DECK - 2) + 1.5;
    const each = (right - cut.x0 - 2 * (n + 1)) / n;
    return (
      <>
        <rect x={cut.x0} y={cut.z0} width={cut.x1 - cut.x0} height={cut.z1 - cut.z0} rx={round ? w * 0.4 : 2} fill="#e6e8e9" stroke={stroke} strokeWidth={sw} />
        {Array.from({ length: n }, (_, i) => (
          <rect key={i} x={cut.x0 + 2 + i * (each + 2)} y={z0} width={each} height={cut.z1 - z0 - 2} rx={round ? each / 2 : 4} {...line} fill="#fbfbfa" />
        ))}
        {drains && [0.3, 0.5, 0.7, 0.9].map((t) => <line key={t} x1={right + (cut.x1 - right) * t - 2} x2={right + (cut.x1 - right) * t - 2} y1={z0 + 2} y2={cut.z1 - 4} {...line} />)}
        <circle cx={0} cy={-d / 2 + 5} r={1.8} fill={STROKE} />
      </>
    );
  }
  const rings = kind === "cooker" || kind === "hob";
  const cols = p.params.kitchenDesign === "dominoHob" ? 1 : w >= 88 && kind === "cooker" && p.params.kitchenDesign !== "heatStore" ? 3 : 2;
  const lids = p.params.kitchenDesign === "heatStore";
  return (
    <>
      <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={1} fill={p.color} stroke={stroke} strokeWidth={sw} />
      {rings &&
        Array.from({ length: cols }, (_, c) => ((c + 0.5) / cols - 0.5) * w * 0.92).flatMap((x, c) =>
          (lids ? [-0.08] : [-0.2, 0.16]).map((z, r) => <circle key={`${c}${r}`} cx={x} cy={z * d} r={lids ? Math.min(w * 0.2, d * 0.34) : (c + r) % 2 ? 7 : 9} {...line} stroke={isDarkHex(p.color) ? "#c9ccce" : STROKE} />),
        )}
    </>
  );
}

const isDarkHex = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 < 110;
};

/** Sinks, toilets, baths and showers as drawn on a bathroom plan. */
function BathroomSymbol({ p, stroke, sw, thin }: { p: FurniturePlacement; stroke: string; sw: number; thin: number }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const kind = bathroomKind(p.category as BathroomCategory, p.params);
  const ceramic = "#fbfaf7";
  const side = p.params.fittingSide === "right" ? 1 : -1;
  if (p.category === "toilet") {
    const behind = kind === "closeCoupled" ? Math.min(19, d * 0.3) : Math.min(22, d * 0.32);
    const panW = Math.min(kind === "closeCoupled" ? w : 37, w);
    const panLen = Math.min(52, d - behind);
    return (
      <>
        <rect x={-w / 2} y={-d / 2} width={w} height={behind} rx={2} fill={kind === "closeCoupled" ? ceramic : p.color} stroke={stroke} strokeWidth={sw} />
        <ellipse cx={0} cy={d / 2 - panLen / 2} rx={panW / 2} ry={panLen / 2} fill={ceramic} stroke={stroke} strokeWidth={sw} />
        <ellipse cx={0} cy={d / 2 - panLen / 2 + 2} rx={panW / 2 - 5} ry={panLen / 2 - 8} fill="none" stroke={STROKE} strokeWidth={thin} />
      </>
    );
  }
  if (p.category === "bathroomSink") {
    const unit = kind === "vanity" || kind === "wallVanity";
    const tapDeck = Math.min(10, d * 0.25);
    const bz = -d / 2 + tapDeck + (d - tapDeck - 4) / 2;
    return (
      <>
        <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={unit ? 1 : Math.min(8, d * 0.25)} fill={unit ? p.color : ceramic} stroke={stroke} strokeWidth={sw} />
        <ellipse cx={0} cy={bz} rx={Math.max(5, w / 2 - (unit ? 6 : 5))} ry={Math.max(5, (d - tapDeck - 4) / 2 - 2)} fill={ceramic} stroke={STROKE} strokeWidth={thin} />
        <circle cx={0} cy={-d / 2 + tapDeck / 2} r={1.8} fill={STROKE} />
      </>
    );
  }
  if (p.category === "bath") {
    if (kind === "freestanding")
      return (
        <>
          <ellipse cx={0} cy={0} rx={w / 2} ry={d / 2} fill={p.color} stroke={stroke} strokeWidth={sw} />
          <ellipse cx={0} cy={0} rx={w / 2 - 5} ry={d / 2 - 5} fill={ceramic} stroke={STROKE} strokeWidth={thin} />
          <circle cx={side * (w / 2 - 14)} cy={0} r={2.2} fill="none" stroke={STROKE} strokeWidth={thin} />
        </>
      );
    const { tub, shelf } = bathLayout(p);
    return (
      <>
        <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={ceramic} stroke={stroke} strokeWidth={sw} />
        {shelf && <rect x={shelf.x0} y={shelf.z0} width={shelf.x1 - shelf.x0} height={d} fill={p.params.parts?.shelf?.color ?? p.color} stroke={stroke} strokeWidth={sw} />}
        <rect x={tub.x0 + 7} y={-d / 2 + 7} width={tub.x1 - tub.x0 - 14} height={d - 14} rx={12} fill="none" stroke={STROKE} strokeWidth={thin} />
        <circle cx={side > 0 ? tub.x1 - 15 : tub.x0 + 15} cy={0} r={2.2} fill="none" stroke={STROKE} strokeWidth={thin} />
        {p.params.showerScreen && <line x1={side > 0 ? tub.x1 - 80 : -w / 2} y1={d / 2 - 3.5} x2={side > 0 ? w / 2 : tub.x0 + 80} y2={d / 2 - 3.5} stroke="#4f8fa0" strokeWidth={sw * 1.4} />}
      </>
    );
  }
  // showers: the tray with a cross, and the glass in blue
  const glass = "#4f8fa0";
  const sideS = p.params.fittingSide === "left" ? -1 : 1;
  if (kind === "quadrant") {
    const cx = -sideS * (w / 2);
    const ex = cx + sideS * w;
    const path = `M ${cx} ${-d / 2} L ${ex} ${-d / 2} A ${w} ${d} 0 0 ${sideS > 0 ? 1 : 0} ${cx} ${d / 2} Z`;
    return (
      <>
        <path d={path} fill={ceramic} stroke={STROKE} strokeWidth={thin} />
        <path d={`M ${ex} ${-d / 2} A ${w} ${d} 0 0 ${sideS > 0 ? 1 : 0} ${cx} ${d / 2}`} fill="none" stroke={glass} strokeWidth={sw * 1.6} />
        <circle cx={cx + sideS * w * 0.3} cy={-d / 2 + d * 0.3} r={4} fill="none" stroke={STROKE} strokeWidth={thin} />
      </>
    );
  }
  const cross = (
    <>
      <line x1={-w / 2} y1={-d / 2} x2={w / 2} y2={d / 2} stroke={STROKE} strokeWidth={thin} strokeOpacity={0.5} />
      <line x1={w / 2} y1={-d / 2} x2={-w / 2} y2={d / 2} stroke={STROKE} strokeWidth={thin} strokeOpacity={0.5} />
    </>
  );
  if (kind === "walkIn") {
    const l = walkInLayout(p);
    const wall = p.params.parts?.lining?.color ?? LINING_LOOK.color;
    const seat = l.seat;
    return (
      <>
        <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={ceramic} stroke={STROKE} strokeWidth={thin} />
        {cross}
        {l.backT > 0 && <rect x={-w / 2} y={-d / 2} width={w} height={l.backT} fill={wall} stroke={STROKE} strokeWidth={thin} />}
        {l.endT > 0 && <rect x={Math.min(l.endX, (l.s * w) / 2)} y={-d / 2} width={l.endT} height={d} fill={wall} stroke={STROKE} strokeWidth={thin} />}
        {seat && <rect x={seat.x0} y={seat.z0} width={seat.x1 - seat.x0} height={seat.z1 - seat.z0} rx={1} fill={p.params.parts?.seat?.color ?? SEAT_LOOK.color} fillOpacity={0.55} stroke={STROKE} strokeWidth={thin} />}
        {l.panes.map((g, i) => (g.along === "x" ? <line key={i} x1={g.from} y1={g.at} x2={g.to} y2={g.at} stroke={glass} strokeWidth={sw * 1.6} /> : <line key={i} x1={g.at} y1={g.from} x2={g.at} y2={g.to} stroke={glass} strokeWidth={sw * 1.6} />))}
      </>
    );
  }
  const gx = sideS * (w / 2 - 1);
  return (
    <>
      <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={ceramic} stroke={STROKE} strokeWidth={thin} />
      {cross}
      <line x1={-w / 2} y1={d / 2 - 1} x2={w / 2} y2={d / 2 - 1} stroke={glass} strokeWidth={sw * 1.6} />
      <line x1={gx} y1={-d / 2} x2={gx} y2={d / 2} stroke={glass} strokeWidth={sw * 1.6} />
    </>
  );
}

/**
 * A wardrobe from above: its outline (an L for a corner wardrobe), the hanging
 * rail dashed inside, and each door: hinged doors with their swing, sliding
 * doors as two overlapping tracks.
 */
function WardrobeSymbol({ p, stroke, sw, thin, px }: { p: FurniturePlacement; stroke: string; sw: number; thin: number; px: Px }) {
  const lay = wardrobeLayout(p);
  const rect = (r: { x0: number; x1: number; z0: number; z1: number }) => ({ x: r.x0, y: r.z0, width: r.x1 - r.x0, height: r.z1 - r.z0 });
  const dash = `${px(4)} ${px(3)}`;
  return (
    <>
      {lay.parts.map((r, i) => (
        <rect key={i} {...rect(r)} fill={p.color} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
      ))}
      {lay.parts.length > 1 && <rect {...rect(lay.parts[1])} x={lay.parts[1].x0 + sw} width={lay.parts[1].x1 - lay.parts[1].x0 - 2 * sw} y={lay.parts[1].z0 - sw * 1.5} height={sw * 3} fill={p.color} />}
      {lay.runs.map((run, ri) => {
        const L = run.length;
        const D = run.depth;
        const zF = -D / 2 + run.carcassDepth;
        const mid = -D / 2 + run.carcassDepth / 2;
        return (
          <g key={ri} transform={`translate(${run.cx} ${run.cz}) rotate(${(-run.yaw * 180) / Math.PI})`}>
            <line x1={-L / 2 + 4} y1={mid} x2={L / 2 - 4} y2={mid} stroke={STROKE} strokeWidth={thin} strokeDasharray={dash} opacity={0.7} />
            {run.bays.slice(1).map((b, i) => (
              <line key={i} x1={b.x0} y1={-D / 2} x2={b.x0} y2={zF} stroke={STROKE} strokeWidth={thin} opacity={0.5} />
            ))}
            {run.doors.map((dr) => {
              if (dr.hinge === "slide") {
                const z = zF + 1 + dr.track * 2.4;
                return <line key={dr.index} x1={dr.x0 + dr.slideBy} y1={z} x2={dr.x1 + dr.slideBy} y2={z} stroke={stroke} strokeWidth={px(1.6)} />;
              }
              const w = dr.x1 - dr.x0;
              const hx = dr.hinge === "left" ? dr.x0 : dr.x1;
              const fx = dr.hinge === "left" ? dr.x1 : dr.x0;
              // the door drawn open, square to the front, and the arc its edge sweeps
              return (
                <g key={dr.index}>
                  <line x1={hx} y1={zF} x2={hx} y2={zF + w} stroke={stroke} strokeWidth={thin} />
                  <path d={`M ${fx} ${zF} A ${w} ${w} 0 0 ${dr.hinge === "left" ? 1 : 0} ${hx} ${zF + w}`} fill="none" stroke={STROKE} strokeWidth={thin} strokeDasharray={dash} opacity={0.6} />
                  <line x1={dr.x0 + 1} y1={zF + 1} x2={dr.x1 - 1} y2={zF + 1} stroke={stroke} strokeWidth={px(2)} strokeLinecap="round" />
                </g>
              );
            })}
          </g>
        );
      })}
    </>
  );
}
