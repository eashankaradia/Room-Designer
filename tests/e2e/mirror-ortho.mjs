// Mirrors reflect the room in the orthographic 3D view, and solid doors aren't lit by sunlight through the wall.
// Usage: node tests/e2e/mirror-ortho.mjs [baseUrl] [shotsDir]
import { chromium } from "playwright-core";
import { toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
page.setDefaultTimeout(180000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Living");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

// Eashan's living room: a 200 x 110 mirror on the north wall, a solid door beside it, a window, realistic light, orthographic 3D
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  Object.assign(r, { lengthCm: 500, widthCm: 320, ceilingHeightCm: 228, house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0 } });
  r.features = [
    { id: "door-1", type: "door", label: "Hall door", wall: "north", offsetCm: 125, elevationCm: 0, widthCm: 76, heightCm: 198, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#f4f1ea" },
    { id: "win-1", type: "window", label: "Window", wall: "west", offsetCm: 74, elevationCm: 60, widthCm: 171, heightCm: 143, paneRows: 2, paneColumns: 3, frameColor: "#f6f4ef", sillDepthCm: 4 },
  ];
  const b = { modelKind: "procedural", locked: false, owned: false };
  r.furniture = [
    { ...b, id: "mirror", name: "Wall mirror", category: "mirror", xCm: 362, zCm: 1.5, elevationCm: 95, widthCm: 200, depthCm: 3, heightCm: 110, rotationDeg: 0, color: "#c9b48d", accentColor: "#c9b48d", params: { shape: "rect" } },
    { ...b, id: "lamp", name: "Ceiling light", category: "lighting", xCm: 250, zCm: 160, elevationCm: 206, widthCm: 40, depthCm: 40, heightCm: 22, rotationDeg: 0, color: "#f1ece3", accentColor: "#d9d4cc", params: { lamp: "ceiling", shade: "drum" }, light: { on: true, kelvin: 2700, lumens: 3000 } },
  ];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
  ui.state.projection = "orthographic";
  ui.state.hintDismissed = true;
  ui.state.settings = { ...ui.state.settings, realisticLighting: true, sky: "sunny" };
  localStorage.setItem("room-designer:ui", JSON.stringify(ui));
});
await page.reload();
await page.locator("canvas").waitFor();
await toView(page, "dollhouse");
await page.waitForTimeout(6000);
await page.screenshot({ path: `${shots}/mirror-ortho.png` });

// average colour of a patch of the screen (the camera and layout are fixed, so these spots are the mirror, the door and the wall)
const mean = (buf, x0, y0, x1, y1) =>
  page.evaluate(
    async ({ b64, x0, y0, x1, y1 }) => {
      const img = new Image();
      img.src = "data:image/png;base64," + b64;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const d = g.getImageData(x0, y0, x1 - x0, y1 - y0).data;
      const s = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k];
      return s.map((v) => v / (d.length / 4));
    },
    { b64: buf.toString("base64"), x0, y0, x1, y1 },
  );
const shot = await page.screenshot();
const glass = await mean(shot, 270, 375, 330, 410);
console.log("   mirror rgb", glass.map(Math.round).join(","));
// the wall behind is a pale grey-beige; the floor it should show is orange oak
check(glass[0] - glass[2] > 60, "the mirror shows the oak floor in front of it, not the wall it hangs on");
const door = await mean(shot, 203, 345, 222, 395);
const wall = await mean(shot, 240, 350, 252, 395);
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
console.log("   door", Math.round(lum(door)), "wall", Math.round(lum(wall)));
check(lum(door) < 215, "the shut solid door isn't lit up by sunlight through the wall");
check(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.join(" | ") : ""));
await browser.close();
