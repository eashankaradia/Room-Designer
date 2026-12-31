// Opening a whole floor closes it up: a landing that was placed to one side moves in between its neighbours, and doors that
// faced each other across a gap become one door. It says so, and can be undone.
// Usage: node tests/e2e/close-floor.mjs [baseUrl] (PHONE=1 for a phone, SHOTS=dir for pictures)
import { chromium } from "playwright-core";
import { kitchenHome } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const phone = process.env.PHONE === "1";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: phone ? { width: 390, height: 780 } : { width: 1280, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await kitchenHome(page, base);
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const k = raw.state.rooms[0];
  const door = (id, wall, offsetCm) => ({ id, type: "door", wall, offsetCm, widthCm: 76, heightCm: 200, elevationCm: 0, hinge: "left", swing: "inward", openAngleDeg: 80, leaves: 1, color: "#f4f1ea" });
  const room = (id, name, l, w, x, z, features) => ({ ...structuredClone(k), furniture: [], designs: [], activeDesignId: "", views: [], wallThicknessCm: 12, ceilingHeightCm: 240, id, name, lengthCm: l, widthCm: w, features, house: { xCm: x, zCm: z, rotationDeg: 0, level: 0 } });
  // the landing should be 35 cm further right: it is over the bedroom, and short of the other two
  raw.state.rooms = [
    room("landing", "Landing", 160, 320, 365, 0, [door("l1", "west", 120), door("l2", "east", 30), door("l3", "east", 200)]),
    room("bed", "Bedroom", 388, 320, 0, 0, [door("b1", "east", 124)]),
    room("two", "Bedroom two", 300, 150, 572, 0, [door("t1", "west", 44)]),
    room("bath", "Bathroom", 300, 158, 572, 162, [door("h1", "west", 44)]),
  ];
  raw.state.activeRoomId = "bed";
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
  Object.assign(ui.state, { viewMode: "dollhouse", wholeFloor: false });
  localStorage.setItem("room-designer:ui", JSON.stringify(ui));
});
await page.reload();
await page.getByTestId("viewport-canvas").locator("canvas").waitFor();
const settle = (ms = 2500) => page.waitForTimeout(ms);
const rooms = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms);
const x = async () => (await rooms()).find((r) => r.id === "landing").house.xCm;
const shot = (name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/close-floor-${phone ? "phone-" : ""}${name}.png` });
const loose = async () => (await rooms()).flatMap((r) => r.features).filter((f) => !f.sharedId).length;
await settle();
check((await x()) === 365 && (await loose()) === 6, "on its own, a room is left where it is, with six doors to nowhere");
const whole = (on) => page.getByRole("radio", { name: on ? "Whole floor" : "This room" }).click();
await whole(true);
await settle(4000);
await shot("closed");
check((await x()) === 400, "the landing moves in between its neighbours");
check((await loose()) === 0, "every door opens into the room next door");
const note = page.getByTestId("floor-closed");
check(/Moved Landing 35 cm to close the gaps\. 3 doors now open/.test(await note.innerText()), `and it says so: "${(await note.innerText()).replace(/\s+/g, " ")}"`);
await note.getByRole("button", { name: "Undo" }).click();
await settle();
await shot("undone");
check((await x()) === 365 && (await loose()) === 6, "undo puts it all back in one go");
check((await note.count()) === 0, "and the message goes");
await whole(false);
await settle(1000);
await whole(true);
await settle();
check((await x()) === 365, "a floor that was put back is left alone");
await page.reload();
await page.getByTestId("viewport-canvas").locator("canvas").waitFor();
await settle(4000);
check((await x()) === 365, "after opening the app again too");
check(errors.length === 0, `no errors on the page${errors.length ? `: ${errors[0].slice(0, 300)}` : ""}`);
await browser.close();
