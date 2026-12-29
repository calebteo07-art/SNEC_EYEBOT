/* The Crafted toy quality gate (mega prompt section 7; docs/design-locks.md 2026-12-14).
 *
 * Every route in CRAFT_ROUTES is audited on phone, phone landscape, tablet and laptop, and
 * fails on any of: text under 12px or thin small text, an axe-core WCAG 2.2 AA violation,
 * a control label wrapping to a second line, sideways document overflow, an interactive
 * element with no visible focus ring on a keyboard pass, a tap target under 24px (44px on
 * a coarse pointer), a running animation on a non-compositor property, rAF under 24 fps at
 * 4x CPU throttle on the phone, a font outside the three, a console error on load, or an
 * Impeccable slop finding. METADATA_ROUTES (every route) must carry a title, description
 * and share image.
 *
 * A screen joins CRAFT_ROUTES the day it migrates; legacy screens are not held to this
 * until then. Run: node frontend/tests/craft_gate_assert.mjs http://127.0.0.1:3000
 *
 * CRAFT_GATE_CANARY=1 plants one violation per check into each page and passes only if
 * every check then FAILS: the proof that a green run is not a check that stopped biting. */
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { J, progress, student, admin, seededContext, streakDetailFor, weekdaysBefore } from "./_mocks.mjs";
import { impeccableBrowserBundle } from "./_impeccable.mjs";
import { routeLeague, seedLeague } from "./_league_fixtures.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
const CANARY = process.env.CRAFT_GATE_CANARY === "1";
const CRAFT_ROUTES = ["/craft", "/homepage", "/chat", "/cases", "/cases/C001/talk", "/flashcards", "/leaderboard", "/vision", "/cases/day", "/studio"];
/* The League (docs/design-locks.md, "Starlane Duel", AC16): race at every size, hold on a laptop,
   monday and ember on a phone. Each board is the approved mock's (_league_fixtures.mjs), and
   today's opening is marked as played, so the audit is of the settled screen and never of the
   once-a-day opening mid-flight. The League's routes are set on that context alone, so no other
   route's audit ever meets the Monday result. */
const league = (view) => ({
  setup: async (ctx) => { await routeLeague(ctx, view); await seedLeague(ctx, view); },
  enter: (page) => page.waitForSelector('[data-testid="league-root"][data-phase="settled"]', { timeout: 30000 }),
});
/* Flashcards opens on the deck pick with the curtains shut; a round is where the time goes.
   The marquee's dare is drawn at random, so it is pinned, with Math.random, before the app
   loads: every run audits the same screen. The deck is _mocks.mjs's two cards: an easy
   single-answer card, then one that asks for my reason. */
const FLASH_PIN = () => {
  Math.random = () => 0.42;
  try { localStorage.setItem("eyebot_flash_taunt", "3"); } catch {}
};
async function flashRound(page) {
  await page.locator('[data-testid="flash-start"]').click({ force: true }); // it pulses for ever
  await page.waitForSelector('[data-testid="flash-round"][data-phase="ask"]', { timeout: 20000 });
}
async function flashVerdict(page) {
  await flashRound(page);
  await page.locator('[data-testid="flash-option"]').first().click();
  await page.waitForSelector('[data-testid="flash-advance"]:not([disabled])', { timeout: 10000 });
}
/* A screen that opens on one state and is used in another is audited in both. The Tutor opens
   on its greeting; the thread (a sticky note, a circled nudge, Iris's bubble, NEW CHAT) is
   where a student spends the time, and none of it is in the DOM at load. `enter` drives the
   page there with /api/chat mocked: no audit ever reaches a model. */
