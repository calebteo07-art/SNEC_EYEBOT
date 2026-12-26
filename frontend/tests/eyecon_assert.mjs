/* Eyecon feature harness — the mandatory unskippable first-login gate, unlimited edit-anytime
   re-editing, instant Studio preview, and surface restriction. The Studio screen itself
   ("Player Select") is held by studio_assert.mjs; this one holds the gate and the surfaces
   around it. Serve the standalone build on
   :3000 first (scripts/start-harness.sh serve), then:
     node frontend/tests/eyecon_assert.mjs http://127.0.0.1:3000
   Uses the shared Playwright mocks; overrides the avatar route per test to drive customized. */
import { chromium } from "playwright";
import { J, student, avatarConfig, seededContext } from "./_mocks.mjs";

const BASE = process.argv[2] || "http://127.0.0.1:3000";
const ok = (m) => console.log(`PASS: ${m}`);
const fail = (m) => { console.error(`FAIL: ${m}`); process.exitCode = 1; };

const browser = await chromium.launch();

/** A seeded student context whose /api/avatar reports the given `customized` flag. */
async function studentCtx(customized) {
  const ctx = await seededContext(browser, BASE, { ...student }, { width: 402, height: 880 });
  await ctx.route("**/api/avatar", (r) => r.request().method() === "PUT"
    ? r.fulfill(J({ config: avatarConfig }))
    : r.fulfill(J({ config: avatarConfig, axes: {}, portrait_status: "none", portrait_url: null, customized })));
  return ctx;
}

// ── A) MANDATORY GATE: a never-customized student who has already taken the tour is forced
//        into the welcome Studio and cannot reach any feature page until they save.
//        (seededContext seeds eyebot_tour_seen="true", so this student is past the tour —
//        see A2 for the stage before it.) ──────────────────────────────────────────────
{
  const ctx = await studentCtx(false);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
  await p.waitForURL(/\/studio\?welcome=1/, { timeout: 12000 }).catch(() => {});
  if (/\/studio\?welcome=1/.test(p.url())) ok("gate — uncustomized student on /dashboard is forced to /studio?welcome=1");
  else fail(`gate — uncustomized student was NOT forced to Studio (url=${p.url()})`);

  // and a different feature page is equally blocked
  await p.goto(`${BASE}/leaderboard`, { waitUntil: "networkidle" });
  await p.waitForURL(/\/studio/, { timeout: 12000 }).catch(() => {});
  if (/\/studio/.test(p.url())) ok("gate — uncustomized student cannot reach /leaderboard either");
  else fail(`gate — uncustomized student reached /leaderboard (url=${p.url()})`);

  // B) the welcome Studio has NO skip/escape — Save is the only way out.
  await p.goto(`${BASE}/studio?welcome=1`, { waitUntil: "networkidle" });
  await p.waitForSelector("main.ps .ps-slot[data-ref]", { timeout: 12000 });
  // Player Select: on a first login the EyeBot chip is not a link and there is no Back.
  if ((await p.locator("main.ps a[href]").count()) === 0) ok("gate — the welcome Studio has no link out (no Back, the chip is not a link)");
  else fail("gate — the welcome Studio carries a link out");
  if ((await p.locator(".studio-skip").count()) === 0) ok("gate — welcome Studio has no 'Skip for now' escape");
  else fail("gate — a Skip button still exists in the welcome Studio");
  if ((await p.locator("text=Skip for now").count()) === 0) ok("gate — no 'Skip for now' copy anywhere");
  else fail("gate — 'Skip for now' copy still present");
  await ctx.close();
}

// ── A2) ORDER: the tour comes BEFORE the Studio. A never-customized student who has not yet
//        seen the tour is left on /dashboard to take it; the Studio gate waits its turn. ───
{
  const ctx = await studentCtx(false);
  // seededContext seeds eyebot_tour_seen="true"; drop it so this student is genuinely
  // pre-tour. Init scripts run in the order they were added, so this lands after the seed.
  await ctx.addInitScript(() => { try { localStorage.removeItem("eyebot_tour_seen"); } catch {} });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
  await p.waitForTimeout(2500);
  if (new URL(p.url()).pathname === "/homepage") ok("order — uncustomized, untoured student stays on /dashboard for the tour");
  else fail(`order — uncustomized, untoured student was yanked off the tour hub (url=${p.url()})`);
  if ((await p.locator('[data-testid="tour"]').count()) === 1) ok("order — the first-run tour fires before the Studio gate");
  else fail("order — the first-run tour did not fire before the Studio gate");
  await ctx.close();
}

