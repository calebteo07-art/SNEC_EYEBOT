/* "Select all that apply" — what LOOKS selected must be what is RECORDED.
 *
 * Branda (2026-08-03): "it can be difficult to tell which options have been selected. In
 * some cases, an option appears selected, but upon submission it is not recorded as
 * selected."
 *
 * The game-show stage (Flashcards lock 2026-12-15) keeps this gate: its answers are .fc-opt
 * keys, "picked" is aria-checked="true", and the lamp fills gold with a tick.
 *
 * Root cause was the CSS cascade — `:hover:not(:disabled)` (0,3,0) outranked `.is-picked`
 * (0,2,0) and both spoke the same violet-border language, so a hovered unpicked tile and
 * a hovered picked tile computed to the SAME border with no ring on either. On touch,
 * `:hover` sticks to the last-tapped element, so a deselected option kept reading as
 * selected. The cascade half is gated in flashcards_option_state_logic.mjs (a static
 * property of the stylesheet, and headless `:hover` emulation is too non-deterministic to
 * gate CI on — two runs of the same probe disagreed on whether hover had applied at all).
 *
 * What is gated HERE is the half a browser can answer honestly: selection is legible by a
 * signal hover cannot impersonate (the lamp chip), and the visible set matches the
 * recorded set after a pick/unpick with the pointer left resting on the deselected tile.
 *
 * Usage (server already warm — see /harness):
 *   node frontend/tests/flashcards_multiselect_assert.mjs http://127.0.0.1:3000
 */
import assert from "node:assert";
import { chromium } from "playwright";
import { seededContext, student } from "./_mocks.mjs";
import { TOPICS, answer, deck, installFlash, next, openRack, start } from "./_flash_fixtures.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
const b = await chromium.launch();

/* One multi-select card, shaped like the real /api/flashcards/generate payload. Registered
   AFTER the shared mocks so Playwright's last-wins route resolution picks this one. */
const MULTI_CARD = [{
  card_id: "m1",
  stem: "Select ALL factors that can make an NCT reading unreliable.",
  options: [
    "Wearing glasses during the test",
    "Poor positioning or alignment",
    "Blinking or poor cooperation",
    "Sitting still and looking straight ahead",
  ],
  correct: [0, 1, 2],
  qtype: "multi", kind: "practical",
  explanation: "Glasses, misalignment and blinking all corrupt an NCT reading.",
  requires_explanation: false, topic_tag: "iop_nct", difficulty: "medium",
  repetitions: 0, easiness: 2.5, interval_days: 1,
}];

/* Reduced motion collapses the entry rise so the options are settled when measured. It
   force-sets opacity/transform only; border, box-shadow and the lamp are untouched. */
const ctx = await seededContext(b, base, student, undefined, { reducedMotion: "reduce" });
await installFlash(ctx, { cards: MULTI_CARD });
const page = await openRack(ctx, base);
await start(page);
await page.waitForSelector('[data-testid="flash-multi"]', { timeout: 8000 });
await page.waitForFunction(
  () => document.querySelectorAll('[data-testid="flash-option"]').length === 4,
  null, { timeout: 8000 });

/* Transitions OFF for measurement. Headless Chromium throttles rAF on a page that isn't
   foregrounded, which freezes a transition mid-flight, so getComputedStyle reports the last
   PAINTED value rather than the current one. That once made the lamp lag a full interaction
   behind the state, and the harness reported the app broken when it was not. Only
   `transition` is killed, never `animation`. What is under test is the END state of the
   cascade, which transitions only delay. */
await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important; }" });

const opt = page.locator('[data-testid="flash-option"]');

const raw = () => page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="flash-option"]')].map((el) => {
    const lamp = getComputedStyle(el.querySelector(".fc-lamp"));
    return {
      aria: el.getAttribute("aria-checked") === "true",
      // The lamp is the read: hover styles the TILE and never the lamp, so a lamp-based
      // "looks picked" cannot be faked or erased by a stray hover state.
      lamp: `${lamp.backgroundImage}|${lamp.backgroundColor}|${el.querySelector(".fc-lamp svg") ? "tick" : (el.querySelector(".fc-lamp").textContent || "").trim()}`,
    };
  }));

