/* The front door and the session, on the built app: signing in, a forgotten password, the first
 * login, signing out (working, slow and failing), a session check that fails, going offline, a new
 * day in an app left open, and what stays on the computer afterwards.
 *
 * The rule under most of it: only the server can say who is signed in, so only its answer signs
 * anyone in or out. A server that is slow, down or out of reach has not answered.
 *
 * Run: node frontend/tests/auth_assert.mjs [base] */
import { chromium } from "playwright";
import { J, admin, mockApis, seededContext, sgtToday, student } from "./_mocks.mjs";
import { activeSteps } from "../src/aurora/tour/tourSteps.ts";

const base = process.argv[2] ?? "http://127.0.0.1:3100";
const host = new URL(base).hostname;
const b = await chromium.launch();
const fails = [];
const check = (cond, msg, got) => {
  if (cond) return console.log("PASS:", msg);
  fails.push(msg);
  console.error(`FAIL: ${msg}${got === undefined ? "" : ` (got ${typeof got === "string" ? got : JSON.stringify(got)})`}`);
};
const at = (p) => new URL(p.url()).pathname;
/** Wait for a condition the page should reach; the check that follows says whether it did. */
const until = (p, fn, arg, timeout = 8000) => p.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);
const arrive = (p, path, timeout = 10_000) => p.waitForURL((u) => u.pathname === path, { timeout }).then(() => true, () => false);
const tid = (id) => `[data-testid="${id}"]`;
const PHONE = { width: 390, height: 844 };
const TOKEN = { name: "eyebot_token", value: "pw-harness", domain: host, path: "/" };
const cleared = { ...J({ ok: true }), headers: { "set-cookie": "eyebot_token=; Path=/; Max-Age=0" } };

/** Someone with no session at all: no cookie, nothing saved, and the server says so. */
async function stranger(viewport) {
  const ctx = await seededContext(b, base, null, viewport);
  await ctx.route("**/api/auth/me", (r) => r.fulfill(J({ detail: "Not authenticated" }, 401)));
  return ctx;
}
/** What this browser holds for the person signed in. */
const kept = (p) => p.evaluate(() => ({
  identity: !!localStorage.getItem("eyebot_user_v1"),
  consult: sessionStorage.getItem("eyebot_station_v1_C001"),
  tour: localStorage.getItem("eyebot_tour_seen"),
}));
const holdsAll = (k) => k.identity && k.consult === "mid-consult" && k.tour === "true";
/** The two jobs that build their own context need this too: whether the browser believes it is
 *  online is the test's to say, never the laptop's. A page finds the signal as it was last left. */
const ownSignal = (ctx) => ctx.addInitScript(() => {
  Object.defineProperty(Navigator.prototype, "onLine", { configurable: true, get: () => localStorage.getItem("test_signal") !== "off" });
  for (const type of ["online", "offline"]) addEventListener(type, (e) => { if (e.isTrusted) e.stopImmediatePropagation(); }, true);
  window.__signal = (on) => { localStorage.setItem("test_signal", on ? "on" : "off"); dispatchEvent(new Event(on ? "online" : "offline")); };
});
const plantConsult = (ctx) => ctx.addInitScript(() => {
  try { if (location.protocol !== "about:") sessionStorage.setItem("eyebot_station_v1_C001", "mid-consult"); } catch { /* about:blank */ }
});

/* 1. The guard at the door. The HTML of a page a visitor may not see is never sent. */
async function door() {
  const ctx = await b.newContext();
  const guarded = ["/homepage", "/chat", "/cases", "/cases/C001/talk", "/flashcards", "/checkin", "/studio", "/leaderboard",
    "/admin", "/admin/students", "/admin/students/S001", "/admin/topics", "/admin/accounts", "/admin/audit"];
  const open = [];
  for (const path of guarded) {
    const res = await ctx.request.get(base + path, { maxRedirects: 0 });
    const to = res.headers().location;
    if (!(res.status() === 307 && to && new URL(to, base).pathname === "/")) open.push(`${path} ${res.status()}`);
  }
  check(open.length === 0, `door: all ${guarded.length} signed-in pages turn a signed-out visitor away`, open.join(", "));
  await ctx.close();
}

