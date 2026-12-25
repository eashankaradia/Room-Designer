"use client";

import * as React from "react";
import type { PlanFrame } from "@/lib/planView";
import { partInside, rulerLength, rulerMarks, type Point, type Ruler, type RulerPart } from "@/lib/ruler";
import { formatCm } from "@/lib/units";

/** Sizes on screen, in px. */
const BAND = 30;
const GRIP = 13;
/** The grips stand off the ends, so a fingertip doesn't cover the spot being measured. */
const STAND_OFF = 34;

const ARROWS: Record<string, Point> = { ArrowLeft: { x: -1, z: 0 }, ArrowRight: { x: 1, z: 0 }, ArrowUp: { x: 0, z: -1 }, ArrowDown: { x: 0, z: 1 } };

/**
 * A see-through ruler lying on the plan, marked in centimetres at the plan's
 * own scale. Drag a grip to move that end, or the ruler itself to move it all.
 */
export function PlanRuler({ ruler, pxPerCm, shown, onNudge }: { ruler: Ruler; pxPerCm: number; shown: PlanFrame; onNudge: (part: RulerPart, by: Point) => void }) {
  const px = (n: number) => n / pxPerCm;
  const length = rulerLength(ruler);
  // drawn from whichever end reads left to right, so the numbers are never upside down
  const turned = ruler.b.x < ruler.a.x - 1e-6 || (Math.abs(ruler.b.x - ruler.a.x) < 1e-6 && ruler.b.z < ruler.a.z);
  const [from, to, first, last]: [Point, Point, RulerPart, RulerPart] = turned ? [ruler.b, ruler.a, "b", "a"] : [ruler.a, ruler.b, "a", "b"];
  const angle = length > 0 ? Math.atan2(to.z - from.z, to.x - from.x) : 0;
  const { mark, number } = rulerMarks(pxPerCm);

  let marks = "";
  for (let i = 0; i * mark <= length + 1e-6; i++) {
    const at = i * mark;
    marks += `M${at} 0V${px(at % number === 0 ? 13 : at % (mark * 5) === 0 ? 9 : 5)}`;
  }
  const numbers: number[] = [];
  for (let at = number; at < length - px(12); at += number) numbers.push(at);

  const text = formatCm(length);
  const pill = { w: px(text.length * 8 + 20), h: px(26) };
  // above the part of the ruler on screen, clear of it whichever way it is turned
  const seen = partInside({ a: from, b: to }, shown);
  const off = px(12) + (Math.abs(Math.sin(angle)) * pill.w + Math.abs(Math.cos(angle)) * pill.h) / 2;
  const mid = { x: (seen.a.x + seen.b.x) / 2 + Math.sin(angle) * off, z: (seen.a.z + seen.b.z) / 2 - Math.cos(angle) * off };

  const nudge = (part: RulerPart) => (e: React.KeyboardEvent) => {
    const way = ARROWS[e.key];
    if (!way) return;
    e.preventDefault();
    e.stopPropagation();
    const by = e.shiftKey ? 10 : 1;
    onNudge(part, { x: way.x * by, z: way.z * by });
  };
  const grip = (part: RulerPart, end: number, out: 1 | -1) => (
    <g data-ruler={part} tabIndex={0} role="button" aria-label={part === first ? "Start of the ruler" : "End of the ruler"} onKeyDown={nudge(part)} className="cursor-grab focus:outline-none [&:focus-visible>circle:last-child]:stroke-ink">
      <line x1={end} x2={end + out * px(STAND_OFF - GRIP)} y1={0} y2={0} stroke="#b07a3e" strokeWidth={px(2)} />
      <line x1={end} x2={end} y1={-px(8)} y2={px(BAND)} stroke="#b07a3e" strokeWidth={px(2)} />
      <circle cx={end + out * px(STAND_OFF)} r={px(24)} fill="transparent" />
      <circle cx={end + out * px(STAND_OFF)} r={px(GRIP)} fill="#fffdf9" stroke="#b07a3e" strokeWidth={px(3)} />
    </g>
  );

  return (
    <g data-testid="plan-ruler">
      <g transform={`translate(${from.x} ${from.z}) rotate(${(angle * 180) / Math.PI})`}>
        <g data-ruler="body" className="cursor-move">
          <rect y={-px(6)} width={length} height={px(BAND + 12)} fill="transparent" />
          <rect width={length} height={px(BAND)} fill="#fff6dc" fillOpacity={0.92} stroke="#b07a3e" strokeWidth={px(1)} />
          <path d={marks} stroke="#2a2724" strokeWidth={px(1)} fill="none" />
          {numbers.map((at) => (
            <text key={at} x={at} y={px(24)} textAnchor="middle" fontSize={px(10.5)} fill="#2a2724">
              {at}
            </text>
          ))}
        </g>
        {grip(first, 0, -1)}
        {grip(last, length, 1)}
      </g>
      <g pointerEvents="none">
        <rect x={mid.x - pill.w / 2} y={mid.z - pill.h / 2} width={pill.w} height={pill.h} rx={pill.h / 2} fill="#2a2724" />
        <text data-testid="ruler-length" x={mid.x} y={mid.z + px(5)} textAnchor="middle" fontSize={px(14)} fontWeight={600} fill="#fffdf9">
          {text}
        </text>
      </g>
    </g>
  );
}
