// Curtains on a window: a pole or a track, how wide they are, and how much each covers when open.
// Usage: node tests/e2e/curtains.mjs [baseUrl] [outDir]   (PHONE=1 for phone size)
import { chromium } from "playwright-core";
import fs from "node:fs";
import { kitchenHome } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "test-results/curtains";
const phone = !!process.env.PHONE;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const shot = async (n) => {
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${phone ? "phone-" : ""}${n}.png` });
};
const room = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
const dressing = async () => (await room()).features.find((f) => f.id === "w1").dressing;

await kitchenHome(page, base);
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const w = raw.state.rooms[0].features.find((f) => f.id === "w1");
  // on the far wall, so the 3D view shows it
  w.wall = "north";
  w.offsetCm = 190;
  w.dressing = { kind: "curtains", color: "#8fa39a", length: "floor", closedPct: 0, extendCm: 20, hardwareColor: "#2d2a27" };
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();

// the window's own panel (on a phone it slides in from the right)
const panel = page.getByRole("complementary", { name: "Properties" });
const togglePanel = async () => {
  if (phone) await page.getByRole("button", { name: "Toggle properties" }).click();
};
/** A photograph of the 3D view, without the panel over it on a phone. */
const look = async (n) => {
  if (phone) await panel.getByRole("button", { name: /close/i }).first().click();
  await shot(n);
  await togglePanel();
  await page.waitForTimeout(400);
};
await togglePanel();
await panel.getByRole("button", { name: /^Window/ }).first().click();
const rail = panel.getByRole("radiogroup", { name: "Hang curtains from" });
await rail.scrollIntoViewIfNeeded();
check((await rail.getByRole("radio", { name: "Pole" }).getAttribute("aria-checked")) === "true", "curtains from before hang on a pole");
await look("1-pole");
await rail.getByRole("radio", { name: "Track" }).click();
await page.waitForTimeout(600);
check((await dressing()).hanging === "track" && (await dressing()).hardwareColor === "#f2f0eb", "a tap hangs them on a white track");

const width = panel.getByRole("radiogroup", { name: "Curtain width" }).first();
const full = panel.getByLabel("Full width").first();
await width.getByRole("radio", { name: "Window" }).click();
check((await full.inputValue()) === "110", "as wide as the window");
await width.getByRole("radio", { name: "Wider" }).click();
check((await full.inputValue()) === "150", "a bit wider");
await full.fill("180");
await full.press("Enter");
await page.waitForTimeout(600);
check((await dressing()).extendCm === 35, "any width typed in");
await panel.getByLabel("Each, when open").first().fill("50");
await panel.getByLabel("Each, when open").first().press("Enter");
await page.waitForTimeout(600);
check((await dressing()).openWidthCm === 50, "how much each curtain covers when open");
await shot("2-panel");
await look("2-track");
await width.getByRole("radio", { name: "Full wall" }).click();
await look("3-full-wall");
check(errors.length === 0, `no page errors ${errors.join("; ")}`);
await browser.close();
