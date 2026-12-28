// Photo mode: a ray-traced photo of the room, its camera, brightness, and the simpler picture where WebGPU is missing.
// Usage: node tests/e2e/photo.mjs [baseUrl] [outDir] [traced|simple]
import { chromium } from "playwright-core";
import { photoRoom } from "./fixtures/photo-room.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "/tmp";
const only = process.argv[4];
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};

/** The test room, open in a browser with or without WebGPU. */
async function open(webgpu, viewport) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium",
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox", ...(webgpu ? ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader"] : ["--disable-features=WebGPU"])],
  });
  const page = await browser.newPage({ viewport });
  if (!webgpu) await page.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill("Living room");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.waitForTimeout(400);
  const saved = JSON.parse(await page.evaluate(() => localStorage.getItem("room-designer:v1")));
  saved.state.rooms[0] = photoRoom(saved.state.rooms[0]);
  await page.evaluate((v) => localStorage.setItem("room-designer:v1", v), JSON.stringify(saved));
  await page.reload();
  await page.locator('[data-testid="viewport-canvas"] canvas').first().waitFor();
  await page.waitForTimeout(6000);
  return { browser, page, errors };
}
const rooms = (page) => page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms));
const brightness = (page) =>
  page.evaluate(() => {
    const c = document.querySelector('[data-testid="photo-mode"] canvas');
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let sum = 0, sq = 0;
    for (let i = 0; i < d.length; i += 4) (sum += d[i + 1]), (sq += d[i + 1] ** 2);
    const n = d.length / 4;
    return { mean: sum / n, spread: Math.sqrt(sq / n - (sum / n) ** 2), width: c.width, height: c.height };
  });

if (only !== "simple") {
  const { browser, page, errors } = await open(true, { width: 1200, height: 760 });
  await page.evaluate(() => (document.documentElement.dataset.photo = "192x4"));
  const before = await rooms(page);
  await page.getByTestId("photo-button").click();
  const mode = page.getByTestId("photo-mode");
  await mode.waitFor();
  await mode.locator('[role="radio"][aria-checked="true"]', { hasText: "Corner" }).waitFor();
  check(true, "photo mode opens on a corner view");
  await page.locator('[data-testid="photo-mode"][data-status="done"]').waitFor({ timeout: 170000 });
  const p = await brightness(page);
  check(p.width === 192 && p.height === 128, "the photo is the size and shape asked for");
  check(p.mean > 60 && p.mean < 215 && p.spread > 15, `the photo shows a well exposed room (average ${p.mean.toFixed(0)}, spread ${p.spread.toFixed(0)})`);
  await page.screenshot({ path: `${out}/photo-mode.png` });
  await mode.getByRole("radio", { name: "Brighter" }).click();
  await page.waitForTimeout(400);
  check((await brightness(page)).mean > p.mean + 8, "Brighter brightens it without taking it again");
  const [file] = await Promise.all([page.waitForEvent("download"), mode.getByRole("button", { name: "Save picture" }).click()]);
  check(file.suggestedFilename().endsWith(".jpg"), "it can be saved as a picture");
  await mode.getByRole("button", { name: "Back to editing" }).click();
  await mode.waitFor({ state: "detached" });
  check((await rooms(page)) === before, "the design is exactly as it was");
  check(errors.length === 0, "no errors " + errors.join("; ").slice(0, 300));
  await browser.close();
}

if (only !== "traced") {
  const { browser, page, errors } = await open(false, { width: 390, height: 760 });
  const before = await rooms(page);
  await page.getByTestId("photo-button").click();
  const mode = page.getByTestId("photo-mode");
  await mode.getByText("This browser can't trace light").waitFor({ timeout: 30000 });
  await mode.getByRole("img", { name: "Photo of the room" }).waitFor({ timeout: 170000 });
  const size = await mode.getByRole("img", { name: "Photo of the room" }).evaluate((i) => i.naturalWidth / i.naturalHeight);
  check(Math.abs(size - 0.8) < 0.01, "without WebGPU it takes the simpler picture, in the shape asked for");
  await page.screenshot({ path: `${out}/photo-simple.png` });
  await mode.getByRole("button", { name: "Back to editing" }).click();
  await mode.waitFor({ state: "detached" });
  check((await rooms(page)) === before, "the design is exactly as it was");
  check(errors.length === 0, "no errors " + errors.join("; ").slice(0, 300));
  await browser.close();
}
console.log("photo mode: all good");
