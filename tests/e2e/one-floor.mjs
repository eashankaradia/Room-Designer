// The whole house in 3D, one floor at a time: only that floor is drawn and clickable, and changing floor never builds shaders again.
// Usage: node tests/e2e/one-floor.mjs [baseUrl] [shotsDir]
import { chromium, devices } from "playwright-core";
import { kitchenHome, openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const errors = [];

/** Kitchen on the ground floor; Bedroom and Study above it, each with a lamp on, and a Cellar below. */
async function threeFloors(page) {
  page.setDefaultTimeout(120000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.__gpu = { shaders: 0, draws: 0 };
    const P = WebGL2RenderingContext.prototype;
    for (const [name, key] of [["linkProgram", "shaders"], ["drawElements", "draws"], ["drawArrays", "draws"], ["drawElementsInstanced", "draws"]]) {
      const was = P[name];
      P[name] = function (...a) {
        window.__gpu[key]++;
        return was.apply(this, a);
      };
    }
  });
  await kitchenHome(page, base);
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const k = raw.state.rooms[0];
    const b = { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0, elevationCm: 0, color: "#c9b48d", accentColor: "#5a3a22", params: {} };
    const lamp = { ...b, name: "Lamp", category: "lighting", xCm: 60, zCm: 60, widthCm: 40, depthCm: 40, heightCm: 150, color: "#f1ece3", params: { lamp: "floor", shade: "drum" }, light: { on: true, kelvin: 2700, lumens: 1500 } };
    const add = (id, name, level, x, furniture) => {
      const r = { ...structuredClone(k), id, name, features: [], furniture, house: { ...k.house, xCm: x, level } };
      for (const d of r.designs ?? []) d.furniture = structuredClone(furniture);
      raw.state.rooms.push(r);
    };
    add("bed", "Bedroom", 1, 0, [{ ...lamp, id: "l1" }, { ...b, id: "b1", name: "Bed", category: "bed", xCm: 200, zCm: 110, widthCm: 160, depthCm: 200, heightCm: 100 }]);
    add("study", "Study", 1, k.lengthCm + k.wallThicknessCm, [{ ...lamp, id: "l2" }]);
    add("cellar", "Cellar", -1, 0, [{ ...b, id: "r1", name: "Rug", category: "rug", xCm: 200, zCm: 150, widthCm: 200, depthCm: 150, heightCm: 1, color: "#b03a2e" }]);
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  });
  await page.reload();
  await page.locator("canvas").first().waitFor();
}
const gpu = (page) => page.evaluate(() => ({ ...window.__gpu }));
/** Wait until the picture has stopped changing and shaders are built. */
async function settled(page) {
  let last = await gpu(page);
  for (let i = 0, same = 0; i < 60; i++) {
    await page.waitForTimeout(1000);
    const now = await gpu(page);
    same = now.shaders === last.shaders && now.draws > 0 ? same + 1 : 0;
    last = now;
    if (same >= 4) return now;
  }
  throw new Error("FAILED: the house never settles");
}

const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
await threeFloors(page);
await openPanel(page, "home");
await page.getByRole("button", { name: "Open the house view" }).click();
check((await page.getByRole("radiogroup", { name: "Floor shown" }).count()) === 0, "the floor buttons keep out of the way of the house plan");
await page.getByRole("radio", { name: "All rooms in 3D" }).click();
const floors = page.getByRole("radiogroup", { name: "Floor shown" });
check((await floors.getByRole("radio").allTextContents()).join() === "All floors,Basement,Ground floor,First floor", "every floor with rooms can be picked");
check((await floors.getByRole("radio", { name: "All floors" }).getAttribute("aria-checked")) === "true", "it starts with the whole house");
const start = await settled(page);
const shot = (name) => page.getByTestId("house-canvas").screenshot({ path: `${shots}/${name}.png` });
const pictures = { All: (await shot("one-floor-all")).toString("base64") };
for (const [name, rooms] of [["First floor", 2], ["Ground floor", 1], ["Basement", 1]]) {
  await floors.getByRole("radio", { name }).click();
  await page.getByText(`${name} · ${rooms} ${rooms === 1 ? "room" : "rooms"}`).waitFor();
  await page.waitForTimeout(3000);
  pictures[name] = (await shot(`one-floor-${name.split(" ")[0].toLowerCase()}`)).toString("base64");
}
check(new Set(Object.values(pictures)).size === 4, "each choice shows something different");
check((await gpu(page)).shaders === start.shaders, "changing floor builds no new shaders, so nothing freezes");

// clicks reach only the floor on show: the middle of the house is Bedroom above, Kitchen on the ground
await floors.getByRole("radio", { name: "Ground floor" }).click();
await page.waitForTimeout(2000);
const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.activeRoomId);
const kitchen = await page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].id);
const box = await page.getByTestId("house-canvas").boundingBox();
for (const [fx, fy] of [[0.4, 0.5], [0.35, 0.45], [0.3, 0.5], [0.4, 0.4]]) {
  await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
  await page.waitForTimeout(1200);
  if (!(await page.getByTestId("house-canvas").count())) break;
}
check(!(await page.getByTestId("house-canvas").count()) && (await stored()) === kitchen, "clicking the ground floor opens the Kitchen, not the rooms above it");

// Phone, from the home page
const phone = await browser.newPage({ ...devices["iPhone 13"] });
await threeFloors(phone);
await openPanel(phone, "home");
const pane = phone.getByTestId("home-house-3d");
await pane.scrollIntoViewIfNeeded();
await pane.getByRole("radio", { name: "Floor 1" }).tap();
check((await pane.getByRole("radio", { name: "Floor 1" }).getAttribute("aria-checked")) === "true", "the home page's 3D house has the floors too");
await settled(phone);
await phone.screenshot({ path: `${shots}/one-floor-phone-home.png` });
await phone.getByRole("button", { name: "Open the house view" }).tap();
await phone.getByRole("radio", { name: "All rooms in 3D" }).tap();
await phone.getByRole("radiogroup", { name: "Floor shown" }).getByRole("radio", { name: "First floor" }).tap();
await settled(phone);
await phone.screenshot({ path: `${shots}/one-floor-phone.png` });
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
