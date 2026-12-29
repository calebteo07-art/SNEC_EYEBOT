/* Flashcards, "the game-show stage" — the things that must happen ONCE, and the type that
 * must stay readable (docs/design-locks.md, Flashcards lock 2026-12-15, criteria 1 to 12).
 *
 * A game that pays is only fair if every press counts one time. Each of these has a way to
 * count twice that a person finds in the first week: two thumbs on two answers, a double tap
 * on NEXT, FINISH pressed while the save is in flight, START hammered on a slow connection,
 * "Save again" pressed twice. And the coin counter in the corner must never show money the
 * server has not paid. So, against the built app with every API mocked:
 *
 *   1. deck pick: tonight's deck is my weak spot until I press a poster; three presses of
 *      START fetch one deck;
 *   2. a round of ten: a card is scored by its first lock; what the board says a right answer
 *      pays is what it pays; the combo runs x1, x2, x3 and a miss resets it; the sign holds
 *      its numbers through the drum roll; a pause changes nothing; NEXT twice moves one card;
 *      FINISH twice saves once; the HUD does not move until the save has paid, and then it
 *      shows what the SERVER paid, not what the page sent;
 *   3. the drill plays the missed cards from a cold combo, fetches nothing and saves once;
 *   4. a failed save says so, pays nothing, and "Save again" pressed twice pays once;
 *   5. a cleared topic is a practice round that pays nothing, and lets me pick its rung;
 *   6. a card that asks for my reason takes it BEFORE the verdict and sends it for marking
 *      once, and an empty reason is not sent;
 *   7. the deck pick survives its two failures (topics down, deck down);
 *   8. cards handed over by the Tutor start at once and save without a rung;
 *  10. the memory forecast says no more than it knows: a recall that is "about", a week, and
 *      nothing at all from a failed read or with nothing reviewed. It says how many cards the
 *      recall is of; the only count of cards to review is the cards due, which picks tonight's deck;
 *   9. every piece of type on the stage, in every state, meets WCAG AA on what is behind it.
 *
 * The leave-forfeit rule has its own harness (flashcards_forfeit_assert.mjs), and whether
 * everything can be reached at every size has flashcards_landscape_assert.mjs.
 *
 * Usage (server already warm, see /harness):
 *   node frontend/tests/flashcards_stage_assert.mjs http://127.0.0.1:3000
 */
import assert from "node:assert";
import { chromium } from "playwright";
import { seededContext, student, progress } from "./_mocks.mjs";
import { installFlash, openRack, start, answer, next, play, deck, num, forecast } from "./_flash_fixtures.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
const b = await chromium.launch();

const OPT = '[data-testid="flash-option"]';
const t = (id) => `[data-testid="${id}"]`;
const text = async (page, id) => ((await page.textContent(t(id))) ?? "").trim();
/* The HUD's pill carries the figure twice: once to see and once for a screen reader. */
const hud = async (page) => Number((await page.textContent('[data-testid="hud-lumens"] span[aria-hidden="true"]')).replace(/[^0-9]/g, ""));
const hudIs = (page, want) => page.waitForFunction((w) =>
  Number((document.querySelector('[data-testid="hud-lumens"] span[aria-hidden="true"]')?.textContent ?? "").replace(/[^0-9]/g, "")) === w, want, { timeout: 10000 });
/* What the card paid: the figure itself, not the line under it that explains the sum. */
const paidOf = async (page) => Number((await page.textContent('[data-testid="flash-paid"] > span')).replace(/[^0-9]/g, ""));
const hudReady = (page) => page.waitForSelector('[data-testid="hud-lumens"][data-state="known"]', { timeout: 10000 });
/* Press a thing N times inside ONE task: the case a state flag cannot catch, because every
   press reads the flag before React has re-rendered. */
const hammer = (page, sel, n = 2) => page.evaluate(([s, k]) => {
  const el = document.querySelector(s);
  for (let i = 0; i < k; i++) el.click();
}, [sel, n]);
const live = (page) => page.waitForSelector(`${t("flash-advance")}:not([disabled])`, { timeout: 10000 });
const asking = (page) => page.waitForSelector(`${t("flash-round")}[data-phase="ask"]`, { timeout: 10000 });
/* The achievement banner is a modal over the curtain call the first time a deck is cleared. */
async function clearBanner(page) {
  const go = page.locator(`${t("reward-banner")} button`);
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(250);
    if (!(await go.count())) return;
    await go.first().click({ force: true });
  }
}
/* The one gold key of the curtain call. */
const goldKey = (page) => page.evaluate(() => [...document.querySelectorAll('.fc-foot .gm-key--gold')].map((k) => k.dataset.testid).join());
/* What a combo of n in a row multiplies by: the old screen's rule, kept to the number. */
const mult = (n) => (n >= 5 ? 3 : n >= 2 ? 2 : 1);

let failures = 0;
async function scenario(name, opts, fn, extra = {}) {
  /* Reduced motion unless a scenario is about the drum roll: it shortens the roll to a
     quarter second and stops the keys pulsing, and changes nothing that is counted. */
  const ctx = await seededContext(b, base, student, undefined, { reducedMotion: "reduce", ...extra });
  try {
    const seen = await installFlash(ctx, opts);
    await fn(ctx, seen);
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failures += 1;
    console.error(`  ✗ ${name}\n    ${String(e.message).split("\n").slice(0, 6).join("\n    ")}`);
  } finally {
    await ctx.close();
  }
}

console.log("flashcards_stage_assert:");

