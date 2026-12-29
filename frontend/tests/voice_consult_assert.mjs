/* The voice consult gate (docs/design-locks.md, "Patients, the voice consult
   (/cases/[caseId]/talk)", locked 2026-12-15). The craft gate measures how the room is BUILT;
   this one drives a consult and holds it to the lock's acceptance criteria.

   NOTHING HERE REACHES A MODEL OR A MICROPHONE. The patient API is mocked per context, and
   the page's speech layer is a scripted fake planted at window.__eyebotSpeech before the app
   loads (the seam lib/speech.ts reads). The fake keeps the real layer's contract, counts
   every listen and every sentence, and counts any moment the recogniser and the voice were
   on together. The harness "speaks" by calling its hear().

     1. THE FLOOR IS ALWAYS NAMED, and nothing listens before START.
     2. ONE REPLY PER TURN: two finals in one task, or a final and a typed send together,
        post one /chat; nothing heard while the patient thinks or speaks is posted.
     3. THE PATIENT IS NEVER TRANSCRIBED: recogniser and voice never overlap, an echo of the
        patient's line is dropped (the same words after a pause are the student's, and are
        heard), and cutting in keeps only the sentences already started.
     4. IT ALWAYS HAS A WAY TO ANSWER: mic refused, no recogniser, recogniser error.
     5. HANDS: a hands-only step closes the mic, a quick key ticks once however it is pressed,
        an assessed key takes the technique said to Iris and grades it by /action.
     6. GRADED ONCE, BY THE SAME PATH: the typed station's /submit body; two presses, one POST;
        a 503 keeps the form; nothing posts after the debrief.
     7. LEAVING: the confirm, exactly one /forfeit, nothing listening or speaking afterwards;
        a reload resumes and charges nothing more; before START leaving is free.
     8. THE FOLD: the patient, the caption, the mic and END on screen at seven viewports, no
        sideways overflow down to 320, 44px targets on a coarse pointer.
     9. ITS OWN PLACE, AND ITS OWN PERMISSION: none of Home's room art; only this route may
        ask for the microphone.
    10. TYPE MODE (the type-mode amendment, 2026-12-15): the same room, typed. Nothing listens
        or speaks; one /chat per two Enters, none for Shift+Enter; the script is in order,
        named, and back after a reload; a technique typed to Iris is graded by /action behind
        the 12-character floor and her card shows all of the grade; TALK switches in place
        and keeps everything; the old station's address lands here; and the newest line, the
        field, SEND and END hold the fold at every size.

   ⚠ AN EMPTY SWEEP READS GREEN, so every count below is asserted against an exact number.

   Run:  node frontend/tests/voice_consult_assert.mjs [base]
*/
import { chromium } from "playwright";
import { student, seededContext, J } from "./_mocks.mjs";
import { covered, cut, onLaptops } from "./_laptops.mjs";

const base = process.argv[2] ?? `http://127.0.0.1:${process.env.HARNESS_PORT ?? 3000}`;
let failed = 0;
const ok = (m) => console.log("PASS:", m);
const bad = (m) => { console.error("FAIL:", m); failed++; };
const check = (cond, m, detail = "") => (cond ? ok(m) : bad(`${m}${detail ? ` (${detail})` : ""}`));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const T = (id) => `[data-testid="${id}"]`;
const TALK = "/cases/C001/talk";
const sse = (chunks) => ({
  status: 200, contentType: "text/event-stream",
  body: chunks.map((t) => `data: ${JSON.stringify({ text: t })}\n\n`).join("") + "data: [DONE]\n\n",
});
const REPLY = ["Since this morning, doctor. ", "(winces) My right eye is very painful. ", "I see rings around the lights."];
const SAID = ["Since this morning, doctor.", "My right eye is very painful.", "I see rings around the lights."];

const patient = { name: "Mdm Tan", age: 64, presenting_complaint: "My right eye has been painful since this morning.", face: "/patients/chinese_female_senior.webp" };
const step = (n, action, critical = false) => ({ step_number: n, action, critical, category: "x", notes: null });
const chip = (n, label, kind, more = {}) => ({
  key: `s${n}`, label, reveal_text: "", satisfies_steps: [n], mode: "do", prompt_text: "", phase: 1, critical: false, step_number: n, kind, ...more,
});
/* Two verbal steps: nothing in the way of talking, ending and leaving. */
const STATION = {
  case: { case_id: "C001", title: "A painful red eye", difficulty: "intermediate", topic: "acute_glaucoma", estimated_minutes: 8, patient },
  checklist: {
    procedure_name: "Non-Contact Tonometry", source: "checklist", total_steps: 2, critical_count: 1,
    phases: [
      { phase: 1, name: "Before the test", steps: [step(1, "Identify the patient with two identifiers", true)] },
      { phase: 2, name: "The history", steps: [step(2, "Ask when the pain started")] },
    ],
  },
  examination_actions: [chip(1, "Identify patient", "verbal"), chip(2, "Ask onset", "verbal")],
};
/* Talk, a quick hands step, an assessed hands step, talk. */
const HANDS = {
  case: STATION.case,
  checklist: {
    procedure_name: "Non-Contact Tonometry", source: "checklist", total_steps: 4, critical_count: 1,
    phases: [
      { phase: 1, name: "Before the test", steps: [step(1, "Identify the patient with two identifiers", true), step(2, "Clean the chin rest and forehead bar")] },
      { phase: 2, name: "The test", steps: [step(3, "Measure the pressure in both eyes"), step(4, "Explain the result to the patient")] },
    ],
  },
  examination_actions: [
    chip(1, "Identify patient", "verbal"),
    chip(2, "Clean the chin rest", "manual", { quick: true }),
    chip(3, "Measure IOP", "manual", { reveal_text: "R 18 mmHg, L 19 mmHg" }),
    chip(4, "Explain result", "verbal"),
  ],
};
const GRADE = {
  result: {
    history_score: 8, investigations_score: 7, diagnosis_score: 9, management_score: 6,
    history_feedback: "Clear opening.", investigations_feedback: "", diagnosis_feedback: "", management_feedback: "Named the urgency.",
    total_score: 31, critical_hit: 1, critical_total: 1,
    score_100: 78, verdict: "Solid",
    checklist_coverage: 30, checklist_coverage_max: 40,
    consult_technique: 22, consult_technique_max: 30, judgement_safety: 26, judgement_safety_max: 30,
    safe: true, missed_critical: [],
  },
  cards: [], mock_mode: false,
  coaching: { highlights: ["Confirmed identity early"], did_wrong: ["Rushed the onset question"], missed: [], focus: "Ask one thing at a time." },
  checklist_comparison: [], per_phase: [], lumens_awarded: 156,
};

/* The scripted speech layer. It keeps lib/speech.ts's contract: listen() gives at most one
   final and then its end, unless stopped first; speak() ends once, unless stopped first. */
const fakeSpeech = (cfg) => {
  const S = (window.__speech = {
    mode: cfg.mode ?? "ok", voiceMs: cfg.voiceMs ?? 60, hold: !!cfg.hold,
    listening: false, speaking: false, overlap: 0, listens: 0, primed: 0, stops: 0,
    spoken: [], langs: null, current: null,
    floors: [], captions: [], moods: [],
  });
  let cur = null;
  window.__eyebotSpeech = {
    get canListen() { return S.mode !== "unsupported"; },
    canSpeak: cfg.canSpeak !== false,
    voices: () => [{ name: "Fake Luna (Singapore)", lang: "en-SG" }, { name: "Fake Wayne (Singapore)", lang: "en-SG" }],
    prime() { S.primed += 1; },
    listen(o) {
      S.listens += 1;
      S.langs = [...o.langs];
      if (S.mode !== "ok") { o.onEnd(S.mode); return { stop() {} }; }
      if (S.speaking) S.overlap += 1;
      const h = { o, live: true };
      cur = h;
      S.listening = true;
      return { stop() { if (!h.live) return; h.live = false; if (cur === h) { cur = null; S.listening = false; } } };
    },
    speak(text, o) {
      if (S.listening) S.overlap += 1;
      S.spoken.push(text);
      S.speaking = true;
      let done = false;
      let timer = null;
      const end = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        S.speaking = false;
        S.current = null;
        o.onEnd(true);
      };
      S.current = { text, finish: end };
      if (!S.hold) timer = setTimeout(end, S.voiceMs);
      return { stop() { if (done) return; done = true; clearTimeout(timer); S.speaking = false; S.current = null; S.stops += 1; } };
    },
  };
  /* The student "says" something. False when nothing is listening: that IS the assertion
     for "nothing heard while the patient thinks or speaks". */
  S.hear = (text, opts = {}) => {
    const h = cur;
    if (!h || !h.live) return false;
    if (opts.interim) { h.o.onHearing?.(true); h.o.onInterim?.(text); return true; }
    h.o.onFinal(text);
    if (opts.twice) h.o.onFinal(text); // a recogniser that reports its result twice
    h.live = false;
    if (cur === h) { cur = null; S.listening = false; }
    h.o.onEnd("final");
    return true;
  };
  S.silence = () => {
    const h = cur;
    if (!h || !h.live) return false;
    h.live = false;
    cur = null;
    S.listening = false;
    h.o.onEnd("silence");
    return true;
  };
  /* Transient states, written down as they happen (a thinking state can last one frame). */
  const note = () => {
    const el = document.querySelector('[data-testid="consult"]');
    if (!el) return;
    const floor = el.getAttribute("data-floor");
    if (S.floors.at(-1) !== floor) S.floors.push(floor);
    if (floor === "patient") {
      const cap = document.querySelector('[data-testid="caption"]')?.textContent ?? "";
      if (cap && S.captions.at(-1) !== cap) S.captions.push(cap);
    }
    const mood = document.querySelector('[data-testid="examiner"]')?.getAttribute("data-mood");
    if (mood && S.moods.at(-1) !== mood) S.moods.push(mood);
  };
  new MutationObserver(note).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["data-floor", "data-mood"] });
};

const BEACONS = "__pw_forfeit_beacons";
/* What the server says to a student taken off the approved list (require_ai_access). */
const REMOVED = "Your account is no longer on the approved list, so EyeBot's AI features are switched off for you. If this is a mistake, contact your administrator.";
/* One authenticated boot. Routes are registered after seededContext so they beat the shared
   fixture. `replies[n]` is what the nth /chat gets (stream chunks, or a status number). With
   net.holdChat a reply waits for net.release(): "while the patient thinks" is then a state a
   check can stand in, not a race. */
