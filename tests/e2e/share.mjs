// Home view, folding panels, the house lock and view-only links, end to end against a fake Supabase.
// Eashan builds two rooms, signs in, shares the home and a room; a visitor with no account
// opens the links and can look round but not change anything; turning a link off stops it.
// Usage: node tests/e2e/share.mjs [baseUrl] [outDir]
import { chromium } from "playwright-core";
import fs from "node:fs";
import { openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "test-results/share";
fs.mkdirSync(out, { recursive: true });
const SUPABASE = "https://vbyqbxvffaqkrltzewjz.supabase.co";

/* ------------------------------ fake database ------------------------------ */
const users = { "eashan@x.com": "u-eashan" };
const tables = { rd_homes: [], rd_rooms: [], rd_products: [], rd_schemes: [], rd_inspiration: [] };
const shares = []; // {token, owner_id, kind, target_id, name, created_at}
const files = new Map(); // "<owner>/<folder>/<key>" -> Buffer
let nextToken = 1;
const token = () => `00000000-0000-4000-8000-${String(nextToken++).padStart(12, "0")}`;
const shareRooms = (s) => tables.rd_rooms.filter((r) => r.owner_id === s.owner_id && (s.kind === "room" ? r.id === s.target_id : r.home_id === s.target_id));
const openShare = (t) => {
  const s = shares.find((x) => x.token === t);
  if (!s) return null;
  const rooms = shareRooms(s);
  const text = rooms.map((r) => JSON.stringify(r.data)).join(" ");
  const homeIds = new Set([...rooms.map((r) => r.home_id), ...(s.kind === "home" ? [s.target_id] : [])]);
  return {
    kind: s.kind,
    target: s.target_id,
    name: s.name,
    owners: [s.owner_id],
    homes: tables.rd_homes.filter((h) => h.owner_id === s.owner_id && homeIds.has(h.id)).map((h) => h.data),
    rooms: rooms.map((r) => r.data),
    products: tables.rd_products.filter((p) => p.owner_id === s.owner_id && text.includes(p.id)).map((p) => p.data),
  };
};
const writes = []; // every write a visitor's page tries

function handle(route) {
  const req = route.request();
  const url = new URL(req.url());
  const auth = req.headers()["authorization"] ?? "";
  const uid = auth.startsWith("Bearer tok-") ? auth.slice("Bearer tok-".length) : null;
  const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*" } });
  if (req.method() === "OPTIONS") return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
  const path = url.pathname;
  if (!uid && req.method() !== "GET" && !/^\/rest\/v1\/rpc\/(rd_open_share|rd_share_comments)$/.test(path) && !path.startsWith("/auth/") && !path.startsWith("/storage/v1/object/authenticated") && !path.startsWith("/storage/v1/object/rd-images")) writes.push(`${req.method()} ${path}`);
  if (path === "/auth/v1/token") {
    const { email } = req.postDataJSON();
    const id = users[email];
    const user = { id, email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
    return json({ access_token: `tok-${id}`, token_type: "bearer", expires_in: 36000, expires_at: Math.floor(Date.now() / 1000) + 36000, refresh_token: `r-${id}`, user });
  }
  if (path === "/auth/v1/user") return json({ id: uid, email: "eashan@x.com", aud: "authenticated" });
  if (path === "/auth/v1/logout") return route.fulfill({ status: 204 });
  if (path.startsWith("/storage/v1/object/list/")) return json([]);
  if (path.startsWith("/storage/v1/object/") && req.method() === "GET") {
    const name = path.replace(/^\/storage\/v1\/object\/(authenticated\/)?rd-images\//, "");
    const f = files.get(name);
    return f ? route.fulfill({ status: 200, body: f, contentType: "image/png", headers: { "access-control-allow-origin": "*" } }) : json({ message: "not found" }, 400);
  }
  if (path.startsWith("/storage/v1/")) return json({ Key: "x" });
  if (path === "/rest/v1/rpc/rd_open_share") return json(openShare(req.postDataJSON().p_token));
  if (path.startsWith("/rest/v1/rpc/")) return route.fulfill({ status: 204 });
  const t = path.slice("/rest/v1/".length);
  if (t.startsWith("rd_household")) return json([]);
  if (t === "rd_shares") {
    if (!uid) return json({ code: "42501", message: "permission denied" }, 401);
    if (req.method() === "GET") return json(shares.filter((s) => s.owner_id === uid).reverse());
    if (req.method() === "POST") {
      const body = req.postDataJSON();
      const r = { token: token(), owner_id: uid, created_at: new Date().toISOString(), ...(Array.isArray(body) ? body[0] : body) };
      shares.push(r);
      const single = /object/.test(req.headers()["accept"] ?? "");
      return json(single ? r : [r], 201);
    }
    if (req.method() === "DELETE") {
      const tok = (url.searchParams.get("token") ?? "").replace(/^eq\./, "");
      const i = shares.findIndex((s) => s.token === tok && s.owner_id === uid);
      if (i >= 0) shares.splice(i, 1);
      return route.fulfill({ status: 204 });
    }
  }
  if (tables[t]) {
    const rows = tables[t];
    if (!uid) return json([]);
    if (req.method() === "GET") return json(rows.filter((r) => r.owner_id === uid).map(({ id, data, owner_id }) => ({ id, data, owner_id })));
    if (req.method() === "POST") {
      for (const r of req.postDataJSON()) {
        const i = rows.findIndex((x) => x.owner_id === r.owner_id && x.id === r.id);
        if (i >= 0) rows[i] = r;
        else rows.push(r);
      }
      return route.fulfill({ status: 201 });
    }
    if (req.method() === "DELETE") {
      const ids = (url.searchParams.get("id") ?? "").replace(/^in\.\(/, "").replace(/\)$/, "").split(",").map((s) => s.replace(/^"|"$/g, ""));
      tables[t] = rows.filter((r) => !(ids.includes(r.id) && r.owner_id === uid));
      return route.fulfill({ status: 204 });
    }
  }
  return json({ message: `fake: unhandled ${req.method()} ${path}` }, 404);
}

/* ------------------------------ browsers ------------------------------ */
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"],
});
const errors = [];
const check = (cond, msg) => {
  if (!cond) throw new Error("FAILED: " + msg);
  console.log("ok -", msg);
};
async function person(name, viewport = { width: 1440, height: 900 }, extra = {}) {
  const ctx = await browser.newContext({ viewport, ...extra });
  await ctx.route(`${SUPABASE}/**`, handle);
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
  const page = await ctx.newPage();
  page.on("pageerror", (e) => { errors.push(`[${name}] ${String(e)}`); console.log("PAGEERROR", name, e.stack?.slice(0, 1500)); });
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource|WebGL|GPU stall/.test(m.text()) && errors.push(`[${name}] ${m.text()}`));
  return page;
}
const nav = (page) => page.getByRole("complementary", { name: "Navigation" });
const props = (page) => page.getByRole("complementary", { name: "Properties" });

