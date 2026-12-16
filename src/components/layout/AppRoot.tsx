"use client";

import dynamic from "next/dynamic";
import { AppCrashed, SafeBoundary } from "@/components/ui/SafeBoundary";

/**
 * The editor depends on WebGL, IndexedDB and localStorage, so it renders only
 * in the browser. The server sends a lightweight loading shell.
 */
const AppShell = dynamic(() => import("./AppShell").then((m) => m.AppShell), {
  ssr: false,
  loading: () => (
    <div className="flex h-dvh items-center justify-center bg-canvas">
      <div className="flex items-center gap-3 text-muted">
        <span className="h-2 w-2 animate-pulse rounded-full bg-taupe" />
        <span className="font-display text-lg text-ink-soft">Room Designer</span>
      </div>
    </div>
  ),
});

export function AppRoot() {
  return (
    <SafeBoundary name="App" fallback={() => <AppCrashed />}>
      <AppShell />
    </SafeBoundary>
  );
}
