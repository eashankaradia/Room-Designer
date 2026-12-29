// Household sharing and the Add menu search, end to end, against a fake Supabase.
// Two people (Eashan and Neelam) in two browsers share one in-memory database
// that follows the same rules as supabase/migrations/0003_room_designer_households.sql.
// Usage: node tests/e2e/household.mjs [baseUrl] [outDir]
import { openPanel } from "./helpers.mjs";
import { chromium } from "playwright-core";
import fs from "node:fs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "test-results/household";
fs.mkdirSync(out, { recursive: true });
const SUPABASE = "https://vbyqbxvffaqkrltzewjz.supabase.co";

/* ------------------------------ fake database ------------------------------ */
const users = { "eashan@x.com": "u-eashan", "neelam@x.com": "u-neelam" };
const tables = { rd_homes: [], rd_rooms: [], rd_products: [], rd_schemes: [], rd_inspiration: [] };
const households = []; // {id, name, owner_id}
const members = []; // {household_id, user_id, email, role}
const invites = []; // {household_id, email, invited_by_email}
const emailOf = (uid) => Object.keys(users).find((e) => users[e] === uid);
const myHh = (uid) => members.find((m) => m.user_id === uid)?.household_id;
const visible = (uid) => {
  const hh = myHh(uid);
  return new Set([uid, ...members.filter((m) => hh && m.household_id === hh).map((m) => m.user_id)]);
};
let nextId = 1;
const rpc = {
  rd_household_invite(uid, { p_email }) {
    const addr = p_email.trim().toLowerCase();
    let hh = myHh(uid);
    if (!hh) {
      hh = `hh-${nextId++}`;
      households.push({ id: hh, name: "Our home", owner_id: uid });
      members.push({ household_id: hh, user_id: uid, email: emailOf(uid), role: "owner" });
    } else if (households.find((h) => h.id === hh).owner_id !== uid) throw new Error("Only the household owner can invite people.");
    if (!invites.some((i) => i.household_id === hh && i.email === addr)) invites.push({ household_id: hh, email: addr, invited_by_email: emailOf(uid) });
  },
  rd_household_accept(uid, { p_household }) {
    const addr = emailOf(uid);
    if (!invites.some((i) => i.household_id === p_household && i.email === addr)) throw new Error("That invite is no longer open.");
    members.push({ household_id: p_household, user_id: uid, email: addr, role: "member" });
    for (let i = invites.length - 1; i >= 0; i--) if (invites[i].email === addr) invites.splice(i, 1);
  },
  rd_household_remove(uid, { p_user }) {
    const hh = households.find((h) => h.owner_id === uid);
    const i = members.findIndex((m) => hh && m.household_id === hh.id && m.user_id === p_user);
    if (i >= 0) members.splice(i, 1);
  },
};

