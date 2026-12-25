/* A day in the clinic in a browser (docs/design-locks.md, "A day in the clinic").
 *
 * tests/clinic_day_logic.mjs holds the engine and tests/clinic_words_logic.mjs the words;
 * this reads the screen they end up on, against a pinned seed, so the day on screen is the
 * one the engine plans here from the same pool (tests/_clinic_pool.mjs):
 *   - the sheet before the clinic opens: a row a patient as the engine booked them, "Practice
 *     day" and that nothing is kept, and the timer choice, which is the one thing written to
 *     the device;
 *   - every question of the day: the patient, the state line, the heading and the three
 *     options are the engine's and the words' for it, and no step from before the one asked
 *     is on screen but the one named and the "done" options, in the question or in the
 *     verdict (criterion 2);
 *   - every verdict: what the answer was, the reason, the cost, "Critical step missed." where
 *     a wrong choice was made at a critical step and never after "Not sure" (criterion 6),
 *     the list in the checklist's order with a tag in words each, and focus on its heading;
 *   - the summary: its lines are the words' over the engine's own summary of the answers
 *     pressed, and it lists every miss (criterion 8);
 *   - nothing leaves the device and no score is kept: no request from the clinic opening to
 *     "Another day", and storage the same before and after but for the steps missed, each a
 *     procedure, a step and a day and nothing else (criterion 11);
 *   - a step missed on another day is asked again: its procedure is booked, the sheet says
 *     only that the day has such questions, a question never says it is one, its verdict
 *     does, a right answer lets it go and any other keeps it, another student's record is
 *     untouched, and where the device takes no write nothing is said to be kept;
 *   - a key under the sheet forgets what is kept: asked once more in place, only this
 *     student's record goes, "forgotten" is said once the device is read back, the day is
 *     planned again, and a double tap or a device that takes no change forgets nothing;
 *   - what is kept on: a student whose last owed step is let go leaves no mark on the device
 *     (and no entry where nobody else has a miss), and is not told so where the device did
 *     not remove it; a kept step the pool cannot be asked today (its sentence edited) is
 *     kept through the student's answers;
 *   - the clock: an answer after the allowance is slow and one before it is not, the time
 *     a tab is hidden does not count, "10 seconds left" is said once and politely, and a
 *     day with no timer has no bar and no slow answer (criterion 5);
 *   - the fold, over every question of 30 days at three phone sizes: the strip is 56px or
 *     less, the verdict's key is above the tab bar with no scroll, nothing overflows
 *     sideways and no sentence is cut (criteria 3 and 4);
 *   - the keyboard alone, start to summary, and what a screen reader is given (criterion 9);
 *   - the sheet beside the question on a laptop and behind the strip's key on a phone;
 *   - a double tap: a view's key sits where the last view's did, and the second tap of two
 *     changes nothing;
 *   - the day's name: with no seed in the address it is the date and the student, and the
 *     same after a reload;
 *   - the address: /cases/day is this screen and no case, and the Patients tab is lit;
 *   - the door: one link in the waiting room, not gold, and CALL IN still the one gold key.
 *
 * Run: node --experimental-strip-types frontend/tests/clinic_day_assert.mjs http://127.0.0.1:3177 */
import { chromium } from "playwright";
import { J, student, seededContext } from "./_mocks.mjs";
import { pool } from "./_clinic_pool.mjs";
import { sgtToday } from "./_mocks.mjs";
import { PATIENTS, allowanceFor, answer, askable, clock, facing, open, pickPatients, planDay, seedOf, summary } from "../src/components/clinic/day.ts";
import { asksBack, owed, readKept } from "../src/components/clinic/kept.ts";
import * as W from "../src/components/clinic/words.ts";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
const POOL = pool();
const SEED = 7;
const planOf = (seed, timed, from = POOL) => {
  const kinds = new Set(from.filter((p) => askable(p.procedure, p.steps).length > 0).map((p) => p.procedure)).size;
  return planDay(pickPatients(from, seed, Math.min(PATIENTS, kinds)), seed, timed);
};
/* Where the steps missed are kept, and the mark of the mock student: spelled out here, not
   read from the screen's code. */
const KEPT_KEY = "eyebot_clinic_missed";
const ME = seedOf(student.student_id).toString(36);
const ageOf = new Map(POOL.map((p) => [p.id, p.age]));
const flat = (s) => s.replace(/\s+/g, " ").trim();

let passed = 0, failed = 0;
const errors = [];
const check = (ok, name, detail = "") => {
  if (ok) { passed += 1; console.log("PASS:", name); } else { failed += 1; console.error("FAIL:", name, detail); }
};
/* One line for a check made on every question: it passes only if none failed. */
const tally = (name) => {
  const bad = [];
  return { note: (ok, detail) => { if (!ok) bad.push(detail); }, done: (n) => check(bad.length === 0, `${name} (${n})`, bad.slice(0, 3).join(" | ")) };
};
const T = (id) => `[data-testid="${id}"]`;
const b = await chromium.launch();

/* `fake`: the page's clock is Playwright's from before the page loads, so that every time
   the screen reads is on one clock. Time still runs; `runFor` moves it on. */
async function start(width, height, { touch = true, seed = SEED, from = POOL, extra = {}, storage = {}, fake = false } = {}) {
  const ctx = await seededContext(b, base, student, { width, height }, touch ? { hasTouch: true, isMobile: true, ...extra } : extra);
  await ctx.route("**/api/cases/day", (r) => r.fulfill(J({ patients: from })));
  if (Object.keys(storage).length) await ctx.addInitScript((kv) => { for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); }, storage);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));
  if (fake) await page.clock.install();
  await page.goto(`${base}/cases/day?seed=${seed}`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector(`${T("clinic-day")}[data-view]`, { timeout: 30_000 });
  return { ctx, page, requests };
}
/* A pointer's press counts once a view has been up a quarter of a second (the screen's guard
   against a double tap), so every press here waits that long first: in real time, or on the
   page's own clock where one is installed. */
const SETTLE = 300;
const settle = (page, fake) => (fake ? page.clock.runFor(SETTLE) : page.waitForTimeout(SETTLE));
const tap = async (page, sel, fake = false, opts = {}) => { await settle(page, fake); await page.click(sel, opts); };
/* The gold key bounces, so it is never "stable": pressed where it is. */
const openClinic = async (page, fake = false) => { await tap(page, T("day-open"), fake, { force: true }); await page.waitForSelector(T("day-question")); };
const text = async (page, id) => flat(await page.textContent(T(id)));
const texts = (page, id) => page.$$eval(T(id), (els) => els.map((e) => e.textContent.replace(/\s+/g, " ").trim()));
const stored = (page) => page.evaluate(() => JSON.stringify([Object.entries(localStorage).sort(), Object.entries(sessionStorage).sort()]));
const focused = (page) => page.evaluate(() => document.activeElement?.dataset?.testid ?? document.activeElement?.tagName);
const rowsOnScreen = (page) => page.$$eval(`${T("day-sheet")} ${T("day-row")}`, (rows) => rows.map((r) => r.textContent.replace(/\s+/g, " ").trim()));
/* What a row should read: the time, the name, the procedure and its minutes, the state, and
   the critical step where one was missed. */
const rowsWanted = (state, chair) => state.day.visits.map((v, i) => flat(`${W.timeOf(v.booked)}${v.patient.name}${v.patient.procedure} · ${v.patient.minutes} min${W.rowState(state, i, chair)}${W.rowCritical(state, i) ? W.CRITICAL : ""}`));
const squash = (s) => s.replace(/\s+/g, "");

/* The steps of a patient's checklist that must not be on screen: every one from before the
   step asked but the one named and the "done" options. A sentence two steps share is left
   out of the search (it may be on screen as the other). */
function hiddenSteps(patient, decision) {
  const may = new Set([decision.after, ...decision.options.map((o) => o.step)]);
  const shown = patient.steps.filter((s) => may.has(s.number)).map((s) => flat(s.action));
  return patient.steps.filter((s) => s.number < decision.step && !may.has(s.number)).map((s) => flat(s.action)).filter((a) => !shown.some((x) => x.includes(a)));
}

/* Play the question in front: read it against the engine, answer it, read the verdict.
   `pick` is "right", "later", "done", "wrong" (any wrong option) or "unsure"; `by` is how:
   a press, a number key, or the N key. Returns the engine's state after the answer. */
