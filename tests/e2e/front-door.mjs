// Front doors: glass, letter boxes, bells and the rest, from outside and inside, and choosing them in the panels.
// Usage: node tests/e2e/front-door.mjs [baseUrl]   SHOTS=<folder>, ONLY=0..5 for pictures of one ready-made door (OUT=1 only from outside, IN=1 only in the room), UI=1 for choosing (PHONE=1 at phone size).
import { chromium } from "playwright-core";
import { kitchenHome } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = process.env.PHONE === "1";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const size = phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1100, height: 760 }, deviceScaleFactor: process.env.UI ? 1 : 2 };
let page;
const errors = [];
const fresh = async () => {
  await page?.context().close();
  page = await (await browser.newContext(size)).newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.setDefaultTimeout(40000);
  await kitchenHome(page, base);
};
await fresh();
/** One hall with a front door in the wall you face, with a window beside it. */
const put = async (look, wall = "north") => {
  await page.evaluate(([look, wall]) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const k = raw.state.rooms[0];
    const door = { type: "door", id: "front", label: "Front door", wall, offsetCm: 105, widthCm: 92, heightCm: 207, elevationCm: 0, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#383e42", leadsOutside: true, ...look };
    raw.state.rooms = [{ ...k, shape: undefined, furniture: [], designs: [], activeDesignId: "", views: [], wallThicknessCm: 12, ceilingHeightCm: 240, id: "hall", name: "Hall", lengthCm: 300, widthCm: 300, house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0 }, features: [door] }];
    raw.state.activeRoomId = "hall";
    const p = raw.state.projects.find((x) => x.id === k.projectId);
    p.exteriors = [{ id: "t", name: "t", createdAt: "", design: { wall: { material: "redBrick", color: "#a4553c" }, front: wall } }];
    p.activeExteriorId = "t";
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  }, [look, wall]);
  await page.reload();
  await page.locator("canvas").first().waitFor();
};
const front = async () => (await page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms)).flatMap((r) => r.features).find((f) => f.id === "front");
const zoom = async (canvas, n) => {
  const b = await canvas.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  for (let i = 0; i < n; i++) { await page.mouse.wheel(0, -300); await page.waitForTimeout(50); }
  await page.waitForTimeout(2500);
};
const outside = async (name) => {
  if (!(await page.getByTestId("exterior-canvas").count())) {
    await page.getByRole("button", { name: "House", exact: true }).first().click();
    await page.getByRole("radio", { name: "Exterior" }).click();
  }
  const canvas = page.getByTestId("exterior-canvas").locator("canvas");
  await canvas.waitFor();
  await page.waitForTimeout(1500);
  await page.getByRole("group", { name: "Look from" }).getByRole("button", { name: "Front", exact: true }).click();
  await page.waitForTimeout(2000);
  if (name) {
    await zoom(canvas, Number(process.env.ZOOM ?? 4));
    await canvas.screenshot({ path: `${shots}/front-${name}-outside.png` });
  }
  return canvas;
};

