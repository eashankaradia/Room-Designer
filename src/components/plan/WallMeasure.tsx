"use client";

import * as React from "react";
import { cx } from "@/components/ui";

type Pt = { x: number; z: number };

/** The shortest and longest wall you can type. */
export const MIN_WALL_CM = 10;
export const MAX_WALL_CM = 5000;

/** Where the length of wall a-b is written: `off` out from its middle (to the left of a -> b, or the right when `flip`), turned to run along it the right way up. */
export function measureSpot(a: Pt, b: Pt, off: number, flip = false): { x: number; z: number; angle: number } {
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const s = flip ? -off : off;
  let angle = (Math.atan2(b.z - a.z, b.x - a.x) * 180) / Math.PI;
  if (angle > 90) angle -= 180;
  if (angle <= -90) angle += 180;
  return { x: (a.x + b.x) / 2 + ((b.z - a.z) / len) * s, z: (a.z + b.z) / 2 - ((b.x - a.x) / len) * s, angle };
}

/**
 * A wall's length written on the plan. With `measure` it can be tapped to type
 * a new length (the plan's own click handler looks for data-measure).
 */
export function MeasurePill({ at, label, px, measure, name = "wall", tone = "light" }: { at: { x: number; z: number; angle: number }; label: string; px: (n: number) => number; measure?: string; name?: string; tone?: "light" | "dark" }) {
  const w = label.length * 7 + 16;
  return (
    <g
      transform={`translate(${at.x} ${at.z}) rotate(${at.angle})`}
      {...(measure !== undefined ? { "data-measure": measure, role: "button", "aria-label": `Change the length of this ${name}, ${label}`, className: "cursor-text", pointerEvents: "all" } : { pointerEvents: "none" })}
    >
      {/* a finger-sized target round the label */}
      {measure !== undefined && <rect x={-px(w / 2 + 6)} y={-px(14)} width={px(w + 12)} height={px(28)} fill="transparent" />}
      <rect x={-px(w / 2)} y={-px(11)} width={px(w)} height={px(22)} rx={px(6)} fill={tone === "dark" ? "#2a2724" : "#fff"} stroke={tone === "dark" ? "#2a2724" : "#b07a3e"} strokeWidth={px(1.2)} />
      <text fontSize={px(12)} textAnchor="middle" dominantBaseline="central" fill={tone === "dark" ? "#fff" : "#2a2724"} fontWeight={600} style={{ fontVariantNumeric: "tabular-nums" }}>
        {label}
      </text>
    </g>
  );
}

/**
 * Type a wall's length right on the plan. The walls follow each keystroke that
 * makes a sensible length (`onLive` says whether it fits). Enter or tapping
 * away keeps it, Escape puts the wall back.
 */
export function WallLengthInput({ left, top, initial, selectAll, name, onLive, onKeep, onCancel }: { left: number; top: number; initial: string; selectAll: boolean; name: string; onLive: (cm: number) => boolean; onKeep: (cm: number) => void; onCancel: () => void }) {
  const ref = React.useRef<HTMLInputElement>(null);
  const [text, setText] = React.useState(initial);
  const [error, setError] = React.useState<string | null>(null);
  /** Closing removes the focused input, which can blur it again: finish only once. */
  const done = React.useRef(false);
  React.useLayoutEffect(() => {
    ref.current?.focus({ preventScroll: true });
    if (selectAll) ref.current?.select();
  }, [selectAll]);

  const parse = (s: string) => Number(s.trim().replace(",", "."));
  const inRange = (cm: number) => cm >= MIN_WALL_CM && cm <= MAX_WALL_CM;
  const cancel = () => {
    if (done.current) return;
    done.current = true;
    onCancel();
  };
  const finish = (leaving: boolean) => {
    if (done.current) return;
    const cm = parse(text);
    if (!text.trim() || (selectAll && text === initial)) return cancel();
    const problem = !inRange(cm) ? `Type a length from ${MIN_WALL_CM} to ${MAX_WALL_CM} cm.` : !onLive(cm) ? `The ${name}s would cross at that length.` : null;
    if (problem) return leaving ? cancel() : setError(problem);
    done.current = true;
    onKeep(cm);
  };
  return (
    <div className="absolute z-[5] -translate-x-1/2 -translate-y-1/2" style={{ left, top }} data-testid="wall-length">
      <div className={cx("flex items-center gap-1 rounded-lg border-2 bg-white px-2 shadow-soft", error ? "border-danger" : "border-[#b07a3e]")}>
        <input
          ref={ref}
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          aria-label={`Length of this ${name} in cm`}
          aria-invalid={!!error}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
            const cm = parse(e.target.value);
            if (inRange(cm)) onLive(cm);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") finish(false);
            else if (e.key === "Escape") cancel();
          }}
          onBlur={() => finish(true)}
          // 16px, or an iPhone zooms the page in on the box
          className="h-8 w-16 bg-transparent text-right text-[16px] font-semibold tabular-nums text-ink outline-none"
        />
        <span className="text-[13px] text-ink-soft">cm</span>
      </div>
      {error && <p className="absolute left-1/2 top-full mt-1 w-max max-w-52 -translate-x-1/2 rounded-md bg-white px-2 py-1 text-center text-[12px] text-danger shadow-soft">{error}</p>}
    </div>
  );
}