const CRAFT_STATES = [{
  route: "/chat",
  state: "thread",
  enter: async (page) => {
    await page.context().route("**/api/chat", (r) => r.fulfill({
      status: 200, contentType: "text/event-stream",
      body: `data: ${JSON.stringify({ text: "💭 Good one. Before I tell you: what do you think the eye pushes back with?" })}\n\ndata: [DONE]\n\n`,
    }));
    await page.locator('[data-testid="tutor-field"]').fill("How do I measure IOP?");
    // The armed key bounces, so it is never "stable": press it where it is.
    await page.locator('[data-testid="tutor-ask"]').click({ force: true });
    await page.waitForSelector('[data-testid="tutor-turn"]', { timeout: 20000 });
    // The first question's reward opens over the board once the reply ends: close it, or the
    // audit would be of the reward and an inert page behind it.
    const reward = page.locator('[data-testid="reward-banner"]');
    await reward.waitFor({ timeout: 6000 }).catch(() => {});
    if (await reward.count()) await reward.getByRole("button", { name: "Continue" }).click({ force: true }).catch(() => {});
    await page.waitForFunction(() => !document.querySelector('[data-testid="reward-banner"]'), null, { timeout: 10000 });
    // Let the note's slap, Iris's hop and the coins finish: the audit is of the resting thread.
    await page.waitForTimeout(1600);
  },
}, {
  /* The voice consult opens on its card; the room (the patient under the lamp, the caption
     plate, the keys, the clipboard) is where the consult happens. A scripted speech layer is
     planted before the app loads (the seam lib/speech.ts reads), so the audit neither asks for
     a microphone nor speaks: it stands on "your turn, listening". */
  route: "/cases/C001/talk",
  state: "consult",
  init: () => {
    window.__eyebotSpeech = {
      canListen: true, canSpeak: true,
      voices: () => [],
      prime() {},
      listen: () => ({ stop() {} }),
      speak: (_text, o) => { setTimeout(() => o.onEnd(true), 0); return { stop() {} }; },
    };
  },
  enter: async (page) => {
    await page.locator('[data-testid="start-key"]').click({ force: true });
    await page.waitForSelector('[data-testid="consult"][data-floor="you"][data-listening="true"]', { timeout: 20000 });
    await page.waitForTimeout(600);
  },
}, {
  route: "/flashcards",
  state: "round",
  init: FLASH_PIN,
  enter: async (page) => {
    await flashRound(page);
    await page.waitForTimeout(1200); // the curtains' pull and the board's drop
  },
}, {
  route: "/flashcards",
  state: "verdict",
  init: FLASH_PIN,
  enter: async (page) => {
    await flashVerdict(page);
    await page.waitForTimeout(900); // the flip and the coins to the pot
  },
}, {
  route: "/flashcards",
  state: "curtain call",
  init: FLASH_PIN,
  enter: async (page) => {
    await flashVerdict(page);
    await page.locator('[data-testid="flash-advance"]').click({ force: true });
    await page.waitForSelector('[data-testid="flash-round"][data-phase="ask"]', { timeout: 10000 });
    await page.locator('[data-testid="flash-option"]').first().click();
    await page.locator('[data-testid="flash-reason"]').fill("Irrigation dilutes and removes the chemical.");
    await page.locator('[data-testid="flash-reveal-model"]').click({ force: true });
    await page.waitForSelector('[data-testid="flash-advance"]:not([disabled])', { timeout: 10000 });
    await page.locator('[data-testid="flash-advance"]').click({ force: true });
    await page.waitForSelector('[data-testid="flash-results"][data-payout="paid"]', { timeout: 15000 });
    // Achievements queue over the call (a first deck, then a perfect one): close each, or the
    // audit is of a banner and an inert page behind it.
    const reward = page.locator('[data-testid="reward-banner"]');
    for (let i = 0; i < 5; i++) {
      if (!(await reward.waitFor({ timeout: 2500 }).then(() => true, () => false))) break;
      await reward.getByRole("button", { name: "Continue" }).click({ force: true }).catch(() => {});
      await page.waitForFunction(() => !document.querySelector('[data-testid="reward-banner"]'), null, { timeout: 10000 });
    }
    await page.waitForTimeout(1600); // the bow, the tally and the confetti
  },
}, {
  /* Type mode (the type-mode amendment, 2026-12-15): its card, and the room typed. The typed
     room is audited where it is busiest: the script with a line each way, Iris's grade card in
     it, the next hands key up, and the compose row under it. Nothing listens or speaks. */
  route: "/cases/C001/talk?mode=type",
  state: "card",
}, {
  route: "/cases/C001/talk?mode=type",
  state: "typed",
  enter: async (page) => {
    const ctx = page.context();
    const J = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    await ctx.route("**/api/cases/C001/observe", (r) => {
      const sent = JSON.parse(r.request().postData() || "{}");
      return r.fulfill(J({ newly_satisfied: sent.already_ticked?.includes(1) || sent.focus_step ? [] : [1] }));
    });
    await ctx.route("**/api/cases/C001/action", (r) => r.fulfill(J({
      verdict: "partial", covered: ["Three readings for each eye"], missing: ["Cleans the chin rest first"],
      model_answer: "Clean the chin rest, align the patient, take three readings for each eye.", coaching: "Say how you clean the chin rest.",
    })));
    const field = page.locator('[data-testid="type-field"]');
    await page.locator('[data-testid="start-key"]').click({ force: true });
    await page.waitForSelector('[data-testid="consult"][data-floor="you"]', { timeout: 20000 });
    await field.fill("Good morning, may I have your full name and NRIC?");
    await field.press("Enter");
    await page.waitForSelector('[data-testid="hand-s2"]', { timeout: 20000 });
    await page.locator('[data-testid="hand-s2"]').click({ force: true });
    await page.waitForSelector('[data-testid="consult"][data-floor="examiner"]', { timeout: 10000 });
    await field.fill("I align the patient on the chin rest and take three readings for each eye");
    await field.press("Enter");
    await page.waitForSelector('[data-testid="log"] [data-testid="grade-card"]', { timeout: 10000 });
    await page.waitForSelector('[data-testid="hand-s3"]', { timeout: 10000 });
    await page.waitForTimeout(600);
  },
}];
/* The check-in (docs/design-locks.md, "Tap in at the Iris Line") opens on today's question and
   is left on its answer: the board's verdict, an open and a shut lane, the lit stop, ALL ABOARD.
   `setup` pins the clock to a Monday and serves progress for that day (the line reads only a
   payload holding today) and a wrong pick, so every lane state is on screen at once. The day is
   pinned because the line's shape is the calendar's: on the real date the gate audited a
   different line each day, and went red on 2026-12-21, when a Monday's tap-in lit 20/20 Vision
   right after Sunday's narrow rest stop. checkin_gate_assert covers the other six days. */
