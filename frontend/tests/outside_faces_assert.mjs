/* What stands outside a screen is drawn in a face that screen has loaded.
 *
 * Three things are drawn outside a screen's root, or over any screen: the "Signal lost" pill
 * (components/lost/SignalLost.tsx: in the HUD on a game screen, a strip above the page
 * everywhere else), the first-login tour (a modal dialog, fetched as its own chunk) and the
 * command palette (a sibling of the game shell). The body's font is Inter, the old shell's
 * face. A redesigned screen (the game shell .gm, the check-in .ci, the studio .ps, the staff
 * room .sr) has loaded Fredoka and Atkinson Hyperlegible Next and never Inter, so anything
 * left to inherit would fetch Inter (48 kB) the first time it showed there. For the signal
 * that fetch cannot succeed: it shows when there is no network, so on a device that had never
 * cached the face it would be drawn in whatever the system had.
 *
 * The pill names its own face (.gm-pill, Fredoka), the tour its own three, and the palette
 * writes .ct-face (styles/craft.css). On the sign-in, which has loaded none of them, the
 * strip takes that screen's face instead (.lc-signal-top--signin).
 *
 * So this goes offline and looks at which font file the glyphs came from (CDP's platform
 * fonts), not at the computed font-family, which names a family whether or not it loaded.
 *
 *   1. Offline on Home, the check-in, the studio and the staff room: the signal's words
 *      come from the Fredoka file the screen had already loaded, no font is asked for once
 *      the network is gone, and the page never asks for Inter.
 *   2. The app opened while already offline (the browser says so from the first script;
 *      the files still arrive, as they would from a cache): the same.
 *   3. The first stop of the tour on Home: every piece of text in the dialog is in one of
 *      the redesign's three faces, from a file, and the page never asks for Inter.
 *   4. The command palette on Home: the field, the rows, and the key hints in Atkinson
 *      Mono; the page asks for neither Inter nor JetBrains Mono.
 *   5. The one screen still in the old faces keeps them. Offline on the sign-in the
 *      strip is in Inter, which that screen has loaded, and it asks for no file of the
 *      redesign's: not Atkinson, and not the Fredoka it could not fetch.
 *
 * Every "never asks for" is only worth something if the pattern can match: the sign-in is
 * seen fetching a file the Inter pattern matches, Home one the Atkinson pattern and one the
 * Fredoka pattern match, and the JetBrains pattern is matched by the file the build serves
 * for --font-mono, which the sign-in is made to load by hand (no reachable screen draws a
 * glyph in it since the studio left the old shell on 2026-12-17, and its palette with it).
 *
 * Not held here: the tour's later stops (only the first is read).
 *
 * Run: node frontend/tests/outside_faces_assert.mjs [base] */
import { chromium } from "playwright";
import { student, admin, seededContext, signal, J } from "./_mocks.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
let failed = 0;
const check = (cond, msg) => { if (cond) console.log("PASS:", msg); else { failed += 1; console.error("FAIL:", msg); } };

const INTER = /\/inter_[^/]*\.woff2/;
const JETBRAINS = /\/jetbrains_[^/]*\.woff2/;
const ATKINSON = /\/atkinson_[^/]*\.woff2/;
const FREDOKA = /\/fredoka_[^/]*\.woff2/;
const DISPLAY = /^Fredoka/;
const CRAFTED = /^(Fredoka|Atkinson Hyperlegible (Next|Mono))/;
const TEXT = /^Atkinson Hyperlegible Next/;
const MONO = /^Atkinson Hyperlegible Mono/;

/* The signal: the pill itself, in the HUD or in the strip. */
const BANNER = '[data-testid="signal-lost"]';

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

/** The network goes, and the browser says so (the harness's own navigator.onLine, _mocks.mjs).
    Returns how many fonts had been asked for by then. */
async function goOffline(s) {
  const had = s.asked.length;
  await s.ctx.setOffline(true);
  await signal(s.page, false);
  await s.page.waitForSelector(BANNER, { timeout: 5000 });
  await settle(s.page);
  return had;
}

const browser = await chromium.launch();

/* ── 1. Offline on the redesigned screens ── */
const REDESIGNED = [
  ["Home", student, "/homepage", ".gm"],
  ["the staff room", admin, "/admin", ".sr"],
  ["the studio", student, "/studio", "main.ps"],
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
      const had = await goOffline(s);
      const fs = await faces(s, BANNER);
      check(drawnIn(fs, DISPLAY, 20), `${tag}: offline, the signal's words come from the Fredoka file (${show(fs)})`);
      check(s.asked.length === had, `${tag}: no font is asked for once the network is gone (${s.asked.slice(had).join(", ") || "none"})`);
      check(!s.asked.some((u) => INTER.test(u)), `${tag}: the page never asks for Inter (${s.asked.filter((u) => INTER.test(u)).join(", ") || "none asked"})`);
      check(s.asked.some((u) => ATKINSON.test(u)) && s.asked.some((u) => FREDOKA.test(u)), `${tag}: fetches an Atkinson file and a Fredoka file (the patterns the sign-in's checks rely on can match)`);
    } catch (e) {
      check(false, `${tag}: ${String(e.message).split("\n")[0]}`);
    }
    await s.ctx.close();
  }
}

