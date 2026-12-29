/* The Tutor gate (docs/design-locks.md, "Tutor (/chat), Iris's classroom", locked 2026-12-15).
   The craft gate measures how the classroom is BUILT (type, contrast, targets, motion, fps);
   this one measures what it DOES. Every /api call is mocked: nothing here reaches a model.

     1. ONE PRIMARY KEY, AND IT CANNOT SEND TWICE. ASK is the only gold key, on screen before
        anything is typed. Pressed empty it sends nothing and takes the caret to the field.
        Two presses in one frame send one request, and so does a second question pressed
        while the first reply is still on its way (the question stays in the field).
     2. WHOSE TURN. After a reply that only asks back: the THINK FIRST ring, "Your turn!",
        the "Have a go…" placeholder and Iris's bubble naming the student. After a reply that
        answers: none of the four.
     3. A QUESTION PAYS ONCE, AND SHOWS IT. +5 in the HUD (from the server's total, re-read),
        coins in flight, a stroke on the tally, Iris in her groove pose, one sync post.
     4. NO CEREMONY OVER AN ANSWER. The first-question reward is not on screen while the reply
        is on its way, opens once it has ended, and a second question opens no second one.
     5. NEW CHAT ENDS A CONVERSATION EXACTLY ONCE. One /api/end-session however fast it is
        pressed; the conversation is filed as a note; the greeting comes back; leaving then
        posts nothing more. RESUME restores the whole thread, pays nothing, and logs again
        only if something was added.
     6. THE STATES THE BRIEF LISTS: a failed reply, a question handed over from another
        screen, the attachment limit, a reopened thread whose images were not saved, a long
        thread, a tally past five, reduced motion.
     7. ITS OWN PLACE. /chat asks for none of Home's room art, and every text and background
        pair on the board measures 4.5:1 or better.

   ⚠ AN EMPTY SWEEP READS GREEN, so every count below is asserted against an exact number.

   Run:  node frontend/tests/tutor_assert.mjs [base]
*/
import { chromium } from "playwright";
import { student, seededContext, J, progress } from "./_mocks.mjs";

const base = process.argv[2] ?? `http://127.0.0.1:${process.env.HARNESS_PORT ?? 3000}`;
let failed = 0;
const ok = (m) => console.log("PASS:", m);
const bad = (m) => { console.error("FAIL:", m); failed++; };
const check = (cond, m, detail = "") => (cond ? ok(m) : bad(`${m}${detail ? ` (${detail})` : ""}`));

const T = (id) => `[data-testid="${id}"]`;
const sse = (chunks) => ({
  status: 200, contentType: "text/event-stream",
  body: chunks.map((t) => `data: ${JSON.stringify({ text: t })}\n\n`).join("") + "data: [DONE]\n\n",
});
const NUDGE = ["💭 Good one. Before I tell you: ", "what do you think the eye pushes back with?"];
const ANSWER = ["💭 Exactly, the pressure inside the eye.\n\n", "Goldmann flattens a 3.06 mm circle of cornea. ", "Normal is 10 to 21 mmHg."];
const CUT = {
  status: 200, contentType: "text/event-stream",
  body: `data: ${JSON.stringify({ text: "💭 Let's think about what the" })}\n\ndata: ${JSON.stringify({ cut_off: true })}\n\ndata: [DONE]\n\n`,
};
const SESSIONS_KEY = `eyebot_tutor_sessions:${student.student_id}`;
const PNG_1x1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64");

/* What happened on the page, written down AS it happened. Iris's cheer lasts a second and the
   coins fly for less; a harness that polls for them afterwards passes on a fast machine and
   fails on a loaded one (this box took 3.6 s over one click while I wrote this). So the page
   records every line Iris says, every pose she takes, the most coins in the air at once,
   every reward that opened (it closes itself after four seconds), and whether one was ever
   on screen while a reply was on its way. */
const recorder = () => {
  const rec = (window.__tu = { lines: [], moods: [], coins: 0, rewards: [], rewardOpen: false, rewardOverReply: false });
  const q = (id) => document.querySelector(`[data-testid="${id}"]`);
  const note = () => {
    const iris = q("tutor-iris");
    if (!iris) return;
    const line = q("tutor-say")?.getAttribute("data-line") ?? "none";
    if (rec.lines.at(-1) !== line) rec.lines.push(line);
    const mood = iris.getAttribute("data-mood");
    if (rec.moods.at(-1) !== mood) rec.moods.push(mood);
    rec.coins = Math.max(rec.coins, document.querySelectorAll(".gm-fly img").length);
    const reward = q("reward-banner");
    if (!!reward !== rec.rewardOpen) {
      rec.rewardOpen = !!reward;
      if (reward) rec.rewards.push(reward.querySelector("h2")?.textContent ?? "");
    }
    if (reward && q("tutor-ask")?.getAttribute("aria-busy") === "true") rec.rewardOverReply = true;
  };
  new MutationObserver(note).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-line", "data-mood", "aria-busy"] });
};
const recorded = (p) => p.evaluate(() => window.__tu);
const rewardsOpened = (p, n) => p.waitForFunction((k) => window.__tu.rewards.length >= k, n, { timeout: 15000 }).catch(() => {});

