// A portable projector: added onto a chest, its picture across the room, bigger and smaller, on and off; on a desktop or a phone.
// Usage: [REAL=1] node tests/e2e/projector.mjs [baseUrl] [shotsDir] [desktop|phone]
import { chromium } from "playwright-core";
import { openPieceDetails, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const only = process.argv[4];
const real = !!process.env.REAL;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};

async function run(name, options) {
  const page = await (await browser.newContext(options)).newPage();
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const beamer = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.find((f) => f.params.decor === "portableProjector"));
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill("Bedroom");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
  await page.evaluate(([ortho, realistic]) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms[0];
    Object.assign(r, { lengthCm: 460, widthCm: 380, ceilingHeightCm: 240, features: [] });
    r.lighting = { preset: "custom", daylight: 0.1, sunAzimuthDeg: 250, sunElevationDeg: 4, sunKelvin: 2400, ambient: 0.12, fixtures: 0.5, overhead: false, exposure: 1.2 };
    const b = { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0, elevationCm: 0 };
    r.furniture = [
      { ...b, id: "chest", name: "Desk", category: "desk", xCm: 230, zCm: 345, rotationDeg: 180, widthCm: 120, depthCm: 60, heightCm: 74, color: "#b58d62", accentColor: "#2d2a27", params: { legs: "metal", pedestal: "none" } },
      { ...b, id: "bed", name: "Bed", category: "bed", xCm: 90, zCm: 150, rotationDeg: 270, widthCm: 150, depthCm: 205, heightCm: 100, color: "#8f9a83", accentColor: "#b58d62", params: {} },
    ];
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
    const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
    ui.state.hintDismissed = true;
    ui.state.settings = { ...ui.state.settings, showDimensions: false, realisticLighting: realistic };
    if (ortho) ui.state.projection = "orthographic";
    localStorage.setItem("room-designer:ui", JSON.stringify(ui));
  }, [!!options.isMobile, real]);
  await page.reload();
  await page.locator("canvas").waitFor();
  await toView(page, "plan"); // quick to draw
  const settle = () => page.waitForTimeout(350);

  await page.locator('[data-select="furniture:chest"]').first().click({ force: true });
  await page.getByTestId("piece-toolbar").waitFor();
  await page.getByRole("button", { name: "Add furniture" }).first().click();
  await page.getByRole("textbox", { name: "Search products and furniture" }).fill("portable projector");
  await page.getByRole("menuitem", { name: /Portable projector/ }).first().click();
  await settle();
  const p = await beamer();
  check(Math.abs(p.elevationCm - 74) < 1 && Math.abs(p.xCm - 230) < 60, "it is put on the piece that was selected");
  check(p.rotationDeg === 180 && (await page.getByTestId("plan-projection").count()) === 1, "and shines across the room, as the plan shows");
  const inches = async () => parseInt(await page.getByTestId("picture-inches").innerText());
  const first = await inches();
  await page.getByTestId("picture-smaller").click();
  await settle();
  const less = await inches();
  await page.getByTestId("picture-bigger").click();
  await page.getByTestId("picture-bigger").click();
  await settle();
  const more = await inches();
  check(less < first && more === less + 20 && (await beamer()).params.pictureInches === more, `the picture goes from ${first} to ${less} to ${more} inches`);
  await page.screenshot({ path: `${shots}/projector-${name}-plan.png` });
  if (!options.isMobile) {
    await openPieceDetails(page).catch(() => {});
    await page.getByTestId("projector-options").scrollIntoViewIfNeeded();
    await page.getByLabel("Wall it shines on").click();
    await page.getByRole("option", { name: "East wall" }).click();
    await settle();
    check((await beamer()).rotationDeg === 270, "it can be turned to another wall by name");
    await page.getByLabel("Wall it shines on").click();
    await page.getByRole("option", { name: "North wall" }).click();
    await settle();
  }

  // the picture itself: how much the canvas differs between on and off
  await toView(page, "dollhouse");
  await page.waitForTimeout(real ? 12000 : 6000);
  await page.screenshot({ path: `${shots}/projector-${name}-on.png` });
  await page.getByTestId("power").click();
  await page.waitForTimeout(real ? 5000 : 2500);
  check((await beamer()).params.on === false, "it switches off");
  await page.screenshot({ path: `${shots}/projector-${name}-off.png` });
  await page.getByTestId("power").click();
  await settle();
  check((await beamer()).params.on === true, "and on again");
  check(errors.length === 0, "no errors: " + errors.join("; "));
}

try {
  if (only !== "phone") await run("desktop", { viewport: { width: 1360, height: 860 } });
  if (only !== "desktop") await run("phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
} finally {
  await browser.close();
}