// ── 1 ────────────────────────────────────────────────────────────────────────────
await scenario("deck pick: tonight's deck is my weak spot, a poster changes it, START fetches one deck", {}, async (ctx, seen) => {
  const page = await openRack(ctx, base);
  assert.strictEqual(await page.getAttribute(t("flash-stage"), "data-curtain"), "closed", "the curtains are shut for the deck pick");
  assert.strictEqual(await page.getAttribute(t("flash-tonight"), "data-key"), "glaucoma", "tonight's deck is the weak topic I have not cleared");
  assert.match(await text(page, "flash-tonight-why"), /weak spot/i);
  const checked = page.locator(`${t("flash-poster")}[aria-checked="true"]`);
  assert.strictEqual(await checked.count(), 1, "exactly one poster is the chosen one");
  assert.strictEqual(await checked.getAttribute("data-key"), "glaucoma");
  assert.strictEqual(await page.locator(t("flash-poster")).count(), 28, "27 topics and the review mix are on the wall");

  await page.locator(`${t("flash-poster")}[data-key="triage"]`).click();
  assert.strictEqual(await page.getAttribute(t("flash-tonight"), "data-key"), "triage", "pressing a poster puts it up as tonight's deck");
  assert.strictEqual(await text(page, "flash-tonight-name"), "Triage");
  assert.match(await text(page, "flash-tonight-why"), /your pick/i);
  assert.strictEqual(await page.locator(`${t("flash-poster")}[aria-checked="true"]`).count(), 1);

  // The wall is one tab stop; the arrows walk it and choose as they go.
  await page.locator(`${t("flash-poster")}[aria-checked="true"]`).focus();
  await page.keyboard.press("ArrowRight");
  assert.strictEqual(await page.getAttribute(t("flash-tonight"), "data-key"), "glaucoma", "ArrowRight moves to the next poster and picks it");
  assert.strictEqual(await page.evaluate(() => document.activeElement?.getAttribute("data-key")), "glaucoma", "focus follows the pick");
  assert.strictEqual(await page.locator(`${t("flash-poster")}[tabindex="0"]`).count(), 1, "the wall is a single tab stop");

  await hammer(page, t("flash-start"), 3);
  await page.waitForSelector(t("flash-round"), { timeout: 15000 });
  await page.waitForTimeout(400);
  assert.strictEqual(seen.generate.length, 1, `three presses of START fetched ${seen.generate.length} decks`);
  assert.match(seen.generate[0], /set_key=glaucoma/, "START asks for the deck on the card");
  assert.doesNotMatch(seen.generate[0], /level=/, "a topic still being climbed is served its next rung by the server");
  assert.strictEqual(await page.getAttribute(t("flash-stage"), "data-curtain"), "open", "START pulls the curtains");
});

await scenario("cards due for review are tonight's deck, with their number, before every deck is cleared", { due: 12, cards: deck(2) }, async (ctx, seen) => {
  const page = await openRack(ctx, base);
  await page.waitForSelector(`${t("flash-tonight")}[data-key="mixed"]`, { timeout: 10000 });
  assert.match(await text(page, "flash-tonight-why"), /due today/i);
  assert.match(await text(page, "flash-tonight-rung"), /12 cards due.*weakest first/i);
  assert.match(await page.locator(`${t("flash-poster")}[data-key="mixed"]`).innerText(), /12 due/i, "the review poster carries the count too");
  await start(page);
  assert.doesNotMatch(seen.generate[0], /set_key/, "START asks for the review round");
});

await scenario("with the due count unread the page offers a deck as before and claims nothing about reviews", { dueFails: true }, async (ctx) => {
  const page = await openRack(ctx, base);
  assert.strictEqual(await page.getAttribute(t("flash-tonight"), "data-key"), "glaucoma");
  await page.locator(`${t("flash-poster")}[data-key="mixed"]`).click();
  assert.doesNotMatch(await text(page, "flash-tonight-rung"), /\d|nothing/i, "no number and no all-clear that was not read");
});