/* What the server says to a student taken off the approved list (require_ai_access). */
const REMOVED = "Your account is no longer on the approved list, so EyeBot's AI features are switched off for you. If this is a mistake, contact your administrator.";

/* One authenticated boot on /chat. Routes are registered AFTER seededContext so they beat the
   shared fixture (last registered wins). `replies[n]` is what the nth question gets (an array
   of stream chunks, null for a failed request, or a whole response). With `hold`, a reply waits until the
   harness calls net.release(): "while the reply is on its way" is then a state the checks
   stand in for as long as they need, not a race against a timer. Progress is stateful, the
   way the server is: a sync adds to the total the next read returns. */
async function boot(b, { replies = [NUDGE, ANSWER], hold = false, viewport = { width: 1440, height: 900 }, extra = {}, init = null, initArg = null } = {}) {
  const ctx = await seededContext(b, base, student, viewport, extra);
  await ctx.addInitScript(recorder);
  if (init) await ctx.addInitScript(init, initArg);
  const gates = [];
  const net = { chat: [], end: [], sync: [], urls: [], hold, release() { net.hold = false; while (gates.length) gates.shift()(); } };
  const state = { progress: { ...progress } };
  await ctx.route("**/api/progress", (r) => r.fulfill(J(state.progress)));
  await ctx.route("**/api/gamification/sync", (r) => {
    const body = JSON.parse(r.request().postData() || "{}");
    net.sync.push(body);
    state.progress = { ...state.progress, xp: state.progress.xp + (body.xp_delta ?? 0), coins_earned: state.progress.coins_earned + (body.xp_delta ?? 0) };
    return r.fulfill(J({ ok: true }));
  });
  await ctx.route("**/api/end-session", (r) => {
    net.end.push(JSON.parse(r.request().postData() || "{}"));
    return r.fulfill(J({ ok: true }));
  });
  await ctx.route("**/api/chat", async (r) => {
    const n = net.chat.length;
    net.chat.push(JSON.parse(r.request().postData() || "{}"));
    if (net.hold) await new Promise((res) => gates.push(res));
    const reply = replies[Math.min(n, replies.length - 1)];
    if (reply === REMOVED) return r.fulfill(J({ detail: REMOVED }, 403));
    return reply ? r.fulfill(Array.isArray(reply) ? sse(reply) : reply) : r.fulfill(J({ error: "down" }, 500));
  });
  const p = await ctx.newPage();
  p.on("request", (q) => net.urls.push(q.url()));
  await p.goto(base + "/chat", { waitUntil: "domcontentloaded" });
  await p.waitForSelector(T("tutor-field"), { timeout: 30000 });
  return { ctx, p, net, state };
}

const count = (p, sel) => p.locator(sel).count();
const text = async (p, sel) => ((await p.locator(sel).first().textContent().catch(() => "")) ?? "").replace(/\s+/g, " ").trim();
const attr = (p, sel, name) => p.locator(sel).first().getAttribute(name).catch(() => null);
const lumens = (p) => text(p, T("hud-lumens"));
/* The armed ASK key bounces, so it is never "stable": press it where it is. */
const pressAsk = (p) => p.locator(T("tutor-ask")).click({ force: true });
async function ask(p, question) {
  await p.locator(T("tutor-field")).fill(question);
  await pressAsk(p);
}
/* The reply is written and the board has settled: ASK is no longer busy. */
const settled = (p, replies) => p.waitForFunction(
  (n) => document.querySelectorAll('[data-testid="tutor-reply"]').length === n
    && document.querySelector('[data-testid="tutor-ask"]')?.getAttribute("aria-busy") !== "true",
  replies, { timeout: 30000 });
