"use client";

import * as React from "react";
import { cx } from "@/components/ui";
import type { FurniturePlacement, ProceduralParams } from "@/lib/types";
import { SHADES, SHADE_GROUPS, chooseShade, shadeDef, shadePicture } from "@/lib/furniture/shades";

type Input = Pick<FurniturePlacement, "category" | "params"> & Partial<Pick<FurniturePlacement, "finish">>;

/** Every lamp shade as a picture, by what it is made of. */
export function ShadePicker({ f, setParams, locked }: { f: Input; setParams: (p: Partial<ProceduralParams>, extra?: Partial<FurniturePlacement>) => void; locked: boolean }) {
  const now = shadeDef(f.params.shade).id;
  return (
    <div role="radiogroup" aria-label="Lamp shade" className="space-y-2">
      <p className="text-xs text-muted">Shade</p>
      {SHADE_GROUPS.map((group) => (
        <div key={group}>
          <p className="mb-1 text-[11px] text-muted">{group}</p>
          <div className="grid grid-cols-4 gap-1.5">
            {SHADES.filter((s) => s.group === group).map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={now === id}
                disabled={locked}
                onClick={() => {
                  if (now === id) return;
                  const to = chooseShade(f, id);
                  setParams(to.params, to.extra);
                }}
                className={cx("self-start rounded-md border-2 p-1 text-center text-[11px] leading-tight transition-colors disabled:opacity-50", now === id ? "border-accent" : "border-transparent hover:border-line-strong")}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={shadePicture(id)} alt="" loading="lazy" className="aspect-square w-full rounded-[3px]" />
                <span className="mt-1 block">{label}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
