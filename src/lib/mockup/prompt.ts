import type { FurniturePlacement, Room } from "../types";
import { CATEGORY_META } from "../furniture/catalog";
import { FLOOR_MATERIALS } from "../materials/floors";
import { finishLabel, resolveWallFinish } from "../materials/walls";
import { wallName, wallsOf } from "../geometry/shape";

/**
 * The words sent with the 3D view when asking an AI for a realistic picture.
 * The view itself fixes the layout; the words say what everything is made of
 * and insist that nothing moves, appears or disappears.
 */

const NAMED: [string, number, number, number][] = [
  ["white", 245, 245, 242], ["off-white", 236, 230, 218], ["cream", 238, 226, 196], ["beige", 214, 196, 166], ["sand", 200, 178, 140],
  ["taupe", 150, 135, 120], ["light grey", 200, 200, 198], ["grey", 140, 140, 140], ["charcoal", 60, 62, 64], ["black", 25, 25, 25],
  ["warm brown", 130, 90, 60], ["dark brown", 80, 55, 40], ["walnut", 105, 75, 55], ["oak", 190, 150, 105], ["tan", 190, 140, 95],
  ["terracotta", 190, 100, 70], ["rust", 160, 80, 45], ["mustard", 205, 160, 55], ["yellow", 230, 205, 80], ["blush pink", 225, 185, 180],
  ["pink", 220, 140, 160], ["burgundy", 110, 35, 50], ["red", 190, 50, 45], ["sage green", 160, 175, 145], ["olive green", 110, 115, 70],
  ["forest green", 45, 85, 60], ["emerald green", 30, 120, 85], ["teal", 40, 110, 115], ["duck egg blue", 175, 200, 200], ["light blue", 165, 195, 220],
  ["navy", 35, 45, 75], ["blue", 60, 95, 160], ["lilac", 180, 165, 200], ["brass", 180, 150, 80], ["chrome", 200, 205, 210],
];

export function colourName(hex: string | undefined): string {
  if (!hex) return "";
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16);
  if (Number.isNaN(n)) return "";
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  let best = NAMED[0];
  let dist = Infinity;
  for (const c of NAMED) {
    // weighted distance, closer to how eyes judge colour
    const d = 2 * (c[1] - r) ** 2 + 4 * (c[2] - g) ** 2 + 3 * (c[3] - b) ** 2;
    if (d < dist) {
      dist = d;
      best = c;
    }
  }
  return best[0];
}

function describePiece(p: FurniturePlacement): string {
  const type = CATEGORY_META[p.category].label.toLowerCase();
  const size = `${Math.round(p.widthCm)}×${Math.round(p.depthCm)}×${Math.round(p.heightCm)} cm`;
  // a product's own name usually says what it is better than its type does
  const what = p.productId && p.name ? `${p.name} (${type})` : `${colourName(p.color)} ${type}`;
  const accent = p.accentColor && p.accentColor !== p.color ? `, ${colourName(p.accentColor)} details` : "";
  return `${what}${accent}, ${size}`;
}

const TIME_WORDS: Record<number, string> = { 8: "soft morning daylight", 12: "bright midday daylight", 16: "warm afternoon daylight", 19: "golden evening light", 22: "night, lit by the room's lamps" };

/** Plain words for how big the room is, so the AI doesn't inflate it. */
export function roomSize(room: Pick<Room, "lengthCm" | "widthCm">): string {
  const m2 = (room.lengthCm * room.widthCm) / 10000;
  return m2 < 9 ? "small" : m2 < 16 ? "modest-sized" : m2 < 25 ? "medium-sized" : "large";
}

export function mockupPrompt(room: Room, angle: string, photos = 0): string {
  const floor = FLOOR_MATERIALS.find((f) => f.id === room.floorMaterial)?.name ?? "wood";
  const walls = wallsOf(room);
  const wallBits = [...new Set(walls.map((w) => finishLabel(resolveWallFinish(room, w.id)) + " " + colourName(resolveWallFinish(room, w.id).color)))];
  const special = walls
    .map((w) => ({ w, f: room.wallFinishes[w.id] }))
    .filter((x) => x.f)
    .map((x) => `${wallName(room, x.w.id).toLowerCase()}: ${finishLabel(x.f!).toLowerCase()} in ${colourName(x.f!.color)}`);
  const pieces = room.furniture.filter((f) => f.category !== "person").slice(0, 30).map(describePiece);
  const t = room.lighting.sunTime;
  const light = t ? `${TIME_WORDS[t.hour] ?? "natural daylight"} in ${t.season}` : "natural daylight";
  return [
    photos
      ? `Image 1 is a 3D render of the room. ${photos === 1 ? "Image 2 is a real photo" : `Images 2 to ${photos + 1} are real photos`} of the same room. Turn image 1 into a photorealistic interior photograph: take the real floor, walls, windows, doors, ceiling, light and finishes from the photos, but take the camera angle, layout and furniture only from image 1.`
      : "Image 1 is a 3D render of a room. Turn it into a photorealistic interior photograph of the same room.",
    "Keep exactly the same camera angle and framing. Every wall, corner, edge, door and window stays exactly where image 1 shows it, so the room keeps its real size: do not make the room bigger, deeper, wider or taller, and do not add floor, ceiling or wall that image 1 doesn't show.",
    "Every piece of furniture stays in exactly the same place, size and shape, and takes up the same share of the floor as in image 1. Do not add, remove or move anything.",
    "Replace the flat 3D surfaces with real materials, soft realistic shadows, natural reflections and fabric texture. Same lens and perspective as image 1, natural interior photograph, interior design magazine style.",
    `Room: ${room.name}, a ${roomSize(room)} room (${Math.round(room.lengthCm)} × ${Math.round(room.widthCm)} cm), ceiling ${Math.round(room.ceilingHeightCm)} cm. View: ${angle}, at eye level inside the room.`,
    `Floor: ${floor}. Walls: ${wallBits.slice(0, 2).join("; ").toLowerCase()}${special.length ? `; ${special.join("; ")}` : ""}.`,
    pieces.length ? `Furniture: ${pieces.join("; ")}.` : "",
    `Light: ${light}.`,
  ]
    .filter(Boolean)
    .join("\n");
}