const CHECKIN_DAY = "2026-12-21";
const checkinSetup = async (ctx) => {
  const today = CHECKIN_DAY;
  await ctx.clock.setFixedTime(new Date(`${today}T09:30:00+08:00`));
  await ctx.route("**/api/progress", (r) => r.fulfill(J({
    ...progress, streak_detail: streakDetailFor(today, weekdaysBefore(today, 9), 9, 1),
  })));
  await ctx.route("**/api/checkin/answer", (r) => r.fulfill(J({
    correct: false, correct_answer: "Epithelium", feedback: "The epithelium regenerates rapidly, within 24 to 48 hours.",
  })));
};
const checkinLanes = (page) => page.waitForSelector("button.ci-lane", { timeout: 20000 });
CRAFT_STATES.push({
  route: "/checkin",
  state: "question",
  setup: checkinSetup,
  enter: async (page) => { await checkinLanes(page); await page.waitForTimeout(600); },
}, {
  route: "/checkin",
  state: "answered",
  setup: checkinSetup,
  enter: async (page) => {
    await checkinLanes(page);
    await page.locator("button.ci-lane").nth(1).click({ force: true });
    await page.waitForSelector(".ci-go", { timeout: 15000 });
    await page.waitForTimeout(1400); // the lanes swing, the train rolls in: audit the resting state
  },
});
/* The League's other states, each only where AC16 asks for it (`vps`). */
CRAFT_STATES.push(
  { route: "/leaderboard", state: "hold", vps: ["laptop"], ...league("hold") },
  { route: "/leaderboard", state: "monday", vps: ["phone"], ...league("monday") },
  { route: "/leaderboard", state: "ember", vps: ["phone"], ...league("ember") },
);
/* "After hours" (docs/design-locks.md, "404, error and empty states"): the 404, the crash, a door
   card failed and empty, a slip and the staff note. lost_assert drives every other failure; these
   are one of each piece. Breaking a read is what the audit is of, so `expects` names what that
   breakage itself logs: the path that was broken on purpose, or the crash's own lines. An error
   from anywhere else still fails. */
