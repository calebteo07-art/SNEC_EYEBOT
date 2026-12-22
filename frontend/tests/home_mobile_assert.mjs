/* Home on a phone (docs/design-locks.md, "Home, Game lobby", acceptance criterion 3).
   Home is opened on a phone far more often than on a laptop, so the phone is measured, not
   assumed. Coarse-pointer contexts on purpose: the phone tiers gate on `(pointer: coarse)`,
   and a default Playwright context is a fine pointer that would never render them.

     1. THE FOLD. At 390x844 the HUD, Iris and all three quests with their keys sit above the
        tab bar, with nothing to scroll for.
     2. NOTHING SCROLLS SIDEWAYS from 390px down to 320px, and the HUD stays on one row.
     3. THE TAB BAR is pinned to the bottom, carries six tabs of at least 44px (Vision is the sixth, `solo` 2026-12-22), and marks
        Home as the current page.
     4. ON ITS SIDE (844x390, 740x360, 667x375) the tabs become a left rail, the HUD stays on
        one row, the room and the board sit side by side, and the first quest's key is on
        screen without scrolling.
     5. NOTHING COVERS A NAMEPLATE. The chest's and the League's labels stay in front of Iris,
        upright and on its side, including once the chest is open and its label is longest.

   Run:  node frontend/tests/home_mobile_assert.mjs [base]
*/
import { chromium } from "playwright";
import { student, seededContext, J } from "./_mocks.mjs";

const base = process.argv[2] ?? `http://127.0.0.1:${process.env.HARNESS_PORT ?? 3000}`;
let failed = 0;
const check = (cond, m, detail = "") => (cond ? console.log("PASS:", m) : (console.error(`FAIL: ${m}${detail ? ` (${detail})` : ""}`), failed++));

const HOME = {
  quests: [
    { kind: "adaptive", title: "Clear 2 decks in Distance Visual Acuity", metric: "topic:distance_va", target: 2, reward_xp: 40, progress: 1, complete: false, claimed: false },
    { kind: "breadth", title: "Run 1 OSCE station", metric: "osce", target: 1, reward_xp: 30, progress: 1, complete: true, claimed: false },
    { kind: "stretch", title: "Earn 150 XP today", metric: "xp", target: 150, reward_xp: 50, progress: 85, complete: false, claimed: false },
  ],
  chest: { claimed: false, key: "xp2x", label: "Double Lumens for an hour" },
  boost: { multiplier: 1, until: null },
  league: { rank: 5, pool_size: 10, promote_count: 3, division_name: "Volt", xp_to_promotion: 430 },
};

