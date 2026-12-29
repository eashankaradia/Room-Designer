import type { Material } from "three";
import { create } from "zustand";

/** The beds someone is lying in now: their cushions are put away, and the pillows laid flat. */
export const useInBed = create<{ beds: Record<string, true> }>()(() => ({ beds: {} }));

/** What each bed's covers are made of, for the part that lies over someone. */
export const coversOf = new Map<string, Material>();

/** The bed that a place to lie belongs to: `lie:<piece>:<side>` (see lying.ts). */
export const bedOf = (seat: string | null | undefined) => (seat?.startsWith("lie:") ? seat.slice(4, seat.lastIndexOf(":")) : undefined);

/** Which beds the people of one room are in. Only tells anyone when that changes. */
export class BedWatch {
  private now = "";
  look(people: Iterable<{ covered: boolean; seat?: string | null }>) {
    const ids: string[] = [];
    for (const a of people) {
      const bed = a.covered && bedOf(a.seat);
      if (bed) ids.push(bed);
    }
    const key = [...new Set(ids)].sort().join();
    if (key === this.now) return;
    const before = this.now ? this.now.split(",") : [];
    this.now = key;
    useInBed.setState(({ beds }) => {
      const next = { ...beds };
      for (const id of before) delete next[id];
      for (const id of ids) next[id] = true;
      return { beds: next };
    });
  }
}