/* 2. Signing in. */
async function signIn() {
  const ctx = await stranger();
  const sent = [];
  let reply = J({ detail: "Invalid credentials" }, 401);
  await ctx.route("**/api/auth/login", (r) => { sent.push(r.request().postDataJSON()); return r.fulfill(reply); });
  const p = await ctx.newPage();
  await p.goto(base + "/", { waitUntil: "domcontentloaded" });
  await p.locator("#email").fill("  Student@SNEC.com.sg ");
  await p.locator("#password").fill("wrong-one");
  await p.getByRole("button", { name: "Sign in" }).click();
  const said = await p.getByRole("alert").filter({ hasText: "Incorrect password." }).waitFor({ timeout: 6000 }).then(() => true, () => false);
  check(said && at(p) === "/", "sign-in: a wrong password is refused, in words, and announced");
  reply = J({ detail: "down" }, 503);
  await p.getByRole("button", { name: "Sign in" }).click();
  check(await p.getByRole("alert").filter({ hasText: "Could not reach the service" }).waitFor({ timeout: 6000 }).then(() => true, () => false),
    "sign-in: a server that is down says so, and never blames the password");
  reply = J({ ...student, is_new: false });
  await p.locator("#password").fill("right-one");
  await ctx.addCookies([TOKEN]); // the server sets it with that answer
  await p.getByRole("button", { name: "Sign in" }).click();
  check(await arrive(p, "/checkin"), "sign-in: the right password goes to the check-in", at(p));
  check(sent.at(-1)?.email === "student@snec.com.sg" && sent.at(-1)?.password === "right-one", "sign-in: the email is tidied, the password is sent as typed");
  check(await p.evaluate(() => {
    const all = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
    return !all.includes("right-one") && !all.includes("wrong-one");
  }), "sign-in: no password is kept in the browser");
  await ctx.close();
}

/* 3. A forgotten password. */
async function forgotten() {
  const ctx = await stranger(PHONE);
  const sent = {};
  let reset = J({ detail: "Invalid or expired code." }, 400);
  await ctx.route("**/api/auth/request-reset", (r) => { sent.request = r.request().postDataJSON(); return r.fulfill(J({ ok: true })); });
  await ctx.route("**/api/auth/reset-password", (r) => { sent.reset = r.request().postDataJSON(); return r.fulfill(reset); });
  const p = await ctx.newPage();
  await p.goto(base + "/", { waitUntil: "domcontentloaded" });
  await p.locator("#email").fill("student@snec.com.sg");
  await p.getByRole("button", { name: "Forgot password?" }).click();
  await p.getByText("send a 6-digit code").waitFor({ timeout: 6000 });
  await p.getByRole("button", { name: "Send code" }).click();
  await p.getByPlaceholder("000000").waitFor({ timeout: 6000 });
  check(sent.request?.email === "student@snec.com.sg", "forgotten password: the code goes to the email already typed");
  const says = async (text) => p.getByRole("alert").filter({ hasText: text }).waitFor({ timeout: 6000 }).then(() => true, () => false);
  const go = () => p.getByRole("button", { name: "Reset password" }).click();
  await p.getByPlaceholder("000000").fill("12345x");
  await p.getByPlaceholder("min 8 characters").fill("new-pass-1");
  await p.getByPlaceholder("repeat password").fill("new-pass-2");
  await go();
  check((await says("Enter the 6-digit code.")) && !sent.reset, "forgotten password: a short code is caught before sending");
  await p.getByPlaceholder("000000").fill("123456");
  await go();
  check((await says("Passwords do not match.")) && !sent.reset, "forgotten password: two different passwords are caught before sending");
  await p.getByPlaceholder("repeat password").fill("new-pass-1");
  await go();
  check(await says("Invalid or expired code."), "forgotten password: a wrong code says so");
  check(sent.reset?.otp === "123456" && sent.reset?.new_password === "new-pass-1", "forgotten password: the code is sent as six digits", sent.reset?.otp);
  reset = J({ ok: true });
  await go();
  const done = await p.getByText("Password updated. You can now sign in.").waitFor({ timeout: 6000 }).then(() => true, () => false);
  await p.getByRole("button", { name: "Back to sign in" }).click();
  check(done && await p.locator("#password").waitFor({ timeout: 6000 }).then(() => true, () => false), "forgotten password: a right code ends back at sign-in");
  await ctx.close();
}