// ── 2 and 3 ──────────────────────────────────────────────────────────────────────
await scenario("a round of ten: every press counts once, the combo and the pay are honest, and the drill is a cold start", {}, async (ctx, seen) => {
  const page = await openRack(ctx, base);
  await hudReady(page);
  await hudIs(page, progress.coins_earned);
  const hud0 = await hud(page);
  await start(page);
  await asking(page);

  // Card 1: two thumbs. The first lock scores it; everything pressed after is ignored.
  const stake1 = await num(page, "flash-stake");
  assert.strictEqual(stake1, 6, "a medium card at x1 is staked at 6");
  await page.locator(OPT).nth(0).click();
  await page.evaluate((sel) => { const o = document.querySelectorAll(sel); o[1].click(); o[0].click(); o[2].click(); }, OPT);
  await page.keyboard.press("2");
  await live(page);
  assert.strictEqual(await page.getAttribute(t("flash-verdict"), "data-verdict"), "right", "the first lock (A) is what was scored");
  assert.strictEqual(await paidOf(page), stake1, "a right answer pays what the board said it would");
  assert.strictEqual(await num(page, "flash-pot"), stake1, "the pot holds one card's pay, not two");
  assert.strictEqual(await num(page, "flash-run"), 1);
  await page.evaluate((sel) => document.querySelectorAll(sel)[1].click(), OPT);
  await page.keyboard.press("3");
  assert.strictEqual(await num(page, "flash-pot"), stake1, "pressing an answer after the verdict changes nothing");
  assert.strictEqual(await page.locator(`${OPT}[data-verdict="right"]`).count(), 1);
  assert.strictEqual(await hud(page), hud0, "the HUD does not move for a card");

  // NEXT twice in one task is one card.
  await hammer(page, t("flash-advance"), 2);
  await asking(page);
  assert.match(await page.textContent(".fc-tag--count"), /Q 2\/10/, "two presses of NEXT moved one card");

  // Cards 2 to 10: right, WRONG, right x5, WRONG, right. The stake is read before each lock.
  const plan = [true, false, true, true, true, true, true, false, true];
  let pot = stake1, run = 1, paused = false;
  for (const [i, ok] of plan.entries()) {
    const n = i + 2;
    await asking(page);
    const stake = await num(page, "flash-stake");
    assert.strictEqual(stake, 6 * mult(run + 1), `card ${n}: the stake is the card at the multiplier a right answer would reach`);
    assert.strictEqual(await text(page, "flash-combo-x"), `×${mult(run)}`, `card ${n}: the sign shows x${mult(run)} for ${run} in a row`);

    if (n === 5 && !paused) {
      // A pause changes nothing: same card, same run, same pot, and a key pressed under it is not an answer.
      paused = true;
      await page.click(t("flash-pause"));
      await page.waitForSelector(t("flash-resume"), { timeout: 5000 });
      await page.keyboard.press("1");
      await page.click(t("flash-resume"));
      await page.waitForSelector(t("flash-resume"), { state: "detached", timeout: 5000 }).catch(() => {});
      assert.strictEqual(await page.getAttribute(t("flash-round"), "data-phase"), "ask", "a key pressed under the pause dialog must not answer the card");
      assert.match(await page.textContent(".fc-tag--count"), /Q 5\/10/);
      assert.strictEqual(await num(page, "flash-pot"), pot, "the pot is the same after a pause");
      assert.strictEqual(await num(page, "flash-run"), run, "the combo is the same after a pause");
    }

    await page.locator(OPT).nth(ok ? 0 : 1).click();
    await live(page);
    const paid = await paidOf(page);
    if (ok) { run += 1; assert.strictEqual(paid, stake, `card ${n}: paid ${paid}, the board said ${stake}`); }
    else { run = 0; assert.strictEqual(paid, 2, `card ${n}: a miss pays the 2 for the attempt`); }
    pot += paid;
    assert.strictEqual(await num(page, "flash-pot"), pot, `card ${n}: the pot is the sum of what was paid`);
    assert.strictEqual(await num(page, "flash-run"), run, `card ${n}: ${ok ? "the run grows by one" : "a miss resets the run"}`);
    assert.strictEqual(await text(page, "flash-combo-x"), `×${mult(run)}`);
    assert.strictEqual(await page.getAttribute(t("flash-stage"), "data-crowd"), ok ? "hop" : "duck", "the audience answers the verdict");
    if (n === 8) {
      assert.strictEqual(run, 5);
      assert.strictEqual(paid, 18, "the fifth in a row is paid at x3");
      assert.ok(await page.locator(t("flash-burst")).count(), "reaching x3 slams a word on the sign");
      assert.strictEqual(await hud(page), hud0, "the HUD has not moved eight cards in");
    }
    if (n < 10) await next(page);
  }
  assert.strictEqual(pot, 88);

  // FINISH twice in one task saves once.
  assert.match(await text(page, "flash-advance"), /finish/i, "the last card's key says Finish");
  await hammer(page, t("flash-advance"), 2);
  await page.waitForSelector(t("flash-results"), { timeout: 10000 });
  await page.waitForSelector(`${t("flash-results")}[data-payout="paid"]`, { timeout: 10000 });
  await clearBanner(page);
  await page.waitForTimeout(500);
  assert.strictEqual(seen.complete.length, 1, `FINISH twice saved ${seen.complete.length} times`);
  const body = seen.complete[0];
  assert.strictEqual(body.results.length, 10, "ten results, one a card");
  assert.ok(body.results.every((r) => r.topic_tag === "iop_nct" && typeof r.score === "number" && r.card_id), "each result carries its card, its topic and a score");
  assert.deepStrictEqual(body.results.map((r) => r.correct), [true, true, false, true, true, true, true, true, false, true], "the results are the round as it was played");
  assert.deepStrictEqual(body.results.map((r) => r.score), [6, 12, 2, 6, 12, 12, 12, 18, 2, 6], "each result's score is what that card paid");
  assert.ok(body.results.every((r) => !("interval_days" in r)), "the server plans each card from its own row, never from what the page sends");
  assert.strictEqual(body.xp_delta, 88 + 32, "what is sent is the pot plus the accuracy bonus for 8 of 10");
  assert.strictEqual(body.topic_key, "glaucoma");
  assert.strictEqual(body.level, 2, "the rung saved is the rung the server served");

  // The curtain call says what the SERVER paid, and only now does the HUD move.
  assert.match((await text(page, "flash-results-score")).replace(/\s/g, ""), /^8\/10/);
  assert.strictEqual(await num(page, "flash-paid-total"), 111, "the tally shows the server's figure, not the 120 the page sent");
  await hudIs(page, hud0 + 111);
  assert.match(await text(page, "flash-drill"), /drill the 2 you missed/i);
  assert.strictEqual(await page.getAttribute(t("flash-stage"), "data-view"), "results");
  assert.match(await text(page, "flash-star"), /glaucoma deck 2 of 5 cleared/i, "8 of 10 clears the deck");
  assert.strictEqual(await goldKey(page), "flash-new-deck", "after a cleared deck the main key is a new one");

  // 3. The drill: the two missed cards, a cold combo, an empty pot, no fetch, one more save.
  await page.locator(t("flash-drill")).click({ force: true });
  await asking(page);
  assert.match(await page.textContent(".fc-tag--count"), /Q 1\/2/, "the drill is the two cards I missed");
  assert.strictEqual(await num(page, "flash-pot"), 0, "the drill starts from an empty pot");
  assert.strictEqual(await num(page, "flash-run"), 0, "the combo does not carry into the drill");
  assert.strictEqual(await text(page, "flash-combo-x"), "×1");
  assert.strictEqual(seen.generate.length, 1, "the drill fetches no deck");
  for (let i = 0; i < 2; i++) { await answer(page, 0); if (i === 0) await next(page); }
  await hammer(page, t("flash-advance"), 2);
  await page.waitForSelector(`${t("flash-results")}[data-payout="paid"]`, { timeout: 10000 });
  await clearBanner(page);
  await page.waitForTimeout(400);
  assert.strictEqual(seen.complete.length, 2, "the drill saved once more, and once only");
  assert.strictEqual(seen.complete[1].results.length, 2);
  assert.strictEqual(seen.complete[1].level, undefined, "a drill is not a rung of the ladder");
  assert.strictEqual(await page.locator(t("flash-star")).count(), 0, "a drill earns no star");
  assert.strictEqual(await page.locator(t("flash-drill")).count(), 0, "nothing missed, nothing to drill");

  // NEW DECK goes back to the deck pick with the curtains shut, and the next START is a new fetch.
  await page.locator(t("flash-new-deck")).click({ force: true });
  await page.waitForSelector(t("flash-start"), { timeout: 10000 });
  assert.strictEqual(await page.getAttribute(t("flash-stage"), "data-curtain"), "closed");
  await start(page);
  await asking(page);
  assert.strictEqual(seen.generate.length, 2);
  assert.strictEqual(await num(page, "flash-pot"), 0, "a new deck starts from an empty pot");
  assert.strictEqual(await num(page, "flash-run"), 0);
  assert.deepStrictEqual(seen.other, [], "the screen called an endpoint the lock rules out");
});

