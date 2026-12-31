/* The daylight clinic (docs/design-locks.md, 2026-12-30): the virtual patient sits in a lit
   exam room behind the consult, answers with a moving mouth, and the room does what the
   student's hands do. No sound anywhere.

   Asserted as outcomes: the mouth is seen to open and to stop, the prop is seen to arrive and
   to leave, the controls are on screen on a small laptop and on a phone, and the page does not
   move by itself. Every call is mocked, so nothing here spends anything.

   Usage: node tests/station_clinic_assert.mjs [baseUrl] [one check's name] */
import { chromium } from "playwright";
import { J, seededContext, student } from "./_mocks.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
const ok = (m) => console.log("PASS:", m);
const die = (m) => { console.error("FAIL:", m); process.exit(1); };
const must = (cond, m) => { if (!cond) die(m); };
const b = await chromium.launch();

// Every kind of thing the room can do, one step each, after one thing to say.
const STEPS = [
  { label: "Identify patient", action: "Identify patient — name + NRIC", kind: "verbal" },
  { label: "Check doctor's order", action: "Check the doctor's order in the EMR", quick: true, act: "record" },
  { label: "Hand hygiene", action: "Perform hand hygiene", act: "wash", prop: ".cl-wash" },
  { label: "Measure IOP", action: "Measure IOP, average of 3", act: "machine", prop: ".cl-machine" },
  { label: "Test distance VA", action: "Measure distance visual acuity", act: "chart" },
  { label: "Instill drops", action: "Instil one drop into the lower fornix", act: "drops", prop: ".cl-drops" },
  { label: "Colour vision", action: "Test colour vision", act: "colour", prop: ".cl-plate" },
  { label: "Amsler grid", action: "Test with the Amsler grid", act: "grid", prop: ".cl-grid" },
  { label: "Disinfect equipment", action: "Disinfect the chin rest", quick: true, act: "tidy", prop: ".cl-wash" },
];
const station = ({ steps = STEPS, face = "/patients/malay_female_middle.webp", minutes = 12 } = {}) => ({
  case: {
    case_id: "C001", title: "Routine pressure check", difficulty: "intermediate", topic: "Glaucoma", estimated_minutes: minutes,
    patient: { name: "Mdm Siti", age: 47, presenting_complaint: "Here for my eye pressure check.", ...(face ? { face } : {}) },
  },
  checklist: {
    procedure_name: "Non-Contact Tonometry", source: "checklist", total_steps: steps.length, critical_count: 0,
    phases: [{ phase: 1, name: "Clinical Assessment", steps: steps.map((s, i) => ({ step_number: i + 1, action: s.action, critical: false, category: "x", notes: null })) }],
  },
  examination_actions: steps.map((s, i) => ({
    key: `s${i + 1}`, label: s.label, reveal_text: "", satisfies_steps: [i + 1], mode: "do", prompt_text: "", phase: 1,
    critical: false, step_number: i + 1, kind: s.kind ?? "manual", quick: !!s.quick,
  })),
});

