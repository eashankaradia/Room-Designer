// Dressing table designs: one added from the Add menu, changed into another and back, given another mirror shape,
// its lid shut, and all of them photographed in 3D and on the plan.
// Usage: node tests/e2e/dressing-table-designs.mjs [baseUrl]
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
const room = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
const table = async () => (await room()).furniture.find((f) => f.category === "dressingTable");
const pause = (ms) => page.waitForTimeout(ms);

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Dressing room");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

await page.getByRole("button", { name: "Add furniture or a product" }).click();
await page.getByLabel("Search products and furniture").fill("hollywood dressing table");
await page.getByRole("menuitem", { name: /^Hollywood dressing table/ }).click();
await pause(300);
let t = await table();
check(t.params.tableDesign === "hollywood" && t.light?.on, "a Hollywood dressing table is added with its bulbs lit");
await openPieceDetails(page);

const design = async (name) => {
  await page.getByRole("combobox", { name: "Dressing table design" }).click();
  await page.getByRole("option", { name, exact: true }).click();
  await pause(400);
  return table();
};
const shapes = page.getByRole("radiogroup", { name: "Mirror shape" });
t = await design("Art Deco");
check(t.params.tableDesign === "deco" && t.widthCm === 135 && t.params.mirrorLights === "bulbs", "it becomes an Art Deco one of the same width, with its lights kept");
check(await shapes.getByRole("radio", { name: "Round" }).isChecked(), "with that design's round mirror");
check((await page.getByRole("combobox", { name: "Legs", exact: true }).count()) === 0, "and no legs to choose, as it has none");
await shapes.getByRole("radio", { name: "Three-part" }).click();
await pause(300);
check((await table()).params.tableMirror === "triple", "the mirror can be another shape");
t = await design("Lift-up mirror");
check(!t.params.tableMirror && t.heightCm === 116 && (await shapes.count()) === 0, "the lift-up one has its own mirror, in the lid");
await page.getByRole("switch", { name: /^Lid up/ }).click();
await pause(300);
check((await table()).heightCm === 76, "with the lid shut it is as low as a desk");
await page.getByRole("switch", { name: /^Lid up/ }).click();
t = await design("Classic");
check(!t.params.tableDesign && t.heightCm === 140, "and it can go back to the classic one");

// all ten along two walls
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  Object.assign(r, { lengthCm: 760, widthCm: 420, ceilingHeightCm: 240, features: [] });
  const b = { modelKind: "procedural", rotationDeg: 0, elevationCm: 0 };
  const all = [
    ["hollywood", 135, 45, 150, "#f4f2ee", "#c9a24a", { mirrorLights: "bulbs" }],
    ["french", 115, 46, 142, "#efe9dd", "#b8934f", {}],
    ["deco", 130, 46, 146, "#5d3d29", "#c9a24a", {}, { main: "walnut" }],
    ["curved", 115, 42, 145, "#e4d9ca", "#c9a24a", {}],
    ["scandi", 100, 42, 135, "#d3b48c", "#d3b48c", { legs: "splayed" }, { main: "oak", accent: "oak" }],
    ["floating", 100, 38, 142, "#d8c3b8", "#c9a24a", { mirrorLights: "strips" }],
    ["liftUp", 110, 48, 116, "#8e938f", "#c9a24a", { legs: "tapered" }],
    ["kidney", 120, 56, 132, "#d9b8b0", "#f4f2ee", {}, { main: "linen" }],
    ["shelves", 120, 42, 150, "#f4f2ee", "#b58d62", { legs: "tapered", contents: { l0: { things: [{ kind: "perfume" }] } } }],
    ["steel", 110, 45, 146, "#a87b4f", "#26221f", {}, { main: "oak" }],
  ];
  r.furniture = all.map(([id, widthCm, depthCm, heightCm, color, accentColor, params, finish], i) => ({
    ...b, id, name: id, category: "dressingTable", widthCm, depthCm, heightCm, color, accentColor, finish,
    xCm: 76 + (i % 5) * 152, zCm: (i < 5 ? 0 : 210) + depthCm / 2, params: { tableDesign: id, pedestal: "none", withMirror: true, ...params },
    ...(params.mirrorLights ? { light: { on: true, lumens: 700, kelvin: 3000 } } : {}),
  }));
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
  ui.state.hintDismissed = true;
  localStorage.setItem("room-designer:ui", JSON.stringify(ui));
});
await page.reload();
await page.getByTestId("view-switcher").first().waitFor();
await toView(page, "dollhouse");
await pause(8000);
await page.screenshot({ path: `${shots}/table-designs-3d.png` });
await toView(page, "plan");
await pause(1500);
check((await page.locator('g[data-select^="furniture:"] polygon').count()) >= 2, "the curved tables are drawn curved on the plan");
await page.screenshot({ path: `${shots}/table-designs-plan.png` });

// as on Eashan's phone: straight-on (orthographic) view with realistic lighting
await page.setViewportSize({ width: 390, height: 844 });
await page.evaluate(() => {
  const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
  Object.assign(ui.state.settings, { realisticLighting: true });
  ui.state.projection = "orthographic";
  localStorage.setItem("room-designer:ui", JSON.stringify(ui));
});
await page.reload();
await page.getByTestId("view-switcher").first().waitFor();
await toView(page, "dollhouse");
await pause(9000);
await page.screenshot({ path: `${shots}/table-designs-phone.png` });
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
console.log("dressing table designs e2e passed");
