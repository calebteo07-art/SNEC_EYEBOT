/* The first-login tour on the built app (docs/design-locks.md, "Bring it into focus"): every stop
 * walked by hand and by keyboard, a wrong answer, Skip and Esc, once only, the pick that waits for
 * the Studio and the check-in, the picks that are dropped, each role, a replay, reduced motion, and
 * every key at every size, down to 320 px and a page zoomed to 400%.
 *
 * Run: node frontend/tests/tour_assert.mjs [base]
 * SHOTS=<folder> saves a picture of every screen. SIZE=390x844 and ONLY=<text> narrow a run. */
import { chromium } from "playwright";
import { J, mockApis, seededContext, sgtToday } from "./_mocks.mjs";
import { CARD, LINES, PICKS, stopWords, TURNS } from "../src/components/tour/lines.ts";

const base = process.argv[2] ?? "http://127.0.0.1:3100";
const b = await chromium.launch();
const fails = [];
let passes = 0;
const check = (cond, msg, got) => {
  if (cond) { passes += 1; return console.log("PASS:", msg); }
  fails.push(msg);
  console.error(`FAIL: ${msg}${got === undefined ? "" : ` (got ${typeof got === "string" ? got : JSON.stringify(got)})`}`);
};
const tid = (id) => `[data-testid="${id}"]`;
const at = (p) => new URL(p.url()).pathname;
const arrive = (p, path, timeout = 15_000) => p.waitForURL((u) => u.pathname === path, { timeout }).then(() => true, () => false);
const shown = (p, id, timeout = 15_000) => p.locator(tid(id)).waitFor({ timeout }).then(() => true, () => false);
const gone = (p, id, timeout = 5000) => p.locator(tid(id)).waitFor({ state: "detached", timeout }).then(() => true, () => false);

/** One person, as the server names them and as the browser saves them. */
const person = (id, name, role, studentRole = "") => ({
  server: { full_name: name, email: `${id.toLowerCase()}@snec.com.sg`, student_id: id, role, student_role: studentRole, must_change: false },
  saved: { fullName: name, email: `${id.toLowerCase()}@snec.com.sg`, studentId: id, role, studentRole, mustChangePassword: false },
});
const PSA = person("S001", "Test Student", "student", "PSA");
const OA = person("S001", "Test Student", "student", "OA");
const OT = person("S001", "Test Student", "student", "OT");
const OTHER = person("S002", "Second Student", "student", "PSA");
const TRAINER = person("T001", "Site Trainer", "trainer");
const STAFF = person("A001", "Site Admin", "admin");
const caseRow = (id, name, extra = {}) => ({
  case_id: id, title: "Vision check", difficulty: "beginner", topic: "Distance VA", estimated_minutes: 10, locked: false, completed: false,
  patient: { name, age: 50, presenting_complaint: "Blurry" }, ...extra,
});
/** What a briefing reads before it opens. */
const station = (row) => ({
  case: row, examination_actions: [],
  checklist: { procedure_name: "Distance vision", source: "checklist", total_steps: 1, critical_count: 1,
    phases: [{ phase: 1, name: "Preparation", steps: [{ step_number: 1, action: "Identify the patient", critical: true, category: "patient_identification", notes: null }] }] },
});
const LIST = [caseRow("C001", "Mdm Tan"), caseRow(TURNS.fatimah.caseId, "Mdm Fatimah"), caseRow(TURNS.koh.caseId, "Mr Koh")];

/** A new person's browser: signed in, never saw the tour, no Eyecon, no check-in today. What it
 *  starts with is written once, so every later load finds only what the app itself saved. */