const down = (r) => r.fulfill(J({ detail: "down" }, 500));
const shows = (id) => (page) => page.waitForSelector(`[data-testid="${id}"]`, { timeout: 30000 });
CRAFT_STATES.push(
  { route: "/no/such/room", state: "404", enter: shows("lost"), expects: /\/no\/such\/room$/ },
  {
    route: "/homepage", state: "crash", enter: shows("crash"), expects: /^\[EyeBot [0-9A-F]{6}\]|^TypeError/,
    setup: (ctx) => ctx.route("**/api/home", (r) => r.fulfill(J({ quests: [null], chest: null, boost: null, league: null }))),
  },
  { route: "/cases", state: "failed", enter: shows("cases-failed"), expects: /\/api\/cases$/, setup: (ctx) => ctx.route("**/api/cases", down) },
  { route: "/cases", state: "empty", enter: shows("cases-empty"), setup: (ctx) => ctx.route("**/api/cases", (r) => r.fulfill(J({ cases: [] }))) },
  { route: "/leaderboard", state: "failed", enter: shows("league-failed"), expects: /\/api\/leaderboard$/, setup: (ctx) => ctx.route("**/api/leaderboard**", down) },
  // The line animates in first, like the other check-in states: audit it at rest.
  { route: "/checkin", state: "failed", enter: async (page) => { await shows("checkin-failed")(page); await page.waitForTimeout(600); }, expects: /\/api\/checkin\/question$/, setup: (ctx) => ctx.route("**/api/checkin/question", down) },
  { route: "/admin/no-such-page", state: "staff 404", user: admin, enter: shows("staff-note"), expects: /\/admin\/no-such-page$/ },
);
/* The first login (docs/design-locks.md, "Bring it into focus", 2026-12-29): the tour's chart, a
   wrong answer, the board answered, the last stop, and the forced password card before it.
   tour_assert walks the tour itself. */
const firstLogin = (mustChange) => async (ctx) => {
  await ctx.addInitScript(() => { try { localStorage.removeItem("eyebot_tour_seen"); } catch {} });
  await ctx.route("**/api/avatar", (r) => r.fulfill(J({ config: {}, axes: {}, customized: false })));
  if (mustChange) await ctx.route("**/api/auth/me", (r) => r.fulfill(J({ ...student, must_change: true })));
};
const tourTo = (keys) => async (page) => {
  await page.waitForSelector('[data-testid="tour-pinhole"]', { timeout: 30000 });
  for (const key of keys) await page.locator(`[data-testid="${key}"]`).click({ force: true });
  await page.waitForTimeout(1500); // the lens turns and the chart sharpens: audit the resting stop
};
const TO_BOARD = ["tour-pinhole", "tour-next", "tour-answer-0", "tour-next", "tour-ask-0"];
CRAFT_STATES.push(
  { route: "/homepage", state: "tour, chart", setup: firstLogin(false), enter: tourTo([]) },
  { route: "/homepage", state: "tour, wrong answer", setup: firstLogin(false), enter: tourTo(["tour-pinhole", "tour-next", "tour-answer-3"]) },
  { route: "/homepage", state: "tour, board", setup: firstLogin(false), enter: tourTo(TO_BOARD) },
  { route: "/homepage", state: "tour, your turn", setup: firstLogin(false), enter: tourTo([...TO_BOARD, "tour-next"]) },
  { route: "/homepage", state: "set your password", setup: firstLogin(true), enter: shows("password-card") },
);
/* The staff room (docs/design-locks.md, "The staff room", 2026-12-16): every /admin route, as an
   admin so Accounts and Audit render, waiting until the room has read its data. */
const roomReady = async (page) => {
  await page.waitForSelector('[data-testid="sr-room"] main h1', { timeout: 20000 });
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 20000 });
};
const STAFF_ROOM = ["/admin", "/admin/students", "/admin/students/S001", "/admin/topics", "/admin/accounts", "/admin/audit"]
  .map((route) => ({ route, user: admin, enter: roomReady }));
const SCREENS = [...CRAFT_ROUTES.map((route) => (route === "/flashcards" ? { route, init: FLASH_PIN }
  : route === "/leaderboard" ? { route, state: "race", ...league("race") } : { route })), ...CRAFT_STATES, ...STAFF_ROOM];
const METADATA_ROUTES = [
  "/", "/checkin", "/homepage", "/chat", "/cases", "/cases/C001/talk", "/flashcards",
  "/leaderboard", "/studio", "/admin", "/admin/students", "/admin/students/S001", "/admin/topics",
  "/admin/accounts", "/admin/audit", "/craft", "/vision", "/cases/day", "/no/such/room", "/admin/no-such-page",
];
const VIEWPORTS = [
  { tag: "phone", width: 390, height: 844, coarse: true },
  { tag: "phone-landscape", width: 844, height: 390, coarse: true },
  { tag: "tablet", width: 820, height: 1180, coarse: true },
  { tag: "laptop", width: 1440, height: 900, coarse: false },
];
const FONT_FAMILIES = /^(ctDisplay|ctText|ctCode)( Fallback)?$/;
/* Properties the compositor animates alone, plus the discrete ones a <dialog> needs. */
const COMPOSITOR = new Set(["transform", "opacity", "translate", "scale", "rotate", "overlay", "display", "visibility"]);

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const IMPECCABLE_JS = readFileSync(impeccableBrowserBundle(), "utf8");

