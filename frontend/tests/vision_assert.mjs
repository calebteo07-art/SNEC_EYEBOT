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
 *     board's number is still there, and outside the middle the bytes are the healthy ones;
 *   - the words: the line is the picture's accessible name and a status, every marked word
 *     is a switch's label, every sentence on the plate is the ledger's for the condition
 *     shown, the plate says the strength is an illustration, and what a sentence names that
 *     no picture shows (angle closure's pain and nausea) is said under it (criteria 1, 3, 7);
 *   - the keyboard: arrows move both radio groups, Space flips a switch and the healthy
 *     eye (criterion 6);
 *   - the fold: the page never scrolls, the picture, the views and the healthy eye are
 *     above the tab bar at every size, the words scroll in their own box, the box shows
 *     that it scrolls, and its last control comes above the tab bar (criterion 5);
 *   - nothing loops, so there is no frame rate to hold (criterion 8; the craft gate measures
 *     the page's own at 4x CPU slowdown). What can be slow is a repaint, so that is timed:
 *     a view's first blur, and a switch after it.
 *
 * Run: node frontend/tests/vision_assert.mjs http://127.0.0.1:3177 */
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import path from "node:path";
import { admin, student, seededContext } from "./_mocks.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
const ledger = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../src/components/vision/sources.json"), "utf8"));
const nameOf = (id) => ledger.conditions.find((c) => c.id === id).name;
/* The conditions on the screen, in its order, and the views: the walks below go through all. */
const CONDITIONS = ["cataract", "presbyopia", "myopia", "dilated-pupil", "angle-closure", "glaucoma", "advanced-glaucoma", "retinitis-pigmentosa", "dry-amd", "wet-amd"];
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
    "the ten conditions are offered, each under the ledger's name");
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
    check((await px("tunnel", 480, 320)).join() === (await px("healthy", 480, 320)).join() && await ledOf("tunnel") > 0.6 * await ledOf("healthy"), "the middle keeps its own bytes, and most of the board's number is still there", `${await ledOf("tunnel")} of ${await ledOf("healthy")} red pixels`);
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
    const gone = await px("centre", 480, 320);
    check(gone.every((v) => v === tunnelGrey), "the middle is the same even grey the tunnel's edge is", `${gone} against ${tunnelGrey}`);
    check((await Promise.all(CORNERS.map(async ([x, y]) => (await px("centre", x, y)).join() === (await px("healthy", x, y)).join()))).every(Boolean) && await ledOf("centre") < 0.34 * await ledOf("healthy"), "the corners keep their own bytes, and most of the board's number is under the loss", `${await ledOf("centre")} of ${await ledOf("healthy")} red pixels`);
    {
      const pl = await plateOf();
      check(pl.quotes.join("|") === "Dry AMD progresses slowly with gradual central vision loss" && pl.marks.join() === "central vision loss" && await left() === "", "its plate is the half of the sentence that is about dry AMD: wet AMD's distortion is never beside this picture", `${pl.quotes.join(" | ")} / ${pl.marks}`);
    }
    await view(page, "label");
    check(await painted(page) === "label:centreLoss" && (await bytes(page)).hash !== healthy.label, "up close the middle of the label is lost too: a field loss is drawn in every view", await painted(page));
    await press(page, "vision-switch-centreLoss");
    check((await bytes(page)).hash === healthy.label, "and with its switch off the label is the healthy picture, byte for byte");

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
    /* How far from the middle the furthest changed pixel is, as a share of the way to a corner. */
    const rim = await page.evaluate(() => { const p = window.__kept.wet, q = window.__kept.healthy; let far = 0; for (let y = 0; y < 640; y += 1) for (let x = 0; x < 960; x += 1) { const i = (y * 960 + x) * 4; if (p[i] !== q[i] || p[i + 1] !== q[i + 1] || p[i + 2] !== q[i + 2]) far = Math.max(far, Math.hypot(x + 0.5 - 480, y + 0.5 - 320) / Math.hypot(480, 320)); } return far; });
    check(rim > 0.15 && rim < 0.4, "every pixel it changes is in the middle: outside it the bytes are the healthy picture's", rim.toFixed(3));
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

/* ── 5 · nothing loops, and a repaint is quick on a slow phone ── */
for (const motion of ["no-preference", "reduce"]) {
  const { ctx, page } = await open(390, 844, true, { reducedMotion: motion });
  await view(page, "night");
  await page.waitForTimeout(600);
  const running = await page.evaluate(() => document.querySelector('[data-testid="vision-root"]').getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
  check(running === 0, `motion ${motion}: nothing on the screen is animating at rest`, String(running));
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

check(errors.length === 0, "no console or page error in any of it", errors.slice(0, 3).join(" | "));
await b.close();
console.log(`\nvision_assert: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
