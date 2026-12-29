/* The vision simulator in a browser (docs/design-locks.md, "Through their eyes").
 *
 * tests/vision_logic.mjs holds the rules; this reads the screen they end up on:
 *   - the picture: the canvas's own bytes. A view the condition does not touch is the healthy
 *     picture byte for byte (criterion 2), every switch changes the picture and all of them
 *     off is the healthy picture again, a switch for an effect this view does not draw takes
 *     no press, and the corridor is drawn in the token colours (a lamp is white, the board's
 *     number is the LED red: the first build read the minified `#fff` as blue). A field loss
 *     is grey where the eye sees nothing and the healthy bytes where it sees: glaucoma's
 *     "lost first" changes a small part of the picture, the tunnel most of it, dry AMD the
 *     middle (criterion 4). Wet AMD's distortion moves the middle and greys nothing: the
 *     board's number is still there, and outside the middle the bytes are the healthy ones.
 *     The middle is where the eye looks (the board's number, the label's middle line), not
 *     the frame's: dry AMD takes all of the number and the tunnel none of it;
 *   - the words: the line is the picture's accessible name and a status, every marked word
 *     is a switch's label, every sentence on the plate is the ledger's for the condition
 *     shown, the plate says the strength is an illustration, and what a sentence names that
 *     no picture shows (angle closure's pain and nausea) is said under it (criteria 1, 3, 7);
 *   - the keyboard: arrows move both radio groups, Space flips a switch and the healthy
 *     eye (criterion 6);
 *   - the fold: the page never scrolls, the picture, the views and the healthy eye are
 *     above the tab bar at every size, the words scroll in their own box, the box shows
 *     that it scrolls, and its last control comes above the tab bar (criterion 5);
 *   - retinal detachment, the one picture that moves. Still (reduced motion, and the plate
 *     says so): the curtain is the lost field's grey over the left of the picture, the floaters only dim, the flash
 *     only adds light at an edge, each switch is its own part and all off is the healthy
 *     picture. Moving: the floaters drift, a flash never comes twice in a second and is
 *     brief, the loop stops when nothing that moves is drawn and when motion is reduced
 *     (the system's setting or the app's own switch), and it holds 24 frames a second at
 *     4x CPU slowdown (criterion 8);
 *   - every other condition has no loop. What can be slow there is a repaint, so that is
 *     timed: a view's first blur, and a switch after it.
 *
 *   - the drill: the same screen with the name, the sentences and the switches hidden. The
 *     round on screen is drill.ts's for the seed the screen took, so the rules
 *     vision_drill_logic.mjs holds are the screen's. While it asks, the condition's name is
 *     nowhere but among the four options, the picture's accessible name is what is drawn in
 *     the sentence's words, and no gold is on screen. An answer shows the name, the
 *     student's own answer if it was another, and the plate, with gold on the answer alone;
 *     the round ends on a score and what was mixed up with what. Keyboard, focus, the fold.
 *   - the contrast after a wrong answer: the two rows are a switch for whose picture is shown.
 *     Each says what its condition draws in the view on screen; a press or an arrow shows
 *     my own answer's picture, which is that condition's on the explore screen byte for
 *     byte, with its line, its switches and its sentences, and the other's sentences under
 *     them unmarked. A row pressed as soon as the answer is drawn changes nothing; the
 *     healthy eye is neither's; gold stays the answer's; the next patient and the explore
 *     screen (left mid-round or from the score) never inherit my answer's picture.
 *   - "not sure" and the second try: a fifth answer under the four names, never among them,
 *     told as "Here is the answer." with the answer alone. Every miss of the ten is asked
 *     once more after them, as drill.ts's `queue` gives it for the screen's seed and answers:
 *     "Second try 1 of 3", a line that says the patient was missed before, beside what I
 *     said the first time. The count of the ten never grows, the score is the first
 *     asking's, and each miss says how its second try went. A switch pressed as soon as an
 *     answer is drawn takes no press. A round of ten "not sure" is twenty questions.
 *
 *   - a miss leads to its deck: under the score's misses, the decks of mine their sentences
 *     are quoted from, as cards.ts gives them for the round's misses and the decks the
 *     server lists: one link a deck, named as a flashcard deck, described by the misses it
 *     is for, in the body's ink and a thumb tall. A miss with no deck of mine is said to have
 *     none; ten right, no decks, or a failed read of them, and the score is as it was. The
 *     link opens the flashcards stage with that deck as tonight's, "By request", and starts
 *     nothing. A round asks the server for nothing but reads.
 *
 * Run: node frontend/tests/vision_assert.mjs http://127.0.0.1:3177 */
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import path from "node:path";
import { admin, student, seededContext } from "./_mocks.mjs";
import { plan } from "../src/components/vision/plan.ts";
import { gazeOf } from "../src/components/vision/scene.ts";
import { NOT_SURE, alike, here, look, queue, round, said, tally } from "../src/components/vision/drill.ts";
import { doors, hrefOf, without } from "../src/components/vision/cards.ts";
import { KEPT_KEY, dayOf, whoOf } from "../src/components/vision/kept.ts";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
const ledger = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../src/components/vision/sources.json"), "utf8"));
const nameOf = (id) => ledger.conditions.find((c) => c.id === id).name;
/* The conditions on the screen, in its order, and the views: the walks below go through all. */
const CONDITIONS = ["cataract", "presbyopia", "myopia", "dilated-pupil", "angle-closure", "glaucoma", "advanced-glaucoma", "retinitis-pigmentosa", "dry-amd", "wet-amd", "retinal-detachment"];
const VIEWS = ["board", "label", "night"];
const quotesOf = (id) => ledger.conditions.find((c) => c.id === id).effects.flatMap((e) => e.sources.map((s) => s.quote));

let passed = 0, failed = 0;
const errors = []; // console and page errors, from every context this file opens
const check = (ok, name, detail = "") => {
  if (ok) { passed += 1; console.log("PASS:", name); } else { failed += 1; console.error("FAIL:", name, detail); }
};
const T = (id) => `[data-testid="${id}"]`;
const b = await chromium.launch();

async function open(width, height, touch = true, extra = {}, user = student) {
  const ctx = await seededContext(b, base, user, { width, height }, touch ? { hasTouch: true, isMobile: true, ...extra } : extra);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(base + "/vision", { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector(`${T("vision-scene")}[data-painted]`, { timeout: 30_000 });
  return { ctx, page };
}
/* Wait for the canvas to hold the picture the screen's state asks for, then read it. */
const painted = (page) => page.getAttribute(T("vision-scene"), "data-painted");
async function settle(page) {
  /* The picture the controls ask for: the view, and every switch that is on and drawn here,
     unless the healthy eye is on. The canvas says what it last painted. */
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-testid="vision-scene"]');
    const view = document.querySelector('[data-testid="vision-views"] [aria-checked="true"]').dataset.value;
    const healthy = document.querySelector('[data-testid="vision-healthy"]').getAttribute("aria-pressed") === "true";
    const want = healthy ? [] : [...document.querySelectorAll('[data-testid="vision-switches"] button[aria-pressed="true"]:not([aria-disabled="true"])')].map((b) => b.dataset.testid.replace("vision-switch-", ""));
    const [v, ops] = el.dataset.painted.split(":");
    const got = ops ? ops.split(" ") : [];
    return v === view && got.length === want.length && want.every((k) => got.includes(k));
  });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
async function bytes(page) {
  await settle(page);
  return page.evaluate(() => {
    const el = document.querySelector('[data-testid="vision-scene"]');
    const d = el.getContext("2d").getImageData(0, 0, el.width, el.height).data;
    let h = 2166136261;
    for (let i = 0; i < d.length; i += 1) h = Math.imul(h ^ d[i], 16777619);
    return { hash: h >>> 0, w: el.width, h: el.height };
  });
}
const pixel = (page, x, y) => page.evaluate(([px, py]) => [...document.querySelector('[data-testid="vision-scene"]').getContext("2d").getImageData(px, py, 1, 1).data].slice(0, 3), [x, y]);
const view = async (page, id) => { await page.click(`${T("vision-views")} [data-value="${id}"]`); await settle(page); };
const condition = async (page, id) => { await page.click(`${T("vision-conditions")} [data-value="${id}"]`); await settle(page); };
const press = async (page, id) => { await page.click(T(id)); await settle(page); };
/* How many times the picture is painted in a while: none, for a picture that is still. The
   canvas's own flag says whether the screen means to loop; this says whether anything does. */
const paintsIn = (page, ms) => page.evaluate((wait) => new Promise((resolve) => {
  const proto = CanvasRenderingContext2D.prototype, put = proto.putImageData;
  let n = 0;
  proto.putImageData = function count(...args) { n += 1; return put.apply(this, args); };
  setTimeout(() => { proto.putImageData = put; resolve(n); }, wait);
}), ms);
const pressed = (page, id) => page.getAttribute(T(id), "aria-pressed");
const line = (page) => page.textContent(T("vision-line"));
/* The healthy picture of the view on screen: press the healthy eye, read, press it back. */
async function healthyBytes(page) {
  await press(page, "vision-healthy");
  const out = await bytes(page);
  await press(page, "vision-healthy");
  return out.hash;
}