async function finishSetup(page) {
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").first().waitFor();
}
async function addFurniture(page, query) {
  await page.getByRole("button", { name: "Add furniture or a product" }).click();
  await page.getByLabel("Search products and furniture").fill(query);
  await page.waitForTimeout(300);
  await page.getByRole("menuitem").filter({ hasNotText: /Import a product/ }).first().click();
  await page.waitForTimeout(500);
}

const eashan = await person("Eashan");
await eashan.goto(base);
await eashan.getByRole("heading", { name: "Start with a real room." }).waitFor();
await eashan.getByLabel("Room name").fill("Living room");
await eashan.getByRole("button", { name: "Create room" }).click();
await finishSetup(eashan);
await addFurniture(eashan, "sofa");
await addFurniture(eashan, "floor lamp");
await eashan.getByRole("button", { name: "Add architecture" }).click();
await eashan.getByRole("menuitem", { name: /^Window/ }).first().click();
await eashan.waitForTimeout(500);

// a second, much smaller room, from the Rooms list beside the home view
await eashan.getByRole("button", { name: "Home page" }).click();
await eashan.getByTestId("home-page").waitFor();
const homePage = eashan.getByTestId("home-page");
check(await homePage.getByRole("button", { name: /^(Continue with|Look inside|Add a|Share)/ }).count() === 0, "no row of buttons at the top of the home page");
await eashan.getByRole("complementary", { name: "Navigation" }).getByRole("button", { name: "New room" }).click();
await eashan.getByLabel("Room name").fill("Box room");
const nums = eashan.getByRole("dialog").locator('input[inputmode="decimal"], input[type="number"]');
await nums.nth(0).fill("180");
await nums.nth(0).press("Tab");
await nums.nth(1).fill("150");
await nums.nth(1).press("Tab");
await eashan.getByRole("button", { name: "Create room" }).click();
await finishSetup(eashan);