async function open(who, viewport, { cases = LIST, extra, customized = false, checkedIn = false, mustChange = false } = {}) {
  const ctx = await seededContext(b, base, null, viewport, extra);
  const server = { who: who.server, customized, cases, ai: 0, mustChange };
  await ctx.addInitScript(([saved, day]) => {
    try {
      if (localStorage.getItem("test_seeded")) return;
      localStorage.setItem("test_seeded", "yes");
      localStorage.setItem("eyebot_user_v1", JSON.stringify(saved));
      if (day) localStorage.setItem("eyebot_checkin_date", day);
    } catch { /* about:blank */ }
  }, [{ ...who.saved, mustChangePassword: mustChange }, checkedIn ? sgtToday() : null]);
  await ctx.addCookies([{ name: "eyebot_token", value: "pw-harness", domain: new URL(base).hostname, path: "/" }]);
  await mockApis(ctx, who.server);
  await ctx.route("**/api/auth/me", (r) => (server.who ? r.fulfill(J({ ...server.who, must_change: server.mustChange })) : r.fulfill(J({ detail: "expired" }, 401))));
  await ctx.route("**/api/avatar", (r) => r.fulfill(J({ config: {}, axes: {}, customized: server.customized })));
  await ctx.route("**/api/cases", (r) => (server.cases ? r.fulfill(J({ cases: server.cases })) : r.fulfill(J({ detail: "down" }, 500))));
  for (const row of LIST.slice(1)) {
    await ctx.route(`**/api/cases/${row.case_id}`, (r) => r.fulfill(J(row)));
    await ctx.route(`**/api/cases/${row.case_id}/station`, (r) => r.fulfill(J(station(row))));
  }
  for (const ai of ["**/api/chat", "**/api/chat/**", "**/api/cases/*/chat"]) await ctx.route(ai, (r) => { server.ai += 1; return r.fulfill(J({})); });
  const p = await ctx.newPage();
  await p.goto(`${base}/homepage`, { waitUntil: "domcontentloaded" });
  return { ctx, server, p };
}
const stop = (p, name, done) => p.waitForFunction(([s, n, d]) => {
  const t = document.querySelector(s);
  return t?.dataset.stop === n && t.dataset.done === String(d);
}, [tid("tour"), name, done], { timeout: 8000 }).then(() => true, () => false);
const press = (p, id) => p.locator(tid(id)).click();
/** To the last stop, with the right answer. */
async function toLast(p) {
  await press(p, "tour-pinhole"); await stop(p, "patients", true); await press(p, "tour-next");
  await stop(p, "flashcards", false); await press(p, `tour-answer-${CARD.right}`); await stop(p, "flashcards", true); await press(p, "tour-next");
  await stop(p, "tutor", false); await press(p, "tour-ask-0"); await stop(p, "tutor", true); await press(p, "tour-next");
  return stop(p, "turn", false);
}
const store = (p) => p.evaluate(() => ({ seen: localStorage.getItem("eyebot_tour_seen"), pick: localStorage.getItem("eyebot_tour_pick") }));

/* 1. The four stops, what each teaches, and what a screen reader hears. */
async function walk() {
  // The card's photo is on its way before the student gets there, and only where it is drawn.
  for (const [width, height, drawn] of [[1280, 800, true], [390, 844, true], [320, 568, false]]) {
    const { ctx, p } = await open(PSA, { width, height });
    await shown(p, "tour");
    await p.waitForLoadState("networkidle");
    const asked = await p.evaluate(() => performance.getEntriesByType("resource").some((r) => r.name.endsWith("/topics/pinhole.png")));
    check(asked === drawn, `walk: at ${width}x${height} the photo is ${drawn ? "fetched before stop 2" : "never fetched"}`);
    await ctx.close();
  }
  const { ctx, server, p } = await open(PSA, { width: 1280, height: 800 });
  check(await shown(p, "tour"), "walk: a new student lands on the tour");
  check((await store(p)).seen === "true", "walk: it is marked seen the moment it starts");
  await p.locator(tid("hud")).waitFor({ state: "attached" }); // the shell has loaded, so Home has had its chance
  check(await p.locator(tid("home-root")).count() === 0, "walk: Home is not mounted behind it");
  const heard = () => p.locator(tid("tour-said")).textContent();
  const focus = () => p.evaluate(() => document.activeElement?.dataset.testid ?? document.activeElement?.tagName);
  /* Said and focused in an effect, so a moment after the stop itself: up to 190 ms on a slow
     machine. Waited for, because a check that read it at once went red on CI. */
  const told = (words, key) => p.waitForFunction(([s, w, k]) => document.querySelector(s)?.textContent === w && document.activeElement?.dataset.testid === k,
    [tid("tour-said"), words, key], { timeout: 4000 }).then(() => true, () => false);
  const says = () => p.locator(tid("tour-says")).innerText();
  const modal = await p.evaluate((s) => { const d = document.querySelector(s); return d.matches("dialog:modal") && !!d.getAttribute("aria-label"); }, tid("tour"));
  check(modal, "walk: it is a named modal dialog");
  check(await told(stopWords(0, LINES.patients.say), "tour-pinhole"), "walk: stop 1 is announced, with its key in focus", [await heard(), await focus()]);
  await press(p, "tour-pinhole");
  check(await stop(p, "patients", true) && await says() === LINES.patients.done, "walk: the pinhole makes the chart sharp, and she says what Patients is for");
  await p.waitForTimeout(700);
  check(await p.evaluate(() => getComputedStyle(document.querySelector(".tr-sharp")).opacity) === "1", "walk: the sharp chart covers the blurred one");
  await press(p, "tour-next");
  check(await stop(p, "flashcards", false) && await told(stopWords(1, LINES.flashcards.say), "tour-answer-0"), "walk: stop 2 is announced, with the first answer in focus", [await heard(), await focus()]);
  check(await p.locator(".tr-card").innerText() === CARD.stem, "walk: the card is the deck's own");
  await press(p, "tour-answer-3");
  check(await stop(p, "flashcards", true) && await says() === LINES.flashcards.wrong, "walk: a wrong answer is met kindly");
  const why = await p.locator(".tr-card").innerText();
  check([CARD.options[3], CARD.options[CARD.right], CARD.why].every((t) => why.includes(t)), "walk: it shows their answer, the right one and the card's own reason", why);
  await press(p, "tour-lens-1").catch(() => {});
  await press(p, "tour-lens-0");
  check(await stop(p, "patients", false), "walk: an earlier lens goes back to do it again");
  await press(p, "tour-lens-1");
  check(await stop(p, "flashcards", false), "walk: and its lens returns to the card");
  await press(p, `tour-answer-${CARD.right}`);
  check(await stop(p, "flashcards", true) && await says() === LINES.flashcards.right, "walk: the right answer is celebrated");
  await press(p, "tour-next");
  check(await stop(p, "tutor", false) && await told(stopWords(2, LINES.tutor.say), "tour-ask-0"), "walk: stop 3 is announced, with the first question in focus", [await heard(), await focus()]);
  await press(p, "tour-ask-1");
  check(await stop(p, "tutor", true) && (await p.locator(".tr-board").innerText()).includes(PICKS[1].back), "walk: Iris asks one back");
  await press(p, "tour-next");
  check(await stop(p, "turn", false) && await told(stopWords(3, TURNS.fatimah.say), "tour-go"), "walk: stop 4 is announced, with the gold key in focus", [await heard(), await focus()]);
  check(await p.locator(".tr-led").innerText().then((t) => t.endsWith("1002"), () => false), "walk: her ticket is the one she holds in the waiting room");
  check((await p.locator(tid("tour-waits")).innerText()).includes(LINES.first), "walk: it says what comes first");
  check(server.ai === 0, "walk: nothing asked the AI", server.ai);
  await ctx.close();
}

