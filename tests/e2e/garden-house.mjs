// The house and garden seen together: a garden that stops short of the house still shows through every
// window facing it (upstairs too), drawn once however many windows there are; and from the garden the
// outside of the house is there, stepping aside when it comes in between.
// Usage: node tests/e2e/garden-house.mjs [baseUrl]
import { chromium } from "playwright-core";
import { kitchenHome, openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = process.env.PHONE === "1";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: phone ? { width: 390, height: 780 } : { width: 1100, height: 600 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await kitchenHome(page, base);

// a kitchen with a glazed end, a dining room beside it, a bedroom upstairs, and a garden 1.4 m from the glass with every near side open
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const k = raw.state.rooms[0];
  const now = new Date().toISOString();
  const view = (id, name, mode, position, target) => ({ id, name, mode, projection: "perspective", position, target, createdAt: now });
  const win = (id, wall, offsetCm, widthCm, elevationCm, heightCm, extra = {}) => ({ type: "window", id, wall, label: id, offsetCm, widthCm, elevationCm, heightCm, paneColumns: 2, paneRows: 1, sillDepthCm: 4, frameColor: "#3a3d3f", ...extra });
  const blank = { ...k, shape: undefined, furniture: [], designs: [], activeDesignId: "", views: [], wallThicknessCm: 12, ceilingHeightCm: 240 };
  const kitchen = {
    ...blank, id: "kitchen", name: "Kitchen", lengthCm: 460, widthCm: 360, house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0 },
    features: [win("glass-east", "east", 20, 320, 0, 225, { paneColumns: 4 }), win("glass-south", "south", 20, 130, 0, 225), win("street", "west", 100, 120, 90, 120)],
    views: [view("k-in", "Inside looking out", "walk", [-1.7, 1.6, 0.2], [2.3, 1.2, 0.5]), view("k-over", "In from the street", "orbit", [-7.5, 4.2, 0], [1, 0.6, 0])],
  };
  const dining = { ...structuredClone(blank), id: "dining", name: "Dining room", lengthCm: 360, widthCm: 360, house: { xCm: -48 - 324, zCm: 0, rotationDeg: 0, level: 0 }, features: [win("dining-south", "south", 100, 150, 80, 130), { type: "door", id: "back", label: "Back door", wall: "south", offsetCm: 20, widthCm: 80, heightCm: 204, elevationCm: 0, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#2f4a3e", glazing: "half", leadsOutside: true }] };
  const bed = { ...structuredClone(blank), id: "bed", name: "Bedroom", lengthCm: 460, widthCm: 360, house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 1 }, features: [win("bed-east", "east", 100, 150, 85, 120)], views: [view("b-in", "Looking down", "walk", [0.9, 1.6, 0], [4, -0.6, 0.6])] };
  const base = { modelKind: "procedural", rotationDeg: 0, locked: false, owned: false, elevationCm: 0 };
  const it = (kind, w, d, h, x, z, color, accentColor) => ({ ...base, id: `g-${kind}-${x}`, name: kind, category: "garden", widthCm: w, depthCm: d, heightCm: h, xCm: x, zCm: z, color, accentColor, params: { garden: kind, shape: "round" } });
  const garden = {
    ...structuredClone(blank), id: "garden", name: "Garden", kind: "garden", lengthCm: 900, widthCm: 800, wallThicknessCm: 10, skirtingHeightCm: 0, floorMaterial: "lawn", house: { xCm: 612, zCm: -150, rotationDeg: 0, level: 0 }, features: [],
    boundary: { style: "closeboard", heightCm: 180, color: "#a87d52" }, boundaries: { west: { style: "open", heightCm: 0, color: "#a87d52" }, north: { style: "brick", heightCm: 180, color: "#a4553c" } },
    furniture: [it("tree", 320, 320, 420, 700, 200, "#5f8238", "#6b5442"), it("acer", 170, 170, 180, 330, 560, "#9c3524", "#5d4a40"), it("lavender", 60, 60, 55, 150, 250, "#7f9170", "#7a63b0")],
    views: [view("g-stand", "Standing in the garden", "walk", [3.6, 1.6, 2.6], [-6, 1.6, -1]), view("g-front", "Over the fence", "orbit", [8, 6, 9], [-1.5, 0, -1]), view("g-back", "From behind the house", "orbit", [-14, 7, -1], [0, 0, 0])],
  };
  // a side garden joined on to it, in front of the dining room
  const side = { ...structuredClone(garden), id: "side", name: "Side garden", lengthCm: 970, widthCm: 270, floorMaterial: "gravel", house: { xCm: -370, zCm: 380, rotationDeg: 0, level: 0 }, furniture: [], views: [], boundaries: { north: garden.boundaries.west, east: garden.boundaries.west }, boundary: { style: "picket", heightCm: 90, color: "#f2efe8" } };
  raw.state.rooms = [kitchen, dining, bed, garden, side];
  raw.state.activeRoomId = "kitchen";
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();

const open = async (room) => {
  await page.getByRole("button", { name: "Switch room" }).click();
  await page.getByRole("menuitem", { name: new RegExp(`^${room}`) }).first().click();
  await page.waitForTimeout(500);
};
const look = async (name, file) => {
  await openPanel(page, "settings");
  await page.getByRole("button", { name: "Saved views" }).click();
  await page.getByRole("menuitem", { name: new RegExp(name) }).click();
  // on a phone the menu covers the view until it is closed
  const close = page.getByRole("button", { name: /close/i }).first();
  if (phone && (await close.isVisible().catch(() => false))) await close.click();
  // the picture of your side vision goes over what is looked for here
  const side = page.getByRole("button", { name: "Fold the side vision away" });
  if (await side.isVisible().catch(() => false)) await side.click();
  await page.waitForTimeout(3000);
  const png = await page.screenshot({ path: `${shots}/${file}.png` });
  return png.toString("base64");
};
/** Average colour of a patch of a screenshot, given in shares of its width and height. */
const patch = (png, x, y, w = 0.03, h = 0.04) =>
  page.evaluate(async ([b, x, y, w, h]) => {
    const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${b}`)).blob());
    const c = new OffscreenCanvas(i.width, i.height).getContext("2d");
    c.drawImage(i, 0, 0);
    const d = c.getImageData(i.width * x, i.height * y, Math.max(1, i.width * w), Math.max(1, i.height * h)).data;
    const sum = [0, 0, 0];
    for (let k = 0; k < d.length; k += 4) for (let j = 0; j < 3; j++) sum[j] += d[k + j];
    return sum.map((s) => Math.round(s / (d.length / 4)));
  }, [png, x, y, w, h]);
const green = ([r, g, b]) => g > r * 1.05 && g > b * 1.15;
const plain = ([r, g, b]) => Math.min(r, g, b) > 200 && Math.max(r, g, b) - Math.min(r, g, b) < 25;
const brick = ([r, g, b]) => r > g * 1.3 && r > b * 1.3;
// where to look only holds at the size it was worked out for
const sees = async (png, x, y, what, m) => phone || check(what(await patch(png, x, y)), m);

await sees(await look("Inside looking out", "gh-1-kitchen"), 0.43, 0.66, green, "the lawn shows through the kitchen's glass, though the garden stops short of it");
const across = await look("In from the street", "gh-7-across");
await sees(across, 0.55, 0.42, green, "looking in from the street side, the glass shows the garden and not the back of the house");
await open("Bedroom");
await sees(await look("Looking down", "gh-2-upstairs"), 0.47, 0.38, green, "an upstairs window looks down on the garden");
await open("Garden");
await sees(await look("Standing in the garden", "gh-3-garden"), 0.41, 0.44, brick, "from the garden you see the house, though no side of it is a house wall");
const over = await look("Over the fence", "gh-4-over");
// nothing round the garden but what has been designed: the edge of the picture is the plain backdrop, not grass
await sees(over, 0.29, 0.85, plain, "there's empty space round the garden, not grass");
// with everything outside shown the house stays whole; with just the garden it makes way
await page.getByRole("radio", { name: "Just the garden" }).click();
await sees(await look("From behind", "gh-5-behind"), 0.49, 0.58, green, "from behind the house, it steps aside so the garden stays in view");

await page.getByRole("button", { name: "House", exact: true }).first().click();
await page.getByText("All rooms in 3D").first().click();
await page.getByTestId("house-canvas").waitFor();
await page.waitForTimeout(6000);
const house = (await page.screenshot({ path: `${shots}/gh-6-house.png` })).toString("base64");
await sees(house, 0.29, 0.75, plain, "and round the house with all its rooms");

const real = errors.filter((e) => !/synchronously unmount/.test(e));
check(real.length === 0, `no errors on the page${real.length ? `: ${real[0].slice(0, 300)}` : ""}`);
await browser.close();