async function play(page, state, called, pick, by, notes, seconds = 0) {
  const f = facing(state);
  const at = state.answers.length;
  const { patient, decision } = f;
  const action = (n) => flat(patient.steps.find((s) => s.number === n).action);
  await page.waitForSelector(`${T("clinic-day")}[data-view="question"][data-at="${at}"]`);

  notes.who.note(await text(page, "day-who") === flat(`${W.patientLine({ ...patient, age: ageOf.get(patient.id) })} ${W.calledLine(state.day.visits[at], called)}`), `patient ${at}: ${await text(page, "day-who")}`);
  const line = decision.after === null ? W.stateLine(patient, decision) : flat(`${W.DONE} ${action(decision.after)}${W.BETWEEN}`);
  notes.state.note(squash(await text(page, "day-state")) === squash(line), `patient ${at}: "${await text(page, "day-state")}" for "${line}"`);
  notes.ask.note(await text(page, "day-ask") === W.heading(decision), `patient ${at}: ${await text(page, "day-ask")}`);
  const options = await texts(page, "day-opt");
  notes.options.note(JSON.stringify(options) === JSON.stringify(decision.options.map((o, i) => `${i + 1}${action(o.step)}`)), `patient ${at}: ${JSON.stringify(options)}`);
  const s = W.strip(state, at, called);
  notes.strip.note(await text(page, "day-time") === s.time && await text(page, "day-late") === s.late && await text(page, "day-waiting") === s.waiting && await text(page, "day-place") === s.place, `patient ${at}: ${await text(page, "day-strip")}`);
  const before = flat(await page.textContent(T("clinic-day")));
  for (const hidden of hiddenSteps(patient, decision)) notes.hidden.note(!before.includes(hidden), `patient ${at}, in the question: "${hidden.slice(0, 50)}"`);
  notes.blind.note(!/critical/i.test(await page.textContent(T("day-question"))), `patient ${at}: the question says "critical"`);
  notes.unsaid.note(await page.locator(T("day-back")).count() === 0 && !/missed this step|asked again|earlier day|yesterday|days ago/i.test(before), `patient ${at}: the question says it is asked again`);

  const wrong = decision.options.filter((o) => o.why !== "next");
  const option = pick === "right" ? decision.options.find((o) => o.why === "next")
    : pick === "unsure" ? null
      : wrong.find((o) => o.why === pick) ?? wrong[0];
  const chosen = option ? option.step : null;
  if (by === "key") await page.keyboard.press(option ? String(decision.options.indexOf(option) + 1) : "0");
  else if (by === "n") await page.keyboard.press("n");
  else if (option) await tap(page, `${T("day-opt")}[data-step="${chosen}"]`);
  else await tap(page, T("day-unsure"));
  const next = answer(state, chosen, seconds);
  const a = next.answers[at];
  await page.waitForSelector(`${T("clinic-day")}[data-view="verdict"][data-at="${at}"]`);

  const v = W.verdict(patient, decision, a);
  notes.verdict.note(await text(page, "day-verdict-h") === v.heading && await text(page, "day-reason") === v.reason && await text(page, "day-cost") === v.cost, `patient ${at}: ${await text(page, "day-verdict-h")} ${await text(page, "day-reason")} ${await text(page, "day-cost")} for ${JSON.stringify(v)}`);
  const critical = await page.locator(T("day-verdict-critical")).count();
  notes.critical.note(critical === (v.critical ? 1 : 0) && (!v.critical || await text(page, "day-verdict-critical") === "Critical step missed."), `patient ${at}: ${critical} for ${v.critical}`);
  const list = await page.$$eval(`${T("day-list")} > li`, (els) => els.map((e) => e.textContent.replace(/\s+/g, " ").trim()));
  const want = W.shown(patient, decision, a).map((r) => flat(`${r.step.number}${flat(r.step.action)}${r.tag}${r.critical ? W.CRITICAL_TAG : ""}${r.chosen ? W.YOURS : ""}`));
  notes.list.note(JSON.stringify(list.map(squash)) === JSON.stringify(want.map(squash)), `patient ${at}: ${JSON.stringify(list)} for ${JSON.stringify(want)}`);
  const after = flat(await page.textContent(T("clinic-day")));
  for (const hidden of hiddenSteps(patient, decision)) notes.hidden.note(!after.includes(hidden), `patient ${at}, in the verdict: "${hidden.slice(0, 50)}"`);
  notes.focus.note(await focused(page) === "day-verdict-h", `patient ${at}: focus is on ${await focused(page)}`);
  const s2 = W.strip(next, at, called);
  notes.strip.note(await text(page, "day-time") === s2.time && await text(page, "day-late") === s2.late && await text(page, "day-waiting") === s2.waiting, `patient ${at}, after: ${await text(page, "day-strip")}`);
  notes.key.note(await text(page, "day-next") === (facing(next) ? W.NEXT_KEY : W.CLOSE_KEY), `patient ${at}: ${await text(page, "day-next")}`);
  return next;
}
const notesFor = () => Object.fromEntries(["who", "state", "ask", "options", "strip", "hidden", "blind", "unsaid", "verdict", "critical", "list", "focus", "key"].map((k) => [k, tally({
  who: "the patient's line is the engine's patient, with the booking and how late they were called",
  state: "the state line is the words' for the question's form, with the step named whole",
  ask: "the heading is the words' for the question's form",
  options: "the three options are the engine's, in its order, each sentence whole",
  strip: "the strip says the clinic time, how late, who is waiting and which patient",
  hidden: "no step from before the one asked is on screen but the one named and the done options",
  blind: "a question never says whether a step is critical",
  unsaid: "a question never says that it is asked again from another day",
  verdict: "the verdict says what the answer was, why and what it cost",
  critical: "\"Critical step missed.\" is said for a wrong choice at a critical step, and only then",
  list: "the verdict's list is the steps shown, in the checklist's order, each with its tag",
  focus: "after an answer the focus is on the verdict's heading",
  key: "the verdict's key calls the next patient, and closes the clinic after the last",
}[k])]));

