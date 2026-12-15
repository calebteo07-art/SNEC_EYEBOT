/* Decoration never outranks input: the classroom's idle loops may not cost the tutor's field
 * its input latency (docs/design-locks.md, "Tutor, Iris's classroom", criterion 6).
 *
 * The rule was earned the hard way. The old Tutor drew a constellation behind the chat on a
 * free-running rAF loop: ~7,750 Math.hypot pairs a frame at 1440x900. On a developer box that
 * fits inside one vsync and looks free; on a GPU-less, CPU-contended CI runner one frame took
 * the better part of a second, and because the loop re-armed at once the renderer's main
 * thread never came back. Playwright runs its actionability check AND the text insertion
 * inside that renderer, so the composer's `fill()` queued behind the constellation and blew
 * its 30 s budget on unrelated commits. The canvas is gone, and the classroom that replaced
 * it has more idle motion than the constellation ever had (Iris breathing, a swaying sign,
 * pennants, chalk dust, five jiggling cards, a hopping ASK), so the rule needs its test more
 * than before: every one of those is a CSS animation on transform or opacity that the
 * compositor runs alone. The day someone adds one that is not, this goes red.
 *
 * The invariant is main-thread OCCUPANCY, not frame rate, and measuring that portably is the
 * trap this harness exists to avoid:
 *   - An absolute budget is meaningless. rAF is vsync-capped, so on a healthy machine a
 *     broken and a fixed build both read ~17 ms; pick a threshold low enough to discriminate
 *     and it goes red on whichever runner is slow that morning.
 * So it A/Bs the SAME page on the SAME machine in the SAME run: once with every loop running,
 * once with them stopped (reduced motion, which is how a student stops them too), and asserts
 * the loops multiply neither the frame cost nor the time it takes to type a question. A slow
 * runner slows both arms, which an absolute budget cannot account for. CPU throttling lifts
 * the signal off the vsync floor: unthrottled, both arms sit at 60 Hz whatever the loops cost.
 *
 * TUTOR_PERF_CANARY=1 plants a main-thread loop of the old constellation's weight in the
 * "running" arm and passes only if the harness then FAILS: the proof a green run still bites.
 *
 * Run: node frontend/tests/tutor_field_perf_assert.mjs [base]
 */
import { chromium } from "playwright";
import { student, seededContext } from "./_mocks.mjs";

const base = process.argv[2] ?? `http://127.0.0.1:${process.env.HARNESS_PORT ?? 3000}`;
const CANARY = process.env.TUTOR_PERF_CANARY === "1";
const THROTTLE = 16;   // amplifies main-thread cost; both arms pay it, so the ratio holds
const SAMPLE_MS = 1200;
const SAMPLES = 3;
const QUESTION = "Tell me about the optic disc";
const TYPED = "optic disc"; // ten keys a sample: at 16x each key is the better part of a second
/* MIN of the samples, not the mean: the noise is one-sided. A background process steals the
   thread and inflates a sample; nothing makes a frame cheaper than it is. The denominators
   are small (tens of ms) and a ratio amplifies their jitter, so the mean would make THIS
   harness the next intermittent failure.
   Calibrated by running it, not by reasoning about it (2026-12-15, this box, seven runs,
   most with other work going on beside it): frames 1.1x-3.7x and typing 1.0x-2.6x with the
   classroom as shipped, the 3.7x straight after a forty-minute sweep of every harness. With
   the canary's main-thread loop planted: frames 15x and 24x (typing 12x and 2.4x, so the
   frame cost is what discriminates and typing is what it protects). The still room sits on
   the 16.7 ms vsync floor, so the ratio grows on a slower machine; CI's runners draw Home's
   room at twice this box's frame rate, which puts both numbers lower there. 5x is the
   budget the constellation was held to, and it still sits between the two. */
const MAX_RATIO = 5;

// CI runs chromium-headless-shell with no GPU, so everything rasterises on the CPU. Force the
// same path here or a defect that only costs CPU never shows up.
const b = await chromium.launch({ args: ["--disable-gpu", "--disable-gpu-compositing"] });
/* Every stage says when it starts. The failure this guards against is a renderer that never
   answers, and a harness that hangs silently says nothing about where. */
const T0 = Date.now();
const stage = (m) => console.log(`  ${((Date.now() - T0) / 1000).toFixed(1)}s ${m}`);

