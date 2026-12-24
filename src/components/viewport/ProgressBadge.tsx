"use client";

import * as React from "react";
import { useProgress } from "@react-three/drei";
import { overallProgress, useViewProgress } from "./progress";
import { LoadingSign } from "./LoadingSign";

/**
 * A small "Loading 3D 42%" sign over the 3D view while
 * the scene, its shaders, its files, mirror reflections or a high-quality render are still
 * coming. It waits a moment before showing so quick loads don't flash it.
 */
export function ProgressBadge() {
  const stage = useViewProgress((s) => s.stage);
  const mirrorsPending = useViewProgress((s) => s.mirrorsPending);
  const mirrorsTotal = useViewProgress((s) => s.mirrorsTotal);
  const shaders = useViewProgress((s) => s.shaders);
  const renderFrames = useViewProgress((s) => s.renderFrames);
  const { active, loaded, total } = useProgress();
  const p = overallProgress({ stage, mirrorsPending, mirrorsTotal, shaders, renderFrames }, { active, loaded, total });
  const busy = p !== null;
  const [show, setShow] = React.useState(false);
  React.useEffect(() => {
    if (!busy) {
      setShow(false);
      return;
    }
    const t = window.setTimeout(() => setShow(true), 250);
    return () => window.clearTimeout(t);
  }, [busy]);
  // keep the last number while fading out
  const [last, setLast] = React.useState(p);
  if (p && (p.pct !== last?.pct || p.label !== last?.label)) setLast(p);
  const shown = p ?? last;
  if (!shown) return null;
  return <LoadingSign pct={shown.pct} label={shown.label} visible={show && busy} />;
}