/* ── 1 · a whole day on a phone, timed, with every kind of answer ── */
{
  const { ctx, page, requests } = await start(390, 844);
  const day = planOf(SEED, true);
  check(await page.getAttribute(T("clinic-day"), "data-seed") === String(SEED) && await page.getAttribute(T("clinic-day"), "data-view") === "sheet", "the screen takes the pinned seed and opens on the sheet");
  check(day.visits.length === 8 && new Set(day.visits.map((v) => v.patient.procedure)).size === 8, "the day is eight patients on eight procedures");
  check(JSON.stringify(await rowsOnScreen(page)) === JSON.stringify(rowsWanted(open(day), null)), "the sheet is the engine's day: a row a patient, the first due and the rest booked", JSON.stringify(await rowsOnScreen(page)));
  check((await text(page, "day-practice")).startsWith("Practice day") && (await text(page, "day-practice")).includes("No score is kept."), "the sheet says \"Practice day\" and that no score is kept");
  check(await text(page, "day-rules") === W.rules(8, true), "and what the day is, in the words' one sentence");
  check(await text(page, "day-keeps") === "A step you miss is kept on this device, to be asked again another day." && await page.locator(T("day-back-today")).count() === 0, "the sheet says, before anything is written, that a step missed is kept on the device; with nothing kept it says nothing of an earlier day", await text(page, "day-keeps"));
  check(await page.locator(".gm-key--gold").count() === 1 && await text(page, "day-open") === "Open the clinic", "its one gold key is OPEN THE CLINIC");
  check((await page.$$eval(".cd-timer__opt", (els) => els.map((e) => e.getBoundingClientRect().height))).every((h) => h >= 44), "the timer's two choices are a thumb tall");
  check(await page.getAttribute('.gm-tab[aria-current="page"]', "href") === "/cases", "the Patients tab is lit");

  /* A critical step among the day's questions, for "Not sure" (criterion 6) and a wrong
     choice; the script below needs both. */
  const criticalAt = day.visits.map((v, i) => (v.patient.steps.find((s) => s.number === v.decisions[0].step).critical ? i : -1)).filter((i) => i >= 0);
  check(criticalAt.length >= 2, "the pinned day asks about two critical steps or more", String(criticalAt));
  const script = day.visits.map((v, i) => (i === criticalAt[0] ? "unsure" : i === criticalAt[1] ? "wrong" : ["right", "later", "done", "right", "unsure", "right", "wrong", "right"][i]));
  const how = ["press", "key", "press", "key", "n", "press", "key", "press"];

  const kept = await stored(page);
  const sent = requests.length;
  await openClinic(page);
  const notes = notesFor();
  let state = open(day), called = 0;
  for (let i = 0; i < day.visits.length; i += 1) {
    state = await play(page, state, called, script[i], script[i] === "unsure" && how[i] === "press" ? "press" : how[i], notes);
    if (i === 2) {
      /* The sheet, behind the strip's key on a phone: one view at a time. */
      await page.click(T("day-peek"));
      check(await page.locator(T("day-sheet")).isVisible() && !(await page.locator(T("day-verdict")).isVisible()), "the strip's key shows the sheet in the verdict's place");
      check(JSON.stringify(await rowsOnScreen(page)) === JSON.stringify(rowsWanted(state, i)), "its rows are the day so far: what each answer was and cost, who is waiting", JSON.stringify(await rowsOnScreen(page)));
      check(await text(page, "day-peek") === "Back to the patient" && await page.getAttribute(T("day-peek"), "aria-expanded") === "true", "the key then says \"Back to the patient\"");
      await page.click(T("day-peek"));
      check(await page.locator(T("day-verdict")).isVisible() && !(await page.locator(T("day-sheet")).isVisible()), "and goes back");
    }
    called = clock(state);
    if (i === 7) {
      /* A double tap on "Close the clinic": the summary's key is under the same thumb. */
      const k = await page.locator(T("day-next")).boundingBox();
      await settle(page);
      await page.touchscreen.tap(k.x + k.width / 2, k.y + k.height / 2);
      await page.touchscreen.tap(k.x + k.width / 2, k.y + k.height / 2);
      await page.waitForSelector(`${T("clinic-day")}[data-view="summary"]`);
      const again = await page.locator(T("day-again")).boundingBox();
      check(again.x < k.x + k.width / 2 && again.x + again.width > k.x + k.width / 2 && again.y < k.y + k.height / 2 && again.y + again.height > k.y + k.height / 2, "\"Another day\" is drawn where \"Close the clinic\" was pressed");
      await page.waitForTimeout(SETTLE);
      check(await page.getAttribute(T("clinic-day"), "data-view") === "summary" && await page.getAttribute(T("clinic-day"), "data-seed") === String(SEED), "a double tap on \"Close the clinic\" stays on the summary: the second tap starts no other day");
    } else await tap(page, T("day-next"));
  }
  for (const t of Object.values(notes)) t.done("8 questions");
  const unsureAt = criticalAt[0];
  check(script[unsureAt] === "unsure" && !W.rowCritical(state, unsureAt) && summary(state).patients[unsureAt].safe, "\"Not sure\" at a critical step leaves the patient with no critical step missed");

  /* The summary. */
  await page.waitForSelector(`${T("clinic-day")}[data-view="summary"]`);
  const sum = summary(state);
  check(sum.finished && sum.unsure >= 2 && sum.wrong >= 2 && sum.right >= 2 && sum.patients.some((p) => !p.safe), "the day played has right answers, wrong ones, \"Not sure\" and a critical step missed", JSON.stringify({ right: sum.right, wrong: sum.wrong, unsure: sum.unsure }));
  check(await text(page, "day-strip") === "Practice day · timed", "the summary's strip is no longer live: \"Practice day · timed\"");
  check(await text(page, "day-closed") === W.closedLine(sum) && /late\.$/.test(W.closedLine(sum)), "one sentence for the day, as the engine's summary has it", await text(page, "day-closed"));
  check(await text(page, "day-right") === W.rightLine(sum) && await text(page, "day-critical") === W.criticalLine(sum) && await text(page, "day-lost") === W.lostLine(sum, true), "right out of 8, the critical steps missed with the patients named, and the minutes over by cause", `${await text(page, "day-right")} ${await text(page, "day-critical")} ${await text(page, "day-lost")}`);
  check(JSON.stringify(await rowsOnScreen(page)) === JSON.stringify(rowsWanted(state, null)), "the sheet with every row filled");
  const misses = await texts(page, "day-miss");
  check(await text(page, "day-misses-title") === W.missesTitle(sum) && misses.length === sum.misses.length && misses.length === 8 - sum.right, "the heading's count is the misses under it", `${await text(page, "day-misses-title")} over ${misses.length}`);
  check(sum.misses.every((m, i) => misses[i].includes(m.patient.procedure) && misses[i].includes(flat(m.step.action)) && (m.after === null || misses[i].includes(flat(m.after.action))) && (m.chosen ? misses[i].includes(flat(m.chosen.action)) : true) && misses[i].includes(`You chose: ${W.missWhy(m.why)}`)), "every miss in full: the procedure, the step done, the first still to do, what I chose and what that was");
  check(await page.locator(".gm-key--gold").count() === 1 && await text(page, "day-again") === "Another day", "one gold key, \"Another day\"");

  /* The debrief (phase 3): each miss in its place in the checklist. The stretch on screen is
     the words' over the question and the answer behind the miss: the rows the question
     showed with their tags, the rows between them whole, a long run folded behind its
     numbers. Read from the screen as rows of text; a folded run's rows are in the page and
     not drawn until it is opened. */
  {
    const behind = state.day.visits.map((v, i) => ({ patient: v.patient, decision: v.decisions[0], a: state.answers[i] })).filter((x) => !x.a.right);
    const want = behind.map((x) => W.stretch(x.patient, x.decision, x.a));
    const cards = page.locator(T("day-miss"));
    const bad = [];
    let folded = 0, open = 0;
    for (let i = 0; i < want.length; i++) {
      const card = cards.nth(i);
      if (await card.locator(T("day-stretch-title")).textContent() !== W.stretchTitle(want[i])) bad.push(`card ${i}: title ${await card.locator(T("day-stretch-title")).textContent()}`);
      const got = await card.locator(`${T("day-stretch")} > li`).evaluateAll((els) => els.map((li) => {
        const squash = (t) => t.replace(/\s+/g, "");
        const k = li.querySelector('[data-testid="day-run"]');
        if (k) return `run:${k.getAttribute("aria-expanded")}:${squash(k.textContent)}:${li.querySelectorAll("li").length}`;
        return `${li.dataset.testid === "day-between" ? "between" : "step"}:${squash(li.textContent)}`;
      }));
      const expect = want[i].flatMap((p) => (p.kind === "step" ? [`step:${squash(`${p.step.number}${p.step.action}${p.tag}${p.critical ? "Critical step" : ""}${p.chosen ? "Your answer" : ""}`)}`]
        : p.folded ? [`run:false:${squash(W.runLabel(p.steps))}:0`]
          : p.steps.map((x) => `between:${squash(`${x.number}${x.action}`)}`)));
      if (JSON.stringify(got) !== JSON.stringify(expect)) bad.push(`card ${i}: ${JSON.stringify(got).slice(0, 300)} for ${JSON.stringify(expect).slice(0, 300)}`);
      for (const p of want[i]) if (p.kind === "run") { if (p.folded) folded += 1; else open += 1; }
    }
    check(bad.length === 0, `every miss is drawn in its place: the checklist from the first step the question showed to the last (${want.length})`, bad.slice(0, 2).join(" || "));
    check(folded >= 2 && open >= 2 && want.some((w) => w.every((p) => p.kind !== "step" || !p.chosen)), "the day played has runs printed, runs folded, and a \"Not sure\" with no row chosen", `${open} printed, ${folded} folded`);
    const notesOn = await texts(page, "day-stretch-note");
    const named = behind.filter((x) => x.decision.after !== null).length;
    check(named >= 1 && named < want.length && JSON.stringify(notesOn) === JSON.stringify(behind.map((x) => `${x.decision.after === null ? "The marked steps were the question's three options." : "The marked steps were in the question: its three options, and the step it named as done."} The others lie between them in the checklist, and the question said nothing of them.`)), "each stretch says what its marks are and that the question said nothing of the other rows", JSON.stringify(notesOn).slice(0, 200));
    /* What the words cannot hold: the step the question named is told apart from a done
       option, the answer chosen has a cross and never a tick, a row between has no tag, the
       title is a heading under the procedure's, and at the narrowest phone no tag or row
       reaches past its card. */
    const drawn = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('[data-testid="day-miss"]')];
      const out = (el, box) => { const r = el.getBoundingClientRect(), b = box.getBoundingClientRect(); return r.left < b.left - 0.5 || r.right > b.right + 0.5; };
      return {
        named: cards.map((c) => c.querySelectorAll('.cd-step[data-tag="Named as done"]').length),
        crosses: document.querySelectorAll('[data-testid="day-stretch"] .cd-tag--chose .cd-mark--wrong').length,
        ticks: document.querySelectorAll('[data-testid="day-stretch"] .cd-tag--chose .cd-mark--right').length,
        tagged: document.querySelectorAll('[data-testid="day-between"] .cd-tag').length,
        titles: cards.every((c) => c.querySelector('[data-testid="day-stretch-title"]').tagName === "H4" && c.querySelector(".cd-miss__h").tagName === "H3"),
        out: cards.flatMap((c) => [...c.querySelectorAll(".cd-tag, .cd-step, .cd-run__key")].filter((e) => out(e, c)).map((e) => e.textContent.slice(0, 40))),
      };
    });
    check(JSON.stringify(drawn.named) === JSON.stringify(behind.map((x) => (x.decision.after === null ? 0 : 1))), "the step the question named is marked \"Named as done\", one where there is one", JSON.stringify(drawn.named));
    check(drawn.crosses === behind.filter((x) => x.a.chosen !== null).length && drawn.ticks === 0 && drawn.tagged === 0 && drawn.titles, "the answer chosen has a cross, a row between has no tag, and the stretch's title is a heading under the procedure's", JSON.stringify(drawn));
    check(drawn.out.length === 0, "no tag, row or fold reaches past its card at 390 px", drawn.out.join(" | "));
    await page.setViewportSize({ width: 320, height: 568 });
    const narrow = await page.evaluate(() => [...document.querySelectorAll('[data-testid="day-miss"]')].flatMap((c) => [...c.querySelectorAll(".cd-tag, .cd-step, .cd-run__key")].filter((e) => { const r = e.getBoundingClientRect(), b = c.getBoundingClientRect(); return r.left < b.left - 0.5 || r.right > b.right + 0.5; }).map((e) => e.textContent.slice(0, 40))));
    const firsts = await page.locator(`${T("day-stretch")} .cd-tag--first`).count();
    check(firsts === want.length && narrow.length === 0, "nor at 320 px, where \"Still to do, first of the three\" is wider than a row", narrow.slice(0, 3).join(" | "));
    await page.setViewportSize({ width: 390, height: 844 });

    /* A folded run: closed at rest, its rows not in the page; a tap opens it and the rows
       are the run's, whole; nothing moves sideways; Enter on its label closes it again. */
    const at = want.findIndex((w) => w.some((p) => p.kind === "run" && p.folded));
    const first = want[at].find((p) => p.kind === "run" && p.folded);
    const run = cards.nth(at).locator(T("day-run")).first();
    const rows = run.locator("xpath=..").locator(T("day-between"));
    const box = await run.boundingBox();
    check(await rows.count() === 0 && await run.getAttribute("aria-expanded") === "false" && await run.evaluate((e) => e.tagName) === "BUTTON" && box.height >= 44, "a folded run is a button, closed at rest, and a target of 44 px", `${box.height}`);
    await run.tap();
    const cut = await rows.evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e.querySelector(".cd-step__text")).textOverflow === "ellipsis").length);
    check(await run.getAttribute("aria-expanded") === "true" && JSON.stringify((await rows.allTextContents()).map(squash)) === JSON.stringify(first.steps.map((x) => squash(`${x.number}${x.action}`))) && cut === 0 && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "a tap opens it: its rows are the run's, whole, and the page does not scroll sideways", JSON.stringify(await rows.allTextContents()).slice(0, 200));
    await run.focus();
    await page.keyboard.press("Enter");
    check(await rows.count() === 0 && await run.getAttribute("aria-expanded") === "false", "and Enter on its label closes it");
  }

  /* Criterion 11: nothing was sent, and nothing kept but the steps missed. */
  check(requests.length === sent, "no request from the clinic opening to the summary", requests.slice(sent).join(" "));
  const was = JSON.parse(kept);
  const record = JSON.stringify({ who: ME, missed: sum.misses.map((m) => ({ procedure: m.patient.procedure, step: m.step.number, day: sgtToday() })) });
  const keptNow = JSON.stringify([[...was[0], [KEPT_KEY, record]].sort(), was[1]]);
  check(!kept.includes(KEPT_KEY) && sum.misses.length >= 4 && await stored(page) === keptNow, "the device holds what it held before the clinic opened, and the steps missed: a procedure, a step and a day each, in a record with a mark of the student, and no count or score", await page.evaluate((k) => localStorage.getItem(k), KEPT_KEY));
  check(await text(page, "day-kept") === "These steps are kept on this device, to be asked again another day.", "the summary says the steps out of place are kept on this device");
  {
    const k = await page.locator(T("day-again")).boundingBox();
    await page.touchscreen.tap(k.x + k.width / 2, k.y + k.height / 2);
    await page.touchscreen.tap(k.x + k.width / 2, k.y + k.height / 2);
  }
  await page.waitForSelector(`${T("clinic-day")}[data-view="sheet"][data-seed="${SEED + 1}"]`);
  await page.waitForTimeout(SETTLE);
  check(await page.getAttribute(T("clinic-day"), "data-view") === "sheet" && await page.getAttribute(T("clinic-day"), "data-seed") === String(SEED + 1), "a double tap on \"Another day\" is one more day, on its sheet: the second tap does not open the clinic");
  check(JSON.stringify(await rowsOnScreen(page)) === JSON.stringify(rowsWanted(open(planOf(SEED + 1, true)), null)) && await page.locator(T("day-back-today")).count() === 0, "\"Another day\" is the next seed's day, back on the sheet: a step missed today is not asked again today");
  check(requests.length === sent && await stored(page) === keptNow, "and still nothing sent, and nothing more kept", `${requests.slice(sent).join(" ")} ${await stored(page) === keptNow}`);

  /* The timer choice is the one thing written. */
  await page.click(`${T("day-timer")} [data-value="untimed"]`);
  check(await page.evaluate(() => localStorage.getItem("eyebot_clinic_timer")) === "off" && await text(page, "day-rules") === W.rules(8, false), "\"No timer\" is written to the device, and the sheet no longer speaks of slow answers");
  const withChoice = JSON.parse(await stored(page));
  check(JSON.stringify([withChoice[0].filter(([k]) => k !== "eyebot_clinic_timer"), withChoice[1]]) === keptNow, "and it is the only other thing written");
  await page.click(`${T("day-timer")} [data-value="timed"]`);
  check(await stored(page) === keptNow, "\"Timed\" takes it off the device again");

  /* The sheet over a question: the options are not on screen, and a number key answers nothing. */
  await openClinic(page);
  await page.click(T("day-peek"));
  await page.keyboard.press("1");
  await page.keyboard.press("0");
  check(await page.getAttribute(T("clinic-day"), "data-view") === "question", "with the sheet over a question a number key answers nothing");
  await page.click(T("day-peek"));
  check(await focused(page) === "day-ask" && await page.locator(T("day-question")).isVisible(), "back from the sheet the focus is on the question's heading");
  await page.keyboard.press("1");
  await page.waitForSelector(`${T("clinic-day")}[data-view="verdict"]`);
  await tap(page, T("day-next"));
  await page.waitForSelector(`${T("clinic-day")}[data-view="question"][data-at="1"]`);
  check(await page.locator(T("day-question")).isVisible() && await page.getAttribute(T("day-peek"), "aria-expanded") === "false", "and the next patient's question is on screen, the sheet closed");
  await ctx.close();
}