/* ── 2. Opened while already offline ──
   navigator.onLine answers false from the first script, so the signal is drawn as soon as
   the app has hydrated: in the HUD on Home, above the page elsewhere. */
for (const [name, who, path, root, prepare] of REDESIGNED) {
  const tag = `${name}, opened offline`;
  const s = await open(browser, who, PHONE, path, root, async (ctx) => {
    if (prepare) await prepare(ctx);
    await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, "onLine", { get: () => false }));
  });
  try {
    await s.page.waitForSelector(BANNER, { timeout: 5000 });
    await settle(s.page);
    const fs = await faces(s, BANNER);
    check(drawnIn(fs, DISPLAY, 20), `${tag}: the signal's words come from the Fredoka file (${show(fs)})`);
    check(!s.asked.some((u) => INTER.test(u)), `${tag}: the page never asks for Inter (${s.asked.filter((u) => INTER.test(u)).join(", ") || "none asked"})`);
  } catch (e) {
    check(false, `${tag}: ${String(e.message).split("\n")[0]}`);
  }
  await s.ctx.close();
}

/* ── 3. The tour's first stop on Home ── */
for (const vp of [PHONE, LAPTOP]) {
  const tag = `the tour on Home at ${vp.width}x${vp.height}`;
  const s = await open(browser, student, vp, "/homepage", '[data-testid="tour"]', async (ctx) => {
    /* First run: the tour has not been seen and the Eyecon has not been built. */
    await ctx.addInitScript(() => localStorage.removeItem("eyebot_tour_seen"));
    await ctx.route("**/api/avatar", (r) => r.fulfill(J({ config: {}, axes: {}, customized: false })));
  });
  try {
    /* Every node of the dialog that draws a glyph of its own, by the file it came from. */
    const { root } = await s.cdp.send("DOM.getDocument", { depth: 0 });
    const { nodeIds } = await s.cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: '[data-testid="tour"] *' });
    const drawn = [];
    for (const nodeId of nodeIds) {
      const { fonts } = await s.cdp.send("CSS.getPlatformFontsForNode", { nodeId });
      for (const f of fonts) drawn.push({ family: f.familyName, custom: f.isCustomFont, glyphs: f.glyphCount });
    }
    const glyphs = drawn.reduce((n, f) => n + f.glyphs, 0);
    const stray = drawn.filter((f) => !f.custom || !CRAFTED.test(f.family));
    check(glyphs >= 100, `${tag}: the first stop draws its words (${glyphs} glyphs read)`);
    check(stray.length === 0, `${tag}: every glyph is from one of the redesign's three files (${show(stray)})`);
    check(["Fredoka", "Atkinson Hyperlegible Next"].every((name) => drawn.some((f) => f.family.startsWith(name))), `${tag}: the display face and the text face are both seen`);
    check(!s.asked.some((u) => INTER.test(u) || JETBRAINS.test(u)), `${tag}: the page asks for neither Inter nor JetBrains Mono`);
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
    /* Nothing reachable draws JetBrains Mono, so ask for the face layout.tsx declares by
       hand: the file the build serves for it is what the palette's check must not see. */
    const mono = await s.page.evaluate(async () => {
      /* The first name is the face; the second is its metric fallback, a local() face that
         has nothing to fetch and rejects the load. */
      const family = getComputedStyle(document.documentElement).getPropertyValue("--font-mono-src").split(",")[0].trim();
      const loaded = await document.fonts.load(`500 12px ${family}`);
      return { family, loaded: loaded.length };
    });
    check(mono.loaded > 0 && s.asked.some((u) => JETBRAINS.test(u)), `${tag}: asked by hand, --font-mono's file is one the JetBrains pattern matches (${JSON.stringify(mono)}; ${s.asked.join(", ")})`);
    await goOffline(s);
    const fs = await faces(s, BANNER);
    check(drawnIn(fs, /^Inter/, 20), `${tag}: offline, the signal is in Inter, the face this screen has loaded (${show(fs)})`);
    check(!s.asked.some((u) => ATKINSON.test(u) || FREDOKA.test(u)), `${tag}: asks for no Atkinson or Fredoka file (${s.asked.filter((u) => ATKINSON.test(u) || FREDOKA.test(u)).join(", ") || "none asked"})`);
  } catch (e) {
    check(false, `${tag}: ${String(e.message).split("\n")[0]}`);
  }
  await s.ctx.close();
}
await browser.close();
if (failed) { console.error(`\n${failed} CHECK(S) FAILED`); process.exit(1); }
console.log("\nALL OUTSIDE-FACE ASSERTIONS PASSED");
