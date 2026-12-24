// The ring lamp, and a dressing table with its mirror off, on, and lit: added from the Add menu's search,
// changed in the properties panel, switched from the toolbar without rebuilding the view, then photographed.
// Usage: node tests/e2e/dressing-table.mjs [baseUrl]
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
page.setDefaultTimeout(60000);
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
const pause = (ms) => page.waitForTimeout(ms);
const add = async (search, name) => {
  await page.getByRole("button", { name: "Add furniture or a product" }).click();
  await page.getByLabel("Search products and furniture").fill(search);
  await page.getByRole("menuitem", { name }).click();
  await pause(300);
};

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Dressing room");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

await add("dressing table with mirror", /^Dressing table with mirror/);
const table = async () => (await room()).furniture.find((f) => f.category === "dressingTable");
await openPieceDetails(page);
const mirror = page.getByRole("switch", { name: /^Mirror/ });
const lights = page.getByRole("radiogroup", { name: "Lights on the mirror" });
await mirror.click();
await pause(200);
let t = await table();
check(t.params.withMirror === false && t.heightCm === 76, "the mirror comes off and the table is its own height");
check((await lights.count()) === 0, "with no mirror, no lights are offered");
await mirror.click();
await lights.getByRole("radio", { name: "Bulbs" }).click();
await pause(200);
t = await table();
check(t.heightCm === 140 && t.params.mirrorLights === "bulbs" && t.light.on, "the mirror goes back on, with bulbs that are lit");
check((await room()).lighting.fixtures > 0, "and they shine even though the room's lights were dimmed to nothing");

await pause(4000);
const links = await page.evaluate(() => window.__links);
await page.getByRole("button", { name: "Turn light off" }).click();
await pause(1200);
check((await table()).light.on === false, "the toolbar's bulb turns the mirror's lights off");
await page.getByRole("button", { name: "Turn light on" }).click();
await pause(1200);
check((await page.evaluate(() => window.__links)) === links, "switching them builds no new shaders, so nothing freezes");

// a ring lamp added with the table selected stands on it
await add("ring lamp", /^Ring lamp/);
const ring = (await room()).furniture.find((f) => f.params.lampStyle === "ring");
check(ring?.params.lamp === "table" && ring.light.on, "a ring lamp can be added, and is on");
check(ring.elevationCm >= 75 && ring.elevationCm <= 78, "it stands on the dressing table's top");

// all three tables and a desk, in the evening
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  Object.assign(r, { lengthCm: 560, widthCm: 320, ceilingHeightCm: 240, features: [] });
  r.lighting = { preset: "custom", daylight: 0.25, sunAzimuthDeg: 250, sunElevationDeg: 4, sunKelvin: 2400, ambient: 0.2, fixtures: 1, overhead: true, exposure: 1.2 };
  const b = { modelKind: "procedural", rotationDeg: 0, elevationCm: 0, zCm: 24 };
  const on = (lumens, kelvin) => ({ on: true, lumens, kelvin });
  const table = (id, xCm, heightCm, params, light) => ({ ...b, id, name: id, category: "dressingTable", xCm, widthCm: 110, depthCm: 45, heightCm, color: "#f4f2ee", accentColor: "#c9b48d", params: { legs: "tapered", pedestal: "none", ...params }, ...(light ? { light } : {}) });
  r.furniture = [
    table("plain", 75, 76, { withMirror: false }),
    table("bulbs", 210, 140, { withMirror: true, mirrorLights: "bulbs" }, on(700, 3000)),
    table("strips", 345, 140, { withMirror: true, mirrorLights: "strips" }, on(700, 3000)),
    { ...b, id: "desk", name: "Desk", category: "desk", xCm: 485, zCm: 32, widthCm: 120, depthCm: 60, heightCm: 74, color: "#b58d62", accentColor: "#2d2a27", params: { legs: "metal", pedestal: "right" } },
    { ...b, id: "ring", name: "Ring lamp", category: "lighting", xCm: 485, zCm: 24, elevationCm: 74, widthCm: 28, depthCm: 20, heightCm: 48, color: "#fbf8f2", accentColor: "#2d2a27", params: { lamp: "table", lampStyle: "ring", shade: "none" }, light: on(600, 4000) },
  ];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
  ui.state.hintDismissed = true;
  localStorage.setItem("room-designer:ui", JSON.stringify(ui));
});
await page.reload();
await page.getByTestId("view-switcher").first().waitFor();
for (const [name, realistic, size] of [["desktop", false, [1280, 800]], ["phone-realistic", true, [390, 844]]]) {
  await page.setViewportSize({ width: size[0], height: size[1] });
  if (realistic) {
    // as on Eashan's phone: straight-on (orthographic) view with realistic lighting
    await page.evaluate(() => {
      const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
      Object.assign(ui.state.settings, { realisticLighting: true });
      ui.state.projection = "orthographic";
      localStorage.setItem("room-designer:ui", JSON.stringify(ui));
    });
    await page.reload();
    await page.getByTestId("view-switcher").first().waitFor();
  }
  await toView(page, "dollhouse");
  await page.locator("canvas").waitFor();
  await pause(8000);
  await page.screenshot({ path: `${shots}/dressing-table-${name}.png` });
}
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
console.log("dressing table e2e passed");
