/* The daily check-in, behaviour a screenshot cannot hold (docs/design-locks.md, "Tap in at
 * the Iris Line", acceptance criteria 1, 2, 3, 5, 6 and 7; criterion 4 is the line's logic,
 * tests/checkin_line_logic.mjs).
 *
 *   1. one gold key at most, and after an answer exactly one (ALL ABOARD), focused;
 *      four lane buttons of 44px or more on a touch screen;
 *   2. once a day, with the repeat case: an answer marks the day; loading never does; a
 *      done status goes Home without ever drawing a lane; after a skip the guard leaves the
 *      student alone; a failed answer leaves the day unmarked and the lanes usable; two
 *      taps in one frame send one POST;
 *   3. marking: right opens its lane (GATE OPEN), wrong stays shut while the right lane
 *      opens and the board names it; the stamp's stop code is the server's count, hidden
 *      until the server has said it;
 *   5. the fold budget on a phone, nothing sideways at 320px, one screen on its side;
 *   6. none of Home's room art is requested, and no station's label on the line overlaps
 *      another's, on any day of the week;
 *   7. the Forge is gone: no .aurora-checkin rule or element.
 *
 * Every /api call is mocked and the clock is pinned to a Tuesday morning in Singapore; the
 * line's plates are checked on every day of one week, because the line's shape is the date's.
 * Run: node frontend/tests/checkin_gate_assert.mjs http://127.0.0.1:3000 */
import { chromium } from "playwright";
import { J, mockApis, progress, student, streakDetailFor, weekdaysBefore } from "./_mocks.mjs";
import { covered, cut, onLaptops } from "./_laptops.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
const host = new URL(base).hostname;
const TODAY = "2026-12-15";
/** A morning in Singapore on `today`, `prior` weekdays tapped in before it and a bus in hand.
 *  The default, nine, makes a tap-in reach 20/20 Vision (10) and light its interchange. */
const morning = (today, prior = 9) => {
  const history = weekdaysBefore(today, prior);
  return { now: new Date(`${today}T09:30:00+08:00`), before: streakDetailFor(today, history, prior, 1),
    after: streakDetailFor(today, [...history, today], prior + 1, 1) };
};
const RIGHT = { correct: true, correct_answer: "Epithelium", feedback: "The epithelium regenerates rapidly, within 24 to 48 hours." };
const WRONG = { ...RIGHT, correct: false };
// mockApis serves these options; "Epithelium" is lane A.
const LANE = { right: 0, wrong: 2 };

const fails = [];
const check = (cond, msg, detail = "") => {
  if (cond) console.log("PASS:", msg);
  else { fails.push(msg); console.log("FAIL:", msg, detail); }
};

/** A signed-in student who has NOT checked in today (seededContext stamps the day done on
 *  every load, which would make every once-a-day check pass by itself). */