/* 2. By keyboard alone. Focus never leaves the tour. */
async function keyboard() {
  const { ctx, p } = await open(OA, { width: 390, height: 844 });
  await shown(p, "tour");
  const strays = [];
  const bare = [];
  for (let i = 0; i < 6; i++) {
    await p.keyboard.press("Tab");
    const f = await p.evaluate(() => { const a = document.activeElement; const c = getComputedStyle(a); return { in: a === document.body || !!a.closest("dialog"), body: a === document.body, ring: parseFloat(c.outlineWidth) >= 2 && c.outlineStyle !== "none", t: a.textContent.slice(0, 20) }; });
    if (!f.in) strays.push(f.t);
    if (!f.body && !f.ring) bare.push(f.t);
  }
  check(strays.length === 0 && bare.length === 0, "keyboard: Tab stays inside, and every key shows its ring", { strays, bare });
  await p.locator(tid("tour-pinhole")).focus();
  for (const [name, done] of [["patients", true], ["flashcards", false], ["flashcards", true], ["tutor", false], ["tutor", true], ["turn", false]]) {
    await p.keyboard.press("Enter");
    if (!(await stop(p, name, done))) { check(false, `keyboard: Enter reaches ${name} ${done ? "done" : ""}`); break; }
    await p.waitForFunction(() => document.activeElement?.closest(".tr-keys"), null, { timeout: 3000 }).catch(() => {});
  }
  check(await stop(p, "turn", false), "keyboard: seven presses of Enter walk the whole tour");
  await p.keyboard.press("Enter");
  check(await arrive(p, "/studio") && (await store(p)).pick !== null, "keyboard: and the last one keeps the pick", at(p));
  await ctx.close();
}

