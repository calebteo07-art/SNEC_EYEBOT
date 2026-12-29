/* The Home lobby gate (docs/design-locks.md, "Home, Game lobby", locked 2026-12-14).
   The craft gate measures how Home is BUILT (type, contrast, targets, motion, fps); this one
   measures what Home DOES, on the rules the redesign had to carry over unchanged.

     1. ONE PRIMARY KEY. Exactly one gold, bouncing key on the screen in every state: the
        first claimable quest, else the first quest with somewhere to go, else Free play.
     2. ONE OF EACH READOUT. One level, one streak numeral, one Lumens total in the DOM.
     3. EVERY ACTION LAUNCHES FROM THE BOARD. A quest with a place has a GO to it, a quest
        with none (XP is earned anywhere) has no key at all, and Flashcards, Patients and the
        Tutor are all reachable from Free play.
     4. A SEALED CHEST DOES NOT LEAK ITS DROP. GET /api/home returns the roll even while the
        chest is sealed. Checked against the whole document's HTML, because a leak can hide
        in a title, an aria-label or a data- attribute as easily as in text.
     5. A CLAIM IS ONE POST, AND ONLY A GRANT CELEBRATES. Two fast taps send one request;
        Iris cheers and coins fly on `ok && !already_claimed`; a repeat fires nothing.
     6. THE CHEST CEREMONY NAMES WHAT THE SERVER GRANTED, ONCE. The label on screen is the
        claim response's, never the GET's, and a repeat opens nothing.
     7. AN UNKNOWN IS NEVER A ZERO. With both reads failing there is no "0" for Lumens, level
        or streak, and the board says it could not load instead of showing an empty day.
     8. CLOCKS TICK UNDER REDUCED MOTION. Reduced motion stops loops, not information.
     9. A LEVEL-UP IS A CEREMONY, ONCE. Crossing a level opens the app-wide reward dialog,
        which names the level and rank in words; it closes, stays closed, and a reload on
        the same level replays nothing. Reduced motion still announces it, without motion.
    10. THE HUD SHEETS CLOSE WHEN THE STUDENT SAYS SO. Esc, the close button and the backdrop
        each close the profile or the streak, and the same button opens it again.
    11. THE HUD HAS A PLATE ONCE THE SCREEN SCROLLS. Bare on the scene at the top; scrolled, an
        opaque plate with an ink edge sits behind it, so nothing reads through the HUD.
    12. THE HUD'S LIVE FLAME AND BOLT BOB A FEW TIMES, THEN REST. A bounded run, never an
        endless loop; under reduced motion they never move.

   ⚠ AN EMPTY SWEEP READS GREEN, so every count below is asserted against an exact number,
   never "no offenders" over a selector that might match nothing.

   Run:  node frontend/tests/home_hud_assert.mjs [base]
*/
import { chromium } from "playwright";
import { student, seededContext, J, progress } from "./_mocks.mjs";
import { covered, onLaptops } from "./_laptops.mjs";

const base = process.argv[2] ?? `http://127.0.0.1:${process.env.HARNESS_PORT ?? 3000}`;
let failed = 0;
const ok = (m) => console.log("PASS:", m);
const bad = (m) => { console.error("FAIL:", m); failed++; };
const check = (cond, m, detail = "") => (cond ? ok(m) : bad(`${m}${detail ? ` (${detail})` : ""}`));

/* A label that appears nowhere else in the app or its fixtures. */
const SECRET = "ZZ-CHEST-SECRET-ZZ";
const GRANTED = "ZZ-GRANTED-DROP-ZZ";