const fails = [];
const ok = (m) => console.log("PASS:", m);
const check = (cond, msg, detail = []) => {
  if (cond) ok(msg);
  else { fails.push(msg); console.log("FAIL:", msg); for (const d of detail.slice(0, 12)) console.log("   ", d); }
};

/* ── 1. Metadata: read the server's HTML, as a crawler or a chat unfurl would. ── */
const titles = new Map();
for (const route of METADATA_ROUTES) {
  const html = await (await fetch(base + route, { headers: { Cookie: "eyebot_token=pw-harness" }, redirect: "manual" })).text();
  const meta = (attr, name) => html.match(new RegExp(`<meta[^>]+${attr}="${name}"[^>]+content="([^"]*)"`))?.[1] ?? "";
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
  titles.set(route, title);
  const missing = [
    !title && "title", !meta("name", "description") && "description",
    !/\/og\.png$/.test(meta("property", "og:image")) && "og:image",
    meta("name", "twitter:card") !== "summary_large_image" && "twitter:card",
  ].filter(Boolean);
  check(missing.length === 0, `${route} has title, description and share image`, missing);
}
const distinct = new Set([...titles.values()]);
check(distinct.size === METADATA_ROUTES.length, "every route has its own <title>", [...titles.entries()].map(([r, t]) => `${r}: ${t}`));