/* Close the reward if it is still up (it may already have closed itself). */
const closeReward = async (p) => {
  const key = p.locator(T("reward-banner")).getByRole("button", { name: "Continue" });
  if (await key.count()) await key.click({ force: true, timeout: 3000 }).catch(() => {});
  await p.waitForFunction(() => !document.querySelector('[data-testid="reward-banner"]'), null, { timeout: 15000 });
};
const goldKeys = (p) => p.evaluate(() => {
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom <= innerHeight && r.top >= 0; };
  return {
    gold: [...document.querySelectorAll("main .gm-key--gold")].filter(seen).map((e) => e.textContent.trim()),
    pulse: [...document.querySelectorAll("main .gm-key--pulse")].filter(seen).map((e) => e.textContent.trim()),
  };
});

/* A saved conversation, the shape tutorSessions.ts stores. `paid` is what each question
   earned; a conversation saved before the redesign has none. */
function savedSession({ id, questions, paid, imageCount, answer = "The lens focuses light on the retina.", updatedAt = Date.now() - 3 * 60_000 }) {
  const messages = [];
  questions.forEach((q, i) => {
    messages.push({ type: "user", id: `u${i}`, text: q, ...(paid ? { paid } : {}), ...(i === 0 && imageCount ? { imageCount } : {}) });
    messages.push({ type: "ai", id: `a${i}`, text: answer });
  });
  return { id, startedAt: updatedAt - 60_000, updatedAt, topic: questions[0], preview: answer, messages };
}
const seedSessions = ([key, sessions]) => {
  if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(sessions));
};