async function station(b, { viewport = { width: 1440, height: 900 }, touch = false, answer = RIGHT, status = false, progressDelay = 0, today = TODAY, prior = 9 } = {}) {
  const ctx = await b.newContext({ viewport, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  const day = morning(today, prior);
  await ctx.clock.setFixedTime(day.now);
  await ctx.addInitScript(([u]) => {
    if (navigator.serviceWorker) navigator.serviceWorker.register = () => Promise.resolve({ scope: "/" });
    try { indexedDB.deleteDatabase("eyebot"); } catch {}
    localStorage.setItem("eyebot_user_v1", JSON.stringify(u));
    localStorage.setItem("eyebot_tour_seen", "true");
  }, [student]);
  await ctx.addCookies([{ name: "eyebot_token", value: "pw-harness", domain: host, path: "/" }]);
  await mockApis(ctx, student);
  const s = { ctx, posts: 0, tapped: false, answer, art: [] };
  await ctx.route("**/api/checkin/status", (r) => r.fulfill(J({ checkin_done_today: status, streak: prior, weak_topic: null })));
  await ctx.route("**/api/progress", async (r) => {
    const after = s.tapped;
    if (after && progressDelay) await new Promise((t) => setTimeout(t, progressDelay));
    await r.fulfill(J({ ...progress, streak: after ? prior + 1 : prior, streak_detail: after ? day.after : day.before }));
  });
  await ctx.route("**/api/checkin/answer", (r) => {
    s.posts++;
    if (typeof s.answer === "number") return r.fulfill(J({ detail: "Too many requests" }, s.answer));
    s.tapped = true;
    return r.fulfill(J(s.answer));
  });
  ctx.on("request", (req) => { if (/\/brand\/home\//.test(req.url())) s.art.push(req.url()); });
  s.page = await ctx.newPage();
  s.errors = [];
  s.page.on("pageerror", (e) => s.errors.push(String(e)));
  return s;
}
const open = async (s) => {
  await s.page.goto(base + "/checkin", { waitUntil: "domcontentloaded" });
  await s.page.waitForSelector("button.ci-lane", { timeout: 20000 });
};
const marked = (s) => s.page.evaluate(() => localStorage.getItem("eyebot_checkin_date"));
const golds = (s) => s.page.locator(".gm-key--gold").count();

const b = await chromium.launch();

/* ── 1 + 3: the right answer, on a laptop ── */
{
  const s = await station(b, { progressDelay: 1200 });
  await open(s);
  const p = s.page;
  check(await p.locator(".ci-lanes button.ci-lane").count() === 4, "four lane buttons before an answer");
  check(await golds(s) === 0, "no gold key before an answer: the lanes are the action");
  check(await marked(s) === null, "loading the question never marks the day");
  check(await p.locator("h1").count() === 1 && (await p.locator("h1").textContent()).trim() === "Tap in for today", "one h1, the gantry sign");
  check(await p.locator(".ci-st--today .ci-st__code").textContent() === "IR 10", "today's stop shows the streak plus one before the tap");
  await p.locator("button.ci-lane").nth(LANE.right).click({ force: true });
  await p.waitForSelector(".ci-go");
  check(await golds(s) === 1, "after an answer, exactly one gold key");
  check((await p.locator("h1").textContent()).trim() === "Tapped in today", "and the sign no longer asks me to tap in");
  check(await p.evaluate(() => document.activeElement?.classList.contains("ci-go")), "focus moves to ALL ABOARD");
  check(await p.locator(".ci-lane.is-open").count() === 1 && await p.locator(".ci-lane").nth(LANE.right).evaluate((el) => el.classList.contains("is-open")), "a right pick opens its own lane");
  check(await p.locator(".ci-gate__lane.is-open .ci-gate__arrow").count() === 1, "the open gate shows its arrow");
  check(/gate open/i.test(await p.locator(".ci-led").textContent()), "the board reads GATE OPEN");
  check((await p.locator(".ci-board__why").textContent()).includes("regenerates rapidly"), "the explanation is shown");
  check(await p.locator("button.ci-lane").count() === 0, "the pressed lanes stop being buttons");
  check((await p.locator(".ci-stamp").textContent()).trim() === "Tapped in", "the stop code is hidden while the server's count is on its way");
  await p.waitForFunction(() => document.querySelector(".ci-stamp")?.textContent.includes("IR 10"), null, { timeout: 8000 });
  check((await p.locator(".ci-stamp").textContent()).trim() === "Tapped in · IR 10", "the stamp's stop code is the server's count");
  check(await p.locator(".ci-st--lit.ci-st--inter .ci-st__pname").textContent() === "20/20 Vision", "a tier reached today lights its interchange and names it on the plate");
  const covered = await p.evaluate(() => {
    const t = document.querySelector(".ci-st--lit [data-train]")?.getBoundingClientRect();
    const n = document.querySelector(".ci-st--lit .ci-st__pname")?.getBoundingClientRect();
    return !t || !n || !(t.right > n.left && t.left < n.right && t.bottom > n.top && t.top < n.bottom);
  });
  check(covered, "the parked train does not cover the interchange's name");
  check(await marked(s) === TODAY, "an answer marks the day on this device");
  check(s.posts === 1, "one answer, one POST");
  check(s.art.length === 0, "none of Home's room art is requested", s.art.join(" "));
  const forge = await p.evaluate(() => {
    const rules = [];
    for (const sheet of document.styleSheets) {
      let list = [];
      try { list = [...sheet.cssRules]; } catch { continue; }
      const walk = (rs) => rs.forEach((r) => { if (r.selectorText?.includes(".aurora-checkin")) rules.push(r.selectorText); if (r.cssRules) walk([...r.cssRules]); });
      walk(list);
    }
    return { rules, nodes: document.querySelectorAll("[class*='aurora-checkin']").length };
  });
  check(forge.rules.length === 0 && forge.nodes === 0, "the Forge is gone: no .aurora-checkin rule or element", JSON.stringify(forge).slice(0, 200));
  await p.locator(".ci-go").click();
  await p.waitForURL("**/homepage", { timeout: 10000 });
  check(true, "ALL ABOARD goes Home");
  check(s.errors.length === 0, "no page errors", s.errors.join(" | "));
  await s.ctx.close();
}

/* ── 3: a wrong answer still counts, and the right lane opens ── */
{
  const s = await station(b, { answer: WRONG });
  await open(s);
  const p = s.page;
  await p.locator("button.ci-lane").nth(LANE.wrong).click({ force: true });
  await p.waitForSelector(".ci-go");
  check(await p.locator(".ci-lane").nth(LANE.wrong).evaluate((el) => el.classList.contains("is-shut")), "a wrong pick stays shut");
  check(await p.locator(".ci-lane").nth(LANE.right).evaluate((el) => el.classList.contains("is-open")), "the right lane opens anyway");
  check(await p.locator(".ci-lane.is-dim").count() === 2, "the other two lanes go quiet");
  check((await p.locator(".ci-board__verdict").textContent()).startsWith("The answer is A: Epithelium"), "the board names the right answer");
  await p.waitForFunction(() => document.querySelector(".ci-stamp")?.textContent.includes("IR"), null, { timeout: 8000 });
  check((await p.locator(".ci-stamp").textContent()).trim() === "Still counts · IR 10", "a wrong answer still counts as today's stop");
  check(await marked(s) === TODAY, "a wrong answer marks the day too");
  await s.ctx.close();
}

/* ── 2: two taps in one frame send one request ── */
{
  const s = await station(b);
  await open(s);
  await s.page.evaluate(() => {
    const lanes = document.querySelectorAll("button.ci-lane");
    lanes[0].click();
    lanes[0].click();
    lanes[3].click();
  });
  await s.page.waitForSelector(".ci-go");
  await s.page.waitForTimeout(300);
  check(s.posts === 1, `two taps in one frame send one POST (${s.posts})`);
  await s.ctx.close();
}

/* ── 2: a failed answer leaves the day unmarked and the lanes usable ── */
{
  const s = await station(b, { answer: 429 });
  await open(s);
  const p = s.page;
  await p.locator("button.ci-lane").nth(1).click({ force: true });
  await p.waitForFunction(() => document.querySelector(".ci")?.dataset.phase === "question", null, { timeout: 8000 });
  check(await marked(s) === null, "a failed answer does not mark the day");
  check(await p.locator(".ci-lanes button.ci-lane:not([aria-disabled])").count() === 4, "a failed answer leaves the four lanes usable");
  check(await p.getByText(/Reload the page to try again/).count() > 0, "the failure says so, with the reload instruction");
  s.answer = RIGHT;
  await p.locator("button.ci-lane").nth(LANE.right).click({ force: true });
  await p.waitForSelector(".ci-go");
  check(s.posts === 2 && await marked(s) === TODAY, "and the next try goes through");
  await s.ctx.close();
}

/* ── 2: already done today → Home, without ever drawing a lane ── */
{
  const s = await station(b, { status: true });
  await s.ctx.addInitScript(() => {
    new MutationObserver(() => { if (document.querySelector(".ci-lane")) window.__laneSeen = true; })
      .observe(document, { childList: true, subtree: true });
  });
  const p = await s.ctx.newPage();
  await p.goto(base + "/checkin", { waitUntil: "domcontentloaded" });
  await p.waitForURL("**/homepage", { timeout: 15000 });
  check(true, "a check-in already done today goes straight Home");
  check(!(await p.evaluate(() => window.__laneSeen === true)), "and draws no lane on the way");
  check(await p.evaluate(() => localStorage.getItem("eyebot_checkin_date")) === TODAY, "the device learns the day is done");
  await s.ctx.close();
}

/* ── 2: skip, and the guard leaves the student alone for the rest of the day ── */
{
  const s = await station(b);
  const p = s.page;
  await p.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
  await p.waitForURL("**/checkin", { timeout: 15000 });
  check(true, "the guard sends a student who has not checked in to /checkin");
  await p.waitForSelector("button.ci-lane", { timeout: 20000 });
  check((await p.locator(".ci-skip__cost").textContent()).trim() === "Your bridging bus covers today", "skip says what it costs");
  await p.locator(".ci-skip").click();
  await p.waitForURL("**/homepage", { timeout: 10000 });
  check(s.posts === 0, "a skip sends no answer");
  check(await marked(s) === TODAY, "a skip marks the day on this device");
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForTimeout(1500);
  check(new URL(p.url()).pathname === "/homepage", "reloading Home after a skip stays Home");
  await p.goto(base + "/chat", { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(1500);
  check(new URL(p.url()).pathname === "/chat", "another route after a skip is not sent back to the check-in");
  await s.ctx.close();
}

/* ── 1 + 5: phones, upright and on their side ── */
const fits = async (p, h, sel) => p.evaluate(([h, sel]) => [...document.querySelectorAll(sel)]
  .filter((el) => el.getClientRects().length && getComputedStyle(el).display !== "none")
  .every((el) => el.getBoundingClientRect().bottom <= h + 1), [h, sel]);
for (const vp of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 740, height: 360 }, { width: 667, height: 375 }]) {
  const tag = `${vp.width}x${vp.height}`;
  const s = await station(b, { viewport: vp, touch: true, answer: WRONG });
  await open(s);
  const p = s.page;
  const small = await p.$$eval(".ci-lanes button.ci-lane", (els) => els.filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width < 44 || r.height < 44;
  }).length);
  check(small === 0, `${tag}: every lane is 44px or more on a touch screen`);
  check(await fits(p, vp.height, ".ci-board__q, .ci-lanes button.ci-lane, .ci-skip"), `${tag}: the question, the four answers and SKIP TODAY fit the first screen`);
  await p.locator("button.ci-lane").nth(LANE.wrong).click({ force: true });
  await p.waitForSelector(".ci-go");
  await p.waitForTimeout(600);
  check(await fits(p, vp.height, ".ci-lane.is-open, .ci-lane.is-shut, .ci-board__verdict, .ci-go"), `${tag}: after an answer, the picked and right answers, the verdict and ALL ABOARD fit`);
  check(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, `${tag}: nothing scrolls sideways`);
  await s.ctx.close();
}
{
  const s = await station(b, { viewport: { width: 320, height: 640 }, touch: true });
  await open(s);
  check(await s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, "320px: nothing scrolls sideways");
  await s.ctx.close();
}

/* ── 1 + 5: answers as long as the bank writes them (72 characters, the lock's worst case)
   wrap inside their lanes: nothing clipped, nothing sideways. ── */
const LONG = [
  "Refer the patient urgently to the on-call doctor before doing any tests",
  "Instil a drop of fluorescein and check the cornea under the blue light",
  "Measure the visual acuity of each eye first, then check the pupils too",
  "Ask about pain, discharge and any recent injury before anything else",
];
for (const [tag, vp, touch] of [["laptop", { width: 1440, height: 900 }, false], ["tablet", { width: 820, height: 1180 }, true]]) {
  const s = await station(b, { viewport: vp, touch });
  await s.ctx.route("**/api/checkin/question", (r) => r.fulfill(J({
    question_id: "OA-LONG", topic: "Triage", options: LONG,
    question: "A patient walks in with a red, painful eye after gardening this morning. What should you do first?",
  })));
  await open(s);
  const lanes = await s.page.$$eval(".ci-lanes .ci-lane", (els) => els.map((el) => {
    const text = el.querySelector("[data-ct-answer]");
    const box = el.querySelector(".ci-lane__screen").getBoundingClientRect();
    const r = text.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(text);
    const lines = new Set([...range.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top))).size;
    const one = text.cloneNode(true);
    one.style.cssText = "position: absolute; white-space: nowrap; visibility: hidden";
    text.parentElement.append(one);
    const need = one.getBoundingClientRect().width;
    one.remove();
    return { lines, wider: need > r.width + 1, inside: r.left >= box.left - 0.5 && r.right <= box.right + 0.5 && r.top >= box.top - 0.5 && r.bottom <= box.bottom + 0.5,
      whole: text.scrollWidth <= text.clientWidth + 1 && text.scrollHeight <= text.clientHeight + 1 };
  }));
  // Side by side on a laptop every long answer is wider than its lane; stacked on a tablet it
  // may fit one line. Either way it wraps exactly when it is wider than its lane.
  check(lanes.length === 4 && lanes.every((l) => (l.lines > 1) === l.wider) && (tag !== "laptop" || lanes.every((l) => l.wider)),
    `${tag}: a long answer wraps inside its lane when it is wider than it (${lanes.map((l) => l.lines).join("/")} lines)`);
  check(lanes.every((l) => l.inside && l.whole), `${tag}: no long answer is clipped or spills out of its lane`);
  check(await s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, `${tag}: long answers push nothing sideways`);
  await s.ctx.close();
}

/* ── 1 + 5: a wrong answer to a long question, the tallest this screen gets. The stamp has its
   own row, clear of the explanation; ALL ABOARD is on the screen without scrolling; and with the
   page scrolled to its end, the key covers nothing I still have to read. The heights are what a
   phone browser's own bars leave, as well as the whole screen. ── */
const DROPS = [
  "Instil the drops now, and tell the doctor if her eye turns painful later",
  "Hold the drops, write down what she said, and ask the doctor to decide",
  "Measure the visual acuity of each eye first, then dilate her as planned",
  "Dilate only the right eye, because the left eye is the one with a laser",
];
for (const [tag, vp] of [["phone 390x844", { width: 390, height: 844 }], ["phone in Safari 390x664", { width: 390, height: 664 }],
  ["phone in Chrome 360x612", { width: 360, height: 612 }], ["small phone in Safari 375x553", { width: 375, height: 553 }],
  ["phone on its side 844x390", { width: 844, height: 390 }], ["laptop 1366x768", { width: 1366, height: 768 }]]) {
  const s = await station(b, { viewport: vp, touch: vp.width < 1000, answer: { correct: false, correct_answer: DROPS[1],
    feedback: "A history of raised pressure or laser may mean narrow angles. Dilating a narrow angle can trigger acute angle closure, so the doctor decides before any drop goes in. Record what she said and who you told." } });
  await s.ctx.route("**/api/checkin/question", (r) => r.fulfill(J({
    question_id: "OA-LONG", topic: "Pupil dilation", options: DROPS,
    question: "Before you instil tropicamide 1% for a dilated fundus examination, a 71-year-old patient tells you that she had \"high pressure and a laser\" in the left eye years ago. What do you do first?",
  })));
  await open(s);
  await s.page.locator("button.ci-lane").nth(LANE.wrong).click({ force: true });
  await s.page.waitForSelector(".ci-stamp", { timeout: 8000 });
  await s.page.waitForTimeout(900);
  const at = () => s.page.evaluate(() => {
    const rects = (sel) => [...document.querySelectorAll(sel)].flatMap((e) => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()]; });
    const hit = (a, z) => a.left < z.right && a.right > z.left && a.top < z.bottom - 0.5 && a.bottom > z.top + 0.5;
    const box = (sel) => document.querySelector(sel).getBoundingClientRect();
    const stamp = box(".ci-stamp"), key = box(".ci-go");
    return {
      stamped: rects(".ci-board__why").some((r) => hit(r, stamp)),
      answer: rects(".ci-board__verdict").every((r) => r.bottom <= key.top),
      key: [Math.round(key.top), Math.round(key.bottom)], onScreen: key.top >= 0 && key.bottom <= innerHeight + 0.5,
      covered: rects(".ci-board__why, .ci-board__verdict, .ci-stamp, .ci-lane:not(.is-dim) .ci-lane__text, .ci-iris__say").filter((r) => r.width && hit(r, key)).length,
    };
  });
  check((await s.page.textContent(".ci-led")).trim() === `Not gate ${"ABCD"[LANE.wrong]}`, `${tag}: the board says which gate I took, whatever is below the screen`);
  const landed = await at();
  check(!landed.stamped, `${tag}: the stamp has its own row, clear of the explanation`);
  const line = await s.page.evaluate(() => {
    const top = document.querySelector(".ci-map__scroll").getBoundingClientRect().top;
    const chips = [...document.querySelectorAll(".ci-map__chips > *")].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
    const train = document.querySelector("[data-train]").getBoundingClientRect();
    return { roof: Math.round(train.top - top), under: chips.some((r) => r.left < train.right && r.right > train.left && r.bottom > train.top + 1),
      flat: [...document.querySelectorAll(".ci-st__dot")].filter((d) => { const r = d.getBoundingClientRect(), p = d.parentElement.querySelector(".ci-st__plate")?.getBoundingClientRect(); return p && p.top < r.bottom + 4; }).length };
  });
  check(line.roof >= 0 && !line.under && line.flat === 0, `${tag}: the train and every station on the line are whole`, JSON.stringify(line));
  check(landed.onScreen, `${tag}: after a long question ALL ABOARD is on the screen`, JSON.stringify(landed.key));
  check(landed.answer, `${tag}: the right answer is whole above ALL ABOARD, without scrolling`);
  await s.page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await s.page.waitForTimeout(200);
  const end = await at();
  check(end.covered === 0 && end.onScreen, `${tag}: at the end of the page the key covers no words`, JSON.stringify(end));
  if (process.env.SHOT) await s.page.screenshot({ path: `${process.env.SHOT}ci-${vp.width}x${vp.height}-end.png` });
  await s.page.evaluate(() => window.scrollTo(0, 0));
  if (process.env.SHOT) await s.page.screenshot({ path: `${process.env.SHOT}ci-${vp.width}x${vp.height}.png` });
  await s.ctx.close();
}