async function arm(loops) {
  const name = loops ? "running" : "stopped";
  const ctx = await seededContext(b, base, student, { width: 1440, height: 900 }, loops ? {} : { reducedMotion: "reduce" });
  const p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  const cdp = await ctx.newCDPSession(p);
  await p.goto(base + "/chat", { waitUntil: "domcontentloaded" });
  const field = p.locator('[data-testid="tutor-field"]');
  await field.waitFor({ timeout: 90000 });
  // Iris's wave (2.6 s) and the board's entrances are over: what is left is the idle room.
  await p.waitForTimeout(3200);
  stage(`${name}: the board is up`);
  const idle = await p.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity).length);

  if (CANARY && loops) await p.evaluate(() => {
    // The old constellation's shape: real work every frame, re-armed unconditionally.
    let acc = 0;
    const burn = () => { for (let i = 0; i < 400000; i++) acc += Math.hypot(i, acc % 7); requestAnimationFrame(burn); };
    requestAnimationFrame(burn);
  });

  await cdp.send("Emulation.setCPUThrottlingRate", { rate: THROTTLE });
  const sample = () => p.evaluate((ms) => new Promise((resolve) => {
    const f = []; let last = performance.now(); let stop = false;
    const tick = () => { const n = performance.now(); f.push(n - last); last = n; if (!stop) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    setTimeout(() => { stop = true; f.sort((x, y) => x - y); resolve(Math.round(f[Math.floor(f.length / 2)] || 0)); }, ms);
  }), SAMPLE_MS);
  const frames = [];
  for (let i = 0; i < SAMPLES; i++) frames.push(await sample());
  stage(`${name}: frames ${frames.join(", ")}ms`);

  // The behavioural half. Typing first: every key re-renders the field, grows it and arms ASK
  // (which starts hopping in the running arm), all on the thread the loops must leave alone.
  const typed = [];
  for (let i = 0; i < SAMPLES; i++) {
    await field.fill("");
    const t0 = Date.now();
    await field.pressSequentially(TYPED);
    typed.push(Date.now() - t0);
  }
  stage(`${name}: typing ${typed.join(", ")}ms`);
  // …then the very call that used to go red in CI.
  await field.fill("");
  const t0 = Date.now();
  await field.fill(QUESTION, { timeout: 30000 });
  const fillMs = Date.now() - t0;
  const landed = (await field.inputValue()) === QUESTION;
  stage(`${name}: fill ${fillMs}ms`);

  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await ctx.close();
  return { idle, frame: Math.min(...frames), typeMs: Math.min(...typed), fillMs, landed };
}

let off, on;
try {
  off = await arm(false);
  on = await arm(true);
} finally {
  await b.close();
}
const frameRatio = on.frame / Math.max(off.frame, 1);
const typeRatio = on.typeMs / Math.max(off.typeMs, 1);

console.log(`loops stopped: ${off.idle} idle loops, frame ${off.frame}ms, typing ${off.typeMs}ms, fill ${off.fillMs}ms`);
console.log(`loops running: ${on.idle} idle loops, frame ${on.frame}ms, typing ${on.typeMs}ms, fill ${on.fillMs}ms  (frames ${frameRatio.toFixed(1)}x, typing ${typeRatio.toFixed(1)}x)`);

const fails = [];
// An A/B is only an A/B if the arms differ: the room must be moving in one and still in the other.
if (on.idle < 5) fails.push(`the running arm has only ${on.idle} idle loops: the classroom's motion is not on, so this compares nothing`);
if (off.idle !== 0) fails.push(`the stopped arm still runs ${off.idle} idle loop(s): reduced motion no longer stops the room`);
if (!on.landed || !off.landed) fails.push("the question did not land in the field");
if (frameRatio > MAX_RATIO) fails.push(`the classroom's loops cost ${frameRatio.toFixed(1)}x the main thread of the same page without them (budget ${MAX_RATIO}x): a decoration is running on the thread the field needs`);
if (typeRatio > MAX_RATIO) fails.push(`typing a question takes ${typeRatio.toFixed(1)}x as long with the loops running (budget ${MAX_RATIO}x)`);

if (CANARY) {
  if (frameRatio > MAX_RATIO || typeRatio > MAX_RATIO) { console.log(`canary: the planted main-thread loop was caught (frames ${frameRatio.toFixed(1)}x, typing ${typeRatio.toFixed(1)}x)`); process.exit(0); }
  console.error(`canary: a planted main-thread loop was NOT caught (frames ${frameRatio.toFixed(1)}x, typing ${typeRatio.toFixed(1)}x)`);
  process.exit(1);
}
if (fails.length) {
  for (const f of fails) console.error("FAIL:", f);
  process.exit(1);
}
console.log(`PASS: with ${on.idle} idle loops running the Tutor's field keeps its input latency (within ${MAX_RATIO}x of the still room)`);
