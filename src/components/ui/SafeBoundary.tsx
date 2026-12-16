"use client";

import * as React from "react";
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
export function ViewCrashed({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" data-testid="view-crashed" className="absolute inset-0 z-20 flex items-center justify-center bg-canvas p-6">
      <div className="max-w-sm rounded-xl border border-line bg-surface p-5 text-center shadow-float">
        <p className="font-display text-lg text-ink">This view hit a problem</p>
        <p className="mt-1.5 text-[13px] text-muted">Your work is saved. Try the view again, or pick another view from the toolbar.</p>
        <button onClick={onRetry} className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-ink px-4 text-[13px] font-medium text-canvas hover:bg-ink/90">
          <RotateCcw className="h-4 w-4" /> Try again
        </button>
      </div>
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
 * Phones drop the 3D (WebGL) context when the app is in the background or
 * short of memory. This gives a key that changes when that happens, so the
 * canvas is rebuilt with a fresh context instead of staying blank.
 */
export function useContextRecovery(): { canvasKey: number; watch: (canvas: HTMLCanvasElement) => void } {
  const [canvasKey, setKey] = React.useState(0);
  const watched = React.useRef<WeakSet<HTMLCanvasElement>>(new WeakSet());
  const watch = React.useCallback((canvas: HTMLCanvasElement) => {
    if (watched.current.has(canvas)) return;
    watched.current.add(canvas);
    canvas.addEventListener("webglcontextlost", (e) => {
      // let the browser hand the context back if it can; otherwise rebuild
      e.preventDefault();
      const timer = window.setTimeout(() => setKey((k) => k + 1), 1500);
      canvas.addEventListener("webglcontextrestored", () => {
        window.clearTimeout(timer);
        setKey((k) => k + 1);
      }, { once: true });
    });
  }, []);
  return { canvasKey, watch };
}
