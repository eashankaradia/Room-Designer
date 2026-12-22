"use client";

import * as React from "react";
import type { BuiltPart } from "./kit";

/** Draws what a Kit built, rebuilding only when `key` changes. */
export function KitModel({ build, id, raycast = true }: { build: () => BuiltPart[]; id: string; raycast?: boolean }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const parts = React.useMemo(() => build(), [id]);
  // materials are shared between everything outdoors; only the shapes belong to this piece
  React.useEffect(() => () => parts.forEach((p) => p.geometry.dispose()), [parts]);
  return (
    <>
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.geometry} material={p.material} castShadow={p.shadow} receiveShadow {...(raycast ? {} : { raycast: () => null })} />
      ))}
    </>
  );
}