/* 3. Skip and Esc end it for good, and keep nothing. A reload in the middle never repeats it. */
async function once() {
  for (const how of ["Skip", "Esc"]) {
    const { ctx, p } = await open(PSA, { width: 390, height: 844 });
    await shown(p, "tour");
    await press(p, "tour-pinhole"); await stop(p, "patients", true);
    if (how === "Skip") await press(p, "tour-skip"); else await p.keyboard.press("Escape");
    check(await gone(p, "tour") && await arrive(p, "/studio"), `once: ${how} goes on to the Studio`, at(p));
    check((await store(p)).pick === null, `once: ${how} keeps no pick`);
    await p.goto(`${base}/homepage`, { waitUntil: "domcontentloaded" });
    await arrive(p, "/studio");
    check(await p.locator(tid("tour")).count() === 0 && at(p) === "/studio", `once: after ${how} it never comes back`);
    await ctx.close();
  }
  const { ctx, p } = await open(PSA, { width: 390, height: 844 });
  await shown(p, "tour");
  await press(p, "tour-pinhole"); await stop(p, "patients", true);
  await p.reload({ waitUntil: "domcontentloaded" });
  check(await arrive(p, "/studio") && await p.locator(tid("tour")).count() === 0, "once: a reload in the middle goes on to the Studio, not back to the start", at(p));
  await ctx.close();
}

/* 4. The pick waits through the Studio and the check-in, then opens once. The Studio and the
 *    check-in have harnesses of their own, so what they save is set here directly. */
async function through(who, key, cases) {
  const made = await open(who, { width: 1280, height: 800 });
  const { p, server } = made;
  await shown(p, "tour");
  if (!(await toLast(p))) check(false, `pick: ${who.saved.role} ${who.saved.studentRole} reached the last stop`);
  await press(p, key);
  await arrive(p, "/studio");
  if (cases !== undefined) server.cases = cases;
  server.customized = true;
  await p.evaluate((day) => localStorage.setItem("eyebot_checkin_date", day), sgtToday());
  return made;
}
const HER = `/cases/${TURNS.fatimah.caseId}/talk`;
const HIM = `/cases/${TURNS.koh.caseId}/talk`;

async function picks() {
  for (const [who, tag, want] of [[PSA, "a PSA", HER], [OA, "an OA", HER], [OT, "an OT", HIM]]) {
    const { ctx, server, p } = await through(who, "tour-go");
    check((await store(p)).pick !== null && at(p) === "/studio", `pick: ${tag}'s patient waits while the Studio is open`);
    const loads = [];
    p.on("request", (r) => { if (r.isNavigationRequest() && r.frame() === p.mainFrame()) loads.push(new URL(r.url()).pathname); });
    await p.goto(`${base}/homepage`, { waitUntil: "domcontentloaded" });
    check(await arrive(p, want), `pick: after the check-in ${tag} gets the right patient`, at(p));
    check(loads.at(-1) === want, `pick: ${tag}'s consult is a page load of its own, so the microphone is allowed`, loads);
    const mic = await p.evaluate(() => document.featurePolicy?.allowsFeature?.("microphone"));
    check(mic !== false, `pick: the browser allows ${tag}'s consult the microphone`, mic);
    check((await store(p)).pick === null, `pick: ${tag}'s pick is used up`);
    check(await p.locator(tid("start-key")).waitFor({ timeout: 15_000 }).then(() => true, () => false), `pick: ${tag} reads the briefing first, nothing has started`);
    check(server.ai === 0, `pick: ${tag}'s consult did not start by itself`, server.ai);
    await p.goto(`${base}/homepage`, { waitUntil: "domcontentloaded" });
    check(await shown(p, "hud") && at(p) === "/homepage", `pick: the next Home is ${tag}'s own again`, at(p));
    await ctx.close();
  }
  for (const [who, tag] of [[TRAINER, "a trainer"], [STAFF, "an admin"]]) {
    const { ctx, p } = await through(who, "tour-go");
    await p.goto(`${base}/homepage`, { waitUntil: "domcontentloaded" });
    check(await arrive(p, "/admin"), `pick: ${tag} opens the staff room`, at(p));
    await ctx.close();
  }
  const { ctx, p } = await through(PSA, "tour-deck");
  await p.goto(`${base}/homepage`, { waitUntil: "domcontentloaded" });
  check(await arrive(p, "/flashcards") && (await store(p)).pick === null, "pick: a deck opens the decks", at(p));
  await ctx.close();
}

/* 4b. The same promise kept by hand on a phone with its browser's bars showing: the real check-in
 *     board, answered wrong, then her briefing, then the waiting room she came from. */