/** The password card as a screen reader and a keyboard meet it. */
async function readCard(p, name) {
  const card = p.getByRole("dialog", { name });
  const found = await card.waitFor({ timeout: 8000 }).then(() => true, () => false);
  if (!found) return { found };
  return {
    found,
    focus: await p.evaluate(() => !!document.activeElement?.closest("dialog") && document.activeElement.tagName === "INPUT"),
    labels: await card.getByLabel(/^(New password|Confirm new password|Current password)/).count(),
  };
}

/* 4. The first login: a password to set, then the tour, whose Next button stays on the screen. */
async function firstLogin(v) {
  const tag = `first login ${v.width}x${v.height}`;
  const ctx = await stranger(v);
  let changed = 0;
  let reply = J({ detail: "Choose a different password." }, 400);
  await ctx.route("**/api/auth/login", (r) => r.fulfill(J({ ...student, must_change: true, is_new: true })));
  await ctx.route("**/api/onboard", (r) => r.fulfill(J({ ok: true })));
  await ctx.route("**/api/avatar", (r) => r.fulfill(J({ config: {}, axes: {}, customized: false })));
  await ctx.route("**/api/auth/change-password", (r) => { changed += 1; return r.fulfill(reply); });
  const p = await ctx.newPage();
  await p.goto(base + "/", { waitUntil: "domcontentloaded" });
  await p.locator("#email").fill("student@snec.com.sg");
  await p.locator("#password").fill("temporary-1");
  await p.getByRole("button", { name: "Sign in" }).click();
  await ctx.addCookies([TOKEN]);
  const c = await readCard(p, "Set your password");
  check(c.found, `${tag}: "Set your password" is a named dialog`);
  if (c.found) {
    check(c.focus, `${tag}: it opens with the first field ready to type in`);
    check(c.labels === 2, `${tag}: both fields are named by their labels`, c.labels);
    const strays = [];
    for (let i = 0; i < 9; i++) {
      await p.keyboard.press("Tab");
      const el = await p.evaluate(() => { const a = document.activeElement; return !a || a === document.body || a.closest("dialog") ? "" : a.id || a.textContent.slice(0, 20); });
      if (el) strays.push(el);
    }
    check(strays.length === 0, `${tag}: Tab never reaches the page behind`, strays.join(", "));
    // Counted, not just looked at afterwards: a card that shut and reopened bared the page for 0.2 s.
    await p.evaluate(() => {
      window.__shut = 0;
      const d = document.querySelector("dialog[open]");
      new MutationObserver(() => { if (!d.open) window.__shut += 1; }).observe(d, { attributes: true, attributeFilter: ["open"] });
    });
    for (let i = 0; i < 6; i++) { await p.keyboard.press("Escape"); await p.waitForTimeout(60); }
    const esc = await p.evaluate(() => ({ modal: !!document.querySelector("dialog[open]")?.matches(":modal"), shut: window.__shut }));
    check(esc.modal && esc.shut === 0, `${tag}: Esc can't skip it, even for a moment`, esc);
  }
  const boxes = p.locator(".change-pw-card input");
  await boxes.nth(0).fill("brand-new-1");
  await boxes.nth(1).fill("brand-new-2");
  await p.keyboard.press("Enter");
  check(await p.locator('.change-pw-card [role="alert"]').filter({ hasText: "do not match" }).waitFor({ timeout: 3000 }).then(() => true, () => false),
    `${tag}: a mistake is announced`);
  await boxes.nth(1).fill("brand-new-1");
  await p.keyboard.press("Enter");
  check(await p.locator(".change-pw-card").getByText("Choose a different password.").waitFor({ timeout: 3000 }).then(() => true, () => false) && changed === 1,
    `${tag}: a refusal from the server is shown`);
  const eyes = p.locator(".change-pw-card .login-input-action");
  await eyes.nth(1).click();
  check(await boxes.nth(1).getAttribute("type") === "text", `${tag}: the second eye button shows the second password`);
  reply = J({ ok: true });
  await boxes.nth(1).press("Enter");

  const tour = p.locator(tid("tour"));
  check(await tour.waitFor({ timeout: 20_000 }).then(() => true, () => false), `${tag}: the tour follows the password`, at(p));
  const off = [];
  const walk = activeSteps("student");
  for (const [i, step] of walk.entries()) {
    if (!(await until(p, ([sel, id]) => document.querySelector(sel)?.getAttribute("data-step") === id, [tid("tour"), step.id], 12_000))) { off.push(`${step.id}: never shown`); break; }
    // At rest: the card has stopped moving and, where the step points at something, found it.
    await until(p, ([sel, needsSpot]) => {
      const card = document.querySelector(".tour-card");
      if (!card || (needsSpot && !document.querySelector(".tour-spot"))) return false;
      const r = card.getBoundingClientRect();
      const now = [r.top, r.left, r.height].map(Math.round).join();
      const same = window.__card === now;
      window.__card = now;
      window.__still = same ? (window.__still ?? 0) + 1 : 0;
      return window.__still > 12;
    }, [tid("tour"), !!step.target], 9000);
    const r = await p.evaluate((sel) => {
      window.__still = 0;
      const card = document.querySelector(".tour-card").getBoundingClientRect();
      const n = document.querySelector(sel);
      const q = n.getBoundingClientRect();
      const mid = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      return { top: Math.round(card.top), left: Math.round(card.left), right: Math.round(innerWidth - card.right), bottom: Math.round(innerHeight - q.bottom), hit: !!mid && (mid === n || n.contains(mid)) };
    }, tid("tour-next"));
    if (r.top < 0 || r.left < 0 || r.right < 0 || r.bottom < 0 || !r.hit) off.push(`${step.id}: ${JSON.stringify(r)}`);
    if (process.env.SHOTS && i < 8) await p.screenshot({ path: `${process.env.SHOTS}/tour-${v.width}x${v.height}-${step.id}.png` });
    if (step !== walk.at(-1)) await p.keyboard.press("ArrowRight");
  }
  check(off.length === 0, `${tag}: Next is on the screen at every one of the tour's ${walk.length} steps`, off.join(" | "));
  await ctx.close();
}

