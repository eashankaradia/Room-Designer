// Valet tables and little boxes, at phone size: with a valet table selected, a box from Add > Home items
// goes straight into its tray; it changes design and opens, and is still so after a reload.
// Usage: node tests/e2e/little-boxes.mjs [baseUrl] [shotsDir]
import { chromium } from "playwright-core";
import { openAddSection, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 });
page.setDefaultTimeout(30000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const furniture = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Bedroom");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  Object.assign(r, { lengthCm: 200, widthCm: 180 });
  r.features = [];
  r.furniture = [{ id: "valet", name: "Valet table with a drawer", category: "dressingRoom", modelKind: "procedural", rotationDeg: 0, color: "#6b4a33", accentColor: "#b8934f", finish: { main: "walnut" }, params: { dressing: "valetTable" }, xCm: 100, zCm: 60, elevationCm: 0, widthCm: 46, depthCm: 36, heightCm: 66 }];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await toView(page, "plan");
await page.locator('[data-select="furniture:valet"]').first().click({ force: true });
const menu = await openAddSection(page, "add-home-items");
await menu.getByText("Little boxes and trays", { exact: true }).scrollIntoViewIfNeeded();
await page.waitForTimeout(800);
await page.screenshot({ path: `${shots}/phone-list.png` });
await menu.getByText("Wooden trinket box", { exact: true }).click();
await page.waitForTimeout(500);
let box = (await furniture()).find((f) => f.params.decor === "trinketBox");
check(box?.elevationCm === 64, "the box goes in the tray of the valet table, inside its rim");

await page.locator(`[data-select="furniture:${box.id}"]`).first().click({ force: true });
await page.getByTestId("piece-toolbar").waitFor();
const design = page.getByRole("combobox", { name: "Design", exact: true });
await page.getByRole("button", { name: "Toggle properties" }).click();
await design.scrollIntoViewIfNeeded();
await design.click();
await page.getByRole("option", { name: "Stitched leather box", exact: true }).click();
await page.waitForTimeout(300);
await page.getByRole("switch", { name: "Lid open" }).click();
await page.waitForTimeout(500);
await page.reload();
await page.locator('[data-select="furniture:valet"]').first().waitFor();
box = (await furniture()).find((f) => f.id === box.id);
check(box.params.decor === "leatherBox" && box.name === "Stitched leather box" && box.widthCm === 22 && box.finish.main === "leather", "it changes to another design, with its size, name and leather");
check(box.params.lidOpen === true && box.elevationCm === 64, "its lid stands open after a reload, still in the tray");
await toView(page, "dollhouse");
await page.waitForTimeout(9000);
await page.screenshot({ path: `${shots}/phone-3d.png` });
check(errors.length === 0, `no errors on the page ${errors.join("; ")}`);
await browser.close();
