// Panelling can run part of the way along a wall: Finishes > Panelling > Width has Full and Custom (and
// Half on a single wall), with a position and paint beside it. Then the same choices on a phone.
// Usage: node tests/e2e/panel-width.mjs [baseUrl]
import { chromium } from "playwright-core";
import { kitchenHome, openPanel, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: Number(process.env.SHOT_SCALE ?? 1) });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const room = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
const north = async () => (await room()).wallFinishes.north;
const settle = async () => {
  await page.waitForTimeout(1500);
  await page.getByText(/Rendering \d+%/).waitFor({ state: "hidden", timeout: 180000 }).catch(() => {});
  await page.waitForTimeout(1000);
};
const type = async (label, value) => {
  const field = page.locator("label", { hasText: label }).locator("xpath=..").locator("input").first();
  await field.fill(String(value));
  await field.press("Enter");
  await page.waitForTimeout(300);
};
const choose = (group, name) => page.getByRole("radiogroup", { name: group }).last().getByRole("radio", { name, exact: true }).click();

await kitchenHome(page, base);
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  r.wallFinish = { kind: "panelling", color: "#5f7a6b", panelling: "shaker", panelHeightCm: 120, upperColor: "#f1e3cf" };
  r.features.push({ id: "cb", type: "chimneyBreast", label: "Chimney breast", wall: "north", offsetCm: 60, elevationCm: 0, widthCm: 140, heightCm: r.ceilingHeightCm, depthCm: 35, hasFireplace: true, fireplaceWidthCm: 60, fireplaceHeightCm: 75 });
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await toView(page, "dollhouse");

await openPanel(page, "materials");
const every = page.getByRole("radiogroup", { name: "Panelling width" }).first();
check((await every.getByRole("radio", { name: "Full" }).getAttribute("aria-checked")) === "true", "panelling saved before runs the whole wall");
await every.getByRole("radio", { name: "Custom" }).click();
await type("Panelling width", 180);
check((await room()).wallFinish.panelWidthCm === 180, "every wall can have a width");
check(await page.getByText("Wall around", { exact: true }).first().isVisible(), "the paint around it can be chosen");
await settle();
await page.screenshot({ path: `${shots}/panel-every-wall.png` });
await every.getByRole("radio", { name: "Full" }).click();

// one wall of its own
await page.getByRole("button", { name: "Customise" }).first().click();
const L = (await room()).lengthCm;
await choose("Panelling width", "Half");
await page.waitForTimeout(300);
check((await north()).panelWidthCm === Math.round(L / 2), "Half is half of that wall");
await choose("Panelling position", "Right");
await page.waitForTimeout(300);
check((await north()).panelPlace === "right", "it can sit at the right");
await settle();
await page.screenshot({ path: `${shots}/panel-half-right.png` });
await choose("Panelling height", "Full");
await type("Panelling width", 140);
await choose("Panelling position", "Custom");
await type("From left corner", 60);
const f = await north();
check(f.panelWidthCm === 140 && f.panelFromCm === 60 && f.panelHeightCm === 0, "Custom takes any width and any gap");
check(await page.getByText("Shaker panels, 140 cm wide").first().isVisible(), "the wall's list says how wide it is");
await settle();
await page.screenshot({ path: `${shots}/panel-breast.png` });
await type("Panelling width", 230);
await type("From left corner", 130);
await settle();
await page.screenshot({ path: `${shots}/panel-across-breast.png` });

await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(800);
await page.getByRole("button", { name: "Toggle sidebar" }).click();
await page.waitForTimeout(500);
for (const name of ["Panelling width", "Panelling position"]) {
  const g = page.getByRole("radiogroup", { name }).last();
  await g.scrollIntoViewIfNeeded();
  const over = await g.evaluate((el) => [...el.querySelectorAll("[role=radio]")].some((b) => b.scrollWidth > b.clientWidth + 1));
  const box = await g.boundingBox();
  check(!over && box.x >= 0 && box.x + box.width <= 390, `the ${name.toLowerCase()} choices fit on a phone`);
}
await page.screenshot({ path: `${shots}/panel-phone.png` });
await choose("Panelling width", "Full");
await page.waitForTimeout(300);
check((await north()).panelWidthCm === 0 && !(await page.getByRole("radiogroup", { name: "Panelling position" }).count()), "Full takes it back to the whole wall");
check(errors.length === 0, `no page errors (${errors.join("; ")})`);
await browser.close();