/* ------------------------------ home view ------------------------------ */
await eashan.getByRole("button", { name: "Home page" }).click();
await eashan.getByTestId("home-page").waitFor();
await eashan.getByTestId("home-house-3d").locator("canvas").waitFor();
await eashan.getByTestId("house-plan").first().waitFor();
check(await eashan.getByTestId("home-house-3d").locator("canvas").count() === 1, "the home view shows the house in 3D");
check(await eashan.getByTestId("home-house-plan").locator('[data-room="Living room"]').count() === 1 && await eashan.getByTestId("home-house-plan").locator('[data-room="Box room"]').count() === 1, "and the house on a floor plan, with both rooms");
const tiles = eashan.getByTestId("home-room");
check(await tiles.count() === 2, "two room tiles");
const [a, b] = [await tiles.nth(0).locator('[data-testid="room-plan-fit"]').boundingBox(), await tiles.nth(1).locator('[data-testid="room-plan-fit"]').boundingBox()];
check(Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1, `every room tile's plan is the same size whatever the room's size (${Math.round(a.width)}x${Math.round(a.height)} and ${Math.round(b.width)}x${Math.round(b.height)})`);
await eashan.waitForTimeout(2500);
await eashan.screenshot({ path: `${out}/01-home-view.png` });

// the profile picture is gone: the cloud button opens the account
check(await eashan.locator("header").getByRole("button", { name: /Sign in|Your account/ }).count() === 1, "one account button on the top bar (the cloud)");

// clicking a home in Homes opens its home view
await eashan.getByRole("button", { name: "Switch home" }).click();
await eashan.getByRole("menuitem", { name: /Add or rename homes/ }).click();
await nav(eashan).getByRole("button", { name: /My Home/ }).first().click();
await eashan.getByTestId("home-page").waitFor();
check(await eashan.getByTestId("home-house").count() === 1, "tapping the home in Homes opens its home view");

/* ------------------------------ folding ------------------------------ */
await tiles.filter({ hasText: "Living room" }).click();
await props(eashan).waitFor();
const details = props(eashan).getByRole("button", { name: "Details" });
await details.click();
check(await details.getAttribute("aria-expanded") === "false" && await props(eashan).getByLabel("Name", { exact: true }).count() === 0, "a properties section folds shut");
await eashan.reload();
await props(eashan).getByRole("button", { name: "Details" }).waitFor();
check(await props(eashan).getByRole("button", { name: "Details" }).getAttribute("aria-expanded") === "false", "and stays folded after a reload");
await props(eashan).getByRole("button", { name: "Details" }).click();
const sub = props(eashan).getByTestId("subsection-fold");
if (await sub.count()) {
  await sub.first().click();
  check(await sub.first().getAttribute("aria-expanded") === "false", "an architecture subsection (one wall) folds too");
  await sub.first().click();
}
await nav(eashan).getByTestId("menu-fold").click();
check(await nav(eashan).locator("nav[data-folded]").count() === 1 && await nav(eashan).getByRole("button", { name: "Settings" }).count() === 1, "the menu folds to a row of icons");
await openPanel(eashan, "settings");
const disp = nav(eashan).getByRole("button", { name: "Display" });
await disp.click();
check(await disp.getAttribute("aria-expanded") === "false", "a menu panel section folds");
await disp.click();
await eashan.screenshot({ path: `${out}/02-folded.png` });
await nav(eashan).getByTestId("menu-fold").click();

/* ------------------------------ house lock ------------------------------ */
await eashan.keyboard.press("6");
await eashan.getByTestId("house-plan").waitFor();
const room = eashan.locator('[data-testid="house-plan"] [data-room="Box room"] polygon').first();
const dragBy = async () => {
  const box = await room.boundingBox();
  await eashan.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await eashan.mouse.down();
  await eashan.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 60, { steps: 6 });
  await eashan.mouse.up();
  await eashan.waitForTimeout(300);
  const after = await room.boundingBox();
  return Math.hypot(after.x - box.x, after.y - box.y);
};
await eashan.getByTestId("house-lock").click();
check(await dragBy() < 2, "with the rooms locked, dragging a room on the house plan doesn't move it");
check(await eashan.getByTestId("house-room-card").getByRole("button", { name: /Turn 90/ }).isDisabled(), "and turning is off");
await eashan.screenshot({ path: `${out}/03-house-locked.png` });
await eashan.getByTestId("house-lock").click();
check(await dragBy() > 20, "unlocked, the room drags again");
await eashan.keyboard.press("2");

