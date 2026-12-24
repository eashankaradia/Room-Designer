// Arched mirrors: added from the Add menu, or by changing the shape of a mirror already in the room; on a desktop and a phone.
// Usage: node tests/e2e/arched-mirrors.mjs [baseUrl] [shotsDir]
import { chromium } from "playwright-core";
import { toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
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
  const furniture = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill("Living");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
  // an arched leaning mirror and a rectangular wall mirror on the north wall, and a window; the phone uses the
  // orthographic view with realistic lighting, where mirrors have gone wrong before
  await page.evaluate((ortho) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms[0];
    Object.assign(r, { lengthCm: 400, widthCm: 320, ceilingHeightCm: 240 });
    const b = { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0, category: "mirror", color: "#2b2826", accentColor: "#2b2826" };
    r.features = [{ id: "win", type: "window", label: "Window", wall: "west", offsetCm: 70, elevationCm: 60, widthCm: 170, heightCm: 140, paneRows: 2, paneColumns: 3, frameColor: "#f6f4ef", sillDepthCm: 4 }];
    r.furniture = [
      { ...b, id: "lean", name: "Leaning floor mirror", xCm: 90, zCm: 12.5, elevationCm: 0, widthCm: 80, depthCm: 25, heightCm: 180, params: { shape: "arch", mount: "leaning" } },
      { ...b, id: "wall", name: "Wall mirror", xCm: 320, zCm: 1.5, elevationCm: 80, widthCm: 90, depthCm: 3, heightCm: 120, params: { shape: "rect" } },
    ];
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
    const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
    ui.state.hintDismissed = true;
    if (ortho) {
      ui.state.projection = "orthographic";
      ui.state.settings = { ...ui.state.settings, realisticLighting: true, sky: "sunny" };
    }
    localStorage.setItem("room-designer:ui", JSON.stringify(ui));
  }, !!options.isMobile);
  await page.reload();
  await page.locator("canvas").waitFor();

  await toView(page, "plan");
  if (!options.isMobile) {
    await page.locator('[data-select="furniture:wall"]').click();
    await page.getByRole("radiogroup", { name: "Shape" }).or(page.getByLabel("Shape", { exact: true })).first().getByText("Arched", { exact: true }).click();
    await page.waitForTimeout(400);
    check((await furniture()).find((f) => f.id === "wall").params.shape === "arch", "a mirror already in the room can be made arched");
    await page.screenshot({ path: `${shots}/arched-${name}-plan.png` });
    await page.keyboard.press("Escape");
  }
  await page.getByRole("button", { name: "Add furniture or a product" }).click();
  await page.getByLabel("Search products and furniture").fill("arched");
  await page.getByRole("menuitem", { name: /Arched floor mirror/ }).waitFor();
  await page.screenshot({ path: `${shots}/arched-${name}-menu.png` });
  await page.getByRole("menuitem", { name: /Arched mirror/ }).click();
  await page.waitForTimeout(400);
  const added = (await furniture()).find((f) => f.name.startsWith("Arched mirror"));
  check(added?.params.shape === "arch" && added.elevationCm > 0, "an arched mirror added from the menu hangs on the wall");

  await page.keyboard.press("Escape");
  await toView(page, "dollhouse");
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `${shots}/arched-${name}-3d.png` });
  check(errors.length === 0, `no page errors on ${name}` + (errors.length ? ": " + errors.join(" | ") : ""));
}

try {
  await Promise.all([
    run("desktop", { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }),
    run("phone", { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }),
  ]);
} finally {
  await browser.close();
}
