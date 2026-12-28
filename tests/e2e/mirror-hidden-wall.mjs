// A mirror still reflects a wall that is hidden (by hand or cut away), with what hangs on it.
// Usage: node tests/e2e/mirror-hidden-wall.mjs [baseUrl] [shotsDir]
import { chromium } from "playwright-core";
import { openMoreTools, openPanel, toView } from "./helpers.mjs";
const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp/shots";
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
// count sunset-art pixels (warm red/orange) inside the mirror's area of the screenshot
async function warmPixels(page) {
  const png = await page.screenshot({ clip: { x: 752, y: 460, width: 80, height: 110 } });
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = "data:image/png;base64," + b64;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i] - d[i + 2] > 70 && d[i + 1] < 150) n++;
    return n;
  }, png.toString("base64"));
}
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(180000);
await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Lounge");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();
await page.evaluate(() => {
  const st = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = st.state.rooms[0];
  const base = (o) => ({ id: Math.random().toString(36).slice(2), category: o.category, xCm: 0, zCm: 0, rotationDeg: 0, elevationCm: 0, widthCm: 100, depthCm: 3, heightCm: 100, color: "#222222", accentColor: "#f7f5f0", params: {}, locked: false, modelKind: "procedural", ...o });
  r.furniture = [
    base({ name: "Wall mirror", category: "mirror", xCm: 330, zCm: 1.5, widthCm: 120, heightCm: 160, elevationCm: 40, color: "#c9b48d", accentColor: "#c9b48d", params: { shape: "rect" } }),
    base({ name: "Print", category: "wallArt", xCm: 170, zCm: 1.5, widthCm: 52, heightCm: 72, elevationCm: 120, params: { artDesign: "botanical", artFrame: "thin", artMount: true } }),
    base({ name: "Art", category: "wallArt", xCm: 300, zCm: 320 - 2, rotationDeg: 180, widthCm: 120, depthCm: 4, heightCm: 80, elevationCm: 110, params: { artDesign: "sunsetArch", artFrame: "canvas" } }),
  ];
  // always from the same place, whatever clear floor a walk would start on
  r.views = [{ id: "v", name: "At the mirror", mode: "walk", projection: "perspective", position: [0, 1.6, 1], target: [0, 1.65, 0], createdAt: new Date().toISOString() }];
  localStorage.setItem("room-designer:v1", JSON.stringify(st));
});
await page.reload();
await page.locator("canvas").waitFor();
await openPanel(page, "settings");
await page.getByRole("button", { name: "Saved views" }).click();
await page.getByRole("menuitem", { name: /At the mirror/ }).click();
await page.waitForTimeout(3000);
await page.screenshot({ path: `${shots}/mirror-walk.png` });
const before = await warmPixels(page);
check(before > 150, `the mirror shows the art on the wall behind you (${before} warm pixels)`);
await openMoreTools(page);
await page.getByRole("button", { name: "Wall visibility" }).click();
await page.getByRole("menuitemcheckbox", { name: /South/ }).click();
await page.keyboard.press("Escape");
await page.waitForTimeout(2500);
await page.screenshot({ path: `${shots}/mirror-south-wall-hidden.png` });
const after = await warmPixels(page);
check(after > before * 0.7, `with that wall hidden the mirror still shows it and its art (${after} warm pixels)`);
await browser.close();
