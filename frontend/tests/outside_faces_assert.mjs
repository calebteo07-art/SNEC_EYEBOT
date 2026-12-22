/* What stands outside a screen is drawn in that screen's own face.
 *
 * Three things are drawn outside every screen's root, so they inherit the body's font: the
 * offline banner (app/providers.tsx), the first-run tour (a portal to <body>) and the
 * command palette (a sibling of the game shell). The body's font is Inter, the old shell's
 * face. A redesigned screen (the game shell .gm, the check-in .ci, the staff room .sr) has
 * loaded Atkinson Hyperlegible Next and never Inter, so each of the three used to fetch
 * Inter (48 kB) the first time it showed there, and the palette's key hints fetched
 * JetBrains Mono as well. For the banner that fetch cannot succeed: it shows when there is
 * no network, so on a device that had never cached Inter it was drawn in whatever the
 * system had.
 *
 * The banner and the palette ask the route (craftedFace, components/game/screens.ts) and
 * write .ct-face (styles/craft.css); the tour's card names the face itself, since every
 * stop is on a redesigned screen (tests/tour_engine_test.mjs).
 *
 * So this goes offline and looks at which font file the glyphs came from (CDP's platform
 * fonts), not at the computed font-family, which names a family whether or not it loaded.
 *
 *   1. Offline on Home, the check-in and the staff room: the banner's words come from the
 *      Atkinson file, and the page never asks for Inter.
 *   2. The app opened while already offline (the browser says so from the first script;
 *      the files still arrive, as they would from a cache): the banner is up before the
 *      screen's root has mounted, it is in the Atkinson family from the frame it is added,
 *      and the page never asks for Inter.
 *   3. The first step of the tour on Home: its name, title, body, button and the line for
 *      screen readers, the same.
 *   4. The command palette on Home: the field, the rows, and the key hints in Atkinson
 *      Mono; the page asks for neither Inter nor JetBrains Mono.
 *   5. The two screens still in the old faces keep them. Offline on the sign-in and on the
 *      studio the banner is in Inter, which those screens have loaded (Atkinson they have
 *      not, so there it would be the one that cannot be fetched), and the studio's
 *      palette is in Inter and JetBrains Mono. Neither asks for an Atkinson file.
 *
 * Every "never asks for" is only worth something if the pattern can match: the sign-in is
 * seen fetching a file the Inter pattern matches, the studio's palette one the JetBrains
 * pattern matches, and Home one the Atkinson pattern matches.
 *
 * Not held here: the tour's later stops (only the first card is read), and a tour card
 * left up over the sign-in when a session ends mid-tour.
 *
 * Run: node frontend/tests/outside_faces_assert.mjs [base] */
import { chromium } from "playwright";
import { student, admin, seededContext, J } from "./_mocks.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
let failed = 0;
const check = (cond, msg) => { if (cond) console.log("PASS:", msg); else { failed += 1; console.error("FAIL:", msg); } };

const INTER = /\/inter_[^/]*\.woff2/;
const JETBRAINS = /\/jetbrains_[^/]*\.woff2/;
const ATKINSON = /\/atkinson_[^/]*\.woff2/;
const TEXT = /^Atkinson Hyperlegible Next/;
const MONO = /^Atkinson Hyperlegible Mono/;

/* The banner, by what it is rather than by a class, so this reads any build. */
const BANNER = 'div.pointer-events-auto[role="alert"]';

const PHONE = { width: 390, height: 844 };
const LAPTOP = { width: 1440, height: 900 };

/** A page with every font request recorded (asked for, whether or not it was answered). */
async function open(browser, user, viewport, path, root, prepare) {
  const ctx = await seededContext(browser, base, user, viewport);
  if (prepare) await prepare(ctx);
  const page = await ctx.newPage();
  const asked = [];
  page.on("request", (r) => { if (/\.woff2(\?|$)/.test(r.url())) asked.push(new URL(r.url()).pathname); });
  await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector(root, { timeout: 25000 });
  await settle(page);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  return { ctx, page, cdp, asked };
}