async function boot(b, width, height, home = HOME) {
  const ctx = await seededContext(b, base, student, { width, height }, { hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.route("**/api/home", (r) => r.fulfill(J(home)));
  const p = await ctx.newPage();
  await p.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
  await p.waitForSelector('[data-testid="quest-row-2"]', { timeout: 20000 });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(900);
  return { ctx, p };
}
const rects = (p, ids) => p.evaluate((ids) => Object.fromEntries(ids.map((id) => {
  const e = document.querySelector(`[data-testid="${id}"]`);
  if (!e) return [id, null];
  const r = e.getBoundingClientRect();
  return [id, { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) }];
})), ids);
/* Every word on a floor nameplate must be the top thing at its own position. Iris is drawn
   after the chest, so a plate that outgrew its column used to slide under her hand: three
   points across each line of text, asked of the browser's own hit test. */
const coveredPlates = (p) => p.evaluate(() => [...document.querySelectorAll(".hl-obj__plate b, .hl-obj__plate small")].flatMap((el) => {
  if (!el.getClientRects().length) return [];
  el.scrollIntoView({ block: "center" });
  const range = document.createRange();
  range.selectNodeContents(el);
  return [...range.getClientRects()].flatMap((r) => [0.05, 0.5, 0.95].map((t) => {
    const x = r.left + r.width * t;
    const y = r.top + r.height / 2;
    const top = document.elementFromPoint(x, y);
    return top && el.contains(top) ? null : `"${el.textContent.trim()}" at ${Math.round(x)},${Math.round(y)} is under ${top ? top.className || top.tagName : "nothing"}`;
  }));
}).filter(Boolean));
const sideways = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const b = await chromium.launch();
try {
  console.log("\n══ 390x844 · held upright ══");
  {
    const { ctx, p } = await boot(b, 390, 844);
    const r = await rects(p, ["hud", "hud-profile", "hud-lumens", "iris", "quest-row-0", "quest-row-1", "quest-row-2", "quest-go-0", "quest-claim-1", "game-nav"]);
    const missing = Object.entries(r).filter(([, v]) => !v).map(([k]) => k);
    check(missing.length === 0, "the HUD, Iris, three quests, their keys and the tab bar all render", missing.join(", "));
    if (!missing.length) {
      const fold = r["game-nav"].top;
      const below = ["hud", "iris", "quest-row-0", "quest-row-1", "quest-row-2", "quest-go-0", "quest-claim-1"].filter((id) => r[id].bottom > fold);
      check(below.length === 0, `everything you need is above the tab bar (y ${fold})`, below.map((id) => `${id} ends at ${r[id].bottom}`).join(", "));
      check(r.hud.top >= 0 && r.iris.top >= 0, "nothing starts above the screen");
      check(Math.abs(r["hud-profile"].top + r["hud-profile"].h / 2 - (r["hud-lumens"].top + r["hud-lumens"].h / 2)) <= 12,
        "the profile and the Lumens total share one HUD row", `${r["hud-profile"].top} vs ${r["hud-lumens"].top}`);
      check(r["game-nav"].bottom === 844 && r["game-nav"].left === 0 && r["game-nav"].w === 390, "the tab bar is pinned across the bottom", JSON.stringify(r["game-nav"]));
    }
    const tabs = await p.evaluate(() => [...document.querySelectorAll('[data-testid="game-nav"] a')].map((a) => {
      const r = a.getBoundingClientRect();
      return { href: a.getAttribute("href"), w: Math.round(r.width), h: Math.round(r.height), current: a.getAttribute("aria-current") };
    }));
    check(tabs.length === 6 && tabs.every((t) => t.w >= 44 && t.h >= 44), "six tabs, each at least 44px", JSON.stringify(tabs.map((t) => `${t.w}x${t.h}`)));
    check(tabs.filter((t) => t.current === "page").map((t) => t.href).join() === "/homepage", "Home is marked as the current page");
    check(await sideways(p) === 0, "nothing scrolls sideways at 390px");
    const under = await coveredPlates(p);
    check(under.length === 0, "nothing covers the chest's or the League's nameplate", under.slice(0, 3).join("; "));
    // The profile's sheet docks to the bottom edge on a phone: full width, under the thumb.
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.locator('[data-testid="hud-profile"]').click({ force: true });
    await p.waitForSelector('[data-testid="account-menu"]', { timeout: 4000 }).catch(() => {});
    const sheet = await p.evaluate(() => {
      const d = document.querySelector("dialog[open]");
      return d ? { left: d.offsetLeft, bottom: d.offsetTop + d.offsetHeight, w: d.offsetWidth } : null;
    });
    check(sheet !== null && sheet.left === 0 && sheet.w === 390 && Math.abs(sheet.bottom - 844) <= 1, "the account sheet docks to the bottom edge, full width", JSON.stringify(sheet));
    await p.keyboard.press("Escape");
    await p.waitForTimeout(400);
    for (const w of [360, 320]) {
      await p.setViewportSize({ width: w, height: 780 });
      await p.waitForTimeout(350);
      const over = await sideways(p);
      const clipped = await p.evaluate(() => [...document.querySelectorAll("main button, main a[href]")].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1);
      }).map((e) => e.getAttribute("data-testid") ?? e.textContent.trim().slice(0, 20)));
      check(over === 0 && clipped.length === 0, `nothing scrolls sideways or runs off the screen at ${w}px`, `${over}px; ${clipped.join(", ")}`);
    }
    await ctx.close();
  }

  /* Three phones on their side, not one: 844x390 is an iPhone, but most Android phones are
     740-800px wide here and an iPhone SE is 667px, which is NARROWER than the "narrow window"
     breakpoint. That one used to get the upright rules and the sideways rules at once. */
  for (const [w, h] of [[844, 390], [740, 360], [667, 375]]) {
    console.log(`\n══ ${w}x${h} · on its side ══`);
    const { ctx, p } = await boot(b, w, h);
    const r = await rects(p, ["game-nav", "hud-profile", "hud-lumens", "iris", "quest-board", "quest-row-0", "quest-go-0"]);
    const missing = Object.entries(r).filter(([, v]) => !v).map(([k]) => k);
    check(missing.length === 0, "the rail, the HUD, Iris and the board render", missing.join(", "));
    if (!missing.length) {
      check(r["game-nav"].left === 0 && r["game-nav"].h >= 280 && r["game-nav"].w <= 110, "the tabs are a slim rail down the left edge", JSON.stringify(r["game-nav"]));
      check(r.iris.right <= r["quest-board"].left, "the room and the board sit side by side", `${r.iris.right} vs ${r["quest-board"].left}`);
      check(Math.abs(r["hud-profile"].top + r["hud-profile"].h / 2 - (r["hud-lumens"].top + r["hud-lumens"].h / 2)) <= 12,
        "the HUD is one row, streak clock included", `${r["hud-profile"].top} vs ${r["hud-lumens"].top}`);
      check(r["quest-go-0"].bottom <= h, "the first quest's key is on screen without scrolling", `ends at ${r["quest-go-0"].bottom}`);
    }
    check(await sideways(p) === 0, "nothing scrolls sideways");
    const under = await coveredPlates(p);
    check(under.length === 0, "nothing covers the chest's or the League's nameplate", under.slice(0, 3).join("; "));
    await ctx.close();

    console.log(`\n══ ${w}x${h} · the chest already opened (its longest label) ══`);
    const opened = await boot(b, w, h, { ...HOME, chest: { ...HOME.chest, claimed: true } });
    const plates = await opened.p.locator(".hl-obj__plate").count();
    check(plates === 2, "both nameplates render", `${plates}`);
    const hidden = await coveredPlates(opened.p);
    check(hidden.length === 0, "Iris covers no word of the opened chest's label", hidden.slice(0, 3).join("; "));
    check(await sideways(opened.p) === 0, "nothing scrolls sideways");
    await opened.ctx.close();
  }
} catch (e) {
  console.error(`FAIL: harness crashed: ${e?.stack ?? e}`); failed++;
} finally {
  await b.close();
}
if (failed) { console.error(`\n${failed} Home phone check(s) failed`); process.exit(1); }
console.log("\nHome on a phone: all checks passed");
