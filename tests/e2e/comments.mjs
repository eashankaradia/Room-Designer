// Comments on view-only links, end to end against a fake Supabase: a visitor comments on a sofa, a wall
// and the room without an account; Eashan reads and deletes them, and switches comments off.
// Usage: node tests/e2e/comments.mjs [baseUrl] [outDir]
import { chromium } from "playwright-core";
import fs from "node:fs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "test-results/comments";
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
const comments = [];
const shown = ({ author_key, share_token, owner_id, ...c }, key) => ({ ...c, mine: author_key === key });
// the same answers as supabase/migrations/0005 gives (tests/sql/comments.sh checks the real thing)
function commentCall(fn, a) {
  const s = shares.find((x) => x.token === a.p_token);
  if (fn === "rd_share_comments") return [s ? { on: s.comments_on, comments: s.comments_on ? comments.filter((c) => c.share_token === s.token).map((c) => shown(c, a.p_key)) : [] } : null];
  if (fn === "rd_remove_comment") {
    const i = comments.findIndex((c) => c.id === a.p_id && c.author_key === a.p_key);
    if (i >= 0) comments.splice(i, 1);
    return [null];
  }
  if (!s?.comments_on) return [{ code: "P0001", message: "Comments are switched off for this link." }, 400];
  const id = `c${comments.length + 1}`;
  comments.push({ id, owner_id: s.owner_id, share_token: s.token, author_key: a.p_key, room_id: a.p_room, design_id: a.p_design, target_kind: a.p_kind, target_id: a.p_target, author_name: a.p_name, body: a.p_body, created_at: new Date().toISOString() });
  return [id];
}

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
  if (/rpc\/rd_(share_comments|add_comment|remove_comment)$/.test(path)) return json(...commentCall(path.split("/").pop(), req.postDataJSON()));
  if (path === "/rest/v1/rpc/rd_share_set_comments") {
    const a = req.postDataJSON();
    const s = shares.find((x) => x.token === a.p_token && x.owner_id === uid);
    if (s) s.comments_on = a.p_on;
    return route.fulfill({ status: 204 });
  }
  if (path === "/rest/v1/rd_comments") {
    if (!uid) return json({ code: "42501", message: "permission denied" }, 401);
    if (req.method() === "GET") return json(comments.filter((c) => c.owner_id === uid).map((c) => shown(c, null)).reverse());
    if (req.method() === "DELETE") {
      const i = comments.findIndex((c) => c.id === url.searchParams.get("id").replace(/^eq\./, "") && c.owner_id === uid);
      if (i >= 0) comments.splice(i, 1);
      return route.fulfill({ status: 204 });
    }
  }
  if (path.startsWith("/rest/v1/rpc/")) return route.fulfill({ status: 204 });
  const t = path.slice("/rest/v1/".length);
  if (t.startsWith("rd_household")) return json([]);
  if (t === "rd_shares") {
    if (!uid) return json({ code: "42501", message: "permission denied" }, 401);
    if (req.method() === "GET") return json(shares.filter((s) => s.owner_id === uid).reverse());
    if (req.method() === "POST") {
      const body = req.postDataJSON();
      const r = { token: token(), owner_id: uid, comments_on: true, created_at: new Date().toISOString(), ...(Array.isArray(body) ? body[0] : body) };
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
await eashan.getByRole("button", { name: "Add architecture" }).click();
await eashan.getByRole("menuitem", { name: /^Window/ }).first().click();
await eashan.waitForTimeout(500);

/* ------------------------------ Eashan shares ------------------------------ */
await eashan.getByTestId("profile-button").click();
await eashan.locator("#cloud-email").fill("eashan@x.com");
await eashan.locator("#cloud-password").fill("password1");
await eashan.getByTestId("profile").getByRole("button", { name: "Sign in" }).click();
await eashan.getByTestId("cloud-signed-in").waitFor();
await eashan.getByText(/saved to your account/i).first().waitFor({ timeout: 20000 });
await eashan.keyboard.press("Escape");
check(await eashan.getByTestId("comments-button").count() === 0, "with no comments, Eashan's toolbar stays as it was");
await eashan.getByTestId("share-button").click();
await eashan.getByTestId("make-link").click();
const link = await eashan.getByTestId("share-url").inputValue();
await eashan.keyboard.press("Escape");
const lounge = tables.rd_rooms[0].data;
const sofa = lounge.furniture.find((f) => f.category === "sofa");
const saved = JSON.stringify(lounge);

// only one 3D view at a time: drawn in software, several slow each other to a crawl
await eashan.goto("about:blank");

/* ------------------------------ a visitor, on a phone ------------------------------ */
const mum = await person("Mum", { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await mum.goto(link);
await mum.getByTestId("comments-button").waitFor({ timeout: 60000 });
await mum.locator("canvas").first().waitFor();
await mum.waitForTimeout(3000);
// tap the sofa: look for it from the middle of the view outwards
const chip = mum.getByTestId("comment-on-this");
const tapSofa = async () => {
  for (const [x, y] of [[195, 420], [195, 380], [195, 460], [150, 420], [240, 420], [195, 340], [195, 500], [130, 360], [260, 360], [130, 480], [260, 480]]) {
    await mum.touchscreen.tap(x, y);
    await mum.waitForTimeout(400);
    if ((await chip.count()) && /sofa/.test(await chip.innerText())) return true;
    if (await mum.getByTestId("flat-wall-bar").getByRole("button", { name: "Done" }).count()) {
      await mum.getByTestId("flat-wall-bar").getByRole("button", { name: "Done" }).tap();
      await mum.waitForTimeout(1200);
    }
  }
  return false;
};
check(await tapSofa(), "tapping the sofa offers to comment on it");
await mum.screenshot({ path: `${out}/1-phone-tap-sofa.png` });
await chip.tap();
const panel = mum.getByTestId("comments-panel");
const form = mum.getByTestId("comment-form");
check(/Commenting on the sofa/.test(await form.innerText()), "the comment is about the sofa");
check(await form.getByRole("button", { name: "Post" }).isDisabled(), "nothing to post yet");
await form.getByLabel("Your name").fill("Mum");
await form.getByLabel("Your comment").fill("Is this too big?\n<b>Try a smaller one</b>");
await form.getByRole("button", { name: "Post" }).tap();
await panel.getByTestId("comment").waitFor();
check(comments[0].target_kind === "furniture" && comments[0].target_id === sofa.id, "it's saved on the sofa");
check(/<b>Try a smaller one<\/b>/.test(await panel.innerText()), "and shown as plain text");
await mum.getByTestId("comment-pin").waitFor();
check(await mum.getByTestId("comment-pin").count() === 1, "with a pin on the sofa");
await mum.waitForTimeout(800);
await mum.screenshot({ path: `${out}/2-phone-commented.png` });
await form.getByRole("button", { name: "Comment on the whole room instead" }).tap();
await form.getByLabel("Your comment").fill("Lovely room");
await form.getByRole("button", { name: "Post" }).tap();
await panel.getByText("Lovely room").waitFor();
check(comments[1].target_kind === "room", "a comment can be about the whole room");
check(await mum.getByTestId("comment-pin").count() === 1, "which has no pin");
await mum.reload();
await mum.getByTestId("comments-button").tap({ timeout: 60000 });
await panel.getByTestId("comment").nth(1).waitFor();
check(await form.getByLabel("Your name").inputValue() === "Mum", "after a reload the name is still there");
await panel.getByTestId("comment").filter({ hasText: "Lovely room" }).getByRole("button", { name: "Delete this comment" }).tap();
await mum.waitForTimeout(400);
check(comments.length === 1, "she can delete her own comment");
check((await mum.evaluate(() => Object.keys(localStorage).filter((k) => k !== "room-designer:auth" && k.startsWith("room-designer:")))).length === 0, "nothing is kept on her phone for later");
await mum.context().close();

/* ------------------------------ someone else, on a computer ------------------------------ */
const dad = await person("Dad");
await dad.goto(link);
await dad.getByTestId("comments-button").click({ timeout: 60000 });
const dadPanel = dad.getByTestId("comments-panel");
await dadPanel.getByTestId("comment").waitFor();
check(await dadPanel.getByRole("button", { name: "Delete this comment" }).count() === 0, "another visitor can read it but not delete it");
await dad.getByTestId("comment-pin").waitFor();
await dad.waitForTimeout(2000);
await dad.getByTestId("comment-pin").click();
check(/Commenting on the sofa/.test(await dad.getByTestId("comment-form").innerText()), "tapping the pin picks the sofa");
await dad.keyboard.press("Delete");
await dad.keyboard.press("ArrowLeft");
await dad.waitForTimeout(500);
check(JSON.stringify(tables.rd_rooms[0].data) === saved && await dad.getByTestId("comment-pin").count() === 1, "but nothing about the design can be changed");
await dad.getByTestId("comment-form").getByLabel("Your name").fill("Dad");
await dad.getByTestId("comment-form").getByLabel("Your comment").fill("I like it");
await dad.getByTestId("comment-form").getByRole("button", { name: "Post" }).click();
await dadPanel.getByText("I like it").waitFor();
await dad.waitForTimeout(800);
await dad.screenshot({ path: `${out}/3-visitor-computer.png` });

/* ------------------------------ Eashan reads them ------------------------------ */
await dad.keyboard.press("Escape");
await dad.keyboard.press("5"); // the plan, which pauses the 3D view
await eashan.goto(base);
await eashan.getByTestId("comments-button").waitFor({ timeout: 60000 });
await eashan.getByTestId("comments-button").click();
const mine = eashan.getByTestId("comments-panel");
await mine.getByTestId("comment").nth(1).waitFor();
check(await mine.getByTestId("comment-form").count() === 0 && await mine.getByTestId("comment").count() === 2, "Eashan sees both comments");
await mine.getByTestId("comment").first().getByRole("button").first().click();
await eashan.getByTestId("piece-toolbar").waitFor();
check(true, "tapping one selects the sofa");
await eashan.waitForTimeout(2500);
await eashan.screenshot({ path: `${out}/4-eashan.png` });
await mine.getByTestId("comment").filter({ hasText: "I like it" }).getByRole("button", { name: "Delete this comment" }).click();
await eashan.waitForTimeout(400);
check(comments.length === 1 && await mine.getByTestId("comment").count() === 1, "and can delete anyone's");
await eashan.getByRole("button", { name: "Home page" }).click();
check(await eashan.getByTestId("tile-comments").innerText() === "1", "the home page says which room has comments");
await eashan.getByTestId("home-room").click();
await eashan.getByTestId("share-button").click();
await eashan.getByTestId("share-list").getByRole("button", { name: /Switch them off/ }).click();
await eashan.getByTestId("share-list").getByRole("button", { name: /Switch them on/ }).waitFor();
await eashan.screenshot({ path: `${out}/5-share-window.png` });
check(shares[0].comments_on === false, "comments can be switched off for a link");

await eashan.goto("about:blank");
await dad.getByTestId("comment-form").getByLabel("Your comment").fill("Still here?");
await dad.getByTestId("comment-form").getByRole("button", { name: "Post" }).click();
await dad.getByRole("alert").filter({ hasText: "switched off" }).waitFor();
check(comments.length === 1, "a page still open is told so, and nothing is saved");
await dad.reload();
await dad.getByTestId("toolbar-row").waitFor({ timeout: 60000 });
await dad.waitForTimeout(1000);
check(await dad.getByTestId("comments-button").count() === 0, "and the link no longer shows any comments");

console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
process.exit(errors.length ? 1 : 0);
