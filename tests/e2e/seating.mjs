// Dining chairs and stools: added from the Add menu, changed in the panel, sat on by people, and light enough for a phone.
// Usage: node tests/e2e/seating.mjs [baseUrl] [shotsDir] [room|panel|phone]
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { addBySearch } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const which = process.argv[4];
const study = JSON.parse(readFileSync(new URL("./fixtures/people-study.json", import.meta.url), "utf8"));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const errors = [];
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};

const OAK = { accentColor: "#c19a6b", finish: { main: "linen", accent: "oak" } };
const CHAIRS = {
  c1: { widthCm: 47, depthCm: 56, heightCm: 86, color: "#d6cbb8", ...OAK, params: { seatHeightCm: 47, seating: "panel", seatCover: "fabric", backCover: "fabric", seatLegs: "tapered" } },
  c2: { widthCm: 58, depthCm: 58, heightCm: 88, color: "#8b98a3", ...OAK, params: { seatHeightCm: 47, seating: "panel", seatCover: "fabric", backCover: "fabric", seatLegs: "square", seatArms: true, seatDetail: "piped" } },
  c3: { widthCm: 52, depthCm: 54, heightCm: 79, color: "#7d8a72", ...OAK, params: { seatHeightCm: 47, seating: "curved", seatCover: "fabric", backCover: "fabric", seatLegs: "tapered" } },
  c4: { widthCm: 60, depthCm: 58, heightCm: 78, color: "#ece5d8", ...OAK, params: { seatHeightCm: 47, seating: "tub", seatLegs: "tapered" } },
};
const extra = [
  { id: "bar", name: "Breakfast bar", category: "other", modelKind: "procedural", xCm: 150, zCm: 400, elevationCm: 0, rotationDeg: 0, widthCm: 180, depthCm: 40, heightCm: 92, color: "#efece6", accentColor: "#2d2a27", params: {} },
  ...["panel", "round", "cross"].map((seating, i) => ({ id: `s${i}`, name: "Stool", category: "barStool", modelKind: "procedural", xCm: 90 + i * 60, zCm: 350, elevationCm: 0, rotationDeg: 0, widthCm: 44, depthCm: 46, heightCm: seating === "round" ? 65 : 92, color: seating === "cross" ? "#d3b98c" : "#b98a6e", ...OAK, params: { seatHeightCm: 65, seating, seatLegs: "tapered" } })),
];

async function open(options, ui, features = []) {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.onRoomPeople = (c) => (window.__people = c);
    window.__shaders = 0;
    const P = WebGL2RenderingContext.prototype;
    const link = P.linkProgram;
    P.linkProgram = function (...a) {
      window.__shaders++;
      return link.apply(this, a);
    };
  });
  await page.goto(base);
  await page.getByLabel("Room name").fill("Dining room");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
  const furniture = [...study.furniture.map((f) => (CHAIRS[f.id] ? { ...f, ...CHAIRS[f.id] } : f)), ...extra];
  await page.evaluate(
    ([room, ui]) => {
      const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
      Object.assign(raw.state.rooms[0], { lengthCm: 600, widthCm: 500, ceilingHeightCm: 240, ...room });
      localStorage.setItem("room-designer:v1", JSON.stringify(raw));
      const saved = JSON.parse(localStorage.getItem("room-designer:ui"));
      const { settings, ...rest } = ui;
      Object.assign(saved.state, { hintDismissed: true }, rest);
      saved.state.settings = { ...saved.state.settings, showDimensions: false, ...settings };
      localStorage.setItem("room-designer:ui", JSON.stringify(saved));
    },
    [{ ...study, features, furniture }, ui],
  );
  await page.reload();
  await page.locator("canvas").waitFor();
  await page.waitForFunction(() => window.__people?.people.length === 2);
  await page.waitForTimeout(3500);
  return page;
}
const pieces = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);
async function until(page, name, src) {
  const found = await page.evaluate((src) => {
    const c = window.__people;
    const test = eval(src);
    for (let i = 0; i < 20 * 60 * 40; i++) {
      if (test(c)) return true;
      c.step(1 / 20);
    }
    return false;
  }, src.toString());
  check(found, name);
  await page.waitForTimeout(1000);
}

