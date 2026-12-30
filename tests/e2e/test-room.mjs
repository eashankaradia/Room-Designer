// Takes the same pictures of the test room every time: each room from a normal distance and close up, by day and in the
// evening, and says how much each took to draw. Run it before and after a change to see what the change did.
// Usage: node tests/e2e/test-room.mjs [baseUrl] [outDir] [room,room…]   (LIGHTS=daylight VIEWS=close to take fewer)
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "/tmp/test-room";
const ROOMS = ["living", "seating", "bedroom", "storage", "lights", "frames", "kitchen", "bathroom", "plants", "openings", "people"];
const rooms = process.argv[4] ? process.argv[4].split(",") : ROOMS;
const views = (process.env.VIEWS ?? "normal,close").split(",");
const lights = (process.env.LIGHTS ?? "daylight,warmEvening").split(",");
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const stats = {};
const failures = [];

async function pictures(room) {
  const page = await browser.newPage({ viewport: { width: 1700, height: 800 } });
  page.setDefaultTimeout(120000);
  page.on("pageerror", (e) => failures.push(`${room}: ${e}`));
  page.on("console", (m) => /THREE.*(error|not compiled)|Shader Error/i.test(m.text()) && failures.push(`${room}: ${m.text().slice(0, 400)}`));
  await page.goto(`${base}/test-room?room=${room}&light=${lights[0]}&view=${views[0]}`);
  await page.locator('[data-testid="viewport-canvas"] canvas').first().waitFor();
  await page.addStyleTag({ content: `body *:not(:has(canvas)):not(canvas) { visibility: hidden !important; }` });
  let first = true;
  for (const light of lights)
    for (const view of views) {
      if (!first) await page.evaluate((p) => window.showTestRoom(p), { room, light, view });
      await page.waitForFunction(() => window.testRoomStats?.().ready);
      // pictures of surfaces arrive a moment after the room does
      await page.waitForTimeout(first ? 5000 : 1800);
      first = false;
      await page.locator('[data-testid="viewport-canvas"]').first().screenshot({ path: `${out}/${room}-${light}-${view}.png` });
      stats[`${room}-${light}-${view}`] = await page.evaluate(() => window.testRoomStats());
    }
  await page.close();
}

const queue = [...rooms];
await Promise.all(Array.from({ length: Number(process.env.AT_ONCE ?? 3) }, async () => { for (let r; (r = queue.shift()); ) await pictures(r); }));
await browser.close();
writeFileSync(`${out}/stats.json`, JSON.stringify(stats, null, 1));
for (const [k, s] of Object.entries(stats)) console.log(k.padEnd(34), `${Math.round(s.triangles / 1000)}k triangles, ${s.calls} draw calls, ${s.textures} textures`);
if (failures.length) {
  console.error([...new Set(failures)].join("\n"));
  process.exit(1);
}