// ── 2, below the pass mark ───────────────────────────────────────────────────────
await scenario("five out of ten clears nothing: no star, no cheer, paid all the same, and the main key drills the misses", {}, async (ctx, seen) => {
  const page = await openRack(ctx, base);
  assert.match(await text(page, "flash-tonight-meta"), /6 right clears it/i, "the deck pick says what clears a deck");
  await start(page);
  await play(page, [true, true, true, true, true, false, false, false, false, false]);
  await page.waitForSelector(`${t("flash-results")}[data-payout="paid"]`, { timeout: 10000 });
  await page.waitForTimeout(500);
  assert.strictEqual(await page.locator(t("reward-banner")).filter({ hasText: /first deck down/i }).count(), 0, "a deck I did not clear is not my first cleared deck");
  await clearBanner(page);
  assert.match(await text(page, "flash-not-cleared"), /not cleared yet/i);
  assert.strictEqual(await page.locator(t("flash-star")).count(), 0, "no star below the mark");
  assert.doesNotMatch(await text(page, "flash-results"), /\bof 5 cleared/i, "nothing on the call says cleared");
  assert.notStrictEqual(await page.getAttribute(t("flash-stage"), "data-crowd"), "hop", "the audience does not cheer");
  assert.strictEqual(await num(page, "flash-paid-total"), 111, "what I got right still pays");
  assert.strictEqual(await goldKey(page), "flash-drill", "the main key is the cards I missed");
  await page.locator(t("flash-drill")).click({ force: true });
  await asking(page);
  assert.match(await page.textContent(".fc-tag--count"), /Q 1\/5/, "the drill is the five I missed");
  await play(page, [true, true, true, true, true]);
  await page.waitForSelector(`${t("flash-results")}[data-payout="paid"]`, { timeout: 10000 });
  await clearBanner(page);
  assert.strictEqual(await page.locator(t("flash-star")).count(), 0, "five right out of the five I missed is not the deck");
  assert.strictEqual(seen.complete[1].level, undefined);
});

await scenario("a cleared deck whose star was not stored says so", { starFail: true }, async (ctx) => {
  const page = await openRack(ctx, base);
  await start(page);
  await play(page, Array(10).fill(true));
  await page.waitForSelector(`${t("flash-results")}[data-payout="paid"]`, { timeout: 10000 });
  await clearBanner(page);
  assert.strictEqual(await page.locator(t("flash-star")).count(), 0);
  assert.match(await text(page, "flash-star-failed"), /star did not save/i);
});

// ── 2, with the drum roll at full length ─────────────────────────────────────────
await scenario("the sign holds its numbers through the drum roll, so the pot cannot give the verdict away", { cards: deck(2) }, async (ctx) => {
  const page = await openRack(ctx, base);
  await start(page);
  await asking(page);
  await page.locator(OPT).nth(0).click();
  // No tap to skip: the roll runs its 0.9 s. Sample the sign while the phase is still "roll".
  const during = await page.evaluate(() => ({
    phase: document.querySelector('[data-testid="flash-round"]')?.getAttribute("data-phase"),
    pot: document.querySelector('[data-testid="flash-pot"]')?.textContent?.replace(/[^0-9]/g, ""),
    run: document.querySelector('[data-testid="flash-run"]')?.textContent?.replace(/[^0-9]/g, ""),
    verdict: !!document.querySelector('[data-testid="flash-verdict"]'),
  }));
  assert.strictEqual(during.phase, "roll", "a lock starts the drum roll");
  assert.deepStrictEqual([during.pot, during.run, during.verdict], ["0", "0", false], "pot, run and verdict are all still hidden during the roll");
  const t0 = Date.now();
  await page.waitForSelector(t("flash-verdict"), { timeout: 5000 });
  const took = Date.now() - t0;
  assert.ok(took >= 500 && took <= 2500, `the verdict landed ${took} ms after the lock; the roll is 0.9 s`);
  assert.strictEqual(await num(page, "flash-pot"), 6);
  // A second card, and this time a tap anywhere skips the roll.
  await live(page);
  await next(page);
  await asking(page);
  await page.locator(OPT).nth(0).click();
  await page.locator(t("flash-sign")).click({ force: true });
  const t1 = Date.now();
  await page.waitForSelector(t("flash-verdict"), { timeout: 5000 });
  assert.ok(Date.now() - t1 < 700, "a tap skips the drum roll");
}, { reducedMotion: "no-preference" });