/** Wait until no face is loading and the swap has been painted. */
async function settle(page) {
  await page.waitForTimeout(400);
  await page.evaluate(async () => {
    for (let i = 0; i < 40 && document.fonts.status === "loading"; i++) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

/** The font files an element's own glyphs came from: [{ family, custom, glyphs }], most first. */
async function faces(s, selector) {
  const { root } = await s.cdp.send("DOM.getDocument", { depth: 0 });
  const { nodeId } = await s.cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector });
  if (!nodeId) return [];
  const { fonts } = await s.cdp.send("CSS.getPlatformFontsForNode", { nodeId });
  return fonts.map((f) => ({ family: f.familyName, custom: f.isCustomFont, glyphs: f.glyphCount }))
    .sort((a, b) => b.glyphs - a.glyphs);
}
const show = (fs) => fs.length ? fs.map((f) => `${f.family}${f.custom ? "" : " (system)"} x${f.glyphs}`).join(", ") : "no glyphs";
/** The element's words are in `family`, from a file the page loaded. An arrow or an emoji
    the face does not hold may come from elsewhere, so the face must carry most glyphs and at
    least `least` of them. */
function drawnIn(fs, family, least = 3) {
  const top = fs[0];
  return !!top && top.custom && family.test(top.family) && top.glyphs >= least;
}

async function goOffline(s) {
  await s.ctx.setOffline(true);
  await s.page.waitForSelector(BANNER, { timeout: 5000 });
  await settle(s.page);
}

const browser = await chromium.launch();

/* ── 1. Offline on the redesigned screens ── */
const REDESIGNED = [
  ["Home", student, "/homepage", ".gm"],
  ["the staff room", admin, "/admin", ".sr"],
  ["the check-in", student, "/checkin", ".ci", async (ctx) => {
    await ctx.addInitScript(() => localStorage.removeItem("eyebot_checkin_date"));
    await ctx.route("**/api/checkin/status", (r) => r.fulfill(J({ checkin_done_today: false, streak: 9, weak_topic: null })));
  }],
];
for (const [name, who, path, root, prepare] of REDESIGNED) {
  for (const vp of [PHONE, LAPTOP]) {
    const tag = `${name} at ${vp.width}x${vp.height}`;
    const s = await open(browser, who, vp, path, root, prepare);
    try {
      check(await s.page.locator(BANNER).count() === 0, `${tag}: no banner while the network is there`);
      await goOffline(s);
      const fs = await faces(s, `${BANNER} > span`);
      check(drawnIn(fs, TEXT, 20), `${tag}: offline, the banner's words come from the Atkinson file (${show(fs)})`);
      check(!s.asked.some((u) => INTER.test(u)), `${tag}: the page never asks for Inter (${s.asked.filter((u) => INTER.test(u)).join(", ") || "none asked"})`);
      check(s.asked.some((u) => ATKINSON.test(u)), `${tag}: fetches an Atkinson file (the pattern the old screens' checks rely on can match)`);
    } catch (e) {
      check(false, `${tag}: ${String(e.message).split("\n")[0]}`);
    }
    await s.ctx.close();
  }
}

/* ── 2. Opened while already offline ──
   navigator.onLine answers false from the first script, so the banner is drawn by its first
   effect, before the screen's chunk has brought the root. The page records the frame the
   banner is added in: was the root there, and what family did the banner compute to. */
for (const [name, who, path, root, prepare] of REDESIGNED) {
  const tag = `${name}, opened offline`;
  const s = await open(browser, who, PHONE, path, root, async (ctx) => {
    if (prepare) await prepare(ctx);
    await ctx.addInitScript(([banner, rootSel]) => {
      Object.defineProperty(Navigator.prototype, "onLine", { get: () => false });
      new MutationObserver(() => {
        const el = document.querySelector(banner);
        if (!el || window.__bannerFirst) return;
        window.__bannerFirst = { rootThere: !!document.querySelector(rootSel), family: getComputedStyle(el).fontFamily };
      }).observe(document, { childList: true, subtree: true });
    }, [BANNER, root]);
  });
  try {
    const first = await s.page.evaluate(() => window.__bannerFirst);
    const rowFamily = await s.page.evaluate((sel) => getComputedStyle(document.querySelector(sel)).fontFamily, root);
    check(!!first && first.rootThere === false, `${tag}: the banner was up before the screen's root (${JSON.stringify(first)})`);
    check(!!first && first.family === rowFamily, `${tag}: in that frame it computed to the screen's own family (${first?.family})`);
    const fs = await faces(s, `${BANNER} > span`);
    check(drawnIn(fs, TEXT, 20), `${tag}: its words come from the Atkinson file (${show(fs)})`);
    check(!s.asked.some((u) => INTER.test(u)), `${tag}: the page never asks for Inter (${s.asked.filter((u) => INTER.test(u)).join(", ") || "none asked"})`);
  } catch (e) {
    check(false, `${tag}: ${String(e.message).split("\n")[0]}`);
  }
  await s.ctx.close();
}

/* ── 3. The tour's first step on Home ── */
for (const vp of [PHONE, LAPTOP]) {
  const tag = `the tour on Home at ${vp.width}x${vp.height}`;
  const s = await open(browser, student, vp, "/homepage", '[data-testid="tour"]', async (ctx) => {
    /* First run: the tour has not been seen and the Eyecon has not been built. */
    await ctx.addInitScript(() => localStorage.removeItem("eyebot_tour_seen"));
    await ctx.route("**/api/avatar", (r) => r.fulfill(J({ config: {}, axes: {}, customized: false })));
  });
  try {
    for (const [sel, least] of [[".tour-name", 5], [".tour-role", 5], [".tour-title", 10], [".tour-body", 40], [".tour-next", 4], [".tour-card .sr-only", 6]]) {
      const fs = await faces(s, sel);
      check(drawnIn(fs, TEXT, least), `${tag}: ${sel} is in Atkinson (${show(fs)})`);
    }
    check(!s.asked.some((u) => INTER.test(u)), `${tag}: the page never asks for Inter`);
  } catch (e) {
    check(false, `${tag}: ${String(e.message).split("\n")[0]}`);
  }
  await s.ctx.close();
}

/* ── 4. The command palette on Home ── */
{
  const tag = "the palette on Home";
  const s = await open(browser, student, LAPTOP, "/homepage", ".gm");
  try {
    await s.page.keyboard.press("Control+k");
    await s.page.waitForSelector(".aurora-palette-input", { timeout: 6000 });
    await settle(s.page);
    const item = await faces(s, ".aurora-palette-item");
    check(drawnIn(item, TEXT), `${tag}: a row is in Atkinson (${show(item)})`);
    const hint = await faces(s, ".aurora-palette-hint span");
    check(drawnIn(hint, MONO), `${tag}: the key hints are in Atkinson Mono (${show(hint)})`);
    /* A field's text is not a DOM text node, so the field is held by what it computes to:
       the same family as the row beside it, whose glyphs were just seen. */
    const same = await s.page.evaluate(() =>
      getComputedStyle(document.querySelector(".aurora-palette-input")).fontFamily
        === getComputedStyle(document.querySelector(".aurora-palette-item")).fontFamily);
    check(same, `${tag}: the field computes to the rows' family`);
    check(!s.asked.some((u) => INTER.test(u) || JETBRAINS.test(u)),
      `${tag}: the page asks for neither Inter nor JetBrains Mono (${s.asked.filter((u) => INTER.test(u) || JETBRAINS.test(u)).join(", ") || "none asked"})`);
  } catch (e) {
    check(false, `${tag}: ${String(e.message).split("\n")[0]}`);
  }
  await s.ctx.close();
}

/* ── 5. The old faces stay where the old screens are ── */
{
  const tag = "the sign-in";
  const s = await open(browser, null, PHONE, "/", ".login-card", async (ctx) => {
    await ctx.route("**/api/auth/me", (r) => r.fulfill(J({ detail: "Not authenticated" }, 401)));
  });
  try {
    check(s.asked.some((u) => INTER.test(u)), `${tag}: fetches Inter (the pattern the checks above rely on can match)`);
    await goOffline(s);
    const fs = await faces(s, `${BANNER} > span`);
    check(drawnIn(fs, /^Inter/, 20), `${tag}: offline, the banner is in Inter, the face this screen has loaded (${show(fs)})`);
    check(!s.asked.some((u) => ATKINSON.test(u)), `${tag}: asks for no Atkinson file`);
  } catch (e) {
    check(false, `${tag}: ${String(e.message).split("\n")[0]}`);
  }
  await s.ctx.close();
}
{
  const tag = "the palette on the studio";
  const s = await open(browser, student, LAPTOP, "/studio", ".studio-wrap");
  try {
    await s.page.keyboard.press("Control+k");
    await s.page.waitForSelector(".aurora-palette-input", { timeout: 6000 });
    await settle(s.page);
    const item = await faces(s, ".aurora-palette-item");
    check(drawnIn(item, /^Inter/), `${tag}: a row is in Inter (${show(item)})`);
    const hint = await faces(s, ".aurora-palette-hint span");
    check(drawnIn(hint, /^JetBrains Mono/), `${tag}: the key hints are in JetBrains Mono (${show(hint)})`);
    check(s.asked.some((u) => JETBRAINS.test(u)), `${tag}: fetches JetBrains Mono (the pattern the checks above rely on can match)`);
    await s.page.keyboard.press("Escape");
    await goOffline(s);
    const fs = await faces(s, `${BANNER} > span`);
    check(drawnIn(fs, /^Inter/, 20), `the studio: offline, the banner is in Inter, the face this screen has loaded (${show(fs)})`);
    check(!s.asked.some((u) => ATKINSON.test(u)), `${tag}: asks for no Atkinson file (${s.asked.filter((u) => ATKINSON.test(u)).join(", ") || "none asked"})`);
  } catch (e) {
    check(false, `${tag}: ${String(e.message).split("\n")[0]}`);
  }
  await s.ctx.close();
}

await browser.close();
if (failed) { console.error(`\n${failed} CHECK(S) FAILED`); process.exit(1); }
console.log("\nALL OUTSIDE-FACE ASSERTIONS PASSED");