/* ── 2 · the clock (criterion 5) ── */
{
  const { ctx, page } = await start(390, 844, { fake: true });
  const day = planOf(SEED, true);
  const allowance = (i) => day.visits[i].decisions[0].allowance;
  const wordsOf = (i) => { const v = day.visits[i]; const d = v.decisions[0]; return [d.after, ...d.options.map((o) => o.step)].filter((n) => n !== null).reduce((n, at) => n + v.patient.steps.find((s) => s.number === at).action.split(/\s+/).filter(Boolean).length, 0); };
  check(day.visits.every((_, i) => allowance(i) === allowanceFor(wordsOf(i))) && new Set(day.visits.map((_, i) => allowance(i))).size > 1, "each question's allowance is the rule's for its words, and they differ", JSON.stringify(day.visits.map((_, i) => allowance(i))));
  await openClinic(page, true);
  const hide = (hidden) => page.evaluate((h) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  const right = (i) => `${T("day-opt")}[data-step="${day.visits[i].decisions[0].step}"]`;
  const m = (i) => day.visits[i].patient.minutes;
  const barAt = () => page.$eval(`${T("day-bar")} i`, (el) => Number(/scaleX\(([\d.]+)\)/.exec(el.style.transform)[1]));

  /* Patient 1: one second inside the allowance is in time. */
  check(await page.locator(T("day-bar")).count() === 1 && Math.abs(await barAt() - 1) < 0.02, "a timed question has a full time bar");
  check(await text(page, "day-ten") === "", "nothing is said of the time at first");
  await page.clock.runFor((allowance(0) - 11) * 1000);
  check(await text(page, "day-ten") === "", "nor with eleven seconds left");
  await page.clock.runFor(2000);
  check(await text(page, "day-ten") === "10 seconds left" && await page.getAttribute(T("day-ten"), "role") === "status", "\"10 seconds left\" is said, politely");
  const low = await barAt();
  check(low > 0 && low < 0.35, "the bar has drained to what is left", String(low));
  await page.clock.runFor(4000);
  check(await text(page, "day-ten") === "", "and is not still said with five seconds left");
  await page.clock.runFor(4000);
  await page.click(right(0));
  check(await text(page, "day-cost") === `The clinic clock moves ${m(0)} min.`, "an answer a second inside the allowance is in time", await text(page, "day-cost"));
  check(await page.locator(T("day-bar")).count() === 0, "the verdict has no bar");
  await tap(page, T("day-next"), true);

  /* Patient 2: a second past it is slow. */
  await page.waitForSelector(`${T("clinic-day")}[data-view="question"][data-at="1"]`);
  check(Math.abs(await barAt() - 1) < 0.02, "the next question's bar is full again");
  await page.clock.runFor((allowance(1) + 1) * 1000);
  check(await barAt() === 0 && await text(page, "day-ten") === "", "past the allowance the bar is empty and nothing more is said");
  await page.click(right(1));
  check(await text(page, "day-cost") === `Slow: the clinic clock moves ${2 * m(1)} min, ${m(1)} min over.`, "an answer a second past the allowance is slow, and costs the visit again", await text(page, "day-cost"));
  await tap(page, T("day-next"), true);

  /* Patient 3: the tab hidden for longer than the allowance, and the answer is in time. */
  await page.waitForSelector(`${T("clinic-day")}[data-view="question"][data-at="2"]`);
  await page.clock.runFor(5000);
  await hide(true);
  await page.clock.runFor((allowance(2) + 60) * 1000);
  await hide(false);
  await page.clock.runFor(5000);
  const mid = await barAt();
  check(Math.abs(mid - (allowance(2) - 10) / allowance(2)) < 0.03, "the time a tab is hidden is not counted: ten seconds are gone, not seventy", String(mid));
  await page.click(right(2));
  check(await text(page, "day-cost") === `The clinic clock moves ${m(2)} min.`, "and the answer is in time", await text(page, "day-cost"));
  await tap(page, T("day-next"), true);

  /* Patient 4: the same wait with the tab shown is slow (so the step above could fail). */
  await page.waitForSelector(`${T("clinic-day")}[data-view="question"][data-at="3"]`);
  await page.clock.runFor((allowance(3) + 70) * 1000);
  await page.click(T("day-unsure"));
  check(await text(page, "day-cost") === `Not sure, and slow: the clinic clock moves ${3 * m(3)} min, ${2 * m(3)} min over.`, "\"Not sure\" past the allowance is slow too", await text(page, "day-cost"));
  await ctx.close();
}
{
  /* Reduced motion: the bar moves in steps. */
  const { ctx, page } = await start(390, 844, { fake: true, extra: { reducedMotion: "reduce" } });
  const day = planOf(SEED, true);
  await openClinic(page, true);
  const a = day.visits[0].decisions[0].allowance;
  const seen = new Set();
  for (let t = 0; t < a - 1; t += 1) {
    await page.clock.runFor(1000);
    seen.add((await page.$eval(`${T("day-bar")} i`, (el) => Number(/scaleX\(([\d.]+)\)/.exec(el.style.transform)[1]))).toFixed(3));
  }
  check(seen.size <= 11 && seen.size >= 9 && await page.$eval(`${T("day-bar")} i`, (el) => parseFloat(getComputedStyle(el).transitionDuration)) < 0.001, "with reduced motion the bar moves in ten steps and does not glide", [...seen].join(" "));
  await ctx.close();
}
{
  /* A day with no timer, remembered from the device. */
  const { ctx, page } = await start(390, 844, { fake: true, storage: { eyebot_clinic_timer: "off" } });
  const day = planOf(SEED, false);
  check(await page.getAttribute(`${T("day-timer")} [data-value="untimed"]`, "aria-checked") === "true" && await page.getAttribute(T("clinic-day"), "data-timed") === "false", "\"No timer\" is read back from the device");
  check(day.visits.every((v) => v.decisions[0].allowance === null), "and the day is planned with no allowance");
  await openClinic(page, true);
  check(await page.locator(T("day-bar")).count() === 0, "a question with no timer has no bar");
  await page.clock.runFor(600_000);
  check(await text(page, "day-ten") === "", "and says nothing of the time");
  await page.click(`${T("day-opt")}[data-step="${day.visits[0].decisions[0].step}"]`);
  check(await text(page, "day-cost") === `The clinic clock moves ${day.visits[0].patient.minutes} min.`, "ten minutes on, a right answer is not slow");
  for (let i = 1; i < 8; i += 1) { await tap(page, T("day-next"), true); await page.keyboard.press("0"); }
  await tap(page, T("day-next"), true);
  check(await text(page, "day-strip") === "Practice day · no timer" && !(await text(page, "day-lost")).includes("slow"), "the summary says \"no timer\" and counts no slow answers", await text(page, "day-lost"));
  await ctx.close();
}

/* ── 3 · the fold, over every question of 30 days at three phone sizes (criteria 3, 4) ── */
for (const [width, height] of [[390, 844], [390, 700], [320, 568]]) {
  const { ctx, page } = await start(width, height, { seed: 1, fake: true });
  const strip = tally(`${width}x${height}: the strip is 56px or less, with none of its words cut`);
  const key = tally(`${width}x${height}: the verdict's key is above the tab bar with no scroll`);
  const sideways = tally(`${width}x${height}: nothing overflows sideways, in the question or the verdict`);
  const whole = tally(`${width}x${height}: no sentence is cut or clamped`);
  const target = tally(`${width}x${height}: every option, "Not sure" and the strip's key is 44px tall or more`);
  let noScroll = 0, questions = 0, least = Infinity;
  const measure = () => page.evaluate(() => {
    const q = (id) => document.querySelector(`[data-testid="${id}"]`);
    const box = document.querySelector(".cd-box");
    const nav = document.querySelector(".gm-nav").getBoundingClientRect();
    const next = q("day-next")?.getBoundingClientRect();
    const opts = document.querySelector(".cd-opts")?.getBoundingClientRect();
    const boxRect = box.getBoundingClientRect();
    const cut = [...document.querySelectorAll(".cd-opt span, .cd-state p, .cd-step__text, .cd-ask, .cd-reason")].filter((el) => {
      const cs = getComputedStyle(el);
      return cs.textOverflow === "ellipsis" || cs.webkitLineClamp !== "none" || el.scrollWidth > el.clientWidth + 1 || (cs.overflow !== "visible" && el.scrollHeight > el.clientHeight + 1);
    }).length;
    return {
      strip: Math.max(q("day-strip").getBoundingClientRect().height, q("day-strip").scrollHeight),
      nextBottom: next ? next.bottom : null, nextTop: next ? next.top : null, navTop: nav.top,
      wide: Math.max(document.documentElement.scrollWidth - window.innerWidth, box.scrollWidth - box.clientWidth),
      scrolls: box.scrollHeight > box.clientHeight + 1,
      optsInView: opts ? Math.min(opts.bottom, boxRect.bottom) - Math.max(opts.top, boxRect.top) : null,
      optsTall: opts ? opts.height : null,
      cut,
      small: [...document.querySelectorAll(".cd-opt, .cd-strip__sheet")].filter((el) => el.getBoundingClientRect().height < 44).length,
    };
  });
  for (let d = 0; d < 30; d += 1) {
    await page.waitForSelector(`${T("clinic-day")}[data-view="sheet"][data-seed="${1 + d}"]`);
    await tap(page, T("day-open"), true, { force: true });
    for (let i = 0; i < 8; i += 1) {
      await page.waitForSelector(`${T("clinic-day")}[data-view="question"][data-at="${i}"]`);
      const q = await measure();
      questions += 1;
      if (!q.scrolls) noScroll += 1;
      least = Math.min(least, q.optsInView >= q.optsTall - 1 ? Infinity : q.optsInView);
      strip.note(q.strip <= 56, `day ${1 + d} patient ${i}: ${q.strip}`);
      sideways.note(q.wide <= 0, `day ${1 + d} patient ${i}: ${q.wide}px`);
      whole.note(q.cut === 0, `day ${1 + d} patient ${i}: ${q.cut} cut in the question`);
      target.note(q.small === 0, `day ${1 + d} patient ${i}: ${q.small} small`);
      await page.keyboard.press(String(1 + ((d + i) % 3)));
      await page.waitForSelector(`${T("clinic-day")}[data-view="verdict"][data-at="${i}"]`);
      const v = await measure();
      strip.note(v.strip <= 56, `day ${1 + d} patient ${i}, verdict: ${v.strip}`);
      key.note(v.nextTop >= 0 && v.nextBottom <= v.navTop, `day ${1 + d} patient ${i}: the key ends at ${v.nextBottom}, the tab bar starts at ${v.navTop}`);
      sideways.note(v.wide <= 0, `day ${1 + d} patient ${i}, verdict: ${v.wide}px`);
      whole.note(v.cut === 0, `day ${1 + d} patient ${i}: ${v.cut} cut in the verdict`);
      if (d === 0 && i < 2) {
        /* The strip with its longer label, "Back to the patient". */
        await page.click(T("day-peek"));
        const open = await page.evaluate(() => { const s = document.querySelector('[data-testid="day-strip"]'); return Math.max(s.getBoundingClientRect().height, s.scrollHeight); });
        strip.note(open <= 56, `patient ${i}, with the sheet open: ${open}`);
        await page.click(T("day-peek"));
      }
      await tap(page, T("day-next"), true);
    }
    await tap(page, T("day-again"), true);
  }
  strip.done(`${questions} questions and their verdicts`); key.done(`${questions} verdicts`); sideways.done(`${questions}`); whole.done(`${questions}`); target.done(`${questions}`);
  if (width === 390 && height === 844) check(noScroll >= 0.9 * questions, `390x844: nine questions in ten need no scroll (${noScroll} of ${questions})`);
  if (width === 390 && height === 700) check(least >= 250, `390x700: where the options do not all fit, at least 250px of them are in view at rest (least ${least === Infinity ? "all fit" : Math.round(least)})`);
  await ctx.close();
}

/* ── 4 · a laptop, by keyboard alone (criterion 9), with the sheet beside the question ── */
{
  const { ctx, page } = await start(1440, 900, { touch: false });
  const day = planOf(SEED, true);
  /* Tab to the timer, arrow to "No timer" and back, Tab to the key, Enter. */
  let hops = 0;
  while (await page.evaluate(() => document.activeElement?.getAttribute("role")) !== "radio" && hops < 40) { await page.keyboard.press("Tab"); hops += 1; }
  check(await page.evaluate(() => document.activeElement?.dataset.value) === "timed", "Tab reaches the timer choice, on the one chosen", `after ${hops} tabs`);
  await page.keyboard.press("ArrowRight");
  check(await page.evaluate(() => document.activeElement?.dataset.value) === "untimed" && await page.getAttribute(T("clinic-day"), "data-timed") === "false", "an arrow moves it and chooses");
  await page.keyboard.press("ArrowLeft");
  check(await page.getAttribute(T("clinic-day"), "data-timed") === "true", "and back");
  await page.keyboard.press("Tab");
  check(await focused(page) === "day-open", "the next Tab is the gold key");
  await page.keyboard.press("Enter");
  await page.waitForSelector(T("day-question"));
  check(await focused(page) === "day-ask", "the clinic opens with the focus on the question's heading");
  check(await page.getAttribute(T("day-ask"), "aria-describedby") === "cd-who cd-state" && await page.getAttribute(T("day-who"), "id") === "cd-who" && await page.getAttribute(T("day-state"), "id") === "cd-state", "which is described by the patient and the state line: a screen reader is given the step done before the question");
  check(await page.locator(`.cd-side ${T("day-sheet")}`).isVisible() && await page.locator(T("day-peek")).isHidden(), "on a laptop the sheet is beside the question, and the strip has no key for it");
  const order = await page.evaluate(() => {
    const at = (sel) => document.querySelector(sel);
    const before = (a, b) => !!(at(a).compareDocumentPosition(at(b)) & Node.DOCUMENT_POSITION_FOLLOWING);
    return before('[data-testid="day-who"]', '[data-testid="day-state"]') && before('[data-testid="day-state"]', '[data-testid="day-ask"]') && before('[data-testid="day-ask"]', '[data-testid="day-opt"]') && before('[data-testid="day-unsure"]', '[data-testid="day-strip"]');
  });
  check(order, "in reading order: the patient, the state line, the heading, the options, then the strip");
  let state = open(day), called = 0;
  const notes = notesFor();
  const picks = ["right", "wrong", "unsure", "right", "wrong", "right", "unsure", "wrong"];
  for (let i = 0; i < 8; i += 1) {
    check(await page.getAttribute(`.cd-side ${T("day-row")}[aria-current="true"]`, "aria-current") === "true" && (await page.$$eval(`.cd-side ${T("day-row")}`, (rows) => rows.findIndex((r) => r.getAttribute("aria-current") === "true"))) === i, `patient ${i + 1}: their row is the one marked, in words too ("${W.rowState(state, i, i)}")`);
    state = await play(page, state, called, picks[i], picks[i] === "unsure" && i > 3 ? "n" : "key", notes);
    if (i === 0) {
      const by = (await page.getAttribute(T("day-verdict-h"), "aria-describedby")).split(" ");
      check(by.includes("cd-reason") && by.includes("cd-cost") && await page.getAttribute(T("day-reason"), "id") === "cd-reason" && await page.getAttribute(T("day-cost"), "id") === "cd-cost", "the verdict's heading is described by its reason and its cost, so a screen reader is given both without the list");
      check(JSON.stringify(await rowsOnScreen(page)) === JSON.stringify(rowsWanted(state, 0)), "the sheet beside it has the answer's row filled");
      await page.keyboard.press("1");
      check(await page.getAttribute(T("clinic-day"), "data-view") === "verdict", "a number key on the verdict answers nothing");
    }
    called = clock(state);
    await page.keyboard.press("Tab");
    check(await focused(page) === "day-next", `patient ${i + 1}: one Tab from the verdict's heading is its key`);
    await page.keyboard.press("Enter");
  }
  for (const t of Object.values(notes)) t.done("8 questions, by keyboard");
  await page.waitForSelector(`${T("clinic-day")}[data-view="summary"]`);
  const sum = summary(state);
  check(await text(page, "day-closed") === W.closedLine(sum) && await text(page, "day-right") === W.rightLine(sum), "the keyboard's day ends on its summary", await text(page, "day-closed"));
  check(await focused(page) === "day-closed", "with the focus on the summary's sentence");
  /* Since the debrief (phase 3) the folded runs of the misses are keys, in the page's order
     before "Another day": Tab walks them, each once, and nothing else, and then the key. */
  const folds = await page.locator(T("day-run")).count();
  const stops = [];
  for (let i = 0; i <= folds; i += 1) { await page.keyboard.press("Tab"); stops.push(await focused(page)); }
  check(folds > 0 && JSON.stringify(stops) === JSON.stringify([...Array(folds).fill("day-run"), "day-again"]), "and Tab from the summary's sentence walks the folded runs, then \"Another day\", and nothing else", JSON.stringify(stops));
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Space");
  check(await page.locator(`${T("day-run")}[aria-expanded="true"]`).count() === 1 && await focused(page) === "day-run", "Space on a folded run opens it, and the focus stays on its label");
  await ctx.close();
}

/* ── 5 · the day's name, the address, and the pools that are not eight ── */
{
  const ctx = await seededContext(b, base, student, { width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(`${base}/cases/day`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector(`${T("clinic-day")}[data-view="sheet"]`);
  const named = seedOf(`${sgtToday()}:${seedOf(student.student_id).toString(36)}`);
  check(await page.getAttribute(T("clinic-day"), "data-seed") === String(named), "with no seed in the address the day is named by the date in Singapore and a mark of the student", `${await page.getAttribute(T("clinic-day"), "data-seed")} for ${named}`);
  const rows = await rowsOnScreen(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(`${T("clinic-day")}[data-view="sheet"]`);
  check(JSON.stringify(await rowsOnScreen(page)) === JSON.stringify(rows) && JSON.stringify(rows) === JSON.stringify(rowsWanted(open(planOf(named, true)), null)), "and it is the same day after a reload");
  await ctx.close();
}
{
  const { ctx, page } = await start(390, 844, { from: [] });
  check(await page.getAttribute(T("clinic-day"), "data-view") === "nobody" && (await page.textContent(T("clinic-day"))).includes("No patient can be booked yet."), "a pool with nobody in it says so, and offers the waiting room");
  check(await page.locator(`${T("clinic-day")} a[href="/cases"]`).count() === 1 && await page.locator(".gm-key--gold").count() === 0, "with a key to the waiting room that is not gold");
  const hop = await page.request.get(`${base}/cases/day`, { maxRedirects: 0 });
  const old = await page.request.get(`${base}/cases/C001`, { maxRedirects: 0 });
  check(hop.status() === 200 && old.status() === 307 && old.headers().location.endsWith("/cases/C001/talk?mode=type"), "/cases/day is this screen, and a case's old address still goes to its consult room", `${hop.status()} ${old.status()} ${old.headers().location}`);
  await ctx.close();
}
{
  /* A student with three procedures unlocked: three patients, and still no two on one. */
  const kinds = [...new Set(POOL.map((p) => p.procedure))].slice(0, 3);
  const few = POOL.filter((p) => kinds.includes(p.procedure));
  const { ctx, page } = await start(390, 844, { from: few });
  const day = planOf(SEED, true, few);
  check(day.visits.length === 3 && few.length > 3 && JSON.stringify(await rowsOnScreen(page)) === JSON.stringify(rowsWanted(open(day), null)), "a pool of three procedures books three patients, one on each", JSON.stringify(await rowsOnScreen(page)));
  check(await text(page, "day-rules") === W.rules(3, true), "and the sheet says three");
  await openClinic(page);
  check(await text(page, "day-place") === "Patient 1 of 3", "the strip counts to three");
  await ctx.close();
}
{
  /* The pool cannot be read. */
  const ctx = await seededContext(b, base, student, { width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  await ctx.route("**/api/cases/day", (r) => r.fulfill(J({ detail: "away" }, 503)));
  const page = await ctx.newPage();
  await page.goto(`${base}/cases/day`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector(`${T("clinic-day")} [role="alert"]`);
  check(!(await page.textContent(T("clinic-day"))).includes("No patient can be booked yet."), "it does not say nobody can be booked");
  check((await page.textContent(T("clinic-day"))).includes("The clinic didn’t open"), "a pool that cannot be read is an error with a way to reload, not an empty day");
  await ctx.close();
}

/* ── 6 · the door in the waiting room ── */
for (const [width, height, touch] of [[390, 844, true], [1440, 900, false]]) {
  const ctx = await seededContext(b, base, student, { width, height }, touch ? { hasTouch: true, isMobile: true } : {});
  await ctx.route("**/api/cases/day", (r) => r.fulfill(J({ patients: POOL })));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${base}/cases`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector(T("day-door"));
  const door = page.locator(T("day-door"));
  const box = await door.boundingBox();
  const nav = await page.locator(".gm-nav").boundingBox();
  check(await page.locator(`${T("waiting-room")} a[href="/cases/day"]`).count() === 1 && await door.isVisible(), `${width}: the waiting room has one door to the practice day`);
  check(box.height >= 44 && box.x >= 0 && box.x + box.width <= width && (width > 700 || box.y + box.height <= nav.y), `${width}: it is a thumb tall, on screen and clear of the tab bar`, JSON.stringify(box));
  check(await page.locator(`${T("waiting-room")} .gm-key--gold`).count() === 1 && !(await door.evaluate((el) => el.matches(".gm-key--gold, .gm-key--gold *"))), `${width}: it is not gold: CALL IN is still the one gold key`);
  await door.click();
  await page.waitForSelector(`${T("clinic-day")}[data-view="sheet"]`);
  check(new URL(page.url()).pathname === "/cases/day", `${width}: it opens the day's sheet`);
  await ctx.close();
}

/* ── 7 · a step missed on another day is asked again ── */
{
  const ago = (n) => sgtToday(Date.now() - n * 86_400_000);
  const own = planOf(SEED, true);
  const inDay = own.visits.map((v) => v.patient.procedure);
  /* X is a procedure the seed books, owed a step that is not the one the seed asks; Y is one
     the seed leaves out. A second step of X, as old, waits its turn. Another student has a
     record on the device too. */
  const X = own.visits[2].patient;
  const [xStep, xWait] = askable(X.procedure, X.steps).map((q) => q.number).filter((n) => n !== own.visits[2].decisions[0].step);
  const Y = POOL.find((p) => !inDay.includes(p.procedure));
  const yStep = askable(Y.procedure, Y.steps)[0].number;
  const theirs = { who: seedOf("S999").toString(36), missed: [{ procedure: X.procedure, step: xStep, day: ago(5) }] };
  const mine = [{ procedure: X.procedure, step: xStep, day: ago(1) }, { procedure: Y.procedure, step: yStep, day: ago(3) }, { procedure: X.procedure, step: xWait, day: ago(1) }];
  check(xWait !== undefined && ME !== theirs.who, "the example has two steps to owe on one procedure, and two students");
  const { ctx, page, requests } = await start(390, 844, { storage: { [KEPT_KEY]: JSON.stringify({ who: ME, missed: mine, others: [theirs] }) } });
  const back = asksBack(owed(readKept(JSON.stringify({ who: ME, missed: mine }), ME), sgtToday()), POOL, 4);
  check(JSON.stringify(back) === JSON.stringify([mine[1], mine[0]]), "what is asked back is the oldest miss first, and one a procedure", JSON.stringify(back));
  const day = planDay(pickPatients(POOL, SEED, PATIENTS, undefined, [Y.procedure, X.procedure]), SEED, true, undefined, back);
  const xAt = day.visits.findIndex((v) => v.patient.procedure === X.procedure);
  const yAt = day.visits.findIndex((v) => v.patient.procedure === Y.procedure);
  check(yAt >= 0 && xAt >= 0 && day.visits[xAt].decisions[0].step === xStep && day.visits[yAt].decisions[0].step === yStep && day.visits.length === 8, "the day planned here books the procedure the seed left out, and asks both owed steps");
  check(JSON.stringify(await rowsOnScreen(page)) === JSON.stringify(rowsWanted(open(day), null)) && (await rowsOnScreen(page)).some((r) => r.includes(Y.procedure)), "the sheet is that day: the owed procedure is booked", JSON.stringify(await rowsOnScreen(page)));
  check(await text(page, "day-back-today") === "Some of today's questions are steps you missed on an earlier day.", "the sheet says the day asks again, and not which question or how many", await page.locator(T("day-back-today")).count() ? await text(page, "day-back-today") : "no line");
  check(!/missed this step|yesterday|days ago/i.test(await page.textContent(T("clinic-day"))), "and nothing on the sheet marks a row");

  /* One fresh miss among the rest, so that the device ends with a let go, a kept again and a new one. */
  const freshAt = day.visits.findIndex((_, i) => i !== xAt && i !== yAt);
  const sent = requests.length;
  await openClinic(page);
  const notes = notesFor();
  const said = [];
  let state = open(day), called = 0;
  for (let i = 0; i < day.visits.length; i += 1) {
    state = await play(page, state, called, i === yAt || i === freshAt ? "wrong" : "right", "press", notes);
    said.push(await page.locator(T("day-back")).count() ? await text(page, "day-back") : null);
    if (i === xAt) check((await page.getAttribute(T("day-verdict-h"), "aria-describedby")).split(" ").includes("cd-back") && await page.locator("#cd-back").count() === 1, "a screen reader is given the line with the verdict");
    called = clock(state);
    await tap(page, T("day-next"));
  }
  for (const t of Object.values(notes)) t.done("8 questions, two of them asked again");
  check(said[xAt] === "You missed this step yesterday. Right this time: it is no longer kept.", "after a right answer the verdict says when it was missed and that it is let go", String(said[xAt]));
  check(said[yAt] === "You missed this step 3 days ago. It stays kept, to be asked again another day.", "after a wrong one, that it will be asked again", String(said[yAt]));
  check(said.every((line, i) => (i === xAt || i === yAt) === (line !== null)), "and no other verdict says it", JSON.stringify(said));
  await page.waitForSelector(`${T("clinic-day")}[data-view="summary"]`);
  const held = JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEPT_KEY));
  const fresh = day.visits[freshAt];
  /* In the order written: what was kept and untouched, then today's two in the order answered. */
  const todays = [[yAt, { procedure: Y.procedure, step: yStep, day: sgtToday() }], [freshAt, { procedure: fresh.patient.procedure, step: fresh.decisions[0].step, day: sgtToday() }]].sort(([a], [b]) => a - b).map(([, m]) => m);
  const want = [{ procedure: X.procedure, step: xWait, day: ago(1) }, ...todays];
  check(JSON.stringify(held.missed) === JSON.stringify(want), "the device then holds the step that waited, the one missed again with today's day, and today's new miss: the one got right is gone", JSON.stringify(held.missed));
  check(held.who === ME && JSON.stringify(held.others) === JSON.stringify([theirs]) && Object.keys(held).sort().join() === "missed,others,who", "the other student's record is as it was, beside mine");
  check(requests.length === sent, "and nothing was sent", requests.slice(sent).join(" "));
  check(await text(page, "day-kept") === "These steps are kept on this device, to be asked again another day.", "the summary says they are kept");
  await ctx.close();
}
{
  /* One step owed, and a device that then drops every write without a word: the verdict
     says when it was missed and promises nothing; the summary does not say its misses are
     kept. Only reading the device back can tell. */
  const ago1 = sgtToday(Date.now() - 86_400_000);
  const own = planOf(SEED, true);
  const X = own.visits[1].patient;
  const xStep = askable(X.procedure, X.steps).map((q) => q.number).find((n) => n !== own.visits[1].decisions[0].step);
  const seeded = JSON.stringify({ who: ME, missed: [{ procedure: X.procedure, step: xStep, day: ago1 }] });
  const { ctx, page } = await start(390, 844, { storage: { [KEPT_KEY]: seeded } });
  const day = planDay(pickPatients(POOL, SEED, PATIENTS, undefined, [X.procedure]), SEED, true, undefined, [{ procedure: X.procedure, step: xStep }]);
  check(JSON.stringify(day.visits.map((v) => v.patient.id)) === JSON.stringify(own.visits.map((v) => v.patient.id)) && day.visits[1].decisions[0].step === xStep, "a procedure the seed books anyway: the seed's own patients, and the owed step asked");
  check(await text(page, "day-back-today") === "One of today's questions is a step you missed on an earlier day.", "one owed: the sheet says one");
  /* Every write: letting go of the last step removes the entry (kept.ts's `put`), so a
     device that only dropped `setItem` would take this one. */
  await page.evaluate(() => { Storage.prototype.setItem = () => {}; Storage.prototype.removeItem = () => {}; });
  await openClinic(page);
  const notes = notesFor();
  let state = open(day), called = 0;
  for (let i = 0; i < day.visits.length; i += 1) {
    state = await play(page, state, called, i === 1 ? "right" : i === 3 ? "wrong" : "right", "press", notes);
    if (i === 1) check(await text(page, "day-back") === "You missed this step yesterday.", "where the device takes no write, the verdict says when it was missed and nothing of what is kept", await text(page, "day-back"));
    called = clock(state);
    await tap(page, T("day-next"));
  }
  for (const t of Object.values(notes)) t.done("8 questions on a device that takes no write");
  await page.waitForSelector(`${T("clinic-day")}[data-view="summary"]`);
  check(await page.locator(T("day-miss")).count() === 1 && await page.locator(T("day-kept")).count() === 0, "and the summary lists its miss without saying it is kept");
  check(await page.evaluate((k) => localStorage.getItem(k), KEPT_KEY) === seeded, "the device holds what it held");
  await ctx.close();
}

{
  /* A sheet left open past midnight: a miss is dated the day of the press, not of the plan,
     so "Another day" a minute later does not ask it again as yesterday's. */
  const { ctx, page } = await start(390, 844, { fake: true, storage: { eyebot_clinic_timer: "off" } });
  const day = planOf(SEED, false);
  await openClinic(page, true);
  await page.clock.setSystemTime(new Date(Date.now() + 86_400_000));
  const tomorrow = sgtToday(Date.now() + 86_400_000);
  const notes = notesFor();
  let state = await play(page, open(day), 0, "wrong", "key", notes);
  const held = JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEPT_KEY));
  check(tomorrow !== sgtToday() && JSON.stringify(held.missed) === JSON.stringify([{ procedure: day.visits[0].patient.procedure, step: day.visits[0].decisions[0].step, day: tomorrow }]), "a miss is kept with the day it was made on, though the sheet was planned the day before", JSON.stringify(held.missed));
  const go = async () => { await page.keyboard.press("Tab"); await page.keyboard.press("Enter"); };
  for (let i = 1; i < day.visits.length; i += 1) {
    await go();
    state = await play(page, state, clock(state), "right", "key", notes);
  }
  await go();
  await page.waitForSelector(`${T("clinic-day")}[data-view="summary"]`);
  /* The miss's folded runs are keys before "Another day" (phase 3): Tab past them. */
  for (let i = await page.locator(T("day-run")).count(); i > 0; i -= 1) await page.keyboard.press("Tab");
  await go();
  await page.waitForSelector(`${T("clinic-day")}[data-view="sheet"]`);
  check(await page.locator(T("day-back-today")).count() === 0, "and the next day played that night does not ask it again");
  await ctx.close();
}

/* ── 8 · a key under the sheet forgets what is kept ── */
{
  const ago = (n) => sgtToday(Date.now() - n * 86_400_000);
  const own = planOf(SEED, true);
  const inDay = own.visits.map((v) => v.patient.procedure);
  const Y = POOL.find((p) => !inDay.includes(p.procedure));
  const yStep = askable(Y.procedure, Y.steps)[0].number;
  const theirs = { who: seedOf("S999").toString(36), missed: [{ procedure: Y.procedure, step: yStep, day: ago(5) }] };
  const mine = [{ procedure: Y.procedure, step: yStep, day: ago(2) }];
  const seeded = JSON.stringify({ who: ME, missed: mine, others: [theirs] });
  const at = (page) => page.getAttribute(T("day-kept-box"), "data-at");
  const kept = (page) => page.evaluate((k) => localStorage.getItem(k), KEPT_KEY);

  /* Nothing kept: no section, and no key. */
  {
    const { ctx, page } = await start(390, 844);
    check(await page.locator(T("day-kept-box")).count() === 0 && await page.locator(T("day-forget")).count() === 0, "with nothing kept the sheet has no key that forgets");
    await ctx.close();
  }
  {
    /* Written once and then reloaded, not seeded by an init script: the last step here
       reloads, and an init script would write the record back. */
    const { ctx, page, requests } = await start(390, 844);
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEPT_KEY, seeded]);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(T("day-kept-box"));
    check((await rowsOnScreen(page)).some((r) => r.includes(Y.procedure)), "a step kept from another day: its procedure is booked, as section 7 holds");
    const box = flat(await page.textContent(T("day-kept-box")));
    check(box === "Kept on this device" + "Steps you missed, to be asked again another day." + "Forget my missed steps", "under the rows: what is kept and one key, with no step, procedure or number named", box);
    const key = await page.locator(T("day-forget")).boundingBox();
    const lastRow = await page.locator(T("day-row")).last().boundingBox();
    check(key.height >= 44 && key.y >= lastRow.y + lastRow.height && key.x >= 0 && key.x + key.width <= 390, "the key is a thumb tall and under the last patient", JSON.stringify(key));
    check(await page.locator(".gm-key--gold").count() === 1 && !(await page.locator(T("day-forget")).evaluate((el) => el.matches(".gm-key--gold, .gm-key--gold *, .gm-key, .gm-key *"))), "it is a plain key: OPEN THE CLINIC is still the one gold key");
    const sheetTop = await page.locator(T("day-sheet")).boundingBox();
    check(await page.evaluate(() => document.querySelector('[data-testid="day-kept-box"]').compareDocumentPosition(document.querySelector('[data-testid="day-sheet"]')) & Node.DOCUMENT_POSITION_PRECEDING) > 0 && sheetTop.y < key.y, "and the section is after the sheet, never over it");

    /* Two presses in one frame: the second lands where "Keep them" comes up, and is not counted. */
    await settle(page);
    await page.locator(T("day-forget")).scrollIntoViewIfNeeded();
    const rest = await page.locator(T("day-forget")).boundingBox();
    await page.evaluate(() => { const k = document.querySelector('[data-testid="day-forget"]'); k.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })); });
    await page.waitForSelector(T("day-forget-yes"));
    await page.evaluate(() => { for (const id of ["day-forget-no", "day-forget-yes"]) document.querySelector(`[data-testid="${id}"]`).dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 })); });
    await page.waitForTimeout(50);
    check(await at(page) === "asked" && await kept(page) === seeded, "a second tap straight after the first neither keeps nor forgets: the question stays, the device is as it was");
    check(await text(page, "day-forget-ask") === "Forget the steps kept for you on this device? Today will be planned again without them.", "the question says whose, where, and that today changes", await text(page, "day-forget-ask"));
    const no = await page.locator(T("day-forget-no")).boundingBox();
    const yes = await page.locator(T("day-forget-yes")).boundingBox();
    check(await text(page, "day-forget-no") === "Keep them" && await text(page, "day-forget-yes") === "Forget them" && Math.abs(no.x - rest.x) < 1 && yes.x >= no.x + no.width + 12 && Math.abs(yes.y - no.y) < 1 && no.height >= 44 && yes.height >= 44, "\"Keep them\" is at the resting key's edge, \"Forget them\" beside it and 12px clear, each a thumb tall", JSON.stringify([rest, no, yes]));
    /* Where the finger was when it pressed the resting key: whatever is drawn there now, it
       is not the key that forgets. */
    const under = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("[data-testid]")?.dataset.testid ?? null, [rest.x + rest.width / 2, rest.y + rest.height / 2]);
    check(under !== "day-forget-yes" && rest.y >= 0 && rest.y + rest.height <= 844, "and \"Forget them\" is not under the finger that pressed the resting key", String(under));
    check(await focused(page) === "day-forget-no", "focus is on \"Keep them\"", String(await focused(page)));

    await tap(page, T("day-forget-no"));
    await page.waitForSelector(T("day-forget"));
    check(await at(page) === "rest" && await kept(page) === seeded && await focused(page) === "day-forget", "\"Keep them\" changes nothing on the device, and focus is back on the key");

    const sent = requests.length;
    await tap(page, T("day-forget"));
    await tap(page, T("day-forget-yes"));
    await page.waitForSelector(T("day-forgotten"));
    check(await text(page, "day-forgotten") === "Forgotten. No step of yours is kept on this device. Today was planned again without them.", "then it says so, and that today was planned again", await text(page, "day-forgotten"));
    check(await kept(page) === JSON.stringify(theirs), "the device holds the other student's record alone, to the byte, and my mark nowhere", String(await kept(page)));
    check(JSON.stringify(await rowsOnScreen(page)) === JSON.stringify(rowsWanted(open(own), null)) && await page.locator(T("day-back-today")).count() === 0, "the sheet is the seed's own day, and no longer says it asks again");
    check(await focused(page) === "day-forgotten" && await page.getAttribute(T("day-forgotten"), "role") === "status" && await page.locator(T("day-forget")).count() === 0 && flat(await page.textContent(`${T("day-kept-box")} h2`)) === "Kept on this device", "focus is on the sentence, under its heading, and the key is gone");
    check(requests.length === sent, "and nothing was sent", requests.slice(sent).join(" "));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(T("day-sheet"));
    check(await page.locator(T("day-kept-box")).count() === 0 && await kept(page) === JSON.stringify(theirs), "after a reload the section is gone: nothing of mine is kept");
    await ctx.close();
  }
  /* Opening the clinic with the question up keeps them. */
  {
    const { ctx, page } = await start(390, 844, { storage: { [KEPT_KEY]: seeded } });
    await tap(page, T("day-forget"));
    await page.waitForSelector(T("day-forget-yes"));
    await openClinic(page);
    check(await kept(page) === seeded, "the clinic opened with the question up: nothing is forgotten");
    /* And the question is not up when the sheet comes back: a day of misses, then "Another day". */
    const back = [mine[0]];
    const day = planDay(pickPatients(POOL, SEED, PATIENTS, undefined, [Y.procedure]), SEED, true, undefined, back);
    const notes = notesFor();
    let state = open(day), called = 0;
    for (let i = 0; i < day.visits.length; i += 1) {
      state = await play(page, state, called, "wrong", "press", notes);
      called = clock(state);
      await tap(page, T("day-next"));
    }
    await page.waitForSelector(`${T("clinic-day")}[data-view="summary"]`);
    await tap(page, T("day-again"), false, { force: true });
    await page.waitForSelector(T("day-kept-box"));
    check(await at(page) === "rest" && await page.locator(T("day-forget")).count() === 1 && await page.locator(T("day-forget-yes")).count() === 0, "after that day the sheet comes back with the key at rest, the question gone", String(await at(page)));
    await ctx.close();
  }
  /* A laptop, by keyboard alone, a student alone on the device whose one miss is today's:
     nothing of today is planned from it, so no sentence says today changes, and the entry
     itself goes. */
  {
    const today = JSON.stringify({ who: ME, missed: [{ procedure: Y.procedure, step: yStep, day: sgtToday() }] });
    const { ctx, page } = await start(1440, 900, { touch: false, storage: { [KEPT_KEY]: today } });
    check(JSON.stringify(await rowsOnScreen(page)) === JSON.stringify(rowsWanted(open(own), null)) && await page.locator(T("day-forget")).count() === 1, "a miss of today is not asked today, and can be forgotten");
    /* A slow double click, on the resting key's right end. Here the question is as long as
       the resting sentence and the keys do not move down, so this is where "Forget them"
       could come up under the pointer. No point of the resting key may be on it, and the
       second click of one gesture (the browser counts it: `detail` 2) never forgets. */
    await page.locator(T("day-forget")).scrollIntoViewIfNeeded();
    await settle(page);
    const rest = await page.locator(T("day-forget")).boundingBox();
    const edge = [rest.x + rest.width - 6, rest.y + rest.height / 2];
    await page.mouse.click(...edge);
    await page.waitForSelector(T("day-forget-yes"));
    await page.waitForTimeout(350);
    const hits = await page.evaluate(([x, y, w, h]) => {
      const out = [];
      for (let i = 0; i <= 12; i += 1) for (let j = 0; j <= 4; j += 1) out.push(document.elementFromPoint(x + 1 + ((w - 2) * i) / 12, y + 1 + ((h - 2) * j) / 4)?.closest("[data-testid]")?.dataset.testid ?? null);
      return [...new Set(out)];
    }, [rest.x, rest.y, rest.width, rest.height]);
    check(!hits.includes("day-forget-yes") && hits.includes("day-forget-no"), "no point of the resting key is on \"Forget them\" once the question is up", JSON.stringify(hits));
    await page.mouse.click(...edge, { clickCount: 2 });
    await page.waitForTimeout(50);
    check(await kept(page) === today && await page.locator(T("day-forgotten")).count() === 0, "a slow second click where the first was forgets nothing");
    if (await page.locator(T("day-forget-yes")).count() === 0) { await page.click(T("day-forget")); await page.waitForSelector(T("day-forget-yes")); await page.waitForTimeout(350); }
    await page.locator(T("day-forget-yes")).evaluate((el) => el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 })));
    await page.waitForTimeout(50);
    check(await kept(page) === today && await at(page) === "asked", "and the second click of a double click on \"Forget them\" itself is not counted");
    check(await page.locator(`${T("day-kept-box")} [role="group"][aria-labelledby="cd-forget-ask"]`).count() === 1 && await page.locator("#cd-forget-ask").count() === 1, "the two keys are a group named by the question");
    await page.focus(T("day-forget-no"));
    await page.keyboard.press("Enter");
    await page.waitForSelector(T("day-forget"));
    check(await focused(page) === "day-forget" && await kept(page) === today, "by keyboard \"Keep them\" puts focus back on the key");
    await page.keyboard.press("Enter");
    await page.waitForSelector(T("day-forget-yes"));
    check(await focused(page) === "day-forget-no", "Enter on the key asks, with focus on \"Keep them\": a second Enter keeps");
    check(await text(page, "day-forget-ask") === "Forget the steps kept for you on this device?", "the question does not say today changes where it will not", await text(page, "day-forget-ask"));
    await page.keyboard.press("Tab");
    check(await focused(page) === "day-forget-yes", "Tab goes from \"Keep them\" to \"Forget them\"");
    await page.keyboard.press("Enter");
    await page.waitForSelector(T("day-forgotten"));
    check(await text(page, "day-forgotten") === "Forgotten. No step of yours is kept on this device." && await kept(page) === null, "by keyboard: forgotten, and the device has no entry at all", String(await kept(page)));
    await ctx.close();
  }
  /* A device that takes no change: it is not said to be forgotten. */
  {
    const { ctx, page } = await start(390, 844, { storage: { [KEPT_KEY]: seeded } });
    await page.evaluate(() => { Storage.prototype.setItem = () => {}; Storage.prototype.removeItem = () => {}; });
    await tap(page, T("day-forget"));
    await tap(page, T("day-forget-yes"));
    await page.waitForSelector(T("day-forget-failed"));
    check(await text(page, "day-forget-failed") === "This device could not forget them. Your missed steps may still be kept." && await page.getAttribute(T("day-forget-failed"), "role") === "alert", "where the device takes no change the screen says so", await text(page, "day-forget-failed"));
    check(await page.locator(T("day-forgotten")).count() === 0 && await kept(page) === seeded && await focused(page) === "day-forget" && (await rowsOnScreen(page)).some((r) => r.includes(Y.procedure)), "nothing is said to be forgotten, the key is there to try again, and the day still asks the step");
    await ctx.close();
  }
  /* Alone on a device that will not remove its entry, and a device that throws on every
     read: neither is said to be forgotten. */
  for (const [name, breakIt] of [["will not remove", () => { Storage.prototype.removeItem = () => {}; }], ["throws on a read", () => { Storage.prototype.getItem = () => { throw new Error("no storage"); }; }], ["throws on a change", () => { Storage.prototype.removeItem = () => { throw new Error("no storage"); }; Storage.prototype.setItem = () => { throw new Error("no storage"); }; }]]) {
    const alone = JSON.stringify({ who: ME, missed: mine });
    const { ctx, page } = await start(390, 844, { storage: { [KEPT_KEY]: alone } });
    await page.evaluate(breakIt);
    await tap(page, T("day-forget"));
    await tap(page, T("day-forget-yes"));
    await page.waitForSelector(`${T("day-forget-failed")}, ${T("day-forgotten")}`);
    check(await page.locator(T("day-forgotten")).count() === 0 && await page.locator(T("day-forget-failed")).count() === 1 && await page.locator(T("day-forget")).count() === 1, `a device that ${name}: not forgotten, said so, and the key is there`);
    await ctx.close();
  }
}