/* ── 1 + 5: on a small laptop the board once hung over the Iris Line, the sign went off the top of
   the page, and the last stop ran off its plate. The board, the sign and the whole line, before
   and after a tap, with an everyday question and the longest. ── */
for (const [kind, long] of [["everyday question", false], ["longest question", true]]) {
  const s = await station(b, { viewport: { width: 1366, height: 768 }, answer: { correct: false, correct_answer: long ? DROPS[1] : "Epithelium",
    feedback: "The epithelium regenerates rapidly, within 24 to 48 hours, because its basal cells divide and slide across the gap; the stroma and the endothelium do not, which is why a deep scratch leaves a scar and a surface one does not." } });
  if (long) await s.ctx.route("**/api/checkin/question", (r) => r.fulfill(J({ question_id: "OA-LONG", topic: "Pupil dilation", options: DROPS,
    question: "A patient tells you that their left eye has been watering since this morning and that bright light hurts. What should you do first of all?" })));
  await open(s);
  const whole = async (when, keys) => onLaptops(s.page, async (at) => {
    const over = await covered(s.page, ".ci-st__plate, .ci-st__name", ".ci-gantry__sign, .ci-board");
    check(over.length === 0, `${kind} ${at}, ${when}: the board hangs clear of the line`, over.join(" | "));
    const off = [...await cut(s.page, ".ci-gantry__sign"), ...await cut(s.page, ".ci-line > .ci-st:last-child .ci-st__plate"), ...await cut(s.page, keys)];
    check(off.length === 0, `${kind} ${at}, ${when}: the sign, the last stop and the keys are whole`, off.join(" | "));
  });
  await whole("asking", ".ci-lane__text, .ci-skip");
  await s.page.locator("button.ci-lane").nth(LANE.wrong).click({ force: true });
  await s.page.waitForSelector(".ci-stamp", { timeout: 8000 });
  await s.page.waitForTimeout(900);
  await whole("answered", ".ci-board__verdict, .ci-go");
  await s.ctx.close();
}