// ── 4 ────────────────────────────────────────────────────────────────────────────
await scenario("a failed save says so and pays nothing; Save again twice pays once", { cards: deck(2), completeFail: (n) => n === 1 }, async (ctx, seen) => {
  const page = await openRack(ctx, base);
  await hudReady(page);
  await hudIs(page, progress.coins_earned);
  const hud0 = await hud(page);
  await start(page);
  await answer(page, 0); await next(page); await answer(page, 0); await next(page);
  await page.waitForSelector(`${t("flash-results")}[data-payout="failed"]`, { timeout: 10000 });
  await clearBanner(page);
  assert.ok(await page.locator(t("flash-save-failed")).count(), "a save that failed is said in words");
  assert.strictEqual(await goldKey(page), "flash-save-retry", "the main key saves the round, not one that walks away from it");
  assert.strictEqual(await num(page, "flash-paid-total"), 0, "nothing is shown as paid when the save failed");
  await page.waitForTimeout(600);
  assert.strictEqual(await hud(page), hud0, "the HUD does not move when the save failed");
  await hammer(page, t("flash-save-retry"), 2);
  await page.waitForSelector(`${t("flash-results")}[data-payout="paid"]`, { timeout: 10000 });
  await page.waitForTimeout(400);
  assert.strictEqual(seen.complete.length, 2, `one failed save and one good one, not ${seen.complete.length}`);
  assert.strictEqual(await page.locator(t("flash-save-retry")).count(), 0, "a round that is saved cannot be saved again");
  assert.strictEqual(await num(page, "flash-paid-total"), 111);
  await hudIs(page, hud0 + 111);
});

await scenario("a save the server pays nothing for shows nothing paid, whatever the page sent", { cards: deck(2), pays: 0 }, async (ctx, seen) => {
  const page = await openRack(ctx, base);
  await start(page);
  await answer(page, 0); await next(page); await answer(page, 0); await next(page);
  await page.waitForSelector(`${t("flash-results")}[data-payout="paid"]`, { timeout: 10000 });
  await clearBanner(page);
  assert.ok(seen.complete[0].xp_delta > 0, "the page did send a figure");
  assert.strictEqual(await num(page, "flash-paid-total"), 0, "the tally is what my balance moved by: nothing");
});

// ── 5 ────────────────────────────────────────────────────────────────────────────
await scenario("a cleared topic is a practice round: it says so before and after, pays nothing, and lets me pick its rung", { cards: deck(2), pays: 0 }, async (ctx, seen) => {
  const page = await openRack(ctx, base);
  await hudReady(page);
  await hudIs(page, progress.coins_earned);
  const hud0 = await hud(page);
  await page.locator(`${t("flash-poster")}[data-key="ocular_emergencies"]`).click();
  assert.match(await text(page, "flash-tonight-meta"), /practice round/i, "the deck pick says a cleared topic pays nothing");
  const rungs = page.locator(t("flash-rung"));
  assert.strictEqual(await rungs.count(), 5, "a cleared topic offers its five decks");
  assert.strictEqual(await page.locator(`${t("flash-rung")}[aria-checked="true"]`).textContent(), "5", "the top deck is offered first");
  await rungs.nth(1).click();
  await start(page);
  assert.match(seen.generate[0], /set_key=ocular_emergencies/);
  assert.match(seen.generate[0], /level=2/, "the rung I picked is the rung that is fetched");
  await answer(page, 0); await next(page); await answer(page, 0); await next(page);
  await page.waitForSelector(`${t("flash-results")}[data-payout="practice"]`, { timeout: 10000 });
  await clearBanner(page);
  assert.ok(await page.locator(t("flash-practice")).count(), "the curtain call says it was practice");
  assert.strictEqual(await num(page, "flash-paid-total"), 0);
  await page.waitForTimeout(600);
  assert.strictEqual(await hud(page), hud0, "a practice round does not move the HUD");
  assert.strictEqual(seen.complete.length, 1, "it is still saved, for the spaced repetition");
});

// ── 6 ────────────────────────────────────────────────────────────────────────────
await scenario("a card that asks for my reason takes it before the verdict, and sends it for marking once", {
  cards: deck(2, { requires_explanation: true }),
}, async (ctx, seen) => {
  const page = await openRack(ctx, base);
  await start(page);
  await asking(page);
  await page.locator(OPT).nth(0).click();
  await page.waitForSelector(t("flash-reason"), { timeout: 5000 });
  assert.strictEqual(await page.getAttribute(t("flash-round"), "data-phase"), "reason");
  assert.strictEqual(await page.locator(t("flash-verdict")).count(), 0, "no verdict before the reason is in");
  assert.strictEqual(await page.locator(t("flash-why")).count(), 0, "no model answer before the reason is in");
  assert.strictEqual(await page.locator(t("flash-advance")).count(), 0, "no way forward but Reveal");
  assert.strictEqual(await num(page, "flash-pot"), 0, "the pot does not move before the reveal");
  assert.strictEqual(await page.locator(`${OPT}[data-verdict]`).count(), 0, "the keys do not show right and wrong before the reveal");
  // Typing a digit in the box is typing, not answering.
  await page.locator(t("flash-reason")).fill("Pressure above 21 mmHg needs a repeat reading.");
  await page.locator(t("flash-reason")).press("2");
  await hammer(page, t("flash-reveal-model"), 2);
  await live(page);
  assert.strictEqual(await page.getAttribute(t("flash-verdict"), "data-verdict"), "right");
  await page.waitForSelector(t("flash-reason-note"), { timeout: 5000 });
  assert.match(await text(page, "flash-reason-note"), /tied the pressure/i, "the marker's note is shown on the card");
  assert.strictEqual(seen.check, 1, `the reason was sent ${seen.check} times`);
  assert.strictEqual(await num(page, "flash-pot"), 6, "the reason never changes what the card pays");
  await next(page);
  // Card 2: no reason written, so nothing is sent.
  await asking(page);
  await page.locator(OPT).nth(0).click();
  await page.waitForSelector(t("flash-reveal-model"), { timeout: 5000 });
  await page.locator(t("flash-reveal-model")).click({ force: true });
  await live(page);
  await page.waitForTimeout(400);
  assert.strictEqual(seen.check, 1, "an empty reason is not sent");
  assert.strictEqual(await page.locator(t("flash-reason-note")).count(), 0);
});