/** A station of its own: what the server says, whether a reply waits for `answer()`, the screen. */
async function open({ viewport = { width: 1440, height: 900 }, extra = {}, data = station(), held = false, reply = "It started last Tuesday, doctor. Will the machine hurt?", ticks = [1], chatStatus = 200, before, briefing = false, still = true } = {}) {
  // Still by default: only the checks about movement pay to draw it, which CI does in software.
  const ctx = await seededContext(b, base, student, viewport, { ...(still ? { reducedMotion: "reduce" } : {}), ...extra });
  let answer = () => {};
  const waiting = held ? new Promise((q) => { answer = q; }) : null;
  await ctx.route("**/api/cases/C001/station", (r) => r.fulfill(J(data)));
  await ctx.route("**/api/cases/C001/observe", (r) => r.fulfill(J({ newly_satisfied: ticks })));
  await ctx.route("**/api/cases/C001/action", (r) => r.fulfill(J({ verdict: "great", covered: ["Said what they were doing"], missing: [], model_answer: "", coaching: "Good." })));
  await ctx.route("**/api/cases/C001/chat", async (r) => {
    await waiting;
    await r.fulfill(chatStatus === 200
      ? { status: 200, contentType: "text/event-stream", body: `data: ${JSON.stringify({ text: reply })}\n\ndata: [DONE]\n\n` }
      : J({ detail: "down" }, chatStatus));
  });
  if (before) await ctx.addInitScript(before.fn, before.arg);
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/status of 5\d\d/.test(m.text())) errs.push(m.text()); });
  await p.goto(base + "/cases/C001", { waitUntil: "domcontentloaded" });
  await p.waitForSelector('[data-testid="clinic-scene"]', { timeout: 25000 }).catch(() => die("the station opened without its clinic"));
  await p.waitForSelector('[data-testid="station-briefing"]', { timeout: 10000 });
  if (!briefing) await p.locator('[data-testid="briefing-skip"]').click();
  await p.waitForSelector(".aurora-station-step", { timeout: 10000 });
  return { ctx, p, errs, answer };
}
const scene = (p) => p.locator('[data-testid="clinic-scene"]');
const posed = (p, pose, why) => p.waitForSelector(`[data-testid="clinic-scene"][data-pose="${pose}"]`, { timeout: 8000 }).catch(() => die(why));
/** How far open the mouth is now, and whether it is talking or at rest. */
const mouth = (p) => p.evaluate(() => ({ open: document.querySelector(".pt-pt__open").getBoundingClientRect().height, state: document.querySelector(".pt-pt").dataset.mouth }));
/** Painted, not only switched on: the open mouth fades in over the resting one. */
const openMouth = (p, why) => p.waitForFunction(() => Number(getComputedStyle(document.querySelector(".pt-pt__open")).opacity) > 0.9, null, { timeout: 3000 }).catch(() => die(why));
/** The words card has scrolled (smoothly) to the end of the newest line. */
const lastLineSeen = (p, why) => p.waitForFunction(() => {
  const card = document.querySelector(".aurora-patient .aurora-station-thread").getBoundingClientRect();
  return [...document.querySelectorAll(".aurora-patient .aurora-station-bubble")].at(-1).getBoundingClientRect().bottom <= card.bottom + 1;
}, null, { timeout: 5000 }).catch(() => die(why));
const say = async (p, text) => {
  await p.locator(".aurora-station-composer-input").fill(text);
  await p.locator(".aurora-station-composer-send").click();
};
/** Every scroll position from the words up to the page, and where the header sits. */
const placed = (p) => p.evaluate(() => {
  const out = { header: Math.round(document.querySelector(".aurora-station-head").getBoundingClientRect().top) };
  for (let n = document.querySelector(".aurora-patient .aurora-station-thread").parentElement; n; n = n.parentElement) out[n.className || n.tagName] = n.scrollTop;
  return JSON.stringify(out);
});

