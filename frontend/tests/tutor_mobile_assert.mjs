#!/usr/bin/env node
/* The Tutor on a phone (docs/design-locks.md, "Tutor, Iris's classroom", criterion 5).
   Coarse-pointer contexts on purpose: the phone tiers gate on `(pointer: coarse)`, and a
   default Playwright context is a fine pointer that would never render them.

     1. THE FOLD. At 390x844 the greeting, the starter cards, the first saved note with its
        RESUME key and the whole tray sit above the tab bar at first paint.
     2. IN A THREAD the tray and the newest message are on screen, and "Your turn!" with them.
     3. STARTERS OPEN THE BOARD ON EVERY DEVICE AND NEVER SIT INSIDE A THREAD. My 2026-07-17
        call took the shortcut questions off the phone thread, because five chips wrapped to
        four rows above the composer. This is that rule's regression test, widened: five cards
        on the greeting, none once a conversation has started, phone or laptop.
     4. NOTHING SCROLLS SIDEWAYS from 390px down to 320px, on the greeting or in a thread.
     5. ON ITS SIDE (844x390, 932x430, 740x360, 667x375): the HUD is one row, the field and ASK
        are on screen, and the lesson is at least 300px wide. 667px is narrower than the
        "narrow window" breakpoint, so it is here to prove the tier is chosen by pointer,
        orientation and height, never by width.
     6. EVERY TARGET is at least 44x44 on a coarse pointer, on the greeting and in a thread.
     7. THE LONGEST GREETING STILL LEAVES ROOM. The greeting is drawn at random from fourteen
        openers and sixteen second lines, so a fold check on whatever came up proves little:
        the longest opener with a ten-letter name pushed RESUME under the ledge on a tablet,
        a 768px laptop and a 360x800 phone while this harness passed. The two longest are
        pinned here at every size the board promises room for the first saved note.

   /api/chat is mocked: nothing here reaches a model.
   Run:  node frontend/tests/tutor_mobile_assert.mjs [base]
*/
import { chromium } from "playwright";
import { student, seededContext, J } from "./_mocks.mjs";
import { VIEWPORTS, DESKTOP } from "./_viewports.mjs";

const base = process.argv[2] ?? `http://127.0.0.1:${process.env.HARNESS_PORT ?? 3000}`;
let failed = 0;
const check = (cond, m, detail = "") => (cond ? console.log("PASS:", m) : (console.error(`FAIL: ${m}${detail ? ` (${detail})` : ""}`), failed++));
const T = (id) => `[data-testid="${id}"]`;

const NUDGE = "💭 Good one. Before I tell you: when you press on the cornea with the tonometer tip, what do you think the eye pushes back with?";
const SAVED = [{
  id: "s-1", startedAt: Date.now() - 4 * 60_000, updatedAt: Date.now() - 3 * 60_000,
  topic: "How do I measure IOP?",
  preview: "Goldmann applanation flattens a 3.06 mm circle of cornea. At that size the force on the dial, times ten, reads the pressure in mmHg.",
  messages: [
    { type: "user", id: "u0", text: "How do I measure IOP?", paid: 5 },
    { type: "ai", id: "a0", text: "Goldmann applanation flattens a 3.06 mm circle of cornea. At that size the force on the dial, times ten, reads the pressure in mmHg." },
  ],
}];