/* ------------------------------ sharing ------------------------------ */
await eashan.getByTestId("share-button").click();
await eashan.getByTestId("share-sign-in").waitFor();
check(true, "sharing asks you to sign in first");
await eashan.getByRole("dialog").getByRole("button", { name: "Sign in" }).click();
await eashan.getByTestId("profile").waitFor();
await eashan.locator("#cloud-email").fill("eashan@x.com");
await eashan.locator("#cloud-password").fill("password1");
await eashan.getByTestId("profile").getByRole("button", { name: "Sign in" }).click();
await eashan.getByTestId("cloud-signed-in").waitFor();
await eashan.getByText(/saved to your account/i).first().waitFor({ timeout: 20000 });
await eashan.keyboard.press("Escape");
await eashan.waitForTimeout(1500);
check(tables.rd_rooms.length === 2, "both rooms saved to the account");

/* ------------------------------ a second device ------------------------------ */
// a new browser starts with an empty home; signing in must open the home that has rooms
const signInOn = async (page) => {
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByTestId("profile-button").click();
  await page.getByTestId("profile").waitFor();
  await page.locator("#cloud-email").fill("eashan@x.com");
  await page.locator("#cloud-password").fill("password1");
  await page.getByTestId("profile").getByRole("button", { name: "Sign in" }).click();
  await page.getByTestId("cloud-signed-in").waitFor();
  await page.getByText(/saved to your account/i).first().waitFor({ timeout: 20000 });
  await page.keyboard.press("Escape");
};
const homesBefore = tables.rd_homes.length;
const laptop = await person("Laptop");
await signInOn(laptop);
await laptop.getByTestId("home-room").first().waitFor();
check(await laptop.getByTestId("home-room").count() === 2, "signing in on another device opens the home with both rooms");
check(tables.rd_homes.length === homesBefore, "and doesn't add an empty home to the account");
// a device already left in an empty home that was saved to the account: opening the app again puts it right
const blank = { id: "blank-home", name: "My Home", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
tables.rd_homes.push({ id: blank.id, owner_id: "u-eashan", name: blank.name, data: blank });
await laptop.evaluate((b) => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  raw.state.projects.push(b);
  raw.state.activeProjectId = b.id;
  raw.state.activeRoomId = null;
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
}, blank);
await laptop.reload();
await laptop.getByTestId("home-room").first().waitFor();
check(await laptop.getByTestId("home-room").count() === 2, "a device stuck on an empty home opens the real one next time");
// an empty home still has a way to the others
await laptop.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  raw.state.projects.push({ ...raw.state.projects[0], id: "cottage", name: "Cottage" });
  raw.state.activeProjectId = "cottage";
  raw.state.activeRoomId = null;
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await laptop.reload();
await laptop.getByTestId("other-homes").waitFor();
await laptop.waitForTimeout(1500);
await laptop.screenshot({ path: `${out}/10-empty-home.png` });
await laptop.getByTestId("other-homes").getByRole("button").first().click();
await laptop.getByTestId("home-room").first().waitFor();
check(await laptop.getByTestId("home-room").count() === 2, "an empty home offers the homes that have rooms");
await laptop.context().close();
tables.rd_homes = tables.rd_homes.filter((h) => h.id !== blank.id && h.id !== "cottage");

// a link to one room (from the top bar)
await eashan.getByTestId("share-button").click();
await eashan.getByTestId("share-dialog").waitFor();
await eashan.getByTestId("make-link").click();
const roomUrl = await eashan.getByTestId("share-url").inputValue();
check(/\/s\/[0-9a-f-]{36}$/.test(roomUrl), `a room link is made (${roomUrl})`);
// and one to the whole home, which Share offers first on the home page
await eashan.keyboard.press("Escape");
await eashan.getByRole("button", { name: "Home page" }).click();
await eashan.getByTestId("home-page").waitFor();
await eashan.getByTestId("share-button").click();
check(await eashan.getByRole("radio", { name: "The whole home" }).getAttribute("aria-checked") === "true", "Share on the home page starts with the whole home");
await eashan.getByTestId("make-link").click();
const homeUrl = await eashan.getByTestId("share-url").inputValue();
check(homeUrl !== roomUrl && shares.length === 2, "a home link is made too");
await eashan.screenshot({ path: `${out}/04-share-dialog.png` });
await eashan.keyboard.press("Escape");

