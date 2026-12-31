// The streaming menu on a TV that is on: it scrolls by itself, rests in between, and stops when the TV is off; on a desktop and a phone.
// Usage: node tests/e2e/tv-menu.mjs [baseUrl] [shotsDir] [desktop|phone]
import { chromium } from "playwright-core";
import { toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const only = process.argv[4];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};

async function run(name, options) {
  const phone = !!options.isMobile;
  const page = await (await browser.newContext(options)).newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // counts the menu's pictures sent to the graphics chip, by their size
  await page.addInitScript(() => {
    window.sent = [];
    const send = WebGL2RenderingContext.prototype.texSubImage2D;
    WebGL2RenderingContext.prototype.texSubImage2D = function (...a) {
      const from = a.at(-1);
      if (from instanceof HTMLCanvasElement && [640, 960, 384].includes(from.width)) window.sent.push({ w: from.width, at: performance.now() });
      return send.apply(this, a);
    };
  });
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill("Lounge");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
  await page.evaluate((ortho) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms[0];
    Object.assign(r, { lengthCm: 380, widthCm: 320, ceilingHeightCm: 240 });
    r.features = [];
    r.lighting = { preset: "custom", daylight: 0.25, sunAzimuthDeg: 250, sunElevationDeg: 4, sunKelvin: 2400, ambient: 0.3, fixtures: 0.7, overhead: false, exposure: 1.25 };
    const b = { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0, elevationCm: 0 };
    r.furniture = [
      { ...b, id: "unit", name: "TV unit", category: "tvUnit", xCm: 190, zCm: 22, widthCm: 180, depthCm: 40, heightCm: 45, color: "#b58d62", accentColor: "#2d2a27", params: {} },
      { ...b, id: "tv", name: "TV", category: "tv", xCm: 190, zCm: 4, elevationCm: 85, widthCm: 166, depthCm: 6, heightCm: 95, color: "#111111", accentColor: "#2b2826", params: { screenInches: 75, tvMount: "wall", tvOn: true } },
    ];
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
    const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
    ui.state.hintDismissed = true;
    ui.state.settings = { ...ui.state.settings, showDimensions: false };
    if (ortho) ui.state.projection = "orthographic";
    localStorage.setItem("room-designer:ui", JSON.stringify(ui));
  }, phone);
  await page.reload();
  await page.locator("canvas").waitFor();
  await toView(page, "dollhouse");
  await page.waitForFunction(() => window.sent.length > 3);
  await page.waitForTimeout(3000);

  const during = async (ms) => {
    const from = await page.evaluate(() => performance.now());
    await page.waitForTimeout(ms);
    return page.evaluate((f) => window.sent.filter((s) => s.at >= f), from);
  };
  const sent = await during(12000);
  const gaps = sent.slice(1).map((s, i) => s.at - sent[i].at);
  console.log(`${name}: ${(sent.length / 12).toFixed(1)} pictures a second, longest rest ${Math.round(Math.max(...gaps))} ms, quickest ${Math.round(Math.min(...gaps))} ms`);
  check(sent.length >= 6, "the menu scrolls by itself");
  check(sent.every((s) => s.w === (phone ? 640 : 960)), "drawn at the size meant for this device");
  check(Math.max(...gaps) > 600, "nothing is drawn while it keeps still");
  check(sent.length / 12 < 8.4, "no more pictures than the scenery needed before");
  for (let i = 0; i < 3; i++) {
    await page.screenshot({ path: `${shots}/tv-menu-${name}-${i + 1}.png` });
    await page.waitForTimeout(1700);
  }

  // off: it rests
  await page.getByRole("button", { name: "Lights and curtains" }).click();
  await page.getByRole("switch", { name: /^TV/ }).click();
  await page.waitForTimeout(3000);
  check((await during(4000)).length === 0, "off, nothing moves");
  await page.getByRole("switch", { name: /^TV/ }).click();
  await page.waitForTimeout(1500);
  check((await during(5000)).length > 0, "on again, it goes on");
  check(errors.length === 0, `no page errors on ${name}` + (errors.length ? ": " + errors.join(" | ") : ""));
}

try {
  const runs = {
    desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 },
    phone: { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  };
  await Promise.all(Object.entries(runs).filter(([n]) => !only || n === only).map(([n, o]) => run(n, o)));
} finally {
  await browser.close();
}
