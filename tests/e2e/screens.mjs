// Screens and lights that switch on, a monitor with a light bar, and a TV in a wardrobe and on a chair; on a desktop and a phone.
// Usage: node tests/e2e/screens.mjs [baseUrl] [shotsDir] [desktop|phone]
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
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const piece = (id) => page.evaluate((i) => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.find((f) => f.id === i), id);
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill("Study");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
  await page.evaluate((ortho) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms[0];
    Object.assign(r, { lengthCm: 420, widthCm: 340, ceilingHeightCm: 240 });
    r.features = [];
    r.lighting = { preset: "custom", daylight: 0, sunAzimuthDeg: 250, sunElevationDeg: 4, sunKelvin: 2400, ambient: 0.05, fixtures: 0.7, overhead: false, exposure: 1.25 };
    const b = { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0, elevationCm: 0 };
    r.furniture = [
      { ...b, id: "desk", name: "Desk", category: "desk", xCm: 95, zCm: 32, widthCm: 150, depthCm: 60, heightCm: 74, color: "#b58d62", accentColor: "#2d2a27", params: { legs: "metal", pedestal: "none" } },
      { ...b, id: "mon", name: "Monitor", category: "monitor", xCm: 200, zCm: 220, widthCm: 61, depthCm: 20, heightCm: 46, color: "#151515", accentColor: "#3a3a3a", params: { screenInches: 27 } },
      { ...b, id: "lap", name: "Laptop", category: "laptop", xCm: 45, zCm: 36, elevationCm: 74, rotationDeg: 340, widthCm: 31, depthCm: 22, heightCm: 21, color: "#b9bcc0", accentColor: "#1c1c1c", params: {} },
      { ...b, id: "candles", name: "Candles", category: "decoration", xCm: 150, zCm: 30, elevationCm: 74, widthCm: 24, depthCm: 9, heightCm: 12, color: "#f2ead9", accentColor: "#8a6a4d", params: { decor: "candles" } },
      { ...b, id: "robe", name: "Wardrobe", category: "wardrobe", xCm: 290, zCm: 30, widthCm: 150, depthCm: 60, heightCm: 210, color: "#e6e0d5", accentColor: "#8a6a4d", params: { sections: 3, doorStyle: "shaker", handle: "knob" } },
      { ...b, id: "tv", name: "TV", category: "tv", xCm: 380, zCm: 290, rotationDeg: 180, widthCm: 97.2, depthCm: 25, heightCm: 62.5, color: "#111111", accentColor: "#2b2826", params: { screenInches: 43, tvMount: "stand" } },
      { ...b, id: "chair", name: "Dining chair", category: "diningChair", xCm: 95, zCm: 240, widthCm: 46, depthCm: 52, heightCm: 82, color: "#8f9a83", accentColor: "#6b4a33", params: { legs: "tapered", seatHeightCm: 46 } },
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

  const settle = () => page.waitForTimeout(350);
  const select = async (id) => {
    await page.keyboard.press("Escape");
    await page.locator(`[data-select="furniture:${id}"]`).first().click({ force: true });
    await page.getByTestId("piece-toolbar").waitFor();
  };
  const press = async (id) => {
    await page.getByTestId(id).click();
    await settle();
  };
  const putOn = async (thing) => {
    await page.getByRole("button", { name: "Put it on another piece" }).click();
    await page.getByRole("menuitem", { name: thing }).first().waitFor();
    await page.screenshot({ path: `${shots}/screens-${name}-put-${thing.source ? "in" : "on"}.png` });
    await page.getByRole("menuitem", { name: thing }).last().click();
    await settle();
  };

  await select("tv");
  await putOn("Dining chair");
  check(Math.abs((await piece("tv")).elevationCm - 46) < 6, "a TV stands on a chair");
  await putOn(/^Wardrobe/);
  const tv = await piece("tv");
  const robe = await piece("robe");
  check(robe.params.doorsOpen && tv.elevationCm > 5 && Math.abs(tv.xCm - 290) < 60, "a TV goes in the wardrobe, with its doors open");
  check(robe.params.noShelves?.length === 1, "the shelves in its way are out");
  await page.getByRole("button", { name: "Turn TV on" }).click();
  await settle();
  check((await piece("tv")).params.tvOn, "it switches on in there");

  await select("mon");
  await press("power");
  check((await piece("mon")).params.on === true, "the monitor switches on");
  await press("add-light-bar");
  const mon = await piece("mon");
  check(mon.params.lightBar && mon.light.on, "a light bar goes on the monitor, lit");
  check((await page.getByTestId("add-light-bar").count()) === 0, "and only one");
  const bar = await page.getByTestId("piece-toolbar").boundingBox();
  check(bar.height < 60, "the toolbar is on one line");
  await page.screenshot({ path: `${shots}/screens-${name}-plan.png` });

  await putOn("Desk");
  check((await piece("mon")).elevationCm === 74, "it goes on the desk");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Lights and curtains" }).click();
  for (const label of ["Laptop", "Candles"]) await page.getByRole("switch", { name: label }).click();
  await settle();
  check((await piece("lap")).params.on && (await piece("candles")).params.on, "the lights list switches the laptop and candles");
  await page.keyboard.press("Escape");
  await page.mouse.click(5, 300);

  await toView(page, "dollhouse");
  await page.waitForTimeout(4000);
  if (!phone) {
    await page.mouse.move(560, 330);
    for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -240);
  }
  await page.waitForTimeout(4000);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${shots}/screens-${name}-3d.png` });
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