// ── C) LIBRARY PICK: the Studio is a fixed preset roster ("Player Select", 2026-12-17) —
//        tapping a slot puts that one pre-baked look on the stage and arms the gold key. ──
{
  const ctx = await studentCtx(false);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/studio?welcome=1`, { waitUntil: "networkidle" });
  await p.waitForSelector("main.ps .ps-slot[data-ref]", { timeout: 12000 });
  const cards = await p.locator(".ps-slot[data-ref]").count();
  if (cards > 50) ok(`library — the roster renders the full pre-generated tile set (${cards} slots)`);
  else fail(`library — roster too small (${cards} slots)`);

  // C2) ROSTER CULL 2026-07-28 (design-locks REFINE): the retired looks must not render a card,
  // and the renamed accessory must serve real art. Asserted on the real page rather than the
  // catalog alone — a stale copy of PORTRAIT_TILES or a missed file rename shows up here as a
  // ghost card or a 404 tile, neither of which the Python parity test can see.
  const RETIRED = ["mouth/laugh", "mouth/ooh", "lashes/cyber", "lashes/glam", "lashes/natural",
                   "accessory/sparkles"];
  const ghosts = [];
  for (const ref of RETIRED) {
    if ((await p.locator(`.ps-slot[data-ref="${ref}"]`).count()) > 0) ghosts.push(ref);
  }
  const spectacles = await p.locator('.ps-slot[data-ref^="glasses/"]').count();
  if (ghosts.length === 0 && spectacles === 0) ok("roster — retired looks (all spectacles, laugh, ooh, cyber, glam, natural) are gone");
  else fail(`roster — retired looks still on the gallery (ghosts=${JSON.stringify(ghosts)} spectacles=${spectacles})`);

  // The rename is only real if the label changed AND the art moved with it. Labels are read as
  // text, not innerText: three of the four groups sit in hidden tab panels. ("Sparkle eye" is
  // the one sparkle left since Player Select gave every look a two-word name.)
  const labels = await p.locator(".ps-slot__tag").allTextContents();
  const sparkly = labels.filter((t) => /^sparkles?\b/i.test(t.trim()));
  const fairy = await p.locator('.ps-slot[data-ref="accessory/fairyDust"] .ps-slot__tag').textContent().catch(() => "");
  const tileOk = (await p.request.get(`${BASE}/avatar/tiles/accessory/fairyDust.webp`)).status();
  if (sparkly.length === 1 && /fairy dust/i.test(fairy) && tileOk === 200) {
    ok(`roster — one unambiguous "Sparkle" label; the accessory reads "${fairy}" and its art serves 200`);
  } else {
    fail(`roster — sparkle/sparkles still ambiguous (sparkly=${JSON.stringify(sparkly)} fairy="${fairy}" tile=${tileOk})`);
  }

  await p.locator('.ps-slot[data-ref="outfit/cape"]').click();
  await p.waitForTimeout(600);
  const heroCape = await p.locator('.ps-hero__img[src="/avatar/tiles/outfit/cape.webp"]').count();
  // The gold key is aria-disabled (never `disabled`) until there is something to save.
  const saveArmed = await p.locator(".ps-go:not([aria-disabled])").count();
  if (heroCape >= 1 && saveArmed >= 1) {
    ok("library — picking a slot puts that baked look on the stage and arms the gold key");
  } else {
    fail(`library — pick did not update the stage/gold key (stage=${heroCape} armed=${saveArmed})`);
  }
  await ctx.close();
}

// ── D) EDIT ANYTIME: a customized student CAN re-open the Studio and remix (no lock). ──
{
  const ctx = await studentCtx(true);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/studio`, { waitUntil: "networkidle" });
  await p.waitForSelector("main.ps .ps-slot[data-ref]", { timeout: 12000 }).catch(() => {});
  const cards = await p.locator(".ps-slot[data-ref]").count();
  if (/\/studio/.test(p.url()) && cards > 50) ok(`edit-anytime — customized student re-opens /studio (the roster renders ${cards} slots, no bounce)`);
  else fail(`edit-anytime — customized student could NOT re-open /studio (url=${p.url()} cards=${cards})`);

  // E) …and a customized student navigates the app normally (not gated). NB: /dashboard is
  // itself an INTENTIONAL next.config redirect to /homepage (the home route rename), so landing
  // there is the pass — the thing under test is that the Studio gate does NOT bounce them.
  await p.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
  await p.waitForTimeout(400);
  if (new URL(p.url()).pathname === "/homepage") ok("edit-anytime — customized student reaches home normally (not gated)");
  else fail(`edit-anytime — customized student wrongly redirected off home (url=${p.url()})`);
  await ctx.close();
}