// 1. The scene is painted, at a size worth looking at, and is not read out twice.
async function scenePaints() {
  const { ctx, p, errs } = await open({ still: false });
  const m = await p.evaluate(() => {
    const box = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { w: r.width, h: r.height, top: r.top, bottom: r.bottom }; };
    return { cl: box(".cl"), pt: box(".pt-pt"), words: box(".aurora-patient .aurora-station-thread"), chart: box(".pt-chart"), lamp: box(".pt-lamp"), hidden: document.querySelector(".cl").getAttribute("aria-hidden"), focusable: document.querySelectorAll(".cl button, .cl a, .cl [tabindex]").length };
  });
  must(m.cl.h >= 280 && m.pt.w >= 200 && m.pt.h >= 280, `the patient is too small to look at: ${JSON.stringify(m.pt)}`);
  must(m.chart.h > 80 && m.lamp.h > 30, "the chart and the lamp are missing from the room");
  must(m.words.top < m.cl.bottom + 1 && m.words.top > m.pt.top + m.pt.h * 0.6, "the words card must sit below the patient's face, not over it");
  must(m.hidden === "true" && m.focusable === 0, "the scene is a picture: hidden from assistive tech, nothing in it to focus");
  ok(`the clinic renders, with the patient at ${Math.round(m.pt.w)} x ${Math.round(m.pt.h)}`);

  // 1b. Each thing the student does with their hands moves its own prop, and only that one.
  await say(p, "Good morning, may I have your name and NRIC?");
  for (const s of STEPS.filter((x) => x.act)) {
    const chip = p.locator(`.aurora-pchip:has-text("${s.label}")`);
    await p.waitForFunction((l) => [...document.querySelectorAll(".aurora-pchip")].some((c) => c.textContent.includes(l) && !c.disabled), s.label, { timeout: 12000 }).catch(() => die(`${s.label} never unlocked`));
    await chip.click();
    await p.waitForSelector(`[data-testid="clinic-scene"][data-act="${s.act}"]`, { timeout: 4000 }).catch(() => die(`"${s.label}" did nothing in the room (wanted ${s.act})`));
    const arrived = await p.waitForFunction((want) => {
      const seen = [...document.querySelectorAll(".cl-prop")].filter((e) => Number(getComputedStyle(e).opacity) > 0.95).map((e) => e.classList[1]);
      if (want) return seen.length === 1 && seen[0] === want.slice(1) && getComputedStyle(document.querySelector(want)).transform === "none";
      return seen.length === 0;
    }, s.prop ?? null, { timeout: 4000 }).catch(() => null);
    must(arrived, `"${s.label}" must bring in ${s.prop ?? "no prop"}, and nothing else`);
    // The wall fittings are not props: the chart brightens, and the record gets its tick.
    if (s.act === "chart") must(await p.evaluate(() => /brightness/.test(getComputedStyle(document.querySelector(".pt-chart")).filter)), "the wall chart must light up for a vision test");
    if (s.act === "record") await p.waitForFunction(() => Number(getComputedStyle(document.querySelector(".cl-tick")).opacity) > 0.9, null, { timeout: 2500 }).catch(() => die("the record on the wall must show it was read"));
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/clinic-${s.act}.png` });
    if (!s.quick) {
      await p.locator(".aurora-station-proc-input").fill("I explain what I am doing first, then do it one eye at a time.");
      await p.locator(".aurora-station-proc-go").click();
    }
  }
  // Neighbours never share a prop, so each one above also proved the last was put away for it.
  await p.waitForSelector('[data-testid="clinic-scene"][data-act="none"]', { timeout: 6000 }).catch(() => die("the room never put the last thing away"));
  ok(`${STEPS.filter((x) => x.act).length} hands-on steps each move their own thing in the room, then it is put away`);
  must(!errs.length, `page errors: ${JSON.stringify(errs.slice(0, 3))}`);
  await ctx.close();
}

// 2. The patient listens, thinks, answers with a moving mouth, and stops. Nothing scrolls away.
async function patientTalks() {
  const { ctx, p, errs, answer } = await open({ viewport: { width: 1366, height: 650 }, held: true, ticks: [], still: false });
  await posed(p, "idle", "a new consult must open quiet");
  must((await mouth(p)).state === "rest", "nobody is talking yet");
  const start = await placed(p);
  await p.locator(".aurora-station-composer-input").fill("Good morning");
  await posed(p, "listening", "the patient must look up while the student types");
  await say(p, "Good morning, when did it start?");
  await posed(p, "thinking", "the patient must think while the reply is on its way");
  must((await mouth(p)).state === "rest", "a thinking patient's mouth is closed");
  answer();
  await posed(p, "speaking", "the patient never answered");
  await openMouth(p, "a speaking patient's open mouth must be visible");
  const opens = new Set();
  for (let i = 0; i < 12; i++) { opens.add(Math.round((await mouth(p)).open)); await p.waitForTimeout(90); }
  must(opens.size >= 3, `the mouth must move, it held at ${[...opens].join(", ")}px`);
  must((await p.locator(".pt-pt").getAttribute("data-emotion")) === "worried", `"will it hurt?" must look worried`);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/clinic-speaking.png` });
  await posed(p, "idle", "the mouth must stop when the line has been read");
  await p.waitForFunction(() => Number(getComputedStyle(document.querySelector(".pt-pt__open")).opacity) < 0.05, null, { timeout: 2000 }).catch(() => die("the open mouth must be gone once they stop"));
  ok("listens, thinks, answers with a moving mouth, then stops");

  for (const t of ["Which eye is it?", "Is it worse at night?", "Any other problems?"]) {
    await say(p, t);
    await posed(p, "speaking", "the same reply said again must still be said out loud");
  }
  must((await p.locator(".aurora-patient .aurora-station-bubble").count()) === 8, "four questions and four answers");
  await lastLineSeen(p, "the newest line must be in view");
  must((await placed(p)) === start, `the page moved by itself on a reply:\n  ${start}\n  ${await placed(p)}`);
  ok("replies scroll the words, never the page");

  // A reload puts the consult back, and the patient does not repeat themselves.
  p.on("dialog", (d) => d.accept());
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForSelector('[data-testid="clinic-scene"]', { timeout: 25000 });
  await p.waitForFunction(() => document.querySelectorAll(".aurora-patient .aurora-station-bubble").length === 8, null, { timeout: 8000 }).catch(() => die("the consult was not restored"));
  const poses = new Set();
  for (let i = 0; i < 15; i++) { poses.add(await scene(p).getAttribute("data-pose")); await p.waitForTimeout(80); }
  must(poses.size === 1 && poses.has("idle"), `a restored consult must open quiet, saw ${[...poses].join(", ")}`);
  await p.locator('[data-testid="briefing-skip"]').click();
  await lastLineSeen(p, "a restored consult must open on its last line");
  ok("a restored consult opens quiet, on its last line");
  must(!errs.length, `page errors: ${JSON.stringify(errs.slice(0, 3))}`);
  await ctx.close();
}

