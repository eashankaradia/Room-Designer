"use client";

import { PenLine } from "lucide-react";
import { Button } from "@/components/ui";
import type { OutsideKind } from "@/lib/garden/drawOutside";
import { useUIStore } from "@/lib/store/uiStore";

/** At the top of the driveway and garage forms: draw it in place on the house plan rather than typing its size. */
export function DrawInstead({ kind, onDraw }: { kind: OutsideKind; onDraw: () => void }) {
  return (
    <div className="mb-4 border-b border-line pb-4">
      <Button
        variant="primary"
        className="w-full justify-center"
        onClick={() => {
          useUIStore.getState().askToDraw(kind);
          onDraw();
        }}
      >
        <PenLine className="h-4 w-4" /> Draw it on the house plan
      </Button>
      <p className="mt-1.5 text-[11.5px] text-muted">In any shape, right where it goes. Or set its size here:</p>
    </div>
  );
}
