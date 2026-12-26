// Media walls: put the TV in with a tap, move it along, stand things on the shelves and in a bookcase; on a desktop and a phone.
// Usage: node tests/e2e/media-wall.mjs [baseUrl] [shotsDir] [desktop|phone]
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
  const near = (a, b) => Math.abs(a - b) < 0.6;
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
    Object.assign(r, { lengthCm: 560, widthCm: 380, ceilingHeightCm: 240 });
    const b = { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0, elevationCm: 0 };
    r.features = [];
    r.furniture = [
      { ...b, id: "mw", name: "Media wall", category: "mediaWall", xCm: 200, zCm: 20, widthCm: 360, depthCm: 40, heightCm: 240, color: "#ece8e1", accentColor: "#8a6a4d", params: { recessInches: 75, fire: true, sideShelves: true, led: true } },
      { ...b, id: "books", name: "Cube storage", category: "bookcase", xCm: 460, zCm: 19.5, widthCm: 77, depthCm: 39, heightCm: 147, color: "#efece6", accentColor: "#efece6", params: { bookcase: "cubes", sections: 2, shelves: 4 } },
      { ...b, id: "tv", name: "65\" TV", category: "tv", xCm: 120, zCm: 300, widthCm: 145.9, depthCm: 25, heightCm: 89.9, color: "#111111", accentColor: "#2b2826", params: { screenInches: 65, tvMount: "stand", tvOn: true } },
      { ...b, id: "vase", name: "Vase", category: "decoration", xCm: 300, zCm: 250, widthCm: 16, depthCm: 16, heightCm: 28, color: "#8f9a83", accentColor: "#8f9a83", params: { decor: "vase" } },
      { ...b, id: "box", name: "Small bedside table", category: "bedsideTable", xCm: 420, zCm: 250, widthCm: 30, depthCm: 32, heightCm: 30, color: "#6b4a33", accentColor: "#2d2a27", params: { fronts: "drawers", sections: 1, legs: "plinth" } },
      { ...b, id: "pic", name: "Picture", category: "wallArt", xCm: 520, zCm: 1.5, elevationCm: 175, widthCm: 24, depthCm: 3, heightCm: 28, color: "#2b2826", accentColor: "#ffffff", params: { artFrame: "thin" } },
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

  const select = (id, position) => page.locator(`[data-select="furniture:${id}"]`).first().click({ force: true, ...(position ? { position } : {}) });
  const put = async (thing) => {
    await page.getByTestId("put-here").click();
    await page.getByRole("menuitem", { name: thing }).waitFor();
    if (thing === '65" TV') await page.screenshot({ path: `${shots}/media-wall-${name}-menu.png` });
    await page.getByRole("menuitem", { name: thing }).click();
    await page.waitForTimeout(400);
  };
  await select("mw", { x: 6, y: 3 });
  await put('65" TV');
  let tv = await piece("tv");
  check(tv.params.tvMount === "wall" && near(tv.xCm, 200) && near(tv.zCm - tv.depthCm / 2, 12), "one tap puts the TV in the alcove");
  check((await piece("mw")).params.recessInches === 65, "the alcove is cut to the TV");
  await put("Vase");
  check((await piece("vase")).elevationCm > 40, "a vase stands on one of its shelves");
  await put("Picture");
  check((await piece("pic")).params.mount === "leaning", "a picture leans on a shelf");
  await page.screenshot({ path: `${shots}/media-wall-${name}-plan.png` });
  await page.keyboard.press("Escape");
  await select("books", { x: 6, y: 3 });
  await put("Small bedside table");
  const box = await piece("box");
  check(box.elevationCm > 3 && Math.abs(box.xCm - 460) < 40, "a bigger thing goes in a bookcase it fits in");
  await page.keyboard.press("Escape");

  if (!phone) {
    await select("mw", { x: 6, y: 3 });
    const vase = await piece("vase");
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(300);
    const by = (await piece("mw")).xCm - 200;
    check(by > 0 && near((await piece("tv")).xCm - 200, by) && near((await piece("vase")).xCm - vase.xCm, by), "moving the media wall takes the TV and the vase along");
    await page.keyboard.press("Control+z");
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
  }
  await toView(page, "dollhouse");
  await page.waitForTimeout(4000);
  if (!phone) {
    // closer, over the media wall
    await page.mouse.move(610, 270);
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -240);
  }
  await page.waitForTimeout(5000);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${shots}/media-wall-${name}-3d.png` });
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