/* ── 1 · the picture, on a laptop (the picture is the same 960 by 640 everywhere) ── */
{
  const { ctx, page } = await open(1440, 900, false);
  const first = await bytes(page);
  check(first.w === 960 && first.h === 640, "the picture is 960 by 640 whatever the screen", `${first.w}x${first.h}`);
  check(await painted(page) === "board:blur fade glare", "it opens on cataract at the queue board, every effect of that view on", await painted(page));
  check(await page.getAttribute(T("vision-scene"), "data-clear") === "false", "and the picture is not tagged clear");

  /* The corridor itself, through the healthy eye. */
  await press(page, "vision-healthy");
  const healthy = { board: (await bytes(page)).hash };
  check(healthy.board !== first.hash, "the healthy eye's picture is not the cataract's");
  check(await line(page) === "A healthy eye. The queue board, far away.", "the line says whose eye this is", await line(page));
  const lamp = await pixel(page, 480, 50);
  check(lamp.every((v) => v >= 250), "a ceiling lamp is white (the token colours were read right)", lamp.join(","));
  const led = await page.evaluate(() => {
    const d = document.querySelector('[data-testid="vision-scene"]').getContext("2d").getImageData(400, 232, 160, 44).data;
    let red = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 110 && d[i + 2] < 110) red += 1;
    return red;
  });
  check(led > 300, "the queue board's number is drawn, in the LED red", `${led} red pixels`);
  const holes = () => page.evaluate(() => { const d = document.querySelector('[data-testid="vision-scene"]').getContext("2d").getImageData(0, 0, 960, 640).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) n += 1; return n; });
  check(await holes() === 0, "the healthy corridor is opaque everywhere: no seam lets the page through", `${await holes()} pixels`);
  for (const v of ["label", "night"]) { await view(page, v); healthy[v] = (await bytes(page)).hash; check(await holes() === 0, `and so is the ${v} view`); }
  check(new Set(Object.values(healthy)).size === 3, "the three views are three pictures");
  const night = await pixel(page, 60, 300), day = await (async () => { await view(page, "board"); return pixel(page, 60, 300); })();
  check(night.reduce((a, c) => a + c) < day.reduce((a, c) => a + c) * 0.5, "the corridor at night is the same wall with the lights down", `${night} against ${day}`);
  check((await bytes(page)).hash === healthy.board, "coming back to a view gives the same picture, byte for byte");
  await press(page, "vision-healthy");
  check((await bytes(page)).hash === first.hash, "and leaving the healthy eye gives the cataract's picture back");

  /* Every switch is part of the picture; all off is the healthy eye. */
  await view(page, "night");
  const all = (await bytes(page)).hash;
  check(await painted(page) === "night:blur nightLoss fade glare halo", "at night the cataract has all five effects", await painted(page));
  const kinds = ["blur", "glare", "halo", "fade", "nightLoss"];
  for (const k of kinds) {
    await press(page, `vision-switch-${k}`);
    const without = (await bytes(page)).hash;
    check(await pressed(page, `vision-switch-${k}`) === "false" && without !== all && without !== healthy.night, `switching ${k} off changes the picture, and leaves the others on`);
    check(!(await line(page)).toLowerCase().includes((await page.textContent(`${T(`vision-switch-${k}`)} .ct-label`)).toLowerCase()), `and the line stops naming it`, await line(page));
    await press(page, `vision-switch-${k}`);
    check((await bytes(page)).hash === all, `switching ${k} back on gives the same picture as before`);
  }
  for (const k of kinds) await press(page, `vision-switch-${k}`);
  check((await bytes(page)).hash === healthy.night, "with every switch off the picture is the healthy one, byte for byte");
  check(await line(page) === "Cataract. The corridor at night: clear. Every effect here is switched off." && await page.getAttribute(T("vision-scene"), "data-clear") === "true", "and the line says so", await line(page));
  for (const k of kinds) await press(page, `vision-switch-${k}`);

  /* A switch for an effect this view does not draw says so and takes no press. */
  await view(page, "board");
  for (const k of ["halo", "nightLoss"]) {
    const sw = page.locator(T(`vision-switch-${k}`));
    check(await sw.getAttribute("aria-disabled") === "true" && (await sw.innerText()).replace(/\s+/g, " ").endsWith(" not drawn here"), `by day the ${k} switch says "not drawn here", as words of its own`);
    const before = (await bytes(page)).hash;
    await sw.click({ force: true }); // Playwright will not press what says it is disabled; a finger will
    check(await pressed(page, `vision-switch-${k}`) === "true" && (await bytes(page)).hash === before, `and pressing it changes nothing`);
  }
  check(await page.getAttribute(T("vision-switch-blur"), "aria-disabled") === null, "a switch this view does draw is not marked so");

  /* Pressing a switch leaves the healthy eye: it is asking to see the condition. */
  await press(page, "vision-healthy");
  await press(page, "vision-switch-fade");
  check(await pressed(page, "vision-healthy") === "false" && await painted(page) === "board:blur glare", "a switch pressed under the healthy eye shows the condition again", await painted(page));

  /* ── Presbyopia: the far board and the night are clear, the label is not. ── */
  await condition(page, "presbyopia");
  check(await painted(page) === "board:" && await page.getAttribute(T("vision-scene"), "data-clear") === "true", "presbyopia at the queue board draws nothing", await painted(page));
  check((await bytes(page)).hash === healthy.board, "a view tagged clear is the healthy picture, byte for byte (the board)");
  check(await line(page) === "Presbyopia. The queue board, far away: clear. Your notes name no effect here.", "and the line reads Clear", await line(page));
  await view(page, "night");
  check((await bytes(page)).hash === healthy.night, "a view tagged clear is the healthy picture, byte for byte (the night)");
  await view(page, "label");
  const near = (await bytes(page)).hash;
  check(near !== healthy.label && await painted(page) === "label:nearBlur", "up close the label is blurred: the clear check above could have failed", await painted(page));
  check(await line(page) === "Presbyopia. The drop label, up close: poor near vision.", "and the line uses the sentence's words", await line(page));
  check(await healthyBytes(page) === healthy.label, "the healthy eye reads the label");

  /* ── After dilating drops: far away only the lamps' glare, up close the blur. ── */
  const switchSays = async (k) => (await page.locator(T(`vision-switch-${k}`)).innerText()).replace(/\s+/g, " ");
  const left = () => page.$$eval(T("vision-left"), (els) => els.map((e) => e.textContent).join("|"));
  const plateOf = () => page.evaluate(() => ({
    quotes: [...document.querySelectorAll('[data-testid="vision-plate"] blockquote')].map((e) => e.textContent),
    marks: [...document.querySelectorAll('[data-testid="vision-plate"] mark')].map((e) => e.textContent.toLowerCase()),
    labels: [...document.querySelectorAll('[data-testid="vision-switches"] .ct-label')].map((e) => e.textContent.toLowerCase()),
    group: document.querySelector('[data-testid="vision-switches"]').getAttribute("aria-label"),
  }));
  check((await page.$$eval(`${T("vision-conditions")} [role="radio"]`, (els) => els.map((e) => `${e.dataset.value}=${e.textContent}`))).join() === CONDITIONS.map((id) => `${id}=${nameOf(id)}`).join(),
    "the eleven conditions are offered, each under the ledger's name");
  await condition(page, "dilated-pupil");
  check(await painted(page) === "label:nearBlur" && (await bytes(page)).hash === near, "after the drops the label is blurred, and it is presbyopia's picture byte for byte (the notes give neither blur a measure)", await painted(page));
  check(await line(page) === "After dilating drops. The drop label, up close: blurred near vision.", "the line uses the knowledge base's words", await line(page));
  check(await page.getAttribute(T("vision-switch-glare"), "aria-disabled") === "true" && (await switchSays("glare")).endsWith(" not drawn here"), "no lamp is in the close view: the glare switch says so");
  await view(page, "board");
  const drops = (await bytes(page)).hash;
  check(await painted(page) === "board:glare" && drops !== healthy.board, "far away the drops leave the board sharp and the lamps glaring", await painted(page));
  check(await line(page) === "After dilating drops. The queue board, far away: glare.", "and the line says glare alone", await line(page));
  check(await page.getAttribute(T("vision-switch-nearBlur"), "aria-disabled") === "true", "the near blur is not drawn far away");
  await press(page, "vision-switch-glare");
  check((await bytes(page)).hash === healthy.board, "with the glare off the far board is the healthy picture, byte for byte");
  await press(page, "vision-switch-glare");
  await view(page, "night");
  check(await painted(page) === "night:glare" && (await bytes(page)).hash !== healthy.night, "at night the drops' glare is drawn, and nothing else", await painted(page));
  {
    const pl = await plateOf();
    check(pl.quotes.length === 2 && pl.quotes.every((q) => quotesOf("dilated-pupil").includes(q)), "the drops' plate is the knowledge base's line and the card's sentence", pl.quotes.join(" | "));
    check(pl.marks.join() === "blurred near vision,glare" && pl.labels.join() === pl.marks.join(), "its two marks are its two switches", pl.marks.join());
    check(await left() === "Not in the picture: photosensitivity and photophobia.", "how the light feels is named under the sentences, and is not a mark or a switch", await left());
    check(pl.group === "Effects: After dilating drops", "the switches are grouped under the condition's name", pl.group);
  }

  /* ── Acute angle closure: blurred everywhere, haloes at night, and the rest in words. ── */
  await condition(page, "angle-closure");
  const closure = (await bytes(page)).hash;
  check(await painted(page) === "night:blur halo" && closure !== healthy.night, "angle closure at night is blur and haloes", await painted(page));
  check(await line(page) === "Acute angle-closure glaucoma. The corridor at night: haloes around lights and blurred vision.", "the line is the stem's words", await line(page));
  await press(page, "vision-switch-halo");
  const noHalo = (await bytes(page)).hash;
  check(noHalo !== closure && noHalo !== healthy.night, "the haloes are their own part of the picture");
  await press(page, "vision-switch-halo");
  {
    const pl = await plateOf();
    check(pl.quotes.length === 1 && quotesOf("angle-closure").includes(pl.quotes[0]) && pl.marks.join() === "haloes around lights,blurred vision", "its plate is the one stem, with both effects marked", `${pl.quotes.join(" | ")} / ${pl.marks}`);
    check(await left() === "Not in the picture: painful red eye and nausea.", "the pain, the red eye and the nausea are said in words: the picture leaves them out", await left());
    check(pl.group === "Effects: Acute angle-closure glaucoma", "the switches are grouped under its name", pl.group);
  }
  await view(page, "board");
  check(await painted(page) === "board:blur" && await page.getAttribute(T("vision-switch-halo"), "aria-disabled") === "true", "by day its haloes are not drawn, and the switch says so", await painted(page));
  const blurredBoard = (await bytes(page)).hash;
  await view(page, "label");
  check(await painted(page) === "label:blur" && (await bytes(page)).hash === near, "up close it is the even blur (the same bytes as every blurred label)", await painted(page));

  /* ── Short sight: presbyopia turned round. The label clear, the far board and the night blurred. ── */
  await condition(page, "myopia");
  check(await painted(page) === "label:" && await page.getAttribute(T("vision-scene"), "data-clear") === "true" && (await bytes(page)).hash === healthy.label,
    "for short sight nothing is drawn on the label up close: the healthy picture, byte for byte", await painted(page));
  check(await line(page) === "Short sight (myopia). The drop label, up close: clear. Your notes name no effect here.", "and the line reads clear", await line(page));
  check(await page.getAttribute(T("vision-switch-distanceBlur"), "aria-disabled") === "true" && await switchSays("distanceBlur") === "Blurs distance vision not drawn here",
    "its one switch says the blur is not drawn up close", await switchSays("distanceBlur"));
  await view(page, "board");
  const far = (await bytes(page)).hash;
  check(await painted(page) === "board:distanceBlur" && far !== healthy.board, "far away the board is blurred: the clear check above could have failed", await painted(page));
  check(far === blurredBoard, "and it is the even blur, the same bytes as every blurred board (the notes give no blur a measure)");
  check(await line(page) === "Short sight (myopia). The queue board, far away: blurs distance vision.", "the line uses the card's words", await line(page));
  await press(page, "vision-switch-distanceBlur");
  check((await bytes(page)).hash === healthy.board && await line(page) === "Short sight (myopia). The queue board, far away: clear. Every effect here is switched off.",
    "with the blur off the far board is the healthy picture, byte for byte, and the line says why", await line(page));
  await press(page, "vision-switch-distanceBlur");
  await view(page, "night");
  const farNight = (await bytes(page)).hash;
  check(await painted(page) === "night:distanceBlur" && farNight !== healthy.night, "the corridor at night is far away too, and blurred", await painted(page));
  check(farNight === noHalo, "and it is the even blur alone, the same bytes as angle closure's night with its haloes off: no ring, nothing dimmed");
  {
    const pl = await plateOf();
    check(pl.quotes.join("|") === "Uncorrected myopia blurs distance vision but the eye is otherwise healthy, so the pinhole produces a marked improvement.", "its plate is the one sentence, which says this is the eye without its glasses", pl.quotes.join(" | "));
    check(pl.marks.join() === "blurs distance vision" && pl.labels.join() === pl.marks.join(), "its one mark is its one switch", pl.marks.join());
    check(await left() === "Not in the picture: the pinhole produces a marked improvement.", "the sentence ends on the pinhole, and that is said as not in the picture", await left());
    check(pl.group === "Effects: Short sight (myopia)", "the switches are grouped under its name", pl.group);
  }

  /* ── The field losses: grey where the eye sees nothing, the healthy bytes where it sees. ── */
  {
    /* Keep the picture on screen under a name, and count the pixels two kept pictures differ in. */
    const keep = async (name) => { await settle(page); await page.evaluate((n) => { const el = document.querySelector('[data-testid="vision-scene"]'); (window.__kept ??= {})[n] = el.getContext("2d").getImageData(0, 0, 960, 640).data; }, name); };
    const changed = (a, c, by = 0) => page.evaluate(([x, y, min]) => { const p = window.__kept[x], q = window.__kept[y]; let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > min) n += 1; return n / (p.length / 4); }, [a, c, by]);
    const ledOf = (name) => page.evaluate((n) => { const d = window.__kept[n]; let red = 0; for (let y = 232; y < 276; y += 1) for (let x = 400; x < 560; x += 1) { const i = (y * 960 + x) * 4; if (d[i] > 200 && d[i + 1] < 110 && d[i + 2] < 110) red += 1; } return red; }, name);
    const px = (name, x, y) => page.evaluate(([n, a, c]) => [...window.__kept[n].slice((c * 960 + a) * 4, (c * 960 + a) * 4 + 3)], [name, x, y]);
    const CORNERS = [[0, 0], [959, 0], [0, 639], [959, 639]];
    const oneGrey = async (name) => { const c = await Promise.all(CORNERS.map(([x, y]) => px(name, x, y))); return c.every((rgb) => rgb[0] === rgb[1] && rgb[0] === rgb[2] && rgb[0] === c[0][0]) ? c[0][0] : null; };
    const pct = (v) => `${(v * 100).toFixed(1)}%`;

    await view(page, "board");
    await press(page, "vision-healthy");
    await keep("healthy");
    await press(page, "vision-healthy");
    check(await oneGrey("healthy") === null, "the healthy corridor's corners are not one grey: the checks below can fail");
    /* Where the eye looks, as scene.ts gives it: held below to the middle of the ink as drawn
       (`middleOf` is the middle of the box the ink fills: words are centred by their box, and
       "1 drop" has more ink on its right). */
    const GAZE = { board: [gazeOf("board").x, gazeOf("board").y], label: [gazeOf("label").x, gazeOf("label").y] };
    const middleOf = (name, x0, y0, x1, y1, ink) => page.evaluate(([n, a, c, e, f, kind]) => { const d = window.__kept[n]; let x0 = 960, x1 = -1, y0 = 640, y1 = -1, k = 0; for (let y = c; y < f; y += 1) for (let x = a; x < e; x += 1) { const i = (y * 960 + x) * 4; const hit = kind === "red" ? d[i] > 200 && d[i + 1] < 110 && d[i + 2] < 110 : d[i] < 90 && d[i + 1] < 90 && d[i + 2] < 110; if (hit) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); k += 1; } } return { x: (x0 + x1 + 1) / 2, y: (y0 + y1 + 1) / 2, n: k }; }, [name, x0, y0, x1, y1, ink]);
    /* How much of some ink a loss has taken: over the pixels that are that ink in the healthy
       picture, the mean share each has moved to the loss's grey (0 untouched, 1 gone). A
       count of pixels still red or still dark cannot tell half gone from gone. */
    const lostOf = (name, of, grey, x0, y0, x1, y1, ink) => page.evaluate(([n, o, g, a, c, e, f, kind]) => { const d = window.__kept[n], h = window.__kept[o]; let s = 0, k = 0; for (let y = c; y < f; y += 1) for (let x = a; x < e; x += 1) { const i = (y * 960 + x) * 4; const hit = kind === "red" ? h[i] > 200 && h[i + 1] < 110 && h[i + 2] < 110 : h[i] < 90 && h[i + 1] < 90 && h[i + 2] < 110; if (hit) { s += (d[i + 1] - h[i + 1]) / (g - h[i + 1]); k += 1; } } return s / k; }, [name, of, grey, x0, y0, x1, y1, ink]);
    {
      const m = await middleOf("healthy", 400, 232, 560, 276, "red");
      check(Math.abs(m.x - GAZE.board[0]) <= 2 && Math.abs(m.y - GAZE.board[1]) <= 2, "the point the eye looks at far away is the middle of the board's number", `the red's box is centred on ${m.x.toFixed(1)},${m.y.toFixed(1)} against ${GAZE.board}`);
    }

    await condition(page, "glaucoma");
    await keep("glaucoma");
    const early = await changed("glaucoma", "healthy");
    check(await painted(page) === "board:sideLoss" && early > 0.05 && early < 0.5 && await changed("glaucoma", "healthy", 60) < 0.2, `glaucoma's "lost first" changes a small part of the picture: it is close to the healthy one, and that is the lesson`, `${await painted(page)}, ${pct(early)} of the pixels`);
    console.log(`INFO: glaucoma changes ${pct(early)} of the board's pixels`);
    check(await line(page) === "Glaucoma. The queue board, far away: peripheral vision is lost first.", "the line is the sentence's words, with the stage", await line(page));
    check(await ledOf("glaucoma") === await ledOf("healthy") && (await px("glaucoma", 480, 120)).join() === (await px("healthy", 480, 120)).join() && (await px("glaucoma", 480, 520)).join() === (await px("healthy", 480, 520)).join(),
      "the board's number and the middle of the ceiling and of the floor are untouched");
    const corner = await px("glaucoma", 0, 0), was = await px("healthy", 0, 0);
    check(Math.max(...corner) - Math.min(...corner) <= 2 && corner.join() !== was.join(), "a corner, the furthest from the middle, has gone to grey", `${corner} from ${was}`);
    {
      const pl = await plateOf();
      check(pl.quotes.join("|") === "Peripheral vision is lost first; central/reading vision is spared until late, so it often goes unnoticed." && pl.marks.join() === "peripheral vision is lost first" && pl.labels.join() === pl.marks.join(), "its plate is the one sentence, and its one mark is its one switch", `${pl.quotes.join(" | ")} / ${pl.marks}`);
      check(await left() === "Not in the picture: it often goes unnoticed.", "the picture shows a loss; that the patient often does not notice it is said in words", await left());
    }
    await press(page, "vision-switch-sideLoss");
    check((await bytes(page)).hash === healthy.board, "with its switch off the picture is the healthy one, byte for byte");

    await condition(page, "advanced-glaucoma");
    await keep("tunnel");
    const late = await changed("tunnel", "healthy");
    check(await painted(page) === "board:tunnel" && late > 0.85, "advanced glaucoma is the tunnel: most of the picture is gone", `${await painted(page)}, ${pct(late)} of the pixels`);
    console.log(`INFO: the tunnel changes ${pct(late)} of the board's pixels`);
    check(await line(page) === "Advanced glaucoma. The queue board, far away: tunnel vision.", "the line is its own sentence's words", await line(page));
    const tunnelGrey = await oneGrey("tunnel");
    check(tunnelGrey !== null && tunnelGrey > 60 && tunnelGrey < 250, "what is lost is one even grey, as light as the day's corridor: not black, not a colour", String(tunnelGrey));
    check((await px("tunnel", 480, 320)).join() === (await px("healthy", 480, 320)).join() && await ledOf("tunnel") === await ledOf("healthy") && await lostOf("tunnel", "healthy", tunnelGrey, 400, 232, 560, 276, "red") === 0, "the middle keeps its own bytes, and the board's number, which the eye is looking at, is whole", `${await ledOf("tunnel")} of ${await ledOf("healthy")} red pixels`);
    {
      const pl = await plateOf();
      check(pl.quotes.join("|") === "Constricting isopters (tunnel vision) occur in retinitis pigmentosa and advanced glaucoma and should be flagged." && pl.marks.join() === "tunnel vision" && await left() === "", "its plate is the sentence that says tunnel vision, never glaucoma's \"lost first\"", `${pl.quotes.join(" | ")} / ${pl.marks}`);
    }
    const tunnelBoard = (await bytes(page)).hash;

    await condition(page, "retinitis-pigmentosa");
    check(await painted(page) === "board:tunnel" && (await bytes(page)).hash === tunnelBoard, "by day retinitis pigmentosa is the same tunnel, byte for byte (the notes give neither a measure)", await painted(page));
    check(await page.getAttribute(T("vision-switch-nightLoss"), "aria-disabled") === "true" && await switchSays("nightLoss") === "Night blindness not drawn here", "its night blindness is not drawn by day, and the switch says so", await switchSays("nightLoss"));
    await view(page, "night");
    await keep("rp");
    check(await painted(page) === "night:nightLoss tunnel", "at night it is night blindness and the tunnel", await painted(page));
    check(await line(page) === "Retinitis pigmentosa. The corridor at night: night blindness and tunnel vision.", "the line is the sentence's words for both", await line(page));
    const nightGrey = await oneGrey("rp");
    check(nightGrey !== null && nightGrey < tunnelGrey * 0.5 && nightGrey >= 8, "at night what is lost is the night's own dark grey: never a pale fog over a dark corridor, and not black", `${nightGrey} against the day's ${tunnelGrey}`);
    console.log(`INFO: the lost field's grey is ${tunnelGrey} by day and ${nightGrey} on the dimmed night`);
    await press(page, "vision-switch-tunnel");
    const dimOnly = (await bytes(page)).hash;
    check(dimOnly !== healthy.night && await line(page) === "Retinitis pigmentosa. The corridor at night: night blindness.", "the tunnel is its own part of the picture", await line(page));
    await press(page, "vision-switch-nightLoss");
    check((await bytes(page)).hash === healthy.night, "with both off the night is the healthy picture, byte for byte");
    await press(page, "vision-switch-tunnel");
    await press(page, "vision-switch-nightLoss");
    {
      const pl = await plateOf();
      check(pl.quotes.length === 1 && quotesOf("retinitis-pigmentosa").includes(pl.quotes[0]) && pl.marks.join() === "night blindness,tunnel vision" && pl.labels.join() === pl.marks.join(), "its plate is its one sentence with both effects marked", `${pl.quotes.join(" | ")} / ${pl.marks}`);
    }

    await condition(page, "dry-amd");
    check(await line(page) === "Dry age-related macular degeneration. The corridor at night: central vision loss.", "dry AMD's line is its own words", await line(page));
    await view(page, "board");
    await keep("centre");
    const middle = await changed("centre", "healthy");
    check(await painted(page) === "board:centreLoss" && middle > 0.03 && middle < 0.3, "dry AMD loses the middle of the picture and leaves the rest", `${await painted(page)}, ${pct(middle)} of the pixels`);
    console.log(`INFO: dry AMD changes ${pct(middle)} of the board's pixels`);
    const gone = await px("centre", ...GAZE.board);
    check(gone.every((v) => v === tunnelGrey), "what the eye looks at is the same even grey the tunnel's edge is", `${gone} against ${tunnelGrey}`);
    check((await px("centre", 480, 480)).join() === (await px("healthy", 480, 480)).join(), "and the floor under the board, nearer the middle of the frame than its edge, keeps its own bytes");
    check((await Promise.all(CORNERS.map(async ([x, y]) => (await px("centre", x, y)).join() === (await px("healthy", x, y)).join()))).every(Boolean) && await ledOf("centre") < 0.02 * await ledOf("healthy"), "the corners keep their own bytes, and most of the board's number is under the loss", `${await ledOf("centre")} of ${await ledOf("healthy")} red pixels`);
    {
      const numberLost = await lostOf("centre", "healthy", tunnelGrey, 400, 232, 560, 276, "red");
      check(numberLost > 0.99, "all of it: the number is what the eye is looking at, and none of its red is left", numberLost.toFixed(4));
      console.log(`INFO: dry AMD takes ${(numberLost * 100).toFixed(1)}% of the board's number`);
    }
    {
      const pl = await plateOf();
      check(pl.quotes.join("|") === "Dry AMD progresses slowly with gradual central vision loss" && pl.marks.join() === "central vision loss" && await left() === "", "its plate is the half of the sentence that is about dry AMD: wet AMD's distortion is never beside this picture", `${pl.quotes.join(" | ")} / ${pl.marks}`);
    }
    await view(page, "label");
    check(await painted(page) === "label:centreLoss" && (await bytes(page)).hash !== healthy.label, "up close the middle of the label is lost too: a field loss is drawn in every view", await painted(page));
    await keep("labelCentre");
    await press(page, "vision-switch-centreLoss");
    check((await bytes(page)).hash === healthy.label, "and with its switch off the label is the healthy picture, byte for byte");
    await keep("labelHealthy");
    await press(page, "vision-switch-centreLoss");
    {
      /* The label's three lines, each in its own band of rows; the eye is on the middle one. */
      const LINES = { first: [308, 346], middle: [354, 392], dose: [400, 440] };
      const m = await middleOf("labelHealthy", 330, LINES.middle[0], 630, LINES.middle[1], "ink");
      check(m.n > 300 && Math.abs(m.x - GAZE.label[0]) <= 2 && Math.abs(m.y - GAZE.label[1]) <= 2, "the point the eye looks at up close is the middle of the label's middle line", `${m.n} dark pixels in a box centred on ${m.x.toFixed(1)},${m.y.toFixed(1)} against ${GAZE.label}`);
      await condition(page, "advanced-glaucoma");
      await keep("labelTunnel");
      const labelGrey = await oneGrey("labelTunnel");
      check(await painted(page) === "label:tunnel" && labelGrey !== null && labelGrey > tunnelGrey, "the tunnel up close: what is lost is one grey, the pale label view's own", `${await painted(page)}, ${labelGrey}`);
      const lines = async (name) => Promise.all(Object.values(LINES).map(([y0, y1]) => lostOf(name, "labelHealthy", labelGrey, 330, y0, 630, y1, "ink")));
      const dry = await lines("labelCentre"), tun = await lines("labelTunnel");
      const says = (l) => l.map((v) => v.toFixed(3)).join(", ");
      check(dry[1] > 0.99, "dry AMD up close: the line the eye is on is gone", says(dry));
      check(dry[0] > 0.75 && dry[0] < 0.99 && dry[2] > 0.75 && dry[2] < 0.99, "and the lines above and below it are going, neither whole nor gone", says(dry));
      check(tun[1] === 0 && tun[0] === 0 && tun[2] < 0.02, "the tunnel up close is round the line the eye is on: that line and the one above are whole, and the longest line loses only its ends", says(tun));
      console.log(`INFO: of the label's three lines dry AMD takes ${says(dry)} and the tunnel ${says(tun)}`);
      await condition(page, "dry-amd");
    }
    await press(page, "vision-switch-centreLoss");

    /* ── Wet AMD: the middle of the picture is bent, and nothing of it is gone. ── */
    await condition(page, "wet-amd");
    check(await painted(page) === "label:distortion" && (await bytes(page)).hash !== healthy.label, "wet AMD bends the label up close: distortion is drawn in every view", await painted(page));
    await view(page, "night");
    check(await painted(page) === "night:distortion" && (await bytes(page)).hash !== healthy.night, "and the corridor at night", await painted(page));
    await view(page, "board");
    await keep("wet");
    const bent = await changed("wet", "healthy");
    check(await painted(page) === "board:distortion" && bent > 0.01 && bent < 0.3, "wet AMD changes the middle of the picture and leaves the rest", `${await painted(page)}, ${pct(bent)} of the pixels`);
    console.log(`INFO: wet AMD changes ${pct(bent)} of the board's pixels`);
    check(await line(page) === "Wet age-related macular degeneration. The queue board, far away: distortion.", "the line is its own sentence's word", await line(page));
    /* How far from the point the eye looks at the furthest changed pixel is, as a share of the way from the middle to a corner. */
    const rim = await page.evaluate(([gx, gy]) => { const p = window.__kept.wet, q = window.__kept.healthy; let far = 0; for (let y = 0; y < 640; y += 1) for (let x = 0; x < 960; x += 1) { const i = (y * 960 + x) * 4; if (p[i] !== q[i] || p[i + 1] !== q[i + 1] || p[i + 2] !== q[i + 2]) far = Math.max(far, Math.hypot(x + 0.5 - gx, y + 0.5 - gy) / Math.hypot(480, 320)); } return far; }, GAZE.board);
    check(rim > 0.15 && rim < 0.4, "every pixel it changes is round the point the eye looks at: further out the bytes are the healthy picture's", rim.toFixed(3));
    check(await ledOf("wet") > 0.8 * await ledOf("healthy") && await changed("wet", "healthy", 60) > 0.002, "the board's number is bent and still there: nothing is greyed, where dry AMD's loss covers most of it", `${await ledOf("wet")} of ${await ledOf("healthy")} red pixels`);
    check(await changed("wet", "centre") > 0.03, "and it is not dry AMD's picture");
    {
      const pl = await plateOf();
      check(pl.quotes.join("|") === "wet AMD tends to cause sudden distortion." && pl.marks.join() === "distortion" && pl.labels.join() === pl.marks.join(), "its plate is its own half of the card's sentence: dry AMD's loss is never beside this picture", `${pl.quotes.join(" | ")} / ${pl.marks}`);
      check(await left() === "", "\"sudden\" is on the plate in its sentence and makes no line of its own", await left());
    }
    await press(page, "vision-switch-distortion");
    check((await bytes(page)).hash === healthy.board, "with its switch off the board is the healthy picture, byte for byte");
    await view(page, "label");
  }

  await condition(page, "cataract");
  check(await left() === "", "the cataract's sentences name nothing the picture leaves out, so nothing is said");
  check(await painted(page) === "label:blur fade" && (await bytes(page)).hash !== near, "the cataract's label is its own picture (blur and faded colours, no glare: no lamp is in view)", await painted(page));

  /* ── 2 · the words ── */
  await view(page, "night");
  const words = await page.evaluate(() => ({
    line: document.querySelector('[data-testid="vision-line"]').textContent,
    role: document.querySelector('[data-testid="vision-line"]').getAttribute("role"),
    name: document.querySelector('[data-testid="vision-scene"]').getAttribute("aria-label"),
    sceneRole: document.querySelector('[data-testid="vision-scene"]').getAttribute("role"),
    labels: [...document.querySelectorAll('[data-testid="vision-switches"] .ct-label')].map((e) => e.textContent),
    marks: [...document.querySelectorAll('[data-testid="vision-plate"] mark')].map((e) => e.textContent),
    quotes: [...document.querySelectorAll('[data-testid="vision-plate"] blockquote')].map((e) => e.textContent),
    plate: document.querySelector('[data-testid="vision-plate"]').textContent,
    h1: document.querySelector("h1")?.textContent,
    group: document.querySelector('[data-testid="vision-switches"]').getAttribute("aria-label"),
  }));
  check(words.name === words.line && words.sceneRole === "img", "the picture's accessible name is the line, not \"a corridor\"", words.name);
  check(words.role === "status", "the line is a status, so a change is announced politely");
  check(words.line === "Cataract. The corridor at night: blur, glare, haloes, faded colours and poor night vision.", "the line is the sentence's words for each effect drawn", words.line);
  check(words.labels.length === 5 && words.labels.every((l) => words.marks.some((m) => m.toLowerCase() === l.toLowerCase())) && words.marks.every((m) => words.labels.some((l) => m.toLowerCase() === l.toLowerCase())), "every switch's label is a marked word on the plate, and every mark is a switch's label", `${words.labels} / ${words.marks}`);
  check(words.quotes.length > 0 && words.quotes.every((q) => quotesOf("cataract").includes(q)), "every sentence on the plate is one the ledger cites for cataract", words.quotes.join(" | "));
  check(words.plate.includes("Your notes say") && words.plate.includes("How each effect looks here, and how strong, is an illustration: your notes name it and do not describe it."), "the plate is headed \"Your notes say\" and says the look and the strength are an illustration");
  check(words.h1 === "Through their eyes" && words.group === "Effects: Cataract", "the screen has its heading, and the switches are grouped under the condition's name");
  await condition(page, "presbyopia");
  const pq = await page.$$eval(`${T("vision-plate")} blockquote`, (els) => els.map((e) => e.textContent));
  check(pq.length === 1 && quotesOf("presbyopia").includes(pq[0]) && !quotesOf("cataract").includes(pq[0]), "presbyopia's plate is presbyopia's own sentence", pq.join(" | "));
  check(await page.$$eval(`${T("vision-switches")} button`, (els) => els.length) === 1, "and it has the one switch the ledger gives it");
  await ctx.close();
}

