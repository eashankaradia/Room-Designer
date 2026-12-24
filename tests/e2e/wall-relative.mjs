// Placing things relative to each other on a wall, and the flat wall view.
// Usage: node tests/e2e/wall-relative.mjs [baseUrl] [shotDir]
import { chromium } from "playwright-core";
import { openMoreTools, toView, openPieceDetails } from "./helpers.mjs";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:3000";
const dir = process.argv[3] ?? "/tmp/wall-shots";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const shot = (n) => page.screenshot({ path: `${dir}/${n}.png` });
const roomNow = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Lounge");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

// a door and a window on the north wall, a sideboard against it and a mirror on it
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  const now = new Date().toISOString();
  const piece = (o) => ({ modelKind: "procedural", rotationDeg: 0, accentColor: "#2b2826", params: {}, ...o });
  r.features = [
    { id: "door1", type: "door", label: "Door 1", wall: "north", offsetCm: 40, elevationCm: 0, widthCm: 85, heightCm: 200, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#f4f2ee" },
    { id: "win1", type: "window", label: "Window 1", wall: "north", offsetCm: r.lengthCm - 160, elevationCm: 90, widthCm: 110, heightCm: 120, color: "#f4f2ee", sillDepthCm: 15, panes: 2, frameColor: "#f4f2ee" },
  ];
  r.furniture = [
    piece({ id: "sb", name: "Sideboard", category: "sideboard", xCm: r.lengthCm / 2 - 20, zCm: 22.5, elevationCm: 0, widthCm: 160, depthCm: 45, heightCm: 80, color: "#6b4a2f", params: { fronts: "doors", sections: 3, legs: "tapered" } }),
    piece({ id: "mirror", name: "Wall mirror", category: "mirror", xCm: r.lengthCm / 2 + 40, zCm: 1.5, elevationCm: 130, widthCm: 70, depthCm: 3, heightCm: 100, color: "#c9b48d", accentColor: "#c9b48d", params: { shape: "rect" } }),
  ];
  r.updatedAt = now;
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
const len = (await roomNow()).lengthCm;

// select the mirror from the plan
await page.keyboard.press("5");
await page.locator('[data-select="furniture:mirror"]').click();
await openPieceDetails(page);
const sec = page.getByTestId("wall-neighbours");
await sec.waitFor();
check(await sec.getByText("Gap to Door 1").isVisible(), "the mirror's left neighbour is the door");
check(await sec.getByText("Gap to Window 1").isVisible(), "the mirror's right neighbour is the window");

// 30 cm from the door
const leftGap = sec.getByLabel("Gap to Door 1");
await leftGap.fill("30");
await leftGap.press("Enter");
await page.waitForTimeout(300);
let m = (await roomNow()).furniture.find((f) => f.id === "mirror");
check(Math.abs(m.xCm - (125 + 30 + 35)) < 0.2, `30 cm gap to the door (centre ${m.xCm})`);

// centre over the sideboard, 20 cm above it
await sec.getByLabel("Line up with").click();
await page.getByRole("option", { name: "sideboard" }).click();
await sec.getByRole("button", { name: "Centre on it" }).click();
const above = sec.getByLabel("Gap above it");
await above.fill("20");
await above.press("Enter");
await page.waitForTimeout(300);
m = (await roomNow()).furniture.find((f) => f.id === "mirror");
check(Math.abs(m.xCm - (len / 2 - 20)) < 0.2 && Math.abs(m.elevationCm - 100) < 0.2, `centred 20 cm over the sideboard (${m.xCm}, ${m.elevationCm})`);
check((await page.getByTestId("wall-relation").textContent()).includes("Centred on it. 20 cm above it."), "says how it sits against the sideboard");
await shot("w1-inspector");

// the flat wall view
await sec.getByRole("button", { name: "See this wall flat" }).click();
await page.getByTestId("flat-wall-bar").waitFor();
await page.waitForTimeout(2500);
await shot("w2-flat");

// drag the mirror left in the flat view: wall centre is the canvas centre, ceiling fits the height
const box = await page.locator("canvas").boundingBox();
const H = (await roomNow()).ceilingHeightCm;
const top = Math.min(170, box.height * 0.22);
const bottom = Math.min(60, box.height * 0.08);
const zoom = Math.round(Math.max(5, Math.min(box.width / ((len / 100) * 1.1 + 0.3), (box.height - top - bottom) / ((H / 100) * 1.08 + 0.2))) * 10) / 10;
const midY = box.y + top + (box.height - top - bottom) / 2;
const toScreen = (u, y) => ({ x: box.x + box.width / 2 + ((u - len / 2) / 100) * zoom, y: midY - ((y - H / 2) / 100) * zoom });
const from = toScreen(len / 2 - 20, 150);
const to = toScreen(len / 2 - 80, 170);
await page.mouse.move(from.x, from.y);
await page.mouse.down();
for (let i = 1; i <= 12; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / 12, from.y + ((to.y - from.y) * i) / 12);
await page.waitForTimeout(400);
check(await page.getByTestId("flat-gap-left").isVisible(), "gap to the door shows while dragging");
await shot("w3-dragging");
await page.mouse.up();
await page.waitForTimeout(400);
const m2 = (await roomNow()).furniture.find((f) => f.id === "mirror");
check(m2.xCm < m.xCm - 30 && Math.abs(m2.zCm - 1.5) < 0.2, `dragged along the wall, still flat against it (${m.xCm} -> ${m2.xCm}, z ${m2.zCm})`);
check(m2.elevationCm > m.elevationCm, `and up the wall (${m.elevationCm} -> ${m2.elevationCm})`);
const sb = (await roomNow()).furniture.find((f) => f.id === "sb");
check(sb.xCm === len / 2 - 20, "the sideboard stayed put");

// next wall, then done
await page.getByRole("button", { name: "Wall to the right" }).click();
await page.waitForTimeout(1500);
await shot("w4-next-wall");
await page.getByRole("button", { name: "Done" }).click();
check((await page.getByTestId("flat-wall-bar").count()) === 0, "Done leaves the flat view");

// clicking a wall in 3D asks first, and only goes flat on a yes (on a computer, then at phone size)
const barCount = () => page.getByTestId("flat-wall-bar").count();
const ask = page.getByTestId("wall-view-prompt");
for (const [name, size] of [["desktop", null], ["phone", { width: 390, height: 844 }]]) {
  if (size) await page.setViewportSize(size);
  await toView(page, "orbit");
  await page.waitForTimeout(1500);
  const cb = await page.locator("canvas").boundingBox();
  // default 3D view: the north wall is at the back, upper middle
  const clickWall = async () => {
    for (const [x, y] of size ? [[0.62, 0.42], [0.62, 0.38], [0.7, 0.42], [0.5, 0.36], [0.75, 0.46]] : [[0.62, 0.3]]) {
      await page.mouse.click(cb.x + cb.width * x, cb.y + cb.height * y);
      await page.waitForTimeout(400);
      if (await ask.count()) return;
    }
  };
  await clickWall();
  await ask.waitFor({ timeout: 5000 });
  await page.waitForTimeout(1000);
  check((await barCount()) === 0, `${name}: clicking a wall asks and leaves the view alone`);
  const p = await ask.boundingBox();
  check(p.x >= cb.x && p.x + p.width <= cb.x + cb.width, `${name}: the prompt fits the view`);
  await shot(`w5-prompt-${name}`);
  await ask.getByRole("button", { name: "Not now" }).click();
  check((await ask.count()) === 0 && (await barCount()) === 0, `${name}: Not now closes it and stays put`);
  await clickWall();
  await ask.waitFor({ timeout: 5000 });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  check((await ask.count()) === 0 && (await barCount()) === 0, `${name}: so does Escape`);
  await clickWall();
  await ask.getByRole("button", { name: "View wall" }).click();
  await page.getByTestId("flat-wall-bar").waitFor({ timeout: 5000 });
  check((await ask.count()) === 0, `${name}: View wall turns it flat`);
  await page.waitForTimeout(1500);
  await shot(`w6-flat-${name}`);
  await page.getByRole("button", { name: "Done" }).click();
  await page.waitForTimeout(300);
  check((await barCount()) === 0 && (await ask.count()) === 0, `${name}: Done comes back without asking again`);
}
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