async function boot(b, width, height, { touch = true, saved = false, greet = null, name = null } = {}) {
  const who = name ? { ...student, full_name: name } : student;
  const ctx = await seededContext(b, base, who, { width, height }, touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {});
  // The screen picks its greeting with Math.random and never repeats the last one it stored:
  // a fixed draw and a stored "last" make the pick this exact opener and second line.
  if (greet) await ctx.addInitScript(({ r, last }) => { localStorage.setItem("eyebot_tutor_greet", JSON.stringify(last)); Math.random = () => r; }, greet);
  if (saved) await ctx.addInitScript((s) => { if (!localStorage.getItem("eyebot_tutor_sessions:S001")) localStorage.setItem("eyebot_tutor_sessions:S001", JSON.stringify(s)); }, SAVED);
  await ctx.route("**/api/end-session", (r) => r.fulfill(J({ ok: true })));
  await ctx.route("**/api/chat", (r) => r.fulfill({ status: 200, contentType: "text/event-stream", body: `data: ${JSON.stringify({ text: NUDGE })}\n\ndata: [DONE]\n\n` }));
  const p = await ctx.newPage();
  await p.goto(base + "/chat", { waitUntil: "domcontentloaded" });
  await p.waitForSelector(T("tutor-landing"), { timeout: 30000 });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(900);
  return { ctx, p };
}
/* Ask one question and wait for the board to come to rest on the reply. */
async function openThread(p) {
  await p.locator(T("tutor-field")).fill("How do I measure IOP?");
  // The armed key hops, so it is never "stable": press it where it is.
  await p.locator(T("tutor-ask")).click({ force: true });
  await p.waitForSelector(T("tutor-turn"), { timeout: 30000 });
  // The first question's reward opens over the board once the reply ends.
  const reward = p.locator(T("reward-banner"));
  await reward.waitFor({ timeout: 8000 }).catch(() => {});
  if (await reward.count()) await reward.getByRole("button", { name: "Continue" }).click({ force: true, timeout: 3000 }).catch(() => {});
  await p.waitForFunction(() => !document.querySelector('[data-testid="reward-banner"]'), null, { timeout: 15000 });
  await p.waitForTimeout(900);
}
const rects = (p, sels) => p.evaluate((sels) => Object.fromEntries(Object.entries(sels).map(([name, sel]) => {
  const all = [...document.querySelectorAll(sel)];
  const e = name.endsWith(":last") ? all.at(-1) : all[0];
  if (!e) return [name, null];
  const r = e.getBoundingClientRect();
  // The browser's own hit test at the middle: on screen, and nothing lying over it.
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return [name, { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height), hit: !!top && (top === e || e.contains(top)) }];
})), sels);
const sideways = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const small = (p) => p.evaluate(() => [...document.querySelectorAll("button, a[href], input, select, textarea, [role=tab], [tabindex]:not([tabindex='-1'])")]
  .filter((el) => el.getClientRects().length && !el.closest("[hidden],[inert],dialog:not([open])"))
  .map((el) => [el, el.getBoundingClientRect()])
  .filter(([, r]) => r.width > 0 && (r.width < 43.5 || r.height < 43.5))
  .map(([el, r]) => `${Math.round(r.width)}x${Math.round(r.height)} ${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 24)}"`));
const missing = (r) => Object.entries(r).filter(([, v]) => !v).map(([k]) => k);