/* ── 2b · retinal detachment, still: the picture reduced motion shows ── */
{
  const { ctx, page } = await open(1440, 900, false, { reducedMotion: "reduce" });
  const moving = () => page.getAttribute(T("vision-scene"), "data-moving");
  const keep = async (name) => { await settle(page); await page.evaluate((n) => { const el = document.querySelector('[data-testid="vision-scene"]'); (window.__kept ??= {})[n] = el.getContext("2d").getImageData(0, 0, 960, 640).data; }, name); };
  /* Of the pixels that differ between two kept pictures: how many, how many got darker and
     lighter, whether any gained a colour, and where the one that gained the most light is. */
  const diff = (a, c) => page.evaluate(([x, y]) => {
    const p = window.__kept[x], q = window.__kept[y];
    let n = 0, darker = 0, lighter = 0, tinted = 0, most = 0, mx = 0, my = 0;
    for (let i = 0; i < p.length; i += 4) {
      const d = [p[i] - q[i], p[i + 1] - q[i + 1], p[i + 2] - q[i + 2]];
      if (!d[0] && !d[1] && !d[2]) continue;
      n += 1;
      if (d.every((v) => v <= 0)) darker += 1;
      if (d.every((v) => v >= 0)) lighter += 1;
      if (Math.max(...d) - Math.min(...d) > 2 && p[i] < 255 && p[i + 1] < 255 && p[i + 2] < 255 && q[i] === q[i + 1] && q[i] === q[i + 2]) tinted += 1;
      if (d[0] + d[1] + d[2] > most) { most = d[0] + d[1] + d[2]; mx = (i / 4) % 960; my = Math.floor(i / 4 / 960); }
    }
    return { share: n / (p.length / 4), n, darker, lighter, tinted, mx, my };
  }, [a, c]);
  const px = (name, x, y) => page.evaluate(([n, a, c]) => [...window.__kept[n].slice((c * 960 + a) * 4, (c * 960 + a) * 4 + 3)], [name, x, y]);
  const ledOf = (name) => page.evaluate((n) => { const d = window.__kept[n]; let red = 0; for (let y = 232; y < 276; y += 1) for (let x = 400; x < 560; x += 1) { const i = (y * 960 + x) * 4; if (d[i] > 200 && d[i + 1] < 110 && d[i + 2] < 110) red += 1; } return red; }, name);
  const pct = (v) => `${(v * 100).toFixed(1)}%`;

  await press(page, "vision-healthy");
  await keep("healthy");
  const healthyBoard = (await bytes(page)).hash;
  await condition(page, "retinal-detachment");
  check(await painted(page) === "board:curtain floaters flashes", "retinal detachment has its three signs on together", await painted(page));
  check(await moving() === "false" && await paintsIn(page, 600) === 0, "with reduced motion there is no loop: nothing is painted again", await moving());
  check(await line(page) === "Retinal detachment. The queue board, far away: flashes, floaters and curtain.", "the line names the three in the card's order", await line(page));
  await keep("all");
  const stillBoard = (await bytes(page)).hash;
  await page.waitForTimeout(700);
  check((await bytes(page)).hash === stillBoard, "and the picture is still: the same bytes most of a second later");
  {
    const quotes = await page.$$eval(`${T("vision-plate")} blockquote`, (els) => els.map((e) => e.textContent));
    const marks = await page.$$eval(`${T("vision-plate")} mark`, (els) => els.map((e) => e.textContent.toLowerCase()));
    const labels = await page.$$eval(`${T("vision-switches")} .ct-label`, (els) => els.map((e) => e.textContent.toLowerCase()));
    check(quotes.join("|") === "Flashes, floaters and a progressing shadow/curtain are classic warning signs of retinal detachment.|A painless progressing curtain with peripheral loss suggests retinal detachment needing urgent referral.", "its plate is the card's sentence and the one that says painless and urgent", quotes.join(" | "));
    check(labels.join() === "flashes,floaters,curtain" && marks.join() === "flashes,floaters,curtain,curtain", "its three switches are the marked words, and the curtain is marked in both sentences", `${labels} / ${marks}`);
    const left = await page.$$eval(T("vision-left"), (els) => els.map((e) => e.textContent).join("|"));
    check(left === "Not in the picture: painless and progressing.", "that nothing hurts, and that the curtain advances, are said in words", left);
    const note = await page.$$eval(T("vision-still"), (els) => els.map((e) => e.textContent.trim()).join("|"));
    check(note === "Reduced motion is on: the flashes and the floaters are shown still.", "the plate says the picture is a still one: a flash that stays could be taken for a lamp", note);
  }

  /* Each switch is its own part of the picture. */
  await press(page, "vision-switch-flashes");
  await press(page, "vision-switch-floaters");
  await keep("curtain");
  check(await painted(page) === "board:curtain" && await moving() === "false", "the curtain alone", await painted(page));
  const curtain = await diff("curtain", "healthy");
  const side = [await px("curtain", 0, 0), await px("curtain", 0, 639), await px("curtain", 30, 320), await px("curtain", 60, 100)];
  check(side.every((rgb) => rgb[0] === rgb[1] && rgb[0] === rgb[2] && rgb[0] === side[0][0]) && side[0][0] > 60 && side[0][0] < 250, "the left of the picture is one even grey, the lost field's: it comes across upright, and it is not black", side.join(" / "));
  const past = await page.evaluate(() => { const p = window.__kept.curtain, q = window.__kept.healthy; let n = 0; for (let y = 0; y < 640; y += 1) for (let x = Math.ceil(960 * 0.31); x < 960; x += 1) { const i = (y * 960 + x) * 4; if (p[i] !== q[i] || p[i + 1] !== q[i + 1] || p[i + 2] !== q[i + 2]) n += 1; } return n; });
  check(past === 0, "from a third of the way across, every byte is the healthy picture's", `${past} differ`);
  check(curtain.share > 0.12 && curtain.share < 0.31, "the curtain is over the side of the picture and most of it is left", pct(curtain.share));
  check(await ledOf("curtain") === await ledOf("healthy") && await ledOf("healthy") > 300, "the board's number is untouched: no sentence says the centre is lost", `${await ledOf("curtain")} of ${await ledOf("healthy")} red pixels`);
  console.log(`INFO: the curtain changes ${pct(curtain.share)} of the board's pixels`);

  await press(page, "vision-switch-curtain");
  check((await bytes(page)).hash === healthyBoard && await line(page) === "Retinal detachment. The queue board, far away: clear. Every effect here is switched off.", "with all three off the board is the healthy picture, byte for byte", await line(page));
  await press(page, "vision-switch-floaters");
  await keep("floaters");
  const specks = await diff("floaters", "healthy");
  check(await painted(page) === "board:floaters" && specks.n > 0 && specks.darker === specks.n, "floaters only dim what is behind them: every pixel they change is darker", `${specks.darker} of ${specks.n}`);
  check(specks.share > 0.002 && specks.share < 0.08 && specks.tinted === 0, "they are small and add no colour: almost all of the picture is untouched", `${pct(specks.share)}, ${specks.tinted} tinted`);
  console.log(`INFO: the floaters change ${pct(specks.share)} of the board's pixels`);
  await press(page, "vision-switch-floaters");
  await press(page, "vision-switch-flashes");
  await keep("flash");
  const flash = await diff("flash", "healthy");
  check(await painted(page) === "board:flashes" && flash.n > 0 && flash.lighter === flash.n && flash.tinted === 0, "a flash only adds light, and the light is white: every pixel it changes is lighter, and a grey one stays grey", `${flash.lighter} of ${flash.n}, ${flash.tinted} tinted`);
  await press(page, "vision-switch-flashes");
  check(await page.$(T("vision-still")) === null, "with nothing that moves drawn, the plate does not say anything is shown still");
  await press(page, "vision-switch-flashes");
  check(flash.share > 0.003 && flash.share < 0.05 && Math.min(flash.mx, 959 - flash.mx, flash.my, 639 - flash.my) < 64 && flash.mx > 0.4 * 960, "it is a small light at an edge of the picture, in the part the curtain has left, never the whole of it", `${pct(flash.share)}, brightest at ${flash.mx},${flash.my}`);
  console.log(`INFO: a flash at its brightest changes ${pct(flash.share)} of the board's pixels`);
  await press(page, "vision-switch-floaters");
  await press(page, "vision-switch-curtain");
  check((await bytes(page)).hash === stillBoard, "and all three back on is the picture it opened with");
  for (const v of ["label", "night"]) {
    await view(page, v);
    const h = (await bytes(page)).hash;
    check(await painted(page) === `${v}:curtain floaters flashes` && await moving() === "false", `the three are drawn in the ${v} view too, still`, await painted(page));
    /* Each of the three is its own part of this view's picture too. */
    for (const k of ["flashes", "floaters", "curtain"]) {
      await press(page, `vision-switch-${k}`);
      check((await bytes(page)).hash !== h, `${v}: switching the ${k} off changes the picture`);
      await press(page, `vision-switch-${k}`);
    }
    check((await bytes(page)).hash === h, `${v}: and all back on is the same picture`);
  }
  /* The curtain at night is one grey from top to foot. (That a floater under it is not drawn
     is vision_logic's to hold: in the still moment none happens to be there.) */
  await keep("night");
  const nightSide = await page.evaluate(() => { const d = window.__kept.night, seen = new Set(); for (let y = 0; y < 640; y += 1) for (let x = 0; x < 90; x += 1) { const i = (y * 960 + x) * 4; seen.add(`${d[i]},${d[i + 1]},${d[i + 2]}`); } return [...seen]; });
  check(nightSide.length === 1 && Number(nightSide[0].split(",")[0]) < 100, "the left of the night is one dark grey, the dimmed picture's own", nightSide.slice(0, 4).join(" / "));
  await ctx.close();
}

/* ── 3 · the keyboard ── */
{
  const { ctx, page } = await open(1440, 900, false);
  const checked = (group) => page.getAttribute(`${T(group)} [aria-checked="true"]`, "data-value");
  const focused = () => page.evaluate(() => document.activeElement?.dataset.value ?? document.activeElement?.dataset.testid);
  await page.focus(`${T("vision-views")} [aria-checked="true"]`);
  await page.keyboard.press("ArrowRight");
  check(await checked("vision-views") === "label" && await focused() === "label", "Right arrow chooses the next view and takes the focus with it");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  check(await checked("vision-views") === "night", "Left arrow from the first view wraps to the last");
  await settle(page);
  check((await painted(page)).startsWith("night:"), "and the picture follows the keyboard", await painted(page));
  check(await page.$$eval(`${T("vision-views")} [role="radio"]`, (els) => els.filter((e) => e.tabIndex === 0).length) === 1, "one stop in the tab order for the whole group");
  await page.keyboard.press("Tab");
  check(await focused() === "vision-healthy", "Tab goes from the views to the healthy eye");
  await page.keyboard.press("Space");
  check(await pressed(page, "vision-healthy") === "true", "Space turns the healthy eye on");
  await page.keyboard.press("Space");
  check(await pressed(page, "vision-healthy") === "false", "and off again: it is a toggle, never a hold");
  await page.keyboard.press("Tab");
  check(await focused() === "vision-drill-door", "then the door to the drill, which is beside it");
  await page.keyboard.press("Tab");
  check(await focused() === "vision-switch-blur", "then the first switch");
  await page.keyboard.press("Space");
  check(await pressed(page, "vision-switch-blur") === "false", "Space flips a switch");
  await page.focus(`${T("vision-conditions")} [aria-checked="true"]`);
  await page.keyboard.press("ArrowDown");
  check(await checked("vision-conditions") === "presbyopia", "Down arrow chooses the next condition");
  check(await page.$$eval(`${T("vision-root")} [role="radiogroup"]`, (els) => els.map((e) => e.getAttribute("aria-label")).join()) === "View,Condition", "both radio groups are named");
  /* On and off differ by more than colour: a tick in the box, a filled dot. */
  await condition(page, "cataract");
  const shape = await page.evaluate(() => ({
    on: !!document.querySelector('[data-testid="vision-switch-fade"] svg'),
    dotOn: getComputedStyle(document.querySelector('[data-testid="vision-conditions"] [aria-checked="true"] .vs-radio__dot')).borderTopWidth,
    dotOff: getComputedStyle(document.querySelector('[data-testid="vision-conditions"] [aria-checked="false"] .vs-radio__dot')).borderTopWidth,
  }));
  await press(page, "vision-switch-fade");
  const off = await page.evaluate(() => !!document.querySelector('[data-testid="vision-switch-fade"] svg'));
  check(shape.on && !off, "a switch that is on holds a tick, and one that is off holds none");
  check(shape.dotOn === "7px" && shape.dotOff === "2px", "the chosen radio's dot is filled by its own border (forced colours keep it), the others are hollow", `${shape.dotOn} / ${shape.dotOff}`);
  await ctx.close();
}

/* ── 4 · the fold, at every size ── */
const SIZES = [
  { tag: "phone 390x844", w: 390, h: 844 },
  { tag: "phone less the browser's bars 390x664", w: 390, h: 664 },
  { tag: "small phone 360x640", w: 360, h: 640 },
  { tag: "smallest phone 320x568", w: 320, h: 568 },
  { tag: "phone on its side 844x390", w: 844, h: 390 },
  { tag: "short phone on its side 740x360", w: 740, h: 360 },
  { tag: "phone on its side 667x375", w: 667, h: 375 },
  { tag: "tablet 820x1180", w: 820, h: 1180 },
  { tag: "laptop 1440x900", w: 1440, h: 900, fine: true },
];
for (const s of SIZES) {
  const { ctx, page } = await open(s.w, s.h, !s.fine);
  await view(page, "night"); // the cataract's longest row of switches and longest line
  const m = await page.evaluate(() => {
    const box = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, h: r.height }; };
    const nav = box('[data-testid="game-nav"]');
    const panel = document.querySelector('[data-testid="vision-panel"]');
    /* The tab bar lies across the bottom on a phone held upright and down the side otherwise. */
    const bar = nav.w > nav.h;
    return {
      fold: bar ? nav.top : window.innerHeight, left: bar ? 0 : nav.right,
      doc: [document.documentElement.scrollHeight, window.innerHeight, document.documentElement.scrollWidth, window.innerWidth],
      scene: box('[data-testid="vision-scene"]'), views: box('[data-testid="vision-views"]'), healthy: box('[data-testid="vision-healthy"]'),
      panel: { ...box('[data-testid="vision-panel"]'), scrolls: panel.scrollHeight > panel.clientHeight + 4, more: panel.dataset.more },
      line: box('[data-testid="vision-line"]'),
      small: [...document.querySelectorAll('[data-testid="vision-root"] button')].map((e) => e.getBoundingClientRect()).filter((r) => r.width < 44 || r.height < 44).length,
      wide: [...document.querySelectorAll('[data-testid="vision-root"] *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 0.5).length,
      tabs: document.querySelectorAll('[data-testid="game-nav"] a').length,
    };
  });
  check(m.doc[0] <= m.doc[1] && m.doc[2] <= m.doc[3], `${s.tag}: the page does not scroll, down or sideways`, m.doc.join(","));
  const above = ["scene", "views", "healthy"].filter((k) => m[k].bottom > m.fold - 5 || m[k].top < 0 || m[k].left < m.left - 0.5);
  check(above.length === 0, `${s.tag}: the picture, the views and the healthy eye are above the tab bar (y ${Math.round(m.fold)})`, above.map((k) => `${k} ${Math.round(m[k].top)}-${Math.round(m[k].bottom)}`).join(", "));
  check(m.scene.w >= 200 && Math.abs(m.scene.w / m.scene.h - 1.5) < 0.02, `${s.tag}: the picture keeps its shape and is at least 200px wide (${Math.round(m.scene.w)}x${Math.round(m.scene.h)})`);
  check(m.panel.bottom <= m.fold + 0.5 && m.line.top >= m.panel.top - 0.5 && m.line.bottom <= m.fold - 5, `${s.tag}: the line is on screen, above the tab bar`, `line ${Math.round(m.line.top)}-${Math.round(m.line.bottom)}, panel ends ${Math.round(m.panel.bottom)}`);
  check(m.wide === 0, `${s.tag}: nothing reaches past the right edge`);
  /* Every view of every condition: no label is cut to an ellipsis or runs out of its own
     control (the board and the label give switches their "not drawn here", and a condition's
     name can be longer than the row), and the box's fade follows what is in it. */
  const cut = [], stale = [];
  for (const [c, v] of [...CONDITIONS.flatMap((id) => VIEWS.map((vw) => [id, vw])), ["cataract", "night"]]) {
    await condition(page, c);
    await view(page, v);
    const r = await page.evaluate(() => {
      const p = document.querySelector('[data-testid="vision-panel"]');
      const out = (e) => { const a = e.getBoundingClientRect(), b = e.closest("button").getBoundingClientRect(), w = e.closest("button").querySelector(".vs-toggle__away")?.getBoundingClientRect(); return w && (w.right > b.right + 0.5 || w.bottom > b.bottom + 0.5) || a.right > b.right + 0.5 || a.bottom > b.bottom + 0.5 || b.right > p.getBoundingClientRect().right + 0.5 && p.contains(e); };
      return {
        cut: [...document.querySelectorAll('[data-testid="vision-root"] .ct-label')].filter((e) => e.scrollWidth > e.clientWidth || out(e)).map((e) => e.textContent)
          /* and no row is pushed wider than the box's own room by a name that will not fold */
          .concat([...p.children].filter((e) => e.getBoundingClientRect().right > p.getBoundingClientRect().right - parseFloat(getComputedStyle(p).paddingRight) + 0.5).map((e) => `row ${e.dataset.testid}`)),
        scrolls: p.scrollTop + p.clientHeight < p.scrollHeight - 4, more: p.dataset.more,
      };
    });
    cut.push(...r.cut.map((t) => `${c}/${v}: ${t}`));
    if (String(r.scrolls) !== r.more) stale.push(`${c}/${v}: scrolls ${r.scrolls}, data-more ${r.more}`);
  }
  check(cut.length === 0, `${s.tag}: no label is cut short or out of its control in any view of any condition`, cut.join("; "));
  check(stale.length === 0, `${s.tag}: the fade follows the box's contents through every view and condition`, stale.join("; "));
  if (!s.fine) check(m.small === 0, `${s.tag}: every control is at least 44px`, `${m.small} smaller`);
  check(m.tabs === 6, `${s.tag}: six tabs`, String(m.tabs));
  check(String(m.panel.scrolls) === m.panel.more, `${s.tag}: the words' box shows that it scrolls exactly when it does (scrolls ${m.panel.scrolls})`, `data-more ${m.panel.more}`);
  if (m.panel.scrolls) {
    /* The walk above pressed controls at the box's foot, so start from its head again. */
    await page.evaluate(() => { document.querySelector('[data-testid="vision-panel"]').scrollTop = 0; });
    await page.waitForFunction(() => document.querySelector('[data-testid="vision-panel"]').dataset.more === "true");
    const mask = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="vision-panel"]')).maskImage);
    check(mask.includes("gradient"), `${s.tag}: its foot fades while there is more below`, mask);
    /* The last control comes above the tab bar by scrolling the box alone. */
    await page.locator(`${T("vision-conditions")} [role="radio"]`).last().scrollIntoViewIfNeeded();
    await page.evaluate(() => { const p = document.querySelector('[data-testid="vision-panel"]'); p.scrollTop = p.scrollHeight; });
    await page.waitForFunction(() => document.querySelector('[data-testid="vision-panel"]').dataset.more === "false");
    const end = await page.evaluate(() => {
      const r = document.querySelector('[data-testid="vision-conditions"]').getBoundingClientRect();
      return { bottom: r.bottom, pageY: window.scrollY, mask: getComputedStyle(document.querySelector('[data-testid="vision-panel"]')).maskImage };
    });
    check(end.bottom <= m.fold + 0.5 && end.pageY === 0, `${s.tag}: the conditions come above the tab bar by scrolling the box, and the page stays put`, `ends ${Math.round(end.bottom)}`);
    check(end.mask === "none", `${s.tag}: at the end the fade is gone`, end.mask);
  }
  await ctx.close();
}
/* Staff have a seventh tab, Admin. Every one of the seven is whole and on screen, across the
   bottom of the narrowest phone and down the side of the shortest (where seven at the old
   50px were taller than the screen, and Admin was cut off). */