async function boot(b, { station = STATION, replies = [REPLY], observe = () => [], action = 200, submit = [200], grade = {}, speech = {}, viewport = { width: 1440, height: 900 }, extra = {} } = {}) {
  const ctx = await seededContext(b, base, student, viewport, extra);
  await ctx.addInitScript(fakeSpeech, speech);
  // The charge is a sendBeacon at teardown; only an in-page count is dependable (see
  // station_forfeit_assert.mjs for the measurements).
  await ctx.addInitScript((k) => {
    const orig = navigator.sendBeacon && navigator.sendBeacon.bind(navigator);
    if (!orig) return;
    navigator.sendBeacon = (url, data) => {
      if (String(url).includes("/forfeit")) {
        try { localStorage.setItem(k, String(Number(localStorage.getItem(k) || 0) + 1)); } catch { /* no storage */ }
      }
      return orig(url, data);
    };
  }, BEACONS);
  const gates = [];
  const net = {
    chat: [], observe: [], action: [], submit: [], urls: [], holdChat: false,
    release() { net.holdChat = false; while (gates.length) gates.shift()(); },
  };
  ctx.on("request", (r) => net.urls.push(r.url()));
  const body = (r) => JSON.parse(r.request().postData() || "{}");
  await ctx.route("**/api/cases/C001/station", (r) => r.fulfill(J(station)));
  await ctx.route("**/api/cases/C001/forfeit", (r) => r.fulfill(J({ ok: true })));
  await ctx.route("**/api/cases/C001/chat", async (r) => {
    const n = net.chat.length;
    net.chat.push(body(r));
    if (net.holdChat) await new Promise((res) => gates.push(res));
    const reply = replies[Math.min(n, replies.length - 1)];
    return typeof reply === "number" ? r.fulfill(J(reply === 403 ? { detail: REMOVED } : { error: "x" }, reply)) : r.fulfill(sse(reply));
  });
  await ctx.route("**/api/cases/C001/observe", (r) => {
    const sent = body(r);
    net.observe.push(sent);
    return r.fulfill(J({ newly_satisfied: observe(sent, net) }));
  });
  await ctx.route("**/api/cases/C001/action", (r) => {
    net.action.push(body(r));
    if (action === 403) return r.fulfill(J({ detail: REMOVED }, 403));
    return r.fulfill(J({ verdict: "partial", covered: ["three readings"], missing: ["chin rest"], model_answer: "Clean, align, three readings.", coaching: "Say how you position the patient first." }));
  });
  await ctx.route("**/api/cases/C001/submit", (r) => {
    const n = net.submit.length;
    net.submit.push(body(r));
    const status = submit[Math.min(n, submit.length - 1)];
    if (status === "late") return r.fulfill({ status: 200, contentType: "application/json", body: `   ${JSON.stringify({ status: 503, detail: "grader unavailable" })}` });
    return status === 200 ? r.fulfill(J({ ...GRADE, ...grade })) : r.fulfill(J({ detail: status === 403 ? REMOVED : "grader unavailable" }, status));
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("dialog", (d) => d.accept()); // the unload warning of a live consult
  const forfeits = async () => {
    const p = ctx.pages().at(-1);
    try { return Number(await p.evaluate((k) => localStorage.getItem(k) || 0, BEACONS)); } catch { return 0; }
  };
  return { ctx, page, net, errors, forfeits };
}

const sp = (page) => page.evaluate(() => {
  const S = window.__speech;
  return {
    listening: S.listening, speaking: S.speaking, overlap: S.overlap, listens: S.listens, primed: S.primed, stops: S.stops,
    spoken: [...S.spoken], langs: S.langs, floors: [...S.floors], captions: [...S.captions], moods: [...S.moods], current: S.current?.text ?? null,
  };
});
const hear = (page, text, opts = {}) => page.evaluate(([t, o]) => window.__speech.hear(t, o), [text, opts]);
const finishVoice = (page) => page.evaluate(() => { const c = window.__speech.current; if (c) c.finish(); return !!c; });
const floor = (page) => page.locator(T("consult")).getAttribute("data-floor");
const waitFloor = (page, f, timeout = 10000) =>
  page.waitForFunction((want) => document.querySelector('[data-testid="consult"]')?.getAttribute("data-floor") === want, f, { timeout }).then(() => true, () => false);
const waitFor = async (fn, timeout = 8000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 40));
  }
  return false;
};
/* The gold key bounces, so it is never "stable": press it where it is. */
const press = (page, id) => page.locator(T(id)).click({ force: true });
const text = (page, id) => page.locator(T(id)).first().innerText().catch(() => "");

