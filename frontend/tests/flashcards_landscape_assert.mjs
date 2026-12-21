/* Flashcards — everything on the stage can be reached, at every size and both ways up.
 *
 * This harness has always guarded the defect the mobile audit is structurally blind to: the
 * audit measures rects against the VIEWPORT and only sideways, so a clipping ancestor (a
 * stage with `overflow: hidden`, a grid row that cannot grow) makes content simply vanish
 * with no scrollbar and nothing poking past the right edge. On the old screen that was the
 * coverflow's stage on a phone held sideways, hence the file's name.
 *
 * The game-show stage (Flashcards lock 2026-12-15) never scrolls as a whole on a laptop, so
 * the same class of bug is the one I shipped to myself in the first build of it: below about
 * 900 px of height the gold NEXT key sat ON the last answer, and on a short phone the fourth
 * answer was off the bottom with no way to bring it back. So, at thirteen sizes:
 *
 *   1. the deck pick: START and the last poster on the wall can be brought on screen and
 *      pressed (nothing covers their centre);
 *   2. a question: every answer key can be pressed, and so can the gold key;
 *   3. a verdict: NEXT can be pressed, and the right answer can be read with NEXT not on it;
 *   4. the curtain call: all three keys can be pressed;
 *   5. with an ordinary question, on every size a student is likely to hold, 1 to 3 need no
 *      scrolling at all: the four answers and the gold key are simply there.
 *
 * It runs every state twice, once with ordinary text and once with the longest question and
 * options the bank can serve, because the second is what turns a layout that fits into one
 * that clips.
 *
 * Usage (server already warm, see /harness):
 *   node frontend/tests/flashcards_landscape_assert.mjs http://127.0.0.1:3000
 */
import { chromium } from "playwright";
import { student, seededContext } from "./_mocks.mjs";
import { VIEWPORTS, DESKTOP } from "./_viewports.mjs";
import { installFlash, openRack, start, deck, forecast } from "./_flash_fixtures.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
const ok = (m) => console.log("PASS:", m);
const fails = [];

/* `fits` marks the sizes where an ordinary question must need no scrolling. The two left out
   are an iPhone SE held upright (320x568, where the round is a scrolling column by design)
   and the lowest sideways phone the craft gate knows (740x360). `boardScrolls` marks a size
   whose verdict may scroll its explanation inside the board (the lock's "long questions and
   answers scroll inside the board"): a phone on its side under 380px tall has no more room.
   The round, the answers and the gold key must still fit there. `verdictScrolls` marks an
   upright phone: at a verdict its round is one column that scrolls under the sticky NEXT key
   (the lock's as-built layout), so only the board and the answers must not scroll there, and
   the reach checks above prove every answer can still be pressed. */
const SIZES = [
  ...VIEWPORTS.map((v) => ({ ...v, fits: true, verdictScrolls: /^portrait/.test(v.tag) })),
  { ...DESKTOP, fits: true },
  { tag: "landscape-667", width: 667, height: 375, touch: true, fits: true, boardScrolls: true },
  { tag: "landscape-740", width: 740, height: 360, touch: true, fits: false },
  { tag: "portrait-se", width: 320, height: 568, touch: true, fits: false },
  { tag: "tablet", width: 820, height: 1180, touch: true, fits: true },
  { tag: "tablet-landscape", width: 1180, height: 820, touch: true, fits: true },
  { tag: "laptop-720", width: 1280, height: 720, touch: false, fits: true },
  { tag: "laptop-650", width: 1366, height: 650, touch: false, fits: true },
  { tag: "laptop-narrow", width: 1024, height: 768, touch: false, fits: true },
];

/* Can a person press it? Bring it on screen the way a thumb would, then ask the browser what
   is on top at its centre. An element under the sticky gold key, under the tab bar, or clipped
   away by an ancestor fails here whatever its rect says. */
const reach = ({ sel, nth }) => {
  const list = [...document.querySelectorAll(sel)];
  const el = nth === "last" ? list.at(-1) : list[nth ?? 0];
  if (!el) return { sel, missing: true };
  el.scrollIntoView({ block: "center", inline: "nearest" });
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const top = document.elementFromPoint(x, y);
  const inView = r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1;
  return {
    sel, inView, hit: !!top && (top === el || el.contains(top)),
    by: top && !(top === el || el.contains(top)) ? (top.getAttribute("data-testid") || top.className || top.tagName).toString().slice(0, 40) : null,
    rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)],
  };
};
/* Does the state need scrolling? True when the answers' own scroller or the round has more
   content than box, or when the gold key's rect crosses an answer key's. */