for (const [w, h] of [[320, 568], [390, 844], [740, 360], [667, 375], [844, 390]]) {
  const { ctx, page } = await open(w, h, true, {}, admin);
  const tabs = await page.evaluate(() => [...document.querySelectorAll('[data-testid="game-nav"] a')].map((a) => {
    const r = a.getBoundingClientRect();
    return { name: a.textContent, w: r.width, h: r.height, in: r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight + 0.5 && r.right <= window.innerWidth + 0.5 };
  }));
  const bad = tabs.filter((t) => !t.in || t.w < 44 || t.h < 44);
  check(tabs.length === 7 && tabs.at(-1).name === "Admin" && bad.length === 0, `staff ${w}x${h}: seven tabs, each whole, on screen and at least 44px`, bad.map((t) => `${t.name} ${Math.round(t.w)}x${Math.round(t.h)} on screen ${t.in}`).join(", "));
  await ctx.close();
}
/* At 200% zoom on a laptop (720x450 of CSS pixels) everything is still reachable. */
{
  const { ctx, page } = await open(720, 450, false);
  const m = await page.evaluate(() => ({ doc: [document.documentElement.scrollHeight, window.innerHeight, document.documentElement.scrollWidth, window.innerWidth], line: document.querySelector('[data-testid="vision-line"]').getBoundingClientRect().bottom }));
  check(m.doc[0] <= m.doc[1] && m.doc[2] <= m.doc[3] && m.line <= 450, "at 200% zoom the page still does not scroll and the line is on screen", JSON.stringify(m));
  /* The longest names, where the column is narrowest: whole, on as many lines as they need. */
  const names = await page.$$eval('[data-testid="vision-conditions"] .ct-label', (els) => els.map((e) => {
    const a = e.getBoundingClientRect(), g = e.closest('[role="radiogroup"]').getBoundingClientRect();
    return { text: e.textContent, cut: e.scrollWidth > e.clientWidth || getComputedStyle(e).textOverflow === "ellipsis" && getComputedStyle(e).overflow !== "visible", out: a.right > g.right + 0.5 || a.left < g.left - 0.5 };
  }));
  check(names.length === CONDITIONS.length && names.every((n) => !n.cut && !n.out), "at 200% zoom every condition's name is whole and inside its group", names.filter((n) => n.cut || n.out).map((n) => n.text).join(", "));
  await ctx.close();
}

/* ── 5 · no loop for a picture with nothing that moves, and a repaint is quick on a slow phone ── */
for (const motion of ["no-preference", "reduce"]) {
  const { ctx, page } = await open(390, 844, true, { reducedMotion: motion });
  await view(page, "night");
  await page.waitForTimeout(600);
  const running = await page.evaluate(() => document.querySelector('[data-testid="vision-root"]').getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
  check(running === 0, `motion ${motion}: nothing on the screen is animating at rest`, String(running));
  check(await page.getAttribute(T("vision-scene"), "data-moving") === "false" && await paintsIn(page, 500) === 0, `motion ${motion}: the cataract's picture has no loop, and is not painted again`);
  if (motion === "no-preference") {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    /* The one slow step: the first time a view is blurred. The label view has not been yet. */
    const first = await page.evaluate(() => new Promise((resolve) => {
      const el = document.querySelector('[data-testid="vision-scene"]');
      const t0 = performance.now();
      new MutationObserver((_, o) => { if (el.dataset.painted.startsWith("label:")) { o.disconnect(); resolve(performance.now() - t0); } }).observe(el, { attributes: true });
      document.querySelector('[data-testid="vision-views"] [data-value="label"]').click();
    }));
    console.log(`INFO: the first blurred picture of a view at 4x CPU slowdown takes ${Math.round(first)} ms`);
    check(first < 1500, "a view's first blurred picture is painted in under a second and a half at 4x CPU slowdown", `${Math.round(first)} ms`);
    await view(page, "night");
    const times = [];
    for (let i = 0; i < 6; i += 1) {
      times.push(await page.evaluate(() => new Promise((resolve) => {
        const el = document.querySelector('[data-testid="vision-scene"]');
        const was = el.dataset.painted;
        const t0 = performance.now();
        new MutationObserver((_, o) => { if (el.dataset.painted !== was) { o.disconnect(); resolve(performance.now() - t0); } }).observe(el, { attributes: true });
        document.querySelector('[data-testid="vision-switch-fade"]').click();
      })));
    }
    /* A field loss reads the whole picture for its grey and writes most of it: the tunnel on
       the dimmed night is the most a switch can ask for. */
    await condition(page, "retinitis-pigmentosa");
    const field = [];
    for (let i = 0; i < 4; i += 1) {
      field.push(await page.evaluate(() => new Promise((resolve) => {
        const el = document.querySelector('[data-testid="vision-scene"]');
        const was = el.dataset.painted;
        const t0 = performance.now();
        new MutationObserver((_, o) => { if (el.dataset.painted !== was) { o.disconnect(); resolve(performance.now() - t0); } }).observe(el, { attributes: true });
        document.querySelector('[data-testid="vision-switch-tunnel"]').click();
      })));
    }
    console.log(`INFO: a repaint of the tunnel at night at 4x CPU slowdown takes ${field.map((t) => Math.round(t)).join(", ")} ms`);
    check(Math.max(...field) < 500, "and a field loss repaints in under half a second too", `${Math.round(Math.max(...field))} ms`);
    /* Distortion copies the picture and takes the middle of it again, pixel by pixel. */
    await condition(page, "wet-amd");
    const warp = [];
    for (let i = 0; i < 4; i += 1) {
      warp.push(await page.evaluate(() => new Promise((resolve) => {
        const el = document.querySelector('[data-testid="vision-scene"]');
        const was = el.dataset.painted;
        const t0 = performance.now();
        new MutationObserver((_, o) => { if (el.dataset.painted !== was) { o.disconnect(); resolve(performance.now() - t0); } }).observe(el, { attributes: true });
        document.querySelector('[data-testid="vision-switch-distortion"]').click();
      })));
    }
    console.log(`INFO: switching the distortion off and on at night at 4x CPU slowdown takes ${warp.map((t) => Math.round(t)).join(", ")} ms`);
    check(Math.max(...warp) < 500, "and so does the distortion", `${Math.round(Math.max(...warp))} ms`);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    const worst = Math.max(...times);
    console.log(`INFO: a repaint of the night view at 4x CPU slowdown takes ${times.map((t) => Math.round(t)).join(", ")} ms`);
    check(worst < 500, "after that a switch repaints the picture in under half a second at 4x CPU slowdown", `${Math.round(worst)} ms`);
  }
  await ctx.close();
}

/* ── 6 · retinal detachment, moving ── */
{
  const { ctx, page } = await open(390, 844, true);
  const moving = () => page.getAttribute(T("vision-scene"), "data-moving");
  const hashNow = () => page.evaluate(() => { const el = document.querySelector('[data-testid="vision-scene"]'); const d = el.getContext("2d").getImageData(0, 0, 960, 640).data; let h = 2166136261; for (let i = 0; i < d.length; i += 1) h = Math.imul(h ^ d[i], 16777619); return h >>> 0; });
  /* First the still picture of this very page, to come back to: a phone's context and a
     laptop's do not draw the corridor's words to the same bytes on every machine (CI's did
     not), so the picture section 2b kept is no measure here. */
  await page.emulateMedia({ reducedMotion: "reduce" });
  await condition(page, "retinal-detachment");
  await page.waitForFunction(() => document.querySelector('[data-testid="vision-scene"]').dataset.moving === "false");
  const stillBoard = (await bytes(page)).hash;
  check(await paintsIn(page, 400) === 0 && (await bytes(page)).hash === stillBoard, "on a phone with reduced motion the three are drawn still");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForFunction(() => document.querySelector('[data-testid="vision-scene"]').dataset.moving === "true");
  check(await painted(page) === "board:curtain floaters flashes", "with motion welcome again, the three are on and the picture moves", await painted(page));
  check(await page.$(T("vision-still")) === null, "and the plate does not say the picture is still");
  const a = await hashNow();
  await page.waitForTimeout(900);
  check(await hashNow() !== a, "the floaters drift: most of a second later the picture is another one");
  check(await page.evaluate(() => document.querySelector('[data-testid="vision-root"]').getAnimations({ subtree: true }).filter((x) => x.playState === "running").length) === 0, "and nothing else on the screen is animating");

  /* The flashes alone, for eleven seconds: when each starts, how long it lasts, which side. */
  await press(page, "vision-switch-curtain");
  await press(page, "vision-switch-floaters");
  check(await moving() === "true" && await painted(page) === "board:flashes", "the flashes alone still move", await painted(page));
  const seen = await page.evaluate(() => new Promise((resolve) => {
    const ctx2 = document.querySelector('[data-testid="vision-scene"]').getContext("2d");
    const base = ctx2.getImageData(0, 0, 960, 640).data; // may hold a flash: the darkest reading of each pixel is the healthy one
    const dark = new Float32Array(960 * 640).fill(765);
    const frames = [];
    const t0 = performance.now();
    (function look(now) {
      const d = ctx2.getImageData(0, 0, 960, 640).data;
      let lit = 0, sx = 0;
      for (let j = 0; j < dark.length; j += 97) { // a pixel in 97 is plenty to see a light this size
        const v = d[j * 4] + d[j * 4 + 1] + d[j * 4 + 2];
        if (v < dark[j]) dark[j] = v;
        if (v > dark[j] + 45) { lit += 1; sx += j % 960; }
      }
      frames.push({ t: (now - t0) / 1000, lit, x: lit ? sx / lit : 0 });
      if (now - t0 < 11000) requestAnimationFrame(look); else resolve(frames);
    })(t0);
  }));
  {
    /* The first second teaches the reader what dark is; a flash is a run of lit frames after it. */
    const runs = [];
    let run = null;
    for (const f of seen.filter((x) => x.t > 1)) {
      if (f.lit > 8) { run ??= { start: f.t, end: f.t, x: f.x, most: 0 }; run.end = f.t; if (f.lit > run.most) { run.most = f.lit; run.x = f.x; } }
      else if (run) { runs.push(run); run = null; }
    }
    const gaps = runs.slice(1).map((r, i) => r.start - runs[i].start);
    const fps = seen.length / seen.at(-1).t;
    console.log(`INFO: ${runs.length} flashes in ten seconds at ${fps.toFixed(0)} frames a second; they start ${runs.map((r) => r.start.toFixed(1)).join(", ")} s in and last ${runs.map((r) => Math.round((r.end - r.start) * 1000)).join(", ")} ms`);
    check(runs.length >= 3 && runs.length <= 6, "flashes keep coming: three to six in ten seconds", String(runs.length));
    check(gaps.length > 0 && Math.min(...gaps) >= 1, "never two in one second (the lock's floor is three a second)", gaps.map((g) => g.toFixed(2)).join(", "));
    check(runs.every((r) => r.end - r.start <= 0.45), "each is brief: under half a second", runs.map((r) => (r.end - r.start).toFixed(2)).join(", "));
    check(runs.every((r) => r.x > 0.4 * 960) && Math.max(...runs.map((r) => r.x)) - Math.min(...runs.map((r) => r.x)) > 150, "now at one edge, now at another, and always in the part of the field that is left", runs.map((r) => Math.round(r.x)).join(", "));
    const dark = seen.filter((f) => f.t > 1 && f.lit === 0).length / seen.filter((f) => f.t > 1).length;
    check(dark > 0.8, "and most of the time there is none", `${(dark * 100).toFixed(0)}% of frames`);
  }

  /* The loop stops when nothing that moves is drawn, and comes back with it. */
  await press(page, "vision-switch-flashes");
  check(await moving() === "false" && await painted(page) === "board:", "with the flashes and the floaters off there is no loop", await painted(page));
  await press(page, "vision-switch-curtain");
  const curtainOnly = await hashNow();
  await page.waitForTimeout(500);
  check(await moving() === "false" && await hashNow() === curtainOnly && await paintsIn(page, 500) === 0, "the curtain alone is a still picture, painted once");
  await press(page, "vision-switch-floaters");
  await press(page, "vision-switch-flashes");
  check(await moving() === "true", "switching them back on starts it again");
  await press(page, "vision-healthy");
  const healthyNow = await hashNow();
  await page.waitForTimeout(400);
  check(await moving() === "false" && await hashNow() === healthyNow && await paintsIn(page, 400) === 0, "the healthy eye is still, and nothing is painted");
  await press(page, "vision-healthy");
  await condition(page, "cataract");
  check(await moving() === "false", "and so is another condition");
  await condition(page, "retinal-detachment");
  check(await moving() === "true", "coming back to retinal detachment moves again");

  /* 24 frames a second at 4x CPU slowdown with all three on (criterion 8). */
  {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.waitForTimeout(500);
    const paints = await paintsIn(page, 3000);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    console.log(`INFO: at 4x CPU slowdown the moving picture is painted ${(paints / 3).toFixed(1)} times a second`);
    check(paints / 3 >= 24, "the moving picture holds 24 frames a second at 4x CPU slowdown", `${(paints / 3).toFixed(1)} a second`);
    const free = await paintsIn(page, 2000);
    check(free / 2 <= 66, "and one loop paints it, once a frame: never two at once", `${(free / 2).toFixed(1)} a second`);
  }

  /* A switch pressed again and again does not bring the flashes any faster: one clock runs
     through every choice. Seven presses a second on the floaters for four seconds, watching
     the four places a flash can be. */
  {
    const starts = await page.evaluate(() => new Promise((resolve) => {
      const ctx2 = document.querySelector('[data-testid="vision-scene"]').getContext("2d");
      const SPOTS = [[940, 384], [595, 628], [936, 141], [403, 628]];
      const read = () => SPOTS.map(([x, y]) => { const d = ctx2.getImageData(x, y, 1, 1).data; return d[0] + d[1] + d[2]; });
      const dark = read().map(() => 765);
      const out = [];
      let lit = false;
      const t0 = performance.now();
      const presser = setInterval(() => document.querySelector('[data-testid="vision-switch-floaters"]').click(), 140);
      (function look(now) {
        const v = read();
        v.forEach((s, i) => { if (s < dark[i]) dark[i] = s; });
        const on = now - t0 > 600 && v.some((s, i) => s > dark[i] + 100);
        if (on && !lit) out.push((now - t0) / 1000);
        lit = on;
        if (now - t0 < 4600) requestAnimationFrame(look); else { clearInterval(presser); resolve(out); }
      })(t0);
    }));
    await settle(page);
    const gaps = starts.slice(1).map((t, i) => t - starts[i]);
    console.log(`INFO: with a switch pressed seven times a second, flashes start ${starts.map((t) => t.toFixed(1)).join(", ")} s in`);
    check(starts.length >= 1 && starts.length <= 3 && gaps.every((g) => g >= 1), "pressing a switch again and again brings no extra flash: still never two in a second", starts.map((t) => t.toFixed(2)).join(", "));
    if (await pressed(page, "vision-switch-floaters") === "false") await press(page, "vision-switch-floaters");
  }

  /* Reduced motion, asked for while it runs: the app's own switch, then the system's. */
  const was = await page.evaluate(() => document.documentElement.dataset.motion ?? null);
  await page.evaluate(() => { document.documentElement.dataset.motion = "reduce"; });
  await page.waitForFunction(() => document.querySelector('[data-testid="vision-scene"]').dataset.moving === "false");
  check(await painted(page) === "board:curtain floaters flashes" && (await bytes(page)).hash === stillBoard && await paintsIn(page, 400) === 0, "the app's own reduced-motion switch stops the loop on the still picture, byte for byte", await painted(page));
  await page.evaluate((v) => { if (v === null) delete document.documentElement.dataset.motion; else document.documentElement.dataset.motion = v; }, was);
  await page.waitForFunction(() => document.querySelector('[data-testid="vision-scene"]').dataset.moving === "true");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => document.querySelector('[data-testid="vision-scene"]').dataset.moving === "false");
  const calm = (await bytes(page)).hash;
  await page.waitForTimeout(500);
  check(calm === stillBoard && await hashNow() === calm, "and so does the system's setting, changed while the screen is open", await painted(page));
  await ctx.close();
}

/* ── 7 · the drill ── */
const OFFERED_C = CONDITIONS.map((id) => ledger.conditions.find((c) => c.id === id));
const cOf = (id) => ledger.conditions.find((c) => c.id === id);
/* What the drill has on screen, read whole. */
const drillNow = (page) => page.evaluate(() => {
  const q = (id) => document.querySelector(`[data-testid="${id}"]`);
  const d = q("vision-drill"), scene = q("vision-scene"), lineEl = q("vision-line");
  const txt = (id) => q(id)?.textContent ?? null;
  return {
    stage: d?.dataset.stage ?? null, seed: d ? Number(d.dataset.seed) : null,
    count: txt("vision-drill-count"), question: txt("vision-drill-question"), verdict: txt("vision-drill-verdict"), score: txt("vision-drill-score"),
    hint: txt("vision-drill-hint"), unsure: q("vision-drill-unsure")?.textContent ?? null, described: q("vision-drill-question")?.getAttribute("aria-describedby") === q("vision-drill-hint")?.id,
    options: [...document.querySelectorAll('[data-testid="vision-drill-options"] button:not([data-testid="vision-drill-unsure"])')].map((b) => ({ id: b.dataset.value, name: b.textContent })),
    told: [...document.querySelectorAll('[data-testid="vision-drill"] .vs-told__row')].map((r) => [r.querySelector(".vs-told__label").textContent, r.querySelector(".vs-told__name").textContent]),
    /* After a wrong answer the two rows are a switch for whose picture is shown. */
    contrast: [...document.querySelectorAll('[data-testid="vision-drill-contrast"] [role="radio"]')].map((r) => ({ id: r.dataset.value, checked: r.getAttribute("aria-checked"), tab: r.tabIndex, here: r.querySelector(".vs-told__here").textContent, state: r.querySelector(".vs-told__state").textContent })),
    plateName: txt("vision-plate-name"),
    other: { name: txt("vision-plate-other-name"), quotes: [...document.querySelectorAll('[data-testid="vision-plate-other"] blockquote')].map((e) => e.textContent), marks: document.querySelectorAll('[data-testid="vision-plate-other"] mark').length },
    kinds: [...document.querySelectorAll('[data-testid="vision-switches"] button')].map((b) => b.dataset.testid.replace("vision-switch-", "")),
    notes: [...document.querySelectorAll('[data-testid="vision-plate"] .vs-plate__note')].length,
    missed: [...document.querySelectorAll('[data-testid="vision-drill-missed"] li')].map((li) => li.textContent),
    view: document.querySelector('[data-testid="vision-views"] [aria-checked="true"]').dataset.value,
    painted: scene.dataset.painted, name: scene.getAttribute("aria-label"),
    line: lineEl.textContent, lineHidden: lineEl.classList.contains("gm-sr"),
    switches: !!q("vision-switches"), plate: !!q("vision-plate"), conditions: !!q("vision-conditions"),
    quotes: [...document.querySelectorAll('[data-testid="vision-plate"] blockquote')].filter((e) => !e.closest('[data-testid="vision-plate-other"]')).map((e) => e.textContent),
    door: txt("vision-drill-door"), healthy: q("vision-healthy").getAttribute("aria-pressed"),
    focus: document.activeElement?.dataset.testid ?? document.activeElement?.tagName,
    /* Everything a student or a screen reader can read outside the four options: every text
       node of the page, every attribute that is spoken, and the tab's title. */
    words: (() => {
      const out = [document.title];
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) if (!n.parentElement.closest('[data-testid="vision-drill-options"], script, style')) out.push(n.textContent);
      for (const e of document.querySelectorAll("[aria-label], [title], [alt], [aria-description], [placeholder]")) for (const a of ["aria-label", "title", "alt", "aria-description", "placeholder"]) if (e.hasAttribute(a) && !e.closest('[data-testid="vision-drill-options"]')) out.push(e.getAttribute(a));
      return out.join(" | ");
    })(),
    held: q("vision-healthy").getAttribute("aria-disabled"),
  };
});
/* The gold of the answer: every element of the screen that carries a Lumen gold, as ink, a
   border, a fill (a key's face is a gradient of two golds) or a shadow. */
const goldOn = (page) => page.evaluate(() => {
  const root = document.querySelector('[data-testid="vision-root"]');
  const golds = ["100", "500", "600", "700"].map((step) => {
    const probe = document.createElement("i");
    probe.style.color = `var(--ct-lumen-${step})`;
    root.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  });
  const has = (v) => golds.some((g) => String(v).includes(g));
  return [...root.querySelectorAll("*")].filter((e) => {
    const cs = getComputedStyle(e);
    return has(cs.color) || (has(cs.borderTopColor) && parseFloat(cs.borderTopWidth) > 0) || has(cs.backgroundColor) || has(cs.backgroundImage) || has(cs.boxShadow);
  }).map((e) => (e.closest(".vs-told__row--answer") ? "answer" : `${e.tagName}.${e.getAttribute("class") ?? ""}`));
});
/* Switch one of a shown condition's effects off: in a view that draws one (the view on screen
   can be one the condition leaves clear, where every switch is "not drawn here"). */
