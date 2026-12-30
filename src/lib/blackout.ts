import type { WindowDressing, WindowDressingKind } from "./types";

/*
 * Blackout curtains and blinds: the same shapes in fabric no light gets
 * through. What still gets in comes round the edges, unless those are closed
 * off too: curtains that wrap round to the wall, blinds that run in channels.
 */

/** Share of the light each stops when closed: with its edges open, and closed off (where that can be done). */
const STOPS: Partial<Record<WindowDressingKind, { open: number; sealed?: number }>> = {
  curtains: { open: 0.97, sealed: 0.99 },
  roller: { open: 0.98, sealed: 1 },
  roman: { open: 0.97 },
  pleated: { open: 0.98, sealed: 1 },
  vertical: { open: 0.92 },
};

export const canBlackOut = (kind: WindowDressingKind) => !!STOPS[kind];
export const canSeal = (kind: WindowDressingKind) => STOPS[kind]?.sealed !== undefined;

type Fabric = Pick<WindowDressing, "kind" | "blackout" | "sealed">;

export const isBlackout = (d: Fabric) => !!d.blackout && canBlackOut(d.kind);
/** Blackout, with its edges closed off as well. */
export const isSealed = (d: Fabric) => isBlackout(d) && !!d.sealed && canSeal(d.kind);

/** Share of the light these stop when closed; null when they aren't blackout. */
export function blackoutStops(d: Fabric): number | null {
  const s = isBlackout(d) ? STOPS[d.kind] : undefined;
  return s ? (isSealed(d) ? s.sealed! : s.open) : null;
}

/** How far blackout fabric covers a window, 0..1, counting a blind behind curtains. */
export function blackedOut(d: WindowDressing | undefined): number {
  if (!d) return 0;
  return Math.max(isBlackout(d) ? Math.min(100, Math.max(0, d.closedPct)) / 100 : 0, blackedOut(d.blind));
}

/** One entry in the list to choose from: a kind, or its blackout version. */
export type DressingChoice = WindowDressingKind | `blackout:${WindowDressingKind}` | "wooden:venetian";

export const choiceOf = (d: (Fabric & Pick<WindowDressing, "wooden">) | undefined): DressingChoice => (!d ? "none" : d.kind === "venetian" && d.wooden ? "wooden:venetian" : isBlackout(d) ? `blackout:${d.kind}` : d.kind);

export function readChoice(c: DressingChoice): { kind: WindowDressingKind; blackout: boolean; wooden?: boolean } {
  if (c === "wooden:venetian") return { kind: "venetian", blackout: false, wooden: true };
  const blackout = c.startsWith("blackout:");
  return { kind: (blackout ? c.slice("blackout:".length) : c) as WindowDressingKind, blackout };
}
