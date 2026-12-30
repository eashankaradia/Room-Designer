import { moveResting } from "../geometry/rest";
import type { FurniturePlacement } from "../types";

/** Pieces that belong together: a group that is kept, or several picked just now. */

/** Everything that goes with a piece, itself first. `picked` are the ones chosen together on screen. */
export function together(furniture: FurniturePlacement[], id: string, picked: readonly string[] = []): FurniturePlacement[] {
  const me = furniture.find((f) => f.id === id);
  if (!me) return [];
  const start = picked.includes(id) ? furniture.filter((f) => f.id === id || picked.includes(f.id)) : [me];
  const groups = new Set(start.map((f) => f.groupId).filter(Boolean));
  if (!groups.size && start.length === 1) return start;
  const ids = new Set(start.map((f) => f.id));
  return [me, ...furniture.filter((f) => f.id !== id && (ids.has(f.id) || (f.groupId && groups.has(f.groupId))))];
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Where the others go when one of them has moved or turned: along with it, turning about it. What is locked stays. */
export function alongWith(before: FurniturePlacement[], id: string, to: Pick<FurniturePlacement, "xCm" | "zCm" | "rotationDeg">, picked: readonly string[] = []): Record<string, Pick<FurniturePlacement, "xCm" | "zCm" | "rotationDeg">> {
  const [me, ...mates] = together(before, id, picked);
  if (!me || !mates.length) return {};
  const turn = to.rotationDeg - me.rotationDeg;
  if (!turn && to.xCm === me.xCm && to.zCm === me.zCm) return {};
  const a = (turn * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return Object.fromEntries(
    mates
      .filter((m) => !m.locked)
      .map((m) => {
        const [x, z] = [m.xCm - me.xCm, m.zCm - me.zCm];
        return [m.id, { xCm: r1(to.xCm + x * c - z * s), zCm: r1(to.zCm + x * s + z * c), rotationDeg: r1((((m.rotationDeg + turn) % 360) + 360) % 360) }];
      }),
  );
}

/** The furniture once the rest of the group has followed `id`, each coming to rest on whatever is under it unless things may float. */
export function followed(before: FurniturePlacement[], after: FurniturePlacement[], id: string, picked: readonly string[], floating: boolean): FurniturePlacement[] {
  const me = after.find((f) => f.id === id);
  if (!me) return after;
  const to = alongWith(before, id, me, picked);
  return Object.entries(to).reduce((all, [mate, at]) => (floating ? all.map((f) => (f.id === mate ? { ...f, ...at } : f)) : moveResting(all, mate, at)), after);
}
