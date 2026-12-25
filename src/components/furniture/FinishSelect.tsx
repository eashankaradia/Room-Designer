"use client";

import { Select } from "@/components/ui";
import { SURFACE_FINISHES, SURFACE_GROUPS } from "@/lib/materials/surfaces";
import type { SurfaceFinishId } from "@/lib/types";

/** Pick what something is made of, under headings: fabrics, woods, metals, stone. */
export function FinishSelect({ label, value, onChange, disabled }: { label: string; value: SurfaceFinishId | undefined; onChange: (id: SurfaceFinishId) => void; disabled?: boolean }) {
  return (
    <Select<SurfaceFinishId>
      label={label}
      value={value ?? "plain"}
      disabled={disabled}
      onChange={onChange}
      options={[
        { value: "plain", label: "Plain colour" },
        ...SURFACE_GROUPS.flatMap((g) => SURFACE_FINISHES.filter((d) => d.group === g && d.id !== "plain").map((d) => ({ value: d.id, label: d.name, group: d.group }))),
      ]}
    />
  );
}
