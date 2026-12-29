/* Shared fixtures for the flashcards harnesses (the game-show stage, Flashcards lock
 * 2026-12-15): the 27-topic syllabus the lock says the harness keeps, a deck whose right
 * answer is always the first option, and the two steps every scenario repeats. */
import { J, progress } from "./_mocks.mjs";

const KEYS = [
  ["triage", "Triage", 2], ["glaucoma", "Glaucoma", 1], ["disorders_lens_cataract", "Disorders of the lens and cataract", 0],
  ["iop_nct", "IOP and non-contact tonometry", 3], ["distance_va", "Distance visual acuity", 1], ["hvf", "Humphrey visual field", 0],
  ["oct_macula", "OCT macula", 0], ["pupil_dilation", "Pupil dilation", 0], ["red_eye", "Red eye", 0], ["eye_drops", "Eye drops", 0],
  ["colour_vision", "Colour vision", 0], ["ocular_emergencies", "Ocular emergencies", 5], ["history_taking", "History taking", 5],
  ["anatomy_physiology", "Anatomy and physiology", 0], ["pharmacology", "Pharmacology", 0], ["near_vision", "Near vision", 0],
  ["pinhole", "Pinhole", 0], ["amsler_macula", "Amsler grid", 0], ["fall_risk", "Fall risk", 0], ["perioperative", "Perioperative care", 0],
  ["abbreviations", "Abbreviations", 0], ["systemic_disease", "Systemic disease", 0], ["neuro_strabismus", "Neuro-ophthalmology and strabismus", 0],
  ["professional_ethics", "Professional ethics", 0], ["microbiology_infection", "Microbiology and infection control", 0],
  ["disorders_uvea_retina", "Disorders of the uvea and retina", 0], ["disorders_cornea_conjunctiva", "Disorders of the cornea and conjunctiva", 0],
];
export const TOPICS = KEYS.map(([k, label, done]) => ({
  set_key: k, topic_key: k, label, difficulty: "mixed", total: 50, decks_completed: done, deck_count: 5,
}));

const LONG = "The non-contact tonometer gives three readings on the right eye that differ by more than 5 mmHg, the patient is squeezing and "
  + "keeps pulling back from the chin rest, and the clinic is running forty minutes late. What is the first thing you do before you record anything?";
const LONG_OPT = "Recheck the alignment and the patient's position, explain the puff again so that they stop squeezing, and repeat the measurement";

/** A memory forecast as GET /api/flashcards/forecast answers. The default student is on the
 *  default scheduler: every card is read from SM-2 columns, so the slipping count is a floor. */
export function forecast(over = {}) {
  const recall = [0.8621, 0.84, 0.82, 0.8, 0.78, 0.76, 0.73, 0.7149];
  return {
    reviewed: 142, estimated: 142, complete: true, recall_now: recall[0], slipping: 4,
    days: recall.map((r, day) => ({ day, recall: r, slipping: 4 + day * 4 })),
    topics: [{ topic_tag: "glaucoma", label: "Glaucoma", reviewed: 30, recall_now: 0.744, slipping: 3 }],
    next: [{ card_id: "n1", topic_tag: "glaucoma", label: "Glaucoma", front: "A question", recall_now: 0.61, slips_in_days: -3.2 }],
    ...over,
  };
}

/** n single-answer cards, the right answer always the first option. */
export function deck(n = 10, over = {}, { long = false } = {}) {
  return Array.from({ length: n }, (_, i) => ({
    card_id: `f${i + 1}`,
    stem: long ? LONG : `Question ${i + 1}: what is the normal range of intraocular pressure?`,
    options: long
      ? [LONG_OPT, "Record the highest reading and note that it may be unreliable for the doctor", "Apply topical anaesthetic and wait two minutes before the next attempt", "Ask the patient to blink hard, then hold both eyes wide open"]
      : ["10 to 21 mmHg", "0 to 9 mmHg", "22 to 30 mmHg", "31 to 40 mmHg"],
    correct: [0], qtype: "single", kind: "theory",
    explanation: "Normal intraocular pressure is 10 to 21 mmHg. Readings above it need a repeat and a look at the disc.",
    requires_explanation: false, topic_tag: "iop_nct", difficulty: "medium",
    repetitions: 0, easiness: 2.5, interval_days: 1, deck_level: 2, ...over,
  }));
}