async function offOne(page, id) {
  const v = VIEWS.find((x) => plan(cOf(id), x, new Set(), false).switches.some((sw) => sw.here));
  const kind = plan(cOf(id), v, new Set(), false).switches.find((sw) => sw.here).kind;
  await page.click(`${T("vision-views")} [data-value="${v}"]`);
  await page.click(T(`vision-switch-${kind}`));
  await page.waitForFunction((k) => document.querySelector(`[data-testid="vision-switch-${k}"]`)?.getAttribute("aria-pressed") === "false", kind);
  return { view: v, kind };
}
/* The key that moves on takes no press in the half second after an answer: wait it out, as a student reading the verdict does. */
const pressNext = async (page) => { await page.waitForTimeout(550); await page.click(T("vision-drill-next")); };
const optionAt = (page, id) => `${T("vision-drill-options")} [data-value="${id}"]`;
{
  const { ctx, page } = await open(390, 844);
  const before = await drillNow(page);
  check(before.door === "Test me" && before.stage === null && before.switches && before.plate && before.conditions, "the screen opens as it always has, with a door to the drill", JSON.stringify([before.door, before.stage]));
  check((await goldOn(page)).length === 0, "and no gold on it");
  await page.click(T("vision-drill-door"));
  await page.waitForSelector(T("vision-drill-options"));
  let d = await drillNow(page);
  const r = round(OFFERED_C, d.seed);
  const firstSeed = d.seed;
  check(r.length === 10 && d.count === "Patient 1 of 10", "a round is ten patients, and the screen says which this is", d.count);
  check(d.stage === "asking" && d.question === "Which of these does the picture show?", "it asks which condition the picture shows", d.question);
  check(d.focus === "vision-drill-question", "the question takes the focus", d.focus);
  check(!d.switches && !d.plate && !d.conditions && d.lineHidden, "the switches, the plate, the conditions and the line are hidden");
  check(d.door === "Leave the drill", "the door is now the way out", d.door);
  check((await goldOn(page)).length === 0, "no gold while it asks");
  /* Every question of the round, as drill.ts gives it for the screen's seed. Two are answered
     wrong, the third and the sixth, and the eighth "not sure". */
  const wrong = new Set([2, 5]), unsureAt = 7;
  let tappedSwitch = null, tappedNext = null;
  const said2 = [];
  let movedOn = false, tappedRow = null;
  const shown = []; // each wrong answer's own picture as the drill drew it, to hold against the explore screen's
  const kindsOf = (id) => plan(cOf(id), "board", new Set(), false).switches.map((x) => x.kind);
  const paintedAs = (id, v) => `${v}:${plan(cOf(id), v, new Set(), false).ops.join(" ")}`;
  const row = (id) => `${T("vision-drill-contrast")} [data-value="${id}"]`;
  const focusNow = () => page.evaluate(() => document.activeElement?.dataset.testid ?? document.activeElement?.dataset.value ?? document.activeElement?.tagName);
  for (let i = 0; i < r.length; i += 1) {
    const q = r[i], c = cOf(q.id);
    await page.waitForFunction((n) => document.querySelector('[data-testid="vision-drill-count"]')?.textContent === `Patient ${n} of 10` && document.querySelector('[data-testid="vision-drill"]').dataset.stage === "asking", i + 1);
    await page.waitForFunction((want) => document.querySelector('[data-testid="vision-scene"]').dataset.painted === want, `${q.view}:${plan(c, q.view, new Set(), false).ops.join(" ")}`);
    d = await drillNow(page);
    const tag = `patient ${i + 1} (${q.id})`;
    check(JSON.stringify(d.options.map((o) => o.id)) === JSON.stringify(q.options) && d.options.every((o) => o.name === nameOf(o.id)), `${tag}: the four options are the round's, by name, in its order`, JSON.stringify(d.options));
    check(d.unsure === "Not sure" && d.hint === "Try all three views." && d.described, `${tag}: under them is "Not sure", and the question carries its hint for a screen reader`, `${d.unsure}, ${d.hint}`);
    check(q.options.every((o) => o === q.id || !alike(c, cOf(o))), `${tag}: no option looks like the answer in any view`);
    check(d.view === q.view && d.healthy === "false", `${tag}: it opens on the round's view, a view the condition changes`, `${d.view}, ${d.painted}`);
    const names = [c.name, ...(c.aliases ?? [])].filter((n) => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(d.words) || d.name.toLowerCase().includes(n.toLowerCase()));
    check(names.length === 0, `${tag}: its name is nowhere but among the options`, names.join(", "));
    check(d.name === said(c, q.view) && d.line === d.name, `${tag}: the picture's accessible name is what is drawn, in the sentence's words`, d.name);
    if (i === 0) {
      /* The views and the healthy eye still work, and still do not give the name. */
      for (const v of VIEWS) {
        await page.click(`${T("vision-views")} [data-value="${v}"]`);
        await page.waitForFunction((want) => document.querySelector('[data-testid="vision-scene"]').dataset.painted === want, `${v}:${plan(c, v, new Set(), false).ops.join(" ")}`);
        const at = await drillNow(page);
        check(at.name === said(c, v) && !at.name.includes(c.name), `${tag}, the ${v} view while asking: the words follow the view`, at.name);
      }
      await page.click(T("vision-healthy"));
      const h = await drillNow(page);
      check(h.name.startsWith("A healthy eye.") && h.stage === "asking", `${tag}: the healthy eye is still there to compare with`, h.name);
      await page.click(T("vision-healthy"));
      /* The four options: big enough, whole, and reachable above the tab bar. */
      const fit = await page.evaluate(async () => {
        const nav = document.querySelector('[data-testid="game-nav"]').getBoundingClientRect();
        const out = [];
        for (const b of document.querySelectorAll('[data-testid="vision-drill-options"] button')) {
          b.scrollIntoView({ block: "nearest" });
          await new Promise((f) => requestAnimationFrame(f));
          const br = b.getBoundingClientRect(), l = b.querySelector(".ct-label");
          out.push({ h: br.height, w: br.width, below: br.bottom > nav.top - 5, cut: l.scrollWidth > l.clientWidth || l.getBoundingClientRect().bottom > br.bottom + 0.5 });
        }
        document.querySelector('[data-testid="vision-panel"]').scrollTop = 0;
        return out;
      });
      check(fit.every((f) => f.h >= 44 && f.w >= 44), `${tag}: every option is at least 44px`, JSON.stringify(fit));
      check(fit.every((f) => !f.below && !f.cut), `${tag}: every option comes above the tab bar whole, by scrolling the box alone`, JSON.stringify(fit));
    }
    {
      /* At 390 by 844 the fifth answer's words are above the fold with the box unscrolled, whatever names the question drew. */
      const low = await page.evaluate(() => { const l = document.querySelector('[data-testid="vision-drill-unsure"] .ct-label').getBoundingClientRect(), p = document.querySelector('[data-testid="vision-panel"]'), nav = document.querySelector('[data-testid="game-nav"]').getBoundingClientRect(); return { top: p.scrollTop, room: Math.min(p.getBoundingClientRect().bottom, nav.top) - l.bottom }; });
      check(low.top === 0 && low.room >= 5, `${tag}: "Not sure" can be read above the fold without scrolling`, JSON.stringify(low));
    }
    const unsure = i === unsureAt;
    const miss = wrong.has(i), chosen = unsure ? NOT_SURE : miss ? q.options.find((o) => o !== q.id && o !== "retinal-detachment") : q.id; // a wrong answer whose picture stands still, so its bytes can be held
    said2.push(chosen);
    if (i === 1) {
      /* By keyboard: the option takes the focus and Enter answers. */
      await page.focus(optionAt(page, chosen));
      await page.keyboard.press("Enter");
    } else if (i === 3) {
      /* Two presses before the screen has drawn again, the second on another option, are one answer: the first. */
      await page.evaluate(([first, second]) => { document.querySelector(first).click(); document.querySelector(second).click(); }, [optionAt(page, chosen), optionAt(page, q.options.find((o) => o !== chosen))]);
    } else if (i === 4) {
      /* Answered while the healthy eye is on: the answer is told beside the patient's picture. */
      await page.click(T("vision-healthy"));
      await page.click(optionAt(page, chosen));
    } else if (i === 5) {
      /* A second tap on an option lands where the rows then are: press my answer's row as soon as the screen has drawn it. */
      tappedRow = await page.evaluate(async ([opt, r1]) => {
        document.querySelector(opt).click();
        for (let n = 0; n < 30 && !document.querySelector(r1); n += 1) await new Promise((f) => requestAnimationFrame(f));
        const el = document.querySelector(r1);
        el?.click();
        await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
        return !!el;
      }, [optionAt(page, chosen), row(chosen)]);
    } else if (i === 6) {
      /* A second tap on an answer can land on the key that moves on, drawn at the top of the box: press it as soon as the screen has drawn it. */
      tappedNext = await page.evaluate(async (opt) => {
        document.querySelector(opt).click();
        const key = () => document.querySelector('[data-testid="vision-drill-next"]');
        for (let n = 0; n < 30 && !key(); n += 1) await new Promise((f) => requestAnimationFrame(f));
        const el = key();
        el?.click();
        await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
        return !!el;
      }, optionAt(page, chosen));
    } else if (unsure) {
      /* A second tap on "Not sure" lands where the switches then are: press one as soon as the screen has drawn it. */
      tappedSwitch = await page.evaluate(async (opt) => {
        document.querySelector(opt).click();
        const sw = () => document.querySelector('[data-testid="vision-switches"] button:not([aria-disabled])');
        for (let n = 0; n < 30 && !sw(); n += 1) await new Promise((f) => requestAnimationFrame(f));
        const el = sw();
        el?.click();
        await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
        return !!el;
      }, T("vision-drill-unsure"));
    } else await page.click(optionAt(page, chosen));
    await page.waitForSelector(T("vision-drill-verdict"));
    d = await drillNow(page);
    check(d.stage === "told" && d.verdict === (miss ? "Not this one." : unsure ? "Here is the answer." : "Right."), `${tag}: the verdict is said in words`, d.verdict);
    if (unsure) {
      const offs = await page.locator(`${T("vision-switches")} button[aria-pressed="false"]`).count();
      check(tappedSwitch === true && offs === 0 && d.painted === paintedAs(q.id, d.view), `${tag}: a switch pressed straight after "Not sure", once the screen has drawn, takes no press`, `${tappedSwitch}, ${offs} off, ${d.painted}`);
      check(d.count === "Patient 8 of 10", `${tag}: the count of the ten has not grown with three misses`, d.count);
    }
    check(d.focus === "vision-drill-verdict", `${tag}: the verdict takes the focus`, d.focus);
    if (i === 6) check(tappedNext === true && d.count === "Patient 7 of 10" && d.stage === "told", `${tag}: the key that moves on, pressed as soon as the answer is drawn, takes no press: the verdict is not skipped`, `${tappedNext}, ${d.count}, ${d.stage}`);
    if (i === 3) check(d.count === "Patient 4 of 10", `${tag}: two presses at once are one answer, the first, and the round has not moved on`, d.count);
    if (i === 4) check(d.healthy === "false" && d.painted === `${d.view}:${plan(c, d.view, new Set(), false).ops.join(" ")}`, `${tag}: answered under the healthy eye, the picture is the patient's again`, `${d.healthy}, ${d.painted}`);
    check(JSON.stringify(d.told) === JSON.stringify(miss ? [["The answer", c.name], ["Your answer", nameOf(chosen)]] : [["The answer", c.name]]), `${tag}: the answer is named${miss ? ", and so is what I said" : ""}`, JSON.stringify(d.told));
    check(d.plate && d.quotes.length > 0 && d.quotes.every((qt) => quotesOf(q.id).includes(qt)), `${tag}: the plate is back, with the ledger's sentences for the answer`, d.quotes.join(" | "));
    check(!d.lineHidden && d.line === plan(c, d.view, new Set(), false).line && d.name === d.line, `${tag}: the line names the condition again`, d.line);
    check(d.switches && JSON.stringify(d.kinds) === JSON.stringify(kindsOf(q.id)) && !d.conditions && d.options.length === 0, `${tag}: the answer's switches are back, and there is nothing left to answer with`, d.kinds.join(" "));
    if (i === 2 || i === 0) {
      const gold = await goldOn(page);
      check(gold.length > 0 && gold.every((where) => where === "answer"), `${tag}: gold is on the answer and nowhere else`, gold.join(", "));
      const next = await page.evaluate(() => { const k = document.querySelector('[data-testid="vision-drill-next"]').getBoundingClientRect(), p = document.querySelector('[data-testid="vision-panel"]').getBoundingClientRect(), nav = document.querySelector('[data-testid="game-nav"]').getBoundingClientRect(); return k.top >= p.top - 0.5 && k.bottom <= Math.min(p.bottom, nav.top) - 5; });
      check(next, `${tag}: the next patient is one press away, with no scrolling`);
    }
    if (!miss) check(d.contrast.length === 0 && d.plateName === null && d.other.name === null && d.other.quotes.length === 0, `${tag}: a right answer has no second picture and no second condition's sentences`, JSON.stringify(d.contrast));
    if (i === 0) {
      /* A switch after the answer takes its effect out of the picture, as it does when exploring
         (after the half second in which a switch takes no press). */
      await page.waitForTimeout(600);
      /* On the round's own view, which the condition changes: the walk above left the last view on, and that one can be clear. */
      await page.click(`${T("vision-views")} [data-value="${q.view}"]`);
      const kind = plan(c, q.view, new Set(), false).switches.find((x) => x.here).kind;
      await page.click(T(`vision-switch-${kind}`));
      const less = plan(c, q.view, new Set([kind]), false);
      await page.waitForFunction((want) => document.querySelector('[data-testid="vision-scene"]').dataset.painted === want, `${q.view}:${less.ops.join(" ")}`);
      const offNow = await drillNow(page);
      check(offNow.line === less.line && offNow.stage === "told", `${tag}: a switch pressed after the answer takes its effect out of the picture and the line`, offNow.line);
    }
    if (miss) {
      const m = cOf(chosen), v0 = d.view;
      const answerBytes = q.id === "retinal-detachment" ? null : (await bytes(page)).hash;
      check(JSON.stringify(d.contrast.map((x) => [x.id, x.checked, x.state])) === JSON.stringify([[q.id, "true", "In the picture now"], [chosen, "false", "Show this picture"]]), `${tag}: the two rows are a switch, and the answer's picture is the one shown`, JSON.stringify(d.contrast));
      check(d.contrast.length === 2 && d.contrast[0].here === here(c, v0) && d.contrast[1].here === here(m, v0) && d.contrast[0].here !== d.contrast[1].here, `${tag}: each row says what its condition draws in this view, and the two differ`, JSON.stringify(d.contrast.map((x) => x.here)));
      check(d.plateName === c.name, `${tag}: the plate names whose sentences come first`, String(d.plateName));
      check(d.other.name === m.name && d.other.quotes.length > 0 && d.other.quotes.every((qt) => quotesOf(chosen).includes(qt)) && d.other.marks === 0, `${tag}: under the answer's sentences are my answer's own, from the ledger, named and with no switch's mark`, JSON.stringify(d.other));
      check(d.notes === 1, `${tag}: the line about illustrations is said once`, String(d.notes));
      if (i === 5) check(tappedRow === true && d.contrast[0].checked === "true" && d.painted === paintedAs(q.id, v0), `${tag}: a row pressed straight after the answer, once the screen has drawn, changes nothing: the answer's picture is the one shown first`, `${tappedRow}, ${d.painted}`);
      await page.waitForTimeout(600);
      if (i === 2) {
        /* By keyboard, from where the verdict left the focus: Tab is the key that moves on, Tab again the row shown, an arrow the other. */
        await page.keyboard.press("Tab");
        check(await focusNow() === "vision-drill-next", `${tag}: Tab from the verdict is the key that moves on`, await focusNow());
        await page.keyboard.press("Tab");
        check(await focusNow() === q.id, `${tag}: the next Tab is the row whose picture is shown`, await focusNow());
        await page.keyboard.press("ArrowDown");
      } else await page.click(row(chosen));
      await page.waitForFunction((want) => document.querySelector('[data-testid="vision-scene"]').dataset.painted === want, paintedAs(chosen, v0));
      let e = await drillNow(page);
      shown.push({ id: chosen, view: v0, hash: (await bytes(page)).hash });
      check(JSON.stringify(e.contrast.map((x) => [x.id, x.checked, x.state])) === JSON.stringify([[q.id, "false", "Show this picture"], [chosen, "true", "In the picture now"]]) && await focusNow() === chosen, `${tag}: ${i === 2 ? "an arrow" : "a press"} shows my answer's picture in the same view, and the rows say so`, JSON.stringify(e.contrast));
      check(e.view === v0 && e.line === plan(m, v0, new Set(), false).line && e.name === e.line && !e.lineHidden, `${tag}: the line and the picture's name are my answer's`, e.line);
      check(e.plateName === m.name && JSON.stringify(e.kinds) === JSON.stringify(kindsOf(chosen)) && e.quotes.length > 0 && e.quotes.every((qt) => quotesOf(chosen).includes(qt)), `${tag}: so are the switches and the marked sentences`, e.kinds.join(" "));
      check(e.other.name === c.name && e.other.quotes.length > 0 && e.other.quotes.every((qt) => quotesOf(q.id).includes(qt)) && e.other.marks === 0, `${tag}: and the answer's sentences are the ones under them`, JSON.stringify(e.other));
      if (i === 2) {
        await page.keyboard.press("Home");
        const home = await drillNow(page);
        await page.keyboard.press("End");
        const end = await drillNow(page);
        check(home.contrast[0].checked === "true" && end.contrast[1].checked === "true" && await focusNow() === chosen, `${tag}: Home and End are the first row and the last`, JSON.stringify([home.contrast, end.contrast]));
        await page.waitForFunction((want) => document.querySelector('[data-testid="vision-scene"]').dataset.painted === want, paintedAs(chosen, v0));
      } else {
        /* The row already in the picture keeps its switches when pressed again. */
        const { kind } = await offOne(page, chosen);
        await page.click(row(chosen));
        check(await pressed(page, `vision-switch-${kind}`) === "false", `${tag}: pressing the row already shown leaves its switches as they are`);
        await page.click(T(`vision-switch-${kind}`));
        await page.click(`${T("vision-views")} [data-value="${v0}"]`);
        await page.waitForFunction((want) => document.querySelector('[data-testid="vision-scene"]').dataset.painted === want, paintedAs(chosen, v0));
      }
      check(e.stage === "told" && e.verdict === "Not this one." && e.count === d.count && JSON.stringify(e.told) === JSON.stringify(d.told), `${tag}: the verdict, the count and which row is which have not moved`, JSON.stringify(e.told));
      const gold2 = await goldOn(page);
      check(gold2.length > 0 && gold2.every((where) => where === "answer"), `${tag}: gold is still the answer's alone`, gold2.join(", "));
      /* Another view keeps whose picture it is; the healthy eye is neither's. */
      const v1 = VIEWS.find((x) => x !== v0);
      await page.click(`${T("vision-views")} [data-value="${v1}"]`);
      await page.waitForFunction((want) => document.querySelector('[data-testid="vision-scene"]').dataset.painted === want, paintedAs(chosen, v1));
      e = await drillNow(page);
      check(e.contrast[1].checked === "true" && e.contrast[0].here === here(c, v1) && e.contrast[1].here === here(m, v1), `${tag}: another view keeps my answer's picture, and both rows say what they draw there`, JSON.stringify(e.contrast));
      await page.click(`${T("vision-views")} [data-value="${v0}"]`);
      await page.click(T("vision-healthy"));
      await page.waitForFunction((want) => document.querySelector('[data-testid="vision-scene"]').dataset.painted === want, `${v0}:`);
      e = await drillNow(page);
      check(e.contrast.every((x) => x.checked === "false" && x.state === "Show this picture") && e.contrast[0].tab === 0 && e.name.startsWith("A healthy eye."), `${tag}: under the healthy eye neither row says it is in the picture`, JSON.stringify(e.contrast));
      if (i === 2) {
        await page.focus(T("vision-drill-next"));
        await page.keyboard.press("Tab");
        check(await focusNow() === q.id, `${tag}: with neither shown, Tab still reaches the rows, at the first`, await focusNow());
        await page.keyboard.press("Space");
      } else await page.click(row(q.id));
      await page.waitForFunction((want) => document.querySelector('[data-testid="vision-scene"]').dataset.painted === want, paintedAs(q.id, v0));
      e = await drillNow(page);
      check(e.healthy === "false" && e.contrast[0].checked === "true" && e.line === plan(c, v0, new Set(), false).line && (answerBytes === null || (await bytes(page)).hash === answerBytes), `${tag}: a row pressed there lets the healthy eye go and shows that row's picture, the answer's byte for byte`, e.line);
      /* Left on my answer's picture: the next patient must not inherit it. */
      await page.click(row(chosen));
      await page.waitForFunction((want) => document.querySelector('[data-testid="vision-scene"]').dataset.painted === want, paintedAs(chosen, v0));
      if (i === 5) {
        /* The key that moves on and a row, pressed before the screen draws again: the round moves on and the row's press is dropped. */
        await page.evaluate(([k, r1]) => { document.querySelector(k).click(); document.querySelector(r1).click(); }, [T("vision-drill-next"), row(q.id)]);
        movedOn = true;
      }
    }
    if (movedOn) { movedOn = false; continue; }
    check(await page.textContent(T("vision-drill-next")) === "Next patient", `${tag}: the key says what comes next${i === 9 ? ", and after the tenth that is a second try" : ""}`);
    if (i === 1) {
      /* By keyboard, from where the verdict left the focus: one Tab is the key, Enter moves on. */
      await page.waitForTimeout(550);
      await page.keyboard.press("Tab");
      check(await page.evaluate(() => document.activeElement?.dataset.testid) === "vision-drill-next", `${tag}: Tab from the verdict is the key that moves on`, await page.evaluate(() => document.activeElement?.dataset.testid ?? document.activeElement?.tagName));
      await page.keyboard.press("Enter");
    } else await pressNext(page);
  }
  /* The three misses come back, in the order missed, as drill.ts's queue gives them for the
     screen's seed and what was said. The first is answered right, the second wrong with the
     same name as before, the third right. */
  const whole = queue(OFFERED_C, firstSeed, said2);
  check(whole.length === 13 && JSON.stringify(whole.slice(10).map((q) => q.id)) === JSON.stringify([2, 5, 7].map((i) => r[i].id)), "three misses are three second tries, in the order missed", String(whole.length));
  for (let k = 0; k < 3; k += 1) {
    const q = whole[10 + k], c = cOf(q.id), first = r[[2, 5, 7][k]], before = said2[[2, 5, 7][k]];
    const tag = `second try ${k + 1} (${q.id})`;
    await page.waitForFunction((n) => document.querySelector('[data-testid="vision-drill-count"]')?.textContent === `Second try ${n} of 3` && document.querySelector('[data-testid="vision-drill"]').dataset.stage === "asking", k + 1);
    await page.waitForFunction((want) => document.querySelector('[data-testid="vision-scene"]').dataset.painted === want, paintedAs(q.id, q.view));
    d = await drillNow(page);
    check(d.count === `Second try ${k + 1} of 3` && d.focus === "vision-drill-question", `${tag}: the count says it is a second try and which, and the question takes the focus`, `${d.count}, ${d.focus}`);
    check(JSON.stringify(d.options.map((o) => o.id)) === JSON.stringify(q.options) && d.unsure === "Not sure", `${tag}: its options are the queue's, with "Not sure" under them`, JSON.stringify(d.options));
    check(before === NOT_SURE || q.options.includes(before), `${tag}: what I said the first time is among them`, before);
    check(q.options.every((o) => o === q.id || !alike(c, cOf(o))), `${tag}: no option looks like the answer in any view`);
    const other = q.view !== first.view;
    check(d.hint === (other ? "Missed earlier this round. This is another view." : "Missed earlier this round.") && d.described, `${tag}: the line says it was missed earlier in this round${other ? ", and that the view is another" : ""}`, String(d.hint));
    /* On a phone the line is one line under the count, at its longest too: a second line
       is a line the fifth answer loses. 5 px narrower than the row, CI's text being a little
       wider (the short form shares the count's row, flush right: its width is what is read). */
    const fit = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="vision-drill-hint"]'), range = document.createRange();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()], box = el.parentElement.getBoundingClientRect();
      return { lines: new Set(rects.map((x) => Math.round(x.top))).size, spare: Math.round(box.width - (Math.max(...rects.map((x) => x.right)) - Math.min(...rects.map((x) => x.left)))), wide: window.innerWidth };
    });
    check(fit.wide === 390 && fit.lines === 1 && fit.spare >= 5, `${tag}: the line is one line at 390 px, 5 px or more narrower than its row`, JSON.stringify(fit));
    check(d.view === q.view && other === (VIEWS.filter((v) => plan(c, v, new Set(), false).ops.length > 0).length > 1), `${tag}: it opens on the queue's view, another than the first asking's where the condition changes more than one`, `${first.view} then ${d.view}`);
    const names = [c.name, ...(c.aliases ?? [])].filter((n) => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(d.words) || d.name.toLowerCase().includes(n.toLowerCase()));
    check(names.length === 0 && d.name === said(c, q.view) && !d.switches && !d.plate && d.lineHidden, `${tag}: its name is nowhere but among the options, and the plate and the switches are hidden again`, names.join(", "));
    check((await goldOn(page)).length === 0, `${tag}: no gold while it asks`);
    const chosen = k === 1 ? before : q.id;
    said2.push(chosen);
    await page.click(optionAt(page, chosen));
    await page.waitForSelector(T("vision-drill-verdict"));
    d = await drillNow(page);
    check(d.verdict === (k === 1 ? "Not this one." : "Right.") && d.count === `Second try ${k + 1} of 3`, `${tag}: the verdict is said, and no fourth second try is added by a miss`, `${d.verdict}, ${d.count}`);
    check(JSON.stringify(d.told) === JSON.stringify(k === 1 ? [["The answer", c.name], ["Your answer", nameOf(chosen)]] : [["The answer", c.name]]) && d.contrast.length === (k === 1 ? 2 : 0), `${tag}: the answer is told as any answer is${k === 1 ? ", with the two rows of a wrong one" : ""}`, JSON.stringify(d.told));
    check(await page.textContent(T("vision-drill-next")) === (k < 2 ? "Next patient" : "See my score"), `${tag}: the key says what comes next`);
    if (k < 2) { await pressNext(page); continue; }
    /* "Another round" is drawn under "See my score": a second tap there, as soon as it is drawn, starts nothing. */
    await page.waitForTimeout(550);
    const tappedAgain = await page.evaluate(async () => {
      document.querySelector('[data-testid="vision-drill-next"]').click();
      const key = () => document.querySelector('[data-testid="vision-drill-again"]');
      for (let n = 0; n < 30 && !key(); n += 1) await new Promise((f) => requestAnimationFrame(f));
      const el = key();
      el?.click();
      await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
      return !!el;
    });
    const still = await drillNow(page);
    check(tappedAgain === true && still.stage === "done" && still.seed === firstSeed, `${tag}: "Another round" pressed as soon as the score is drawn takes no press: the score is not skipped`, `${tappedAgain}, ${still.stage}`);
  }
  await page.waitForSelector(T("vision-drill-score"));
  d = await drillNow(page);
  check(d.stage === "done" && d.score === "7 of 10 right. 1 not sure.", "the round ends on the score, which is the first asking's and counts \"not sure\" apart", d.score);
  check(d.focus === "vision-drill-score", "which takes the focus", d.focus);
  const mixed = [2, 5, 7].map((i, k) => `It was ${nameOf(r[i].id)} You said ${said2[i] === NOT_SURE ? "Not sure" : nameOf(said2[i])} Second try ${k === 1 ? "Missed again" : "Right"}`);
  check(JSON.stringify(d.missed) === JSON.stringify(mixed), "and says what was mixed up with what, in the round's order, and how each second try went", JSON.stringify(d.missed));
  check(d.healthy === "true" && d.name.startsWith("A healthy eye.") && !d.plate, "over the healthy corridor, with no patient's plate", d.name);
  /* The healthy eye is held there: a press does not bring the last patient's picture back unnamed. */
  const heldAt = await page.getAttribute(T("vision-scene"), "data-painted");
  await page.click(T("vision-healthy"), { force: true }); // it says it is held, and a finger can still press it
  await page.waitForTimeout(200);
  const after = await drillNow(page);
  check(d.held === "true" && after.healthy === "true" && after.painted === heldAt && heldAt.endsWith(":"), "and stays healthy when the healthy eye is pressed", `${after.healthy}, ${after.painted}`);
  await page.waitForTimeout(550);
  await page.click(T("vision-drill-again"));
  await page.waitForSelector(T("vision-drill-options"));
  const again = await drillNow(page);
  check(again.stage === "asking" && again.count === "Patient 1 of 10" && again.healthy === "false" && again.held === null, "another round starts at the first patient, with the healthy eye let go", again.count);
  const r2 = round(OFFERED_C, again.seed);
  check(again.seed !== firstSeed && JSON.stringify(again.options.map((o) => o.id)) === JSON.stringify(r2[0].options), "which is the round of its own seed");
  /* Leaving mid-round is the explore screen again, on the condition that was being asked. */
  await page.click(T("vision-drill-door"));
  await page.waitForSelector(T("vision-conditions"));
  const out = await drillNow(page);
  check(out.stage === null && out.door === "Test me" && out.switches && out.plate && !out.lineHidden, "leaving the drill brings the whole screen back", JSON.stringify([out.stage, out.door]));
  check((await goldOn(page)).length === 0, "and takes the gold with it");
  /* My answer's picture in the drill is that condition's own picture on the explore screen. */
  for (const sh of shown) {
    await condition(page, sh.id);
    await view(page, sh.view);
    check((await bytes(page)).hash === sh.hash, `my answer's picture (${sh.id}, ${sh.view}) was that condition's own, byte for byte`);
  }
  /* Leaving while my answer's picture is shown is still the condition that was asked. */
  await page.click(T("vision-drill-door"));
  await page.waitForSelector(T("vision-drill-options"));
  const d3 = await drillNow(page), q3 = round(OFFERED_C, d3.seed)[0], wrong3 = q3.options.find((o) => o !== q3.id);
  await page.click(optionAt(page, wrong3));
  await page.waitForTimeout(600);
  await page.click(row(wrong3));
  await page.waitForFunction((id) => document.querySelector(`[data-testid="vision-drill-contrast"] [data-value="${id}"]`)?.getAttribute("aria-checked") === "true", wrong3);
  await offOne(page, wrong3); // one of my answer's switches off: the condition asked must not inherit it
  await page.waitForFunction((id) => document.querySelector(`[data-testid="vision-drill-contrast"] [data-value="${id}"]`)?.getAttribute("aria-checked") === "true", wrong3);
  await page.click(T("vision-drill-door"));
  await page.waitForSelector(T("vision-conditions"));
  const offs3 = await page.locator(`${T("vision-switches")} button[aria-pressed="false"]`).count();
  check(await page.getAttribute(`${T("vision-conditions")} [aria-checked="true"]`, "data-value") === q3.id && offs3 === 0, "leaving with my answer's picture shown is the explore screen on the condition that was asked, with every switch on", `${q3.id}, ${offs3} off`);
  /* A round with nothing missed ends at the tenth patient: the key says so, and the score has no list. */
  await page.click(T("vision-drill-door"));
  await page.waitForSelector(T("vision-drill-options"));
  const clean = round(OFFERED_C, Number(await page.getAttribute(T("vision-drill"), "data-seed")));
  for (let i = 0; i < 10; i += 1) {
    await page.waitForFunction((n) => document.querySelector('[data-testid="vision-drill-count"]')?.textContent === `Patient ${n} of 10` && document.querySelector('[data-testid="vision-drill"]').dataset.stage === "asking", i + 1);
    await page.click(optionAt(page, clean[i].id));
    await page.waitForSelector(T("vision-drill-verdict"));
    if (i === 9) check(await page.textContent(T("vision-drill-next")) === "See my score", "with nothing missed, the key after the tenth patient is the score's");
    if (i < 9) await pressNext(page);
  }
  /* One of the answer's own switches off, after a right answer, then the score and the door: the explore screen has every switch on. */
  await page.waitForTimeout(600);
  await offOne(page, clean[9].id);
  await pressNext(page);
  await page.waitForSelector(T("vision-drill-score"));
  const cleanEnd = await drillNow(page);
  check(cleanEnd.score === "10 of 10 right." && cleanEnd.missed.length === 0, "and the score is ten of ten, with no list", cleanEnd.score);
  await page.click(T("vision-drill-door"));
  await page.waitForSelector(T("vision-conditions"));
  const offsClean = await page.locator(`${T("vision-switches")} button[aria-pressed="false"]`).count();
  check(await page.getAttribute(`${T("vision-conditions")} [aria-checked="true"]`, "data-value") === clean[9].id && offsClean === 0, "a switch turned off on the answer's own picture is back on after the score", `${offsClean} off`);
  /* The same, left mid-round after "Not sure". */
  await page.click(T("vision-drill-door"));
  await page.waitForSelector(T("vision-drill-options"));
  const q4 = round(OFFERED_C, Number(await page.getAttribute(T("vision-drill"), "data-seed")))[0];
  await page.click(T("vision-drill-unsure"));
  await page.waitForTimeout(600);
  await offOne(page, q4.id);
  await page.click(T("vision-drill-door"));
  await page.waitForSelector(T("vision-conditions"));
  const offs4 = await page.locator(`${T("vision-switches")} button[aria-pressed="false"]`).count();
  check(await page.getAttribute(`${T("vision-conditions")} [aria-checked="true"]`, "data-value") === q4.id && offs4 === 0, "and after leaving mid-round from \"Not sure\"", `${offs4} off`);
  await ctx.close();
}
/* The drill's fold: the door, the question and the key that moves on, at the sizes that are tight. */
for (const s of [{ tag: "smallest phone 320x568", w: 320, h: 568 }, { tag: "phone on its side 667x375", w: 667, h: 375 }, { tag: "phone less the browser's bars 390x664", w: 390, h: 664 }, { tag: "laptop 1440x900", w: 1440, h: 900, fine: true }]) {
  const { ctx, page } = await open(s.w, s.h, !s.fine);
  const read = () => page.evaluate(async () => {
    const nav = document.querySelector('[data-testid="game-nav"]').getBoundingClientRect(), bar = nav.width > nav.height;
    const fold = bar ? nav.top : window.innerHeight, panel = document.querySelector('[data-testid="vision-panel"]');
    const door = document.querySelector('[data-testid="vision-drill-door"]').getBoundingClientRect();
    const reach = [];
    for (const e of document.querySelectorAll('[data-testid="vision-drill"] button, [data-testid="vision-drill"] h2')) {
      e.scrollIntoView({ block: "nearest" });
      await new Promise((f) => requestAnimationFrame(f));
      const r = e.getBoundingClientRect();
      reach.push({ what: e.dataset.testid ?? e.textContent, ok: r.bottom <= fold - 5 && r.top >= panel.getBoundingClientRect().top - 0.5 && r.right <= window.innerWidth + 0.5, h: r.height, w: r.width, button: e.tagName === "BUTTON" });
    }
    panel.scrollTop = 0;
    /* The box reads where it is on its scroll event: let that land before reading the fade. */
    await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
    return {
      door: door.bottom <= fold - 5 && door.top >= 0, doorSize: Math.min(door.height, door.width),
      doc: document.documentElement.scrollHeight <= window.innerHeight && document.documentElement.scrollWidth <= window.innerWidth,
      reach, cut: [...document.querySelectorAll('[data-testid="vision-root"] .ct-label')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent),
      fade: String(panel.scrollTop + panel.clientHeight < panel.scrollHeight - 4) === panel.dataset.more,
    };
  });
  const stages = [];
  stages.push(["before", await read()]);
  await page.click(T("vision-drill-door"));
  await page.waitForSelector(T("vision-drill-options"));
  stages.push(["asking", await read()]);
  const first = round(OFFERED_C, Number(await page.getAttribute(T("vision-drill"), "data-seed")))[0];
  await page.click(`${T("vision-drill-options")} [data-value="${first.options.find((o) => o !== first.id)}"]`);
  await page.waitForSelector(T("vision-drill-verdict"));
  stages.push(["told wrong", await read()]);
  const whole = round(OFFERED_C, Number(await page.getAttribute(T("vision-drill"), "data-seed")));
  for (let i = 1; i < 9; i += 1) {
    await pressNext(page);
    await page.click(`${T("vision-drill-options")} [data-value="${whole[i].id}"]`);
    if (i === 1) { await page.waitForSelector(T("vision-drill-verdict")); stages.push(["told right", await read()]); }
  }
  /* The last patient answered wrong and left on my answer's picture, one of its switches off: the score, then the door. */
  const last = whole[9], lastWrong = last.options.find((o) => o !== last.id);
  await pressNext(page);
  await page.click(`${T("vision-drill-options")} [data-value="${lastWrong}"]`);
  await page.waitForTimeout(600);
  await page.click(`${T("vision-drill-contrast")} [data-value="${lastWrong}"]`);
  await page.waitForFunction((id) => document.querySelector(`[data-testid="vision-drill-contrast"] [data-value="${id}"]`)?.getAttribute("aria-checked") === "true", lastWrong);
  await offOne(page, lastWrong);
  /* Both misses come back. The first is answered right. The last patient's is missed again with
     the same name and left on my answer's picture, one of its switches off: the score, then the door. */
  await pressNext(page);
  await page.waitForFunction(() => document.querySelector('[data-testid="vision-drill-count"]')?.textContent === "Second try 1 of 2" && document.querySelector('[data-testid="vision-drill"]').dataset.stage === "asking");
  stages.push(["asking a second try", await read()]);
  await page.click(`${T("vision-drill-options")} [data-value="${first.id}"]`);
  await pressNext(page);
  await page.waitForFunction(() => document.querySelector('[data-testid="vision-drill-count"]')?.textContent === "Second try 2 of 2" && document.querySelector('[data-testid="vision-drill"]').dataset.stage === "asking");
  await page.click(`${T("vision-drill-options")} [data-value="${lastWrong}"]`);
  await page.waitForTimeout(600);
  await page.click(`${T("vision-drill-contrast")} [data-value="${lastWrong}"]`);
  await page.waitForFunction((id) => document.querySelector(`[data-testid="vision-drill-contrast"] [data-value="${id}"]`)?.getAttribute("aria-checked") === "true", lastWrong);
  await offOne(page, lastWrong);
  await pressNext(page);
  await page.waitForSelector(T("vision-drill-score"));
  stages.push(["done", await read()]);
  await page.click(T("vision-drill-door"));
  await page.waitForSelector(T("vision-conditions"));
  const offsLast = await page.locator(`${T("vision-switches")} button[aria-pressed="false"]`).count();
  check(await page.getAttribute(`${T("vision-conditions")} [aria-checked="true"]`, "data-value") === last.id && offsLast === 0, `${s.tag}: leaving from the score is the explore screen on the last patient asked, with every switch on`, `${last.id}, ${offsLast} off`);
  await page.click(T("vision-drill-door"));
  await page.waitForSelector(T("vision-drill-options"));
  /* A round of ten "not sure": every patient comes back, and twenty questions end on the score. */
  const counts = [];
  for (let i = 0; i < 20; i += 1) {
    counts.push(await page.textContent(T("vision-drill-count")));
    await page.click(T("vision-drill-unsure"));
    await pressNext(page);
  }
  await page.waitForSelector(T("vision-drill-score"));
  const allUnsure = await page.textContent(T("vision-drill-score")), lines = await page.locator(`${T("vision-drill-missed")} li`).allTextContents();
  check(counts[9] === "Patient 10 of 10" && counts[10] === "Second try 1 of 10" && counts[19] === "Second try 10 of 10", `${s.tag}: ten "not sure" are ten second tries, counted apart from the ten`, `${counts[9]}, ${counts[10]}, ${counts[19]}`);
  check(allUnsure === "0 of 10 right. 10 not sure." && lines.length === 10 && lines.every((l) => l.includes("You said Not sure") && l.endsWith("Second try Missed again")), `${s.tag}: and the score says so, each with its second try`, allUnsure);
  stages.push(["done, ten missed twice", await read()]);
  for (const [name, m] of stages) {
    check(m.door && m.doc && (s.fine || m.doorSize >= 44), `${s.tag}, ${name}: the door is above the tab bar${s.fine ? "" : ", 44px or more"}, and the page does not scroll`, `door ${m.doorSize}px`);
    const bad = m.reach.filter((e) => !e.ok || (e.button && !s.fine && (e.h < 44 || e.w < 44)));
    check(bad.length === 0, `${s.tag}, ${name}: every part of the drill comes above the tab bar by scrolling the box alone${s.fine ? "" : ", every key 44px or more"}`, JSON.stringify(bad));
    check(m.cut.length === 0 && m.fade, `${s.tag}, ${name}: no label is cut short, and the box's fade follows what is in it`, m.cut.join("; "));
  }
  await ctx.close();
}