async function arrival() {
  const { ctx, server, p } = await open(PSA, { width: 390, height: 664 }, { extra: { hasTouch: true, isMobile: true } });
  await ctx.route("**/api/checkin/answer", (r) => r.fulfill(J({ correct: false, correct_answer: "Epithelium", feedback: "The epithelium regenerates rapidly." })));
  await shown(p, "tour"); await toLast(p); await press(p, "tour-go"); await arrive(p, "/studio");
  server.customized = true;
  await p.goto(`${base}/homepage`, { waitUntil: "domcontentloaded" });
  check(await arrive(p, "/checkin"), "arrival: today's question comes before her", at(p));
  await p.locator("button.ci-lane").nth(2).click();
  const aboard = p.locator(".ci-foot .gm-key--gold");
  await aboard.waitFor({ timeout: 8000 });
  check(await aboard.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }), "arrival: ALL ABOARD is on the screen with the verdict");
  await aboard.click();
  check(await arrive(p, HER) && await shown(p, "start-key"), "arrival: ALL ABOARD leads to her briefing", at(p));
  check((await store(p)).pick === null && server.ai === 0, "arrival: the pick is used up and nothing has started");
  await press(p, "before-back");
  check(await arrive(p, "/cases") && await shown(p, "hall"), "arrival: back is the waiting room", at(p));
  check(await p.locator(tid("counter-ticket")).innerText().then((t) => t.includes("Mdm Fatimah")), "arrival: she is still the one on the counter");
  // Their face, 40px down the chair: the counter may cover the ticket on a screen this short.
  const face = await p.locator(tid("seat")).first().evaluate((e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + 40)); });
  check(face, "arrival: a patient's face is on the first screen, not under the eye chart");
  await ctx.close();
}

/* 5. The picks that are dropped, without a word. */
async function drops() {
  const home = async (p, tag) => {
    await p.goto(`${base}/homepage`, { waitUntil: "domcontentloaded" });
    check(await shown(p, "hud") && at(p) === "/homepage", `drop: ${tag}, Home shows`, at(p));
  };
  const row = LIST[1];
  for (const [tag, cases] of [["a locked patient", [{ ...row, locked: true }]], ["a patient who is gone", [LIST[0]]]]) {
    const { ctx, p } = await through(PSA, "tour-go", cases);
    await home(p, tag);
    // Home is up before the patient list has said, and the pick goes when it does.
    const dropped = await p.waitForFunction(() => localStorage.getItem("eyebot_tour_pick") === null, null, { timeout: 10_000 }).then(() => true, () => false);
    check(dropped && at(p) === "/homepage", `drop: ${tag} is not tried again`, [(await store(p)).pick, at(p)]);
    await ctx.close();
  }
  {
    const { ctx, server, p } = await through(PSA, "tour-go", null);
    await home(p, "when the list can't be read");
    check((await store(p)).pick !== null, "drop: when the list can't be read, the pick is kept");
    server.cases = LIST;
    await p.goto(`${base}/homepage`, { waitUntil: "domcontentloaded" });
    check(await arrive(p, HER), "drop: and it opens on the next load", at(p));
    await ctx.close();
  }
  {
    const { ctx, server, p } = await through(PSA, "tour-go");
    const kept = (await store(p)).pick;
    server.who = OTHER.server; // the same clinic computer, and someone else's session
    await p.goto(`${base}/homepage`, { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2500);
    check(kept !== null && !at(p).startsWith("/cases") && (await store(p)).pick === null, "drop: another student never gets it, and it is removed", [at(p), (await store(p)).pick]);
    await ctx.close();
  }
  {
    const { ctx, server, p } = await through(PSA, "tour-go");
    server.who = null;
    await p.goto(`${base}/homepage`, { waitUntil: "domcontentloaded" });
    await arrive(p, "/");
    check((await store(p)).pick === null, "drop: a session that ends takes the pick with it", (await store(p)).pick);
    await ctx.close();
  }
}

/* 6. A replay from the account sheet: no Studio, no check-in, and the pick opens at once. */
async function replays() {
  for (const [key, want] of [["tour-go", HER], ["tour-deck", "/flashcards"]]) {
    const { ctx, p } = await open(PSA, { width: 390, height: 844 }, { customized: true, checkedIn: true });
    await shown(p, "hud-profile");
    check(await p.locator(tid("tour")).count() === 0, "replay: a returning student is not shown the tour");
    await press(p, "hud-profile"); await press(p, "menu-tour");
    check(await shown(p, "tour") && await p.locator(tid("home-root")).count() === 1, "replay: the account sheet starts it, over the page they were on");
    await toLast(p);
    check(await p.locator(tid("tour-waits")).count() === 0 && await p.locator(tid("tour-deck")).innerText().then((t) => t.toLowerCase() === LINES.deckReplay.toLowerCase()), "replay: nothing waits");
    await press(p, key);
    check(await arrive(p, want), `replay: ${key} opens at once`, at(p));
    check((await store(p)).pick === null, "replay: nothing is kept");
    await ctx.close();
  }
  const { ctx, p } = await open(PSA, { width: 1280, height: 800 }, { customized: true, checkedIn: true });
  await shown(p, "hud-profile");
  await press(p, "hud-profile"); await press(p, "menu-tour"); await shown(p, "tour");
  await p.keyboard.press("Escape");
  check(await gone(p, "tour") && at(p) === "/homepage", "replay: Esc leaves them where they were");
  check(await p.evaluate(() => document.activeElement?.dataset.testid) === "hud-profile", "replay: and hands focus back", await p.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)));
  await ctx.close();
}