const b = await chromium.launch();
try {
  console.log("\n══ 390x844 · the greeting, with one saved conversation ══");
  {
    const { ctx, p } = await boot(b, 390, 844, { saved: true });
    const r = await rects(p, {
      nav: T("game-nav"), hello: T("tutor-hello"), card: T("tutor-starter"), note: T("tutor-note"), resume: T("tutor-resume"),
      tray: T("tutor-tray"), clip: T("tutor-clip"), field: T("tutor-field"), ask: T("tutor-ask"),
    });
    const gone = missing(r);
    check(gone.length === 0, "the greeting, a card, the saved note, the tray and the tab bar render", gone.join(", "));
    if (!gone.length) {
      check(r.nav.bottom >= 842 && r.nav.top > 700, "the tab bar is pinned to the bottom", JSON.stringify(r.nav));
      check(r.hello.top >= 0 && r.hello.bottom <= r.tray.top && r.hello.hit, "the greeting is on the board at first paint", JSON.stringify(r.hello));
      check(r.card.left >= 0 && r.card.right <= 390 && r.card.bottom <= r.tray.top && r.card.hit, "the first starter card is whole and on the board", JSON.stringify(r.card));
      check(r.note.top >= r.card.bottom && r.note.bottom <= r.tray.top, "the first saved note is on the board, under the cards", `${r.note.top}–${r.note.bottom}, tray at ${r.tray.top}`);
      check(r.resume.bottom <= r.tray.top && r.resume.hit, "…with its RESUME key on screen and nothing over it", JSON.stringify(r.resume));
      check(r.tray.bottom <= r.nav.top, "the tray sits above the tab bar", `${r.tray.bottom} vs ${r.nav.top}`);
      check(r.field.hit && r.ask.hit && r.clip.hit && r.ask.bottom <= r.nav.top, "attach, the field and ASK are on screen and nothing covers them");
    }
    check(await p.locator(T("tutor-starter")).count() === 5, "five starter cards open the board");
    check(await sideways(p) === 0, "nothing scrolls sideways");
    const tiny = await small(p);
    check(tiny.length === 0, "every target on the greeting is at least 44x44", tiny.slice(0, 4).join("; "));

    console.log("\n══ 390x844 · in a thread ══");
    await openThread(p);
    const t = await rects(p, {
      nav: T("game-nav"), tray: T("tutor-tray"), field: T("tutor-field"), ask: T("tutor-ask"), wipe: T("tutor-new"),
      board: T("tutor-lesson"), "reply:last": T("tutor-reply"), turn: T("tutor-turn"),
    });
    const lost = missing(t);
    check(lost.length === 0, "the thread, NEW CHAT and the tray render", lost.join(", "));
    if (!lost.length) {
      check(t.tray.bottom <= t.nav.top && t.field.hit && t.ask.hit, "the tray is on screen above the tab bar");
      check(t["reply:last"].bottom <= t.tray.top && t["reply:last"].bottom > t.board.top, "the newest message is on screen", `${t["reply:last"].top}–${t["reply:last"].bottom}, board ${t.board.top}–${t.tray.top}`);
      check(t.turn.bottom <= t.tray.top && t.turn.top >= t.board.top, "…and so is Your turn! under it", JSON.stringify(t.turn));
      check(t.wipe.hit && t.wipe.right <= 390 && t.wipe.bottom <= t.board.top + 8, "NEW CHAT hangs on the wall, off the lesson", JSON.stringify(t.wipe));
    }
    check(await p.locator(T("tutor-starter")).count() === 0, "no starter sits inside the thread");
    check(await sideways(p) === 0, "nothing scrolls sideways in a thread");
    const tiny2 = await small(p);
    check(tiny2.length === 0, "every target in a thread is at least 44x44", tiny2.slice(0, 4).join("; "));
    await ctx.close();
  }

  const LONGEST = [
    ["Ready to learn something sneaky", { r: 0.36, last: { o: 0, s: 0 } }],   // opener 5, second line 6
    ["Here to outsmart yesterday's you", { r: 0.75, last: { o: 13, s: 0 } }], // opener 9, second line 12
  ];
  for (const [w, h, touch, label] of [[390, 844, true, "phone"], [360, 800, true, "small phone"], [820, 1180, true, "tablet"], [1366, 768, false, "laptop"], [1440, 900, false, "tall laptop"]]) {
    console.log(`\n══ ${w}x${h} · the longest greetings, ${label} ══`);
    for (const [opener, greet] of LONGEST) {
      const { ctx, p } = await boot(b, w, h, { touch, saved: true, greet, name: "Maximilian Tan" });
      const said = (await p.locator(T("tutor-hello")).textContent()) ?? "";
      const r = await rects(p, { hello: T("tutor-hello"), note: T("tutor-note"), resume: T("tutor-resume"), board: T("tutor-landing") });
      const gone = missing(r);
      check(said.startsWith(opener) && said.includes("Maximilian"), `the greeting is pinned to "${opener}, Maximilian"`, said);
      check(!gone.length && r.hello.top >= r.board.top - 1 && r.hello.hit, "…and it starts on the board", gone.join(", ") || JSON.stringify(r.hello));
      check(!gone.length && r.note.bottom <= r.board.bottom && r.resume.bottom <= r.board.bottom && r.resume.hit, "the first saved note and RESUME clear the ledge",
        gone.join(", ") || `note ends ${r.note.bottom}, RESUME ${r.resume.bottom}, the board ends ${r.board.bottom}`);
      await ctx.close();
    }
  }

  for (const w of [360, 320]) {
    console.log(`\n══ ${w}px wide ══`);
    const { ctx, p } = await boot(b, w, 720, { saved: true });
    check(await sideways(p) === 0, `the greeting does not scroll sideways at ${w}px`, `${await sideways(p)}px`);
    const r = await rects(p, { clip: T("tutor-clip"), field: T("tutor-field"), ask: T("tutor-ask"), nav: T("game-nav") });
    check(!missing(r).length && r.clip.left >= 0 && r.ask.right <= w && r.ask.hit && r.field.w >= 120, `attach, a usable field and ASK fit across ${w}px`, JSON.stringify({ clip: r.clip?.left, field: r.field?.w, ask: r.ask?.right }));
    const tiny = await small(p);
    check(tiny.length === 0, `every target is at least 44x44 at ${w}px`, tiny.slice(0, 4).join("; "));
    // 360px is most Android phones: the placeholder wrapped there and its second line was cut off.
    if (w === 360) {
      const ph = await p.locator(T("tutor-field")).evaluate((f) => {
        const cs = getComputedStyle(f), ps = getComputedStyle(f, "::placeholder");
        const c = document.createElement("canvas").getContext("2d");
        c.font = `${ps.fontWeight} ${ps.fontSize} ${ps.fontFamily}`;
        return { text: Math.ceil(c.measureText(f.placeholder).width), room: Math.floor(f.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)), typed: parseFloat(cs.fontSize) };
      });
      check(ph.text <= ph.room, "the field's placeholder fits on one line at 360px", `${ph.text}px of text in ${ph.room}px`);
      check(ph.typed >= 16, "…and what is typed is still 16px, so the phone does not zoom on focus", `${ph.typed}px`);
    }
    await openThread(p);
    check(await sideways(p) === 0, `a thread does not scroll sideways at ${w}px`, `${await sideways(p)}px`);
    const t = await rects(p, { wipe: T("tutor-new"), say: T("tutor-say"), ask: T("tutor-ask") });
    check(!!t.wipe && t.wipe.right <= w && t.wipe.hit, `NEW CHAT is on screen and nothing covers it at ${w}px`, JSON.stringify(t.wipe));
    check(!t.say || !t.wipe || t.say.right <= t.wipe.left, "Iris's bubble stops short of NEW CHAT", `${t.say?.right} vs ${t.wipe?.left}`);
    await ctx.close();
  }

  /* Three real phones on their side, plus the widest one in the shared matrix. */
  for (const [w, h] of [[844, 390], [932, 430], [740, 360], [667, 375]]) {
    console.log(`\n══ ${w}x${h} · on its side ══`);
    const { ctx, p } = await boot(b, w, h, { saved: true });
    const r = await rects(p, { nav: T("game-nav"), profile: T("hud-profile"), lumens: T("hud-lumens"), hello: T("tutor-hello"), field: T("tutor-field"), ask: T("tutor-ask"), clip: T("tutor-clip") });
    const gone = missing(r);
    check(gone.length === 0, "the rail, the HUD, the greeting and the tray render", gone.join(", "));
    if (!gone.length) {
      check(r.nav.left === 0 && r.nav.w <= 110, "the tabs are a slim rail down the left edge", JSON.stringify(r.nav));
      check(Math.abs(r.profile.top + r.profile.h / 2 - (r.lumens.top + r.lumens.h / 2)) <= 12, "the HUD is one row", `${r.profile.top} vs ${r.lumens.top}`);
      check(r.hello.hit && r.hello.top >= 0, "the greeting is on screen", JSON.stringify(r.hello));
      check(r.field.hit && r.ask.hit && r.clip.hit && r.ask.bottom <= h && r.ask.right <= w, "the field and ASK are on screen", `ASK ends at ${r.ask.bottom} of ${h}`);
    }
    check(await p.locator(T("tutor-starter")).count() === 5, "five starter cards open the board");
    check(await sideways(p) === 0, "the greeting does not scroll sideways");
    const tiny = await small(p);
    check(tiny.length === 0, "every target on the greeting is at least 44x44", tiny.slice(0, 4).join("; "));

    await openThread(p);
    const t = await rects(p, { board: T("tutor-lesson"), "reply:last": T("tutor-reply"), field: T("tutor-field"), ask: T("tutor-ask"), wipe: T("tutor-new"), profile: T("hud-profile"), lumens: T("hud-lumens") });
    const lost = missing(t);
    check(lost.length === 0, "the thread and NEW CHAT render", lost.join(", "));
    if (!lost.length) {
      check(t.board.w >= 300, "the lesson is at least 300px wide", `${t.board.w}px`);
      check(t.field.hit && t.ask.hit && t.ask.bottom <= h, "the field and ASK stay on screen in a thread");
      check(t["reply:last"].bottom <= t.field.top && t["reply:last"].bottom > t.board.top, "the newest message is on screen", `${t["reply:last"].top}–${t["reply:last"].bottom}`);
      check(t.wipe.hit && t.wipe.right <= w, "NEW CHAT is on screen and nothing covers it", JSON.stringify(t.wipe));
      check(Math.abs(t.profile.top + t.profile.h / 2 - (t.lumens.top + t.lumens.h / 2)) <= 12, "the HUD is still one row");
    }
    check(await p.locator(T("tutor-starter")).count() === 0, "no starter sits inside the thread");
    check(await sideways(p) === 0, "a thread does not scroll sideways");
    const tiny2 = await small(p);
    check(tiny2.length === 0, "every target in a thread is at least 44x44", tiny2.slice(0, 4).join("; "));
    await ctx.close();
  }

  /* The rest of the shared matrix, and the laptop: the starter rule holds on every device. */
  for (const v of [...VIEWPORTS.filter((v) => v.tag === "portrait-sm"), DESKTOP]) {
    console.log(`\n══ ${v.tag} ${v.width}x${v.height} · starters ══`);
    const { ctx, p } = await boot(b, v.width, v.height, { touch: v.touch });
    check(await p.locator(T("tutor-starter")).count() === 5, `${v.tag}: five starter cards open the board`);
    await openThread(p);
    check(await p.locator(T("tutor-starter")).count() === 0, `${v.tag}: no starter sits inside the thread`);
    await ctx.close();
  }
} catch (e) {
  console.error("FAIL: the harness itself threw:", e?.stack ?? e);
  failed++;
} finally {
  await b.close();
}

if (failed) { console.error(`\n${failed} TUTOR-MOBILE ASSERTION(S) FAILED`); process.exit(1); }
console.log("\nALL TUTOR-MOBILE ASSERTIONS PASSED");