/* ── 8 · the drill remembers ── */
/* A first asking missed is kept on the device and is asked early from another day on, among
   the first few patients and in no fixed place, until a first asking on another day gets it
   right (kept.ts; vision_drill_logic.mjs section 9 holds the rules). Here: the screen keeps
   what it says it keeps, a day on the round asks it where the seed puts it, nothing says so
   while it asks, and the screen promises nothing it did not write. A kept miss comes back as
   a second try does (phase 7): on another view than the one it was missed on, beside what it
   was mistaken for; a record with neither (the full disk's, below) is asked as ever.
   The device holds a record a student (phase 8): three take turns on one phone, and each
   answer leaves the other two's misses where they were.
   The clock is the page's own, moved by a number this file keeps in the page's storage. */
{
  const SHIFT = "__harness_shift";
  /* The student has checked in on the page's own day, whatever day that is: the context seeds
     the real one (_mocks.mjs), and a page a day on would be sent to the check-in. */
  const pin = (ctx) => ctx.addInitScript((k) => {
    const real = Date.now.bind(Date);
    Date.now = () => real() + Number(localStorage.getItem(k) ?? 0);
    if (localStorage.getItem("eyebot_checkin_date")) localStorage.setItem("eyebot_checkin_date", new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10));
  }, SHIFT);
  const kept = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), KEPT_KEY);
  const begin = async (page) => { await page.click(T("vision-drill-door")); await page.waitForSelector(T("vision-drill-options")); return Number(await page.getAttribute(T("vision-drill"), "data-seed")); };
  const leave = async (page) => { await page.click(T("vision-drill-door")); await page.waitForSelector(T("vision-conditions")); };
  const give = async (page, id) => { await page.click(id === NOT_SURE ? T("vision-drill-unsure") : optionAt(page, id)); await page.waitForSelector(T("vision-drill-verdict")); };
  const keptLine = (page) => page.evaluate(() => {
    const el = document.querySelector('[data-testid="vision-drill-kept"]');
    if (!el) return null;
    const h = document.querySelector('[data-testid="vision-drill-verdict"], [data-testid="vision-drill-score"]');
    const r = el.getBoundingClientRect(), p = document.querySelector('[data-testid="vision-panel"]').getBoundingClientRect(), nav = document.querySelector('[data-testid="game-nav"]').getBoundingClientRect();
    return { text: el.textContent, described: h.getAttribute("aria-describedby") === el.id, ink: getComputedStyle(el).color, headInk: getComputedStyle(h).color, seen: r.top >= p.top - 0.5 && r.bottom <= Math.min(p.bottom, nav.top) - 5 };
  });
  const wrongOf = (q) => q.options.find((o) => o !== q.id);
  const byId = (id) => OFFERED_C.find((c) => c.id === id);
  /* Plays the round on screen to its score: `say(q, i)` is the answer to the i-th question.
     `holds`: the device takes the writes, so the last patient missed alone waits (phase 9). */
  const play = async (page, seed, opening, say, from = [], holds = true) => {
    const answers = [...from];
    for (;;) {
      const qs = queue(OFFERED_C, seed, answers, opening, holds);
      if (answers.length === qs.length) break;
      const q = qs[answers.length];
      answers.push(say(q, answers.length));
      await give(page, answers.at(-1));
      await pressNext(page);
    }
    await page.waitForSelector(T("vision-drill-score"));
    return answers;
  };

  const { ctx, page } = await open(390, 844, true, {}, student);
  await pin(ctx);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(`${T("vision-scene")}[data-painted]`);
  const day1 = dayOf(Date.now());
  check(await kept(page) === null, "before any round nothing is kept on the device");

  /* Day one: a wrong answer, "not sure" and a right answer, and the round is left half way. */
  const seed1 = await begin(page);
  const r1 = round(OFFERED_C, seed1);
  let d = await drillNow(page);
  check(JSON.stringify(d.options.map((o) => o.id)) === JSON.stringify(r1[0].options), "with nothing kept the round is the round of its seed");
  await give(page, wrongOf(r1[0]));
  check(await keptLine(page) === null, "a miss says nothing about being kept beside its verdict");
  let k = await kept(page);
  const wrong1 = wrongOf(r1[0]);
  check(JSON.stringify(k?.missed) === JSON.stringify([{ id: r1[0].id, day: day1, view: r1[0].view, chosen: wrong1 }]), "a miss is on the device as soon as it is told, with its day, the view it was asked on and the answer given", JSON.stringify(k));
  check(d.view === r1[0].view && Object.keys(k?.missed?.[0] ?? {}).sort().join() === "chosen,day,id,view", "the view kept is the one that was on screen, and nothing else is kept with it", `${d.view}, ${JSON.stringify(k?.missed)}`);
  check(k?.who === whoOf(student.student_id) && !JSON.stringify(k).includes(student.student_id) && Object.keys(k).sort().join() === "missed,who", "under a mark that is this student's and does not hold their id, and nothing else", JSON.stringify(k));
  await pressNext(page);
  await page.waitForSelector(T("vision-drill-options"));
  await give(page, NOT_SURE);
  await pressNext(page);
  await page.waitForSelector(T("vision-drill-options"));
  await give(page, r1[2].id);
  check(await keptLine(page) === null, "a right answer to a patient never missed says nothing more");
  await leave(page);
  k = await kept(page);
  /* What the device should hold: the wrong answer with what was said, "not sure" with nothing said. */
  const dueM = [{ id: r1[0].id, day: day1, view: r1[0].view, chosen: wrong1 }, { id: r1[1].id, day: day1, view: r1[1].view }];
  const due = dueM.map((m) => m.id);
  check(JSON.stringify(k.missed) === JSON.stringify(dueM), "a round left half way keeps both its misses, and not the patient got right; 'not sure' keeps its view and no answer", JSON.stringify(k.missed));

  /* The same day: another round is opened by nothing. */
  const seedSame = await begin(page);
  d = await drillNow(page);
  const same = round(OFFERED_C, seedSame);
  check(JSON.stringify(d.options.map((o) => o.id)) === JSON.stringify(same[0].options) && d.name === said(byId(same[0].id), same[0].view), "a second round the same day is the round of its seed: nothing opens it");
  await leave(page);

  /* A day on. */
  await page.evaluate((k2) => localStorage.setItem(k2, String(86_400_000)), SHIFT);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(`${T("vision-scene")}[data-painted]`);
  const day2 = await page.evaluate(() => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10));
  check(day2 !== day1 && day2 === dayOf(Date.now() + 86_400_000), "the page's clock is a day on", `${day1}, ${day2}`);
  const seed2 = await begin(page);
  const r2 = queue(OFFERED_C, seed2, [], dueM);
  /* The rule, spelled out here and not asked of `queue`: how many views a condition changes
     is the picture's, and the view on screen is read from the screen. */
  const viewsOf = (id) => ["board", "label", "night"].filter((v) => look(byId(id), v) !== "");
  const onAnother = (m, shown) => (viewsOf(m.id).length > 1 ? shown !== m.view : shown === m.view);
  /* Place is less of a cue (phase 6): the two are among the first five, wherever the seed puts them,
     so each step below finds its patient in the round and never presses "the first". */
  const at = due.map((id) => r2.findIndex((q) => q.id === id));
  check(at.every((i) => i >= 0 && i < 5), "a day on, yesterday's two misses are among the round's first five patients", String(at));
  const [one, other] = at[0] < at[1] ? due : [due[1], due[0]];
  d = await drillNow(page);
  check(JSON.stringify(d.options.map((o) => o.id)) === JSON.stringify(r2[0].options) && d.name === said(byId(r2[0].id), r2[0].view), "and the round on screen is the one its seed and those two give", `${d.name}`);
  const said2 = [];
  let stray = 0;
  /* Answers every patient before `id` right, and stops with `id` asked. */
  const upTo = async (id) => {
    while (r2[said2.length].id !== id) {
      said2.push(r2[said2.length].id);
      await give(page, said2.at(-1));
      if (await keptLine(page) !== null) stray += 1;
      await pressNext(page);
      await page.waitForSelector(T("vision-drill-options"));
    }
  };
  await upTo(one);
  d = await drillNow(page);
  check(JSON.stringify(d.options.map((o) => o.id)) === JSON.stringify(r2[said2.length].options) && d.name === said(byId(one), r2[said2.length].view), "the first of them is asked where the round has it", `${d.name}, patient ${said2.length + 1}`);
  const beside = (m, opts) => !m.chosen || opts.some((o) => o.id === m.chosen);
  const mOne = dueM.find((m) => m.id === one), mOther = dueM.find((m) => m.id !== one);
  check(onAnother(mOne, d.view) && d.view === r2[said2.length].view, "on another view than the one it was missed on (the same, where it changes one alone)", `missed on ${mOne.view}, asked on ${d.view}, changes ${viewsOf(one)}`);
  check(beside(mOne, d.options) && d.options.length === 4, "beside the condition it was mistaken for, where one was said, as one of four", `${mOne.chosen}: ${d.options.map((o) => o.id)}`);
  check(d.count === `Patient ${said2.length + 1} of 10` && d.hint === "Try all three views." && await keptLine(page) === null, "as one of the ten, with the hint any patient has: nothing while it asks says it was missed", `${d.count}, ${d.hint}`);
  const cue = await page.evaluate(() => { const root = document.querySelector('[data-testid="vision-root"]'); return (root.innerText + root.outerHTML).match(/miss|yesterday|kept|earlier|days ago/i)?.[0] ?? null; });
  check(cue === null, "and no word on the screen, shown or spoken, hints at it", String(cue));
  await give(page, one);
  said2.push(one);
  d = await drillNow(page);
  let line = await keptLine(page);
  check(d.verdict === "Right." && line?.text === "You missed this one yesterday. It no longer comes early in your round.", "got right, the verdict says when it was missed and that it is let go", JSON.stringify(line));
  check(line?.described === true && line.ink === line.headInk && line.seen, "the sentence is read with the verdict, in the verdict's ink and not the answer's gold, above the tab bar", JSON.stringify(line));
  const keyFits = await page.evaluate(() => { const kk = document.querySelector('[data-testid="vision-drill-next"]').getBoundingClientRect(), a = document.querySelector('[data-testid="vision-drill-told"]').getBoundingClientRect(), p = document.querySelector('[data-testid="vision-panel"]').getBoundingClientRect(), nav = document.querySelector('[data-testid="game-nav"]').getBoundingClientRect(); return kk.bottom <= Math.min(p.bottom, nav.top) - 5 && a.bottom <= Math.min(p.bottom, nav.top) - 5; });
  check(keyFits, "and the key that moves on and the answer's row are still above the tab bar");
  k = await kept(page);
  check(JSON.stringify(k.missed) === JSON.stringify([mOther]), "it is off the device, and the other still waits as it was kept", JSON.stringify(k.missed));
  /* Another tab's round writes meanwhile (the last patient, never one of the two: they are in
     the first five): moving on writes nothing over it, and the next answer is added to what
     the device then holds. */
  const elsewhere = { who: k.who, missed: [...k.missed, { id: r2[9].id, day: day2 }] };
  await page.evaluate(([key, v]) => localStorage.setItem(key, v), [KEPT_KEY, JSON.stringify(elsewhere)]);
  await pressNext(page);
  await page.waitForSelector(T("vision-drill-options"));
  check(JSON.stringify(await kept(page)) === JSON.stringify(elsewhere), "moving on writes nothing: what another tab kept meanwhile is still there");
  await upTo(other);
  d = await drillNow(page);
  check(JSON.stringify(d.options.map((o) => o.id)) === JSON.stringify(r2[said2.length].options) && d.count === `Patient ${said2.length + 1} of 10` && d.hint === "Try all three views.", "yesterday's other miss is asked where the round has it, as any patient is", `${d.count}`);
  check(stray === 0, "and no patient between them, got right, said anything of being kept", String(stray));
  check(onAnother(mOther, d.view) && beside(mOther, d.options), "it too is on another view than yesterday's, beside what it was mistaken for where one was said", `missed on ${mOther.view}, asked on ${d.view}; ${mOther.chosen}: ${d.options.map((o) => o.id)}`);
  const q2 = r2[said2.length];
  await give(page, wrongOf(q2));
  said2.push(wrongOf(q2));
  check(await keptLine(page) === null, "missed again, the verdict adds nothing: the two rows have the room");
  await pressNext(page);
  /* The rest are got right, the second try too. */
  const said2b = await play(page, seed2, dueM, (q) => q.id, said2);
  d = await drillNow(page);
  line = await keptLine(page);
  check(said2b.length === 11 && d.score === "9 of 10 right.", "the round is the ten and one second try", `${said2b.length}, ${d.score}`);
  check(line?.text === "Kept on this device: 2 to ask early, the next day you practise." && line.described && line.seen && line.ink === line.headInk, "the score says how many are on the device (this round's one miss and the other tab's), read with the score", JSON.stringify(line));
  k = await kept(page);
  check(JSON.stringify(k.missed) === JSON.stringify([{ id: r2[9].id, day: day2 }, { id: other, day: day2, view: q2.view, chosen: wrongOf(q2) }]), "the one missed again is kept with the new day, today's view and today's answer, whatever its second try; the other tab's miss of today, got right here today, is kept too, as that tab wrote it", JSON.stringify(k.missed));

  /* Another round that same second day, all right: it settles nothing, and the score says what waits. */
  await page.waitForTimeout(550);
  await page.click(T("vision-drill-again"));
  await page.waitForSelector(T("vision-drill-options"));
  const seed3 = Number(await page.getAttribute(T("vision-drill"), "data-seed"));
  await play(page, seed3, [], (q) => q.id);
  line = await keptLine(page);
  k = await kept(page);
  check((await drillNow(page)).score === "10 of 10 right." && line?.text === "Kept on this device: 2 to ask early, the next day you practise." && k.missed.length === 2 && k.missed.every((m) => m.day === day2), "ten right on the day of a miss lets nothing go: the count is what is on the device, not this round's misses", JSON.stringify([line, k.missed]));
  await leave(page);

  /* Another student's record on a shared phone is not mine. */
  await page.evaluate((key) => { const v = JSON.parse(localStorage.getItem(key)); localStorage.setItem(key, JSON.stringify({ ...v, who: "another" })); localStorage.setItem("__harness_shift", String(2 * 86_400_000)); }, KEPT_KEY);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(`${T("vision-scene")}[data-painted]`);
  const seed4 = await begin(page);
  d = await drillNow(page);
  check(JSON.stringify(d.options.map((o) => o.id)) === JSON.stringify(round(OFFERED_C, seed4)[0].options) && d.name === said(byId(round(OFFERED_C, seed4)[0].id), round(OFFERED_C, seed4)[0].view), "a record under another student's mark opens nothing");
  /* And my answer is written beside it, not over it (phase 8): the device holds a record a
     student. Three take turns on this phone: the mark above, this student, and a second one
     who signs in (the session's answer and the stored user are both theirs). */
  const theirs = (await kept(page)).missed;
  const r4 = round(OFFERED_C, seed4);
  const day4 = await page.evaluate(() => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10));
  await give(page, wrongOf(r4[0]));
  const mine = { id: r4[0].id, day: day4, view: r4[0].view, chosen: wrongOf(r4[0]) };
  const me = whoOf(student.student_id);
  k = await kept(page);
  check(theirs.length === 2 && JSON.stringify(k) === JSON.stringify({ who: me, missed: [mine], others: [{ who: "another", missed: theirs }] }), "my first answer on a shared phone is written beside the other student's record: their two misses are still on the device", JSON.stringify(k));
  const second = { ...student, full_name: "Second Student", email: "second@snec.com.sg", student_id: "S002" };
  let signedIn = second;
  await ctx.route("**/api/auth/me", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(signedIn) }));
  await ctx.addInitScript(() => { const u = localStorage.getItem("__harness_user"); if (u) localStorage.setItem("eyebot_user_v1", u); });
  const signIn = async (u, shift) => {
    signedIn = u;
    await page.evaluate(([v, sh]) => { localStorage.setItem("__harness_user", v); localStorage.setItem("__harness_shift", String(sh)); }, [JSON.stringify({ fullName: u.full_name, email: u.email, studentId: u.student_id, role: u.role, studentRole: u.student_role, mustChangePassword: false }), shift]);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(`${T("vision-scene")}[data-painted]`);
  };
  /* She comes a day after my miss: were my record read as hers, it would be owed, and her round would not be her seed's. */
  await signIn(second, 3 * 86_400_000);
  const day5 = await page.evaluate(() => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10));
  const seedB = await begin(page);
  const rB = round(OFFERED_C, seedB);
  d = await drillNow(page);
  check(JSON.stringify(d.options.map((o) => o.id)) === JSON.stringify(rB[0].options) && d.name === said(byId(rB[0].id), rB[0].view), "a second student's round on that phone is opened by nobody else's misses");
  await give(page, NOT_SURE);
  const hers = { id: rB[0].id, day: day5, view: rB[0].view };
  k = await kept(page);
  check(day5 !== day4 && whoOf("S002") !== me && JSON.stringify(k) === JSON.stringify({ who: whoOf("S002"), missed: [hers], others: [{ who: me, missed: [mine] }, { who: "another", missed: theirs }] }), "her answer is the record's own, and the two before her are beside it, the latest first", JSON.stringify(k));
  /* A day after her the first student is back: their miss is asked early, as if nobody had been here. */
  await signIn(student, 4 * 86_400_000);
  const seedC = await begin(page);
  const rC = queue(OFFERED_C, seedC, [], [mine]);
  const atC = rC.findIndex((q) => q.id === mine.id);
  d = await drillNow(page);
  check(atC >= 0 && atC < 4 && JSON.stringify(d.options.map((o) => o.id)) === JSON.stringify(rC[0].options) && d.name === said(byId(rC[0].id), rC[0].view), "back two days on, the first student's miss is still asked early: among the first four, in the round their record gives", String(atC));
  for (const q of rC.slice(0, atC)) { await give(page, q.id); await pressNext(page); await page.waitForSelector(T("vision-drill-options")); }
  await give(page, mine.id);
  line = await keptLine(page);
  k = await kept(page);
  check(line?.text === "You missed this one 2 days ago. It no longer comes early in your round.", "got right, it is let go as any kept miss is, and the screen counts the days since", JSON.stringify(line));
  check(JSON.stringify(k) === JSON.stringify({ who: me, missed: [], others: [{ who: whoOf("S002"), missed: [hers] }, { who: "another", missed: theirs }] }), "and letting it go leaves the other two students' misses as they were", JSON.stringify(k));
  await ctx.close();

  /* A device that can be read and not written (a full disk): the round goes on, a miss of
     yesterday is still asked early, and the screen says neither that it is let go nor that
     anything is kept. */
  const blocked = await open(390, 844, true, {}, student);
  const old = { who: whoOf(student.student_id), missed: [{ id: "wet-amd", day: dayOf(Date.now() - 86_400_000) }] };
  await blocked.ctx.addInitScript(([key, v]) => { const set = Storage.prototype.setItem; set.call(localStorage, key, v); Storage.prototype.setItem = function (kk, vv) { if (kk === key) throw new DOMException("full", "QuotaExceededError"); return set.call(this, kk, vv); }; }, [KEPT_KEY, JSON.stringify(old)]);
  await blocked.page.reload({ waitUntil: "domcontentloaded" });
  await blocked.page.waitForSelector(`${T("vision-scene")}[data-painted]`);
  const seed5 = await begin(blocked.page);
  const r5 = queue(OFFERED_C, seed5, [], ["wet-amd"]);
  const at5 = r5.findIndex((q) => q.id === "wet-amd");
  let e = await drillNow(blocked.page);
  check(at5 >= 0 && at5 < 4 && JSON.stringify(e.options.map((o) => o.id)) === JSON.stringify(r5[0].options), "what the device holds is still asked early: among the first four", String(at5));
  const said5 = r5.slice(0, at5).map((q) => q.id);
  for (const id of said5) { await give(blocked.page, id); await pressNext(blocked.page); await blocked.page.waitForSelector(T("vision-drill-options")); }
  e = await drillNow(blocked.page);
  check(JSON.stringify(e.options.map((o) => o.id)) === JSON.stringify(r5[at5].options) && e.count === `Patient ${at5 + 1} of 10`, "where the round has it", `${e.count}`);
  await give(blocked.page, "wet-amd");
  e = await drillNow(blocked.page);
  check(e.verdict === "Right." && await keptLine(blocked.page) === null && JSON.stringify(await kept(blocked.page)) === JSON.stringify(old), "got right where the write fails, the verdict does not say it is let go: it is still on the device");
  await pressNext(blocked.page);
  await play(blocked.page, seed5, ["wet-amd"], (q, i2) => (i2 === at5 + 1 ? NOT_SURE : q.id), [...said5, "wet-amd"], false);
  check((await drillNow(blocked.page)).score === "9 of 10 right. 1 not sure." && await keptLine(blocked.page) === null && JSON.stringify(await kept(blocked.page)) === JSON.stringify(old), "and the score promises nothing it did not write");
  /* The last patient missed alone, where nothing can be kept: no next day would ask it, so it
     comes back at once, and the line says which miss it means. (Wet AMD is among the first
     four, so the last patient is never it.) */
  await blocked.page.waitForTimeout(550);
  await blocked.page.click(T("vision-drill-again"));
  await blocked.page.waitForSelector(T("vision-drill-options"));
  const seed6 = Number(await blocked.page.getAttribute(T("vision-drill"), "data-seed"));
  const r6 = round(OFFERED_C, seed6, ["wet-amd"]);
  for (let i = 0; i < 9; i += 1) { await give(blocked.page, r6[i].id); await pressNext(blocked.page); await blocked.page.waitForSelector(T("vision-drill-options")); }
  await give(blocked.page, wrongOf(r6[9]));
  check(await blocked.page.textContent(T("vision-drill-next")) === "Next patient", "the last patient missed alone on a device that keeps nothing: there is a patient more");
  await pressNext(blocked.page);
  await blocked.page.waitForFunction(() => document.querySelector('[data-testid="vision-drill"]').dataset.stage === "asking");
  e = await drillNow(blocked.page);
  check(e.count === "Second try 1 of 1" && /^Missed earlier this round\.( This is another view\.)?$/.test(e.hint ?? "") && e.described, "it comes back at once, and the line says the miss was earlier in this round", `${e.count}, ${e.hint}`);
  await give(blocked.page, r6[9].id);
  await pressNext(blocked.page);
  await blocked.page.waitForSelector(T("vision-drill-score"));
  e = await drillNow(blocked.page);
  check(e.score === "9 of 10 right." && e.missed.length === 1 && e.missed[0] === `It was ${nameOf(r6[9].id)} You said ${nameOf(wrongOf(r6[9]))} Second try Right` && await keptLine(blocked.page) === null, "and the score tells its second try, and of nothing kept", JSON.stringify(e.missed));
  await blocked.ctx.close();

  /* A device that takes the write and holds nothing (the write is never read back), and
     that holds again by the time the second try is answered: the wait was decided at the
     tenth answer, so the second try is asked, answered and scored. */
  {
    const q = await open(390, 844, true, {}, student);
    await q.ctx.addInitScript((key) => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (kk, vv) { if (kk === key && !this.getItem("__harness_holds")) return undefined; return set.call(this, kk, vv); }; }, KEPT_KEY);
    await q.page.reload({ waitUntil: "domcontentloaded" });
    await q.page.waitForSelector(`${T("vision-scene")}[data-painted]`);
    const seedQ = await begin(q.page);
    const rQ = round(OFFERED_C, seedQ);
    for (let i = 0; i < 9; i += 1) { await give(q.page, rQ[i].id); await pressNext(q.page); await q.page.waitForSelector(T("vision-drill-options")); }
    await give(q.page, NOT_SURE);
    check(await q.page.textContent(T("vision-drill-next")) === "Next patient" && await kept(q.page) === null, "a write that is not read back keeps nothing: the last patient missed alone has a patient more");
    await pressNext(q.page);
    await q.page.waitForFunction(() => document.querySelector('[data-testid="vision-drill"]').dataset.stage === "asking");
    await q.page.evaluate(() => localStorage.setItem("__harness_holds", "1"));
    const backQ = await drillNow(q.page);
    await give(q.page, backQ.options.find((o) => o.id !== rQ[9].id).id);
    check(await q.page.textContent(T("vision-drill-next")) === "See my score", "the device holds again while the second try is answered: the round still ends after it");
    await pressNext(q.page);
    await q.page.waitForSelector(T("vision-drill-score"));
    const endQ = await drillNow(q.page);
    check(backQ.count === "Second try 1 of 1" && endQ.score === "9 of 10 right. 1 not sure." && endQ.missed.length === 1 && endQ.missed[0] === `It was ${nameOf(rQ[9].id)} You said Not sure Second try Missed again` && await keptLine(q.page) === null, "and the score tells the second try as it went, with no word of waiting or of anything kept", JSON.stringify([backQ.count, endQ.score, endQ.missed]));
    await q.ctx.close();
  }

  /* The last patient missed alone, on a device that keeps it (phase 9): a second try would
     follow its own answer, so there is none. The miss waits for the next day, the score says
     so, and the next day asks it. */
  for (const [unsure, size] of [[false, [390, 844]], [true, [320, 568]]]) {
    const w = await open(size[0], size[1], true, {}, student);
    await pin(w.ctx);
    await w.page.reload({ waitUntil: "domcontentloaded" });
    await w.page.waitForSelector(`${T("vision-scene")}[data-painted]`);
    const tag = unsure ? "the last patient 'not sure' alone" : "the last patient missed alone";
    const seedW = await begin(w.page);
    const rW = round(OFFERED_C, seedW);
    for (let i = 0; i < 9; i += 1) { await give(w.page, rW[i].id); await pressNext(w.page); await w.page.waitForSelector(T("vision-drill-options")); }
    const saidW = unsure ? NOT_SURE : wrongOf(rW[9]);
    await give(w.page, saidW);
    check(await w.page.textContent(T("vision-drill-next")) === "See my score", `${tag}: the key under the verdict is the score's, not a patient's`);
    const heldW = await kept(w.page);
    const missW = { id: rW[9].id, day: dayOf(Date.now()), view: rW[9].view, ...(unsure ? {} : { chosen: saidW }) };
    check(JSON.stringify(heldW?.missed) === JSON.stringify([missW]), `${tag}: the miss is on the device`, JSON.stringify(heldW));
    await pressNext(w.page);
    await w.page.waitForSelector(T("vision-drill-score"));
    let f = await drillNow(w.page);
    const lineW = await keptLine(w.page);
    check(f.stage === "done" && f.count === null && f.score === (unsure ? "9 of 10 right. 1 not sure." : "9 of 10 right."), `${tag}: the round ends at the ten, with no second try`, `${f.stage}, ${f.count}, ${f.score}`);
    check(f.missed.length === 1 && f.missed[0] === `It was ${nameOf(rW[9].id)} You said ${unsure ? "Not sure" : nameOf(saidW)} Second try Waits for the next day you practise`, `${tag}: its row says when the second try is, and not that it was missed again`, JSON.stringify(f.missed));
    check(lineW?.text === "Kept on this device: 1 to ask early, the next day you practise." && lineW.described, `${tag}: and the score says it is kept`, JSON.stringify(lineW));
    const rowFits = await w.page.evaluate(() => { const li = document.querySelector('[data-testid="vision-drill-missed"] li'), p = document.querySelector('[data-testid="vision-panel"]'); return li.scrollWidth <= li.clientWidth && p.scrollWidth <= p.clientWidth && [...li.children].every((c) => c.getBoundingClientRect().right <= li.getBoundingClientRect().right + 0.5); });
    check(rowFits, `${tag}: the longer row is inside the list at ${size[0]} px`);
    /* A day on: it is owed, among the first four, on what was kept of it. */
    await w.page.evaluate((k2) => localStorage.setItem(k2, String(86_400_000)), SHIFT);
    await w.page.reload({ waitUntil: "domcontentloaded" });
    await w.page.waitForSelector(`${T("vision-scene")}[data-painted]`);
    const seedN = await begin(w.page);
    const rN = queue(OFFERED_C, seedN, [], [missW], true);
    const atN = rN.findIndex((q) => q.id === missW.id);
    check(atN >= 0 && atN < 4, `${tag}: the next day's round has it among the first four`, String(atN));
    for (let i = 0; i < atN; i += 1) { await give(w.page, rN[i].id); await pressNext(w.page); await w.page.waitForSelector(T("vision-drill-options")); }
    f = await drillNow(w.page);
    check(f.count === `Patient ${atN + 1} of 10` && f.name === said(byId(missW.id), rN[atN].view) && JSON.stringify(f.options.map((o) => o.id)) === JSON.stringify(rN[atN].options) && (unsure || f.options.some((o) => o.id === saidW)), `${tag}: and asks it there, beside what it was taken for`, `${f.count}, ${f.name}`);
    await give(w.page, missW.id);
    const goneW = await keptLine(w.page);
    check(goneW?.text === "You missed this one yesterday. It no longer comes early in your round." && JSON.stringify((await kept(w.page)).missed) === "[]", `${tag}: got right then, it is let go`, JSON.stringify(goneW));
    await w.ctx.close();
  }
}