/* ── 2. The per-viewport audit. ── */
const b = await chromium.launch();
for (const { route, state, enter, init, setup, user, vps, expects } of SCREENS) {
  const name = state ? `${route} (${state})` : route;
  for (const vp of VIEWPORTS.filter((v) => !vps || vps.includes(v.tag))) {
    const at = `${name} @ ${vp.tag}`;
    const ctx = await seededContext(b, base, user ?? student, { width: vp.width, height: vp.height },
      vp.coarse ? { hasTouch: true, isMobile: true } : {});
    if (init) await ctx.addInitScript(init);
    if (setup) await setup(ctx);
    const page = await ctx.newPage();
    const errors = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(/^Failed to load resource/.test(m.text()) ? `${m.text()} ${m.location().url}` : m.text()); });
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(base + route, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    if (enter) await enter(page);
    // Settle: computed style read through a live transition reports a stale frame.
    await page.waitForTimeout(400);
    if (CANARY) await plantCanaries(page);

    const surprises = errors.filter((e) => !expects?.test(e));
    check(surprises.length === 0, `${at}: no console errors on load`, surprises);

    const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
    check(coarse === vp.coarse, `${at}: pointer is ${vp.coarse ? "coarse" : "fine"} as emulated`);

    const fonts = await page.evaluate(() => [...new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, "")))]);
    const strays = fonts.filter((f) => !/^(ctDisplay|ctText|ctCode)( Fallback)?$/.test(f));
    check(strays.length === 0, `${at}: only the three Crafted toy faces load`, strays);

    const text = await page.evaluate(() => {
      const bad = [];
      const firstFamily = new Set();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement;
        if (!el || !n.textContent.trim() || el.closest("script,style,noscript,[aria-hidden='true'],[hidden]")) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden") continue;
        const size = parseFloat(cs.fontSize);
        const weight = parseInt(cs.fontWeight, 10);
        const who = `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} "${n.textContent.trim().slice(0, 30)}"`;
        if (size < 12) bad.push(`${size}px ${who}`);
        else if (size < 16 && weight < 400) bad.push(`weight ${weight} at ${size}px ${who}`);
        firstFamily.add(cs.fontFamily.split(",")[0].trim().replace(/"/g, ""));
      }
      return { bad, families: [...firstFamily] };
    });
    check(text.bad.length === 0, `${at}: no text under 12px, no thin small text`, text.bad);
    const strayFamilies = text.families.filter((f) => !FONT_FAMILIES.test(f));
    check(strayFamilies.length === 0, `${at}: every text node is set in a Crafted toy face`, strayFamilies);

    await page.addScriptTag({ content: AXE });
    const axe = await page.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
      return r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
    });
    check(axe.length === 0, `${at}: axe-core WCAG 2.2 AA clean`, axe);

    // A label wraps when one of its text nodes spans two line boxes. (Measuring the whole
    // element would count the press-down face, which sits 5px above the button box.)
    const wrapped = await page.evaluate(() => [...document.querySelectorAll("button, [role=button], [role=tab], a.ct-btn, .ct-chip, .ct-badge")]
      .filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== "hidden")
      // Answer text comes from the question bank and may wrap; data-ct-answer marks that content.
      .filter((el) => !el.closest("[data-ct-answer]"))
      .filter((el) => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (!n.textContent.trim()) continue;
          if (n.parentElement.closest("[data-ct-answer]")) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          const tops = [...range.getClientRects()].filter((r) => r.width > 0).map((r) => r.top);
          if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > 4) return true;
        }
        return false;
      })
      .map((el) => `"${el.textContent.trim().slice(0, 40)}"`));
    check(wrapped.length === 0, `${at}: no button, chip or tab label wraps`, wrapped);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(overflow <= 0, `${at}: nothing scrolls sideways (${overflow}px)`);

    const min = vp.coarse ? 44 : 24;
    const small = await page.evaluate((min) => [...document.querySelectorAll("button, a[href], input, select, textarea, [role=tab], [tabindex]:not([tabindex='-1'])")]
      .filter((el) => el.getClientRects().length && !el.closest("[hidden],[inert],dialog:not([open])"))
      .map((el) => [el, el.getBoundingClientRect()])
      .filter(([, r]) => r.width > 0 && (r.width < min - 0.5 || r.height < min - 0.5))
      .map(([el, r]) => `${Math.round(r.width)}x${Math.round(r.height)} ${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30)}"`), min);
    check(small.length === 0, `${at}: tap targets at least ${min}px`, small);

    // Keyboard pass: every tabbable element takes focus in turn and shows a 2px ring.
    // An open modal dialog makes the page behind it inert, so only what is inside it counts.
    const tabbable = await page.evaluate(() => [...([...document.querySelectorAll("dialog:modal")].at(-1) ?? document).querySelectorAll("button, a[href], input, select, textarea, [tabindex]")]
      .filter((el) => el.tabIndex >= 0 && !el.disabled && el.getClientRects().length && !el.closest("[hidden],[inert],dialog:not([open])")).length);
    await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
    const seen = new Set();
    const ringless = [];
    for (let i = 0; i < tabbable + 2; i++) {
      await page.keyboard.press("Tab");
      const f = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const cs = getComputedStyle(el);
        const ring = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2;
        const key = el.id || `${el.tagName}:${(el.textContent || el.getAttribute("aria-label") || el.getAttribute("name") || "").trim().slice(0, 40)}:${Math.round(el.getBoundingClientRect().top + scrollY)}:${Math.round(el.getBoundingClientRect().left)}`;
        return { key, ring, label: `${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30)}"` };
      });
      if (!f) continue;
      seen.add(f.key);
      if (!f.ring) ringless.push(f.label);
    }
    check(ringless.length === 0, `${at}: every focused element shows a 2px focus ring`, ringless);
    check(seen.size >= tabbable, `${at}: the keyboard reaches all ${tabbable} tabbable elements (${seen.size})`);

    // Motion: at rest, and through an overlay opening.
    const paintBound = async () => page.evaluate((allowed) => document.getAnimations()
      .filter((a) => a.playState === "running")
      .flatMap((a) => {
        const props = a.transitionProperty ? [a.transitionProperty]
          : (a.effect?.getKeyframes?.() ?? []).flatMap((k) => Object.keys(k).filter((p) => !["offset", "easing", "composite", "computedOffset"].includes(p)));
        return props.filter((p) => !allowed.includes(p)).map((p) => `${a.animationName || a.transitionProperty}: ${p}`);
      }), [...COMPOSITOR]);
    const rest = await paintBound();
    const opener = page.getByRole("button", { name: "Open a modal" });
    let during = [];
    if (await opener.count()) {
      await page.keyboard.press("Escape");
      await opener.click();
      await page.waitForTimeout(40);
      during = await paintBound();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
    }
    check(rest.length + during.length === 0, `${at}: only compositor properties animate`, [...rest, ...during]);

    if (vp.tag === "phone") {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      const fps = (ms) => page.evaluate((ms) => new Promise((done) => {
        let frames = 0;
        const t0 = performance.now();
        const tick = (t) => { frames++; if (t - t0 < ms) requestAnimationFrame(tick); else done((frames * 1000) / (t - t0)); };
        requestAnimationFrame(tick);
      }), ms);
      if (CANARY) await page.evaluate(() => {
        const burn = () => { const t = performance.now(); while (performance.now() - t < 60); requestAnimationFrame(burn); };
        requestAnimationFrame(burn);
      });
      const atRest = await fps(1500);
      let moving = atRest;
      if (await opener.count()) {
        const measuring = fps(800);
        await opener.click();
        moving = await measuring;
        await page.keyboard.press("Escape");
        await page.waitForTimeout(400);
      }
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      check(atRest >= 24 && moving >= 24, `${at}: ≥ 24 fps at 4x CPU throttle (rest ${atRest.toFixed(0)}, opening ${moving.toFixed(0)})`);
    }

    // Impeccable's own browser build on the rendered page (no puppeteer needed).
    await page.addScriptTag({ content: IMPECCABLE_JS });
    // Page-level findings come from every stylesheet in the global bundle, which still carries
    // the legacy layers until each screen migrates; the craft source files are scanned file by
    // file in CI (npx impeccable detect) instead. Element findings are this route's own.
    const slop = await page.evaluate(() => {
      const groups = window.impeccableDetect?.();
      if (!Array.isArray(groups)) return ["detector did not load"];
      return groups.filter((g) => !g.isPageLevel && !g.isHidden).flatMap((g) => g.findings
        .filter((f) => !f.advisory)
        .map((f) => `${f.type} (${f.detail}) at ${g.selector}`));
    });
    check(slop.length === 0, `${at}: Impeccable finds no slop`, slop);

    await ctx.close();
  }

  // Reduced motion: the idle loop stops entirely.
  const ctx = await seededContext(b, base, user ?? student, { width: 390, height: 844 }, { reducedMotion: "reduce", hasTouch: true, isMobile: true });
  if (init) await ctx.addInitScript(init);
  if (setup) await setup(ctx);
  const page = await ctx.newPage();
  await page.goto(base + route, { waitUntil: "networkidle" });
  if (enter) await enter(page);
  const loops = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity).length);
  check(loops === 0, `${name}: reduced motion stops every idle loop (${loops} running)`);
  await ctx.close();
}
await b.close();

