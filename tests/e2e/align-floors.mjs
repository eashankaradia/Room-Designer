// The floors of the house line up in 3D: a smaller, misplaced room upstairs sits squarely on the kitchen, and snaps over its walls on the plan.
// Usage: node tests/e2e/align-floors.mjs [baseUrl] [shotsDir] [desktop|phone]
import { chromium, devices } from "playwright-core";
import { kitchenHome, openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const only = process.argv[4];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const errors = [];

/** A many-cornered kitchen with a dressing room over it that is 50 cm narrower and 31 cm too far south. */
async function home(page) {
  page.setDefaultTimeout(120000);
  page.on("pageerror", (e) => errors.push(e.message));
  await kitchenHome(page, base);
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const k = raw.state.rooms[0];
    const shape = (pts) => ({ points: pts.map(([xCm, zCm]) => ({ xCm, zCm })), wallIds: pts.map((_, i) => `w${i}`) });
    const pane = { type: "window", sillDepthCm: 4, frameColor: "#3a3d3f", paneRows: 1, paneColumns: 2, label: "Window", offsetCm: 90, elevationCm: 90, widthCm: 130, heightCm: 110 };
    const room = (id, name, level, xCm, zCm, rest) => ({ ...structuredClone(k), id, name, wallThicknessCm: 12, ceilingHeightCm: 228, features: [], furniture: [], ...rest, house: { xCm, zCm, level, rotationDeg: rest.shape ? 90 : 0 } });
    const rooms = [
      room("living", "Living Room", 0, 0, 0, { lengthCm: 500, widthCm: 320 }),
      room("kitchen", "Kitchen", 0, 512, -424, {
        lengthCm: 744.3, widthCm: 468,
        shape: shape([[467, 0], [467, 138], [744.3, 138], [744.3, 468], [202.3, 468], [110, 371], [0, 371], [0, 138], [120, 138], [120, 0]]),
        features: [{ ...pane, id: "k1", wall: "w2", offsetCm: 100 }, { ...pane, id: "k2", wall: "w1" }],
      }),
      room("dressing", "Dressing room", 1, 539, -24, {
        lengthCm: 375, widthCm: 280,
        shape: shape([[0, 0], [375, 0], [375, 280], [165, 280], [165, 244], [65, 244], [65, 154], [0, 154]]),
        features: [{ ...pane, id: "d1", wall: "w1", offsetCm: 75 }, { ...pane, id: "d2", wall: "w0", offsetCm: 200 }],
      }),
    ];
    for (const r of rooms) for (const d of r.designs ?? []) d.furniture = [];
    raw.state.rooms = rooms;
    raw.state.activeRoomId = "dressing";
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  });
  await page.reload();
  await page.locator("canvas").first().waitFor();
  await openPanel(page, "home");
  await page.getByRole("button", { name: "Open the house view" }).click();
}
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms.find((r) => r.id === "dressing"));

async function run(kind) {
  const page = await browser.newPage(kind === "phone" ? { ...devices["iPhone 13"] } : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await home(page);
  const before = await saved(page);
  await page.getByRole("radio", { name: "All rooms in 3D" }).click();
  await page.getByTestId("house-canvas").waitFor();
  await page.waitForTimeout(12000);
  await page.screenshot({ path: `${shots}/align-floors-${kind}.png` });
  if (kind === "desktop") {
    // low and closer, along the end wall both floors share
    const box = await page.getByTestId("house-canvas").boundingBox();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 150, y - 170, { steps: 4 });
    await page.mouse.up();
    for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -250);
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${shots}/align-floors-low.png` });
  }
  const after = await saved(page);
  check(JSON.stringify([after.house, after.shape, after.wallThicknessCm]) === JSON.stringify([before.house, before.shape, before.wallThicknessCm]), `${kind}: looking at the house changes nothing about the room`);
  if (kind === "desktop") {
    await page.getByRole("radio", { name: "House plan" }).click();
    const at = await page.locator('[data-room="Dressing room"]').boundingBox();
    const cm = await page.getByTestId("house-plan").evaluate((svg) => svg.getScreenCTM().a);
    const [x, y] = [at.x + at.width / 2, at.y + at.height * 0.75];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 10 * cm, { steps: 2 });
    await page.mouse.move(x, y - 26 * cm, { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(800);
    check((await saved(page)).house.zCm === -55, `dragged close, it snaps over the wall below (${(await saved(page)).house.zCm})`);
  }
  await page.close();
}
await Promise.all(["desktop", "phone"].filter((k) => !only || k === only).map(run));
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