const overflow = () => {
  // Only a scroller scrolls: a box with visible overflow (the round on a phone on its side) can
  // run past its edge for a frame of an entrance without a scrollbar ever appearing.
  const over = (s) => {
    const e = document.querySelector(s);
    return e && getComputedStyle(e).overflowY !== "visible" ? Math.max(0, e.scrollHeight - e.clientHeight) : 0;
  };
  const key = document.querySelector(".fc-foot .gm-key")?.getBoundingClientRect();
  const crossed = key ? [...document.querySelectorAll(".fc-opt")].filter((o) => {
    const r = o.getBoundingClientRect();
    return r.bottom > key.top + 1 && r.top < key.bottom - 1 && r.right > key.left + 1 && r.left < key.right - 1;
  }).length : 0;
  return { answers: over(".fc-answers"), round: over(".fc-round"), board: over(".fc-board__in"), crossed, sideways: document.documentElement.scrollWidth - innerWidth };
};

const b = await chromium.launch();
for (const v of SIZES) {
  for (const long of [false, true]) {
    const name = `${v.tag} ${v.width}x${v.height}${long ? " long text" : ""}`;
    /* Reduced motion: the layout is the same, and the drum roll and the pulsing keys stop
       being things this harness has to wait out. */
    const ctx = await seededContext(b, base, student, { width: v.width, height: v.height },
      { reducedMotion: "reduce", ...(v.touch ? { hasTouch: true, isMobile: true } : {}) });
    // Card 1 asks for several answers, so the gold LOCK IN key is on the stage with the answers.
    const cards = deck(10, {}, { long });
    cards[0] = { ...cards[0], qtype: "multi", correct: [0, 2] };
    await installFlash(ctx, { cards });
    const p = await openRack(ctx, base);
    const bad = [];
    const must = (r, what) => {
      if (r.missing) bad.push(`${what}: not on the page (${r.sel})`);
      else if (!r.inView) bad.push(`${what}: cannot be brought on screen, rect ${r.rect}`);
      else if (!r.hit) bad.push(`${what}: covered by ${r.by}`);
    };

    // 1. the deck pick
    must(await p.evaluate(reach, { sel: '[data-testid="flash-start"]' }), "START");
    must(await p.evaluate(reach, { sel: '[data-testid="flash-poster"]', nth: "last" }), "the last poster");
    // 1b. the same deck pick with a forecast: a full round has slipped, so the review mix is
    //     tonight's deck and the wall's first poster is the bill, at its longest wording.
    if (!long) {
      const fctx = await seededContext(b, base, student, { width: v.width, height: v.height },
        { reducedMotion: "reduce", ...(v.touch ? { hasTouch: true, isMobile: true } : {}) });
      await installFlash(fctx, { forecast: forecast({ slipping: 14, reviewed: 1299, estimated: 1299 }) });
      const fp = await openRack(fctx, base);
      await fp.waitForSelector('[data-testid="flash-forecast"]', { timeout: 10000 });
      must(await fp.evaluate(reach, { sel: '[data-testid="flash-start"]' }), "START beside the bill");
      must(await fp.evaluate(reach, { sel: '[data-testid="flash-poster"][data-key="mixed"]' }), "the forecast bill");
      must(await fp.evaluate(reach, { sel: '[data-testid="flash-poster"]', nth: "last" }), "the last poster under the bill");
      // The bill takes the wall's first row, so on a phone the weak spot starts under the fold.
      must(await fp.evaluate(reach, { sel: ".fc-poster__flag" }), "the weak-spot flag under the bill");
      const cut = await fp.evaluate(() => {
        const bill = document.querySelector(".fc-poster--bill").getBoundingClientRect();
        return [...document.querySelectorAll('.fc-poster--bill *, [data-testid="flash-tonight-rung"]')].filter((el) => {
          const r = el.getBoundingClientRect();
          const out = el.closest(".fc-poster--bill") && (r.right > bill.right + 1 || r.bottom > bill.bottom + 1 || r.left < bill.left - 1);
          return out || (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline");
        }).map((el) => String(el.className || el.tagName));
      });
      if (cut.length) bad.push(`deck pick with a forecast: cut off or outside the bill: ${cut.join(", ")}`);
      const over = await fp.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 1) bad.push(`deck pick with a forecast: the page is ${over}px wider than the screen`);
      await fctx.close();
    }
    const rackOver = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (rackOver > 1) bad.push(`deck pick: the page is ${rackOver}px wider than the screen`);

    // 2. a question that asks for several answers
    await start(p);
    await p.waitForSelector('[data-testid="flash-multi"]', { timeout: 10000 });
    await p.evaluate(() => document.querySelector(".fc-round")?.scrollTo(0, 0));
    const askFit = await p.evaluate(overflow);
    for (let i = 0; i < 4; i++) must(await p.evaluate(reach, { sel: ".fc-opt", nth: i }), `answer ${"ABCD"[i]}`);
    await p.locator(".fc-opt").nth(1).click();
    must(await p.evaluate(reach, { sel: '[data-testid="flash-lock"]' }), "LOCK IN");

    // 3. the verdict on a wrong lock: the pick and the right answers both stay full size
    await p.locator('[data-testid="flash-lock"]:not([disabled])').click({ force: true });
    await p.waitForSelector('[data-testid="flash-advance"]:not([disabled])', { timeout: 10000 });
    await p.evaluate(() => document.querySelector(".fc-round")?.scrollTo(0, 0));
    const verdictFit = await p.evaluate(overflow);
    must(await p.evaluate(reach, { sel: '[data-testid="flash-advance"]' }), "NEXT");
    must(await p.evaluate(reach, { sel: '.fc-opt[data-verdict="right"]' }), "the right answer");
    must(await p.evaluate(reach, { sel: '[data-testid="flash-why"]' }), "the explanation");

    if (v.fits && !long) {
      for (const [state, f] of [["question", askFit], ["verdict", verdictFit]]) {
        const boardOk = state === "verdict" && v.boardScrolls;
        const roundOk = state === "verdict" && v.verdictScrolls;
        if (f.answers > 1 || (f.round > 1 && !roundOk) || (f.board > 1 && !boardOk) || (f.crossed && !roundOk)) {
          bad.push(`${state}: an ordinary card does not fit without scrolling (answers +${f.answers}px, round +${f.round}px, board +${f.board}px, gold key over ${f.crossed} answer(s))`);
        }
      }
    }
    if (askFit.sideways > 1 || verdictFit.sideways > 1) bad.push(`round: the page is wider than the screen (${askFit.sideways}px / ${verdictFit.sideways}px)`);

    // 4. the curtain call (ordinary text only: it has no question text in it)
    if (!long) {
      for (let i = 1; i < 10; i++) {
        await p.locator('[data-testid="flash-advance"]:not([disabled])').click({ force: true });
        await p.waitForSelector('[data-testid="flash-round"][data-phase="ask"]', { timeout: 10000 });
        await p.locator(".fc-opt").first().click();
        await p.waitForSelector('[data-testid="flash-advance"]:not([disabled])', { timeout: 10000 });
      }
      await p.locator('[data-testid="flash-advance"]:not([disabled])').click({ force: true });
      await p.waitForSelector('[data-testid="flash-results"]', { timeout: 10000 });
      // The achievement banner is a modal over the call the first time a deck is cleared.
      const go = p.locator('[data-testid="reward-banner"] button');
      for (let i = 0; i < 3 && (await go.count()); i++) { await go.first().click({ force: true }); await p.waitForTimeout(250); }
      for (const id of ["flash-new-deck", "flash-drill", "flash-done", "flash-paid-total"]) {
        must(await p.evaluate(reach, { sel: `[data-testid="${id}"]` }), `curtain call: ${id}`);
      }
    }

    if (bad.length) fails.push(...bad.map((m) => `${name}: ${m}`));
    else ok(`${name}: deck pick, question, verdict${long ? "" : " and curtain call"} all within reach${v.fits && !long ? ", with nothing to scroll" : ""}`);
    await ctx.close();
  }
}
await b.close();

if (fails.length) {
  console.error("\n" + fails.map((f) => "FAIL: " + f).join("\n"));
  process.exit(1);
}
console.log("\nALL FLASHCARDS REACH ASSERTIONS PASSED");
