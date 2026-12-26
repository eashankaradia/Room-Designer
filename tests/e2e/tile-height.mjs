// Tiles, brick and plaster can stop part of the way up a wall: Finishes > Plaster & tile > Height has
// Dado, Halfway, Full and Custom, with paint above. Chimney breasts, pillars and alcoves follow the
// same line. Then the same choices are checked on a phone.
// Usage: node tests/e2e/tile-height.mjs [baseUrl]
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
const finish = async () => (await room()).wallFinish;
const settle = async () => {
  await page.waitForTimeout(1500);
  await page.getByText(/Rendering \d+%/).waitFor({ state: "hidden", timeout: 180000 }).catch(() => {});
  await page.waitForTimeout(1500);
};

await kitchenHome(page, base);
// something that stands out from the wall, something let into it, and a height left over from panelling
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  r.wallFinish = { ...r.wallFinish, panelHeightCm: 90 };
  r.features.push(
    { id: "cb", type: "chimneyBreast", label: "Chimney breast", wall: "north", offsetCm: 60, elevationCm: 0, widthCm: 140, heightCm: r.ceilingHeightCm, depthCm: 35, hasFireplace: true, fireplaceWidthCm: 60, fireplaceHeightCm: 75 },
    { id: "al", type: "alcove", label: "Alcove", wall: "north", offsetCm: 260, elevationCm: 80, widthCm: 80, heightCm: 100, depthCm: 12 },
    { id: "pl", type: "structural", label: "Pillar", wall: "north", offsetCm: 390, elevationCm: 0, widthCm: 35, heightCm: r.ceilingHeightCm, depthCm: 35 },
  );
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();

await openPanel(page, "materials");
await page.getByRole("radiogroup", { name: "Finish type" }).first().getByRole("radio", { name: "Plaster & tile" }).click();
await page.getByRole("radio", { name: "Metro tiles" }).first().click();
const height = page.getByRole("radiogroup", { name: "Tile height" }).first();
check((await height.getByRole("radio", { name: "Full" }).getAttribute("aria-checked")) === "true", "tiles start floor to ceiling, whatever panelling was before");

const { ceilingHeightCm: H } = await room();
await height.getByRole("radio", { name: "Halfway" }).click();
await page.waitForTimeout(300);
check((await finish()).decorativeHeightCm === Math.round(H / 2), "Halfway stops them at half the ceiling height");
check(await page.getByText("Wall above", { exact: true }).first().isVisible(), "the paint above can be chosen");
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  raw.state.rooms[0].wallFinish = { ...raw.state.rooms[0].wallFinish, color: "#4f7f78", upperColor: "#f1e3cf" };
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await toView(page, "dollhouse");
await settle();
await page.screenshot({ path: `${shots}/tiles-halfway.png` });

await openPanel(page, "materials");
await height.getByRole("radio", { name: "Custom" }).click();
const field = page.locator("label", { hasText: "Tile height" }).locator("xpath=..").locator("input").first();
await field.fill("165");
await field.press("Enter");
await page.waitForTimeout(300);
check((await finish()).decorativeHeightCm === 165, "Custom takes any height");
await settle();
await page.screenshot({ path: `${shots}/tiles-custom.png` });

await page.getByRole("radio", { name: "Exposed brick" }).first().click();
check(await page.getByRole("radiogroup", { name: "Brick height" }).first().isVisible(), "brick has a height too");
await settle();
await page.screenshot({ path: `${shots}/brick-custom.png` });
await page.getByRole("radio", { name: "Metro tiles" }).first().click();
await height.getByRole("radio", { name: "Full" }).click();
await page.waitForTimeout(300);
check((await finish()).decorativeHeightCm === 0 && !(await page.getByText("Wall above", { exact: true }).count()), "Full takes them back to the ceiling");
await height.getByRole("radio", { name: "Dado 90" }).click();

await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(800);
await page.getByRole("button", { name: "Toggle sidebar" }).click();
await page.waitForTimeout(500);
await height.scrollIntoViewIfNeeded();
const over = await height.evaluate((el) => [...el.querySelectorAll("[role=radio]")].some((b) => b.scrollWidth > b.clientWidth + 1));
const box = await height.boundingBox();
check(!over && box.x >= 0 && box.x + box.width <= 390, "the height choices fit on a phone");
await page.screenshot({ path: `${shots}/tiles-phone.png` });
check(errors.length === 0, `no page errors (${errors.join("; ")})`);
await browser.close();