function handle(route) {
  const req = route.request();
  const url = new URL(req.url());
  const auth = req.headers()["authorization"] ?? "";
  const uid = auth.startsWith("Bearer tok-") ? auth.slice("Bearer tok-".length) : null;
  const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*" } });
  if (req.method() === "OPTIONS") return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
  const path = url.pathname;
  if (path === "/auth/v1/token") {
    const { email } = req.postDataJSON();
    const id = users[email];
    if (!id) return json({ error: "invalid_grant", error_description: "Invalid login credentials", msg: "Invalid login credentials" }, 400);
    const user = { id, email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
    return json({ access_token: `tok-${id}`, token_type: "bearer", expires_in: 36000, expires_at: Math.floor(Date.now() / 1000) + 36000, refresh_token: `r-${id}`, user });
  }
  if (path === "/auth/v1/user") return json({ id: uid, email: emailOf(uid), aud: "authenticated" });
  if (path === "/auth/v1/logout") return route.fulfill({ status: 204 });
  if (path.startsWith("/storage/v1/object/list/")) return json([]);
  if (path.startsWith("/storage/v1/")) return json({ Key: "x" });
  if (path.startsWith("/rest/v1/rpc/")) {
    const fn = path.slice("/rest/v1/rpc/".length);
    try {
      rpc[fn](uid, req.postDataJSON() ?? {});
      return route.fulfill({ status: 204 });
    } catch (e) {
      return json({ code: "P0001", message: e.message }, 400);
    }
  }
  const t = path.slice("/rest/v1/".length);
  if (t === "rd_household_members") return json(members.filter((m) => m.household_id === myHh(uid)));
  if (t === "rd_households") return json(households.filter((h) => h.id === myHh(uid) || invites.some((i) => i.household_id === h.id && i.email === emailOf(uid))));
  if (t === "rd_household_invites") return json(invites.filter((i) => i.household_id === myHh(uid) || i.email === emailOf(uid)));
  if (tables[t]) {
    const rows = tables[t];
    const vis = visible(uid);
    if (req.method() === "GET") {
      const only = url.searchParams.get("id");
      const ids = only ? new Set(only.replace(/^in\.\(/, "").replace(/\)$/, "").split(",").map((x) => x.replace(/^"|"$/g, ""))) : null;
      return json(rows.filter((r) => vis.has(r.owner_id) && (!ids || ids.has(r.id))).map(({ id, data, owner_id }) => ({ id, data, owner_id })));
    }
    if (req.method() === "POST") {
      for (const r of req.postDataJSON()) {
        if (!vis.has(r.owner_id)) return json({ code: "42501", message: "new row violates row-level security policy" }, 403);
        const i = rows.findIndex((x) => x.owner_id === r.owner_id && x.id === r.id);
        if (i >= 0) rows[i] = r;
        else rows.push(r);
      }
      return route.fulfill({ status: 201 });
    }
    if (req.method() === "DELETE") {
      const ids = (url.searchParams.get("id") ?? "").replace(/^in\.\(/, "").replace(/\)$/, "").split(",").map((s) => s.replace(/^"|"$/g, ""));
      tables[t] = rows.filter((r) => !(ids.includes(r.id) && vis.has(r.owner_id)));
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

async function person(name) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(`${SUPABASE}/**`, handle);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => { errors.push(`[${name}] ${String(e)}`); console.log("PAGEERROR", name, e.stack?.slice(0, 1500)); });
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(`[${name}] ${m.text()}`));
  return page;
}

async function createRoom(page, name) {
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill(name);
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
}

const nav = (page) => page.getByRole("complementary", { name: "Navigation" });
// account and household live behind the profile picture on the top bar
async function openProfile(page) {
  await page.getByTestId("profile-button").click();
  await page.getByTestId("profile").waitFor();
}
async function closeProfile(page) {
  await page.keyboard.press("Escape");
  await page.getByTestId("profile").waitFor({ state: "detached" });
}
async function signIn(page, email) {
  await openProfile(page);
  await page.locator("#cloud-email").fill(email);
  await page.locator("#cloud-password").fill("password1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByTestId("cloud-signed-in").waitFor();
  await page.getByText(/saved to your account/).waitFor({ timeout: 20000 });
}

const eashan = await person("Eashan");
await createRoom(eashan, "Living room");

// Add menu search: type to find generic pieces by name or type
await eashan.getByRole("button", { name: "Add furniture or a product" }).click();
const search = eashan.getByLabel("Search products and furniture");
await search.waitFor();
check(await search.evaluate((el) => el === document.activeElement), "the Add menu opens with the search box focused");
await search.fill("coffee");
await eashan.waitForTimeout(300);
const items = await eashan.getByRole("menuitem").allTextContents();
check(items.length > 0 && items.filter((t) => !/Import a product|on a full page/.test(t)).every((t) => /coffee/i.test(t)), `searching "coffee" shows only coffee tables (${items.length} items)`);
await search.fill("rug");
check(await eashan.getByRole("menuitem", { name: /rug/i }).count() > 0, "typing letters stays in the box (no jumping to items)");
await eashan.screenshot({ path: `${out}/01-add-search.png` });
await eashan.keyboard.press("Escape");

await signIn(eashan, "eashan@x.com");
check(tables.rd_rooms.some((r) => r.owner_id === "u-eashan" && r.data.name === "Living room"), "Eashan's room is saved under his account");

// Invite Neelam
const hh = eashan.getByTestId("household");
await hh.waitFor();
await eashan.locator("#household-invite").fill("Neelam@X.com");
await hh.getByRole("button", { name: "Invite" }).click();
await hh.getByText("neelam@x.com · invited").waitFor();
check(invites.length === 1 && invites[0].email === "neelam@x.com", "Eashan's invite is stored with the email lowercased");
await eashan.screenshot({ path: `${out}/02-invite-sent.png` });
await closeProfile(eashan);

// Neelam: her own room, then signs in and joins
const neelam = await person("Neelam");
await createRoom(neelam, "Study");
await signIn(neelam, "neelam@x.com");
await neelam.getByTestId("household-invites").waitFor();
await neelam.screenshot({ path: `${out}/03-invite-received.png` });
await neelam.getByTestId("household-invites").getByRole("button", { name: "Join" }).click();
await neelam.getByTestId("household-members").getByText("eashan@x.com").waitFor();
check(members.length === 2, "Neelam is in Eashan's household");
await closeProfile(neelam);
await neelam.waitForFunction(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms.some((r) => r.name === "Living room"), null, { timeout: 15000 });
check(true, "after joining, Neelam's app has Eashan's Living room");

// Neelam's home page: both rooms, Eashan's tagged, and Mine hides it
await nav(neelam).getByRole("button", { name: "Home", exact: true }).click();
await neelam.getByTestId("home-page").waitFor();
const homeHas = async (p, name) => (await p.getByTestId("home-room").filter({ hasText: name }).count()) > 0;
// The rooms belong to different homes; switch to Eashan's home if needed
const projects = await neelam.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.projects.length);
check(projects === 2, "Neelam sees two homes: hers and Eashan's");
// the home view shows one home at a time; the home's name switches between them
const firstHas = (await homeHas(neelam, "Study")) || (await homeHas(neelam, "Living room"));
await neelam.getByRole("button", { name: "Switch home" }).click();
check((await neelam.getByRole("menuitem").filter({ hasText: /Eashan's/ }).count()) === 1, "the home switch lists Eashan's home, tagged with his name");
await neelam.getByRole("menuitem").filter({ hasText: /Eashan's/ }).click();
await neelam.waitForTimeout(300);
check(firstHas && (await homeHas(neelam, "Living room")), "the home view shows each home's rooms, switching between hers and Eashan's");
await neelam.screenshot({ path: `${out}/03b-home-all-rooms.png` });

// Open Eashan's home (tagged with his name) and his room, and add a design there
await openPanel(neelam, "homes");
await neelam.getByRole("button", { name: /Eashan's/ }).click();
await neelam.screenshot({ path: `${out}/04a-neelam-rooms.png` });
await neelam.getByRole("button", { name: /Living room/ }).first().click();
await openPanel(neelam, "designs");
await neelam.getByRole("button", { name: "Copy this one" }).click();
await neelam.waitForTimeout(2500);
const lr = tables.rd_rooms.find((r) => r.data.name === "Living room");
check(lr.owner_id === "u-eashan", "Neelam's change to Eashan's room keeps Eashan as the room's owner");
const nd = lr.data.designs.find((d) => d.createdBy === "u-neelam");
check(!!nd, "the design Neelam made is stamped as hers");
await neelam.screenshot({ path: `${out}/04-neelam-designs.png` });

// Eashan gets the latest: sees Neelam, her design is tagged, Mine hides it
await openProfile(eashan);
await eashan.getByRole("button", { name: "Get latest" }).click();
await eashan.getByTestId("household-members").getByText("neelam@x.com").waitFor();
await closeProfile(eashan);
await openPanel(eashan, "designs");
const tagged = (p, name) => p.getByTestId("design-owner").filter({ hasText: name });
await tagged(eashan, "Neelam").first().waitFor({ timeout: 15000 });
check(true, "Eashan sees Neelam's design with her name on it");
const eOpen = await eashan.evaluate(() => {
  const r = JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms.find((x) => x.name === "Living room");
  return r.designs.find((d) => d.id === r.activeDesignId)?.isBase === true;
});
check(eOpen, "Neelam opening her design doesn't switch Eashan's screen away from the one he had open");
await eashan.screenshot({ path: `${out}/05-eashan-designs-everyone.png` });
// her name is beside the design's in the switcher at the top and on the design arrows too
await eashan.getByRole("button", { name: "Switch design" }).click();
const inMenu = eashan.getByRole("menuitem").filter({ hasText: "copy" });
check((await inMenu.getByTestId("design-owner").allTextContents()).join() === "Neelam", "the design switcher shows whose design it is");
await eashan.screenshot({ path: `${out}/05b-design-switcher.png` });
await eashan.keyboard.press("Escape");
const cycler = eashan.getByTestId("design-cycler").first();
await cycler.getByRole("button", { name: /^Next design/ }).click();
check((await cycler.getByTestId("design-owner").allTextContents()).join() === "Neelam", "and so do the design arrows");
await cycler.getByRole("button", { name: /^Next design/ }).click();
// only one person's designs
const whose = (p, name) => p.getByTestId("design-owner-filter").last().getByRole("radio", { name }).click();
await whose(eashan, "Eashan");
check((await tagged(eashan, "Neelam").count()) === 0 && (await eashan.getByText(/1 design hidden/).count()) === 1, "picking Eashan hides Neelam's design and says so");
await eashan.screenshot({ path: `${out}/06-eashan-designs-mine.png` });

/* ------------------------------- designs page ------------------------------- */
// the filter carries over to the page of pictures, where nothing is Eashan's yet
await eashan.getByRole("button", { name: "See them all together" }).click();
const pics = eashan.getByTestId("designs-page");
const cards = pics.getByTestId("design-card");
await pics.getByTestId("no-designs").waitFor();
check((await cards.count()) === 0, "a starter room is nobody's until someone is chosen");
await whose(eashan, "Everyone");
check((await cards.count()) === 2, "the designs page shows both designs");
const neelams = cards.filter({ hasText: "copy" });
await neelams.getByTestId("design-owners").click();
await eashan.getByRole("menuitemcheckbox", { name: "Eashan" }).click();
await eashan.keyboard.press("Escape");
check((await neelams.getByTestId("design-owner").allTextContents()).join() === "Neelam,Eashan", "a design can belong to both");
await whose(eashan, "Eashan");
check((await cards.count()) === 1, "a shared design shows under Eashan");
await whose(eashan, "Neelam");
check((await cards.count()) === 1, "and under Neelam");
await neelams.getByTestId("design-owners").click();
await eashan.getByRole("menuitemcheckbox", { name: "Eashan" }).click();
await eashan.keyboard.press("Escape");
await whose(eashan, "Everyone");
await pics.getByRole("button", { name: "Add an owner to Starter room", exact: true }).click();
await eashan.getByRole("menuitemcheckbox", { name: "Eashan" }).click();
await eashan.keyboard.press("Escape");
// drawing the pictures slows the page down, so give the save as long as it needs
const ownersSaved = () => tables.rd_rooms.find((r) => r.data.name === "Living room").data.designs.map((d) => (d.owners ?? []).join()).join("|");
for (let i = 0; i < 60 && ownersSaved() !== "u-eashan|u-neelam"; i++) await eashan.waitForTimeout(500);
check(ownersSaved() === "u-eashan|u-neelam", `the owners are saved with the designs (${ownersSaved()})`);
await pics.getByTestId("design-snapshot").nth(1).waitFor({ timeout: 90000 });
await eashan.screenshot({ path: `${out}/06b-designs-page.png` });
await eashan.setViewportSize({ width: 390, height: 844 });
await eashan.waitForTimeout(500);
await eashan.screenshot({ path: `${out}/06c-designs-page-phone.png` });
await pics.getByRole("button", { name: "Back" }).click();
await eashan.waitForTimeout(500);
await eashan.getByRole("button", { name: "Switch design" }).click();
await eashan.waitForTimeout(300);
await eashan.screenshot({ path: `${out}/06d-design-switcher-phone.png` });
await eashan.keyboard.press("Escape");
await eashan.setViewportSize({ width: 1440, height: 900 });
await nav(eashan).getByRole("button", { name: "Home", exact: true }).click();
await eashan.setViewportSize({ width: 390, height: 844 });
await eashan.waitForTimeout(800);
await eashan.getByTestId("design-cycler").last().scrollIntoViewIfNeeded();
await eashan.waitForTimeout(500);
await eashan.screenshot({ path: `${out}/06e-home-phone.png` });
await eashan.setViewportSize({ width: 1440, height: 900 });
await eashan.getByTestId("home-room").first().click();
await openPanel(eashan, "designs");

/* ------------------------------ locked designs ------------------------------ */
// Eashan puts a coffee table in his starter room and locks it
await eashan.getByRole("button", { name: "Add furniture or a product" }).click();
await eashan.getByLabel("Search products and furniture").fill("coffee");
await eashan.getByRole("menuitem", { name: /coffee/i }).first().click();
await eashan.keyboard.press("Escape");
const starterRow = eashan.locator("li").filter({ has: eashan.getByText("Starter", { exact: true }) }).first();
await starterRow.getByTestId("lock-design").click();
await starterRow.getByTestId("design-locked").waitFor();
await eashan.waitForTimeout(2500);
const lockedLr = () => tables.rd_rooms.find((r) => r.data.name === "Living room").data;
const lockedStarter = () => lockedLr().designs.find((d) => d.isBase);
check(lockedStarter().lockedBy === "u-eashan", "Eashan's lock is saved with the room");
const lockedPieces = lockedLr().activeDesignId === lockedStarter().id ? lockedLr().furniture.length : lockedStarter().furniture.length;
check(lockedPieces >= 1, "the locked starter has the coffee table");
await eashan.screenshot({ path: `${out}/08-eashan-locked.png` });

// Neelam opens it: she's told it's locked, can't add, and makes her own copy
await openProfile(neelam);
await neelam.getByRole("button", { name: "Get latest" }).click();
await neelam.waitForTimeout(1500);
await closeProfile(neelam);
await neelam.waitForFunction(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms.find((r) => r.name === "Living room")?.designs.some((d) => d.lockedBy), null, { timeout: 15000 });
await neelam.getByRole("button", { name: "Open Starter room", exact: true }).click();
await neelam.getByTestId("locked-design").waitFor();
check((await neelam.getByTestId("locked-design").innerText()).includes("Eashan locked this design"), "Neelam sees that Eashan locked this design");
check((await neelam.getByRole("button", { name: "Add furniture or a product" }).count()) === 0, "there's no Add button on a design someone else locked");
const nStarterRow = neelam.locator("li").filter({ has: neelam.getByText("Starter", { exact: true }) }).first();
check((await nStarterRow.getByRole("button", { name: "Rename design" }).count()) === 0 && (await nStarterRow.getByTestId("lock-design").count()) === 0, "she can't rename or unlock Eashan's design");
await neelam.screenshot({ path: `${out}/09-neelam-sees-lock.png` });
// on a phone
await neelam.setViewportSize({ width: 390, height: 844 });
await neelam.waitForTimeout(800);
await neelam.screenshot({ path: `${out}/10-phone-locked.png` });
await neelam.getByTestId("copy-locked").click();
await neelam.getByTestId("locked-design").waitFor({ state: "detached" });
await neelam.getByRole("button", { name: "Add furniture or a product" }).waitFor();
check(true, "after Make my copy, Neelam is on her own copy and can add things");
await neelam.screenshot({ path: `${out}/11-phone-own-copy.png` });
await openProfile(neelam);
await neelam.screenshot({ path: `${out}/12-phone-profile.png` });
await closeProfile(neelam);
await neelam.setViewportSize({ width: 1440, height: 900 });
await neelam.waitForTimeout(2500);
const copyDesign = lockedLr().designs.find((d) => d.name.endsWith("copy") && d.createdBy === "u-neelam" && !d.lockedBy && d.furniture.length >= 1);
check(!!copyDesign, "her copy is saved as hers, unlocked, with Eashan's pieces in it");
check(lockedStarter().lockedBy === "u-eashan", "Eashan's design is still locked by him");

// Both change the Living room without getting the other's latest: neither change is lost
await eashan.getByRole("button", { name: "Add furniture or a product" }).click();
await eashan.getByLabel("Search products and furniture").fill("floor lamp");
await eashan.getByRole("menuitem", { name: /floor lamp/i }).first().click();
await eashan.keyboard.press("Escape");
await eashan.waitForTimeout(3000);
const afterBoth = lockedLr();
check(afterBoth.designs.some((d) => d.id === copyDesign.id), "Eashan's save keeps the design Neelam made meanwhile");
const starterNow = afterBoth.activeDesignId === lockedStarter().id ? afterBoth.furniture : lockedStarter().furniture;
check(starterNow.some((f) => /floor lamp/i.test(f.name)), "and his new floor lamp is saved too");

// Eashan removes Neelam: she keeps her Study, loses the Living room
await openProfile(eashan);
await eashan.getByTestId("household-members").getByRole("button", { name: "Remove" }).click();
await eashan.getByTestId("household-members").getByRole("button", { name: "Remove?" }).click();
await eashan.waitForTimeout(800);
check(members.length === 1, "Eashan removed Neelam from the household");
await openProfile(neelam);
await neelam.getByRole("button", { name: "Get latest" }).click();
await neelam.waitForFunction(() => !JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms.some((r) => r.name === "Living room"), null, { timeout: 15000 });
const left = await neelam.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms.map((r) => r.name));
await neelam.waitForTimeout(1500);
await neelam.screenshot({ path: `${out}/07-neelam-after-removal.png` });
check(left.includes("Study") && !left.includes("Living room"), "after removal Neelam keeps her own room and no longer has Eashan's");
check(tables.rd_rooms.some((r) => r.data.name === "Living room"), "Eashan's room is still in his account");

await browser.close();
if (errors.length) {
  console.log("page errors:\n" + errors.join("\n"));
  process.exit(1);
}
console.log("household e2e passed");
void homeHas;