/* 5. Changing a password from the account sheet: the same card, and this one can be closed. */
async function changePassword() {
  const ctx = await seededContext(b, base, student, { width: 1280, height: 800 });
  await ctx.route("**/api/auth/change-password", (r) => r.fulfill(J({ ok: true })));
  const p = await ctx.newPage();
  await p.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
  const open = async () => {
    await p.locator(tid("hud-profile")).click();
    await p.locator(tid("menu-password")).click();
  };
  await p.locator(tid("hud-profile")).waitFor({ timeout: 15_000 });
  await open();
  const c = await readCard(p, "Change password");
  check(c.found && c.focus && c.labels === 3, "change password: a named dialog, ready to type in, all three fields named", c);
  await p.keyboard.press("Escape");
  const shut = await until(p, () => !document.querySelector(".change-pw-card"), null, 3000);
  check(shut, "change password: Esc closes it");
  if (!shut) await p.getByRole("button", { name: "Close" }).last().click();
  check(await until(p, (sel) => document.activeElement?.matches(sel), tid("hud-profile"), 3000), "change password: focus goes back to the profile",
    await p.evaluate(() => document.activeElement?.outerHTML.slice(0, 90)));
  await open();
  const boxes = p.locator(".change-pw-card input");
  await boxes.nth(0).fill("old-pass-1");
  await boxes.nth(1).fill("new-pass-1");
  await boxes.nth(2).fill("new-pass-1");
  await p.keyboard.press("Enter");
  check(await until(p, () => !document.querySelector(".change-pw-card"), null, 4000) && at(p) === "/homepage", "change password: saving closes it");
  await ctx.close();
}