/* 7. Never behind the forced password card, which used to mark it seen before anyone saw it. */
async function password() {
  const { ctx, server, p } = await open(PSA, { width: 1280, height: 800 }, { mustChange: true });
  await shown(p, "password-card");
  await p.waitForTimeout(1200);
  check(await p.locator(tid("tour")).count() === 0 && (await store(p)).seen === null, "password: the tour waits for it", await store(p));
  await ctx.route("**/api/auth/change-password", (r) => { server.mustChange = false; return r.fulfill(J({ ok: true })); });
  const boxes = p.locator(`${tid("password-card")} input`);
  await boxes.nth(0).fill("brand-new-1"); await boxes.nth(1).fill("brand-new-1"); await boxes.nth(1).press("Enter");
  check(await shown(p, "tour"), "password: and follows it");
  await ctx.close();
  for (const [width, height] of [[844, 390], [740, 360], [667, 375]]) {
    const side = await open(PSA, { width, height }, { mustChange: true });
    await shown(side.p, "password-card");
    const end = await side.p.locator(`${tid("password-card")} button[type="submit"]`).evaluate((k) => k.getBoundingClientRect().bottom);
    check(end <= height, `password: at ${width}x${height} its key is on screen`, end);
    await side.ctx.close();
  }
}

/* 8. Reduced motion: the screen simply changes. Otherwise only transform and opacity move. */
async function motion() {
  for (const reduced of [true, false]) {
    const { ctx, p } = await open(PSA, { width: 390, height: 844 }, { extra: { reducedMotion: reduced ? "reduce" : "no-preference" } });
    await shown(p, "tour");
    // Under reduced motion the app cuts every transition to 0.01 ms: that is a change, not a movement.
    const moving = () => p.evaluate((s) => document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime > 1 && document.querySelector(s)?.contains(a.effect.target)).flatMap((a) => (a.transitionProperty ? [a.transitionProperty] : a.effect.getKeyframes().flatMap((k) => Object.keys(k)))).filter((k) => !["offset", "easing", "composite", "computedOffset"].includes(k)), tid("tour"));
    const all = new Set();
    for (const id of ["tour-pinhole", "tour-next", "tour-answer-0", "tour-next", "tour-ask-0", "tour-next"]) {
      await press(p, id);
      await p.waitForTimeout(30);
      for (const k of await moving()) all.add(k);
    }
    const behind = await p.evaluate((s) => document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime === Infinity && !document.querySelector(s).contains(a.effect.target)).map((a) => a.animationName), tid("tour"));
    check(behind.length === 0, "motion: nothing goes on moving behind the tour", behind);
    if (reduced) check(all.size === 0, "motion: with reduced motion nothing moves", [...all]);
    else check(all.size > 0 && [...all].every((k) => ["transform", "opacity"].includes(k)), "motion: only transform and opacity move", [...all]);
    await ctx.close();
  }
}

/* 9. Every screen at every size: each key on the screen, uncovered and at least 44 px, and no words
 *    cut, clipped or covered. A page zoomed to 400% scrolls instead. */
const SIZES = [[1440, 900], [1366, 768], [1366, 650], [1280, 720], [1280, 593], [1920, 1080], [1024, 768], [768, 1024], [390, 844], [390, 664], [360, 740],
  [320, 640], [320, 568], [320, 256], [844, 390], [740, 360], [667, 375], [568, 320]];
