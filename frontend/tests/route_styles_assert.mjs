/* A screen is never drawn before its stylesheet is in the document.
 *
 * Each screen's stylesheet is imported by its own route (tests/route_styles_logic.mjs holds
 * the source to that). What the source cannot show is the moment: a route's stylesheet has
 * to be in the document when the screen's root first enters it, on a hard load and when the
 * tab bar swaps one screen for the next inside the same page. A frame of bare HTML between
 * the two is the failure this change could have bought.
 *
 * So the page watches itself. A MutationObserver, installed before the app, sees every
 * screen root the moment it is added (observer callbacks run before the next paint) and
 * records whether a style rule naming that root's class was already loaded.
 *
 *   1. Hard load: every screen's rules are there when its root arrives, and the rules of a
 *      screen the route cannot draw are not in the document at all (the weight removed).
 *   2. The tab bar, one page, from the Tutor to Cards, Patients, the League and Home: the
 *      same, with no document load in between. Every step needs a stylesheet the page has
 *      not loaded yet (the walk starts where the League's is absent, and ends on Home).
 *   3. The Monday ceremony over Home. Home does not carry the League's rules; the ceremony's
 *      chunk brings them when the server holds a result. The result is held back until the
 *      page is seen to have none of them, then let go: the rules are there when the dialog
 *      is added. And if the chunk cannot be fetched, nothing is drawn, nothing breaks and the
 *      result is not sealed.
 *   4. The studio. It left the old shell on 2026-12-17 and is a screen like the others
 *      (styles/studio.css, on its own route). From Home, through the profile menu, inside
 *      one page: Home has none of its rules, and they are there when it is first drawn.
 *      The old shell's own rules (aurora/rail.css) are on no route at all now.
 *
 * Run: node frontend/tests/route_styles_assert.mjs [base] */
import { chromium } from "playwright";
import { student, admin, seededContext } from "./_mocks.mjs";
import { resultFor } from "./_league_fixtures.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
let failed = 0;
const check = (cond, msg) => { if (cond) console.log("PASS:", msg); else { failed += 1; console.error("FAIL:", msg); } };

/* A screen's root class. The consult room opens on its briefing card (.pt-doc); its room
   (.pt) is drawn only once the consult starts, and stands for the stylesheet below. */
const ROOTS = ["hl", "tu", "fc", "wr", "pt", "du", "ci", "sr", "vs", "cd", "ps"];
/* The old shell's rail: drawn on no route, so its rules are in no document. */
const OLD_SHELL = ["aurora-rail"];
const WATCHED = [...ROOTS, "pt-doc", "du-cer", ...OLD_SHELL];

/* Runs in the page, before the app. `window.__styled[cls]` is whether a rule for `.cls` was
   loaded at the instant the first element with that class was added. */
function watch(roots) {
  const ruled = (cls) => {
    const re = new RegExp(`\\.${cls}(?![\\w-])`);
    const scan = (rules) => {
      for (const r of rules) {
        if (r.selectorText ? re.test(r.selectorText) : r.cssRules && scan(r.cssRules)) return true;
      }
      return false;
    };
    return [...document.styleSheets].some((s) => { try { return scan(s.cssRules); } catch { return false; } });
  };
  window.__ruled = ruled;
  window.__styled = {};
  const look = (el) => {
    if (el.nodeType !== 1) return;
    for (const cls of roots) {
      if (cls in window.__styled) continue;
      if (el.classList.contains(cls) || el.querySelector(`.${cls}`)) window.__styled[cls] = ruled(cls);
    }
  };
  new MutationObserver((ms) => { for (const m of ms) m.addedNodes.forEach(look); })
    .observe(document, { childList: true, subtree: true });
}

const b = await chromium.launch();
async function open(user, { checkedIn = true } = {}) {
  const ctx = await seededContext(b, base, user, { width: 390, height: 844 }, { hasTouch: true, isMobile: true, reducedMotion: "reduce" });
  if (!checkedIn) await ctx.addInitScript(() => localStorage.removeItem("eyebot_checkin_date"));
  await ctx.addInitScript(watch, WATCHED);
  return { ctx, page: await ctx.newPage() };
}
const styledAt = (page, cls) => page.evaluate((c) => window.__styled[c], cls);
const hasRules = (page, cls) => page.evaluate((c) => window.__ruled(c), cls);

