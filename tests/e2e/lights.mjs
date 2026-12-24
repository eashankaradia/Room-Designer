// Pictures with a light above, and the light designs: Add > Lighting lists them in groups; a lit picture
// goes on the wall already shining, switches off and on without rebuilding the view, and any picture
// can be given a light. Then a room with them is photographed in 3D, on the plan and at phone size.
// Usage: node tests/e2e/lights.mjs [baseUrl]
import { chromium } from "playwright-core";
import { openPieceDetails, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.setDefaultTimeout(90000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.addInitScript(() => {
  window.__links = 0;
  const was = WebGL2RenderingContext.prototype.linkProgram;
  WebGL2RenderingContext.prototype.linkProgram = function (...a) {
    window.__links++;
    return was.apply(this, a);
  };
});
const room = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
const addMenu = () => page.getByRole("button", { name: "Add furniture or a product" }).click();

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Living Room");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

// one Lighting row opens every light, in groups
await addMenu();
await page.getByTestId("add-lighting").click();
let menu = page.getByRole("menu").last();
await menu.getByText("Pictures", { exact: true }).waitFor();
for (const name of ["Picture with light (50 × 70)", "Picture light only", "Chandelier", "Spotlight track", "Up-down wall light", "Arc floor lamp", "Mushroom table lamp", "Floor lamp"])
  check((await menu.getByText(name, { exact: true }).count()) === 1, `${name} is in the lighting list`);
await page.screenshot({ path: `${shots}/lights-menu.png` });
await menu.getByText("Picture with light (50 × 70)", { exact: true }).click();
await page.waitForTimeout(400);
let r = await room();
const pic = r.furniture.find((f) => f.category === "wallArt");
check(pic.params.pictureLight && pic.light.on && pic.elevationCm > 0, "a lit picture goes on the wall");
check(r.lighting.fixtures > 0, "and its light shines, even though the room's lights were dimmed to nothing");

// switching it off and on doesn't rebuild the view
await page.waitForTimeout(5000);
const links = await page.evaluate(() => window.__links);
await page.getByRole("button", { name: "Turn light off" }).click();
await page.waitForTimeout(1500);
check((await room()).furniture.find((f) => f.id === pic.id).light.on === false, "the toolbar's bulb turns the picture light off");
await page.getByRole("button", { name: "Turn light on" }).click();
await page.waitForTimeout(1500);
check((await page.evaluate(() => window.__links)) === links, "switching it builds no new shaders, so nothing freezes");

// the fitting's metal, and taking the light away and putting it back
await openPieceDetails(page);
await page.getByRole("radiogroup", { name: "Picture light fitting" }).getByRole("radio", { name: "Black" }).click();
await page.waitForTimeout(200);
check((await room()).furniture.find((f) => f.id === pic.id).params.pictureLightFinish === "black", "the fitting can be black");
await page.getByRole("switch", { name: /Light above it/ }).click();
await page.waitForTimeout(200);
check(!(await room()).furniture.find((f) => f.id === pic.id).params.pictureLight, "Light above it switches the fitting off the picture");
await page.getByRole("switch", { name: /Light above it/ }).click();

// a picture light added with a picture selected goes above it
await addMenu();
await page.getByTestId("add-lighting").click();
await page.getByRole("menu").last().getByText("Picture light only", { exact: true }).click();
await page.waitForTimeout(300);
r = await room();
const own = r.furniture.find((f) => f.params.lamp === "picture");
check(own.xCm === pic.xCm && own.elevationCm === pic.elevationCm + pic.heightCm + 1, "a picture light on its own goes just above the selected picture");

// swap a design in the properties panel
await addMenu();
await page.getByLabel("Search products and furniture").fill("chandelier");
await page.getByRole("menuitem", { name: /^Chandelier/ }).click();
await page.waitForTimeout(300);
await openPieceDetails(page);
await page.getByRole("combobox", { name: "Light design" }).click();
await page.getByRole("option", { name: "Long bar pendant" }).click();
await page.waitForTimeout(300);
r = await room();
const bar = r.furniture.find((f) => f.params.lamp === "pendant");
check(bar.params.lampStyle === "bar" && bar.widthCm === 120 && bar.elevationCm + bar.heightCm === r.ceilingHeightCm - 40, "Design swaps the chandelier for a bar at its own size, its top at the same height");

/** Put pieces in the room and set it to evening. */
const furnish = async (kind) => {
  await page.evaluate((kind) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms[0];
    Object.assign(r, { lengthCm: 520, widthCm: 360, ceilingHeightCm: 240 });
    r.features = [];
    r.lighting = { preset: "custom", daylight: 0, sunAzimuthDeg: 250, sunElevationDeg: 4, sunKelvin: 2400, ambient: 0.05, fixtures: 1, overhead: true, exposure: 1.25 };
    const b = { modelKind: "procedural", rotationDeg: 0, elevationCm: 0, accentColor: "#2d2a27" };
    const l = (lumens, kelvin = 2700, more = {}) => ({ on: true, lumens, kelvin, ...more });
    const lamp = (id, lamp, lampStyle, x, z, y, [w, d, h], color, accentColor, light, rotationDeg = 0) => ({ ...b, id, name: id, category: "lighting", xCm: x, zCm: z, elevationCm: y, widthCm: w, depthCm: d, heightCm: h, color, accentColor, rotationDeg, params: { lamp, lampStyle, shade: lampStyle === "tripod" ? "drum" : "none" }, light });
    const art = (id, x, y, w, h, params, color = "#1f1d1b") => ({ ...b, id, name: id, category: "wallArt", xCm: x, zCm: 1.5, elevationCm: y, widthCm: w, depthCm: 3, heightCm: h, color, accentColor: "#f7f5f0", params: { artFrame: "thin", artMount: true, pictureLight: true, ...params }, light: l(250) });
    const BR = "#b8934f";
    r.furniture =
      kind === "pictures"
        ? [
            art("small", 95, 115, 52, 72, { artDesign: "botanical" }),
            art("wide", 260, 115, 102, 72, { artDesign: "landscape", artMount: false }, BR),
            art("small2", 425, 115, 52, 72, { artDesign: "abstract", pictureLightFinish: "black" }),
            { ...b, id: "sofa", name: "Sofa", category: "sofa", xCm: 260, zCm: 55, widthCm: 210, depthCm: 95, heightCm: 85, color: "#cfc4b2", params: { arms: "both", seatHeightCm: 45, legs: "tapered" } },
            { ...b, id: "rug", name: "Rug", category: "rug", xCm: 260, zCm: 200, widthCm: 290, depthCm: 200, heightCm: 1.5, color: "#d8cbb6", accentColor: "#a8957a", params: { shape: "rect" } },
          ]
        : [
            lamp("chandelier", "pendant", "chandelier", 90, 180, 150, [70, 70, 50], "#f4efe4", BR, l(1100)),
            lamp("cluster", "pendant", "cluster", 210, 180, 140, [50, 50, 60], "#f4efe4", BR, l(700)),
            lamp("row", "pendant", "row", 330, 180, 150, [110, 24, 26], "#3c4a42", BR, l(700)),
            lamp("bar", "pendant", "bar", 450, 180, 150, [110, 6, 6], "#2d2a27", "#2d2a27", l(700)),
            lamp("track", "spot", "track", 260, 70, 224, [100, 10, 16], "#2d2a27", "#2d2a27", l(700, 2700, { beamDeg: 40, tiltDeg: -35 })),
            lamp("flush", "ceiling", "flush", 430, 90, 232, [40, 40, 8], "#f4efe4", "#2d2a27", l(400)),
            lamp("updown", "wall", "upDown", 40, 6, 160, [10, 12, 20], "#2d2a27", "#2d2a27", l(500)),
            lamp("swing", "wall", "swing", 120, 22.5, 125, [18, 45, 30], "#2d2a27", BR, l(350)),
            lamp("arc", "floor", "arc", 240, 40, 0, [120, 36, 200], "#d8d4cb", "#8d8a84", l(500)),
            lamp("tripod", "floor", "tripod", 350, 40, 0, [56, 56, 150], "#f1e7d6", "#9b7350", l(400)),
            lamp("reading", "floor", "reading", 410, 40, 0, [26, 50, 140], "#2d2a27", BR, l(300)),
            { ...b, id: "table", name: "Table", category: "sideboard", xCm: 470, zCm: 25, widthCm: 90, depthCm: 45, heightCm: 70, color: "#b58d62", params: { fronts: "doors", sections: 2, legs: "tapered" } },
            lamp("desk", "table", "desk", 450, 26, 70, [18, 45, 45], "#3c4a42", BR, l(250)),
            lamp("mushroom", "table", "mushroom", 492, 24, 70, [28, 28, 32], "#f4efe4", "#f4efe4", l(250)),
          ];
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
    const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
    ui.state.hintDismissed = true;
    localStorage.setItem("room-designer:ui", JSON.stringify(ui));
  }, kind);
  await page.reload();
  await page.getByTestId("view-switcher").first().waitFor();
};
const pause = (ms) => page.waitForTimeout(ms);
for (const kind of ["pictures", "designs"]) {
  await furnish(kind);
  await toView(page, "dollhouse");
  await page.locator("canvas").waitFor();
  await pause(7000);
  await page.screenshot({ path: `${shots}/lights-${kind}-3d.png` });
  await page.keyboard.press("5");
  await page.locator(`[data-select="furniture:${kind === "pictures" ? "wide" : "arc"}"]`).waitFor();
  await pause(500);
  await page.screenshot({ path: `${shots}/lights-${kind}-plan.png` });
}
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);

// the list fits a phone
await page.setViewportSize({ width: 390, height: 844 });
await pause(500);
await addMenu();
await page.getByTestId("add-lighting").click();
menu = page.getByRole("menu").last();
await menu.getByText("Pictures", { exact: true }).waitFor();
const box = await menu.boundingBox();
check(box.x >= 0 && box.x + box.width <= 390, "the lighting list fits on a phone screen");
await page.screenshot({ path: `${shots}/lights-phone-menu.png` });
await browser.close();
console.log("lights e2e passed");