// ── 7 ────────────────────────────────────────────────────────────────────────────
await scenario("deck pick: with the topics down the review mix still plays", { topicsFail: true, cards: deck(2) }, async (ctx, seen) => {
  const page = await openRack(ctx, base);
  await page.waitForSelector(t("flash-topics-failed"), { timeout: 20000 });
  assert.strictEqual(await page.getAttribute(t("flash-tonight"), "data-key"), "mixed");
  await start(page);
  assert.doesNotMatch(seen.generate[0], /set_key=/, "the review mix is fetched without a topic");
});

/* The query client retries a failed read on its own, so the deck stays down until the note
   is on screen: one failed request is not a failed load. */
let deckDown = true;
await scenario("deck pick: a deck that fails to load says so and START works again", { cards: deck(2), generateFail: () => deckDown }, async (ctx, seen) => {
  const page = await openRack(ctx, base);
  await page.locator(t("flash-start")).click({ force: true });
  await page.waitForSelector(t("flash-note"), { timeout: 30000 });
  deckDown = false;
  const failedCalls = seen.generate.length;
  assert.match(await text(page, "flash-note"), /did not load/i);
  assert.strictEqual(await page.getAttribute(t("flash-stage"), "data-curtain"), "closed", "the curtains stay shut on a failed load");
  assert.ok(await page.locator(`${t("flash-start")}:not([disabled])`).count(), "START is live again after a failed load");
  await start(page);
  assert.strictEqual(seen.generate.length, failedCalls + 1, "the second START is one more fetch");
  assert.strictEqual(await page.locator(t("flash-note")).count(), 0);
});