/* ── 1 · hard loads ── */
const LOADS = [
  { route: "/homepage", user: student, draws: ["hl"], never: ["tu", "fc", "wr", "pt", "du", "ci", "sr", "vs", "cd", "ps"] },
  { route: "/chat", user: student, draws: ["tu"], never: ["hl", "fc", "wr", "pt", "du", "ci", "sr", "vs", "cd", "ps"] },
  { route: "/flashcards", user: student, draws: ["fc"], never: ["hl", "tu", "wr", "pt", "du", "ci", "sr", "vs", "cd", "ps"] },
  { route: "/cases", user: student, draws: ["wr"], never: ["hl", "tu", "fc", "du", "ci", "sr", "vs", "cd", "ps"] },
  { route: "/cases/C001/talk", user: student, draws: ["pt-doc"], never: ["hl", "tu", "fc", "wr", "du", "ci", "sr", "vs", "cd", "ps"] },
  { route: "/leaderboard", user: student, draws: ["du"], never: ["hl", "tu", "fc", "wr", "pt", "ci", "sr", "vs", "cd", "ps"] },
  { route: "/vision", user: student, draws: ["vs"], never: ["hl", "tu", "fc", "wr", "pt", "du", "ci", "sr", "cd", "ps"] },
  { route: "/cases/day", user: student, draws: ["cd"], never: ["hl", "tu", "fc", "wr", "du", "ci", "sr", "vs", "ps"] },
  { route: "/checkin", user: student, checkedIn: false, draws: ["ci"], never: ["hl", "tu", "fc", "wr", "pt", "du", "sr", "vs", "cd", "ps"] },
  { route: "/admin", user: admin, draws: ["sr"], never: ["hl", "tu", "fc", "wr", "pt", "du", "ci", "vs", "cd", "ps"] },
  { route: "/studio", user: student, draws: ["ps"], never: ROOTS.filter((c) => c !== "ps") },
];
for (const l of LOADS) {
  const { ctx, page } = await open(l.user, { checkedIn: l.checkedIn });
  await page.goto(base + l.route, { waitUntil: "domcontentloaded", timeout: 120_000 });
  for (const cls of l.draws) {
    await page.waitForSelector(`.${cls}`, { state: "attached", timeout: 30_000 }).catch(() => {});
    check(await styledAt(page, cls) === true, `${l.route}: the rules for .${cls} were loaded when it was first drawn`);
  }
  const extra = [];
  for (const cls of [...l.never, ...OLD_SHELL]) if (await hasRules(page, cls)) extra.push(`.${cls}`);
  check(extra.length === 0, `${l.route}: no other screen's rules are in the document${extra.length ? ` (found ${extra.join(", ")})` : ""}`);
  await ctx.close();
}