// 3. The app's own notice is not the patient speaking.
async function noticeIsNotSpeech() {
  const { ctx, p } = await open({ chatStatus: 503 });
  await say(p, "Good morning");
  await p.waitForSelector('.aurora-patient .aurora-station-bubble.pt:has-text("trouble reaching the service")', { timeout: 8000 });
  must((await scene(p).getAttribute("data-pose")) === "idle", "the patient must not mouth the app's own notice");
  await ctx.close();
  ok("the app's notices are shown, not spoken by the patient");
}

// 4. No portrait, and nothing for hands to do: somebody still sits in the chair.
async function noFaceNoPanel() {
  const { ctx, p } = await open({ viewport: { width: 1366, height: 650 }, data: station({ steps: STEPS.slice(0, 1), face: null }), ticks: [] });
  const m = await p.evaluate(() => ({ cols: getComputedStyle(document.querySelector(".aurora-station-grid")).gridTemplateColumns.split(" ").length, eye: document.querySelector(".pt-pt__eye").getBoundingClientRect().width, h: document.querySelector(".pt-pt").getBoundingClientRect().height }));
  must(m.cols === 2, `no hands-on steps means two columns, got ${m.cols}`);
  must(m.h > 200 && m.eye > 10, `a patient with no portrait must still be drawn: ${JSON.stringify(m)}`);
  await say(p, "Good morning");
  await posed(p, "speaking", "a patient with no portrait must still answer");
  await ctx.close();
  ok("no portrait and no panel: a patient is still drawn, and still answers");
}

// 5. Still means still, by the device's setting and by the app's own switch.
async function reducedMotion() {
  const moving = (p) => p.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.closest?.(".cl") && a.playState === "running" && a.effect.getComputedTiming().duration > 50).length);
  const runs = [
    ["no setting", {}, undefined, true],
    ["the device's setting", { reducedMotion: "reduce" }, undefined, false],
    ["the app's switch", {}, { fn: () => localStorage.setItem("eyebot_motion", "reduce") }, false],
  ];
  for (const [name, extra, before, moves] of runs) {
    const { ctx, p } = await open({ extra, before, still: false, reply: "It started last Tuesday, doctor, and it has been like that every day since." });
    await say(p, "Good morning");
    await posed(p, "speaking", `${name}: the patient must still answer`);
    await openMouth(p, `${name}: a speaking patient has an open mouth, moving or not`);
    const n = await moving(p);
    must(moves ? n > 0 : n === 0, `${name}: ${n} things are moving in the room`);
    await ctx.close();
  }
  ok("the room holds still under reduced motion, both ways, and the patient still answers");
}