/* 6. Signing out: gone only when the server says so. */
async function signOut(who, route, key) {
  const tag = `sign-out (${who.role})`;
  const ctx = await seededContext(b, base, who, PHONE);
  await plantConsult(ctx);
  let answer = (r) => r.fulfill(J({ detail: "down" }, 503));
  let asked = 0;
  await ctx.route("**/api/auth/logout", (r) => { asked += 1; return answer(r); });
  const p = await ctx.newPage();
  await p.goto(base + route, { waitUntil: "domcontentloaded" });
  if (key === "menu-logout") await p.locator(tid("hud-profile")).click({ timeout: 15_000 });
  const out = p.locator(tid(key));
  await out.click({ timeout: 15_000 });
  const warned = await p.getByRole("alert").filter({ hasText: "still signed in" }).waitFor({ timeout: 9000 }).then(() => true, () => false);
  const cookie = async () => (await ctx.cookies(base)).some((c) => c.name === "eyebot_token");
  check(warned && at(p) === route && holdsAll(await kept(p)), `${tag}: when it fails, it says so and stays signed in`, { warned, at: at(p), ...(await kept(p)) });
  check(asked >= 3, `${tag}: it tries again before giving up`, `${asked} tries`);
  if (at(p) !== route) { await ctx.close(); return; }

  let let_go;
  const held = new Promise((r) => { let_go = r; });
  answer = async (r) => { await held; return r.fulfill(cleared); };
  await out.click();
  await p.waitForTimeout(700);
  check(at(p) === route && (await kept(p)).identity && await out.getAttribute("aria-busy") === "true", `${tag}: it waits for the server, and shows it is waiting`);
  let_go();
  check(await arrive(p, "/") && await p.locator("#email").waitFor({ timeout: 6000 }).then(() => true, () => false), `${tag}: once the server answers, sign-in is on screen`, at(p));
  const left = await kept(p);
  check(!left.identity && left.consult === null && left.tour === null && !(await cookie()), `${tag}: nothing of theirs is left`, { ...left, cookie: await cookie() });
  await ctx.close();
}