/* ── 9 · a miss leads to its deck ── */
/* cards.ts makes the doors (vision_cards_logic.mjs holds its rules). Here: the score shows
   them as it says, for the decks the server lists, and the link is the stage's own address. */
{
  const begin = async (page) => { await page.click(T("vision-drill-door")); await page.waitForSelector(T("vision-drill-options")); return Number(await page.getAttribute(T("vision-drill"), "data-seed")); };
  const give = async (page, id) => { await page.click(id === NOT_SURE ? T("vision-drill-unsure") : optionAt(page, id)); await page.waitForSelector(T("vision-drill-verdict")); };
  /* Plays a round to its score, missing the conditions in `miss` at their first asking, and
     gives back the misses in the score's order. */
  const play = async (page, miss) => {
    const seed = await begin(page);
    const answers = [];
    let early = 0;
    for (;;) {
      const qs = queue(OFFERED_C, seed, answers, [], true);
      if (answers.length === qs.length) break;
      const q = qs[answers.length];
      answers.push(!q.back && miss.includes(q.id) ? (answers.length % 2 ? NOT_SURE : q.options.find((o) => o !== q.id)) : q.id);
      if (await page.$(T("vision-drill-decks")) !== null) early += 1;
      await give(page, answers.at(-1));
      if (await page.$(T("vision-drill-decks")) !== null) early += 1;
      await pressNext(page);
    }
    await page.waitForSelector(T("vision-drill-score"));
    check(early === 0, "no deck is offered beside a question or a verdict: the round is not left half way", `${early} sightings`);
    return tally(queue(OFFERED_C, seed, answers, [], true), answers).missed.map((m) => m.id);
  };
  /* The shelf as it is on screen. */
  const shelf = (page) => page.evaluate(() => {
    const q = (id) => document.querySelector(`[data-testid="${id}"]`);
    const el = q("vision-drill-decks");
    if (!el) return null;
    const ink = (e) => getComputedStyle(e).color;
    const head = q("vision-drill-score"), list = q("vision-drill-missed");
    return {
      after: !!list && !!(list.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING),
      heading: el.querySelector("h3")?.textContent ?? null,
      doors: [...el.querySelectorAll("a")].map((a) => {
        const says = document.getElementById(a.getAttribute("aria-describedby"));
        return { key: a.dataset.value, href: a.getAttribute("href"), text: a.textContent, name: a.getAttribute("aria-label"), says: says?.textContent ?? null, inItem: a.closest("li") !== null && a.closest("li") === says?.closest("li"),
          tall: a.getBoundingClientRect().height, underlined: getComputedStyle(a).textDecorationLine.includes("underline"), saysInk: says ? ink(says) : null };
      }),
      note: q("vision-drill-decks-note")?.textContent ?? null, noteInk: q("vision-drill-decks-note") ? ink(q("vision-drill-decks-note")) : null,
      none: q("vision-drill-nodeck")?.textContent ?? null, noneInk: q("vision-drill-nodeck") ? ink(q("vision-drill-nodeck")) : null,
      headInk: ink(head),
    };
  });
  const NOTE = "Opens the deck in Flashcards. You start it yourself, and the cards it deals may not hold these sentences.";
  const listed = (w) => (w.length === 1 ? w[0] : `${w.slice(0, -1).join(", ")} and ${w.at(-1)}`);
  const withDecks = async (sets, status = 200) => {
    const o = await open(390, 844, true, {}, student);
    if (sets !== undefined) {
      await o.ctx.route("**/api/flashcards/topics", (r) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify({ sets }) }));
      await o.page.reload({ waitUntil: "domcontentloaded" });
      await o.page.waitForSelector(`${T("vision-scene")}[data-painted]`);
    }
    return o;
  };
  const deck = (topic_key, label) => ({ set_key: topic_key, topic_key, label, difficulty: "mixed", total: 50, decks_completed: 0, deck_count: 5 });

  /* The harness's own student: Triage and Glaucoma are the decks. Glaucoma missed has a door;
     dry AMD's deck is not listed, so it has none and is said to. */
  {
    const MINE = [{ topic_key: "triage", label: "Triage" }, { topic_key: "glaucoma", label: "Glaucoma" }];
    const { ctx, page } = await withDecks();
    const writes = [], dealt = [];
    page.on("request", (r) => { if (r.method() !== "GET") writes.push(`${r.method()} ${new URL(r.url()).pathname}`); if (r.url().includes("/api/flashcards/generate")) dealt.push(r.url()); });
    /* Opened again with the listener on, so a write made on opening the screen is heard too. */
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(`${T("vision-scene")}[data-painted]`);
    const missed = await play(page, ["glaucoma", "dry-amd"]);
    const want = doors(missed, OFFERED_C, MINE), none = without(missed, OFFERED_C, MINE);
    let s = await shelf(page);
    check(missed.length === 2 && want.length === 1 && want[0].key === "glaucoma" && none.length === 1, "the round missed glaucoma and dry AMD, and one of the two has a deck of mine", JSON.stringify([missed, want, none]));
    check(s !== null && s.after && s.heading === "Your notes on these are from", "the decks are under the score's misses, with a heading", JSON.stringify(s));
    check(s?.doors.length === 1 && s.doors[0].key === "glaucoma" && s.doors[0].href === hrefOf("glaucoma") && s.doors[0].text === "Glaucoma", "the deck is one link, to the stage's own address", JSON.stringify(s?.doors));
    check(s?.doors[0]?.name === "Glaucoma, flashcard deck" && s.doors[0].says === `You missed ${nameOf("glaucoma")}.` && s.doors[0].inItem, "the link is named as a flashcard deck and described by the miss it is for", JSON.stringify(s?.doors));
    check(s?.doors[0]?.tall >= 44 && s.doors[0].underlined, "the link is a thumb tall and underlined: not colour alone", JSON.stringify(s?.doors));
    check(s?.note === NOTE, "one line says what the link does, and promises no card", s?.note);
    check(s?.none === `The sentences on ${nameOf("dry-amd")} are not from any deck of yours.`, "a miss with no deck of mine is said to have none", s?.none);
    check(s && [s.noteInk, s.noneInk, s.doors[0]?.saysInk].every((c) => c === s.headInk), "every word of it is in the body's ink", JSON.stringify(s && [s.headInk, s.noteInk, s.noneInk, s.doors[0]?.saysInk]));
    check(writes.length === 0, "a round asks the server for nothing but reads", writes.join(", "));
    /* The link can be reached: scrolled to, it is inside the words' box and above the tab bar. */
    const link = page.locator(`${T("vision-drill-decks")} a`);
    await link.scrollIntoViewIfNeeded();
    const seen = await link.evaluate((a) => { const r = a.getBoundingClientRect(), p = document.querySelector('[data-testid="vision-panel"]').getBoundingClientRect(), nav = document.querySelector('[data-testid="game-nav"]').getBoundingClientRect(); return r.top >= p.top - 0.5 && r.bottom <= Math.min(p.bottom, nav.top) - 5; });
    check(seen, "scrolled to, the link is inside the words' box and above the tab bar");
    /* By the keyboard: Tab from "Another round" comes to the link, with a ring, and Enter follows it. */
    await page.focus(T("vision-drill-again"));
    await page.keyboard.press("Tab");
    const ring = await page.evaluate(() => { const a = document.activeElement, st = getComputedStyle(a); return { link: a.matches('[data-testid="vision-drill-decks"] a'), shown: a.matches(":focus-visible"), style: st.outlineStyle, width: parseFloat(st.outlineWidth) }; });
    check(ring.link && ring.shown && ring.style !== "none" && ring.width >= 2, "Tab from the key comes to the link, and the link shows a focus ring", JSON.stringify(ring));
    await page.keyboard.press("Enter");
    await page.waitForURL((u) => u.pathname === "/flashcards", { timeout: 30_000 });
    await page.waitForSelector(T("flash-tonight"));
    await page.waitForFunction(() => document.querySelector('[data-testid="flash-tonight"]').dataset.key === "glaucoma", null, { timeout: 10_000 }).catch(() => {});
    const there = await page.evaluate(() => ({ search: location.search, key: document.querySelector('[data-testid="flash-tonight"]').dataset.key, why: document.querySelector('[data-testid="flash-tonight-why"]').textContent.trim(), name: document.querySelector('[data-testid="flash-tonight-name"]').textContent, view: document.querySelector('[data-testid="flash-stage"]').dataset.view }));
    check(there.search === "?topic=glaucoma" && there.key === "glaucoma" && there.why === "By request" && there.name === "Glaucoma", "Enter on the link opens the stage with that deck as tonight's, by request", JSON.stringify(there));
    check(there.view === "rack" && dealt.length === 0 && writes.length === 0, "and starts nothing: the curtains are shut and no deck is dealt", JSON.stringify([there.view, dealt, writes]));
    await ctx.close();
  }

  /* A student whose decks hold several of the misses: one link a deck, in the order missed,
     a condition with cards in two decks under both. */
  {
    const sets = [deck("near_vision", "Near Vision"), deck("ocular_emergencies", "Ocular Emergencies"), deck("disorders_uvea_retina", "Retina (as the server names it)"), deck("pinhole", "Pinhole Testing")];
    const { ctx, page } = await withDecks(sets);
    const missed = await play(page, ["dry-amd", "wet-amd", "retinal-detachment", "myopia"]);
    const want = doors(missed, OFFERED_C, sets);
    const s = await shelf(page);
    check(missed.length === 4 && want.length === 4 && want.some((d) => d.names.length >= 3), "four misses over four decks, one deck holding three of them", JSON.stringify(want));
    check(JSON.stringify(s?.doors.map((d) => [d.key, d.href, d.text, d.name, d.says])) === JSON.stringify(want.map((d) => [d.key, hrefOf(d.key), d.label, `${d.label}, flashcard deck`, `You missed ${listed(d.names)}.`])), "the links are cards.ts's doors for the round's misses and the server's decks, in its order and its words", JSON.stringify(s?.doors));
    check(s?.none === null && s.note === NOTE, "every miss has a deck: nothing is said to have none");
    /* Spelled out, not asked of cards.ts: this file reads the source, the page the build. */
    check(s?.doors.some((d) => d.key === "disorders_uvea_retina" && d.text === "Retina (as the server names it)" && d.name === "Retina (as the server names it), flashcard deck"), "a deck's name is the server's, whatever it is", JSON.stringify(s?.doors.map((d) => d.text)));
    /* By a press: the link goes to its own deck. */
    await page.click(`${T("vision-drill-decks")} a[data-value="${want[1].key}"]`);
    await page.waitForURL((u) => u.pathname === "/flashcards", { timeout: 30_000 });
    await page.waitForFunction((k) => document.querySelector('[data-testid="flash-tonight"]')?.dataset.key === k, want[1].key, { timeout: 10_000 }).catch(() => {});
    const there = await page.evaluate(() => ({ search: location.search, key: document.querySelector('[data-testid="flash-tonight"]')?.dataset.key, why: document.querySelector('[data-testid="flash-tonight-why"]')?.textContent.trim() }));
    check(there.search === `?topic=${want[1].key}` && there.key === want[1].key && there.why === "By request", "a press on the second link opens the second deck", JSON.stringify(there));
    await ctx.close();
  }

  /* Ten right: nothing was missed and no deck is offered. */
  {
    const { ctx, page } = await withDecks();
    const missed = await play(page, []);
    check(missed.length === 0 && await shelf(page) === null && (await drillNow(page)).score === "10 of 10 right.", "ten right: no deck is offered");
    await ctx.close();
  }
  /* No decks, and a read of them that failed: the score is as it was, with nothing said. */
  for (const [what, sets, status] of [["no decks listed", [], 200], ["the read of my decks failed", [], 500]]) {
    const before = errors.length;
    const { ctx, page } = await withDecks(sets, status);
    const missed = await play(page, ["glaucoma"]);
    /* The browser logs the 500 this step asked for; any other error stays. */
    if (status === 500) for (let i = errors.length - 1; i >= before; i -= 1) if (/status of 500/.test(errors[i])) errors.splice(i, 1);
    const d = await drillNow(page);
    check(missed.length === 1 && await shelf(page) === null && d.score.startsWith("9 of 10 right.") && await page.$(T("vision-drill-missed")) !== null, `${what}: the score and its misses are there, and no deck and no word about one`, JSON.stringify(d.score));
    await ctx.close();
  }
  /* Every miss without a deck of mine: the one sentence, and no heading over nothing. */
  {
    const { ctx, page } = await withDecks([deck("triage", "Triage")]);
    const missed = await play(page, ["glaucoma", "cataract"]);
    const s = await shelf(page);
    check(s !== null && s.heading === null && s.doors.length === 0 && s.note === null && s.none === `The sentences on ${listed(missed.map(nameOf))} are not from any deck of yours.`, "two misses and no deck of mine for either: one sentence, no heading and no link", JSON.stringify(s));
    await ctx.close();
  }
}

check(errors.length === 0, "no console or page error in any of it", errors.slice(0, 3).join(" | "));
await b.close();
console.log(`\nvision_assert: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
