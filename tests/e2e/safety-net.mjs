// The 3D view rebuilds itself when the browser drops its WebGL context (phones do this in the background).
// Usage: node tests/e2e/safety-net.mjs [baseUrl]
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
const check = (cond, msg) => {
  if (!cond) throw new Error("FAILED: " + msg);
  console.log("ok -", msg);
};

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor({ timeout: 120000 });
await page.getByLabel("Room name").fill("Living room");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Skip to furniture" }).click();
const canvas = page.locator('[data-testid="viewport-canvas"] canvas');
await canvas.waitFor({ timeout: 180000 });
await page.waitForTimeout(2000);

const before = await canvas.elementHandle();
await page.evaluate(() => {
  const c = document.querySelector('[data-testid="viewport-canvas"] canvas');
  const gl = c.getContext("webgl2") || c.getContext("webgl");
  gl.getExtension("WEBGL_lose_context").loseContext();
});
await page.waitForFunction((old) => {
  const c = document.querySelector('[data-testid="viewport-canvas"] canvas');
  if (!c || c === old) return !!c;
  return false;
}, before, { timeout: 30000 });
await page.waitForTimeout(3000);
const alive = await page.evaluate(() => {
  const c = document.querySelector('[data-testid="viewport-canvas"] canvas');
  const gl = c.getContext("webgl2") || c.getContext("webgl");
  return gl && !gl.isContextLost();
});
check(alive, "the 3D view is rebuilt with a working context after the context is lost");
check((await page.getByTestId("view-crashed").count()) === 0, "no crash screen");

// A full device: saving fails, and the save status says so instead of claiming it saved
await page.evaluate(() => {
  const real = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (k === "room-designer:v1") throw new DOMException("full", "QuotaExceededError");
    return real.call(this, k, v);
  };
});
await page.getByRole("button", { name: "Add furniture or a product" }).click();
await page.getByRole("menuitem", { name: /^Armchair/ }).first().click();
await page.getByText("Not saved: this device is full").waitFor({ timeout: 10000 });
check(true, "a save that doesn't fit on the device is reported in the save status");
await browser.close();
