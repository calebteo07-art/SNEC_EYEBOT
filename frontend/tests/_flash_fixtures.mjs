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

/** tools/gamification/league.py's own sum: both multipliers, rounded once. */
export const VOLT = ["Volt", 1.1];
export const paidFor = (sent, league = VOLT[1], boost = 1) => Math.floor(sent * league * boost + 0.5);

/** Route the flashcards endpoints for one scenario and count what the page asks for. */
export async function installFlash(ctx, opts = {}) {
  const seen = { generate: [], complete: [], check: 0, paid: 0, other: [] };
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
    // What the server pays is its own business: it multiplies by the league and a chest boost,
    // once, and says so. So by default it is not what the page sent.
    const [league, boost] = [opts.league ?? VOLT, opts.boost ?? 1];
    const pay = { paid: opts.pays ?? paidFor(sent.xp_delta, league[1], boost), league: league[0], league_multiplier: league[1], boost };
    seen.paid += pay.paid;
    // The server's own rule: a whole ladder deck with 6 of its 10 right, and the star stored.
    const right = sent.results.filter((x) => x.correct).length;
    const cleared = !!sent.level && sent.results.length >= 10 && right >= 6 && !opts.starFail;
    return r.fulfill(J({ xp: progress.xp + seen.paid, level: 3, cleared, practice: pay.paid === 0, pay }));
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