// ── F) HOME POPOVER: the customized Eyecon button opens change-password + log-out. ────
{
  const ctx = await studentCtx(true);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
  await p.waitForSelector('[data-testid="hud-profile"]', { timeout: 12000 });
  // the button renders the Eyecon composite (at least the body layer)
  if ((await p.locator('[data-testid="hud-profile"] .eyecon-layer').count()) >= 1) ok("home — top-right button renders the customized Eyecon");
  else fail("home — Eyecon button missing its avatar");
  await p.locator('[data-testid="hud-profile"]').click();
  await p.waitForSelector('[data-testid="account-menu"]', { timeout: 6000 });
  const pop = p.locator('[data-testid="account-menu"]');
  const hasPw = (await pop.locator("text=Change password").count()) >= 1;
  const hasOut = (await pop.locator("text=Log out").count()) >= 1;
  if (hasPw && hasOut) ok("home — Eyecon popover shows Change password + Log out");
  else fail(`home — popover missing items (pw=${hasPw} logout=${hasOut})`);

  // edit-anytime: the popover offers an "Edit Eyecon" entry (students included) that opens the Studio.
  const hasEdit = (await pop.locator("text=Edit Eyecon").count()) >= 1;
  if (hasEdit) ok("home — Eyecon popover offers 'Edit Eyecon' for the student (edit anytime)");
  else fail("home — 'Edit Eyecon' entry missing for the student");
  await pop.locator("text=Edit Eyecon").click();
  await p.waitForURL(/\/studio/, { timeout: 12000 }).catch(() => {});
  if (/\/studio/.test(p.url())) ok("home — 'Edit Eyecon' routes the student into /studio (no lock)");
  else fail(`home — 'Edit Eyecon' did not open /studio (url=${p.url()})`);
  await ctx.close();
}

