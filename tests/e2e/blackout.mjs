// Blackout curtains and blinds: picking them for a window, closing off their edges, and the dark they make by day.
// Usage: node tests/e2e/blackout.mjs [baseUrl] [outDir]   (PHONE=1 for phone size, SHOTS=1 for pictures only, UI=1 for the panel only)
import { chromium } from "playwright-core";
import fs from "node:fs";
import { kitchenHome } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "test-results/blackout";
const phone = !!process.env.PHONE;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await kitchenHome(page, base);

/** Three windows on the far wall, dressed like this, on a summer's day. */
const dress = async (dressings, realistic = false, sunAzimuthDeg = 200) => {
  await page.evaluate(({ dressings, realistic, sunAzimuthDeg }) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms[0];
    r.lengthCm = 600;
    r.compass = { wall: "north", bearingDeg: 180 };
    r.features = dressings.map((d, i) => ({
      id: `w${i + 1}`, type: "window", label: `Window ${i + 1}`, wall: "north", widthCm: 110, heightCm: 120, offsetCm: 50 + i * 195, elevationCm: 90, paneColumns: 2, paneRows: 1, sillDepthCm: 4, frameColor: "#ffffff",
      dressing: d && { color: "#55636b", length: "floor", closedPct: 100, extendCm: 20, hardwareColor: "#f2f0eb", ...d },
    }));
    r.features.push({ id: "rad", type: "radiator", label: "Radiator", wall: "north", widthCm: 90, heightCm: 60, offsetCm: 450, elevationCm: 15, depthCm: 10, style: "panel", color: "#f4f3ef" });
    r.furniture = [];
    r.lighting = { ...r.lighting, daylight: 1, sunElevationDeg: 45, sunAzimuthDeg, sunKelvin: 5500 };
    raw.state.settings = { ...raw.state.settings, realisticLighting: realistic, sky: "sunny" };
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
    const ui = JSON.parse(localStorage.getItem("room-designer:ui") ?? "null");
    if (ui?.state?.settings) {
      Object.assign(ui.state.settings, { realisticLighting: realistic, sky: "sunny" });
      localStorage.setItem("room-designer:ui", JSON.stringify(ui));
    }
  }, { dressings, realistic, sunAzimuthDeg });
  await page.reload();
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(3500);
};
/** Nearer to the windows. */
const closer = async (dx = 0) => {
  const box = await page.locator("canvas").first().boundingBox();
  const at = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(...at);
  await page.mouse.down();
  await page.mouse.move(at[0] + dx, at[1] - 40, { steps: 4 });
  await page.mouse.up();
  for (let i = 0; i < 9; i++) {
    await page.mouse.wheel(0, -240);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(2500);
};
/** How bright the middle of the 3D view is, 0 to 255. */
const picture = async (name) => {
  const box = await page.locator("canvas").first().boundingBox();
  const png = await page.screenshot({ path: `${out}/${phone ? "phone-" : ""}${name}.png`, clip: box });
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = c.height = 40;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, img.width * 0.35, img.height * 0.35, img.width * 0.3, img.height * 0.3, 0, 0, 40, 40);
    const px = ctx.getImageData(0, 0, 40, 40).data;
    let sum = 0;
    for (let i = 0; i < px.length; i += 4) sum += (px[i] + px[i + 1] + px[i + 2]) / 3;
    return sum / 1600;
  }, `data:image/png;base64,${png.toString("base64")}`);
};

if (!process.env.UI) {
  const black = [{ kind: "roller", blackout: true, sealed: true }, { kind: "pleated", blackout: true, sealed: true, closedPct: 60 }, { kind: "curtains", blackout: true, sealed: true, extendCm: 25 }];
  const plain = black.map(({ blackout: _b, sealed: _s, ...d }) => ({ ...d, closedPct: 100 }));
  // the sun from behind the camera, to see how they are made
  await dress(black, false, 20);
  await closer(60);
  await picture("1-designs");
  const all = black.map((d) => ({ ...d, closedPct: 100 }));
  for (const realistic of [false, true]) {
    await dress(plain, realistic);
    const before = await picture(`2-ordinary${realistic ? "-realistic" : ""}`);
    await dress(all, realistic);
    const after = await picture(`3-blackout${realistic ? "-realistic" : ""}`);
    console.log({ realistic, before, after });
    check(after < before * 0.8, `darker behind blackout fabric by day${realistic ? ", in realistic light" : ""}`);
  }
}

if (!process.env.SHOTS) {
  await dress([undefined, undefined, undefined]);
  const dressing = async () => (await page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0])).features.find((f) => f.id === "w1").dressing;
  const panel = page.getByRole("complementary", { name: "Properties" });
  if (phone) await page.getByRole("button", { name: "Toggle properties" }).click();
  await panel.getByRole("button", { name: /^Window 1/ }).first().click();
  const list = panel.getByRole("combobox", { name: "Curtains or blind" });
  await list.scrollIntoViewIfNeeded();
  await list.click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${phone ? "phone-" : ""}4-list.png` });
  await page.getByRole("option", { name: "Blackout roller blind" }).click();
  await page.waitForTimeout(600);
  check((await dressing()).kind === "roller" && (await dressing()).blackout === true, "a blackout roller blind from the list");
  check(await panel.getByText("Stops 98% of the light when closed.").isVisible(), "says how much light it stops");
  await panel.getByRole("radiogroup", { name: "Blind edges" }).getByRole("radio", { name: "Side channels" }).click();
  await page.waitForTimeout(600);
  check((await dressing()).sealed === true, "side channels");
  check(await panel.getByText("Stops 100% of the light when closed.").isVisible(), "and then it stops all of it");
  await list.click();
  await page.getByRole("option", { name: "Sheer curtains" }).click();
  await page.waitForTimeout(600);
  check(!(await dressing()).blackout, "sheers are not blackout");
  await panel.getByRole("combobox", { name: "Blind behind the curtains" }).click();
  await page.getByRole("option", { name: "Blackout pleated blind" }).click();
  await page.waitForTimeout(600);
  check((await dressing()).blind.blackout === true, "a blackout blind behind sheer curtains");
  await list.click();
  await page.getByRole("option", { name: "Blackout curtains" }).click();
  await panel.getByRole("radiogroup", { name: "Curtain edges" }).getByRole("radio", { name: "Wrap to wall" }).click();
  await page.waitForTimeout(600);
  check((await dressing()).kind === "curtains" && (await dressing()).sealed && (await dressing()).blind.blackout, "blackout curtains wrapped to the wall, the blind still behind them");
  await page.screenshot({ path: `${out}/${phone ? "phone-" : ""}5-panel.png` });
}
await browser.close();
if (errors.length) throw new Error(errors.join("; "));
