"use client";

import * as React from "react";
import { create } from "zustand";
import { RotateCcw } from "lucide-react";

/**
 * Catches a crash in part of the app so the rest keeps working. Your work is
 * saved as you go, so the fallback only needs to offer a way to try again.
 * A change of resetKey (a different room or view) clears the error by itself.
 */
export class SafeBoundary extends React.Component<
  { name: string; resetKey?: string; fallback?: (retry: () => void) => React.ReactNode; children: React.ReactNode },
  { failed: boolean; key?: string; tries: number }
> {
  state = { failed: false, key: this.props.resetKey, tries: 0 };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: { resetKey?: string }, state: { failed: boolean; key?: string }) {
    return props.resetKey !== state.key ? { failed: false, key: props.resetKey } : null;
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`[${this.props.name}] crashed`, error, info.componentStack);
  }

  retry = () => this.setState((s) => ({ failed: false, tries: s.tries + 1 }));

  render() {
    if (!this.state.failed) return <React.Fragment key={this.state.tries}>{this.props.children}</React.Fragment>;
    return this.props.fallback ? this.props.fallback(this.retry) : <ViewCrashed onRetry={this.retry} />;
  }
}

/** Shown in place of a view (3D, plan, house) that crashed. */
export function ViewCrashed({ onRetry, children = "Your work is saved. Try the view again, or pick another view from the toolbar." }: { onRetry: () => void; children?: React.ReactNode }) {
  return (
    <div role="alert" data-testid="view-crashed" className="absolute inset-0 z-20 flex items-center justify-center bg-canvas p-6">
      <div className="max-w-sm rounded-xl border border-line bg-surface p-5 text-center shadow-float">
        <p className="font-display text-lg text-ink">This view hit a problem</p>
        <p className="mt-1.5 text-[13px] text-muted">{children}</p>
        <button onClick={onRetry} className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-ink px-4 text-[13px] font-medium text-canvas hover:bg-ink/90">
          <RotateCcw className="h-4 w-4" /> Try again
        </button>
      </div>
    </div>
  );
}

/** Shown when the device keeps giving up on a 3D view. */
export function ViewStopped({ onRetry }: { onRetry: () => void }) {
  return (
    // under the view's own buttons, so another view is a tap away
    <div className="absolute inset-0 isolate">
      <ViewCrashed onRetry={onRetry}>This device ran out of room to draw it in 3D. Your work is saved. Closing other tabs and apps can help before you try again.</ViewCrashed>
    </div>
  );
}

/** Shown when the whole app crashed. */
export function AppCrashed() {
  return (
    <div role="alert" data-testid="app-crashed" className="flex h-dvh items-center justify-center bg-canvas p-6 text-ink">
      <div className="max-w-sm text-center">
        <p className="font-display text-xl">Something went wrong</p>
        <p className="mt-2 text-[14px] text-muted">Your work is saved. Reloading the page usually fixes it.</p>
        <button onClick={() => window.location.reload()} className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-ink px-5 text-[14px] font-medium text-canvas">
          <RotateCcw className="h-4 w-4" /> Reload
        </button>
      </div>
    </div>
  );
}

/**
 * Set once the device has given up on a 3D picture while it was on screen: it
 * has little to spare, so 3D views nobody is looking at let go of theirs.
 */
export const useGraphics = create<{ short: boolean }>(() => ({ short: false }));

/** How long the browser gets to hand a lost context back before the canvas is rebuilt without it. */
const HAND_BACK_MS = 1500;
/** Losing it this often within a minute means it can't be drawn here: stop, instead of starting over for ever. */
export const MOST_LOSSES = 3;
const WITHIN_MS = 60_000;

/** When it was lost, with this time added: only those still recent enough to count. */
export const recentLosses = (times: number[], now: number) => [...times.filter((t) => now - t < WITHIN_MS), now];

/** Runs `then` once the page is on screen: a page in the background gets no new 3D context. */
function onceSeen(then: () => void) {
  if (!document.hidden) return then();
  const seen = () => {
    if (document.hidden) return;
    document.removeEventListener("visibilitychange", seen);
    then();
  };
  document.addEventListener("visibilitychange", seen);
}

/**
 * Phones drop the 3D (WebGL) context when the app is in the background or
 * short of memory. This gives a key that changes when that happens, so the
 * canvas is rebuilt with a fresh context instead of staying blank. `lighter`
 * is set once that happened with the picture on screen: ask for less this
 * time. `stopped` when it keeps happening, until `retry`.
 */
export function useContextRecovery(): { canvasKey: number; watch: (canvas: HTMLCanvasElement) => void; lighter: boolean; stopped: boolean; retry: () => void } {
  const [state, setState] = React.useState({ canvasKey: 0, lighter: false, stopped: false });
  const watched = React.useRef<WeakSet<HTMLCanvasElement>>(new WeakSet());
  const losses = React.useRef<number[]>([]);
  const watch = React.useCallback((canvas: HTMLCanvasElement) => {
    if (watched.current.has(canvas)) return;
    watched.current.add(canvas);
    canvas.addEventListener("webglcontextlost", (e) => {
      // React Three Fiber drops the context of a canvas it has taken off the page. Taking that for
      // a real loss rebuilt the new canvas too, which dropped that one's, and so on for ever.
      if (!canvas.isConnected) return;
      // let the browser hand the context back if it can; otherwise rebuild
      e.preventDefault();
      const seen = !document.hidden;
      if (seen) {
        losses.current = recentLosses(losses.current, performance.now());
        useGraphics.setState({ short: true });
      }
      const stopped = losses.current.length >= MOST_LOSSES;
      let done = false;
      const rebuild = () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        onceSeen(() => setState((s) => ({ canvasKey: s.canvasKey + 1, lighter: s.lighter || seen, stopped })));
      };
      const timer = window.setTimeout(rebuild, HAND_BACK_MS);
      canvas.addEventListener("webglcontextrestored", rebuild, { once: true });
    });
  }, []);
  const retry = React.useCallback(() => {
    losses.current = [];
    setState((s) => ({ ...s, canvasKey: s.canvasKey + 1, stopped: false }));
  }, []);
  return { ...state, watch, retry };
}