// curtains on the living room's window (as if Eashan had chosen them)
const lrRow = tables.rd_rooms.find((r) => r.data.name === "Living room");
const win = lrRow.data.features.find((f) => f.type === "window");
check(!!win, "the living room has a window");
win.dressing = { kind: "curtains", color: "#d8cbb8", length: "floor", closedPct: 100, extendCm: 15, hardwareColor: "#2f2a25" };
// closed, and the lamp off: a link opens bright whatever was left like that
for (const f of lrRow.data.furniture) if (f.category === "lighting") f.light = { on: false, lumens: 800, kelvin: 2700 };

// and Eashan has locked every design in it: visitors can still switch the lights on their own screen
check(lrRow.data.designs.length > 0, "the living room has a design to lock");
for (const d of lrRow.data.designs) d.lockedBy = "u-eashan";
const savedRoom = JSON.stringify(lrRow.data);

/* ------------------------------ the visitor ------------------------------ */
const visitor = await person("Visitor");
await visitor.goto(homeUrl);
await visitor.getByTestId("view-only").waitFor({ timeout: 60000 });
await visitor.getByTestId("home-page").waitFor();
check(await visitor.getByTestId("view-only-badge").isVisible(), "the visitor sees View only");
check(await visitor.getByTestId("home-room").count() === 2, "the shared home shows both rooms");
check(await nav(visitor).count() === 0 && await props(visitor).count() === 0, "no menu and no properties panel");
check(await visitor.getByRole("button", { name: "New room" }).count() === 0 && await visitor.getByTestId("share-button").count() === 0, "no New room or Share");
await visitor.getByTestId("home-house-3d").locator("canvas").waitFor();
await visitor.waitForTimeout(2500);
await visitor.screenshot({ path: `${out}/05-visitor-home.png` });

await visitor.getByTestId("home-room").filter({ hasText: "Living room" }).click();
await visitor.locator('[data-testid="toolbar-row"]').waitFor();
check(await visitor.getByRole("button", { name: "Add furniture or a product" }).count() === 0, "inside a room: no Add menu");
check(await visitor.getByRole("button", { name: /Add architecture/ }).count() === 0, "no Add architecture");
check(await visitor.locator('[data-testid="view-switcher"]').count() > 0, "views still switch");
await visitor.getByRole("button", { name: "Switch room" }).click();
check(await visitor.getByRole("menuitem").filter({ hasText: /Box room/ }).count() === 1, "the room switch lists the shared rooms");
await visitor.keyboard.press("Escape");
// lights and curtains still work for a visitor, on their screen only
await visitor.getByRole("button", { name: "Lights and curtains" }).click();
const panel = visitor.getByRole("dialog", { name: "Lights and curtains" });
await panel.waitFor();
check(await panel.getByRole("button", { name: "More lighting settings" }).count() === 0, "the lights panel has no settings link for a visitor");
check(await panel.getByRole("switch", { name: "Realistic lighting" }).getAttribute("aria-checked") === "true", "a link opens with realistic lighting");
await visitor.waitForTimeout(3000);
await visitor.screenshot({ path: `${out}/06a-visitor-start.png` });
const lampSwitch = panel.getByRole("switch", { name: /lamp/i }).first();
const before = await lampSwitch.getAttribute("aria-checked");
check(before === "true", "with the lights on, though Eashan left the lamp off");
await lampSwitch.click();
await visitor.waitForTimeout(300);
check((await lampSwitch.getAttribute("aria-checked")) !== before, `a visitor can switch a light (${before} → ${await lampSwitch.getAttribute("aria-checked")})`);
const curtain = panel.getByRole("switch", { name: /curtains/i }).first();
check(await curtain.getAttribute("aria-checked") === "true", "and the curtains open, though Eashan left them closed");
await curtain.click();
await visitor.waitForTimeout(300);
check(await curtain.getAttribute("aria-checked") === "false", "a visitor can close the curtains");
await visitor.screenshot({ path: `${out}/06b-visitor-lights.png` });
await visitor.keyboard.press("Escape");
await visitor.mouse.click(700, 500);
check(win.dressing.closedPct === 100, "closing them doesn't change Eashan's saved room");
// measurements can be hidden (and shown again) from More tools
await visitor.getByTestId("more-tools-toggle").click();
const ruler = visitor.getByRole("button", { name: /the measurements/ });
const shown = async () => (await visitor.getByText("240 cm").filter({ visible: true }).count()) > 0;
check(!(await shown()), "the measurements are off at first");
await visitor.screenshot({ path: `${out}/06c-no-measurements.png` });
await ruler.click();
await visitor.waitForTimeout(400);
check(await shown(), "Measurements shows them");
await ruler.click();
await visitor.waitForTimeout(400);
check(!(await shown()), "and hides them again");
// try to change things with the keyboard: select all and delete, undo
await visitor.keyboard.press("Control+z");
await visitor.keyboard.press("Delete");
await visitor.waitForTimeout(800);
await visitor.screenshot({ path: `${out}/06-visitor-room.png` });
check(writes.length === 0, `the visitor's page never writes to the account (${writes.join(", ") || "none"})`);
const visitorSaved = await visitor.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("room-designer:") && k !== "room-designer:auth"));
check(visitorSaved.length === 0, `nothing is saved in the visitor's browser (${visitorSaved.join(", ") || "none"})`);