const quests = () => [
  { kind: "adaptive", title: "Clear 2 decks in Gonioscopy", metric: "topic:gonioscopy", target: 2, reward_xp: 40, progress: 1, complete: false, claimed: false },
  { kind: "breadth", title: "Run 1 OSCE station", metric: "osce", target: 1, reward_xp: 30, progress: 1, complete: true, claimed: false },
  { kind: "stretch", title: "Earn 150 XP today", metric: "xp", target: 150, reward_xp: 50, progress: 85, complete: false, claimed: false },
];
const home = (over = {}) => ({
  quests: quests(),
  chest: { claimed: false, key: "xp2x", label: SECRET },
  /* Minutes, not hours: under an hour the countdown renders M:SS, so a frozen clock and a
     coarse one are told apart inside the reduced-motion pass's short window. */
  boost: { multiplier: 2, until: new Date(Date.now() + 25 * 60_000).toISOString() },
  league: { rank: 5, pool_size: 10, promote_count: 3, division_name: "Volt", xp_to_promotion: 430 },
  ...over,
});

/* One authenticated boot. Routes are registered AFTER seededContext so they beat the shared
   fixture (last registered wins). `state` is mutable so a claim can change what the next GET
   returns, the way the server would. */
async function boot(b, { state = {}, viewport = { width: 1440, height: 900 }, extra = {}, fail = false, init = null } = {}) {
  const ctx = await seededContext(b, base, student, viewport, extra);
  if (init) await ctx.addInitScript(init);
  const posts = { quest: 0, chest: 0 };
  state.home ??= home();
  state.progress ??= { ...progress };
  state.questReply ??= { ok: true, already_claimed: false, reward_xp: 30 };
  state.chestReply ??= { ok: true, already_claimed: false, drop: { key: "xp2x", label: GRANTED } };
  await ctx.route("**/api/home", (r) => (fail ? r.fulfill(J({ error: "down" }, 500)) : r.fulfill(J(state.home))));
  await ctx.route("**/api/progress", (r) => (fail ? r.fulfill(J({ error: "down" }, 500)) : r.fulfill(J(state.progress))));
  await ctx.route("**/api/home/quest/claim", async (r) => {
    posts.quest++;
    await new Promise((res) => setTimeout(res, 250)); // long enough for a second tap to land
    if (state.questReply.ok && !state.questReply.already_claimed) {
      state.home = { ...state.home, quests: state.home.quests.map((q) => (q.kind === "breadth" ? { ...q, claimed: true } : q)) };
      state.progress = { ...state.progress, coins_earned: state.progress.coins_earned + 30 };
    }
    await r.fulfill(J(state.questReply));
  });
  await ctx.route("**/api/home/chest/claim", async (r) => {
    posts.chest++;
    await new Promise((res) => setTimeout(res, 250));
    if (state.chestReply.ok && !state.chestReply.already_claimed) state.home = { ...state.home, chest: { claimed: true, key: "xp2x", label: GRANTED } };
    await r.fulfill(J(state.chestReply));
  });
  const p = await ctx.newPage();
  await p.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
  await p.waitForSelector('[data-testid="home-root"]', { timeout: 20000 });
  await p.waitForSelector(fail ? '[data-testid="quest-board"]' : '[data-testid="quest-row-2"]', { timeout: 15000 });
  await p.waitForTimeout(600);
  return { ctx, p, posts };
}
const count = (p, sel) => p.locator(sel).count();
/* Where the open dialog sits: its centre's offset from the screen's centre, in px. A modal
   <dialog> is centred by the browser's `margin: auto`, which a CSS reset silently zeroes;
   every dialog on Home once opened in the top-left corner and no check looked. */
const offCentre = (p) => p.evaluate(() => {
  const d = document.querySelector("dialog[open]");
  if (!d) return null;
  // offset*, not getBoundingClientRect: the entrance animation moves the box, not its layout.
  return { dx: Math.round(d.offsetLeft + d.offsetWidth / 2 - innerWidth / 2), dy: Math.round(d.offsetTop + d.offsetHeight / 2 - innerHeight / 2) };
});
const centred = (o) => o !== null && Math.abs(o.dx) <= 2 && Math.abs(o.dy) <= 2;
const primaryKeys = (p) => p.evaluate(() => {
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  return {
    gold: [...document.querySelectorAll("main .gm-key--gold")].filter(seen).map((e) => e.textContent.trim()),
    pulse: [...document.querySelectorAll("main .gm-key--pulse")].filter(seen).map((e) => e.textContent.trim()),
  };
});