// ── G) LEADERBOARD has no "Edit Eyecon/Selena" control (re-customization is gone). ─────
{
  const ctx = await studentCtx(true);
  // rank-1 carries a STALE portrait_url (the retired 3D-portrait cache) alongside a real
  // avatar_config: the composited Eyecon is canonical now, so the board must render the
  // config-driven composite and IGNORE the stale portrait (regression: it used to win).
  const STALE_PORTRAIT = "https://cdn.example/stale-retired-portrait.webp";
  // The three share one league (Volt), so each is a ship in a lane, a row in the cohort, and
  // Aisha is my rival in the duel: every League surface that draws an Eyecon gets one of them.
  const LEAGUE = { division: 2, rank_delta: null };
  await ctx.route("**/api/leaderboard*", (r) => r.fulfill(J({
    entries: [
      { rank: 1, name: "Aisha R.", role: "OT", xp: 12480, xp_total: 40000, level: 24, streak_days: 31, avatar_config: { topper: "crown", background: "galaxy" }, portrait_url: STALE_PORTRAIT, is_you: false, ...LEAGUE },
      { rank: 2, name: "You", role: "OA", xp: 7660, xp_total: 24000, level: 17, streak_days: 9, avatar_config: { background: "peach" }, portrait_url: null, is_you: true, ...LEAGUE },
      // A brand-new, never-customized account (null avatar_config) — must render the polished
      // default mascot, NOT the misregistered axis composite that looked distorted on the board.
      { rank: 3, name: "New Grad", role: "OA", xp: 0, xp_total: 0, level: 1, streak_days: 0, avatar_config: null, portrait_url: null, is_you: false, ...LEAGUE },
    ],
    you_hidden: false, display_name: null, you_would_be_rank: null, roles: ["OA", "OT"],
    division: 2, division_name: "Volt", division_multiplier: 1.1, division_multipliers: [1, 1.1, 1.25, 1.5, 2],
    pool_size: 3, promote_count: 2,
  })));
  const p = await ctx.newPage();
  await p.goto(`${BASE}/leaderboard`, { waitUntil: "networkidle" });
  // Every face is read once the screen is at rest (the once-a-day opening flies the ships in).
  await p.waitForSelector('[data-testid="league-root"][data-phase="settled"]', { timeout: 20000 }).catch(() => {});
  if ((await p.locator('[data-testid="edit-selena"]').count()) === 0) ok("leaderboard — no legacy edit-selena control");
  else fail("leaderboard — an edit-selena control still exists");
  // The League is on the game shell now, whose account sheet carries "Edit Eyecon" on every
  // tab (section F holds Home to it). What must stay gone is an edit control on the board.
  const board = p.locator('[data-testid="league-root"]');
  if ((await board.count()) === 1 && (await board.locator("text=Edit Selena").count()) === 0 && (await board.locator("text=Edit Eyecon").count()) === 0) {
    ok("leaderboard — no 'Edit Eyecon/Selena' copy on the board");
  } else fail("leaderboard — 'Edit' Eyecon/Selena copy still present on the board (or the board never rendered)");

  // Task 6 + regression: rank-1 has topper:"crown" AND a stale portrait_url. The <Eyecon>
  // composite must render the crown topper overlay layer from avatar_config, and must NOT
  // fall back to the stale retired portrait image.
  // Every surface the League draws a face on: the duel's pilots, the lane tags, the ships'
  // ports and the cohort rows. Each is checked to have painted, so a surface that silently
  // stops drawing faces cannot hide behind the others.
  const SURFACES = { pilots: ".du-pilot", "lane tags": ".du-tag__face", ships: ".du-ship__port", "cohort rows": ".du-row__face" };
  const srcs = [];
  for (const [name, sel] of Object.entries(SURFACES)) {
    const got = await p.locator(`${sel} .eyecon-layer`).evaluateAll((els) => els.map((e) => e.getAttribute("src")));
    if (got.length) ok(`leaderboard — the ${name} draw Eyecons`);
    else fail(`leaderboard — the ${name} (${sel}) draw no Eyecon`);
    srcs.push(...got);
  }
  if (!srcs.length) fail("leaderboard — no Eyecon portraits rendered on any League surface");
  if (srcs.some((s) => (s ?? "").includes("/avatar/overlay/topper/crown.webp"))) {
    ok("leaderboard — Eyecon composite renders the customized topper layer from avatar_config");
  } else {
    fail(`leaderboard — composite topper layer not rendered (srcs=${JSON.stringify(srcs)})`);
  }
  if (!srcs.some((s) => (s ?? "") === STALE_PORTRAIT)) {
    ok("leaderboard — stale retired portrait_url is ignored (composite wins)");
  } else {
    fail("leaderboard — a stale portrait_url is still rendered instead of the composite");
  }
  // Regression (the reported bug): a never-customized entry renders the polished iris.png
  // mascot, not the distorted axis composite (a small misregistered eye on a blank body).
  if (srcs.some((s) => (s ?? "").endsWith("/brand/iris.png"))) {
    ok("leaderboard — a never-customized entry renders the iris.png default mascot");
  } else {
    fail(`leaderboard — un-customized entry did not render iris.png (srcs=${JSON.stringify(srcs)})`);
  }
  await ctx.close();
}

// ── H) ACCOUNT RESET: logging out purges the per-account onboarding flag (and, with it, the
//        persisted query cache) so the NEXT account on this browser gets a genuine first run —
//        the mandatory Studio gate + tour, not the previous student's leaked customized flag. ──
{
  const ctx = await studentCtx(true);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
  await p.waitForSelector('[data-testid="hud-profile"]', { timeout: 12000 });
  await p.evaluate(() => localStorage.setItem("eyebot_tour_seen", "true"));
  await p.locator('[data-testid="hud-profile"]').click();
  await p.waitForSelector('[data-testid="account-menu"]', { timeout: 6000 });
  await p.locator('[data-testid="account-menu"]').locator("text=Log out").click();
  const cleared = await p
    .waitForFunction(() => localStorage.getItem("eyebot_tour_seen") === null, { timeout: 8000 })
    .then(() => true).catch(() => false);
  if (cleared) ok("account-reset — logout clears eyebot_tour_seen (next account gets a genuine first run)");
  else fail("account-reset — eyebot_tour_seen survived logout (per-account onboarding would leak)");
  await ctx.close();
}

await browser.close();
if (process.exitCode) console.error("\neyecon_assert: FAILURES above");
else console.log("\neyecon_assert: all gate/lock/preview/surface assertions passed");