const inspect = (p) => p.evaluate((sel) => {
  const out = [];
  const root = document.querySelector(sel);
  const floor = Math.max(innerHeight, root.scrollHeight);
  const box = (e) => e.getBoundingClientRect();
  const hit = (a, c, s = 2) => a.left < c.right - s && c.left < a.right - s && a.top < c.bottom - s && c.top < a.bottom - s;
  if (root.scrollHeight > root.clientHeight + 1 && innerHeight > 300) out.push(`scrolls ${root.scrollHeight}`);
  if (root.scrollWidth > root.clientWidth) out.push("scrolls sideways");
  if (box(root.querySelector(".tr-keys button")).bottom > innerHeight) out.push("the first key is below the screen");
  let keys = 0;
  for (const k of root.querySelectorAll("button")) {
    keys += 1;
    const q = box(k);
    const t = (k.textContent.trim() || k.getAttribute("aria-label")).slice(0, 22);
    if (q.left < -0.5 || q.top < -0.5 || q.right > innerWidth + 0.5 || q.bottom > floor + 0.5) out.push(`off the screen: ${t}`);
    if (q.width < 43.5 || q.height < 43.5) out.push(`small: ${t} ${Math.round(q.width)}x${Math.round(q.height)}`);
    for (const [fx, fy] of [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5], [0.5, 0.2], [0.5, 0.8]]) {
      const y = q.top + q.height * fy;
      if (y > innerHeight) break;
      const e = document.elementFromPoint(q.left + q.width * fx, y);
      if (e && !k.contains(e)) { out.push(`covered: ${t} by ${e.className?.baseVal ?? e.className}`); break; }
    }
  }
  for (const e of root.querySelectorAll("*")) {
    if (!(e instanceof HTMLElement) || !e.getClientRects().length || e.closest(".gm-sr") || ![...e.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) continue;
    const s = getComputedStyle(e);
    if (e.scrollWidth > e.clientWidth + 2 && s.display !== "inline") out.push(`clipped: ${e.textContent.slice(0, 22)}`);
    const q = box(e);
    if (!e.closest(".tr-place") && (q.left < 0 || q.right > innerWidth || q.bottom > floor)) out.push(`cut: ${e.textContent.slice(0, 20)}`);
  }
  const parts = [".tr-talk", ".tr-keys > *", ".tr-plate", ".tr-tick", ".tr-skip", ".tr-lens"].flatMap((s) => [...root.querySelectorAll(s)].map((e) => [s, box(e)]));
  parts.forEach(([a, x], i) => parts.slice(i + 1).forEach(([c, y]) => { if (!(a === c && a === ".tr-lens") && hit(x, y)) out.push(`overlap: ${a} and ${c}`); }));
  const stamp = root.querySelector(".tr-stamp");
  if (stamp) for (const s of [".tr-keys > *", ".tr-skip", ".tr-lens", ".tr-talk"]) if ([...root.querySelectorAll(s)].some((e) => hit(box(stamp), box(e), 0))) out.push(`the stamp touches ${s}`);
  // A page zoomed until it scrolls: what I came to read is on the screen, or a sign says it is below.
  const why = root.querySelector(".tr-why");
  const sign = root.querySelector("[data-testid=tour-below]");
  if (why && box(why).bottom > innerHeight + 1 && !(sign?.getClientRects().length && box(sign).bottom <= innerHeight)) out.push("the reason is below the screen and nothing says so");
  const card = root.querySelector(".tr-card");
  if (card && !card.querySelector(".tr-card__pic")?.getClientRects().length && !card.querySelector(".tr-why")) {
    const c = box(card), w = box(card.closest(".tr-win"));
    const far = Math.hypot(c.width / 2, Math.max(w.top + w.height / 2 - c.top, c.bottom - w.top - w.height / 2)) - 13 * (Math.SQRT2 - 1);
    if (far > w.width / 2 + 2) out.push(`the round edge cuts the card's corners by ${Math.round(far - w.width / 2)}`);
  }
  if (card) for (const e of card.querySelectorAll("p")) if (e.scrollHeight > e.clientHeight + 1 || box(e).bottom > box(card).bottom + 1 || box(e).top < box(card).top) out.push("the card's words don't fit");
  const chalk = [...root.querySelectorAll(".tr-board p")].map(box);
  if (chalk.length === 2 && hit(chalk[0], chalk[1], 1)) out.push("the two lines on the board run into each other");
  const face = root.querySelector(".tr-who .pt-pt__head");
  const ticket = root.querySelector(".tr-tick");
  if (face && box(ticket).top < box(face).top + box(face).height * 0.62) out.push("the ticket covers their face");
  const win = box(root.querySelector(".tr-win.tr-big"));
  const R = win.width / 2;
  for (const e of root.querySelectorAll(".tr-win.tr-big p")) {
    const words = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n = words.nextNode(); n; n = words.nextNode()) {
      if (n.parentElement.closest(".gm-sr")) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const l of range.getClientRects()) for (const [x, y] of [[l.left, l.top], [l.right, l.top], [l.left, l.bottom], [l.right, l.bottom]]) if (Math.hypot(x - win.left - R, y - win.top - R) > R) out.push(`the round edge cuts: ${n.textContent.slice(0, 16)}`);
    }
  }
  return { out: [...new Set(out)], keys };
}, tid("tour"));