const b = await chromium.launch();
try {
  // ── The default day: one quest to claim, one to play, one XP quest; a sealed chest. ──
  console.log("\n══ the default day ══");
  {
    const { ctx, p, posts } = await boot(b);

    const keys = await primaryKeys(p);
    check(keys.gold.length === 1 && keys.pulse.length === 1 && keys.gold[0] === "Claim",
      "exactly one primary key, and it is the claimable quest's Claim", JSON.stringify(keys));

    check(await count(p, '[data-testid="hud-level"]') === 1, "one level readout in the DOM");
    check(await count(p, '[data-testid="hud-streak-n"]') === 1, "one streak numeral in the DOM");
    check(await count(p, '[data-testid="hud-lumens"]') === 1, "one Lumens total in the DOM");
    const lumens = (await p.locator('[data-testid="hud-lumens"]').innerText()).replace(/\s+/g, " ").trim();
    check(/2,480/.test(lumens), "the HUD shows lifetime Lumens from /api/progress", lumens);

    const rows = await p.evaluate(() => [0, 1, 2].map((i) => {
      const row = document.querySelector(`[data-testid="quest-row-${i}"]`);
      const go = row?.querySelector(`[data-testid="quest-go-${i}"]`);
      return { state: row?.getAttribute("data-state"), go: go?.getAttribute("href") ?? null, claim: !!row?.querySelector(`[data-testid="quest-claim-${i}"]`) };
    }));
    check(rows[0].go === "/flashcards" && !rows[0].claim, "a topic quest has a GO to Flashcards", JSON.stringify(rows[0]));
    check(rows[1].claim && rows[1].go === null, "a finished quest has Claim and no GO", JSON.stringify(rows[1]));
    check(rows[2].go === null && !rows[2].claim, "an XP quest has no key: it is earned anywhere", JSON.stringify(rows[2]));

    const modes = await p.evaluate(() => [...document.querySelectorAll('[data-testid="free-play"] a[href]')].map((a) => a.getAttribute("href")));
    check(["/flashcards", "/cases", "/chat"].every((h) => modes.includes(h)) && modes.length === 3,
      "Flashcards, Patients and the Tutor are reachable from Free play", modes.join(" "));

    const html = await p.content();
    check(!html.includes(SECRET), "a sealed chest leaks its drop nowhere in the document");

    // The claim: two fast taps, one POST, and the grant is celebrated. Both taps land in ONE
    // task, before React can re-render the key as disabled: two Playwright clicks are two tasks,
    // and whether a render fits between them is the machine's speed, not the app's guard (this
    // check passed here and failed on a slower runner for exactly that reason).
    const twoTaps = (el) => { el.click(); el.click(); };
    await p.locator('[data-testid="quest-claim-1"]').evaluate(twoTaps);
    const flew = await p.waitForSelector(".gm-fly img", { state: "attached", timeout: 4000 }).then(() => true, () => false);
    await p.waitForSelector('[data-testid="iris"][data-mood="cheer"]', { timeout: 4000 }).catch(() => {});
    check(flew, "a granted claim flies coins to the HUD");
    check(posts.quest === 1, "two fast taps on Claim send one POST", `${posts.quest} sent`);
    check(await p.locator('[data-testid="iris"]').getAttribute("data-mood") === "cheer", "Iris cheers when the claim is granted");
    await p.waitForFunction(() => /2,510/.test(document.querySelector('[data-testid="hud-lumens"]')?.textContent ?? ""), null, { timeout: 6000 }).catch(() => {});
    const after = (await p.locator('[data-testid="hud-lumens"]').innerText()).replace(/\s+/g, " ").trim();
    check(/2,510/.test(after), "the granted Lumens reach the HUD", after);
    await p.waitForSelector('[data-testid="quest-row-1"][data-state="claimed"]', { timeout: 4000 }).catch(() => {});
    const keys2 = await primaryKeys(p);
    check(keys2.gold.length === 1 && keys2.pulse.length === 1 && keys2.gold[0] === "Go",
      "after the claim the one primary key moves to the next quest's GO", JSON.stringify(keys2));

    // The chest: one POST, the ceremony names the GRANT, and it does not come back.
    await p.locator('button[data-testid="chest-tile"]').evaluate(twoTaps);
    await p.waitForSelector('[data-testid="chest-ceremony"][open]', { timeout: 4000 }).catch(() => {});
    check(posts.chest === 1, "two fast taps on the chest send one POST", `${posts.chest} sent`);
    const cer = await p.locator('[data-testid="chest-ceremony"]').innerText().catch(() => "");
    check(cer.includes(GRANTED), "the ceremony names what the claim response granted", cer.replace(/\s+/g, " ").slice(0, 80));
    check(cer.includes("counts double"), "the ceremony says what the boost does", cer.replace(/\s+/g, " ").slice(0, 160));
    const cerAt = await offCentre(p);
    check(centred(cerAt), "the ceremony opens in the middle of the screen", JSON.stringify(cerAt));
    await p.locator('[data-testid="chest-ceremony-go"]').click();
    await p.waitForTimeout(900);
    check(await count(p, '[data-testid="chest-ceremony"][open]') === 0, "closing the ceremony ends it; it does not reopen on refetch");
    check(await count(p, 'button[data-testid="chest-tile"]') === 0, "an opened chest is no longer a button");

    // The account sheet hangs off the profile.
    await p.locator('[data-testid="hud-profile"]').click();
    await p.waitForSelector('[data-testid="account-menu"]', { timeout: 4000 }).catch(() => {});
    const menu = await Promise.all(["menu-eyecon", "menu-sound", "menu-password", "menu-logout"].map((id) => count(p, `[data-testid="${id}"]`)));
    check(menu.every((n) => n === 1), "the profile opens Edit Eyecon, the sound switch, Change password and Log out", menu.join(","));
    const menuAt = await offCentre(p);
    check(centred(menuAt), "the account sheet opens in the middle of the screen", JSON.stringify(menuAt));

    // The profile and the streak share one piece of HUD state. A Sheet's onClose reports only
    // the student's own close (Esc, the close button, the backdrop), and each of those must
    // still clear that state: a close that never reaches the HUD leaves it set, and then the
    // same button opens nothing.
    const sheets = () => p.evaluate(() =>
      [...document.querySelectorAll("dialog[open]")].map((d) => d.querySelector(".ct-sheet__title")?.textContent ?? "?"));
    const settle = (want) => p.waitForFunction((w) => JSON.stringify([...document.querySelectorAll("dialog[open]")]
      .map((d) => d.querySelector(".ct-sheet__title")?.textContent ?? "?")) === w, JSON.stringify(want), { timeout: 4000 }).catch(() => {});
    await p.locator("dialog[open] .ct-sheet__close").click();
    await settle([]);
    await p.locator('[data-testid="hud-profile"]').click();
    await settle(["Your profile"]);
    check(JSON.stringify(await sheets()) === '["Your profile"]', "the close button closes the profile, and the profile opens again", JSON.stringify(await sheets()));
    await p.mouse.click(4, 4); // the backdrop
    await settle([]);
    await p.locator('[data-testid="hud-streak"]').click();
    await settle(["Your streak"]);
    check(JSON.stringify(await sheets()) === '["Your streak"]', "a tap on the backdrop closes the profile, and the streak opens alone", JSON.stringify(await sheets()));
    // Esc closes the dialog at once and its close event lands a task later. The streak sheet
    // empties its body only once the HUD has heard that close, so that is what this waits for.
    await p.keyboard.press("Escape");
    const heard = await p.waitForFunction(() => {
      const d = [...document.querySelectorAll("dialog")].find((x) => x.querySelector(".ct-sheet__title")?.textContent === "Your streak");
      return !!d && !d.open && d.querySelector(".ct-sheet__body")?.childElementCount === 0;
    }, null, { timeout: 4000 }).then(() => true, () => false);
    await p.locator('[data-testid="hud-streak"]').click();
    await settle(["Your streak"]);
    check(heard && JSON.stringify(await sheets()) === '["Your streak"]', "Esc closes the streak and the HUD hears it, and the streak opens again",
      `${heard ? "heard" : "never heard"} ${JSON.stringify(await sheets())}`);
    await ctx.close();
  }

  // ── A repeat claim: the server says "already", so nothing celebrates. ──
  console.log("\n══ a repeat claim ══");
  {
    const state = {
      questReply: { ok: true, already_claimed: true },
      chestReply: { ok: true, already_claimed: true, drop: null },
    };
    const { ctx, p, posts } = await boot(b, { state });
    await p.waitForTimeout(3000); // past the arrival wave, so a cheer could only come from the claim
    await p.locator('[data-testid="quest-claim-1"]').click({ force: true });
    await p.waitForTimeout(1200);
    const mood = await p.locator('[data-testid="iris"]').getAttribute("data-mood");
    check(posts.quest === 1 && mood !== "cheer", "a repeat claim sends its POST and Iris does not cheer", `mood ${mood}`);
    check(await count(p, ".gm-fly") === 1 && await count(p, ".gm-fly img") === 0, "a repeat claim flies no coins");
    await p.locator('button[data-testid="chest-tile"]').click();
    await p.waitForTimeout(1200);
    check(posts.chest === 1 && await count(p, '[data-testid="chest-ceremony"]') === 0, "a repeat chest claim opens no ceremony");
    await ctx.close();
  }

  // ── Everything claimed: the primary moves to Free play. ──
  console.log("\n══ every quest claimed ══");
  {
    const state = { home: home({ quests: quests().map((q) => ({ ...q, complete: true, claimed: true })), chest: { claimed: true, key: "xp2x", label: "Double Lumens for an hour" } }) };
    const { ctx, p } = await boot(b, { state });
    const keys = await primaryKeys(p);
    check(keys.gold.length === 1 && keys.pulse.length === 1, "with nothing left on the board there is still exactly one primary key", JSON.stringify(keys));
    check(await count(p, '[data-testid="free-play"] .gm-key--gold') === 1, "and it is in Free play");
    await p.waitForSelector('[data-testid="iris"][data-mood="groove"]', { timeout: 6000 }).catch(() => {});
    check(await p.locator('[data-testid="iris"]').getAttribute("data-mood") === "groove", "Iris grooves once every quest is in");
    await ctx.close();
  }

  // ── Both reads fail: an unknown is never a zero. ──
  console.log("\n══ both reads fail ══");
  {
    const { ctx, p } = await boot(b, { fail: true });
    await p.waitForTimeout(3500); // let the queries finish retrying
    const hud = await p.evaluate(() => ({
      lumens: document.querySelector('[data-testid="hud-lumens"]')?.textContent.trim(),
      lumensState: document.querySelector('[data-testid="hud-lumens"]')?.getAttribute("data-state"),
      level: document.querySelector('[data-testid="hud-level"]')?.textContent.trim(),
      streak: document.querySelector('[data-testid="hud-streak-n"]')?.textContent.trim(),
      board: document.querySelector('[data-testid="quest-board"]')?.textContent.replace(/\s+/g, " ").trim().slice(0, 140),
      rows: document.querySelectorAll('[data-testid^="quest-row-"]').length,
    }));
    check(hud.lumensState === "unknown" && !/\d/.test(hud.lumens ?? "0"), "Lumens are unknown, not 0", JSON.stringify(hud.lumens));
    check(!/^\d+$/.test(hud.level ?? "0") && !/^\d+$/.test(hud.streak ?? "0"), "level and streak are unknown, not 0", `${hud.level} / ${hud.streak}`);
    check(hud.rows === 0 && /couldn|could not|try again|reload/i.test(hud.board ?? ""), "the board says it could not load instead of showing an empty day", hud.board);
    check(await count(p, '[data-testid="streak-risk"]') === 0, "no streak warning while today is unknown");
    await ctx.close();
  }

  // ── The level-up ceremony: once per level, from the app-wide reward queue. ──
  // The watcher compares /api/progress with a per-student high-water mark in localStorage.
  // Seed the mark one level below the fixture's (7), once per tab: an init script runs again
  // on reload, and re-seeding there would hide exactly the replay this block is looking for.
  const oneLevelBehind = () => {
    if (sessionStorage.getItem("zz_seeded")) return;
    sessionStorage.setItem("zz_seeded", "1");
    localStorage.setItem("eyebot_rw_tiers_v2_S001", JSON.stringify({ level: 6, lumenTier: 20 }));
  };
  console.log("\n══ a level-up ══");
  {
    const { ctx, p } = await boot(b, { init: oneLevelBehind });
    const banner = p.locator('[data-testid="reward-banner"]');
    const opened = await banner.waitFor({ state: "visible", timeout: 6000 }).then(() => true, () => false);
    check(opened, "crossing a level opens the ceremony");
    if (opened) {
      const seen = await banner.evaluate((d) => ({ modal: d.matches(":modal"), kind: d.dataset.kind, text: d.textContent.replace(/\s+/g, " ").trim() }));
      check(seen.modal && seen.kind === "level-up", "it is a modal dialog of kind level-up", JSON.stringify(seen));
      const at = await offCentre(p);
      check(centred(at), "it opens in the middle of the screen", JSON.stringify(at));
      check(/Level 7/.test(seen.text) && /Practitioner/.test(seen.text), "it names the new level and its rank in words", seen.text);
      await banner.getByRole("button", { name: "Continue" }).click({ force: true });
      await banner.waitFor({ state: "detached", timeout: 4000 }).catch(() => {});
      check(await count(p, '[data-testid="reward-banner"]') === 0, "Continue closes it");
      await p.waitForTimeout(1200);
      check(await count(p, '[data-testid="reward-banner"]') === 0, "and it does not come back");
    }
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForSelector('[data-testid="quest-row-2"]', { timeout: 15000 });
    await p.waitForTimeout(2500);
    check(await count(p, '[data-testid="reward-banner"]') === 0, "a reload on the same level replays nothing");
    await ctx.close();
  }
  {
    const { ctx, p } = await boot(b, { init: oneLevelBehind, extra: { reducedMotion: "reduce" } });
    const banner = p.locator('[data-testid="reward-banner"]');
    const opened = await banner.waitFor({ state: "visible", timeout: 6000 }).then(() => true, () => false);
    check(opened, "under reduced motion the level-up is still announced");
    if (opened) {
      const moving = await banner.evaluate((d) => [d, ...d.querySelectorAll("*")].map((e) => getComputedStyle(e).animationName).filter((n) => n && n !== "none"));
      check(moving.length === 0, "and nothing in it animates", moving.join(", "));
    }
    await ctx.close();
  }

  // ── A small laptop: with no quest to claim PLAY is the key, and its card once cut it in half;
  //    and today's flame once stood on the words THIS WEEK. ──
  console.log("\n══ small laptops ══");
  {
    const { ctx, p } = await boot(b, { viewport: { width: 1366, height: 768 }, extra: { reducedMotion: "reduce" } });
    await ctx.route("**/api/home", (r) => r.fulfill(J({ error: "down" }, 500)));
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForSelector('[data-testid="free-play-primary"]', { timeout: 20000 });
    await onLaptops(p, async (at) => {
      const play = await p.evaluate(() => {
        const key = document.querySelector(".hl-mode__play"), box = (e) => e.getBoundingClientRect();
        return { plate: Math.round(box(key.closest(".hl-mode").querySelector(".hl-mode__plate")).top - box(key).bottom), top: Math.round(box(key).top - box(key.closest(".hl-mode")).top) };
      });
      check(play.plate >= 0 && play.top >= 0, `${at}: the PLAY key is whole on its card`, JSON.stringify(play));
      const lit = await covered(p, ".hl-plate__h", ".gm-week img, .gm-week svg");
      check(lit.length === 0, `${at}: today's flame stands clear of THIS WEEK`, lit.join(" | "));
    });
    await ctx.close();
  }

  // ── The HUD's plate, on a phone and a laptop. ──
  console.log("\n══ the HUD plate ══");
  for (const [tag, viewport, extra] of [
    ["phone 390x844", { width: 390, height: 844 }, { hasTouch: true, isMobile: true }],
    ["laptop 1440x600", { width: 1440, height: 600 }, {}],
  ]) {
    const { ctx, p } = await boot(b, { viewport, extra });
    const plate = () => p.evaluate(() => {
      const hud = document.querySelector('[data-testid="hud"]');
      const cs = getComputedStyle(hud, "::before");
      return { top: Math.round(hud.getBoundingClientRect().top), opacity: cs.opacity, bg: cs.backgroundColor,
        edge: cs.borderBottomWidth, room: document.documentElement.scrollHeight - innerHeight };
    });
    const atTop = await plate();
    check(atTop.room > 40, `${tag}: Home scrolls, so the plate has something to cover`, `${atTop.room}px of scroll`);
    check(atTop.opacity === "0", `${tag}: at the top the HUD stands bare on the scene`, JSON.stringify(atTop));
    await p.evaluate(() => window.scrollTo(0, 240));
    await p.waitForTimeout(500);
    const scrolled = await plate();
    check(scrolled.opacity === "1" && !/rgba\(0, 0, 0, 0\)|transparent/.test(scrolled.bg) && scrolled.edge === "3px" && scrolled.top === 0,
      `${tag}: scrolled, the HUD stays on top with an opaque plate and an ink edge behind it`, JSON.stringify(scrolled));
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.waitForTimeout(500);
    check((await plate()).opacity === "0", `${tag}: back at the top, the plate goes`);
    await ctx.close();
  }

  // ── The live flame and bolt: a bounded bob, then rest. ──
  console.log("\n══ the HUD's live objects ══");
  {
    const { ctx, p } = await boot(b);
    const live = () => p.evaluate(() => [...document.querySelectorAll('[data-testid="hud"] [data-live="true"]')]
      .map((e) => e.getAnimations().map((a) => ({ name: a.animationName, iterations: a.effect.getTiming().iterations, state: a.playState }))));
    const first = await live();
    check(first.length === 2 && first.every((a) => a.length === 1 && Number.isFinite(a[0].iterations) && a[0].iterations <= 4),
      "the boost bolt and the streak flame each run one bounded bob (4 at most), never an endless loop", JSON.stringify(first));
    await p.waitForTimeout(10_500);
    const later = await live();
    check(later.every((a) => a.every((x) => x.state !== "running")), "within about 11 s both have come to rest", JSON.stringify(later));
    await ctx.close();
  }

  // ── Reduced motion: loops stop, clocks do not. ──
  console.log("\n══ reduced motion ══");
  {
    const { ctx, p } = await boot(b, { extra: { reducedMotion: "reduce" } });
    const still = await p.evaluate(() => [...document.querySelectorAll('[data-testid="hud"] .gm-pill__obj')]
      .flatMap((e) => e.getAnimations().map((a) => a.animationName)));
    check(still.length === 0, "under reduced motion the HUD's flame and bolt never move", still.join(", "));
    const t1 = await p.locator('[data-testid="boost-timer"]').innerText();
    await p.waitForTimeout(2300);
    const t2 = await p.locator('[data-testid="boost-timer"]').innerText();
    check(/^\d+:\d\d$/.test(t1) && t1 !== t2, "the boost countdown keeps ticking under reduced motion", `${t1} → ${t2}`);
    await ctx.close();
  }
} catch (e) {
  bad(`harness crashed: ${e?.stack ?? e}`);
} finally {
  await b.close();
}
if (failed) { console.error(`\n${failed} Home lobby check(s) failed`); process.exit(1); }
console.log("\nHome lobby: all checks passed");
