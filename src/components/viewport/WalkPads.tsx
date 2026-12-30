"use client";

import * as React from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Eye, Footprints, RotateCcw, RotateCw } from "lucide-react";
import { cx } from "@/components/ui";
import { press, release, releaseAll, walker, type WalkMove } from "@/lib/store/walkStore";

type Side = "up" | "down" | "left" | "right";
interface Arrow {
  move: WalkMove;
  label: string;
  icon: React.ElementType;
}

const PLACES: Record<Side, string> = {
  up: "left-1/2 top-0.5 -translate-x-1/2",
  down: "bottom-0.5 left-1/2 -translate-x-1/2",
  left: "left-0.5 top-1/2 -translate-y-1/2",
  right: "right-0.5 top-1/2 -translate-y-1/2",
};
/** A finger nearer the middle than this share of the pad's radius rests on the middle. */
const MIDDLE = 0.32;
/** How far off straight (as a share of the way out) still counts as only one arrow: beyond it, two at once. */
const SLANT = 0.42;

/** Which arrows a finger at this spot holds down, from the middle of the pad (-1 to 1 each way). */
export function held(x: number, y: number): Side[] {
  const far = Math.hypot(x, y);
  if (far < MIDDLE) return [];
  const sides: Side[] = [];
  if (y / far < -SLANT) sides.push("up");
  if (y / far > SLANT) sides.push("down");
  if (x / far < -SLANT) sides.push("left");
  if (x / far > SLANT) sides.push("right");
  return sides;
}

/**
 * Four arrows round a middle. The whole pad is one touch target: a finger can
 * slide from one arrow to the next, or between two for both at once, and lets
 * go of everything when it lifts.
 */
function Pad({ name, arrows, middle, testId }: { name: string; arrows: Record<Side, Arrow>; middle: { icon: React.ElementType; label?: string; press?: () => void }; testId: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const finger = React.useRef<{ id: number; middle: boolean } | null>(null);
  const [down, setDown] = React.useState<Side[]>([]);
  const on = React.useRef<Side[]>([]);
  // gone while a finger is on it: don't walk on for ever
  React.useEffect(() => releaseAll, []);

  const put = (sides: Side[]) => {
    for (const s of on.current) if (!sides.includes(s)) release(arrows[s].move);
    for (const s of sides) if (!on.current.includes(s)) press(arrows[s].move);
    if (sides.join() !== on.current.join()) setDown(sides);
    on.current = sides;
  };
  const at = (e: React.PointerEvent) => {
    const b = ref.current!.getBoundingClientRect();
    return held(((e.clientX - b.left) / b.width) * 2 - 1, ((e.clientY - b.top) / b.height) * 2 - 1);
  };
  const off = (e: React.PointerEvent) => {
    if (e.pointerId !== finger.current?.id) return;
    if (e.type === "pointerup" && finger.current.middle && !at(e).length) middle.press?.();
    finger.current = null;
    put([]);
  };
  const Middle = middle.icon;
  const core = "absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-panel text-ink-soft";
  return (
    <div
      ref={ref}
      role="group"
      aria-label={name}
      data-testid={testId}
      onPointerDown={(e) => {
        if (e.button !== 0 || finger.current) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const sides = at(e);
        finger.current = { id: e.pointerId, middle: !sides.length };
        put(sides);
      }}
      onPointerMove={(e) => {
        if (e.pointerId !== finger.current?.id) return;
        const sides = at(e);
        if (sides.length) finger.current.middle = false;
        put(sides);
      }}
      onPointerUp={off}
      onPointerCancel={off}
      onLostPointerCapture={off}
      onContextMenu={(e) => e.preventDefault()}
      className="pointer-events-auto relative h-[152px] w-[152px] shrink-0 touch-none select-none rounded-full border border-line bg-surface/65 shadow-soft backdrop-blur [-webkit-touch-callout:none]"
    >
      {(Object.keys(arrows) as Side[]).map((side) => {
        const { move, label, icon: Icon } = arrows[side];
        return (
          <button
            key={side}
            type="button"
            aria-label={label}
            title={label}
            data-testid={`walk-${move}`}
            onClick={(e) => {
              // a screen reader's press has no finger behind it
              if (e.detail !== 0) return;
              press(move);
              release(move);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              press(move);
            }}
            onKeyUp={() => release(move)}
            onBlur={() => release(move)}
            className={cx(
              "absolute flex h-[50px] w-[50px] touch-none items-center justify-center rounded-full text-ink transition-colors focus-visible:outline-2 focus-visible:outline-accent",
              PLACES[side],
              down.includes(side) ? "bg-accent-soft" : "hover:bg-panel",
            )}
          >
            <Icon className="h-6 w-6" strokeWidth={2.1} />
          </button>
        );
      })}
      {middle.press ? (
        <button type="button" aria-label={middle.label} title={middle.label} data-testid={`${testId}-middle`} onClick={(e) => e.detail === 0 && middle.press?.()} className={cx(core, "touch-none hover:text-ink focus-visible:outline-2 focus-visible:outline-accent")}>
          <Middle className="h-5 w-5" />
        </button>
      ) : (
        <span className={core} aria-hidden>
          <Middle className="h-5 w-5" />
        </span>
      )}
    </div>
  );
}

const WALK: Record<Side, Arrow> = {
  up: { move: "forward", label: "Walk forward", icon: ChevronUp },
  down: { move: "back", label: "Walk back", icon: ChevronDown },
  left: { move: "left", label: "Step left", icon: ChevronLeft },
  right: { move: "right", label: "Step right", icon: ChevronRight },
};
const LOOK: Record<Side, Arrow> = {
  up: { move: "lookUp", label: "Look up", icon: ChevronUp },
  down: { move: "lookDown", label: "Look down", icon: ChevronDown },
  left: { move: "turnLeft", label: "Turn your head left", icon: RotateCcw },
  right: { move: "turnRight", label: "Turn your head right", icon: RotateCw },
};

/** Your feet on the left, your head on the right, and nothing in between. */
export const MovePad = () => <Pad name="Walk" arrows={WALK} middle={{ icon: Footprints }} testId="walk-pad" />;
export const LookPad = () => <Pad name="Look around" arrows={LOOK} middle={{ icon: Eye, label: "Look straight ahead", press: () => walker.level() }} testId="look-pad" />;