// CI's Linux draws these letters about 2% wider than Windows, so any other system tries both widths.
const SPACINGS = process.platform === "linux" ? [""] : ["", "0.02em"];
async function sizes() {
  const only = process.env.SIZE?.split(",");
  let keys = 0;
  for (const [width, height] of SIZES.filter(([w, h]) => !only || only.includes(`${w}x${h}`))) {
    const tag = `${width}x${height}`;
    const bad = [];
    const look = async (p, name) => {
      await p.waitForFunction(() => document.getAnimations().every((a) => a.effect.getComputedTiming().endTime === Infinity), null, { timeout: 5000 });
      for (const wide of SPACINGS) {
        const style = wide ? await p.addStyleTag({ content: `*:not(#x) { letter-spacing: ${wide} !important; }` }) : null;
        const r = await inspect(p);
        await style?.evaluate((n) => n.remove());
        keys += r.keys;
        if (r.out.length) bad.push(`${name}${wide ? ", wider letters" : ""}: ${r.out.join(", ")}`);
      }
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}-${tag}.png` });
    };
    const quick = { extra: { reducedMotion: "reduce" } };
    {
      const { ctx, p } = await open(PSA, { width, height }, quick);
      await shown(p, "tour");
      await p.evaluate(() => document.fonts.ready);
      await look(p, "1");
      await press(p, "tour-pinhole"); await stop(p, "patients", true); await look(p, "1-sharp");
      await press(p, "tour-next"); await stop(p, "flashcards", false); await look(p, "2");
      for (const [i, name] of [[0, "2-wrong-a"], [1, "2-wrong-b"], [3, "2-wrong"]]) {
        await press(p, `tour-answer-${i}`); await stop(p, "flashcards", true); await look(p, name);
        if (i < 3) { await press(p, "tour-lens-0"); await press(p, "tour-lens-1"); await stop(p, "flashcards", false); }
      }
      await press(p, "tour-lens-0"); await press(p, "tour-lens-1"); await stop(p, "flashcards", false);
      await press(p, `tour-answer-${CARD.right}`); await stop(p, "flashcards", true); await look(p, "2-right");
      await press(p, "tour-next"); await stop(p, "tutor", false); await look(p, "3");
      await press(p, "tour-ask-0"); await stop(p, "tutor", true); await look(p, "3-hole");
      await press(p, "tour-lens-0"); await press(p, "tour-lens-2"); await stop(p, "tutor", false);
      await press(p, "tour-ask-1"); await stop(p, "tutor", true); await look(p, "3-when");
      await press(p, "tour-next"); await stop(p, "turn", false); await p.locator(".tr-led").waitFor({ timeout: 5000 }).catch(() => {}); await look(p, "4-assistant");
      await ctx.close();
    }
    for (const [name, who] of [["4-technician", OT], ["4-staff", STAFF]]) {
      const { ctx, p } = await open(who, { width, height }, quick);
      await shown(p, "tour"); await toLast(p); await p.locator(".tr-led").waitFor({ timeout: name === "4-staff" ? 1 : 5000 }).catch(() => {}); await look(p, name);
      await ctx.close();
    }
    {
      const { ctx, p } = await open(PSA, { width, height }, { ...quick, customized: true, checkedIn: true });
      if (width >= 360 && height >= 360) {
        await shown(p, "hud-profile"); await press(p, "hud-profile"); await press(p, "menu-tour");
        await shown(p, "tour"); await toLast(p); await look(p, "4-replay");
      }
      await ctx.close();
    }
    check(bad.length === 0, `sizes: ${tag}, every key is there and every word is whole`, bad.join(" | "));
  }
  console.log(`(${keys} keys looked at)`);
}

for (const job of [walk, keyboard, once, picks, arrival, drops, replays, password, motion, sizes]) {
  if (process.env.ONLY && !job.name.includes(process.env.ONLY)) continue;
  try { await job(); } catch (e) { check(false, `${job.name}: ran to the end`, String(e).split("\n").slice(0, 3).join(" ")); }
}
await b.close();
console.log(fails.length ? `\n${fails.length} FAILED, ${passes} passed` : `\nPASS: tour (${passes} checks)`);
process.exit(fails.length ? 1 : 0);
