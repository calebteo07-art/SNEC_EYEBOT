/* The 3-minute guest game at /visit (docs/design-locks.md, "Hands on", 2026-12-31).

   Played as a guest plays it, on the built app: all three patients through to the stamp, with
   the wrong thing picked up, nothing touched, the network hanging, no sign-in, a keyboard only
   and every size of screen the booth has. Every call is mocked, so nothing here spends anything.

   Usage: node tests/visit_assert.mjs [baseUrl] [one check's name] */
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { J, seededContext, student } from "./_mocks.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:3000", only = process.argv[3];
const must = (cond, m) => { if (!cond) throw new Error(m); };
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const b = await chromium.launch();
const LAPTOP = { width: 1366, height: 650 };

/** A guest at a screen. `reply` is the live patient: a line, "hang", or a status that fails. */
async function guest({ viewport = LAPTOP, signedIn = true, reply = 503, still = true, clock = false, touch = false } = {}) {
  const ctx = await seededContext(b, base, student, viewport, { ...(still ? { reducedMotion: "reduce" } : {}), ...(touch ? { isMobile: true, hasTouch: true } : {}) });
  const sent = [], errs = [];
  await ctx.route("**/api/**", (r) => { if (r.request().method() !== "GET") sent.push(r.request().url()); return r.fallback(); });
  if (!signedIn) {
    await ctx.clearCookies();
    await ctx.addInitScript(() => localStorage.removeItem("eyebot_user_v1"));
    await ctx.route("**/api/auth/me", (r) => r.fulfill(J({}, 401)));
  }
  await ctx.route("**/api/cases/*/chat", async (r) => {
    sent.push(r.request().url());
    if (reply === "hang") return; // never answers
    await r.fulfill(typeof reply === "string"
      ? { status: 200, contentType: "text/event-stream", body: `data: ${JSON.stringify({ text: reply.slice(0, 9) })}\n\ndata: ${JSON.stringify({ text: reply.slice(9) })}\n\ndata: [DONE]\n\n` }
      : J({ detail: "down" }, reply));
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  if (clock) await p.clock.install();
  await p.goto(`${base}/visit`, { waitUntil: "domcontentloaded" });
  await p.locator(".visit-file").first().waitFor({ timeout: 25000 });
  return { ctx, p, sent, errs };
}
const call = async (p, name) => { await p.locator(".visit-file", { hasText: name }).click(); await p.locator(".visit-desk").waitFor(); };
const tool = (p, id) => p.locator(`.visit-tool[data-tool="${id}"]`);
const cue = (p, text, why) => p.locator(".visit-cue", { hasText: text }).waitFor({ timeout: 8000 }).catch(() => { throw new Error(why ?? `the card never said "${text}"`); });
const says = (p, text, why) => p.locator(".visit-bubble", { hasText: text }).waitFor({ timeout: 9000 }).catch(() => { throw new Error(why ?? `the patient never said "${text}"`); });
/** For what follows a moment after the screen changes, like where the keyboard is. */
const soon = (p, css, why) => p.locator(css).first().waitFor({ timeout: 4000 }).catch(() => { throw new Error(why); });
const say = async (p, words) => {
  await tool(p, "talk").click();
  if (words) { await p.locator(".visit-say input").fill(words); await p.keyboard.press("Enter"); } else await p.locator(".visit-borrow").click();
};

const PLAYS = {
  Nigel: [["rub", "dots"], ["record", "18 April 2010"], ["talk", "I'll put them on", "hi! do u wear specs"], ["plates", "not sure"], ["record", "Thanks!"]],
  "Mdm Ong": [["record", "22 April 1976"], ["talk", "just a puff of air?", "dont worry, very fast only"], ["rub", "I'm ready"], ["talk", "they're off"], ["machine", "That was it?"]],
  "Mdm Chua": [["record", "12 June 1960"], ["talk", "no allergies"], ["rub", "My daughter"], ["talk", "looking up", "Look up at the ceiling please"], ["drops", "so quick"]],
};
/** Play one patient through. `seen` runs once the answer to each step is on screen. */
async function play(p, name, seen = async () => {}) {
  await call(p, name);
  for (const [i, [id, answer, words]] of PLAYS[name].entries()) {
    await cue(p, `Step ${i + 1} of 5`);
    if (id === "talk") await say(p, words); else await tool(p, id).click();
    await says(p, answer);
    await seen(i);
  }
  await p.locator(".visit-stamp").waitFor({ timeout: 9000 });
}

/** Words cut off, controls off screen, one thing over another. */
const layout = (p) => p.evaluate(() => {
  const out = [], name = (e) => `${[...e.classList].pop()} "${e.textContent.trim().slice(0, 18)}"`;
  const all = [...document.querySelectorAll(".visit-pill, .visit-ring, .visit-bubble:not([data-empty]), .visit-cue, .visit-tool, .visit-say, .visit-end__foot, .visit-file--done, .visit-files .visit-file, .visit-staff, .visit-start h1")];
  const box = new Map(all.map((e) => [e, e.getBoundingClientRect()]));
  for (const [e, r] of box) {
    const scrolls = e.closest(".visit-start, .visit-end");
    if (r.left < -1 || r.right > innerWidth + 1 || (!scrolls && (r.top < -1 || r.bottom > innerHeight + 1))) out.push(`off screen: ${name(e)}`);
    if (e.scrollWidth > e.clientWidth + 4) out.push(`cut off: ${name(e)}`);
  }
  for (const [e, r] of box) for (const [f, s] of box) {
    if (e === f || e.contains(f) || f.contains(e) || !(e.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
    if ([e, f].some((x) => x.matches(".visit-end__foot")) && innerHeight < 480) continue; // it is stuck there on purpose
    if (Math.min(r.right, s.right) - Math.max(r.left, s.left) > 3 && Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 3) out.push(`${name(e)} is under ${name(f)}`);
  }
  const least = matchMedia("(pointer: coarse)").matches ? 44 : 24;
  const small = [...document.querySelectorAll(".visit button, .visit-say input")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < least || r.height < least); });
  return [...out, ...small.map((e) => `too small to tap: ${name(e)}`)];
});
const clean = async (p, where) => { const bad = await layout(p); must(!bad.length, `${where}: ${bad.join("; ")}`); };

const CHECKS = {
  /* Nobody signed in and no answer from the server: the whole game still works. */
  async "every patient can be seen with nothing behind the page"() {
    await Promise.all(Object.keys(PLAYS).map(async (name) => {
      const { ctx, p, errs, sent } = await guest({ signedIn: false });
      await p.locator(".visit-staff", { hasText: "Not signed in" }).waitFor({ timeout: 9000 });
      const glasses = () => p.locator(".pt-glasses").getAttribute("data-on").catch(() => null);
      await play(p, name, async (i) => {
        if (name === "Nigel") must(await glasses() === String(i >= 2), `Nigel's glasses are wrong after step ${i + 1}`);
        if (name === "Mdm Ong") must(await glasses() === String(i < 3), `Mdm Ong's glasses are wrong after step ${i + 1}`);
        if (name === "Mdm Chua" && i === 3) await p.locator(".pt-pt[data-up]").waitFor({ timeout: 2000 });
      });
      must(await p.locator(".visit-end li .visit-tick").count() === 5, `${name}: not five ticks`);
      must(/All 5 right/.test(await p.locator(".visit-end__foot").innerText()), `${name}: a clean run is not called one`);
      must(/^\d:\d\d$/.test(await p.locator(".visit-stamp b").innerText()), `${name}: the stamp has no time`);
      await p.locator(".visit-go", { hasText: "Next guest" }).click();
      await p.locator(".visit-files").waitFor();
      // The next guest starts from nothing, and nothing was sent anywhere about this one.
      await call(p, name);
      await cue(p, "Step 1 of 5");
      must(await p.locator(".visit-tool .visit-tick").count() === 0, `${name}: the last guest's ticks are still there`);
      must(!sent.length, `${name}: something was sent: ${sent}`);
      must(!errs.length, `${name}: ${errs[0]}`);
      await ctx.close();
    }));
  },

  async "the live patient answers when there is one"() {
    const { ctx, p, sent } = await guest({ reply: "Yes lah, only for far. They are in my bag." });
    await call(p, "Nigel");
    await tool(p, "rub").click();
    await tool(p, "record").click();
    await say(p, "Do you wear glasses?");
    await says(p, "only for far", "the live answer was thrown away");
    must(await p.locator(".pt-glasses").getAttribute("data-on") === "true", "he answered, but his glasses stayed in his bag");
    must(sent.length === 1 && sent[0].endsWith("/api/cases/case_oa_012_ishihara_colour_vision/chat"), `sent ${sent}`);
    await ctx.close();
  },

  async "the canned text and the app's notices are never put in a patient's mouth"() {
    await Promise.all([
      "HISTORY: 65-year-old male presenting with gradual peripheral vision loss.",
      "(I'm having trouble reaching the service right now.)",
      "Please keep the conversation focused on this clinical case.",
    ].map(async (reply) => {
      const { ctx, p } = await guest({ reply });
      await call(p, "Mdm Chua");
      await tool(p, "record").click();
      await say(p);
      await says(p, "No, no allergies.", `she did not use her written answer instead of "${reply.slice(0, 20)}"`);
      await ctx.close();
    }));
  },

  async "a network that never answers doesn't hold anybody up"() {
    const { ctx, p } = await guest({ reply: "hang" });
    await call(p, "Mdm Ong");
    await tool(p, "record").click();
    await say(p);
    // Right away the step is done and the next one can be done; the patient catches up.
    await cue(p, "Step 3 of 5", "the step waited for the network");
    await says(p, "just a puff of air?", "she never answered");
    await say(p, "nice weather today");
    await tool(p, "rub").waitFor({ state: "detached" }).catch(() => {});
    await p.locator(".visit-back").click();
    await tool(p, "rub").click();
    await says(p, "I'm ready", "the hand rub waited for small talk");
    await ctx.close();
  },

  async "the wrong thing gets a kind word, then help"() {
    const { ctx, p } = await guest();
    await call(p, "Nigel");
    await tool(p, "drops").click();
    await cue(p, "different test");
    await tool(p, "plates").click();
    await cue(p, "Not yet");
    must(await tool(p, "rub").getAttribute("data-hot") === "true", "two wrong picks and nothing points at the right one");
    await tool(p, "rub").dblclick();
    await cue(p, "Step 2 of 5");
    must(!/done that one/.test(await p.locator(".visit-cue").innerText()), "a double tap was called a mistake");
    // Chatting is never a mistake, and it isn't the step either.
    await tool(p, "record").click();
    await say(p, "what do you study?");
    await cue(p, "Not quite");
    await says(p, "What do we do next?");
    await p.locator(".visit-borrow").click();
    await says(p, "I'll put them on");
    await tool(p, "plates").click();
    await cue(p, "9 of the 10");
    await tool(p, "record").click();
    await p.locator(".visit-stamp").waitFor({ timeout: 9000 });
    must(/4 of 5 right/.test(await p.locator(".visit-end__foot").innerText()), "two slips on one step are not one step");
    await ctx.close();
  },

  async "a guest who walks away leaves it ready for the next one"() {
    const { ctx, p } = await guest({ clock: true });
    await call(p, "Mdm Chua");
    must(!await p.locator("[data-hot]").count(), "it helps before anybody is stuck");
    await p.clock.runFor(14_000);
    await soon(p, '[data-tool="record"][data-hot="true"]', "12 quiet seconds and no hint");
    await p.clock.runFor(48_000);
    await p.locator(".visit-away").waitFor({ timeout: 4000 }).catch(() => { throw new Error("a minute of nothing and it never asks"); });
    await p.locator(".visit-away .visit-go").click();
    await p.clock.runFor(1500);
    must(!await p.locator(".visit-away").count(), "it still asks after they said they are there");
    await tool(p, "record").click();
    await p.clock.runFor(77_000);
    await p.locator(".visit-files").waitFor({ timeout: 4000 }).catch(() => { throw new Error("the last guest's visit is still open"); });
    await ctx.close();
  },

  async "running out of time costs nothing"() {
    const { ctx, p } = await guest({ clock: true });
    await call(p, "Nigel");
    for (let i = 0; i < 5; i++) { await p.clock.runFor(40_000); await p.mouse.click(4, 300); }
    must((await p.locator(".visit-ring").innerText()).trim() === "0:00", "the ring went past nothing");
    await tool(p, "rub").click();
    await cue(p, "Cleaned your hands", "the visit stopped at 0:00");
    await ctx.close();
  },

  async "it can be played with a keyboard alone"() {
    const { ctx, p } = await guest();
    const go = async (match) => {
      for (let i = 0; i < 24; i++) {
        if (await p.evaluate((m) => document.activeElement?.matches(m), match)) return p.keyboard.press("Enter");
        await p.keyboard.press("Tab");
      }
      throw new Error(`Tab never reaches ${match}`);
    };
    await go(".visit-file:nth-child(3)");
    await go('[data-tool="record"]');
    await says(p, "12 June 1960");
    await go('[data-tool="talk"]');
    await p.locator(".visit-say input").waitFor();
    await soon(p, ".visit-say input:focus", "opening Talk does not put you in the box");
    await p.keyboard.press("Escape");
    await soon(p, '[data-tool="talk"]:focus', "closing Talk loses your place");
    await p.keyboard.press("Enter");
    await p.keyboard.type("any allergies?");
    await p.keyboard.press("Enter");
    await says(p, "no allergies");
    await go('[data-tool="rub"]');
    await go('[data-tool="talk"]');
    await go(".visit-borrow");
    await says(p, "looking up");
    await go('[data-tool="drops"]');
    await p.locator(".visit-stamp").waitFor({ timeout: 9000 });
    await soon(p, ".visit-end .visit-go:focus", "Next guest is not what Enter does");
    await ctx.close();
  },

  async "every screen at the booth shows all of it"() {
    const LONG = "Aiyah, I am not so sure leh, my daughter always help me with this kind of thing, she say the doctor told us two times a day but the bottle say other thing, so I am a bit scared to do wrongly, can you show me slowly?";
    const at = [["laptop", 1366, 650], ["laptop", 1440, 860], ["monitor", 1920, 1080], ["old monitor", 1024, 768], ["tablet", 820, 1180, true], ["phone", 390, 844, true], ["small phone", 360, 640, true], ["phone on its side", 844, 390, true]];
    // Two at a time: enough to be quick, few enough that a slow machine still draws them.
    const lanes = [0, 1, 2].map((n) => at.filter((_, i) => i % 3 === n));
    await Promise.all(lanes.map(async (lane) => {
      for (const [name, width, height, touch] of lane) {
        const { ctx, p } = await guest({ viewport: { width, height }, touch, reply: LONG });
        const here = `${name} ${width}x${height}`;
        await clean(p, `${here}, start`);
        await call(p, "Mdm Chua");
        await says(p, "cataract operation");
        await tool(p, "drops").click();
        await cue(p, "Not yet");
        await clean(p, `${here}, a wrong pick`);
        await tool(p, "record").click();
        await cue(p, "Step 2 of 5");
        await tool(p, "talk").click();
        await clean(p, `${here}, talking`);
        await p.locator(".visit-say input").fill("any allergies?");
        await p.keyboard.press("Enter");
        await says(p, "show me slowly");
        await cue(p, "Step 3 of 5");
        await clean(p, `${here}, a long answer`);
        await tool(p, "rub").click();
        await say(p);
        await says(p, "show me slowly");
        await tool(p, "drops").click();
        await p.locator(".visit-stamp").waitFor({ timeout: 9000 });
        await clean(p, `${here}, the end`);
        must(await p.locator(".visit-go").evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }) || height === 640, `${here}: Next guest is below the screen`);
        must(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${here}: the page slides sideways`);
        await ctx.close();
      }
    }));
  },

  async "it can be read by everybody"() {
    const { ctx, p } = await guest();
    const axe = async (where) => {
      if (!await p.evaluate(() => !!window.axe)) await p.evaluate(AXE);
      const bad = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } })).violations.map((v) => `${v.id} on ${v.nodes[0].target}`));
      must(!bad.length, `${where}: ${bad.join("; ")}`);
    };
    await axe("start");
    await call(p, "Mdm Ong");
    await says(p, "scared");
    await tool(p, "machine").click();
    await axe("a wrong pick");
    await tool(p, "record").click();
    await cue(p, "Checked who she is");
    await axe("a step done");
    await tool(p, "talk").click();
    await axe("talking");
    await p.locator(".visit-borrow").click();
    await tool(p, "rub").click();
    await say(p);
    await says(p, "they're off");
    await tool(p, "machine").click();
    await p.locator(".visit-stamp").waitFor({ timeout: 9000 });
    await axe("the end");
    await ctx.close();
  },

  /* Both ways of asking for no movement: the device's, and the app's own switch. */
  async "nothing moves when movement is unwelcome"() {
    const running = (p) => p.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.target?.closest?.(".visit") && a.effect.getComputedTiming().duration > 20).length);
    const { ctx, p } = await guest({ still: false });
    await call(p, "Mdm Ong");
    await says(p, "scared");
    must(await running(p) > 0, "she does not breathe or blink at all");
    await p.evaluate(() => { localStorage.setItem("eyebot_motion", "reduce"); window.dispatchEvent(new Event("storage")); });
    await tool(p, "record").click();
    await says(p, "1976");
    must(await running(p) === 0, "the app's own switch leaves something moving");
    await ctx.close();
    const quiet = await guest();
    await call(quiet.p, "Mdm Ong");
    await tool(quiet.p, "record").click();
    await says(quiet.p, "1976");
    must(await running(quiet.p) === 0, "the device's setting leaves something moving");
    await quiet.ctx.close();
  },
};

/* Three at a time. Each check opens its own browser contexts and shares nothing. */
const queue = Object.entries(CHECKS).filter(([n]) => !only || n.includes(only));
if (!queue.length) { console.error(`FAIL: no check is called "${only}"`); process.exit(1); }
let failed = 0;
await Promise.all([0, 1, 2].map(async () => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [name, run] = next, t = Date.now();
    try { await run(); console.log(`PASS: ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
    catch (e) { failed++; console.log(`FAIL: ${name}: ${e.message.split("\n")[0]}`); }
  }
}));
await b.close();
if (failed) { console.error(`FAIL: ${failed} of the visit's checks`); process.exit(1); }
console.log("PASS: visit_assert");