// 6. Words on the wall and the desk stay readable, in the rare states too.
const ratio = (p, sel) => p.evaluate((s) => {
  const el = document.querySelector(s); if (!el) return null;
  const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgb = (v) => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  let bg = null, alpha = 1, inRoom = true;
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
    const st = getComputedStyle(n); alpha *= Number(st.opacity);
    if (n.matches(".aurora-station")) inRoom = false; // the room is painted over anything further out
    const k = rgb(st.backgroundColor);
    if (inRoom && !bg && k[3] > 0.95) bg = k;
  }
  if (!bg) return 0; // bare wall or bare wood
  const f = rgb(getComputedStyle(el).color), lum = (q) => [0.2126, 0.7152, 0.0722].reduce((t, w, i) => { const v = q[i] / 255; return t + w * (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); }, 0);
  const a = f[3] * alpha, mix = f.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a)), [hi, lo] = [lum(mix), lum(bg)].sort((x, y) => y - x);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}, sel);
async function readable() {
  // Past its time, and four tries at one step: the overtime line and the way out both show.
  const late = { v: 1, caseId: "C001", messages: [], ticked: [], skipped: [], autoSteps: [], chartDone: [], askedDual: [], startedAt: Date.now() - 20 * 60000, savedAt: Date.now() + 1000 };
  const { ctx, p } = await open({ viewport: { width: 1366, height: 650 }, ticks: [], reply: "Good.", data: station({ minutes: 10 }), before: { fn: (s) => sessionStorage.setItem("eyebot_station_v1_C001", s), arg: JSON.stringify({ ...late, messages: [{ role: "user", content: "Hello", channel: "patient" }] }) } });
  await p.waitForSelector('[data-testid="station-overtime"]', { timeout: 8000 }).catch(() => die("the overtime line never showed"));
  for (let i = 0; i < 6 && !(await p.locator('[data-testid="station-skip"]').count()); i++) { await say(p, `Try ${i}`); await p.waitForFunction((n) => document.querySelectorAll(".aurora-patient .aurora-station-bubble.pt").length >= n, i + 1, { timeout: 8000 }); await p.waitForTimeout(150); }
  must(await p.locator('[data-testid="station-skip"]').count(), "the way out of a stuck step never showed");
  await p.waitForTimeout(500);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/clinic-late-and-stuck.png` });
  const low = [];
  for (const s of [".aurora-station-overtime", ".aurora-patient .aurora-station-skip-btn", ".aurora-patient .aurora-station-skip-note", ".aurora-patient .aurora-station-composer-input", ".aurora-patient .aurora-station-bubble.pt", ".aurora-patient .aurora-pane-turn", ".aurora-station-back", ".aurora-station-stakes", ".aurora-station-nm"]) {
    const r = await ratio(p, s); if (r === null || r < 4.5) low.push(`${s} ${r}`);
  }
  must(!low.length, `hard to read on the clinic: ${low.join(", ")}`);
  const m = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { composer: r(".aurora-patient .aurora-station-composer").bottom, words: r(".aurora-patient .aurora-station-thread").height, patient: r(".pt-pt").height, vh: innerHeight }; });
  must(m.composer <= m.vh && m.words >= 90 && m.patient >= 120, `late and stuck on a small laptop, everything must still fit: ${JSON.stringify(m)}`);
  await ctx.close();

  // And the lock note, with a procedure open, on the same small laptop.
  const two = await open({ viewport: { width: 1366, height: 650 } });
  await say(two.p, "May I have your name and NRIC?");
  await two.p.waitForSelector('[data-testid="patient-lock"]', { timeout: 10000 });
  await two.p.locator('.aurora-pchip:has-text("Check doctor")').click();
  await two.p.locator('.aurora-pchip:has-text("Hand hygiene")').click();
  await two.p.waitForSelector(".aurora-station-proc-go");
  await two.p.waitForTimeout(400);
  const note = await ratio(two.p, ".aurora-patient .aurora-station-locknote");
  must(note >= 4.5, `the lock note is hard to read: ${note}`);
  const pane = await two.p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { go: r(".aurora-station-proc-go").bottom, box: r(".aurora-station-proc-input").bottom, pane: r(".aurora-eyebot").bottom, chips: r(".aurora-protray-chips").height }; });
  must(pane.go <= pane.pane && pane.box <= pane.pane && pane.chips >= 30, `the technique box must fit inside the EyeBot panel: ${JSON.stringify(pane)}`);
  await two.ctx.close();
  ok("every line on the wall and the desk is readable, and a small laptop fits it all");
}

// 7. The briefing's card never lands on the patient it is introducing.
async function briefingClear() {
  const { ctx, p } = await open({ viewport: { width: 1366, height: 650 }, briefing: true });
  await p.locator(".sbrief-card").hover();
  await p.locator('[data-testid="briefing-next"]').click();
  await p.waitForTimeout(900);
  const over = await p.evaluate(() => { const c = document.querySelector(".sbrief-card").getBoundingClientRect(), f = document.querySelector(".pt-pt").getBoundingClientRect(); return Math.max(0, Math.min(c.right, f.right) - Math.max(c.left, f.left)) * Math.max(0, Math.min(c.bottom, f.bottom) - Math.max(c.top, f.top)); });
  must(over === 0, `the briefing covers the patient by ${Math.round(over)}px² on a small laptop`);
  await ctx.close();
  ok("the briefing introduces the patient without covering them");
}

// 8. A phone on its side, and a narrow window: patient, words and the box to type in, all there.
async function smallScreens() {
  for (const [name, viewport, extra] of [["phone 844 x 390", { width: 844, height: 390 }, { hasTouch: true, isMobile: true }], ["phone 932 x 430", { width: 932, height: 430 }, { hasTouch: true, isMobile: true }], ["window 820 x 1100", { width: 820, height: 1100 }, {}]]) {
    const { ctx, p } = await open({ viewport, extra, ticks: [] });
    await say(p, "Good morning");
    await posed(p, "speaking", `${name}: the patient must answer`);
    await p.locator(".aurora-patient .aurora-station-composer").scrollIntoViewIfNeeded();
    await p.waitForTimeout(600);
    const m = await p.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect(), c = r(".aurora-patient .aurora-station-composer"), hit = document.elementFromPoint(c.left + 20, c.top + c.height / 2);
      return { patient: [r(".pt-pt").width, r(".pt-pt").height].map(Math.round), words: Math.round(r(".aurora-patient .aurora-station-thread").height), typable: !!hit?.closest(".aurora-station-composer"), side: document.documentElement.scrollWidth - innerWidth };
    });
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/clinic-${viewport.width}.png` });
    must(m.patient[0] >= 120 && m.patient[1] >= 140, `${name}: the patient is too small or missing: ${m.patient}`);
    must(m.words >= 60 && m.typable, `${name}: the words and the box to type in must both be on screen: ${JSON.stringify(m)}`);
    must(m.side <= 2, `${name}: ${m.side}px of sideways scroll`);
    await ctx.close();
  }
  ok("phones on their side and narrow windows keep the patient, the words and the box to type in");
}

const CHECKS = { scenePaints, patientTalks, noticeIsNotSpeech, noFaceNoPanel, reducedMotion, readable, briefingClear, smallScreens };
// Two at a time: independent pages, drawn in software on a machine that also serves them.
const queue = Object.entries(CHECKS).filter(([name]) => !process.argv[3] || name === process.argv[3]).map(([, run]) => run);
must(queue.length, `no check is called ${process.argv[3]}`);
await Promise.all(Array.from({ length: 2 }, async () => { for (let c; (c = queue.shift());) await c(); })).catch((e) => die(e.message));
console.log("ALL CLINIC ASSERTIONS PASSED");
await b.close();