// done with the visitor: its 3D views would slow the phone's to a crawl when drawn in software
await visitor.context().close();

// a room link opens straight into that room, on a phone
const phone = await person("Phone", { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await phone.goto(roomUrl);
await phone.getByTestId("view-only").waitFor({ timeout: 60000 });
await phone.locator('[data-testid="toolbar-row"]').waitFor();
check(await phone.getByTestId("home-page").count() === 0, "a room link opens straight into the room");
await phone.waitForTimeout(2500);
await phone.screenshot({ path: `${out}/07-phone-room-link.png` });
// the lighting works there too, though the design is locked
await phone.goto(homeUrl);
await phone.getByTestId("home-room").filter({ hasText: "Living room" }).tap({ timeout: 90000 });
await phone.locator('[data-testid="toolbar-row"]').waitFor();
await phone.getByRole("button", { name: "Lights and curtains" }).tap();
const phonePanel = phone.getByRole("dialog", { name: "Lights and curtains" });
await phonePanel.waitFor();
const evening = phonePanel.getByRole("radio", { name: "Evening" });
await evening.tap();
await phone.waitForTimeout(500);
check(await evening.getAttribute("aria-checked") === "true", "on a phone, a visitor can pick the time of day");
const phoneLamp = phonePanel.getByRole("switch", { name: /lamp/i }).first();
const lampWas = await phoneLamp.getAttribute("aria-checked");
await phoneLamp.tap();
await phone.waitForTimeout(500);
check(await phoneLamp.getAttribute("aria-checked") !== lampWas, "and switch a light");
await phonePanel.getByRole("button", { name: "All off" }).tap();
await phone.waitForTimeout(500);
check(await phoneLamp.getAttribute("aria-checked") === "false", "and turn every light off");
await phone.screenshot({ path: `${out}/08-phone-lights-off.png` });
await phonePanel.getByRole("button", { name: "All on" }).tap();
await phone.waitForTimeout(500);
check(await phoneLamp.getAttribute("aria-checked") === "true", "and on again");
await phone.screenshot({ path: `${out}/09-phone-lights-on.png` });
check(JSON.stringify(lrRow.data) === savedRoom && writes.length === 0, "none of it changes Eashan's saved room");

// turning a link off stops it
await eashan.getByTestId("share-button").click();
await eashan.getByTestId("share-list").waitFor();
await eashan.getByTestId("share-list").getByRole("button", { name: "Turn this link off" }).first().click();
await eashan.waitForTimeout(500);
check(shares.length === 1, "a link can be turned off");
const late = await person("Late");
const off = shares[0].kind === "home" ? roomUrl : homeUrl;
await late.goto(off);
await late.getByText("This link isn't shared any more").waitFor({ timeout: 60000 });
check(true, "a turned-off link says it isn't shared any more");

console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
process.exit(errors.length ? 1 : 0);
