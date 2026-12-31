"use client";

import * as React from "react";
import type { FurniturePlacement } from "@/lib/types";
import type { LittleBoxKind } from "@/lib/furniture/littleBoxes";
import { Parts, fill, type DressingMats } from "../dressing/DressingModel";
import { buildLittleBox } from "./buildLittleBox";

/** A little box, its lid shut or standing open. Its size is that of the box shut, so opening it changes nothing else. */
export function LittleBoxModel({ p, m, kind }: { p: FurniturePlacement; m: DressingMats; kind: LittleBoxKind }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const open = !!p.params.lidOpen;
  const parts = React.useMemo(() => {
    const shut = buildLittleBox(kind, { w, d, h, open: false });
    if (!open) return fill(shut, w, d, h);
    const built = fill(buildLittleBox(kind, { w, d, h, open }), w, d, h, shut);
    shut.forEach((q) => q.geometry.dispose());
    return built;
  }, [kind, open, w, d, h]);
  return <Parts parts={parts} m={m} />;
}
