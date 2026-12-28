// Media wall designs: add one by name, change it to others in place with its TV staying in, and set its shape,
// facing, fire and lights; on a desktop and a phone.
// Usage: node tests/e2e/media-wall-designs.mjs [baseUrl] [shotsDir] [desktop|phone]
import { chromium } from "playwright-core";
import { addBySearch, openPieceDetails, toView } from "./helpers.mjs";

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
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const all = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);
  const mw = async () => (await all()).find((f) => f.category === "mediaWall");
  const tv = async () => (await all()).find((f) => f.category === "tv");
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill("Living");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
  await page.evaluate((ortho) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms[0];
    Object.assign(r, { lengthCm: 560, widthCm: 380, ceilingHeightCm: 240, features: [] });
    r.furniture = [
      { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0, elevationCm: 80, id: "tv", name: '65" TV', category: "tv", xCm: 280, zCm: 3, widthCm: 145.9, depthCm: 6, heightCm: 82.9, color: "#111111", accentColor: "#2b2826", params: { screenInches: 65, tvMount: "wall", tvOn: true } },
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
  await toView(page, "plan"); // quick to draw

  // on a phone the piece's panel is a drawer, opened and closed from the top bar
  let shown = !phone;
  const panel = async (open) => {
    if (!phone || shown === open) return;
    if (open) await page.getByRole("button", { name: "Toggle properties" }).click();
    else await page.mouse.click(8, 500);
    shown = open;
    await page.waitForTimeout(400);
  };
  const pick = async (label, option) => {
    await page.getByRole("combobox", { name: label, exact: true }).click();
    await page.getByRole("option", { name: option, exact: true }).click();
    await page.waitForTimeout(250);
  };
  const inAlcove = async () => {
    const [t, w] = [await tv(), await mw()];
    return Math.abs(t.xCm - w.xCm) < w.widthCm / 2 && t.zCm - t.depthCm / 2 > 3 && t.zCm - t.depthCm / 2 < 14;
  };

  await addBySearch(page, "Curved media wall with fluting");
  await page.waitForTimeout(400);
  check((await mw())?.params.mediaShape === "curved" && (await inAlcove()), "a new design goes behind the TV, which goes in it");
  const width = (await mw()).widthCm;
  await panel(true);
  await openPieceDetails(page);
  for (const [design, label, has] of [
    ["Brick media wall with log stores", "Brick and logs", (p) => p.mediaFace === "brick" && p.mediaLeft === "logs" && !p.mediaShape],
    ["Floating walnut media wall", "Floating walnut", (p) => p.mediaFloat && p.lowUnit === "drawers" && !p.fire],
    ["Chimney breast with alcove shelves", "Chimney breast", (p) => p.mediaShape === "chimney" && p.fire && !p.mediaFloat],
  ]) {
    await pick("Media wall design", label);
    const w = await mw();
    check(has(w.params) && w.name === design && w.widthCm === width, `it changes to "${design}" at the same size`);
    check(w.params.recessInches === 65 && (await inAlcove()), "and the TV stays in it");
    await page.getByRole("combobox", { name: "Media wall design" }).scrollIntoViewIfNeeded();
    if (design.startsWith("Chimney")) await page.screenshot({ path: `${shots}/designs-${name}-panel.png` });
    await panel(false);
    await toView(page, "dollhouse");
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${shots}/designs-${name}-${design.split(" ")[0]}.png` });
    await toView(page, "plan");
    await panel(true);
  }
  const design = page.getByTestId("storage-design");
  if (!(await design.count())) await page.getByRole("button", { name: /^Design your media wall/ }).click();
  await pick("Middle is faced with", "Stacked stone");
  await design.getByRole("switch", { name: "Floats off the floor" }).click();
  await design.getByRole("switch", { name: "Lines of light up the front" }).click();
  await page.waitForTimeout(250);
  const p = (await mw()).params;
  check(p.mediaFace === "stone" && p.mediaFloat && p.mediaLines, "its facing, floating and lines of light are set on their own");
  check((await page.getByRole("combobox", { name: "Media wall design" }).innerText()).includes("Your own"), "and it is then a design of your own");
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  check(!wide, "nothing runs off the side");
  await design.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/designs-${name}-options.png` });
  check(errors.length === 0, `no page errors on ${name}` + (errors.length ? ": " + errors.join(" | ") : ""));
}

try {
  const runs = {
    desktop: { viewport: { width: 1280, height: 800 } },
    phone: { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  };
  await Promise.all(Object.entries(runs).filter(([n]) => !only || n === only).map(([n, o]) => run(n, o)));
} finally {
  await browser.close();
}