/** Route the flashcards endpoints for one scenario and count what the page asks for. */
export async function installFlash(ctx, opts = {}) {
  const seen = { generate: [], complete: [], check: 0, paid: 0, other: [], forecast: 0 };
  const cards = opts.cards ?? deck(10);
  await ctx.addInitScript(() => {
    // Nothing on the stage is random at render time, and the marquee's dare is pinned too.
    Math.random = () => 0.42;
    try { localStorage.setItem("eyebot_flash_taunt", "3"); } catch {}
  });
  // My balance moves when, and only when, a save has paid: the HUD reads it from here.
  await ctx.route("**/api/progress", (r) => r.fulfill(J({
    ...progress, xp: progress.xp + seen.paid, coins_earned: progress.coins_earned + seen.paid, weak_topics: opts.weak ?? ["glaucoma"],
  })));
  // Endpoints this screen must never call (the lock: weak topics come from /api/progress).
  await ctx.route("**/api/study-suggestion*", (r) => { seen.other.push(r.request().url()); return r.fulfill(J({})); });
  await ctx.route("**/api/flashcards/topics", (r) => (opts.topicsFail ? r.fulfill(J({ detail: "down" }, 500)) : r.fulfill(J({ sets: opts.topics ?? TOPICS }))));
  // No forecast unless a scenario asks for one: a student who has reviewed nothing.
  await ctx.route("**/api/flashcards/forecast", (r) => {
    seen.forecast += 1;
    if (opts.forecast === "down") return r.fulfill(J({ detail: "The forecast isn't available right now." }, 503));
    return r.fulfill(J(opts.forecast ?? { reviewed: 0, estimated: 0, complete: true, recall_now: null, slipping: 0, days: [], topics: [], next: [] }));
  });
  // Cards due for review: none, unless the scenario is about them.
  await ctx.route("**/api/flashcards/due", (r) => (opts.dueFails ? r.fulfill(J({ detail: "down" }, 503)) : r.fulfill(J({ due: opts.due ?? 0 }))));
  await ctx.route("**/api/flashcards/generate*", (r) => {
    seen.generate.push(r.request().url());
    if (opts.generateFail?.()) return r.fulfill(J({ detail: "down" }, 500));
    return r.fulfill(J(typeof cards === "function" ? cards(r.request().url()) : cards));
  });
  await ctx.route("**/api/flashcards/check", (r) => { seen.check += 1; return r.fulfill(J({ score: 88, feedback: "Good: you tied the pressure to the disc.", mock_mode: true })); });
  await ctx.route("**/api/flashcards/complete", (r) => {
    const sent = r.request().postDataJSON();
    seen.complete.push(sent);
    if (opts.completeFail?.(seen.complete.length)) return r.fulfill(J({ detail: "down" }, 500));
    // What the server pays is its own business (it adds the streak and league bonuses), so
    // it is deliberately not what the page sent.
    seen.paid += typeof opts.pays === "function" ? opts.pays(seen.complete.length) : opts.pays ?? 111;
    // The server's own rule: a whole ladder deck with 6 of its 10 right, and the star stored.
    const right = sent.results.filter((x) => x.correct).length;
    const cleared = !!sent.level && sent.results.length >= 10 && right >= 6 && !opts.starFail;
    return r.fulfill(J({ xp: progress.xp + seen.paid, level: 3, cleared }));
  });
  return seen;
}

/** Open /flashcards and wait for the deck pick. */
export async function openRack(ctx, base, path = "/flashcards") {
  const page = await ctx.newPage();
  await page.goto(base + path, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-testid="flash-start"]', { timeout: 30000 });
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="flash-poster"]').length > 1, null, { timeout: 15000 }).catch(() => {});
  return page;
}

export const phase = (page) => page.getAttribute('[data-testid="flash-round"]', "data-phase");

/** Answer the card in play by pressing option `i`, skip the drum roll, wait for NEXT to go live. */
export async function answer(page, i) {
  await page.waitForSelector('[data-testid="flash-round"][data-phase="ask"]', { timeout: 10000 });
  await page.locator('[data-testid="flash-option"]').nth(i).click();
  await page.locator('[data-testid="flash-sign"]').click({ force: true }).catch(() => {}); // a tap skips the roll
  await page.waitForSelector('[data-testid="flash-advance"]:not([disabled])', { timeout: 10000 });
}
/** NEXT pulses once it is live, like START: forced for the same reason. */
export async function next(page) {
  await page.locator('[data-testid="flash-advance"]:not([disabled])').click({ force: true });
}
/** Play a whole deck: `plan` is one boolean a card (right or wrong). */
export async function play(page, plan) {
  for (const ok of plan) { await answer(page, ok ? 0 : 1); await next(page); }
}
export const num = async (page, testid) => Number((await page.textContent(`[data-testid="${testid}"]`)).replace(/[^0-9]/g, ""));

/** Press START. The key pulses for ever in full motion, so Playwright's "stable" wait can
 *  never pass on it: the press is forced, and the round appearing is the proof it landed. */
export async function start(page) {
  await page.locator('[data-testid="flash-start"]').click({ force: true });
  await page.waitForSelector('[data-testid="flash-round"]', { timeout: 15000 });
}
