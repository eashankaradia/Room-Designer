"use client";

import * as React from "react";
import { Button, ColorField, Dialog, FieldLabel, Select, TextInput, cx } from "@/components/ui";
import { templateShape } from "@/lib/geometry/shape";
import { DEFAULT_ROOM_INPUT, ROOM_LIMITS, validateRoomInput, type RoomInput } from "@/lib/defaults";
import { FLOOR_MATERIALS } from "@/lib/materials/floors";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import type { FloorMaterialId } from "@/lib/types";

const DIMENSIONS: Array<{ key: keyof typeof ROOM_LIMITS; label: string; hint: string }> = [
  { key: "lengthCm", label: "Length", hint: "west to east wall" },
  { key: "widthCm", label: "Width", hint: "north to south wall" },
  { key: "ceilingHeightCm", label: "Ceiling height", hint: "floor to ceiling" },
  { key: "wallThicknessCm", label: "Wall thickness", hint: "" },
  { key: "skirtingHeightCm", label: "Skirting height", hint: "0 for none" },
];

type StartShape = "rect" | "L" | "T" | "bay" | "draw";
const SHAPES: Array<{ id: StartShape; label: string }> = [
  { id: "rect", label: "Rectangle" },
  { id: "L", label: "L-shape" },
  { id: "T", label: "T-shape" },
  { id: "bay", label: "With a bay" },
  { id: "draw", label: "I'll draw it" },
];

/** A small outline of each starting shape. */
function ShapeGlyph({ id }: { id: StartShape }) {
  const pts: Record<Exclude<StartShape, "draw">, string> = {
    rect: "3,5 21,5 21,19 3,19",
    L: "3,5 21,5 21,12 12,12 12,19 3,19",
    T: "3,5 21,5 21,11 16,11 16,19 8,19 8,11 3,11",
    bay: "3,9 9,9 9,4 15,4 15,9 21,9 21,19 3,19",
  };
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
      {id === "draw" ? (
        <path d="M4 19 L10 7 L16 13 L20 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeDasharray="2.5 2" />
      ) : (
        <polygon points={pts[id]} fill="currentColor" fillOpacity={0.12} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      )}
    </svg>
  );
}

export const floorOptions = FLOOR_MATERIALS.map((m) => ({ value: m.id, label: m.name, swatch: m.swatch, group: m.group }));

/** Room creation form: exact interior dimensions in centimetres. */
export function RoomForm({ onCreated, compact }: { onCreated?: () => void; compact?: boolean }) {
  const addRoom = useProjectStore((s) => s.addRoom);
  const select = useUIStore((s) => s.select);
  const requestFrame = useUIStore((s) => s.requestFrame);
  const [input, setInput] = React.useState<RoomInput>(DEFAULT_ROOM_INPUT);
  const [raw, setRaw] = React.useState<Record<string, string>>(() =>
    Object.fromEntries(DIMENSIONS.map((d) => [d.key, String(DEFAULT_ROOM_INPUT[d.key])])),
  );
  const [touched, setTouched] = React.useState(false);
  const [shape, setShape] = React.useState<StartShape>("rect");

  const parsed: RoomInput = {
    ...input,
    ...Object.fromEntries(DIMENSIONS.map((d) => [d.key, raw[d.key].trim() === "" ? NaN : Number(raw[d.key].replace(",", "."))])),
  };
  const errors = validateRoomInput(parsed);
  const valid = Object.keys(errors).length === 0;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    const id = addRoom(parsed);
    select({ kind: "room" });
    requestFrame();
    if (id && shape !== "rect" && shape !== "draw") useProjectStore.getState().setRoomShape(id, templateShape(shape, parsed.lengthCm, parsed.widthCm));
    // walls first, then doors and windows, then furniture
    if (id) useUIStore.getState().setSetup(id, "walls", shape === "draw");
    onCreated?.();
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div>
        <FieldLabel htmlFor="room-name">Room name</FieldLabel>
        <TextInput
          id="room-name"
          placeholder="e.g. Living room"
          value={input.name}
          autoFocus={!compact}
          onChange={(e) => setInput({ ...input, name: e.target.value })}
          aria-invalid={touched && !!errors.name}
        />
        {touched && errors.name && <p className="mt-1 text-[11px] text-danger">{errors.name}</p>}
      </div>

      <div>
        <p className="label-caps mb-2">Shape</p>
        <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Room shape">
          {SHAPES.map((sh) => (
            <button
              key={sh.id}
              type="button"
              role="radio"
              aria-checked={shape === sh.id}
              onClick={() => setShape(sh.id)}
              className={cx(
                "flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-[11.5px] leading-tight",
                shape === sh.id ? "border-ink bg-panel text-ink" : "border-line text-ink-soft hover:border-line-strong",
              )}
            >
              <ShapeGlyph id={sh.id} />
              {sh.label}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[11.5px] text-muted">You can move any wall or corner next, before adding furniture.</p>
      </div>

      <div>
        <p className="label-caps mb-2">{shape === "rect" ? "Interior dimensions" : "Overall interior size"}</p>
        <div className={cx("grid gap-3", compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3")}>
          {DIMENSIONS.map((d) => (
            <div key={d.key}>
              <FieldLabel htmlFor={`room-${d.key}`} hint={d.hint}>
                {d.label}
              </FieldLabel>
              <div className="relative">
                <TextInput
                  id={`room-${d.key}`}
                  inputMode="decimal"
                  value={raw[d.key]}
                  onChange={(e) => setRaw({ ...raw, [d.key]: e.target.value })}
                  className="pr-9 tabular-nums"
                  aria-invalid={!!errors[d.key]}
                />
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11.5px] text-muted">cm</span>
              </div>
              {errors[d.key] && <p className="mt-1 text-[11px] text-danger">{errors[d.key]}</p>}
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11.5px] text-muted">
          Measure wall to wall at floor level, finished surface to finished surface. Dimensions are kept exactly as entered.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Select<FloorMaterialId> label="Floor" value={input.floorMaterial} onChange={(v) => setInput({ ...input, floorMaterial: v })} options={floorOptions} />
        <ColorField label="Wall colour" value={input.wallColor} onChange={(v) => setInput({ ...input, wallColor: v })} />
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button type="submit" variant="primary" disabled={touched && !valid}>
          Create room
        </Button>
      </div>
    </form>
  );
}

export function CreateRoomDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="New room" description="Enter the room's real measurements. You'll add doors, windows and other features next." width="max-w-xl">
      <RoomForm onCreated={() => onOpenChange(false)} />
    </Dialog>
  );
}