if (process.env.UI !== "1") {
  const LOOKS = [
    { design: "four", glazing: "pair", handle: "plate", handleFinish: "chrome", color: "#383e42", fittings: { post: "middle", bell: "video", peephole: true, number: "12A" } },
    { design: "six", glazing: "none", handle: "knob", handleFinish: "brass", color: "#232527", fittings: { post: "middle", bell: "push", knocker: "urn", lock: "latch", kickPlate: true, number: "48" } },
    { design: "four", glazing: "pairLong", handle: "knob", handleFinish: "brass", color: "#263248", fittings: { post: "low", bell: "push", lock: "latch", number: "357", numberAt: "wall" } },
    { design: "flush", glazing: "slots", handle: "longBar", color: "#4a4f52", fittings: { post: "box", bell: "videoSlim", lock: "latch", number: "69", numberAt: "plaque" } },
    { design: "boarded", glazing: "none", handle: "knob", handleFinish: "blackMetal", color: "#8f9d86", fittings: { post: "middle", bell: "push", knocker: "ring", peephole: true } },
    { design: "shaker", glazing: "squares", handle: "plate", handleFinish: "blackMetal", color: "#c19a6b", finish: "oak", fittings: { post: "upright", bell: "video", lock: "keypad", number: "20", numberAt: "wall" } },
  ];
  for (const [i, look] of LOOKS.entries()) {
    if (process.env.ONLY && !process.env.ONLY.split(",").includes(String(i))) continue;
    // the wall opposite you from inside, and the sunny side from outside
    if (process.env.OUT !== "1") {
      await fresh();
      await put(look);
      const c = page.locator("canvas").first();
      await page.waitForTimeout(2500);
      await zoom(c, 6);
      await c.screenshot({ path: `${shots}/front-${i}-inside.png` });
    }
    if (process.env.IN !== "1") {
      await fresh();
      await put(look, "south");
      await outside(String(i));
    }
  }
} else {
  await put({ fittings: undefined });
  const panel = page.getByRole("complementary", { name: "Properties" });
  await page.waitForTimeout(1000);
  if (phone) await page.getByRole("button", { name: "Toggle properties" }).click();
  await panel.getByRole("button", { name: /^Front door/ }).first().click();
  const pick = async (label, option) => {
    const list = panel.getByRole("combobox", { name: label, exact: true });
    await list.scrollIntoViewIfNeeded();
    await list.click();
    await page.getByRole("option", { name: option, exact: true }).click();
    await page.waitForTimeout(300);
  };
  const shot = (name) => page.screenshot({ path: `${shots}/front-${phone ? "phone-" : ""}${name}.png` });
  await panel.getByRole("group", { name: "Ready-made front doors" }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await shot("ready");
  await panel.getByRole("button", { name: "Everyday" }).click();
  await page.waitForTimeout(600);
  let f = await front();
  check(f.glazing === "pair" && f.fittings.peephole && f.fittings.bell === "video" && f.fittings.post === "middle", "a ready-made door comes with two panes, a peephole, a letter box and a smart doorbell");
  await panel.getByRole("radiogroup", { name: "Glass in the door" }).getByRole("radio", { name: "Half" }).click();
  await page.waitForTimeout(400);
  check(await panel.getByText(/no place for a peephole/).isVisible(), "it says when there's no place for a peephole");
  await panel.getByRole("radiogroup", { name: "Glass in the door" }).getByRole("radio", { name: "Two tall" }).click();
  await pick("Letter box", "Low down");
  await pick("Knocker", "Ring");
  await pick("Lock", "Smart lock with keypad");
  await panel.getByRole("radiogroup", { name: "Doorbell side" }).getByRole("radio", { name: "Right" }).click();
  await panel.getByLabel("House number").fill("12a!");
  await panel.getByLabel("House number").press("Enter");
  await page.waitForTimeout(300);
  await panel.getByRole("radiogroup", { name: "Where the number is" }).getByRole("radio", { name: "Plaque" }).click();
  await panel.getByLabel("House number").scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  await shot("fittings");
  f = await front();
  check(JSON.stringify(Object.entries(f.fittings).sort()) === JSON.stringify(Object.entries({ post: "low", bell: "video", bellSide: "right", peephole: true, knocker: "ring", lock: "keypad", number: "12A", numberAt: "plaque" }).sort()), "each part can be chosen, and the number is tidied");
  await panel.getByRole("button", { name: "Georgian", exact: true }).first().click();
  await page.waitForTimeout(500);
  f = await front();
  check(f.design === "six" && f.fittings.number === "12A" && !f.finish, "another ready-made door keeps the number");
  await page.waitForTimeout(800);
  await page.reload();
  await page.locator("canvas").first().waitFor();
  check((await front()).fittings.knocker === "urn", "choices are kept after a reload");
  if (!phone) {
    const canvas = await outside();
    const b = await canvas.boundingBox();
    const ext = page.getByTestId("exterior-panel");
    for (const v of [0.6, 0.65, 0.55, 0.7]) { await page.mouse.click(b.x + b.width / 2, b.y + b.height * v); await page.waitForTimeout(500); if (/front door, hall/i.test(await ext.innerText())) break; }
    await ext.getByRole("button", { name: "Cottage" }).click();
    await page.waitForTimeout(700);
    check((await front()).design === "boarded", "the same doors can be chosen from outside");
    await shot("exterior-panel");
  }
}
check(!errors.length, "no errors on the page" + errors.slice(0, 3).join(" | "));
await browser.close();
