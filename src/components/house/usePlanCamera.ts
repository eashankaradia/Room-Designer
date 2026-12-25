"use client";

import * as React from "react";
import { cameraFrame, cameraHolding, fitCamera, isZoomedIn, planPoint, type PlanCamera, type PlanFrame, type ScreenSize } from "@/lib/planView";

/**
 * Zooming and moving around a plan that otherwise shows the whole of `frame`.
 * `inPage` is a plan inside a scrolling page: the wheel and a one-finger swipe
 * keep scrolling the page until the plan has been zoomed into.
 */
export function usePlanCamera(svgRef: React.RefObject<SVGSVGElement | null>, frame: PlanFrame, inPage: boolean) {
  const [size, setSize] = React.useState<ScreenSize | null>(null);
  /** Null shows the whole plan, however the rooms or the screen change. */
  const [zoomed, setZoomed] = React.useState<PlanCamera | null>(null);
  const camera = size ? (zoomed ?? fitCamera(frame, size)) : null;

  React.useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width || 1, h: entry.contentRect.height || 1 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [svgRef]);

  /** Put a plan point under a point on screen, at a scale. */
  const hold = (point: { x: number; z: number }, at: { x: number; y: number }, scale: number) => {
    if (!size) return;
    const next = cameraHolding(point, at, scale, frame, size);
    setZoomed(isZoomedIn(next, frame, size) ? next : null);
  };
  const zoomBy = (factor: number, at = size && { x: size.w / 2, y: size.h / 2 }) => {
    if (camera && size && at) hold(planPoint(camera, size, at), at, camera.scale * factor);
  };

  const onWheel = React.useEffectEvent((e: WheelEvent) => {
    // a trackpad pinch arrives as a wheel with ctrl held
    if (inPage && !e.ctrlKey) return;
    e.preventDefault();
    const box = svgRef.current!.getBoundingClientRect();
    zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), { x: e.clientX - box.left, y: e.clientY - box.top });
  });
  React.useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => onWheel(e);
    // two fingers are always for the plan, never for scrolling the page under it
    const touch = (e: TouchEvent) => {
      if (e.touches.length > 1 && e.cancelable) e.preventDefault();
    };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("touchstart", touch, { passive: false });
    el.addEventListener("touchmove", touch, { passive: false });
    return () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("touchstart", touch);
      el.removeEventListener("touchmove", touch);
    };
  }, [svgRef]);

  return {
    camera,
    size,
    /** What to show: the whole frame until the plan has been measured on screen. */
    shown: camera && size ? cameraFrame(camera, size) : frame,
    zoomedIn: zoomed !== null,
    hold,
    zoomBy,
    fit: () => setZoomed(null),
  };
}