async function open(page) {
  const res = await page.goto(base + TALK, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(T("consult-before"), { timeout: 30000 });
  return res;
}
async function start(page) {
  await open(page);
  await press(page, "start-key");
  await page.waitForSelector(T("consult"), { timeout: 15000 });
}
/* One whole turn: say it, and wait until the patient has answered and the floor is back. */
async function turn(page, net, words) {
  const n = net.chat.length;
  const heard = await hear(page, words);
  await waitFor(() => net.chat.length > n);
  await waitFloor(page, "patient", 4000);
  await waitFloor(page, "you");
  return heard;
}
/* A graded consult can open more than one reward, one after another, over the debrief. Close
   each: the checks below are of the debrief, and a modal reward makes the page behind inert. */
async function closeRewards(page) {
  const reward = page.locator(T("reward-banner"));
  for (let i = 0; i < 8; i++) {
    const up = await reward.waitFor({ timeout: i === 0 ? 4000 : 1500 }).then(() => true, () => false);
    if (!up) return i;
    await reward.getByRole("button", { name: "Continue" }).click({ force: true }).catch(() => {});
    await page.waitForTimeout(500);
  }
  return -1;
}

const b = await chromium.launch();
try {
  // ── 1. Before START: the card, the room, and nothing listening. ──
  {
    const { ctx, page, net, errors, forfeits } = await boot(b);
    const res = await open(page);
    const card = await text(page, "consult-before");
    check(card.includes("Mdm Tan, 64") && card.includes("painful since this morning"), "the card names the patient and their complaint", card.slice(0, 80));
    check(!/[“”]/.test(card), "and does not put the complaint in quotation marks: the bank writes it in the third person", card.slice(0, 80));
    check(/never receives or stores your audio/i.test(card) && /browser turns your voice into text/i.test(card), "the card says where the audio goes, before any microphone");
    check(/forfeits 30 Lumens/.test(card), "the card says what leaving costs");
    const s0 = await sp(page);
    check(s0.listens === 0 && s0.primed === 0 && s0.spoken.length === 0, "nothing listens or speaks before START", JSON.stringify([s0.listens, s0.primed]));
    const shell = await page.locator(T("game-shell")).getAttribute("data-screen");
    const scene = await page.locator(".gm-scene").getAttribute("data-scene");
    check(shell === "talk" && scene === "consult", "the route is in the game shell, in the consult room", `${shell}/${scene}`);
    check((res.headers()["permissions-policy"] ?? "").includes("microphone=(self)"), "this route's document may ask for the microphone", res.headers()["permissions-policy"]);
    const list = await page.request.get(base + "/cases");
    check((list.headers()["permissions-policy"] ?? "").includes("microphone=()"), "the patient list beside it still may not", list.headers()["permissions-policy"]);
    await page.waitForLoadState("networkidle").catch(() => {});
    const homeArt = net.urls.filter((u) => /\/brand\/home\/(lobby|chest)/.test(u));
    check(homeArt.length === 0, "the consult room requests none of Home's room art", homeArt.join(" "));
    check((await page.title()).includes("OSCE consult"), "the route has its own title", await page.title());
    // Saying no to the card is free: no confirm, no charge.
    await press(page, "before-back");
    await page.waitForURL(/\/cases$/, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(400);
    check(/\/cases$/.test(page.url()) && (await forfeits()) === 0, "leaving from the card before START is free", `${page.url()} forfeits ${await forfeits()}`);
    check(errors.length === 0, "the card raises no page error", errors.join(" | "));
    await ctx.close();
  }

  // ── 2. A spoken turn: the floor is named at every step, and the reply is said aloud. ──
  {
    const { ctx, page, net, errors } = await boot(b, { observe: (sent) => (sent.messages.length >= 2 ? [1] : []) });
    await start(page);
    await waitFloor(page, "you");
    let s = await sp(page);
    check(s.listening && s.primed === 1 && s.langs?.[0] === "en-SG", "START opens the mic inside the tap, asking for Singapore English first", JSON.stringify([s.listening, s.primed, s.langs]));
    check(/Your turn\. Listening/.test(await text(page, "floor-line")) && /listening/i.test(await text(page, "mic-key")), "your turn is said in words and on the key", `${await text(page, "floor-line")} / ${await text(page, "mic-key")}`);
    await hear(page, "Good morning, may I", { interim: true });
    await page.waitForTimeout(120);
    check((await text(page, "caption")) === "Good morning, may I" && /you/i.test(await text(page, "plate-who")), "your words appear on the caption plate as they are heard", await text(page, "caption"));
    await turn(page, net, "Good morning, may I have your full name and NRIC?");
    s = await sp(page);
    check(net.chat.length === 1 && same(net.chat[0], { messages: [{ role: "user", content: "Good morning, may I have your full name and NRIC?" }] }),
      "a spoken turn posts the typed station's /chat body", JSON.stringify(net.chat[0]));
    const i = s.floors.indexOf("thinking");
    check(i > 0 && s.floors[i + 1] === "patient" && s.floors[i + 2] === "you", "the floor goes you, thinking, patient, you", s.floors.join(">"));
    check(same(s.spoken, SAID), "the reply is spoken a sentence at a time, without its stage direction", JSON.stringify(s.spoken));
    check(s.captions.some((c) => c.includes("Since this morning, doctor.")) && s.captions.at(-1).includes("rings around the lights"), "the caption follows the patient's voice", JSON.stringify(s.captions));
    check(s.overlap === 0 && s.listening && s.listens === 2, "the mic reopens by itself after the patient, never during", JSON.stringify([s.overlap, s.listening, s.listens]));
    check((await text(page, "plate-prev")).includes("rings around the lights"), "the patient's reply stays readable on your turn", await text(page, "plate-prev"));
    await waitFor(() => net.observe.length >= 1);
    await page.waitForTimeout(400);
    check(net.observe.length === 1 && net.observe[0].messages.length === 2 && same(net.observe[0].already_ticked, []), "the examiner reads the transcript once the reply has ended", JSON.stringify(net.observe.map((o) => o.messages.length)));
    check((await page.locator(`.pt-board ${T("clip-count")}`).innerText()) === "1 of 2", "the step the examiner saw ticks on the clipboard", await page.locator(`.pt-board ${T("clip-count")}`).innerText());
    s = await sp(page);
    check(s.moods.includes("cheer"), "Iris hops when a step ticks", s.moods.join(">"));
    const masked = await page.locator(`.pt-board ${T("clip-steps")}`).innerText();
    check(masked.includes("Ask when the pain started") && masked.includes("Identify the patient"), "the done step and the current one are readable", masked.replace(/\s+/g, " ").slice(0, 120));
    check(errors.length === 0, "a spoken turn raises no page error", errors.join(" | "));
    await ctx.close();
  }

  // ── 2b. The steps ahead are never on the page. ──
  {
    const { ctx, page } = await boot(b, { station: HANDS });
    await start(page);
    await waitFloor(page, "you");
    const html = await page.content();
    check(!html.includes("Clean the chin rest and forehead bar") && !html.includes("Measure the pressure in both eyes") && html.includes("Identify the patient with two identifiers"),
      "a masked step's words are not in the document at all");
    await ctx.close();
  }

  // ── 3. One reply per turn. ──
  {
    const { ctx, page, net } = await boot(b);
    await start(page);
    await waitFloor(page, "you");
    await hear(page, "When did the pain start?", { twice: true });
    await waitFloor(page, "patient", 4000);
    await waitFloor(page, "you");
    await page.waitForTimeout(300);
    check(net.chat.length === 1, "a result reported twice by the recogniser posts one /chat", String(net.chat.length));
    // While the patient thinks: nothing is listening, and typed words wait in the field.
    net.holdChat = true;
    await hear(page, "Is it one eye or both?");
    await waitFloor(page, "thinking");
    check(/thinking/i.test(await text(page, "floor-line")) && (await page.locator(T("mic-key")).getAttribute("aria-busy")) === "true", "the delay shows as the patient thinking", await text(page, "floor-line"));
    const stray = await hear(page, "hello? are you there?");
    await press(page, "type-key");
    await page.locator(T("type-field")).fill("typed while she thinks");
    await page.evaluate(() => document.querySelector('[data-testid="type-form"]').requestSubmit());
    await page.waitForTimeout(250);
    check(stray === false && net.chat.length === 2 && (await page.locator(T("type-send")).isDisabled()), "nothing said or sent while the patient thinks is posted", `${stray} ${net.chat.length}`);
    check((await page.locator(T("type-field")).inputValue()) === "typed while she thinks", "and the typed words are kept, not thrown away");
    net.release();
    await waitFloor(page, "patient", 4000);
    await waitFloor(page, "you");
    // A final result and a typed send in the same task: one turn.
    await page.evaluate(() => {
      window.__speech.hear("Do you see haloes around lights?");
      document.querySelector('[data-testid="type-form"]').requestSubmit();
    });
    await waitFloor(page, "patient", 4000);
    await waitFloor(page, "you");
    await page.waitForTimeout(300);
    check(net.chat.length === 3, "a spoken result and a typed send together post one /chat", String(net.chat.length));
    check((await page.locator(T("type-field")).inputValue()) === "typed while she thinks", "and the typed words that lost the turn are still in the field");
    const s = await sp(page);
    check(s.overlap === 0, "across all of it the recogniser and the voice never overlapped", String(s.overlap));
    await ctx.close();
  }

  // ── 4. The patient is never transcribed, and cutting in keeps what was started. ──
  {
    const { ctx, page, net } = await boot(b, { speech: { hold: true } });
    await start(page);
    await waitFloor(page, "you");
    await hear(page, "When did the pain start?");
    await waitFloor(page, "patient");
    let s = await sp(page);
    check(s.current === SAID[0] && s.listening === false && s.speaking, "while the patient speaks the recogniser is off", JSON.stringify([s.current, s.listening]));
    check((await hear(page, "something overheard")) === false && net.chat.length === 1, "so nothing can be heard over them");
    check(/cut in/i.test(await text(page, "mic-key")) && /Mdm Tan is speaking/.test(await text(page, "floor-line")), "the key offers to cut in, and the floor is the patient's", await text(page, "mic-key"));
    await finishVoice(page);
    await waitFor(async () => (await sp(page)).current === SAID[1]);
    await finishVoice(page);
    await waitFor(async () => (await sp(page)).current === SAID[2]);
    await finishVoice(page);
    await waitFloor(page, "you");
    // The tail of her sentence, still in the air when the mic reopens.
    await hear(page, "I see rings around the lights");
    await page.waitForTimeout(300);
    s = await sp(page);
    check(net.chat.length === 1 && s.listening, "a result that repeats the patient's last line is dropped, and the mic stays open", `${net.chat.length} ${s.listening}`);
    // A short honest answer is not an echo.
    await hear(page, "Yes");
    await waitFloor(page, "patient");
    check(net.chat.length === 2, "a short real answer is still a turn", String(net.chat.length));
    // Cut in on the first sentence of the second reply.
    await press(page, "mic-key");
    await waitFloor(page, "you");
    s = await sp(page);
    check(s.stops === 1 && !s.speaking && s.listening && s.overlap === 0, "cutting in stops the voice and opens the mic", JSON.stringify([s.stops, s.speaking, s.listening, s.overlap]));
    check(s.spoken.length === 4, "the sentences that were never started are never said", String(s.spoken.length));
    await page.locator(".pt-board .gm-seg button", { hasText: "Said so far" }).click();
    const rows = await page.locator(`.pt-board ${T("clip-said")} li`).allInnerTexts();
    check(rows.at(-1).includes("Since this morning, doctor. (interrupted)") && !rows.at(-1).includes("very painful"), "the transcript keeps only what the patient had started to say", rows.at(-1));
    await hear(page, "Sorry, please go on.");
    await waitFor(() => net.chat.length === 3);
    check(net.chat[2].messages.at(-2).content === "Since this morning, doctor. (interrupted)", "and that is what the patient model and the grader are sent", net.chat[2].messages.at(-2).content);
    // Space cuts in too, from anywhere that is not a field or a key.
    await waitFloor(page, "patient");
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press("Space");
    check(await waitFloor(page, "you", 3000), "Space cuts in from the keyboard");
    s = await sp(page);
    check(s.stops === 2 && s.overlap === 0, "with the same guarantees", JSON.stringify([s.stops, s.overlap]));
    // Her last words heard straight back are her own voice in the air. The same words after a
    // pause are the student saying them back to check them, and that is a turn.
    await hear(page, "Since this morning doctor");
    await page.waitForTimeout(300);
    check(net.chat.length === 3, "her last words, heard at once, are dropped as her own voice", String(net.chat.length));
    await page.waitForTimeout(2700);
    await hear(page, "Since this morning doctor");
    await waitFor(() => net.chat.length === 4);
    check(net.chat.length === 4 && net.chat[3]?.messages.at(-1).content === "Since this morning doctor",
      "the same words after a pause are the student saying them back, and are a turn", String(net.chat.length));
    await ctx.close();
  }

  // ── 5. It always has a way to answer. ──
  for (const mode of ["denied", "unsupported", "error"]) {
    const { ctx, page, net, errors } = await boot(b, { speech: { mode } });
    await open(page);
    if (mode === "unsupported") check(/cannot turn speech into text/.test(await text(page, "before-fault")), "no recogniser: the card says so before START");
    await press(page, "start-key");
    await page.waitForSelector(T("consult"), { timeout: 15000 });
    await page.waitForSelector(T("type-form"), { timeout: 5000 }).catch(() => {});
    const why = { denied: /microphone is blocked/i, unsupported: /type/i, error: /speech service did not answer/i }[mode];
    const plate = `${await text(page, "caption")} ${await text(page, "floor-line")}`;
    check((await page.locator(T("type-form")).count()) === 1 && why.test(plate), `${mode}: the consult opens typed, and says why`, plate.slice(0, 90));
    check((await page.locator(T("type-send")).getAttribute("class")).includes("gm-key--gold") && !(await page.locator(T("mic-key")).getAttribute("class")).includes("gm-key--gold"),
      `${mode}: SEND is the one gold key`);
    if (mode === "unsupported") check(await page.locator(T("mic-key")).isDisabled(), "no recogniser: the mic key is off");
    await page.locator(T("type-field")).fill("Good morning, when did the pain start?");
    await press(page, "type-send");
    await waitFloor(page, "patient", 5000);
    await waitFloor(page, "you");
    const s = await sp(page);
    check(net.chat.length === 1 && same(s.spoken, SAID) && !s.listening, `${mode}: a typed turn gets a spoken reply`, JSON.stringify([net.chat.length, s.spoken.length, s.listening]));
    if (mode !== "unsupported") {
      // The student allows the microphone, then presses the mic again.
      await page.evaluate(() => { window.__speech.mode = "ok"; });
      await press(page, "mic-key");
      check(await waitFor(async () => (await sp(page)).listening, 3000), `${mode}: pressing the mic tries again, and it listens`);
    }
    check(errors.length === 0, `${mode}: no page error`, errors.join(" | "));
    await ctx.close();
  }

  // ── 5b. The patient service down: a notice, never the patient's voice. ──
  {
    const { ctx, page, net } = await boot(b, { replies: [500, REPLY] });
    await start(page);
    await waitFloor(page, "you");
    await hear(page, "Good morning.");
    await waitFor(() => net.chat.length === 1);
    await page.waitForSelector(`${T("plate-who")}:has-text("EyeBot")`, { timeout: 5000 }).catch(() => {});
    let s = await sp(page);
    check(s.spoken.length === 0 && /trouble reaching the service/.test(await text(page, "caption")) && (await floor(page)) === "you",
      "a failed reply is a notice on the plate, said by nobody, and the turn comes back", `${s.spoken.length} ${await text(page, "caption")}`);
    check(await waitFor(async () => (await sp(page)).listening, 3000), "and the mic is open again");
    await turn(page, net, "Good morning, can you hear me?");
    s = await sp(page);
    check(net.chat.length === 2 && same(s.spoken, SAID), "the next turn carries on as normal", String(net.chat.length));
    await ctx.close();
  }

  // ── 6. Hands: a key, never words. ──
  // Iris used to open every consult with "Say hello and begin", also when only a key worked.
  for (const [opens, station, line] of [
    ["talking", HANDS, /ready\. (Say|Type) hello and begin\.$/],
    ["a hands step", { ...HANDS, examination_actions: [chip(1, "Check doctor's order", "manual", { quick: true }), ...HANDS.examination_actions.slice(1)] }, /ready\. Hands first: press the step/],
  ]) {
    const { ctx, page } = await boot(b, { station });
    await start(page);
    await waitFor(async () => /ready/.test(await text(page, "caption")));
    check(line.test(await text(page, "caption")), `a consult that opens on ${opens}: Iris says what works`, await text(page, "caption"));
    await ctx.close();
  }
  {
    const { ctx, page, net, errors } = await boot(b, {
      station: HANDS,
      // The examiner sees step 1 after the first reply, and never sees step 4.
      observe: (sent) => (sent.focus_step ? [] : sent.already_ticked.includes(1) ? [] : [1]),
    });
    await start(page);
    await waitFloor(page, "you");
    await turn(page, net, "May I confirm your full name and NRIC?");
    check(await waitFloor(page, "hands"), "a hands-only step takes the floor from the mic");
    let s = await sp(page);
    check(!s.listening && (await page.locator(T("mic-key")).isDisabled()) && /hands first/i.test(await text(page, "mic-key")), "the mic closes and its key says why", await text(page, "mic-key"));
    check((await page.locator(T("hand-s2")).getAttribute("class")).includes("gm-key--gold") && (await page.locator(T("hand-s3")).count()) === 0,
      "the step's key is the one gold key, and no later step has a key yet");
    check((await hear(page, "I clean the chin rest")) === false && net.chat.length === 1, "the step cannot be talked past");
    // Pressed twice in one task: one tick, one line in the transcript.
    await page.evaluate(() => { const k = document.querySelector('[data-testid="hand-s2"]'); k.click(); k.click(); });
    await page.waitForSelector(T("hand-s3"), { timeout: 5000 }).catch(() => {});
    check((await page.locator(`.pt-board ${T("clip-count")}`).innerText()) === "2 of 4", "a quick step ticks on the press", await page.locator(`.pt-board ${T("clip-count")}`).innerText());
    // An assessed step: the mic turns to Iris.
    await press(page, "hand-s3");
    check(await waitFloor(page, "examiner"), "an assessed step gives the floor to Iris");
    check(await waitFor(async () => (await sp(page)).listening, 3000) && /Tell Iris how you do it/.test(await text(page, "floor-line")), "and the mic opens to her", await text(page, "floor-line"));
    await hear(page, "Like this");
    await page.waitForTimeout(250);
    check(net.action.length === 0 && /say a little more/i.test(await text(page, "caption")) && (await floor(page)) === "examiner", "a technique under twelve characters is asked for again, not graded", await text(page, "caption"));
    const technique = "I align the patient on the chin rest and take three readings for each eye";
    await hear(page, technique);
    await waitFor(() => net.action.length === 1);
    check(net.action.length === 1 && same(net.action[0], { action_label: "Measure IOP", technique, finding: "R 18 mmHg, L 19 mmHg", satisfies_steps: [3] }),
      "the spoken technique is graded by /action with the typed station's body", JSON.stringify(net.action[0]));
    check(await waitFloor(page, "you"), "then the floor is yours again");
    check((await page.locator(`.pt-board ${T("clip-count")}`).innerText()) === "3 of 4" && net.chat.length === 1, "the step ticks, and the technique never went to the patient");
    await waitFor(async () => /Partly there/.test(await page.locator(`.pt-board [data-step="3"]`).innerText()));
    check(/Partly there/.test(await page.locator(`.pt-board [data-step="3"]`).innerText()), "Iris's grade shows on the clipboard", await page.locator(`.pt-board [data-step="3"]`).innerText());
    check(/R 18 mmHg, L 19 mmHg/.test(await text(page, "caption")) && /Iris: Partly there\. Say how you position/.test(await text(page, "plate-prev")),
      "the reading stays on the plate, with Iris's word on the technique above it", `${await text(page, "plate-prev")} / ${await text(page, "caption")}`);
    // The way out of a step the examiner never sees: offered after three tries, one press.
    check((await page.locator(T("skip-step")).count()) === 0, "the way out is not offered at once");
    for (const q of ["Your pressure is normal.", "The reading is eighteen.", "That is within range."]) await turn(page, net, q);
    await page.waitForSelector(T("skip-step"), { timeout: 5000 }).catch(() => {});
    check((await page.locator(T("skip-step")).count()) === 1, "after three tries with no tick the way out is offered");
    await press(page, "skip-step");
    await waitFor(async () => (await page.locator(`.pt-board [data-step="4"]`).getAttribute("data-state")) === "skipped");
    check(net.observe.at(-1).focus_step === 4 && (await page.locator(`.pt-board [data-step="4"]`).getAttribute("data-state")) === "skipped"
      && (await page.locator(`.pt-board ${T("clip-count")}`).innerText()) === "3 of 4", "it asks the examiner once more, then records the step as not done");
    await press(page, "end-key");
    await page.waitForSelector(T("handover"));
    await page.locator(T("handover-findings")).fill("IOP 18 and 19, within range.");
    await page.locator(T("handover-recommendation")).fill("Routine, patient follows appointment time.");
    await press(page, "submit-key");
    await page.waitForSelector(T("debrief"), { timeout: 10000 });
    const sub = net.submit[0];
    check(same(sub.performed_steps, [1, 2, 3]) && same(sub.skipped_steps, [4]), "the grader is told which steps were done and which was given up", JSON.stringify([sub.performed_steps, sub.skipped_steps]));
    const hands = sub.messages.filter((m) => m.content.startsWith("[Examination performed: "));
    check(hands.length === 2 && hands[0].content === "[Examination performed: Clean the chin rest]"
      && hands[1].content === `[Examination performed: Measure IOP → ${technique} · Result: R 18 mmHg, L 19 mmHg]`,
      "each hands step is in the transcript once, in the typed station's own words", JSON.stringify(hands.map((m) => m.content)));
    s = await sp(page);
    check(s.overlap === 0 && errors.length === 0, "no overlap and no page error through the hands steps", `${s.overlap} ${errors.join(" | ")}`);
    await ctx.close();
  }

  // ── 6b. Taken off the approved list mid-consult: told why, wherever they are. ──
  {
    const { ctx, page, net, errors } = await boot(b, {
      station: HANDS, replies: [REPLY, 403], action: 403, submit: [403],
      observe: (sent) => (sent.already_ticked.includes(1) ? [] : [1]),
    });
    await start(page);
    await waitFloor(page, "you");
    await turn(page, net, "May I confirm your full name and NRIC?");
    await waitFloor(page, "hands");
    await press(page, "hand-s2");
    await page.waitForSelector(T("hand-s3"), { timeout: 5000 }).catch(() => {});
    await press(page, "hand-s3");
    await waitFor(async () => (await sp(page)).listening, 3000);
    await hear(page, "I align the patient on the chin rest and take three readings for each eye");
    await waitFor(async () => (await text(page, "plate-prev")).includes(REMOVED), 5000);
    check((await text(page, "plate-prev")).includes(REMOVED) && /R 18 mmHg/.test(await text(page, "caption")), "a refused technique says why, above the reading", `${await text(page, "plate-prev")} / ${await text(page, "caption")}`);
    await waitFloor(page, "you");
    const said = (await sp(page)).spoken.length;
    await hear(page, "Your pressure is normal.");
    await waitFor(async () => (await text(page, "caption")) === REMOVED, 5000);
    check((await text(page, "caption")) === REMOVED && /^eyebot$/i.test(await text(page, "plate-who")) && (await sp(page)).spoken.length === said,
      "a refused turn is EyeBot's notice, never the patient's voice", `${await text(page, "plate-who")}: ${await text(page, "caption")}`);
    await press(page, "end-key");
    await page.waitForSelector(T("handover"));
    await page.locator(T("handover-findings")).fill("IOP 18 and 19, within range.");
    await page.locator(T("handover-recommendation")).fill("Routine, patient follows appointment time.");
    await press(page, "submit-key");
    await page.waitForSelector(T("submit-error"), { timeout: 8000 }).catch(() => {});
    const why = await text(page, "submit-error");
    check(/wasn't graded/.test(why) && why.includes(REMOVED) && !/sign in/i.test(why) && (await page.locator(T("debrief")).count()) === 0,
      "a refused handover says it was not graded and why", why);
    check(errors.length === 0, "no page error through the refusals", errors.join(" | "));
    await ctx.close();
  }

  // ── 7. Graded once, by the same path. ──
  {
    const { ctx, page, net, errors, forfeits } = await boot(b, { submit: ["late", 200], observe: (sent) => (sent.already_ticked.includes(1) ? [] : [1]) });
    await start(page);
    await waitFloor(page, "you");
    await turn(page, net, "Good morning, may I have your name and NRIC?");
    await waitFor(async () => (await page.locator(`.pt-board ${T("clip-count")}`).innerText()) === "1 of 2");
    await press(page, "end-key");
    await page.waitForSelector(T("handover"));
    // The compose box once shared the handover fields' class, and its grid-area stacked both
    // fields in one cell: a typed fill still worked, a dictate key pressed the other field's.
    const boxes = await page.locator(`${T("handover")} textarea`).evaluateAll((els) => els.map((el) => {
      const r = el.closest("div").getBoundingClientRect();
      return { top: r.top, bottom: r.bottom };
    }));
    check(boxes.length === 2 && boxes[0].bottom <= boxes[1].top, "the handover's two fields stand one above the other", JSON.stringify(boxes));
    let s = await sp(page);
    check(!s.listening && !s.speaking, "END closes the mic and the voice");
    check(await page.locator(T("submit-key")).isDisabled(), "an empty handover cannot be submitted");
    check((await page.locator(T("critical-left")).count()) === 0, "the critical step was done, so the handover flags none");
    // Dictate one field, type the other.
    await press(page, "dictate-findings");
    await waitFor(async () => (await sp(page)).listening, 3000);
    await hear(page, "Right eye pain since this morning with haloes");
    await page.waitForTimeout(150);
    s = await sp(page);
    check((await page.locator(T("handover-findings")).inputValue()) === "Right eye pain since this morning with haloes" && !s.listening, "a field takes one dictated utterance, then stops listening", await page.locator(T("handover-findings")).inputValue());
    await page.locator(T("handover-recommendation")).fill("Escalate to the doctor now.");
    await press(page, "submit-key");
    await page.waitForSelector(T("submit-error"), { timeout: 8000 }).catch(() => {});
    check(net.submit.length === 1 && /grader didn't answer/.test(await text(page, "submit-error")) && (await page.locator(T("debrief")).count()) === 0,
      "a grader that fails after a long wait is 'not graded': the form stays, with no invented score", await text(page, "submit-error"));
    check((await page.locator(T("handover-findings")).inputValue()).includes("haloes"), "and nothing typed is lost");
    await press(page, "submit-key");
    await page.waitForSelector(T("debrief"), { timeout: 10000 });
    const sent = net.submit[1];
    check(net.submit.length === 2 && same(Object.keys(sent), ["student_id", "messages", "findings", "recommendation", "performed_steps", "skipped_steps"]), "a retry posts again, with the typed station's body", Object.keys(sent).join(","));
    check(sent.student_id === student.student_id, "and it names the signed-in student, so the server can refuse a tab left open by somebody else", String(sent.student_id));
    check(sent.messages.every((m) => same(Object.keys(m), ["role", "content"])) && sent.messages[0].content === "Good morning, may I have your name and NRIC?"
      && sent.messages[1].content === REPLY.join("").trim() && same(sent.performed_steps, [1]),
      "the spoken transcript is graded exactly as a typed one would be", JSON.stringify(sent.messages.map((m) => Object.keys(m))));
    const rewards = await closeRewards(page);
    await waitFor(async () => (await text(page, "score")) === "78", 6000);
    const debrief = await text(page, "debrief");
    check((await text(page, "score")) === "78" && (await text(page, "verdict")) === "Solid", "the debrief counts up to the server's score and verdict", `${await text(page, "score")} ${await text(page, "verdict")}`);
    check(/You passed this consult/.test(debrief) && /Safety check passed/.test(debrief) && (await page.locator(".pt-bucket").count()) === 3, "with the pass line, the safety line and the three buckets");
    check(/30\s*\/40/.test(debrief) && /22\s*\/30/.test(debrief) && /26\s*\/30/.test(debrief), "the buckets are the server's 40/30/30 figures");
    check(/\+156/.test(await text(page, "debrief-lumens")) && /acute glaucoma/i.test(debrief), "the Lumens awarded are shown, and the topic is named only now", await text(page, "debrief-lumens"));
    check(/Confirmed identity early/.test(debrief) && /Ask one thing at a time/.test(debrief), "and the coach's lists are there");
    check((await page.locator(T("submit-key")).count()) === 0 && (await page.locator(T("mic-key")).count()) === 0, "after the debrief nothing is left that could post");
    const snap = await page.evaluate(() => sessionStorage.getItem("eyebot_station_v1_C001"));
    check(snap === null, "a graded consult leaves no snapshot to resume");
    check(/^consult complete$/i.test(await text(page, "debrief-title")) && (await page.locator(`${T("debrief")} .gm-key--gold`).innerText()).toLowerCase() === "more patients"
      && (await page.locator(`${T("debrief-again")}, ${T("debrief-cards")}`).count()) === 0, "a pass moves on: the gold key is More patients, and nothing is offered again", await text(page, "debrief-title"));
    await press(page, "debrief-more");
    await page.waitForURL(/\/cases$/, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(400);
    check(/\/cases$/.test(page.url()) && (await forfeits()) === 0 && net.submit.length === 2, "leaving a graded consult is free, and posts nothing more",
      `${page.url()} forfeits ${await forfeits()} submits ${net.submit.length} rewards ${rewards} open ${await page.evaluate(() => document.querySelector("dialog[open]")?.textContent?.slice(0, 60) ?? "none")}`);
    check(errors.length === 0, "grading raises no page error", errors.join(" | "));
    await ctx.close();
  }

  // ── 7b. SUBMIT pressed twice in one task. ──
  {
    const { ctx, page, net } = await boot(b, {
      grade: { result: { ...GRADE.result, score_100: 86, verdict: "Not yet safe", safe: false, missed_critical: ["Confirm the patient's identity"], critical_hit: 0 } },
    });
    await start(page);
    await waitFloor(page, "you");
    await press(page, "end-key");
    await page.waitForSelector(T("handover"));
    check(/1 critical step not done yet/.test(await text(page, "critical-left")), "a critical step still open is counted on the handover, never named", await text(page, "critical-left"));
    await page.locator(T("handover-findings")).fill("Nothing abnormal found.");
    await page.locator(T("handover-recommendation")).fill("Routine, patient follows appointment time.");
    await page.evaluate(() => { const k = document.querySelector('[data-testid="submit-key"]'); k.click(); k.click(); });
    await page.waitForSelector(T("debrief"), { timeout: 10000 });
    await page.waitForTimeout(300);
    check(net.submit.length === 1, "two presses of SUBMIT in one task grade once", String(net.submit.length));
    const unsafe = await text(page, "debrief");
    check((await text(page, "verdict")) === "Not yet safe" && /Critical step missed: Confirm the patient's identity/.test(unsafe) && !/you passed/i.test(unsafe),
      "a high score with a critical step missed is not called a pass", unsafe.replace(/\s+/g, " ").slice(0, 200));
    check(/^critical step missed$/i.test(await text(page, "debrief-title")) && (await page.locator(`${T("debrief")} .gm-ribbon--gold`).count()) === 0,
      "nor does its title or its ribbon read as one", await text(page, "debrief-title"));
    await ctx.close();
  }

  // ── 7b2. A failed patient leads back to the patient, or to the cards. ──
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const at = `${viewport.width}x${viewport.height}`;
    const { ctx, page, net, errors, forfeits } = await boot(b, {
      viewport,
      grade: { result: { ...GRADE.result, score_100: 31, verdict: "Keep practising" }, lumens_awarded: 0, deck: { key: "ocular_emergencies", label: "Ocular Emergencies" } },
    });
    await start(page);
    await waitFloor(page, "you");
    await press(page, "end-key");
    await page.waitForSelector(T("handover"));
    await page.locator(T("handover-findings")).fill("Nothing abnormal found.");
    await page.locator(T("handover-recommendation")).fill("Routine, patient follows appointment time.");
    await press(page, "submit-key");
    await page.waitForSelector(T("debrief"), { timeout: 10000 });
    await closeRewards(page);
    const failed = await text(page, "debrief");
    check(/^not passed yet$/i.test(await text(page, "debrief-title")) && (await page.locator(`${T("debrief")} .gm-ribbon--gold`).count()) === 0 && /29 more to pass/.test(failed),
      `${at}: a fail is not titled like a pass`, failed.replace(/\s+/g, " ").slice(0, 120));
    const gold = await page.locator(`${T("debrief")} .gm-key--gold`).allInnerTexts();
    check(same(gold.map((g) => g.trim().toLowerCase()), ["same patient again"]), `${at}: the one gold key is the same patient again`, gold.join(","));
    check((await page.locator(T("debrief-cards")).getAttribute("href")) === "/flashcards?topic=ocular_emergencies" && /Ocular Emergencies/.test(failed), `${at}: and the cards for it are one press away`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const keys = await page.locator(".pt-card__keys .gm-key").evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, b: r.bottom, h: r.height }; }));
    check(wide <= 0 && keys.length === 3 && keys.every((k) => k.l >= 0 && k.r <= viewport.width && k.b <= viewport.height && k.h >= 44), `${at}: its three keys stay on the screen`, JSON.stringify({ wide, keys }));
    // They share one row, or the gold one has the first row to itself. Never left over under the others.
    const odd = [];
    for (const [width, height] of [[viewport.width, viewport.height], [820, 1180], [667, 375], [560, 800], [430, 932], [360, 740], [320, 640]]) {
      await page.setViewportSize({ width, height });
      const g = await page.evaluate(() => {
        const row = document.querySelector(".pt-card__keys"), s = getComputedStyle(row);
        const room = row.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
        const [home, more, again] = ["home", "more", "again"].map((k) => document.querySelector(`[data-testid="debrief-${k}"]`).getBoundingClientRect());
        const level = (a, c) => Math.abs((a.top + a.bottom) - (c.top + c.bottom)) < 16;
        return { one: level(home, more) && level(more, again), top: level(home, more) && again.bottom <= home.top + 8 && again.width >= room - 1, again: again.width, room };
      });
      if (!g.one && !g.top) odd.push(`${width}x${height} ${JSON.stringify(g)}`);
    }
    check(odd.length === 0, `${at}: at every width the gold key is in line, or on its own full row on top`, odd.join(" "));
    await page.setViewportSize(viewport);
    await press(page, "debrief-again");
    await page.waitForSelector(T("consult-before"), { timeout: 30000 });
    check((await page.locator(T("debrief")).count()) === 0 && net.submit.length === 1 && (await forfeits()) === 0 && page.url().endsWith("/cases/C001/talk"),
      `${at}: pressing it is the same patient from the start, and charges nothing`, `${page.url()} submits ${net.submit.length}`);
    check(errors.length === 0, `${at}: no page error`, errors.join(" | "));
    await ctx.close();
  }

  // ── 7c. BACK from the handover returns to the patient. ──
  {
    const { ctx, page, net } = await boot(b);
    await start(page);
    await waitFloor(page, "you");
    await press(page, "end-key");
    await page.waitForSelector(T("handover"));
    await press(page, "handover-back");
    check(await waitFloor(page, "you") && await waitFor(async () => (await sp(page)).listening, 3000), "BACK returns to the patient, listening");
    await turn(page, net, "One more thing, do you have any allergies?");
    check(net.chat.length === 1 && net.submit.length === 0, "and the consult carries on, ungraded");
    await ctx.close();
  }

  // ── 8. Leaving mid-consult. ──
  {
    const { ctx, page, net, forfeits } = await boot(b, { speech: { hold: true } });
    await start(page);
    await waitFloor(page, "you");
    await hear(page, "When did the pain start?");
    await waitFloor(page, "patient");
    // A tab pressed mid-consult asks first, including the tab of the place you are inside.
    await page.locator(T("tab-cases")).click({ force: true });
    await page.waitForSelector(`dialog[open] ${T("leave-sheet")}`, { timeout: 5000 }).catch(() => {});
    check((await page.locator(`dialog[open] ${T("leave-sheet")}`).count()) === 1 && (await forfeits()) === 0 && page.url().endsWith(TALK),
      "the Patients tab, pressed from a consult, asks before it leaves", page.url());
    await press(page, "leave-cancel");
    await page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 5000 }).catch(() => {});
    for (let i = 0; i < 3; i++) { await finishVoice(page); await page.waitForTimeout(80); }
    await waitFloor(page, "you");
    check((await forfeits()) === 0 && await waitFor(async () => (await sp(page)).listening, 3000), "staying is free, and the consult carries on listening");
    // Esc is the student's own close, so it is a Stay too. A Sheet reports only the closes the
    // student makes, and this one has to reach the consult, or the mic stays held behind a
    // sheet that is gone.
    await press(page, "leave-key");
    await page.waitForSelector(`dialog[open] ${T("leave-sheet")}`, { timeout: 5000 });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 5000 }).catch(() => {});
    check((await page.locator("dialog[open]").count()) === 0 && (await forfeits()) === 0 && page.url().endsWith(TALK)
      && await waitFor(async () => (await sp(page)).listening, 3000), "Esc on the leave sheet is a free Stay, and the consult listens again");
    // The chart is a sheet of its own: Esc closes it, and CHART opens it again. Above 1000px
    // the clipboard stands beside the room and CHART is hidden, so this is a narrower window.
    await page.setViewportSize({ width: 900, height: 700 });
    await page.locator(T("chart-key")).waitFor({ state: "visible", timeout: 5000 });
    // Esc closes the dialog at once and its close event lands a task later; the chart's body
    // empties only once the room's state has heard it, so that is what this waits for.
    const chartState = () => page.evaluate(() => {
      const d = [...document.querySelectorAll("dialog")].find((x) => x.querySelector(".ct-sheet__title")?.textContent === "Chart");
      return d ? { open: d.open, filled: (d.querySelector(".ct-sheet__body")?.childElementCount ?? 0) > 0 } : null;
    });
    await press(page, "chart-key");
    await page.waitForSelector("dialog[open] .ct-sheet__body > *", { timeout: 5000 }).catch(() => {});
    const opened = await chartState();
    await page.keyboard.press("Escape");
    const cleared = await waitFor(async () => { const c = await chartState(); return !!c && !c.open && !c.filled; }, 5000);
    await press(page, "chart-key");
    const again = await waitFor(async () => { const c = await chartState(); return !!c && c.open && c.filled; }, 5000);
    check(opened?.open && opened.filled && cleared && again, "Esc closes the chart and clears it, and CHART opens it again",
      JSON.stringify({ opened, cleared, again }));
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 5000 }).catch(() => {});
    await page.setViewportSize({ width: 1440, height: 900 });
    await waitFloor(page, "you");
    await hear(page, "Thank you.");
    await waitFloor(page, "patient");
    await press(page, "leave-key");
    await page.waitForSelector(`dialog[open] ${T("leave-sheet")}`, { timeout: 5000 });
    let s = await sp(page);
    check(!s.listening, "nothing listens behind the confirm");
    await press(page, "leave-confirm");
    await page.waitForURL(/\/cases$/, { timeout: 15000 }).catch(() => {});
    await waitFor(async () => (await forfeits()) >= 1);
    await page.waitForTimeout(500);
    s = await sp(page);
    check(/\/cases$/.test(page.url()) && (await forfeits()) === 1, "confirming leaves, and charges exactly one forfeit", `${page.url()} ${await forfeits()}`);
    check(!s.listening && !s.speaking && s.overlap === 0, "and neither the recogniser nor the voice is running afterwards", JSON.stringify([s.listening, s.speaking]));
    const before = net.chat.length;
    await page.waitForTimeout(400);
    check(net.chat.length === before && (await page.evaluate(() => sessionStorage.getItem("eyebot_station_v1_C001"))) === null, "nothing posts after leaving, and the abandoned consult cannot be resumed");
    await ctx.close();
  }

  // ── 8b. A hard navigation away is one forfeit. ──
  {
    const { ctx, page, net, forfeits } = await boot(b);
    await start(page);
    await waitFloor(page, "you");
    await turn(page, net, "Good morning.");
    await page.goto(base + "/cases", { waitUntil: "domcontentloaded" });
    await waitFor(async () => (await forfeits()) >= 1);
    await page.waitForTimeout(300);
    check((await forfeits()) === 1, "closing or navigating away mid-consult charges one forfeit", String(await forfeits()));
    await ctx.close();
  }

  // ── 8c. A reload resumes, and the whole abandoned attempt is one charge. ──
  {
    const { ctx, page, net, forfeits } = await boot(b, { observe: (sent) => (sent.already_ticked.includes(1) ? [] : [1]) });
    await start(page);
    await waitFloor(page, "you");
    await turn(page, net, "Good morning, may I have your name and NRIC?");
    await waitFor(async () => (await page.locator(`.pt-board ${T("clip-count")}`).innerText()) === "1 of 2");
    const started = await page.evaluate(() => JSON.parse(sessionStorage.getItem("eyebot_station_v1_C001")).startedAt);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(T("consult-before"), { timeout: 30000 });
    check((await page.locator(T("resumed-note")).count()) === 1 && /carry on/i.test(await text(page, "start-key")), "after a reload the card says the consult is part-way, and START picks it up", await text(page, "start-key"));
    // The card of a consult already under way is not a free exit.
    await press(page, "before-back");
    await page.waitForSelector(`dialog[open] ${T("leave-sheet")}`, { timeout: 5000 }).catch(() => {});
    check((await page.locator(`dialog[open] ${T("leave-sheet")}`).count()) === 1, "a consult already under way still asks before leaving from its card");
    await press(page, "leave-cancel");
    await page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 5000 }).catch(() => {});
    await press(page, "start-key");
    await page.waitForSelector(T("consult"), { timeout: 15000 });
    await waitFloor(page, "you");
    check((await page.locator(`.pt-board ${T("clip-count")}`).innerText()) === "1 of 2", "the ticks are back");
    await page.locator(".pt-board .gm-seg button", { hasText: "Said so far" }).click();
    const rows = await page.locator(`.pt-board ${T("clip-said")} li`).allInnerTexts();
    check(rows.length === 2 && rows[0].includes("may I have your name") && rows[1].includes("rings around the lights"), "the transcript is back", String(rows.length));
    const after = await page.evaluate(() => JSON.parse(sessionStorage.getItem("eyebot_station_v1_C001")).startedAt);
    check(after === started, "the clock keeps its original start", `${started} ${after}`);
    await turn(page, net, "When did it start?");
    check(net.chat.at(-1).messages.length === 3, "and the next turn carries the whole conversation", String(net.chat.at(-1).messages.length));
    await press(page, "leave-key");
    await page.waitForSelector(`dialog[open] ${T("leave-sheet")}`, { timeout: 5000 });
    await press(page, "leave-confirm");
    await page.waitForURL(/\/cases$/, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(600);
    check((await forfeits()) === 1, "a reload and then a quit is one abandoned consult: one charge", String(await forfeits()));
    await ctx.close();
  }

  // ── 8d. A refresh on the handover keeps what was typed, for the student who typed it. ──
  {
    const { ctx, page, net } = await boot(b);
    await start(page);
    await waitFloor(page, "you");
    await turn(page, net, "Good morning, may I have your name and NRIC?");
    await press(page, "end-key");
    await page.waitForSelector(T("handover"));
    await page.locator(T("handover-findings")).fill("Painful right eye with haloes since this morning.");
    await page.locator(T("handover-recommendation")).fill("Escalate to the doc");
    // Twice: the second one finds me on the card, before START.
    for (let i = 0; i < 2; i++) {
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector(T("consult-before"), { timeout: 30000 });
    }
    check(/your handover/i.test(await text(page, "resumed-note")), "after a refresh on the handover the card says it is kept", await text(page, "resumed-note"));
    await press(page, "start-key");
    check(await page.waitForSelector(T("handover"), { timeout: 10000 }).then(() => true, () => false), "and carrying on goes back to the handover");
    const typed = await page.locator(`${T("handover")} textarea`).evaluateAll((els) => els.map((e) => e.value));
    check(same(typed, ["Painful right eye with haloes since this morning.", "Escalate to the doc"]), "with every word in its own box", JSON.stringify(typed));
    // The next student opens the same patient in a tab I left open.
    const other = { ...student, student_id: "S002", full_name: "Second Student" };
    await ctx.route("**/api/auth/me", (r) => r.fulfill(J(other)));
    await page.evaluate(() => {
      const me = JSON.parse(localStorage.getItem("eyebot_user_v1"));
      localStorage.setItem("eyebot_user_v1", JSON.stringify({ ...me, studentId: "S002", fullName: "Second Student" }));
    });
    const mine = await page.evaluate(() => sessionStorage.getItem("eyebot_station_v1_C001"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(T("consult-before"), { timeout: 30000 });
    check(/haloes/.test(mine ?? "") && (await page.locator(T("resumed-note")).count()) === 0, "the next student on this computer is offered a fresh consult, not mine");
    await press(page, "start-key");
    await waitFloor(page, "you");
    await press(page, "end-key");
    await page.waitForSelector(T("handover"));
    const theirs = await page.locator(`${T("handover")} textarea`).evaluateAll((els) => els.map((e) => e.value));
    check(same(theirs, ["", ""]), "and never sees a word of my handover", JSON.stringify(theirs));
    // Mine to finish: graded, and nothing is kept.
    await page.locator(T("handover-findings")).fill("Nothing abnormal found.");
    await page.locator(T("handover-recommendation")).fill("Routine.");
    await press(page, "submit-key");
    await page.waitForSelector(T("debrief"), { timeout: 10000 });
    await page.waitForTimeout(300);
    check((await page.evaluate(() => sessionStorage.getItem("eyebot_station_v1_C001"))) === null, "a graded handover is not kept");
    await ctx.close();
  }

  // ── 9. The fold, at every size the lock names. ──
  const SIZES = [
    { tag: "phone 390x844", width: 390, height: 844, coarse: true },
    { tag: "phone 360x800", width: 360, height: 800, coarse: true },
    // The same phones with the browser's own bars up, and the shortest one.
    { tag: "phone 360x740", width: 360, height: 740, coarse: true },
    { tag: "phone 390x664", width: 390, height: 664, coarse: true },
    { tag: "phone 375x553", width: 375, height: 553, coarse: true },
    { tag: "sideways 844x390", width: 844, height: 390, coarse: true },
    { tag: "sideways 740x360", width: 740, height: 360, coarse: true },
    { tag: "sideways 667x375", width: 667, height: 375, coarse: true },
    { tag: "tablet 820x1180", width: 820, height: 1180, coarse: true },
    { tag: "laptop 1440x900", width: 1440, height: 900, coarse: false },
    { tag: "narrow 320x640", width: 320, height: 640, coarse: true },
  ];
  for (const vp of SIZES) {
    const { ctx, page, net, errors } = await boot(b, {
      station: HANDS, speech: { hold: true }, viewport: { width: vp.width, height: vp.height },
      extra: vp.coarse ? { hasTouch: true, isMobile: true } : {},
      observe: (sent) => (sent.already_ticked.includes(1) ? [] : [1]),
    });
    await open(page);
    const cardWide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await press(page, "start-key");
    await page.waitForSelector(T("consult"), { timeout: 15000 });
    await waitFloor(page, "you");
    const measure = () => page.evaluate((coarse) => {
      const vw = window.innerWidth, vh = window.innerHeight;
      const box = (id) => {
        const el = document.querySelector(`[data-testid="${id}"]`);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
      };
      // Under 600px tall the patient's picture steps out, for the patient's words.
      const names = [...(vw <= 480 && vh <= 600 ? [] : ["patient"]), "plate", "mic-key", "end-key", "caption"];
      // On screen means above the tab bar: what lies under it cannot be pressed.
      const bar = document.querySelector(".gm-nav")?.getBoundingClientRect();
      const floor = bar && bar.top > vh / 2 ? bar.top : vh;
      const out = names.filter((id) => {
        const r = box(id);
        return !r || r.w < 8 || r.h < 8 || r.top < -1 || r.left < -1 || r.right > vw + 1 || r.bottom > floor + 1;
      });
      const small = coarse ? [...document.querySelectorAll('[data-testid="consult"] button')].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.width < 44 || r.height < 44);
      }).map((el) => `${el.getAttribute("data-testid") ?? el.textContent.trim().slice(0, 12)} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`) : [];
      return { out, small, wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, tall: document.documentElement.scrollHeight - vh };
    }, vp.coarse);
    let m = await measure();
    if (vp.width > 320) check(m.out.length === 0, `${vp.tag}: the patient, the caption, the mic and END are on screen on your turn`, m.out.join(","));
    check(m.wide <= 0 && cardWide <= 0 && m.tall <= 0, `${vp.tag}: nothing overflows sideways, and the screen does not scroll`, `card ${cardWide} consult ${m.wide} tall ${m.tall}`);
    check(m.small.length === 0, `${vp.tag}: every target is 44px or more`, m.small.join("; "));
    // The longest state: the patient speaking a long line, then the hands key on show.
    await hear(page, "May I confirm your full name and NRIC?");
    await waitFloor(page, "patient");
    m = await measure();
    if (vp.width > 320) check(m.out.length === 0 && m.wide <= 0, `${vp.tag}: the same while the patient speaks`, m.out.join(","));
    for (let i = 0; i < 3; i++) { await finishVoice(page); await page.waitForTimeout(80); }
    await waitFloor(page, "hands");
    m = await measure();
    const key = await page.locator(T("hand-s2")).boundingBox();
    if (vp.width > 320) check(m.out.length === 0 && m.wide <= 0 && !!key && key.y >= 0 && key.y + key.height <= vp.height + 1, `${vp.tag}: and with the hands key on show`, `${m.out.join(",")} key ${JSON.stringify(key)}`);
    check(m.small.length === 0 && errors.length === 0, `${vp.tag}: hands targets hold, and no page error`, `${m.small.join("; ")} ${errors.join(" | ")}`);
    void net;
    await ctx.close();
  }

  // ── 9b. A small laptop: the hands key once covered the patient's name, "Talk instead" lay
  //    under the card's own keys, and the handover's second field below the fold. ──
  {
    const { ctx, page } = await boot(b, { station: HANDS, viewport: { width: 1366, height: 768 }, extra: { reducedMotion: "reduce" },
      observe: (sent) => (sent.already_ticked.includes(1) ? [] : [1]) });
    await page.goto(`${base}${TALK}?mode=type`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(T("consult-before"), { timeout: 30000 });
    await onLaptops(page, async (tag) => {
      const off = [...await cut(page, `${T("consult-before")} button`), ...await covered(page, T("talk-instead"), ".pt-card__keys")];
      check(off.length === 0, `card ${tag}: START and "Talk instead" are both in view`, off.join(" | "));
    });
    await press(page, "start-key");
    await page.waitForSelector(T("consult"), { timeout: 15000 });
    await page.locator(T("type-field")).fill("Good morning, may I have your name and NRIC?");
    await page.locator(T("type-field")).press("Enter");
    await waitFloor(page, "hands");
    await onLaptops(page, async (tag) => {
      const off = [...await covered(page, ".pt-bar__who", ".pt-hands"), ...await cut(page, ".pt-bar__who, .pt-hands")];
      check(off.length === 0, `hands ${tag}: the hands key is whole, clear of the patient's name`, off.join(" | "));
    });
    await press(page, "end-key");
    await page.waitForSelector(T("handover"), { timeout: 8000 });
    await onLaptops(page, async (tag) => {
      const under = await page.evaluate(() => {
        const keys = document.querySelector(".pt-card__keys").getBoundingClientRect().top;
        return [...document.querySelectorAll('[data-testid="handover"] textarea')].map((e) => Math.round(e.getBoundingClientRect().bottom - keys));
      });
      check(under.length === 2 && under.every((y) => y <= 0), `handover ${tag}: both fields stand whole above the keys`, JSON.stringify(under));
    });
    await ctx.close();
  }

  // ── 10. Type mode: the same room, typed. ──
  const TYPED = `${TALK}?mode=type`;
  const field = (page) => page.locator(T("type-field"));
  const typeIt = async (page, words, key = "Enter") => { await field(page).fill(words); await field(page).press(key); };
  /* One whole typed turn: send it, and wait until the patient has answered and the floor is back. */
  async function typedTurn(page, net, words) {
    const n = net.chat.length;
    await typeIt(page, words);
    await waitFor(() => net.chat.length > n);
    await waitFloor(page, "you");
  }
  const logLines = (page) => page.locator(`${T("log")} ${T("log-line")}`).evaluateAll((els) =>
    els.map((el) => ({ who: el.getAttribute("data-who"), name: el.querySelector("b")?.textContent ?? "", text: el.querySelector("div")?.textContent ?? "" })));
  async function startTyped(page) {
    await page.goto(base + TYPED, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(T("consult-before"), { timeout: 30000 });
    await press(page, "start-key");
    await page.waitForSelector(T("consult"), { timeout: 15000 });
  }

  // 10a. Nothing listens or speaks; one reply per send; the script, in order, and after a reload.
  {
    const { ctx, page, net, errors, forfeits } = await boot(b, { observe: (sent) => (sent.messages.length >= 2 ? [1] : []) });
    await page.goto(base + TYPED, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(T("consult-before"), { timeout: 30000 });
    const card = await text(page, "consult-before");
    check(/typed consult/i.test(card) && /no microphone/i.test(card) && !/never receives or stores your audio/i.test(card),
      "the typed card says it is typed, and asks nothing of a microphone", card.slice(0, 160));
    check((await page.locator(T("talk-instead")).count()) === 1 && /forfeits 30 Lumens/.test(card), "it offers to talk instead, and says what leaving costs");
    await press(page, "start-key");
    await page.waitForSelector(T("consult"), { timeout: 15000 });
    check((await page.locator(T("consult")).getAttribute("data-mode")) === "type" && (await page.locator(T("typed-badge")).count()) === 1, "the room opens typed, and says so");
    check(await waitFloor(page, "you") && (await text(page, "floor-line")) === "Your turn. Type to Mdm Tan.", "the floor is named for typing", await text(page, "floor-line"));
    check((await page.locator(T("mic-key")).count()) === 0 && (await text(page, "type-to")) === "To Mdm Tan", "no mic key, and the field says who it is to", await text(page, "type-to"));
    check((await page.locator(T("log-line")).count()) === 0 && /Nothing has been said yet/.test(await text(page, "log")), "an empty script says so");
    // Shift+Enter is a new line, never a send.
    await field(page).fill("Good morning,");
    await field(page).press("Shift+Enter");
    await page.waitForTimeout(250);
    check(net.chat.length === 0 && (await field(page).inputValue()).includes("\n"), "Shift+Enter starts a new line and posts nothing", JSON.stringify(await field(page).inputValue()));
    // Two Enters in one task: one /chat.
    await field(page).fill("Good morning, may I have your name and NRIC?");
    await page.evaluate(() => {
      const el = document.querySelector('[data-testid="type-field"]');
      for (let i = 0; i < 2; i++) el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    });
    await waitFor(() => net.chat.length > 0);
    await waitFloor(page, "you");
    await page.waitForTimeout(300);
    check(net.chat.length === 1 && net.chat[0].messages.at(-1).content === "Good morning, may I have your name and NRIC?", "two Enters in one task post one /chat", String(net.chat.length));
    check((await field(page).inputValue()) === "", "the field is cleared for the next line");
    let lines = await logLines(page);
    check(lines.length === 2 && lines[0].who === "you" && lines[0].name === "You" && lines[0].text.includes("may I have your name")
      && lines[1].who === "patient" && lines[1].name === "Mdm Tan" && lines[1].text.includes("rings around the lights"),
      "the script is in order, each line named", JSON.stringify(lines.map((l) => [l.name, l.text.slice(0, 24)])));
    // SEND is the other way to send, and it waits for words.
    check(await page.locator(T("type-send")).isDisabled(), "SEND waits for something to send");
    await field(page).fill("When did it start?");
    await press(page, "type-send");
    await waitFor(() => net.chat.length === 2);
    await waitFloor(page, "you");
    check(net.chat.length === 2 && net.chat[1].messages.length === 3, "SEND posts the turn, carrying the whole conversation", String(net.chat.at(-1)?.messages.length));
    await waitFor(async () => (await page.locator(`.pt-board ${T("clip-count")}`).innerText()) === "1 of 2");
    const s = await sp(page);
    check(s.listens === 0 && s.primed === 0 && s.spoken.length === 0 && s.overlap === 0, "nothing listened, nothing was primed, nothing was said aloud", JSON.stringify([s.listens, s.primed, s.spoken.length]));
    // A reload: the same mode, the same script.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(T("consult-before"), { timeout: 30000 });
    check((await page.locator(T("resumed-note")).count()) === 1 && /typed consult/i.test(await text(page, "consult-before")), "after a reload the typed card says it is part-way");
    await press(page, "start-key");
    await page.waitForSelector(T("consult"), { timeout: 15000 });
    await waitFloor(page, "you");
    lines = await logLines(page);
    check(lines.length === 4 && lines[2].text === "When did it start?" && (await page.locator(T("consult")).getAttribute("data-mode")) === "type",
      "the script is back, typed", String(lines.length));
    check((await page.locator(`.pt-board ${T("clip-count")}`).innerText()) === "1 of 2", "and so are the ticks");
    const s2 = await sp(page);
    check(s2.listens === 0 && s2.spoken.length === 0, "a resumed typed consult listens to nothing either");
    await press(page, "leave-key");
    await page.waitForSelector(`dialog[open] ${T("leave-sheet")}`, { timeout: 5000 });
    await press(page, "leave-confirm");
    await page.waitForURL(/\/cases$/, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(600);
    check((await forfeits()) === 1, "leaving a typed consult charges one forfeit", String(await forfeits()));
    check(errors.length === 0, "a typed consult raises no page error", errors.join(" | "));
    await ctx.close();
  }

  // 10b. A technique typed to Iris: the floor, the 12-character floor, the whole grade, one path.
  {
    const { ctx, page, net, errors } = await boot(b, {
      station: HANDS,
      observe: (sent) => (sent.focus_step ? [] : sent.already_ticked.includes(1) ? [] : [1]),
      grade: { lumens_awarded: 0, lumens_saved: false, result: { ...GRADE.result, safe: null, critical_hit: 0, critical_total: 0 } },
    });
    await startTyped(page);
    await waitFloor(page, "you");
    await typedTurn(page, net, "May I confirm your full name and NRIC?");
    check(await waitFloor(page, "hands"), "a hands-only step takes the floor in a typed consult too");
    await press(page, "hand-s2");
    await page.waitForSelector(T("hand-s3"), { timeout: 5000 }).catch(() => {});
    await press(page, "hand-s3");
    check(await waitFloor(page, "examiner"), "an assessed step gives the floor to Iris");
    check((await text(page, "floor-line")) === "Type to Iris how you do it." && (await text(page, "type-to")) === "To Iris",
      "and the field turns to her", `${await text(page, "floor-line")} / ${await text(page, "type-to")}`);
    await typeIt(page, "Like this");
    await page.waitForTimeout(300);
    check(net.action.length === 0 && /type a little more/i.test(await text(page, "consult-note")) && (await floor(page)) === "examiner",
      "a technique under twelve characters is asked for again, not graded", await text(page, "consult-note"));
    const technique = "I align the patient on the chin rest and take three readings for each eye";
    await typeIt(page, technique);
    await waitFor(() => net.action.length === 1);
    check(net.action.length === 1 && same(net.action[0], { action_label: "Measure IOP", technique, finding: "R 18 mmHg, L 19 mmHg", satisfies_steps: [3] }),
      "the typed technique is graded by /action with the same body", JSON.stringify(net.action[0]));
    check(await waitFloor(page, "you") && net.chat.length === 1, "then the floor is yours again, and the technique never went to the patient");
    await page.waitForSelector(`${T("log")} ${T("grade-card")}`, { timeout: 5000 }).catch(() => {});
    const gradeCard = await page.locator(`${T("log")} ${T("grade-card")}`).innerText().catch(() => "");
    check(/Partly there/.test(gradeCard) && /three readings/.test(gradeCard) && /chin rest/.test(gradeCard), "Iris's card shows the verdict, what was covered and what was missed", gradeCard.replace(/\s+/g, " ").slice(0, 160));
    await page.locator(`${T("log")} ${T("grade-model")} summary`).click();
    check(/Clean, align, three readings\./.test(await page.locator(`${T("log")} ${T("grade-model")}`).innerText()), "and her model answer opens under it");
    const lines = await logLines(page);
    const names = lines.map((l) => l.name);
    check(names.includes("You, to Iris") && names.includes("Reading") && lines.find((l) => l.name === "Reading")?.text === "Measure IOP: R 18 mmHg, L 19 mmHg",
      "the technique is the student's own line, and the reading the next", JSON.stringify(names));
    await press(page, "end-key");
    await page.waitForSelector(T("handover"));
    await page.locator(T("handover-findings")).fill("IOP 18 and 19, within range.");
    await page.locator(T("handover-recommendation")).fill("Routine, patient follows appointment time.");
    await press(page, "submit-key");
    await page.waitForSelector(T("debrief"), { timeout: 10000 });
    const hands = net.submit[0].messages.filter((m) => m.content.startsWith("[Examination performed: "));
    check(net.submit.length === 1 && hands.length === 2 && hands[1].content === `[Examination performed: Measure IOP → ${technique} · Result: R 18 mmHg, L 19 mmHg]`,
      "a typed consult is graded by the same /submit, in the same words", JSON.stringify(hands.map((m) => m.content)));
    check(/Safety was not checked/.test(await text(page, "safety")) && !/passed/i.test(await text(page, "safety")),
      "a station that marks no critical step never says a safety check passed", await text(page, "safety"));
    check((await page.evaluate(() => sessionStorage.getItem("eyebot_session_complete"))) === "1", "a graded consult tells Home it finished one");
    check(/did not save/.test(await text(page, "debrief-lumens")), "Lumens the server could not store are not explained away as nothing to earn", await text(page, "debrief-lumens"));
    const s = await sp(page);
    check(s.listens === 0 && s.spoken.length === 0 && errors.length === 0, "nothing listened or spoke through the hands steps, and no page error", `${s.listens} ${s.spoken.length} ${errors.join(" | ")}`);
    await ctx.close();
  }

  // 10c. TALK switches in place, keeps everything, and the attempt is still one charge.
  {
    const { ctx, page, net, errors, forfeits } = await boot(b, { observe: (sent) => (sent.already_ticked.includes(1) ? [] : [1]) });
    // From the card, before START: the card turns to talking, with no reload.
    await page.goto(base + TYPED, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(T("consult-before"), { timeout: 30000 });
    await press(page, "talk-instead");
    await waitFor(async () => /never receives or stores your audio/i.test(await text(page, "consult-before")), 3000);
    check(/never receives or stores your audio/i.test(await text(page, "consult-before")) && !page.url().includes("mode=type")
      && (await page.evaluate(() => localStorage.getItem("eyebot_consult_mode"))) === "talk", "Talk instead turns the card to talking, in place, and remembers it", page.url());
    await ctx.close();
  }
  {
    const { ctx, page, net, errors, forfeits } = await boot(b, { observe: (sent) => (sent.already_ticked.includes(1) ? [] : [1]) });
    await startTyped(page);
    await waitFloor(page, "you");
    check(!(await page.locator(T("talk-key")).isDisabled()), "TALK is offered on your turn");
    net.holdChat = true;
    await typeIt(page, "Good morning, may I have your name and NRIC?");
    await waitFor(() => net.chat.length === 1);
    check(await page.locator(T("talk-key")).isDisabled(), "but not while the patient is answering");
    net.release();
    await waitFloor(page, "you");
    await waitFor(async () => (await page.locator(`.pt-board ${T("clip-count")}`).innerText()) === "1 of 2");
    const nav = [];
    page.on("framenavigated", (f) => { if (f === page.mainFrame()) nav.push(f.url()); });
    await press(page, "talk-key");
    await waitFor(async () => (await page.locator(T("consult")).getAttribute("data-mode")) === "talk", 3000);
    check((await page.locator(T("consult")).getAttribute("data-mode")) === "talk" && (await page.locator(T("mic-key")).count()) === 1, "TALK turns the room to talking");
    check(!page.url().includes("mode=type") && page.url().endsWith(TALK) && (await page.evaluate(() => localStorage.getItem("eyebot_consult_mode"))) === "talk",
      "the address and the remembered mode follow", page.url());
    check(await waitFor(async () => (await sp(page)).listening, 3000) && (await sp(page)).primed >= 1, "the mic opens, and the voice was primed inside the tap");
    check((await page.locator(`.pt-board ${T("clip-count")}`).innerText()) === "1 of 2" && (await page.locator(T("consult-before")).count()) === 0, "the ticks are kept, and nothing reloaded");
    await turn(page, net, "When did it start?");
    check(net.chat.length === 2 && net.chat[1].messages.length === 3, "the next turn, spoken, carries the typed conversation", String(net.chat.at(-1)?.messages.length));
    check((await sp(page)).spoken.length > 0, "and the patient now answers out loud");
    await press(page, "leave-key");
    await page.waitForSelector(`dialog[open] ${T("leave-sheet")}`, { timeout: 5000 });
    await press(page, "leave-confirm");
    await page.waitForURL(/\/cases$/, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(600);
    check((await forfeits()) === 1, "one attempt, typed then talked, is one charge", String(await forfeits()));
    check(errors.length === 0, "switching raises no page error", errors.join(" | "));
    void nav;
    await ctx.close();
  }

  // 10d. The typed station's address lands in the room, typed.
  {
    const { ctx, page } = await boot(b);
    const hop = await page.request.get(base + "/cases/C001", { maxRedirects: 0 });
    check([307, 308].includes(hop.status()) && (hop.headers()["location"] ?? "").endsWith("/cases/C001/talk?mode=type"),
      "/cases/C001 redirects to the typed consult", `${hop.status()} ${hop.headers()["location"]}`);
    await page.goto(base + "/cases/C001", { waitUntil: "domcontentloaded" });
    await page.waitForSelector(T("consult-before"), { timeout: 30000 });
    check(page.url().endsWith(TYPED) && /typed consult/i.test(await text(page, "consult-before")), "and the browser lands on the typed card", page.url());
    check((await page.locator(".aurora-station, .aurora-station-grid, .rotate-gate").count()) === 0, "no typed station renders");
    await ctx.close();
  }

  // 10e. The fold, typed: the newest line, the field, SEND and END at every size.
  for (const vp of SIZES) {
    const { ctx, page, net, errors } = await boot(b, {
      station: HANDS, viewport: { width: vp.width, height: vp.height },
      extra: vp.coarse ? { hasTouch: true, isMobile: true } : {},
      // Step 1 ticks only after the long exchange, so the hands key comes last.
      observe: (sent) => (sent.already_ticked.includes(1) || sent.messages.length < 6 ? [] : [1]),
    });
    await startTyped(page);
    await waitFloor(page, "you");
    const measure = () => page.evaluate((coarse) => {
      const vw = window.innerWidth, vh = window.innerHeight;
      const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, w: r.width, h: r.height }; };
      const q = (id) => document.querySelector(`[data-testid="${id}"]`);
      const bar = document.querySelector(".gm-nav")?.getBoundingClientRect();
      const floor = bar && bar.top > vh / 2 ? bar.top : vh;
      const out = ["plate", "type-field", "type-send", "end-key"].filter((id) => {
        const r = box(q(id));
        return !r || r.w < 8 || r.h < 8 || r.top < -1 || r.left < -1 || r.right > vw + 1 || r.bottom > floor + 1;
      });
      // Words that run out of what holds them: the floor line onto the field, a key off its strip.
      const typebox = box(document.querySelector(".pt-typebox")), said = box(q("floor-line"));
      if (said && typebox && said.bottom > typebox.top && said.top < typebox.bottom) out.push("floor-line over the field");
      const strip = box(q("hands"));
      if (strip && [...q("hands").querySelectorAll("button")].some((e) => box(e).right > strip.right + 1)) out.push("a key off its strip");
      // The newest line starts inside the script's visible box.
      const log = box(q("log"));
      const lines = [...document.querySelectorAll('[data-testid="log"] > li')];
      const last = box(lines.at(-1));
      const newest = !!log && !!last && last.top >= log.top - 1 && last.top < log.bottom - 8 && last.top < vh;
      const small = coarse ? [...document.querySelectorAll('[data-testid="consult"] button')].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.width < 44 || r.height < 44);
      }).map((el) => `${el.getAttribute("data-testid") ?? el.textContent.trim().slice(0, 12)} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`) : [];
      return { out, newest, small, script: log ? Math.round(log.bottom - log.top) : 0, wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, tall: document.documentElement.scrollHeight - vh };
    }, vp.coarse);
    // An upright phone keeps room for a reply: a name and two lines at the very least, with a
    // step's key up. (Sideways it is a line, which the lock accepts.)
    const upright = vp.width <= 480 && vp.height > vp.width;
    const least = !upright || vp.width <= 320 ? 0 : vp.height < 600 ? 60 : vp.height < 700 ? 80 : 100;
    let m = await measure();
    if (vp.width > 320) check(m.out.length === 0, `${vp.tag} typed: the script, the field, SEND and END are on screen`, m.out.join(","));
    check(m.wide <= 0 && m.tall <= 0 && m.small.length === 0, `${vp.tag} typed: no overflow, no page scroll, 44px targets`, `wide ${m.wide} tall ${m.tall} ${m.small.join("; ")}`);
    // A long exchange, so the newest line has to be scrolled to.
    for (let i = 0; i < 3; i++) await typedTurn(page, net, `Question ${i + 1}: can you tell me a little more about the pain in your right eye?`);
    m = await measure();
    if (vp.width > 320) check(m.out.length === 0 && m.newest, `${vp.tag} typed: after a long exchange the newest line is in view`, `${m.out.join(",")} newest ${m.newest}`);
    if (least) check(m.script >= least, `${vp.tag} typed: the script keeps ${least}px or more beside a strip`, `${m.script}px`);
    await waitFloor(page, "hands", 3000);
    m = await measure();
    const key = await page.locator(T("hand-s2")).boundingBox();
    if (vp.width > 320) check(m.out.length === 0 && m.wide <= 0 && !!key && key.y >= 0 && key.y + key.height <= vp.height + 1, `${vp.tag} typed: and with the hands key on show`, `${m.out.join(",")} key ${JSON.stringify(key)}`);
    if (least) check(m.script >= least, `${vp.tag} typed: and ${least}px or more beside the hands key`, `${m.script}px`);
    check(m.small.length === 0 && errors.length === 0, `${vp.tag} typed: hands targets hold, and no page error`, `${m.small.join("; ")} ${errors.join(" | ")}`);
    await ctx.close();
  }
} finally {
  await b.close();
}

if (failed) { console.error(`\n${failed} VOICE CONSULT ASSERTION(S) FAILED`); process.exit(1); }
console.log("\nALL VOICE CONSULT ASSERTIONS PASSED");