const b = await chromium.launch();
try {
  // ── Arrival: the greeting board, before anything is typed. ──
  console.log("\n══ arrival ══");
  {
    const { ctx, p, net } = await boot(b);
    check((await recorded(p)).moods[0] === "wave", "Iris waves hello on arrival", JSON.stringify((await recorded(p)).moods));
    check(await count(p, T("tutor-landing")) === 1 && await count(p, T("tutor-lesson")) === 0, "/chat opens on the greeting, not a thread");
    check((await text(p, T("tutor-hello"))).includes("Test"), "the greeting names the student", await text(p, T("tutor-hello")));
    check(await count(p, T("tutor-starter")) === 5, "five starter cards are pinned to the board");
    check(await count(p, T("tutor-notes")) === 0, "with no saved conversation there is no notes block at all");
    check(await count(p, T("tutor-new")) === 0, "there is no NEW CHAT before a conversation");

    let keys = await goldKeys(p);
    check(keys.gold.length === 1 && keys.gold[0] === "Ask" && keys.pulse.length === 0,
      "ASK is the one gold key, on screen and at rest before anything is typed", JSON.stringify(keys));

    await p.locator(T("tutor-ask")).click();
    await p.waitForTimeout(300);
    check(net.chat.length === 0, "ASK pressed empty sends nothing");
    check(await p.evaluate(() => document.activeElement?.getAttribute("data-testid")) === "tutor-field", "ASK pressed empty puts the caret in the field");

    await p.locator(T("tutor-starter")).nth(2).click();
    check(await p.locator(T("tutor-field")).inputValue() === "How do I measure IOP?", "a starter card puts its question in the field", await p.locator(T("tutor-field")).inputValue());
    await p.waitForTimeout(300);
    check(net.chat.length === 0 && await count(p, T("tutor-landing")) === 1, "a starter never sends by itself");
    keys = await goldKeys(p);
    check(keys.gold.length === 1 && keys.pulse.length === 1 && keys.pulse[0] === "Ask", "with a question in the field ASK is the one key that hops", JSON.stringify(keys));

    await p.waitForSelector(`${T("tutor-iris")}[data-mood="idle"]`, { timeout: 10000 }).catch(() => {});
    check((await recorded(p)).moods.join(">") === "wave>idle", "Iris settles after her wave", JSON.stringify((await recorded(p)).moods));
    check(await p.locator(`${T("tutor-say")} .tu-say`).count() === 0, "Iris says nothing before a conversation");
    await ctx.close();
  }

  // ── The first question: it is sent once, it pays once, the reward waits, and it is my turn. ──
  console.log("\n══ a question, then a nudge ══");
  {
    const { ctx, p, net } = await boot(b, { hold: true });
    await p.waitForSelector(`${T("tutor-iris")}[data-mood="idle"]`, { timeout: 10000 });
    await p.locator(T("tutor-field")).fill("How do I measure IOP?");
    // Two presses inside one frame: the second must find the latch, not a stale flag.
    await p.evaluate(() => { const k = document.querySelector('[data-testid="tutor-ask"]'); k.click(); k.click(); });
    await p.waitForSelector(T("tutor-question"), { timeout: 10000 });

    // While the reply is on its way (the harness is holding it).
    check(await count(p, T("tutor-waiting")) === 1, "dots show while the reply is on its way");
    check(await text(p, T("tutor-pay")) === "+5 Lumens", "the note carries the +5 it earned", await text(p, T("tutor-pay")));
    check(await attr(p, T("tutor-tally"), "data-count") === "1", "the tally gains a stroke");
    check(await attr(p, T("tutor-ask"), "aria-busy") === "true", "ASK is busy while a reply is on its way");
    await p.waitForFunction(() => document.querySelector('[data-testid="tutor-say"]')?.getAttribute("data-line") === "think", null, { timeout: 10000 }).catch(() => {});
    check((await text(p, T("tutor-say"))).includes("EyeBot is thinking"), "while it waits Iris says, in words, that EyeBot is thinking", await text(p, T("tutor-say")));
    let rec = await recorded(p);
    check(rec.lines.join(">") === "none>good>think", "Iris says Good question! when the question lands, then waits", rec.lines.join(">"));
    check(rec.moods.join(">") === "wave>idle>groove>idle", "…and hops in her groove pose while she says it", rec.moods.join(">"));
    check(rec.coins >= 5, "coins leave the note for the HUD", `${rec.coins} coins in the air at once`);

    // A second question pressed now must not go out, and must not be lost.
    await p.locator(T("tutor-field")).fill("And what is normal?");
    await pressAsk(p);
    await p.locator(T("tutor-field")).press("Enter");
    await p.waitForTimeout(600);
    check(net.chat.length === 1, "two presses in one frame, then a second question mid-reply: one /api/chat request so far", `${net.chat.length} requests`);
    check(await p.locator(T("tutor-field")).inputValue() === "And what is normal?", "the question typed mid-reply stays in the field");
    check(await count(p, T("reward-banner")) === 0, "the first-question reward is not on screen while the reply is on its way");

    net.release();
    await settled(p, 1);
    await rewardsOpened(p, 1);
    rec = await recorded(p);
    check(rec.rewards.join("|") === "First Question", "the reward opens once the reply has ended", JSON.stringify(rec.rewards));
    check(rec.rewardOverReply === false, "…and was never on screen while the reply was being written");
    check(net.chat.length === 1, "still one /api/chat request once everything has settled", `${net.chat.length} requests`);
    await closeReward(p);

    check(net.chat[0]?.messages?.length === 1 && net.chat[0].messages[0].role === "user" && net.chat[0].messages[0].content === "How do I measure IOP?",
      "the request carries the question as the only turn", JSON.stringify(net.chat[0]).slice(0, 160));
    check(net.sync.length === 1 && net.sync[0].xp_delta === 5, "the +5 is synced once", JSON.stringify(net.sync));
    await p.waitForFunction(() => document.querySelector('[data-testid="hud-lumens"]')?.textContent?.includes("2,485"), null, { timeout: 6000 }).catch(() => {});
    check((await lumens(p)).includes("2,485"), "the HUD Lumens counter rises by 5", await lumens(p));

    // Whose turn: the reply only asked back.
    check(await count(p, T("tutor-think")) === 1 && (await text(p, T("tutor-think"))).startsWith("Think first"), "a reply that only asks back is circled under THINK FIRST", await text(p, T("tutor-think")));
    check(await count(p, T("tutor-turn")) === 1, "…with Your turn! under it");
    check(await attr(p, T("tutor-field"), "placeholder") === "Have a go…", "…the field invites an attempt", await attr(p, T("tutor-field"), "placeholder"));
    check(await attr(p, T("tutor-say"), "data-line") === "turn" && (await text(p, T("tutor-say"))) === "Your turn, Test!", "…and Iris names whose turn it is", await text(p, T("tutor-say")));
    check(await count(p, T("tutor-starter")) === 0, "no starter sits inside a thread");
    const keys = await goldKeys(p);
    check(keys.gold.length === 1 && keys.gold[0] === "Ask", "ASK is still the one gold key in a thread", JSON.stringify(keys));

    // The second question: an answer. No second reward, nothing says "your turn".
    await pressAsk(p);
    await settled(p, 2);
    check(net.chat.length === 2 && net.chat[1].messages.map((m) => m.role).join(",") === "user,assistant,user", "the second request carries the whole conversation", JSON.stringify(net.chat[1]?.messages?.map((m) => m.role)));
    check(net.chat[1].messages[1].content.startsWith("💭"), "…with the tutor's own words unchanged");
    await p.waitForTimeout(1200);
    check((await recorded(p)).rewards.length === 1, "a second question opens no second reward", JSON.stringify((await recorded(p)).rewards));
    check(await count(p, T("tutor-turn")) === 0, "after an answer there is no Your turn!");
    check(await count(p, `${T("tutor-reply")}:last-of-type ${T("tutor-think")}`) === 0 && await count(p, T("tutor-think")) === 1, "an answer is not circled (the earlier nudge still is)");
    check(await count(p, `${T("tutor-reply")}:last-of-type ${T("tutor-lead")}`) === 1, "the line it thinks aloud before answering is kept, uncircled");
    check(await attr(p, T("tutor-field"), "placeholder") === "Ask EyeBot anything…", "the field asks for the next question", await attr(p, T("tutor-field"), "placeholder"));
    check(await attr(p, T("tutor-say"), "data-line") === "more", "Iris no longer says it is my turn", await text(p, T("tutor-say")));
    check(net.sync.length === 2 && await attr(p, T("tutor-tally"), "data-count") === "2", "the second question pays and is tallied once", `${net.sync.length} syncs`);
    await p.waitForFunction(() => document.querySelector('[data-testid="hud-lumens"]')?.textContent?.includes("2,490"), null, { timeout: 6000 }).catch(() => {});
    check((await lumens(p)).includes("2,490"), "the HUD reads 2,490 after two questions", await lumens(p));

    // Keyboard order through the screen's own controls.
    const order = [];
    await p.locator(T("tutor-new")).focus();
    for (let i = 0; i < 5; i++) {
      order.push(await p.evaluate(() => document.activeElement?.getAttribute("data-testid")));
      await p.keyboard.press("Tab");
    }
    check(order.join(" > ") === "tutor-new > tutor-lesson > tutor-clip > tutor-field > tutor-ask", "Tab runs NEW CHAT, the lesson, attach, the field, ASK", order.join(" > "));

    // ── NEW CHAT ends it once, files it, and brings the greeting back. ──
    console.log("\n══ NEW CHAT, RESUME, leaving ══");
    await p.evaluate(() => { const k = document.querySelector('[data-testid="tutor-new"]'); k.click(); k.click(); });
    await p.waitForSelector(T("tutor-landing"), { timeout: 5000 });
    await p.waitForTimeout(400);
    check(net.end.length === 1, "NEW CHAT pressed twice posts one /api/end-session", `${net.end.length} posts`);
    check(net.end[0]?.messages?.length === 4 && net.end[0].topic === "How do I measure IOP?", "…carrying the whole conversation", JSON.stringify(net.end[0]).slice(0, 140));
    check(await count(p, T("tutor-note")) === 1 && (await text(p, T("tutor-note"))).includes("How do I measure IOP?"), "the conversation is filed as a note on the board", await text(p, T("tutor-note")));
    check(!(await text(p, T("tutor-note"))).includes("💭"), "the note's preview drops the nudge marker");
    check(await count(p, T("tutor-starter")) === 5 && await p.locator(`${T("tutor-say")} .tu-say`).count() === 0, "the greeting and its cards are back, and Iris is quiet");

    await p.locator(T("tutor-resume")).click();
    await p.waitForSelector(T("tutor-lesson"), { timeout: 5000 });
    check(await count(p, T("tutor-question")) === 2 && await count(p, T("tutor-reply")) === 2, "RESUME restores the whole thread");
    check(await count(p, T("tutor-pay")) === 2 && await attr(p, T("tutor-tally"), "data-count") === "2", "…with what each question earned");
    await p.waitForTimeout(500);
    check(net.sync.length === 2 && await count(p, ".gm-fly img") === 0, "reopening a conversation pays nothing and flies no coins");
    check(await count(p, `${T("tutor-question")}[data-fresh]`) === 0, "a reopened thread does not replay its entrances");

    // Leave by the tab rail: nothing was added, so nothing more is logged.
    await p.locator(`${T("game-nav")} a[href="/homepage"]`).first().click();
    await p.waitForSelector(T("home-root"), { timeout: 20000 });
    await p.waitForTimeout(400);
    check(net.end.length === 1, "leaving a reopened conversation with nothing added logs nothing more", `${net.end.length} posts`);

    // Back in, reopen it, add a question, leave: that is one more conversation's worth.
    await p.locator(`${T("game-nav")} a[href="/chat"]`).first().click();
    await p.waitForSelector(T("tutor-resume"), { timeout: 20000 });
    await p.locator(T("tutor-resume")).click();
    await p.waitForSelector(T("tutor-lesson"), { timeout: 5000 });
    await ask(p, "Why three readings?");
    await settled(p, 3);
    await p.waitForTimeout(1200);
    check((await recorded(p)).rewards.length === 1, "the first-question reward never opens a second time", JSON.stringify((await recorded(p)).rewards));
    await p.locator(`${T("game-nav")} a[href="/homepage"]`).first().click();
    await p.waitForSelector(T("home-root"), { timeout: 20000 });
    await p.waitForTimeout(400);
    check(net.end.length === 2 && net.end[1].messages.length === 6, "leaving after adding to it logs it once more", `${net.end.length} posts`);
    await ctx.close();
  }

  // ── Taken off the approved list: the reason, not "reload the page". ──
  console.log("\n══ a refused reply ══");
  {
    const { ctx, p } = await boot(b, { replies: [REMOVED] });
    await ask(p, "What is LogMAR?");
    await settled(p, 1);
    const said = await text(p, T("tutor-reply"));
    check(said.includes(REMOVED) && !/reload/i.test(said), "a refused reply says why on the board", said);
    await p.waitForFunction(() => document.querySelector('[data-testid="tutor-say"]')?.getAttribute("data-line") !== "good", null, { timeout: 10000 }).catch(() => {});
    check(await attr(p, T("tutor-say"), "data-line") === "none", "Iris says nothing about a refused reply", await attr(p, T("tutor-say"), "data-line"));
    await ctx.close();
  }

  // ── A failed reply. ──
  console.log("\n══ a failed reply ══");
  {
    const { ctx, p, net } = await boot(b, { replies: [null, ANSWER] });
    await ask(p, "What is LogMAR?");
    await settled(p, 1);
    check((await text(p, T("tutor-reply"))).includes("trouble reaching the service"), "a failed reply is written on the board", await text(p, T("tutor-reply")));
    check(await count(p, T("tutor-turn")) === 0 && await count(p, T("tutor-think")) === 0, "a failed reply is nobody's turn");
    // Her cheer for the question runs its second out first; after it she has nothing to add.
    await p.waitForFunction(() => document.querySelector('[data-testid="tutor-say"]')?.getAttribute("data-line") !== "good", null, { timeout: 10000 }).catch(() => {});
    check(await attr(p, T("tutor-say"), "data-line") === "none", "Iris says nothing about a failed reply", await attr(p, T("tutor-say"), "data-line"));
    await rewardsOpened(p, 1);
    await closeReward(p);
    await ask(p, "Try again: what is LogMAR?");
    await settled(p, 2);
    check(net.chat.length === 2 && (await text(p, `${T("tutor-reply")}:last-of-type`)).includes("Goldmann"), "the field keeps working after a failure");
    await ctx.close();
  }

  // ── A reply cut off half way. ──
  console.log("\n══ a reply cut off ══");
  {
    const { ctx, p, net } = await boot(b, { replies: [CUT, ANSWER] });
    await ask(p, "What is LogMAR?");
    await settled(p, 1);
    check((await text(p, T("tutor-reply"))).includes("cut off"), "half a reply says it is half a reply", await text(p, T("tutor-reply")));
    check(await count(p, T("tutor-think")) === 0 && await count(p, T("tutor-turn")) === 0, "…and is nobody's turn, though it opened like a nudge");
    check((await goldKeys(p)).pulse.length <= 1 && await count(p, T("tutor-again")) === 1, "it offers to try again, and Ask is still the only gold key");
    await rewardsOpened(p, 1);
    await closeReward(p);
    const paid = await lumens(p);
    await p.locator(T("tutor-again")).click();
    await p.waitForFunction(() => document.querySelector('[data-testid="tutor-reply"]')?.textContent?.includes("Goldmann"), null, { timeout: 10000 }).catch(() => {});
    check(net.chat.length === 2 && JSON.stringify(net.chat[1].messages) === JSON.stringify(net.chat[0].messages), "the same question is sent again, without the half reply", JSON.stringify(net.chat[1]));
    check(await count(p, T("tutor-reply")) === 1 && await count(p, T("tutor-question")) === 1, "the new reply takes the half one's place");
    check(await lumens(p) === paid, "asking again pays nothing twice", await lumens(p));
    check(await count(p, T("tutor-again")) === 0, "a whole reply has nothing to try again");
    check(await attr(p, T("tutor-lesson"), "aria-live") === "off" && (await text(p, T("tutor-spoken"))).includes("Normal is 10 to 21"), "a screen reader is given the finished reply, not the board as it is written", await text(p, T("tutor-spoken")));
    await ctx.close();
  }

  // ── A question handed over from another screen. ──
  console.log("\n══ a question from another screen ══");
  {
    const { ctx, p, net } = await boot(b, { init: () => { try { sessionStorage.setItem("eyebot_tutor_seed", "Schiotz tonometry"); } catch {} } });
    await p.waitForFunction(() => document.querySelector('[data-testid="tutor-field"]')?.value?.length > 0, null, { timeout: 5000 }).catch(() => {});
    const v = await p.locator(T("tutor-field")).inputValue();
    check(v.startsWith("Please explain this") && v.endsWith("Schiotz tonometry"), "the handed-over question arrives in the field", v);
    check(net.chat.length === 0 && (await goldKeys(p)).pulse.join() === "Ask", "…ready to send, not sent");
    await ctx.close();
  }

  // ── Attachments: the limit. ──
  console.log("\n══ attachments ══");
  {
    const { ctx, p } = await boot(b);
    const file = (name) => ({ name, mimeType: "image/png", buffer: PNG_1x1 });
    await p.locator(`${T("tutor-tray")} input[type="file"]`).setInputFiles([file("a.png"), file("b.png"), file("c.png"), file("d.png")]);
    await p.waitForFunction(() => document.querySelectorAll('[data-testid="tutor-shots"] img').length === 3, null, { timeout: 10000 }).catch(() => {});
    check(await count(p, `${T("tutor-shots")} img`) === 3, "three images attach and the fourth is refused", `${await count(p, `${T("tutor-shots")} img`)} attached`);
    check(/3/.test(await text(p, T("tutor-notice"))), "…and the student is told why", await text(p, T("tutor-notice")));
    check(await p.locator(T("tutor-clip")).isDisabled(), "the attach key is off at the limit");
    await p.locator(`${T("tutor-shots")} button`).first().click();
    check(await count(p, `${T("tutor-shots")} img`) === 2 && !(await p.locator(T("tutor-clip")).isDisabled()), "removing one frees a slot");
    check((await goldKeys(p)).pulse.join() === "Ask", "an image alone arms ASK");
    await ctx.close();
  }

  // ── A long conversation saved before the redesign, reopened. ──
  console.log("\n══ a long saved conversation ══");
  {
    const long = "The lens changes shape to focus. ".repeat(9).trim();
    const legacy = savedSession({ id: "sess-legacy", imageCount: 2, answer: long,
      questions: ["How does the lens focus?", "What is accommodation?", "What is presbyopia?", "Why do readers help?", "What is a cataract?", "How is it treated?"] });
    const { ctx, p, net } = await boot(b, { init: seedSessions, initArg: [SESSIONS_KEY, [legacy]] });
    check(await count(p, T("tutor-note")) === 1, "a saved conversation is a note on arrival");
    await p.locator(T("tutor-resume")).click();
    await p.waitForSelector(T("tutor-lesson"), { timeout: 5000 });
    await p.waitForTimeout(400);
    check(await count(p, T("tutor-question")) === 6 && await count(p, T("tutor-reply")) === 6, "all twelve messages are back on the board");
    check((await text(p, `${T("tutor-question")} .tu-sticky__gone`)) === "2 images attached — not saved", "a reopened note says its images were not saved", await text(p, `${T("tutor-question")} .tu-sticky__gone`));
    check(await count(p, T("tutor-pay")) === 0 && await count(p, ".tu-score__lum") === 0, "a conversation saved without earnings claims none");
    const tally = await p.evaluate(() => ({
      n: document.querySelector('[data-testid="tutor-tally"]')?.getAttribute("data-count"),
      full: document.querySelectorAll(".tu-tally__five[data-full]").length,
      strokes: document.querySelectorAll(".tu-tally b").length,
    }));
    check(tally.n === "6" && tally.full === 1 && tally.strokes === 5, "six questions tally as a struck five and one", JSON.stringify(tally));
    const view = await p.evaluate(() => {
      const box = document.querySelector('[data-testid="tutor-lesson"]');
      const last = [...document.querySelectorAll('[data-testid="tutor-reply"]')].pop();
      const b = box.getBoundingClientRect(), l = last.getBoundingClientRect();
      return { scrolls: box.scrollHeight > box.clientHeight + 40, atEnd: Math.abs(box.scrollHeight - box.clientHeight - box.scrollTop) <= 2, lastIn: l.bottom <= b.bottom + 1,
        page: document.documentElement.scrollHeight <= document.documentElement.clientHeight + 1 };
    });
    check(view.scrolls && view.atEnd && view.lastIn, "a long thread scrolls inside the board and opens at its newest message", JSON.stringify(view));
    check(view.page, "…and the page itself never scrolls");
    check(net.sync.length === 0 && net.chat.length === 0, "reopening it sends and pays nothing");
    await ctx.close();
  }

  // ── Reduced motion: every state still changes, nothing flies. ──
  console.log("\n══ reduced motion ══");
  {
    const { ctx, p, net } = await boot(b, { extra: { reducedMotion: "reduce" } });
    await ask(p, "How do I measure IOP?");
    await settled(p, 1);
    await rewardsOpened(p, 1);
    check((await recorded(p)).rewards.join("|") === "First Question", "the reward is still announced under reduced motion");
    await closeReward(p);
    check(await count(p, ".gm-fly img") === 0, "no coins fly under reduced motion");
    await p.waitForFunction(() => document.querySelector('[data-testid="hud-lumens"]')?.textContent?.includes("2,485"), null, { timeout: 6000 }).catch(() => {});
    check((await lumens(p)).includes("2,485") && await count(p, T("tutor-turn")) === 1, "the counter and the turn still change", await lumens(p));
    // Measured on the page's own clock: with motion the eraser takes 520 ms to cross.
    const cleared = await p.evaluate(async () => {
      document.querySelector('[data-testid="tutor-new"]').click();
      await new Promise((r) => setTimeout(r, 200));
      return !!document.querySelector('[data-testid="tutor-landing"]');
    });
    await p.waitForTimeout(300);
    check(cleared && net.end.length === 1, "NEW CHAT clears the board at once, and still logs it", `cleared=${cleared} posts=${net.end.length}`);
    await ctx.close();
  }

  // ── Its own place: none of Home's room art, and chalk that can be read. ──
  console.log("\n══ its own place ══");
  {
    const { ctx, p, net } = await boot(b);
    await p.waitForTimeout(800);
    const homeArt = net.urls.filter((u) => /\/brand\/home\/(lobby|chest)/.test(u));
    check(homeArt.length === 0, "/chat requests none of Home's room art", homeArt.join(" "));
    check(net.urls.some((u) => u.includes("/brand/iris.png") || u.includes("/brand/poses/")), "…and does load Iris (so the list above is not empty by accident)");
    const pairs = await p.evaluate(() => {
      const cv = document.createElement("canvas"); cv.width = cv.height = 1;
      const cx = cv.getContext("2d", { willReadFrequently: true });
      const rgb = (css) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = css; cx.fillRect(0, 0, 1, 1); return [...cx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const lum = ([r, g, bl]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl); };
      const ratio = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
      const probe = document.createElement("i");
      document.querySelector('[data-testid="tutor"]').appendChild(probe);
      const v = (expr) => { probe.style.color = expr; return rgb(getComputedStyle(probe).color); };
      // Chalk is measured against the LIGHTEST patch of slate, the worst case for light text.
      // The tray is the frame's own wood (its grain lines are darker, never lighter).
      const slateHi = v("var(--tu-slate-hi)"), wood = v("var(--tu-wood)");
      const out = {
        "reply chalk on slate": ratio(v("var(--tu-chalk)"), slateHi),
        "quiet chalk on slate": ratio(v("var(--tu-chalk-soft)"), slateHi),
        "label chalk on slate": ratio(v("var(--tu-chalk-blue)"), slateHi),
        "yellow chalk on slate": ratio(v("var(--tu-chalk-yellow)"), slateHi),
        "hint on the tray": ratio(v("var(--ct-lumen-50)"), wood),
        "notice on the tray": ratio(v("var(--ct-white)"), wood),
        "ink on a sticky note": ratio(v("var(--gm-ink)"), v("color-mix(in oklab, var(--ct-lumen-500) 30%, var(--ct-lumen-100))")),
        "ink on a starter card": ratio(v("var(--gm-ink)"), v("var(--ct-danger-50)")),
        "summary on a saved note": ratio(v("var(--ct-text-muted)"), v("var(--ct-paper-sunk)")),
        "age on a saved note": ratio(v("var(--ct-text-quiet)"), v("var(--ct-paper-sunk)")),
        "the name in Iris's bubble": ratio(v("var(--ct-brand-600)"), v("var(--ct-white)")),
        "the sign": ratio(v("var(--ct-white)"), v("var(--ct-brand-600)")),
      };
      probe.remove();
      return out;
    });
    const low = Object.entries(pairs).filter(([, r]) => !(r >= 4.5));
    check(Object.keys(pairs).length === 12 && low.length === 0, "twelve text and background pairs on the board measure 4.5:1 or better",
      Object.entries(pairs).map(([k, r]) => `${k} ${r.toFixed(2)}`).join("; "));
    console.log("      " + Object.entries(pairs).map(([k, r]) => `${k} ${r.toFixed(1)}`).join(" · "));
    await ctx.close();
  }
} finally {
  await b.close();
}

if (failed) { console.error(`\n${failed} TUTOR ASSERTION(S) FAILED`); process.exit(1); }
console.log("\nALL TUTOR ASSERTIONS PASSED");