/* `.fc-lamp` transitions (all .18s), so a bare read after a click samples the animation
   rather than the state. Anchor on the aria flip — a discrete event that proves React
   committed — and only then let the style settle. "Unchanged for 90ms" alone is not
   enough: before the change has started, it is also unchanged. */
async function settle(expected) {
  await page.waitForFunction((exp) => {
    const els = [...document.querySelectorAll('[data-testid="flash-option"]')];
    return els.every((el, i) => (el.getAttribute("aria-checked") === "true") === exp.includes(i));
  }, expected, { timeout: 5000 });
  let prev = JSON.stringify(await raw());
  for (let i = 0; i < 25; i++) {
    await page.waitForTimeout(90);
    const now = JSON.stringify(await raw());
    if (now === prev) return JSON.parse(now);
    prev = now;
  }
  throw new Error("option styling never settled");
}

let failures = 0;
async function check(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); }
  catch (e) { failures += 1; console.error(`  ✗ ${name}\n    ${e.message}`); }
}

console.log("flashcards_multiselect_assert:");

await page.mouse.move(4, 4);
/* Per-option, not one shared value: the lamp signature includes the letter (a/b/c/d), so
   every option differs from every other by construction. "Looks picked" means changed
   from ITS OWN resting state. */
const baseline = (await settle([])).map((o) => o.lamp);
const lookPicked = (r) => r.map((o, i) => (o.lamp !== baseline[i] ? i : -1)).filter((i) => i >= 0);

// 1. Selection needs a signal beyond the tile border. The complaint starts here: picked
//    changed border-color and added a ring, and left the lamp chip byte-identical to an
//    untouched option — so "which ones did I pick?" came down to spotting a hairline.
await check("a picked option is distinguishable by more than its border", async () => {
  await opt.nth(0).click();
  await page.mouse.move(4, 4);
  const r = await settle([0]);
  assert.notStrictEqual(r[0].lamp, baseline[0],
    `picked option a has the same lamp as when unpicked (${r[0].lamp}) — selection is `
    + "carried by border-color alone, which is what made it hard to see");
  assert.strictEqual(r[1].lamp, baseline[1], "an untouched option must not look picked");
});

// 2. THE REPORTED BUG, stated exactly. Pick b, unpick b, and leave the pointer resting on
//    b — the sticky-hover position on a touch device. What is visibly picked must be what
//    is recorded, or a student submits believing the difference was counted.
await check("what looks picked === what is recorded (pick a, pick b, unpick b)", async () => {
  await opt.nth(1).click();
  await settle([0, 1]);
  await opt.nth(1).click();
  const r = await settle([0]);
  const looks = lookPicked(r);
  const recorded = r.map((o, i) => (o.aria ? i : -1)).filter((i) => i >= 0);
  assert.deepStrictEqual(recorded, [0], `expected only option a recorded, saw ${JSON.stringify(recorded)}`);
  assert.deepStrictEqual(looks, recorded,
    `options ${JSON.stringify(looks)} LOOK selected but ${JSON.stringify(recorded)} are recorded`);
});

// 3. The lock submits exactly the visible set — closing the loop from pixels to grading.
//    correct is [0,1,2], so a lock on {a} alone must resolve WRONG; if the deselected b
//    were still counted the verdict would not change, but a stray extra pick would.
await check("locking submits exactly the visible selection", async () => {
  await opt.nth(2).click();
  await opt.nth(1).click();
  const r = await settle([0, 1, 2]);
  const looks = lookPicked(r);
  assert.deepStrictEqual(looks, [0, 1, 2], `expected a, b, c to look picked, saw ${JSON.stringify(looks)}`);
  await page.locator('[data-testid="flash-lock"]:not([disabled])').click({ force: true });
  await page.waitForSelector('[data-testid="flash-verdict"]', { timeout: 10000 });
  const verdict = await page.locator('[data-testid="flash-verdict"]').getAttribute("data-verdict");
  assert.strictEqual(verdict, "right",
    `selecting exactly the correct set {a,b,c} graded as "${verdict}"`);
});

await ctx.close();