/* ── 6: the line's plates never overlap, whatever the date. The line's shape is the calendar's
   (rest stops are narrow, the tiers fall where the streak puts them), so a fixed date proves
   one shape only: on 2026-12-21, a Monday, the lit 20/20 Vision plate reached over Sunday's
   day label on a phone. Every day of that week, at each layout, with two streaks that put a
   named plate on the line: at 9 a tap-in lights 20/20 Vision today, and at 3 the train waits on
   yesterday's First Light before the tap. Each is checked before and after the tap, and two
   labels must stay 2px apart, not just off each other, because CI's Chromium draws this type a
   pixel or two wider than a laptop does. ── */
const CLEAR = 2;
const WEEK = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2026, 11, 21 + i)).toISOString().slice(0, 10));
const plateHits = (p) => p.evaluate((clear) => {
  const label = ".ci-st__plate, .ci-st__name, .ci-st__flag, .ci-st__earn";
  const boxes = [...document.querySelectorAll(".ci-line > .ci-st")].flatMap((st, i) => [...st.querySelectorAll(label)]
    .filter((el) => el.getClientRects().length && getComputedStyle(el).display !== "none")
    .map((el) => ({ i, el, r: el.getBoundingClientRect() })));
  const name = (b) => `${b.el.className.split(" ").at(-1)} "${b.el.textContent.trim()}"`;
  const out = [];
  for (const a of boxes) for (const c of boxes) {
    if (a.i >= c.i) continue;
    const w = Math.min(a.r.right, c.r.right) - Math.max(a.r.left, c.r.left);
    const h = Math.min(a.r.bottom, c.r.bottom) - Math.max(a.r.top, c.r.top);
    if (w > -clear && h > 0.5) out.push(`${name(a)} ${w > 0 ? "over" : "too near"} ${name(c)} (${w.toFixed(1)}px)`);
  }
  return out;
}, CLEAR);
for (const [tag, vp, touch] of [["phone", { width: 390, height: 844 }, true], ["phone on its side", { width: 844, height: 390 }, true],
  ["tablet", { width: 820, height: 1180 }, true], ["laptop", { width: 1440, height: 900 }, false]]) {
  const bad = [];
  for (const today of WEEK) for (const prior of [3, 9]) {
    const s = await station(b, { viewport: vp, touch, today, prior });
    await open(s);
    const waiting = await plateHits(s.page);
    if (waiting.length) bad.push(`${today} IR ${prior}, before the tap: ${waiting.join(", ")}`);
    await s.page.locator("button.ci-lane").nth(LANE.right).click({ force: true });
    await s.page.waitForFunction((code) => document.querySelector(".ci-stamp")?.textContent.includes(code), `IR ${prior + 1}`, { timeout: 8000 });
    await s.page.waitForTimeout(1000); // the train rolls into today
    const hits = await plateHits(s.page);
    if (hits.length) bad.push(`${today} IR ${prior}, tapped in: ${hits.join(", ")}`);
    await s.ctx.close();
  }
  check(bad.length === 0, `${tag}: no station's labels come within 2px of another's, on any day of the week`, bad.join(" | "));
}

await b.close();
if (fails.length) {
  console.error(`\ncheckin_gate_assert: ${fails.length} failed`);
  process.exit(1);
}
console.log("\ncheckin_gate_assert: all passed");