if (CANARY) {
  const MUST_BITE = ["console errors", "under 12px", "Crafted toy face", "axe-core", "label wraps", "scrolls sideways",
    "tap targets", "focus ring", "compositor properties", "fps", "Impeccable"];
  const blunt = MUST_BITE.filter((k) => !fails.some((f) => f.includes(k)));
  if (blunt.length) {
    console.error(`\ncanary: these checks did NOT catch their planted violation: ${blunt.join(", ")}`);
    process.exit(1);
  }
  console.log(`\ncanary: all ${MUST_BITE.length} planted violations were caught`);
  process.exit(0);
}

if (fails.length) {
  console.error(`\n${fails.length} craft gate check(s) failed`);
  process.exit(1);
}
console.log("\ncraft gate: all checks passed");

/* One deliberate violation per check, injected into the live page (canary mode only). */
async function plantCanaries(page) {
  await page.addStyleTag({ content: `
    @keyframes canary-glow { to { box-shadow: 0 0 12px currentColor; } }
    .canary-glow { animation: canary-glow 1s infinite alternate; }
    .canary-wrap { width: 70px; white-space: normal; outline: none !important; }
    .canary-wrap:focus-visible { outline: none !important; }` });
  await page.evaluate(() => {
    console.error("canary: planted console error");
    document.querySelector("main").insertAdjacentHTML("afterbegin", `
      <div id="canary">
        <p style="font-size:11px">canary tiny text</p>
        <p style="font-family:Georgia,serif">canary serif text</p>
        <p style="color:#c8c8c8;background:#ffffff">canary low contrast</p>
        <button class="canary-wrap">canary wrapping label</button>
        <button style="width:18px;height:18px;padding:0">x</button>
        <div style="width:150vw;height:2px"></div>
        <p class="canary-glow">canary glow</p>
        <h3 style="background:linear-gradient(90deg,#f0f,#0ff);-webkit-background-clip:text;background-clip:text;color:transparent">canary gradient text</h3>
      </div>`);
  });
}