/* 4. A verdict I can see. After a wrong pick-all my own wrong answer was the last row, and it
   sat under NEXT on a laptop and on a phone, so the one thing the miss had to teach was the
   one thing hidden. On the same rounds: the topic chip shrank to "N..." beside SELECT ALL, and
   the burst word was cut off by the top edge of the scrolling round. */
const PRESBYOPIA = {
  ...MULTI_CARD[0], card_id: "m2", topic_tag: "distance_visual_acuity",
  stem: "Select ALL findings consistent with simple presbyopia.",
  options: ["Reduced near vision that improves with a reading add", "Normal distance vision", "Onset around the 40s-50s", "Sudden painful loss of vision"],
  explanation: "Presbyopia gives reduced near vision corrected by a reading add, normal distance vision, and onset in the 40s-50s. Sudden painful vision loss is NOT presbyopia.",
};
for (const [vp, touch] of [[[1440, 900], false], [[1366, 768], false], [[820, 1180], true], [[390, 844], true], [[390, 664], true], [[360, 612], true], [[375, 553], true], [[844, 390], true], [[667, 375], true]]) {
  const size = vp.join("x");
  const c = await seededContext(b, base, student, { width: vp[0], height: vp[1] }, { reducedMotion: "reduce", ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  await installFlash(c, { cards: [...deck(2), PRESBYOPIA, ...deck(1, { card_id: "z1" }, { long: true })] });
  const p = await openRack(c, base);
  await start(p);
  await answer(p, 0);
  await next(p);
  await answer(p, 0);

  await check(`${size}: the burst word is whole`, async () => {
    const cut = await p.evaluate(() => {
      const el = document.querySelector('[data-testid="flash-burst"]');
      const r = el.getBoundingClientRect();
      for (let a = el.parentElement; a; a = a.parentElement) {
        if (getComputedStyle(a).overflowY === "visible") continue;
        const z = a.getBoundingClientRect();
        if (r.top < z.top - 0.5 || r.left < z.left - 0.5 || r.right > z.right + 0.5) return `${el.textContent} loses ${Math.round(z.top - r.top)} px to ${a.className}`;
      }
      return "";
    });
    assert.strictEqual(cut, "");
  });
  await next(p);
  await p.waitForSelector('[data-testid="flash-multi"]', { timeout: 8000 });
  if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}fc-${size}-ask.png` });

  // The answers the gold key stands in front of are counted, and the count goes once I scroll.
  const more = async (when) => {
    const seen = await p.evaluate(async () => {
      const settle = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const look = () => {
        const key = document.querySelector(".fc-foot .gm-key").getBoundingClientRect().top;
        const behind = [...document.querySelectorAll(".fc-opt__text")].filter((e) => e.getBoundingClientRect().bottom > key);
        const hidden = behind.length;
        const missed = behind.filter((e) => /you missed it/.test(e.textContent)).length;
        const tag = document.querySelector('[data-testid="flash-more"]');
        const t = tag?.getBoundingClientRect();
        const touches = !t ? 0 : [...document.querySelectorAll(".fc-opt__text, .fc-foot .gm-key__label")].flatMap((e) => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()].map((r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, ofKey: !!e.closest(".fc-foot") })); })
          .filter((r) => (r.ofKey || r.bottom <= key - 8) && r.left < t.right && r.right > t.left && r.top < t.bottom - 1 && r.bottom > t.top + 1).length;
        return { hidden, missed, says: tag?.textContent ?? "", touches };
      };
      await settle();
      const first = look();
      const boxes = [document.querySelector(".fc-round"), document.querySelector(".fc-answers")];
      const was = boxes.map((e) => e.scrollTop);
      for (const e of boxes) e.scrollTop = 9999;
      await settle();
      const end = look();
      boxes.forEach((e, i) => { e.scrollTop = was[i]; });
      await settle();
      return { first, end };
    });
    const { hidden, missed } = seen.first;
    assert.strictEqual(seen.first.says, !hidden ? "" : missed ? `${missed} missed, ${hidden} below` : `${hidden} more below`, when);
    // While I choose, the answers scroll behind the tag; the verdict comes to rest clear of it.
    if (when === "after the miss") assert.strictEqual(seen.first.touches, 0, `${when}: the count sits on a line of an answer`);
    assert.deepStrictEqual({ ...seen.end, touches: 0 }, { hidden: 0, missed: 0, says: "", touches: 0 }, `${when}, scrolled to the end`);
  };
  await check(`${size}: choices behind LOCK IN are counted`, () => more("asking"));

  // Whole, or enough of it to know which topic it is, or not there: never "N...".
  await check(`${size}: every topic's name is readable beside SELECT ALL`, async () => {
    const short = await p.evaluate((labels) => {
      const el = document.querySelector(".fc-tag--topic");
      const was = el.textContent;
      const out = labels.filter((l) => { el.textContent = l; return el.clientWidth && el.clientWidth < Math.min(el.scrollWidth, 120); });
      el.textContent = was;
      return out;
    }, TOPICS.map((t) => t.label));
    assert.deepStrictEqual(short, []);
  });

  for (const i of [0, 1, 3]) await p.locator('[data-testid="flash-option"]').nth(i).click();
  await p.locator('[data-testid="flash-lock"]:not([disabled])').click({ force: true });
  await p.waitForSelector('[data-testid="flash-advance"]:not([disabled])', { timeout: 10000 });
  await p.waitForTimeout(500);
  if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}fc-${size}-miss.png` });
  await check(`${size}: my own wrong answer is on screen, clear of NEXT`, async () => {
    const hidden = await p.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('.fc-opt[data-verdict="wrong"] .fc-opt__face, .fc-verdict')) {
        const r = el.getBoundingClientRect();
        // The row is there if its top, its middle and its bottom are what a finger would hit.
        for (const y of [r.top + 6, r.top + r.height / 2, r.bottom - 6]) {
          const hit = document.elementFromPoint(r.left + r.width / 2, y);
          if (!hit || !el.contains(hit)) out.push(`${el.className} at ${Math.round(y)}: ${hit?.className ?? "off screen"}`);
        }
      }
      return out;
    });
    assert.deepStrictEqual(hidden, []);
  });
  await check(`${size}: the board is whole at the top, and what I missed says so`, async () => {
    const seen = await p.evaluate(() => {
      const round = document.querySelector(".fc-round").getBoundingClientRect();
      const says = [...document.querySelectorAll('.fc-opt[data-verdict="right"][aria-checked="false"] .fc-opt__say')].map((e) => e.textContent);
      return { cut: Math.round(round.top - document.querySelector(".fc-pips").getBoundingClientRect().top), says };
    });
    assert.ok(seen.cut <= 0, `the bulbs lose ${seen.cut} px`);
    assert.deepStrictEqual(seen.says, ["Correct · you missed it"]);
  });
  await check(`${size}: answers behind NEXT are counted`, () => more("after the miss"));
  if (vp[0] <= 700 && vp[1] > 520) {
    await check(`${size}: nothing shows above, beside or under NEXT but its shelf`, async () => {
      const through = await p.evaluate(() => {
        const key = document.querySelector('[data-testid="flash-advance"]').getBoundingClientRect();
        const round = document.querySelector(".fc-round").getBoundingClientRect();
        const spots = [[key.left + 40, key.top - 5], [key.right - 40, key.top - 5], [round.left + 2, key.top + 30], [round.right - 2, key.top + 30], [key.left + 40, round.bottom - 3], [key.right - 40, round.bottom - 3]];
        return spots.map(([x, y]) => document.elementsFromPoint(x, y)).filter((els) => els.findIndex((e) => e.closest(".fc-opt")) !== -1 && els.findIndex((e) => e.closest(".fc-foot")) === -1).length;
      });
      assert.strictEqual(through, 0);
    });
  }
  await next(p);
  await check(`${size}: the next card starts from its top`, async () => {
    await p.waitForSelector('[data-testid="flash-round"][data-phase="ask"]', { timeout: 8000 });
    assert.strictEqual(await p.evaluate(() => document.querySelector(".fc-round").scrollTop), 0);
  });
  await c.close();
}
await b.close();

if (failures) {
  console.error(`\nflashcards_multiselect_assert: ${failures} assertion(s) FAILED`);
  process.exit(1);
}
console.log("\nflashcards_multiselect_assert: all assertions passed");