/* ── 9 · what is kept on ── */
{
  const ago = (n) => sgtToday(Date.now() - n * 86_400_000);
  const kept = (page) => page.evaluate((k) => localStorage.getItem(k), KEPT_KEY);
  const own = planOf(SEED, true);
  /* X is the first patient the seed books, owed a step the seed does not ask of them. */
  const X = own.visits[0].patient;
  const xStep = askable(X.procedure, X.steps).map((q) => q.number).find((n) => n !== own.visits[0].decisions[0].step);
  const xMiss = { procedure: X.procedure, step: xStep, day: ago(1) };
  const theirs = { who: seedOf("S999").toString(36), missed: [{ procedure: X.procedure, step: xStep, day: ago(5) }] };
  const owing = planDay(pickPatients(POOL, SEED, PATIENTS, undefined, [X.procedure]), SEED, true, undefined, [xMiss]);
  check(xStep !== undefined && owing.visits[0].patient.id === X.id && owing.visits[0].decisions[0].step === xStep, "the example: the first patient is asked the owed step");

  /* The last owed step let go. Alone on the device: no entry at all. Beside another
     student: theirs at the head, as it was, and my mark nowhere. */
  for (const [name, others, want] of [["alone on the device", [], null], ["beside another student", [theirs], JSON.stringify(theirs)]]) {
    const { ctx, page } = await start(390, 844, { storage: { [KEPT_KEY]: JSON.stringify({ who: ME, missed: [xMiss], ...(others.length ? { others } : {}) }) } });
    await openClinic(page);
    await play(page, open(owing), 0, "right", "press", notesFor());
    const now = await kept(page);
    check(now === want, `the last owed step let go, ${name}: no mark of mine is left${want === null ? ", and no entry" : ", and theirs is at the head as it was"}`, String(now));
    check(await text(page, "day-back") === "You missed this step yesterday. Right this time: it is no longer kept.", `and the verdict says it is no longer kept (${name})`, await text(page, "day-back"));
    await ctx.close();
  }

  /* A sentence of X's checklist edited since the miss: the step is no longer asked. */
  const edited = POOL.map((p) => (p.procedure === X.procedure ? { ...p, steps: p.steps.map((s) => (s.number === xStep ? { ...s, action: `${s.action} (edited)` } : s)) } : p));
  check(!askable(X.procedure, edited.find((p) => p.procedure === X.procedure).steps).some((s) => s.number === xStep), "the example: with its sentence edited the step is not asked of the checklist");
  {
    /* A device that writes and will not remove: the entry is still there, and the verdict
       says when the step was missed and nothing of what is kept. */
    const seeded = JSON.stringify({ who: ME, missed: [xMiss] });
    const { ctx, page } = await start(390, 844, { storage: { [KEPT_KEY]: seeded } });
    await page.evaluate(() => { Storage.prototype.removeItem = () => {}; });
    await openClinic(page);
    await play(page, open(owing), 0, "right", "press", notesFor());
    check(await kept(page) === seeded && await text(page, "day-back") === "You missed this step yesterday.", "where the device will not remove its entry, the step is not said to be let go", `${await kept(page)} | ${await text(page, "day-back")}`);
    await ctx.close();
  }
  {
    /* A kept step the pool cannot be asked today, its sentence edited since: the day is the
       seed's own, the section is as ever, and my answers leave the step where it was. */
    const day = planOf(SEED, true, edited);
    const { ctx, page } = await start(390, 844, { from: edited, storage: { [KEPT_KEY]: JSON.stringify({ who: ME, missed: [xMiss], others: [theirs] }) } });
    check(JSON.stringify(await rowsOnScreen(page)) === JSON.stringify(rowsWanted(open(day), null)) && await page.locator(T("day-back-today")).count() === 0, "a kept step whose sentence was edited: the day is the seed's own, and asks nothing again");
    check(flat(await page.textContent(T("day-kept-box"))) === "Kept on this device" + "Steps you missed, to be asked again another day." + "Forget my missed steps", "the section and its key are there for it");
    await openClinic(page);
    let state = await play(page, open(day), 0, "right", "press", notesFor());
    await tap(page, T("day-next"));
    state = await play(page, state, clock(state), "wrong", "press", notesFor());
    const second = day.visits[1];
    check(await kept(page) === JSON.stringify({ who: ME, missed: [xMiss, { procedure: second.patient.procedure, step: second.decisions[0].step, day: sgtToday() }], others: [theirs] }), "it is kept through a right answer and a miss written beside it, to be asked when its sentence is read again", String(await kept(page)));
    await ctx.close();
  }
}

await b.close();
check(errors.length === 0, "no console or page error in any of it", errors.slice(0, 3).join(" | "));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
