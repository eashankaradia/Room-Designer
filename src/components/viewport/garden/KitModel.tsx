"use client";

import * as React from "react";
import type { BuiltPart } from "./kit";

/** Models drawn more than once, and how many are drawn from each. */
const sharing = new Map<string, { parts: BuiltPart[]; uses: number }>();

/** Draws what a Kit built, rebuilding only when `id` changes. With `shared`, all with the same `id` draw one set of shapes. */
export function KitModel({ build, id, raycast = true, shared = false }: { build: () => BuiltPart[]; id: string; raycast?: boolean; shared?: boolean }) {
  const parts = React.useMemo(() => {
    const has = shared ? sharing.get(id) : undefined;
    if (has) return has.parts;
    const made = build();
    if (shared) sharing.set(id, { parts: made, uses: 0 });
    return made;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, shared]);
  // materials are shared between everything outdoors; only the shapes belong to this piece
  React.useEffect(() => {
    if (!shared) return () => parts.forEach((p) => p.geometry.dispose());
    const entry = sharing.get(id) ?? { parts, uses: 0 };
    sharing.set(id, entry);
    entry.uses++;
    return () => {
      if (--entry.uses > 0) return;
      if (sharing.get(id) === entry) sharing.delete(id);
      entry.parts.forEach((p) => p.geometry.dispose());
    };
  }, [parts, id, shared]);
  return (
    <>
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.geometry} material={p.material} castShadow={p.shadow} receiveShadow {...(raycast ? {} : { raycast: () => null })} />
      ))}
    </>
  );
}
