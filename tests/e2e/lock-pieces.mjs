// Locking a piece in place: the padlock on its toolbar and in the furniture list, and that locked pieces stay put.
// Usage: node tests/e2e/lock-pieces.mjs [baseUrl]   (SHOTS=dir saves pictures)
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const errors = [];
const piece = { modelKind: "procedural", rotationDeg: 0, accentColor: "#2b2826", params: {}, elevationCm: 0, color: "#6b4a2f" };

async function lounge(viewport, extra = {}) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2, ...extra });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill("Lounge");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
  await page.evaluate((piece) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms[0];
    r.features = [];
    r.furniture = [
      { ...piece, id: "sb", name: "Sideboard", category: "sideboard", xCm: 200, zCm: 22.5, widthCm: 160, depthCm: 45, heightCm: 80 },
      { ...piece, id: "ct", name: "Coffee table", category: "coffeeTable", xCm: 200, zCm: 200, widthCm: 100, depthCm: 60, heightCm: 40 },
    ];
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  }, piece);
  await page.reload();
  await page.locator("canvas").waitFor();
  await page.keyboard.press("5"); // the plan
  await page.locator('[data-select="furniture:ct"]').waitFor();
  return page;
}
const get = (page, id) => page.evaluate((id) => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.find((f) => f.id === id), id);
async function dragPiece(page, id) {
  const b = await page.locator(`[data-select="furniture:${id}"]`).boundingBox();
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 20, y + 30, { steps: 4 });
  await page.mouse.move(x + 40, y + 50, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(250);
}
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });

// phone
{
  const page = await lounge({ width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  await page.locator('[data-select="furniture:ct"]').click();
  const lock = page.getByTestId("lock-piece");
  const b = await lock.boundingBox();
  check(b.x >= 0 && b.x + b.width <= 390, `the padlock is on the phone's screen without scrolling (${Math.round(b.x)} px in)`);
  await shot(page, "phone-unlocked");
  await lock.click();
  await page.waitForTimeout(250);
  check((await get(page, "ct")).locked === true, "one tap locks the piece");
  await shot(page, "phone-locked");
  const was = await get(page, "ct");
  await dragPiece(page, "ct");
  const now = await get(page, "ct");
  check(now.xCm === was.xCm && now.zCm === was.zCm, "a locked piece can't be dragged");
  await page.close();
}

// computer
{
  const page = await lounge({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Lock Coffee table in place" }).click();
  await page.waitForTimeout(250);
  check((await get(page, "ct")).locked && !(await get(page, "sb")).locked, "the list locks just that piece");
  await shot(page, "computer-list");
  const was = await get(page, "ct");
  await dragPiece(page, "ct");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("r");
  await page.keyboard.press("Delete");
  await page.waitForTimeout(250);
  const now = await get(page, "ct");
  check(now && now.xCm === was.xCm && now.zCm === was.zCm && now.rotationDeg === was.rotationDeg, "dragging, arrow keys, turning and delete leave it alone");
  await page.getByTestId("lock-piece").click();
  await page.waitForTimeout(250);
  await dragPiece(page, "ct");
  const moved = await get(page, "ct");
  check(!moved.locked && (moved.xCm !== was.xCm || moved.zCm !== was.zCm), "unlocked, it moves again");
  await page.close();
}
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
console.log("lock-pieces e2e passed");