/* 7. A session check that fails says nothing about the session. */
const FAULTS = {
  "a 503": (r) => r.fulfill(J({ detail: "down" }, 503)),
  "a 429": (r) => r.fulfill(J({ detail: "slow down" }, 429)),
  "a wifi login page": (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<html>Sign in to Guest-WiFi</html>" }),
  "no network": (r) => r.abort("internetdisconnected"),
  "a server that hangs": () => new Promise(() => {}),
};
async function failingCheck(name) {
  const tag = `session check, ${name}`;
  const ctx = await seededContext(b, base, student, PHONE);
  await plantConsult(ctx);
  let asked = 0;
  let well = false;
  await ctx.route("**/api/auth/me", (r) => { asked += 1; return well ? r.fulfill(J(student)) : FAULTS[name](r); });
  const p = await ctx.newPage();
  await p.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
  const home = await p.locator(tid("hud-profile")).waitFor({ timeout: 12_000 }).then(() => true, () => false);
  await p.waitForTimeout(name === "a server that hangs" ? 10_500 : 3500); // past both quick tries
  const k = await kept(p);
  check(home && asked >= 2 && at(p) === "/homepage" && holdsAll(k), `${tag}: they stay signed in, with their consult and their place`, { at: at(p), asked, ...k });
  well = true;
  const before = asked;
  await p.evaluate(() => window.dispatchEvent(new Event("online")));
  if (name !== "a server that hangs") {
    await p.waitForTimeout(800);
    check(asked === before + 1, `${tag}: it asks again when the network is back`, `${asked - before} more`);
    await p.evaluate(() => window.dispatchEvent(new Event("online")));
    await p.waitForTimeout(400);
    check(asked === before + 1 && holdsAll(await kept(p)), `${tag}: once answered, it stops asking`, `${asked - before} more`);
  }
  await ctx.close();
}

/* 8. The two answers that do end a session, and the check that fails with nobody signed in. */
async function realAnswers() {
  for (const status of [401, 403]) {
    const ctx = await seededContext(b, base, student, PHONE);
    await plantConsult(ctx);
    await ctx.route("**/api/auth/me", (r) => r.fulfill(J({ detail: "no" }, status)));
    const p = await ctx.newPage();
    await p.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
    const door = await arrive(p, "/") && await p.locator("#email").waitFor({ timeout: 6000 }).then(() => true, () => false);
    const k = await kept(p);
    check(door && !k.identity && k.consult === null, `session check, a ${status}: signed out, and nothing of theirs is left`, { at: at(p), ...k });
    await ctx.close();
  }
  // Nobody saved here, and a server that can't answer: the form, and it works.
  const ctx = await stranger(PHONE);
  await ctx.route("**/api/auth/me", (r) => r.fulfill(J({ detail: "down" }, 503)));
  await ctx.route("**/api/auth/login", (r) => r.fulfill(J({ ...student, is_new: false })));
  const p = await ctx.newPage();
  await p.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
  const form = await p.locator("#email").waitFor({ timeout: 12_000 }).then(() => true, () => false);
  check(form && at(p) === "/", "session check failing with nobody signed in: sign-in is on screen", at(p));
  await p.locator("#email").fill("student@snec.com.sg");
  await p.locator("#password").fill("right-one");
  await ctx.addCookies([TOKEN]);
  await p.getByRole("button", { name: "Sign in" }).click();
  check(await arrive(p, "/checkin"), "session check failing with nobody signed in: signing in still works", at(p));
  await ctx.close();

  // An identity saved here but no cookie, so the guard sends them to the door, and no answer.
  const lost = await seededContext(b, base, student, PHONE);
  await lost.clearCookies();
  await lost.route("**/api/auth/me", (r) => r.fulfill(J({ detail: "down" }, 503)));
  const q = await lost.newPage();
  await q.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
  check(await q.locator("#email").waitFor({ timeout: 12_000 }).then(() => true, () => false), "session check failing with the cookie gone: the form, never a blank page", at(q));
  await lost.close();
}

/* 9. Offline as the app meets it: the service worker answers for the network with its own 503. The
 * signal is dropped inside the browser, so a laptop with no internet of its own gets the same
 * result. (The page itself still comes from this machine: routing turns the browser's cache off,
 * and with it any copy of the scripts.) */
async function offline() {
  const ctx = await b.newContext({ viewport: PHONE });
  await ownSignal(ctx);
  await ctx.addInitScript(([u, day]) => {
    if (localStorage.getItem("eyebot_tour_seen")) return;
    localStorage.setItem("eyebot_user_v1", JSON.stringify(u));
    localStorage.setItem("eyebot_checkin_date", day);
    localStorage.setItem("eyebot_tour_seen", "true");
    sessionStorage.setItem("eyebot_station_v1_C001", "mid-consult");
  }, [student, sgtToday()]);
  await ctx.addCookies([TOKEN]);
  await mockApis(ctx, student);
  const p = await ctx.newPage();
  await p.goto(base + "/homepage", { waitUntil: "load" });
  await p.locator(tid("hud-profile")).waitFor({ timeout: 15_000 });
  const ready = await until(p, () => !!navigator.serviceWorker?.controller, null, 15_000);
  await ctx.route("**/api/**", (r) => r.abort("internetdisconnected"));
  await p.evaluate(() => window.__signal(false));
  const byWorker = p.waitForResponse((r) => r.url().endsWith("/api/auth/me") && r.status() === 503 && r.fromServiceWorker(), { timeout: 12_000 }).then(() => true, () => false);
  await p.reload({ waitUntil: "domcontentloaded" });
  const home = await p.locator(tid("hud-profile")).waitFor({ timeout: 12_000 }).then(() => true, () => false);
  await p.waitForTimeout(3500);
  const k = await kept(p);
  check(ready && await byWorker, "offline: the service worker is the one answering");
  check(home && at(p) === "/homepage" && holdsAll(k), "offline: reopening the app keeps them signed in, with their consult", { home, at: at(p), ...k });
  await ctx.unroute("**/api/**");
  await mockApis(ctx, student);
  const asked = p.waitForResponse((r) => r.url().endsWith("/api/auth/me") && r.ok(), { timeout: 6000 }).then(() => true, () => false);
  await p.evaluate(() => window.__signal(true));
  check(await asked, "offline: the session is checked again the moment the signal is back");
  await p.waitForTimeout(800);
  check(at(p) === "/homepage" && holdsAll(await kept(p)), "offline: coming back changes nothing", at(p));
  await ctx.close();
}

/* 10. Other people's records never reach the disk, and copies an older build left there go. */
const readDisk = (p) => p.evaluate(() => new Promise((done) => {
  const open = indexedDB.open("eyebot", 1);
  open.onerror = () => done(null);
  open.onsuccess = () => {
    const db = open.result;
    if (!db.objectStoreNames.contains("qcache")) { db.close(); return done(null); }
    const get = db.transaction("qcache").objectStore("qcache").get("EYEBOT_QUERY_CACHE");
    get.onsuccess = () => { db.close(); done(get.result ?? null); };
  };
}));
async function staffDisk() {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ownSignal(ctx);
  await ctx.addInitScript(([u, day]) => {
    if (navigator.serviceWorker) navigator.serviceWorker.register = () => Promise.resolve({ scope: "/" });
    localStorage.setItem("eyebot_user_v1", JSON.stringify(u));
    localStorage.setItem("eyebot_checkin_date", day);
    localStorage.setItem("eyebot_tour_seen", "true");
  }, [admin, sgtToday()]);
  await ctx.addCookies([TOKEN]);
  await mockApis(ctx, admin);
  return { ctx, p: await ctx.newPage() };
}
async function oldDisk() {
  const { ctx, p } = await staffDisk();
  // A page of this origin that runs none of the app, to leave the older build's copy behind.
  await ctx.route("**/__blank", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<title>blank</title>" }));
  await p.goto(base + "/__blank");
  await p.evaluate(() => new Promise((done, no) => {
    const open = indexedDB.open("eyebot", 1);
    open.onupgradeneeded = () => { open.result.createObjectStore("qcache"); open.result.createObjectStore("syncQueue", { autoIncrement: true }); };
    open.onerror = no;
    open.onsuccess = () => {
      const tx = open.result.transaction("qcache", "readwrite");
      const old = { state: { data: { students: [{ student_id: "S777", full_name: "Left Behind" }] }, status: "success", dataUpdatedAt: Date.now() },
        queryKey: ["admin", "roster"], queryHash: '["admin","roster"]' };
      tx.objectStore("qcache").put(JSON.stringify({ buster: "11", timestamp: Date.now(), clientState: { mutations: [], queries: [old] } }), "EYEBOT_QUERY_CACHE");
      tx.oncomplete = () => { open.result.close(); done(); };
    };
  }));
  await p.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
  await p.locator(tid("hud-profile")).waitFor({ timeout: 15_000 });
  await p.waitForTimeout(2500); // the cache is written at most once a second
  check(!(await readDisk(p))?.includes("Left Behind"), "disk: records an older version left on the computer are removed");
  await ctx.close();
}
async function disk() {
  const { ctx, p } = await staffDisk();
  const seen = [];
  for (const path of ["/admin", "/admin/students", "/admin/students/S001", "/admin/topics", "/admin/accounts", "/admin/audit"]) {
    await p.goto(base + path, { waitUntil: "domcontentloaded" });
    await p.locator(tid("sr-signout")).waitFor({ timeout: 15_000 });
    await p.waitForTimeout(2200);
    const held = await readDisk(p);
    const keys = held ? JSON.parse(held).clientState.queries.map((q) => q.queryKey[0]) : [];
    if (keys.includes("admin") || held?.includes("student@snec.com.sg")) seen.push(path);
  }
  check(seen.length === 0, "disk: no staff page writes a student's record to the computer", seen.join(", "));
  await p.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(2500);
  const own = await readDisk(p);
  check(!!own && JSON.parse(own).clientState.queries.some((q) => q.queryKey[0] === "progress"), "disk: their own progress is still kept for a slow connection");
  await ctx.close();
}

/* 11. A new day in an app left open, counted in Singapore whatever the device's clock says. */
async function dayPage({ now, doneOn, route = "/homepage", timezoneId = "Asia/Singapore", seed }) {
  const ctx = await seededContext(b, base, student, PHONE, { timezoneId, reducedMotion: "reduce" });
  await ctx.addInitScript(([day, s]) => {
    localStorage.setItem("eyebot_checkin_date", day);
    if (s) sessionStorage.setItem("eyebot_session", JSON.stringify(s));
  }, [doneOn, seed]);
  await ctx.clock.install({ time: new Date(now) });
  const p = await ctx.newPage();
  await p.goto(base + route, { waitUntil: "domcontentloaded" });
  return { ctx, p };
}
async function newDay() {
  const late = "2026-12-28T23:50:00+08:00";
  {
    const { ctx, p } = await dayPage({ now: late, doneOn: "2026-12-28" });
    const home = await p.locator(tid("hud-profile")).waitFor({ timeout: 15_000 }).then(() => true, () => false);
    check(home && at(p) === "/homepage", "new day: checked in today, so Home opens", at(p));
    const pill = p.locator(tid("streak-checkin"));
    const size = await pill.boundingBox({ timeout: 6000 }).catch(() => null);
    check(size && size.height >= 44 && await pill.getAttribute("href") === "/checkin", "new day: the streak's clock is a 44px link to the check-in", size);
    await p.clock.fastForward("08:00:00");
    check(await arrive(p, "/checkin"), "new day: left open overnight, the app offers the new day's check-in", at(p));
    await ctx.close();
  }
  {
    // 9 in the morning in Singapore is still the day before on this device.
    const { ctx, p } = await dayPage({ now: "2026-12-28T09:00:00+08:00", doneOn: "2026-12-28", timezoneId: "America/New_York" });
    await p.locator(`${tid("hud-profile")}, ${tid("checkin")}`).first().waitFor({ timeout: 15_000 }).catch(() => {});
    await p.waitForTimeout(1200);
    check(at(p) === "/homepage", "new day: today is Singapore's day, not the device's", at(p));
    await ctx.close();
  }
  {
    const { ctx, p } = await dayPage({ now: late, doneOn: "2026-12-28", route: "/flashcards",
      seed: { cards: [{ front: "Normal IOP range?", back: "10–21 mmHg.", topic_tag: "iop_nct" }] } });
    const live = await p.locator(tid("flash-round")).waitFor({ timeout: 15_000 }).then(() => true, () => false);
    await p.clock.fastForward("00:30:00");
    await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await p.waitForTimeout(1500);
    check(live && at(p) === "/flashcards" && await p.locator(tid("flash-round")).isVisible(), "new day: a round in progress is never interrupted", at(p));
    await p.locator(tid("streak-checkin")).click({ timeout: 6000 }).catch(() => {});
    const asks = await p.locator(tid("flash-leave-overlay")).waitFor({ timeout: 6000 }).then(() => true, () => false);
    check(asks && at(p) === "/flashcards", "new day: leaving a round by the streak's clock asks first, like every other way out", at(p));
    await ctx.close();
  }
}

const jobs = {
  door, "sign-in": signIn, forgotten,
  ...Object.fromEntries([PHONE, { width: 360, height: 740 }, { width: 390, height: 664 }, { width: 1280, height: 800 }]
    .map((v) => [`first login ${v.width}x${v.height}`, () => firstLogin(v)])),
  "change password": changePassword,
  "sign-out student": () => signOut(student, "/homepage", "menu-logout"),
  "sign-out staff": () => signOut(admin, "/admin", "sr-signout"),
  ...Object.fromEntries(Object.keys(FAULTS).map((n) => [`check ${n}`, () => failingCheck(n)])),
  "real answers": realAnswers, offline, "disk, old copies": oldDisk, disk, "new day": newDay,
};
// Three at a time: most of this is waiting, and each job has its own browser context.
const queue = Object.entries(jobs).filter(([n]) => !process.env.ONLY || n.includes(process.env.ONLY));
const worker = async () => {
  for (let job = queue.shift(); job; job = queue.shift()) {
    try { await job[1](); }
    catch (e) { check(false, `${job[0]}: ran to the end`, String(e?.message ?? e).split("\n")[0]); }
  }
};
await Promise.all([worker(), worker(), worker()]);
await b.close();
if (fails.length) {
  console.error(`\nauth_assert: ${fails.length} failed`);
  process.exit(1);
}
console.log("\nauth_assert: all passed");
