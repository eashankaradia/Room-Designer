"use client";

import * as React from "react";
import * as THREE from "three";
import { createRoot, type Root } from "react-dom/client";
import { useFrame, useThree } from "@react-three/fiber";

/**
 * A small HTML label pinned to a point in the 3D scene, always facing the
 * screen. It does what drei's <Html center> did for us, but takes its own
 * React root down after the current render rather than during it, which is
 * what logged "synchronously unmount a root" on every room open and could
 * crash the page when views switched.
 */
export function SceneLabel({ position, children, style, zIndex = 20 }: { position: [number, number, number]; children: React.ReactNode; style?: React.CSSProperties; zIndex?: number }) {
  const group = React.useRef<THREE.Group>(null);
  const { gl, camera, size, events } = useThree();
  const [el] = React.useState(() => document.createElement("div"));
  const root = React.useRef<Root | null>(null);
  const last = React.useRef("");
  const target = (events.connected as HTMLElement | undefined) ?? (gl.domElement.parentNode as HTMLElement | null);

  React.useLayoutEffect(() => {
    if (!target) return;
    el.style.cssText = `position:absolute;top:0;left:0;pointer-events:none;z-index:${zIndex};will-change:transform;`;
    // the line above wiped where it was put: place it again on the next frame
    last.current = "";
    target.appendChild(el);
    const r = (root.current ??= createRoot(el));
    return () => {
      el.remove();
      // a root can't be unmounted while React is rendering; do it once this render is over
      setTimeout(() => {
        if (root.current === r && !el.isConnected) {
          r.unmount();
          root.current = null;
        }
      }, 0);
    };
  }, [el, target, zIndex]);

  React.useLayoutEffect(() => {
    root.current?.render(<div style={{ position: "absolute", transform: "translate3d(-50%,-50%,0)", ...style }}>{children}</div>);
  });

  const v = React.useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (!group.current) return;
    group.current.getWorldPosition(v);
    // something out of view (cut away with its wall) takes its label with it
    let shown = true;
    for (let o: THREE.Object3D | null = group.current; o && shown; o = o.parent) shown = o.visible;
    const behind = !shown || v.clone().sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())) < 0;
    v.project(camera);
    const x = ((v.x + 1) / 2) * size.width;
    const y = ((1 - v.y) / 2) * size.height;
    const next = behind ? "none" : `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    if (next === last.current) return;
    last.current = next;
    if (behind) el.style.display = "none";
    else {
      el.style.display = "";
      el.style.transform = next;
    }
  });

  return <group ref={group} position={position} />;
}