// ── 8 ────────────────────────────────────────────────────────────────────────────
await scenario("cards handed over by the Tutor start at once and save without a rung", {}, async (ctx, seen) => {
  await ctx.addInitScript(() => sessionStorage.setItem("eyebot_session", JSON.stringify({
    cards: [{ front: "Normal IOP range?", back: "10 to 21 mmHg.", topic_tag: "iop_nct" }],
  })));
  const page = await ctx.newPage();
  await page.goto(base + "/flashcards", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(t("flash-round"), { timeout: 30000 });
  assert.strictEqual(seen.generate.length, 0, "hand-off cards are played as given");
  assert.strictEqual(await page.locator(OPT).count(), 0, "a hand-off card has no options");
  await page.locator(t("flash-reveal")).click({ force: true });
  await page.waitForSelector(`${t("flash-mark-got")}:not([disabled])`, { timeout: 8000 });
  assert.match(await text(page, "flash-why"), /10 to 21/);
  await hammer(page, t("flash-mark-got"), 2);
  await page.waitForSelector(`${t("flash-results")}[data-payout="paid"]`, { timeout: 10000 });
  await page.waitForTimeout(300);
  assert.strictEqual(seen.complete.length, 1);
  assert.strictEqual(seen.complete[0].results.length, 1, "Got it twice marked one card");
  assert.ok(!("topic_key" in seen.complete[0]) && !("level" in seen.complete[0]), "hand-off cards climb no ladder");
});

// ── 9 ────────────────────────────────────────────────────────────────────────────
/* Everything below runs in the PAGE. Colours are read by painting them: the stylesheet mixes
   in oklab and oklch, and Chrome reports those as oklab(), oklch() and color(srgb), which a
   hand-written rgb() parser reads as garbage. (An earlier harness in this repo did exactly
   that and measured near-black as near-white.) A canvas takes any CSS colour and hands back
   sRGB bytes. */
const PROBE = `
(() => {
  const cv = document.createElement("canvas"); cv.width = cv.height = 1;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  const cache = new Map();
  function parseColor(s) {
    if (!s || s === "none" || s === "transparent") return null;
    if (cache.has(s)) return cache.get(s);
    cx.clearRect(0, 0, 1, 1);
    cx.fillStyle = "rgba(0,0,0,0)"; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    const a = d[3] / 255;
    // Canvas stores premultiplied alpha; un-premultiply, and treat a clear pixel as no colour.
    const c = a === 0 ? null : { r: d[0], g: d[1], b: d[2], a };
    cache.set(s, c);
    return c;
  }
  const COLOR = /(?:rgba?|hsla?|oklab|oklch|lab|lch|color)\\((?:[^()]|\\([^()]*\\))*\\)|#[0-9a-fA-F]{3,8}/g;
  const gradientStops = (img) => (!img || img === "none" ? [] : (img.match(COLOR) || []).map(parseColor).filter(Boolean));
  /* WCAG 2.x relative luminance. Anchors if this is ever touched: white 1, black 0, and
     #767676 on white is the 4.5:1 line. */
  function relLum({ r, g, b }) {
    const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
  function contrast(a, b) { const l1 = relLum(a), l2 = relLum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
  /* What is behind an element: walk up to the first opaque layer. A gradient is taken at its
     WORST stop (it only ever interpolates between them). A photo is a pixel, not a colour, so
     it is reported as unmeasurable; so is reaching the stage root with nothing opaque, because
     what is then behind the type is the theatre, which is a sibling this walk cannot see. */
  function effectiveBg(el, root) {
    let acc = null;
    for (let n = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      const img = cs.backgroundImage;
      if (img && img !== "none") {
        if (/url\\(/.test(img)) return { indeterminate: "photo" };
        const stops = gradientStops(img);
        const opaque = stops.filter((s) => s.a >= 0.999);
        if (stops.length && opaque.length === stops.length) return { stops: opaque.map((s) => (acc ? over(acc, s) : s)) };
        if (stops.length) { const worst = stops[0]; acc = acc ? over(acc, worst) : worst; }
      }
      const bg = parseColor(cs.backgroundColor);
      if (bg) {
        if (bg.a >= 0.999) return { stops: [acc ? over(acc, bg) : bg] };
        acc = acc ? over(acc, bg) : bg;
      }
      if (n === root) return { indeterminate: "open stage" };
    }
    return { indeterminate: "open stage" };
  }
  /* WCAG AA: 3:1 for large type (24px, or 18.66px bold), else 4.5:1. */
  function required(cs) {
    const size = parseFloat(cs.fontSize), weight = parseInt(cs.fontWeight, 10) || 400;
    return size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5;
  }
  function visible(el) {
    for (let n = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.visibility === "hidden" || cs.display === "none" || parseFloat(cs.opacity) < 0.05) return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  }
  const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);

  window.__fcSelfTest = () => ({
    whiteOnBlack: contrast({ r: 255, g: 255, b: 255, a: 1 }, { r: 0, g: 0, b: 0, a: 1 }),
    greyOnWhite: contrast({ r: 118, g: 118, b: 118, a: 1 }, { r: 255, g: 255, b: 255, a: 1 }),
    srgbBlack: parseColor("color(srgb 0 0 0)"),
    oklabWhite: parseColor("oklab(1 0 0)"),
    mixed: parseColor("color-mix(in oklab, rgb(255, 0, 0), rgb(0, 0, 255))"),
  });
  window.__fcContrast = () => {
    const root = document.querySelector('[data-testid="flash-stage"]');
    if (!root) return { error: "no stage" };
    const bad = [], skipped = []; let measured = 0;
    for (const el of root.querySelectorAll("*")) {
      if (!ownText(el) || !visible(el) || el.closest("button:disabled")) continue;
      const cs = getComputedStyle(el);
      const fgRaw = parseColor(cs.color);
      if (!fgRaw) continue;
      const label = (el.getAttribute("data-testid") || String(el.className || "").trim().split(/\\s+/)[0] || el.tagName.toLowerCase());
      const text = (el.textContent || "").trim().slice(0, 36);
      const bgInfo = effectiveBg(el, root);
      if (bgInfo.indeterminate) { skipped.push({ label, text, why: bgInfo.indeterminate }); continue; }
      const need = required(cs);
      let worst = Infinity, worstBg = null;
      for (const s of bgInfo.stops) {
        const c = contrast(fgRaw.a >= 0.999 ? fgRaw : over(fgRaw, s), s);
        if (c < worst) { worst = c; worstBg = s; }
      }
      measured += 1;
      if (worst < need) bad.push({ label, text, ratio: Math.round(worst * 100) / 100, need, fg: cs.color,
        bg: "rgb(" + [worstBg.r, worstBg.g, worstBg.b].map(Math.round).join(", ") + ")", size: cs.fontSize, weight: cs.fontWeight });
    }
    return { bad, skipped, measured };
  };
})();
`;

// ── 10: the memory forecast ──────────────────────────────────────────────────────
const BILL = `${t("flash-poster")}[data-key="mixed"]`;
const stageText = (page) => page.evaluate(() => document.querySelector('[data-testid="flash-stage"]').innerText.replace(/\s+/g, " "));
await scenario("the forecast: the bill says a recall and a week, and the only count on it is the cards due", { forecast: forecast({ slipping: 14 }), due: 12, cards: deck(2) }, async (ctx, seen) => {
  const page = await openRack(ctx, base);
  await page.waitForSelector(t("flash-forecast"), { timeout: 10000 });
  const bill = (await page.locator(t("flash-forecast")).innerText()).replace(/\s+/g, " ");
  assert.match(bill, /about 86%/, "a chance of recall is always 'about'");
  assert.match(bill, /You'd recall about 86% of your 142 reviewed cards today\./);
  assert.strictEqual(await text(page, "flash-forecast-week"), "Left alone, about 71% in a week.");
  assert.match((await page.locator(`${BILL} .fc-poster__foot`).innerText()).trim(), /^12 due$/, "the foot carries the due count, as it does without a forecast");
  const all = await stageText(page);
  assert.doesNotMatch(all, /slipp|\b14\b/i, `the forecast's own count (14) is nowhere on the stage: ${all.match(/.{0,30}(slipp|\b14\b).{0,20}/i)?.[0]}`);
  assert.strictEqual(await page.getAttribute(BILL, "aria-label"),
    "Review mix. 12 cards due, weakest first. You'd recall about 86% of your 142 reviewed cards today. Left alone, about 71% in a week.",
    "a screen reader hears the count once, then the recall and the week");

  assert.strictEqual(await page.getAttribute(t("flash-tonight"), "data-key"), "mixed", "cards are due: the review mix is tonight's deck");
  assert.match(await text(page, "flash-tonight-why"), /^due today$/i);
  assert.strictEqual(await text(page, "flash-tonight-rung"), "12 cards due, weakest first");
  assert.strictEqual(await page.getAttribute(BILL, "aria-checked"), "true");
  const box = await page.locator(BILL).boundingBox();
  const wall = await page.locator(".fc-posters").boundingBox();
  assert.ok(box.height >= 44 && box.x >= wall.x && box.x + box.width <= wall.x + wall.width + 1, "the bill is a target inside the wall");
  assert.strictEqual(seen.forecast, 1, "one read of the forecast");
  assert.strictEqual(seen.generate.length, 0, "and nothing has fetched a deck");

  await start(page);
  assert.strictEqual(seen.generate.length, 1);
  assert.doesNotMatch(seen.generate[0], /set_key=/, "START plays the review mix, which serves the due cards first");
});

await scenario("the forecast: slipped cards the forecast counts pick nothing, and pressing the bill picks the review mix and fetches nothing", { forecast: forecast({ slipping: 99 }) }, async (ctx, seen) => {
  const page = await openRack(ctx, base);
  await page.waitForSelector(t("flash-forecast"), { timeout: 10000 });
  assert.strictEqual(await page.getAttribute(t("flash-tonight"), "data-key"), "glaucoma", "none due by date: my weak spot stands, whatever the forecast counts");
  await page.locator(BILL).click();
  assert.strictEqual(await page.getAttribute(t("flash-tonight"), "data-key"), "mixed");
  assert.match(await text(page, "flash-tonight-why"), /your pick/i);
  assert.strictEqual(await text(page, "flash-tonight-rung"), "Nothing due today: a mix of cards you have not answered yet");
  assert.strictEqual(await page.locator(`${t("flash-poster")}[aria-checked="true"]`).count(), 1);
  assert.strictEqual(seen.generate.length, 0, "a poster starts nothing, the bill included");
  // The wall is still one radio group walked by the arrows, the bill its first stop.
  await page.locator(BILL).focus();
  await page.keyboard.press("ArrowRight");
  assert.strictEqual(await page.getAttribute(t("flash-tonight"), "data-key"), "triage");
  await page.keyboard.press("ArrowLeft");
  assert.strictEqual(await page.evaluate(() => document.activeElement?.getAttribute("data-key")), "mixed");
});

await scenario("the forecast: a week that changes nothing is not said, and the due count not yet read is not guessed", { forecast: forecast({ days: [] }), dueFails: true }, async (ctx) => {
  const page = await openRack(ctx, base);
  await page.waitForSelector(t("flash-forecast"), { timeout: 10000 });
  assert.strictEqual(await page.locator(t("flash-forecast-week")).count(), 0);
  assert.match((await page.locator(`${BILL} .fc-poster__foot`).innerText()).trim(), /^due first$/);
  assert.strictEqual(await page.getAttribute(BILL, "aria-label"),
    "Review mix. Cards due for review come first. You'd recall about 86% of your 142 reviewed cards today.");
  assert.doesNotMatch(await stageText(page), /slipp|\d+ due|none due|nothing due/i, "no count is said that was not read");
});

for (const [why, opts] of [["a failed read", { forecast: "down" }], ["nothing reviewed yet", {}], ["a payload without the numbers", { forecast: { reviewed: 12 } }]]) {
  await scenario(`no forecast, no claim: ${why} leaves the plain review poster and tonight's deck as they were`, opts, async (ctx, seen) => {
    const page = await openRack(ctx, base);
    // The app's default is to ask a failed read again after one second: wait past it.
    await page.waitForTimeout(why === "a failed read" ? 2600 : 600);
    assert.strictEqual(seen.forecast, 1, "the forecast was asked for once, and not again after a failure");
    assert.strictEqual(await page.locator(t("flash-forecast")).count(), 0);
    assert.match((await page.locator(`${BILL} .fc-poster__foot`).innerText()).trim(), /^none due$/);
    assert.strictEqual(await page.getAttribute(BILL, "aria-label"), "Review mix. Nothing due today: a mix of cards you have not answered yet");
    assert.strictEqual(await page.getAttribute(t("flash-tonight"), "data-key"), "glaucoma");
    assert.doesNotMatch(await stageText(page), /slipp|recall|%/i, "nothing on the stage speaks of memory");
  });
}

await scenario("every piece of type on the stage meets WCAG AA on what is behind it, in every state", { forecast: forecast() }, async (ctx) => {
  await ctx.addInitScript(PROBE);
  const page = await openRack(ctx, base);
  await page.waitForSelector(t("flash-forecast"), { timeout: 10000 }); // the bill's type is measured too

  /* The colour maths is the whole gate: if it is wrong, everything below is wrong the same
     way and still goes green. It proves itself on published anchors first. */
  const self = await page.evaluate(() => window.__fcSelfTest());
  assert.ok(Math.abs(self.whiteOnBlack - 21) < 0.01, `white on black measured ${self.whiteOnBlack}, not 21`);
  assert.ok(Math.abs(self.greyOnWhite - 4.54) < 0.01, `#767676 on white measured ${self.greyOnWhite}, not 4.54`);
  assert.deepStrictEqual([self.srgbBlack.r, self.srgbBlack.g, self.srgbBlack.b], [0, 0, 0], "color(srgb 0 0 0) must read as black");
  assert.deepStrictEqual([self.oklabWhite.r, self.oklabWhite.g, self.oklabWhite.b], [255, 255, 255], "oklab(1 0 0) must read as white");
  assert.ok(self.mixed && self.mixed.r > 60 && self.mixed.b > 60, "a color-mix() must resolve to a real colour");

  const totals = [];
  const sweep = async (state, min) => {
    const r = await page.evaluate(() => window.__fcContrast());
    assert.ok(!r.error, `${state}: ${r.error}`);
    /* Type straight on the open stage cannot be measured, and the lock puts all of it on a
       plate, a card or a key: an element with nothing opaque behind it is itself the defect. */
    const open = r.skipped.filter((s) => s.why === "open stage");
    assert.deepStrictEqual(open, [], `${state}: type with no plate behind it: ${JSON.stringify(open)}`);
    assert.deepStrictEqual(r.bad, [], `${state}: below AA:\n      ${r.bad.map((x) => JSON.stringify(x)).join("\n      ")}`);
    assert.ok(r.measured >= min, `${state}: only ${r.measured} pieces of type were measured, expected at least ${min}: the sweep is not seeing the screen`);
    totals.push(`${state} ${r.measured}`);
  };

  await sweep("deck pick", 60);
  await start(page);
  await asking(page);
  await sweep("question", 12);
  await page.locator(OPT).nth(0).click();
  await live(page);
  await sweep("verdict, right", 14);
  await next(page);
  await asking(page);
  await page.locator(OPT).nth(1).click();
  await live(page);
  await sweep("verdict, wrong", 14);
  for (let i = 2; i < 10; i++) { await next(page); await answer(page, 0); }
  await next(page);
  await page.waitForSelector(`${t("flash-results")}[data-payout="paid"]`, { timeout: 10000 });
  await clearBanner(page);
  await sweep("curtain call", 10);
  console.log(`    type measured: ${totals.join(", ")}`);
});

await b.close();
if (failures) { console.error(`\nflashcards_stage_assert: ${failures} scenario(s) FAILED`); process.exit(1); }
console.log("\nflashcards_stage_assert: all scenarios passed");