async function room() {
  const page = await open({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 }, { viewMode: "orbit" });
  await page.mouse.move(610, 470);
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, -120);
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${shots}/seating-room.png` });
  await until(page, "both sit at the table on the new chairs", (c) => c.people.every((p) => p.sit === 1 && p.actFor > 1 && /^c\d/.test(p.seat ?? "")));
  await page.screenshot({ path: `${shots}/seating-table.png` });
  await until(page, "someone sits on a new stool", (c) => c.people.some((p) => p.sit === 1 && p.actFor > 1 && /^s\d/.test(p.seat ?? "")));
  await page.screenshot({ path: `${shots}/seating-stool.png` });
  await page.close();
}

async function panel() {
  const page = await open({ viewport: { width: 1280, height: 860 } }, { viewMode: "orbit" });
  const last = async () => {
    await page.waitForTimeout(500);
    return (await pieces(page)).at(-1);
  };
  const pick = async (label, option) => {
    await page.getByLabel(label, { exact: true }).first().click();
    await page.getByRole("option", { name: option, exact: true }).click();
  };
  const tap = (group, name) => page.getByLabel(group, { exact: true }).last().getByText(name, { exact: true }).click();
  await addBySearch(page, "Fabric chair, oak legs");
  let p = await last();
  check(p.params.seating === "panel" && p.params.seatCover === "fabric" && p.params.backCover === "fabric" && p.finish.accent === "oak", "the Add menu has a chair with oak legs and a fabric seat and back");
  check(await page.getByText("Seat & back fabric", { exact: true }).count(), "its colour is called what it is");
  await tap("Back", "Cane");
  check((await last()).params.backCover === "cane", "the back can be cane");
  await pick("Legs", "Turned wood");
  await pick("Chair design", "Curved back");
  p = await last();
  check(p.params.seating === "curved" && p.params.seatLegs === "turned" && p.color === "#d6cbb8", "another design keeps the legs and the fabric");
  await tap("Back", "Fabric");
  await pick("Stitching", "Channels");
  await page.getByRole("switch", { name: "Arms" }).click();
  p = await last();
  check(p.params.seatArms && p.params.seatDetail === "channels" && p.widthCm === 62, "arms and stitching");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${shots}/seating-panel.png` });
  await page.keyboard.press("Escape");
  await addBySearch(page, "Fabric stool, oak legs");
  await tap("Stool height", "Bar");
  p = await last();
  check(p.params.seatHeightCm === 75 && p.heightCm === 102, "a stool raised to bar height takes its back with it");
  await tap("Footrest", "Ring");
  check((await last()).params.footrest === "ring", "and has a choice of footrest");
  await page.close();
}

async function phone() {
  const page = await open({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, { viewMode: "orbit", projection: "orthographic", settings: { realisticLighting: true, sky: "sunny" } }, [
    { id: "w1", type: "window", label: "Window", wall: "north", offsetCm: 250, elevationCm: 40, widthCm: 280, heightCm: 180, paneColumns: 3, paneRows: 1, sillDepthCm: 4, frameColor: "#3a3d3f" },
  ]);
  await page.waitForTimeout(6000);
  const at = await page.evaluate(() => window.__shaders);
  await until(page, "people sit on the new chairs on a phone", (c) => c.people.some((p) => p.sit === 1 && p.actFor > 1 && /^c\d/.test(p.seat ?? "")));
  check((await page.evaluate(() => window.__shaders)) === at, "nothing is rebuilt while they do");
  await page.screenshot({ path: `${shots}/seating-phone.png` });
  await page.close();
}

await Promise.all(Object.entries({ room, panel, phone }).filter(([n]) => !which || which === n).map(([, run]) => run()));
check(!errors.length, `no page errors ${errors.join(" | ")}`);
await browser.close();
