// The test room every "does it look real?" picture is taken in: a window with daylight, a natural oak
// floor, warm white walls, a walnut TV unit with a television, a fabric sofa, a rug, a coffee table and a floor lamp.

const piece = (id, name, category, at, size, colors, params, more = {}) => ({
  id, name, category, modelKind: "procedural",
  xCm: at[0], zCm: at[1], elevationCm: at[2] ?? 0, rotationDeg: at[3] ?? 0,
  widthCm: size[0], depthCm: size[1], heightCm: size[2],
  color: colors[0], accentColor: colors[1], params, ...more,
});

const furniture = [
  piece("sofa", "Three-seater sofa", "sofa", [58, 225, 0, 270], [220, 95, 84], ["#cfc4b2", "#6b4a33"], { arms: "both", chaise: "none", seatHeightCm: 45, legs: "tapered", scatter: 2, parts: { scatter: { color: "#8b6f55", finish: "wool" } } }, { finish: { main: "linen", accent: "walnut" } }),
  piece("rug", "Rug 200 × 290", "rug", [235, 215, 0, 0], [290, 200, 1.5], ["#ddd3c2", "#a8957a"], { shape: "rect" }),
  piece("coffee", "Coffee table", "coffeeTable", [205, 225, 0, 90], [120, 60, 38], ["#c19a6b", "#c19a6b"], { shape: "rect", legs: "tapered", corners: "rounded" }, { finish: { main: "oak", accent: "oak" } }),
  piece("tvunit", "TV unit", "tvUnit", [290, 22, 0, 0], [200, 42, 48], ["#5d3d29", "#2d2a27"], { fronts: "mixed", sections: 3, legs: "tapered" }, { finish: { main: "walnut" } }),
  piece("tv", "55\" TV on stand", "tv", [290, 22, 48, 0], [123, 25, 76], ["#111111", "#2b2826"], { screenInches: 55, tvMount: "stand", tvOn: false }),
  piece("lamp", "Floor lamp", "lighting", [42, 60, 0, 0], [42, 42, 160], ["#f1e7d6", "#2d2a27"], { lamp: "floor", shade: "drum" }, { light: { on: true, lumens: 800, kelvin: 2700 }, finish: { main: "linen" } }),
  piece("plant", "Olive tree", "plant", [455, 52, 0, 0], [70, 70, 165], ["#6f7f5c", "#cfc6b8"], { plantSpecies: "olive" }),
  piece("art", "Framed print", "wallArt", [2, 335, 125, 270], [52, 3, 72], ["#1f1d1b", "#f7f5f0"], { artDesign: "abstract", artFrame: "thin", artMount: true }),
  piece("books", "Books", "decoration", [205, 205, 38, 80], [30, 22, 9], ["#d8cbb6", "#8b6f55"], { decor: "booksStack" }),
  piece("vase", "Vase", "decoration", [205, 252, 38, 0], [16, 16, 26], ["#e4ddd0", "#8a7a66"], { decor: "vase" }),
];

const features = [
  { id: "win", type: "window", label: "Window", wall: "west", offsetCm: 110, elevationCm: 78, widthCm: 220, heightCm: 145, paneColumns: 2, paneRows: 1, sillDepthCm: 12, frameColor: "#f6f4ef", dressing: { kind: "curtains", color: "#e6dfd2", length: "floor", closedPct: 0, extendCm: 32, hardwareColor: "#2d2a27" } },
];

const D = (hex) => ({ ...hex });
export const LIGHTS = {
  day: D({ preset: "custom", daylight: 1, sunAzimuthDeg: 245, sunElevationDeg: 33, sunKelvin: 5200, ambient: 0.55, fixtures: 0, overhead: true, exposure: 1 }),
  evening: D({ preset: "custom", daylight: 0.06, sunAzimuthDeg: 285, sunElevationDeg: 2, sunKelvin: 2400, ambient: 0.12, fixtures: 1, overhead: true, exposure: 1.1 }),
};

const at = (x, y, z) => [(x - 260) / 100, y / 100, (z - 210) / 100];
export const VIEW = { id: "photo", name: "Photo", mode: "walk", projection: "perspective", position: at(495, 132, 395), target: at(165, 88, 120), createdAt: "2026-12-28T00:00:00.000Z" };
export const CLOSE = { id: "close", name: "Close", mode: "walk", projection: "perspective", position: at(255, 105, 345), target: at(75, 45, 235), createdAt: "2026-12-28T00:00:00.000Z" };

/** Turn a freshly made room into the test room. */
export function photoRoom(room, light = "day") {
  return {
    ...room, name: "Test living room", lengthCm: 520, widthCm: 420, ceilingHeightCm: 250, wallThicknessCm: 25, skirtingHeightCm: 14, skirtingProfile: "ogee",
    floorMaterial: "natural-oak", wallFinish: { kind: "paint", color: "#efe9df", sheen: "matt" }, wallFinishes: {}, ceilingColor: "#f7f5f1", skirtingColor: "#f4f1ea",
    lighting: LIGHTS[light], features, furniture, views: [VIEW, CLOSE],
  };
}