/* ── 2 · the tab bar, inside one page ── */
{
  const { ctx, page } = await open(student);
  await page.goto(base + "/chat", { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector(".tu", { state: "attached", timeout: 30_000 });
  await page.evaluate(() => { window.__samePage = true; });
  const WALK = [["flashcards", "fc"], ["cases", "wr"], ["leaderboard", "du"], ["homepage", "hl"]];
  for (const [tab, cls] of WALK) {
    check(!(await hasRules(page, cls)), `before the tab to /${tab}, the page has no rules for .${cls} (so the step can fail)`);
    await page.locator(`[data-testid="tab-${tab}"]`).click();
    await page.waitForSelector(`.${cls}`, { state: "attached", timeout: 30_000 }).catch(() => {});
    await page.waitForURL(`**/${tab}`, { timeout: 10_000 }).catch(() => {});
    check(await styledAt(page, cls) === true, `tab bar to /${tab}: the rules for .${cls} were loaded when it was first drawn`);
  }
  check(await page.evaluate(() => window.__samePage === true), "the whole walk was one page: no document load between screens");
  await ctx.close();
}

/* ── 3 · the Monday ceremony over Home ── */
const J = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const SHOWN = '[data-testid="league-result"], [data-testid="league-replay"]';
async function homeWithResult() {
  const { ctx, page } = await open(student);
  const s = { asked: null, letGo: null, seen: 0, errors: [] };
  s.asked = new Promise((got) => { s.got = got; });
  await ctx.route("**/api/league/result", async (r) => {
    s.got();
    await new Promise((res) => { s.letGo = res; });
    try { await r.fulfill(J(resultFor("held"))); } catch { /* the page has gone */ }
  });
  await ctx.route("**/api/league/result/seen", (r) => { s.seen += 1; return r.fulfill(J({ ok: true })); });
  page.on("pageerror", (e) => s.errors.push(String(e).slice(0, 200)));
  await page.goto(base + "/homepage", { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector(".hl", { state: "attached", timeout: 30_000 });
  await Promise.race([s.asked, new Promise((res) => setTimeout(res, 30_000))]);
  return { ctx, page, s };
}
{
  const { ctx, page, s } = await homeWithResult();
  check(!!s.letGo, "Home asks the server for last week's result");
  check(!(await hasRules(page, "du")) && !(await hasRules(page, "du-cer")),
    "before the result arrives, Home has no rules for the League or its ceremony (so the step can fail)");
  s.letGo?.();
  await page.waitForSelector(SHOWN, { state: "attached", timeout: 30_000 }).catch(() => {});
  check(await styledAt(page, "du-cer") === true, "the ceremony over Home: the rules for .du-cer were loaded when the dialog was first drawn");
  check(await page.evaluate(() => { const d = document.querySelector("dialog.du-cer"); return !!d && d.open && getComputedStyle(d).position === "fixed"; }),
    "the ceremony over Home is open and laid out by its own rules");
  check(s.errors.length === 0, `the ceremony over Home raises no page error${s.errors.length ? ` (${s.errors.join(" | ")})` : ""}`);
  await ctx.close();
}
{
  const { ctx, page, s } = await homeWithResult();
  // Everything Home needs is loaded by now; what is fetched from here on is the ceremony.
  await ctx.route("**/_next/static/**", (r) => r.abort());
  s.letGo?.();
  await page.waitForTimeout(3000);
  check(await page.locator(SHOWN).count() === 0, "a ceremony that cannot be fetched is not drawn");
  check(s.seen === 0, "and the result is not sealed: it is still the server's to show next time");
  check(await page.locator(".hl").count() === 1 && s.errors.length === 0,
    `and Home stands, with no page error${s.errors.length ? ` (${s.errors.join(" | ")})` : ""}`);
  await ctx.close();
}

/* ── 4 · the studio, from Home ── */
{
  const ctx = await seededContext(b, base, student, { width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  await ctx.addInitScript(watch, WATCHED);
  const page = await ctx.newPage();
  await page.goto(base + "/homepage", { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector(".hl", { state: "attached", timeout: 30_000 });
  await page.evaluate(() => { window.__samePage = true; });
  check(!(await hasRules(page, "ps")), "before the studio, Home has no rules for the studio (so the step can fail)");
  await page.locator('[data-testid="hud-profile"]').click();
  await page.locator('[data-testid="menu-eyecon"]').click();
  await page.waitForSelector("main.ps .ps-slot[data-ref]", { state: "attached", timeout: 30_000 }).catch(() => {});
  check(await styledAt(page, "ps") === true, "Home to the studio: the rules for .ps were loaded when it was first drawn");
  check(await page.evaluate(() => window.__samePage === true), "Home to the studio was one page: no document load");
  check(await page.evaluate(() => getComputedStyle(document.querySelector("main.ps")).overflow) === "clip", "the studio is laid out by its own rules (.ps clips its stage; nothing else it carries does)");
  check(!(await hasRules(page, "aurora-rail")), "and the old shell's rules are still nowhere in the document");
  await ctx.close();
}

await b.close();
if (failed) { console.error(`\n${failed} route-style check(s) failed`); process.exit(1); }
console.log("\nroute styles: every screen's rules are loaded before it is drawn, and only its own");
