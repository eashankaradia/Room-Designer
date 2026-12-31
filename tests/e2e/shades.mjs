// Lamp shades: ready-made lamps in Add > Lighting, and every shade as a picture in the piece panel.
// Swapping one changes the lamp in place, keeps its size and light, and survives a reload. Then rooms
// of them are photographed lit and by day, and the panel at phone size.
// Usage: node tests/e2e/shades.mjs [baseUrl]
import { chromium } from "playwright-core";
import { openPieceDetails, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
const page = await context.newPage();
page.setDefaultTimeout(60000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const room = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
const lamp = async () => (await room()).furniture.find((f) => f.category === "lighting");
const pick = async (name) => {
  await page.getByRole("radiogroup", { name: "Lamp shade" }).getByRole("radio", { name, exact: true }).click();
  await page.waitForTimeout(400);
};

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Living Room");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

await page.getByRole("button", { name: "Add furniture or a product" }).click();
await page.getByLabel("Search products and furniture").fill("rattan pendant");
await page.getByRole("menuitem", { name: /^Rattan pendant/ }).click();
await page.waitForTimeout(400);
const first = await lamp();
check(first.params.shade === "rattan" && first.light.on, "a rattan pendant can be added, already on");

await openPieceDetails(page);
const shades = page.getByRole("radiogroup", { name: "Lamp shade" });
check((await shades.getByRole("radio").count()) === 22, "the panel shows all 22 shades");
await shades.scrollIntoViewIfNeeded();
await page.waitForTimeout(800);
check(await shades.getByRole("radio", { name: "Woven rattan" }).getAttribute("aria-checked") === "true", "with its own marked");
await pick("Pleated");
let now = await lamp();
check(now.params.shade === "pleated" && now.color === "#f1e7d6", "a pleated shade comes in its own cream");
check(now.widthCm === first.widthCm && now.heightCm === first.heightCm && now.elevationCm === first.elevationCm && now.light.lumens === first.light.lumens, "size, height and brightness stay as they were");
await pick("Scalloped");
await page.screenshot({ path: `${shots}/shades-panel.png` });
await page.reload();
await page.getByTestId("view-switcher").first().waitFor();
now = await lamp();
check(now.params.shade === "scalloped", "the shade is still there after a reload");

/** A room of lamps, in the evening or by day. */
const furnish = (list, evening) =>
  page.evaluate(
    ([list, evening]) => {
      const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
      const r = raw.state.rooms[0];
      Object.assign(r, { lengthCm: 460, widthCm: 320, ceilingHeightCm: 240 });
      r.features = [];
      r.lighting = { preset: "custom", daylight: evening ? 0 : 1, sunAzimuthDeg: 200, sunElevationDeg: evening ? 4 : 45, sunKelvin: evening ? 2400 : 5500, ambient: evening ? 0.05 : 0.5, fixtures: evening ? 1 : 0, overhead: true, exposure: evening ? 1.25 : 1 };
      const b = { modelKind: "procedural", rotationDeg: 0, elevationCm: 0, accentColor: "#2d2a27" };
      r.furniture = [
        { ...b, id: "unit", name: "Sideboard", category: "sideboard", xCm: 230, zCm: 25, widthCm: 300, depthCm: 45, heightCm: 70, color: "#b58d62", params: { fronts: "doors", sections: 5, legs: "tapered" } },
        ...list.map(([id, kind, shade, x, z, y, [w, h], color, accentColor = "#b8934f", params = {}]) => ({ ...b, id, name: id, category: "lighting", xCm: x, zCm: z, elevationCm: y, widthCm: w, depthCm: w, heightCm: h, color, accentColor, params: { lamp: kind, shade, ...params }, light: { on: true, lumens: 350, kelvin: 2700 } })),
      ];
      localStorage.setItem("room-designer:v1", JSON.stringify(raw));
      const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
      ui.state.hintDismissed = true;
      localStorage.setItem("room-designer:ui", JSON.stringify(ui));
    },
    [list, evening],
  );
const C = "#f1e7d6";
const SETS = {
  one: [
    ["rattan", "pendant", "rattan", 80, 170, 150, [50, 36], "#c79a62"],
    ["paper", "pendant", "paper", 180, 170, 145, [50, 46], "#f7f2e6"],
    ["metal", "pendant", "metalDome", 280, 170, 150, [42, 28], "#3c4a42"],
    ["petals", "pendant", "petals", 380, 170, 145, [50, 42], "#f2ede3"],
    ["pleated", "table", "pleated", 120, 25, 70, [34, 50], C, "#7f9a8c"],
    ["scalloped", "table", "scalloped", 230, 25, 70, [34, 50], C, "#c98f7a", { lampBase: "bottle" }],
    ["dome", "table", "metalDome", 340, 25, 70, [32, 46], "#7a2f2c"],
  ],
  two: [
    ["slatted", "pendant", "slatted", 80, 170, 150, [46, 38], "#c9a274"],
    ["ribbed", "pendant", "ribbed", 180, 170, 150, [30, 30], "#eef1f0"],
    ["fringed", "pendant", "fringed", 280, 170, 145, [50, 36], "#b9705a"],
    ["origami", "pendant", "origami", 380, 170, 145, [46, 36], "#f7f2e6"],
    ["bell", "table", "bell", 120, 25, 70, [34, 52], C, "#b8934f", { lampBase: "column" }],
    ["square", "table", "square", 230, 25, 70, [28, 50], C, "#4b4a47", { lampBase: "block" }],
    ["tiered", "floor", "tiered", 415, 40, 0, [44, 160], C],
  ],
};
for (const [name, list] of Object.entries(SETS))
  for (const evening of name === "one" ? [true, false] : [true]) {
    await furnish(list, evening);
    await page.reload();
    await page.getByTestId("view-switcher").first().waitFor();
    await toView(page, "dollhouse");
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${shots}/shades-${name}-${evening ? "evening" : "day"}.png` });
  }

// the pictures fit a phone's panel, and choosing one works there
await page.keyboard.press("5");
await page.setViewportSize({ width: 390, height: 844 });
await page.locator('[data-select="furniture:fringed"]').first().click();
await page.getByRole("button", { name: "Toggle properties" }).click();
await page.waitForTimeout(400);
await openPieceDetails(page);
await shades.scrollIntoViewIfNeeded();
await page.waitForTimeout(800);
const box = await shades.boundingBox();
check(box.x >= 0 && box.x + box.width <= 390, "the shades fit across a phone");
await page.screenshot({ path: `${shots}/shades-phone.png` });
await pick("Layered petals");
check((await room()).furniture.find((f) => f.id === "fringed").params.shade === "petals", "and one can be picked there");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
console.log("shades e2e passed");
