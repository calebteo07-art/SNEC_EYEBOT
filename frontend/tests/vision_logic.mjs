/* The vision simulator's rules (docs/design-locks.md, "Through their eyes", criteria 1 to 3).
 *
 * The screen draws from two pure modules, and this holds both to the ledger
 * (src/components/vision/sources.json, itself held to the card bank and the knowledge base by
 * tests/content/test_vision_sources.py):
 *   plan.ts     which effects are drawn for a condition in a view, and every word about them;
 *   effects.ts  what each effect does to the pixels.
 *
 * 1. Nothing is drawn, named or said that the ledger does not give the condition: every
 *    operation is one of its kinds, every label is words from its own sentence, and the
 *    outcome line is a frame of fixed words around those labels and nothing else.
 * 2. A view with no operation is the healthy picture, byte for byte.
 * 3. No effect has a hard edge, and none touches what its sentence does not name (a halo is
 *    round a lamp, blur moves no light in or out of the picture).
 *
 * 4. What a condition's sentences name and the picture cannot show (pain, nausea, a
 *    sensitivity to light) is said in words, in the sentence's own, and never drawn or put
 *    in the line about the picture.
 *
 * It cannot see the corridor: tests/vision_assert.mjs reads the canvas in a browser.
 *
 * Run: node --experimental-strip-types frontend/tests/vision_logic.mjs */
import assert from "node:assert";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  DRAWN_IN, OFFERED, ORDER, PHRASES, VIEWS, drawable, effectsOf, plan, unseenOf,
} from "../src/components/vision/plan.ts";
import { render, soften } from "../src/components/vision/effects.ts";

const SRC = path.resolve(import.meta.dirname, "../src/components/vision");
const ledger = JSON.parse(readFileSync(path.join(SRC, "sources.json"), "utf8"));
const byId = Object.fromEntries(ledger.conditions.map((c) => [c.id, c]));
const kindsOf = (c) => c.effects.map((e) => e.kind);
const views = VIEWS.map((v) => v.id);
const subsets = (xs) => xs.reduce((acc, x) => acc.flatMap((s) => [s, [...s, x]]), [[]]);

/* ── 0 · the tables cover each other ── */
assert.deepEqual(views, ["board", "label", "night"], "three views: the board far away, the label up close, the corridor at night");
assert.deepEqual(VIEWS.map((v) => v.place), ["the queue board, far away", "the drop label, up close", "the corridor at night"], "the line names each view by what it shows and how far it is");
assert.deepEqual(VIEWS.map((v) => v.label), ["Board", "Label", "Night"], "one short word each: three fit a row at 320px");
assert.deepEqual(Object.keys(DRAWN_IN).sort(), Object.keys(PHRASES).sort(), "every kind that can be drawn has words, and the other way round");
assert.deepEqual([...ORDER].sort(), Object.keys(DRAWN_IN).sort(), "every kind that can be drawn has a place in the order, once");
const ledgerKinds = new Set(ledger.conditions.flatMap(kindsOf));
for (const kind of Object.keys(DRAWN_IN)) {
  assert.ok(ledgerKinds.has(kind), `plan.ts can draw "${kind}", which no condition in the ledger has`);
  assert.ok(DRAWN_IN[kind].length > 0 && DRAWN_IN[kind].every((v) => views.includes(v)), `"${kind}" is drawn in a view that exists`);
}
/* The lock: haloes and the night's loss are drawn at night only, near blur on the label only. */
assert.deepEqual(DRAWN_IN.halo, ["night"]);
assert.deepEqual(DRAWN_IN.nightLoss, ["night"]);
assert.deepEqual(DRAWN_IN.nearBlur, ["label"]);
/* And distance blur is its mirror: the two far views, never the label. */
assert.deepEqual(DRAWN_IN.distanceBlur, ["board", "night"]);

/* ── 1 · what is offered ── */
assert.deepEqual(OFFERED, ["cataract", "presbyopia", "myopia", "dilated-pupil", "angle-closure"], "the five conditions whose every effect has a renderer, short sight beside the presbyopia its card contrasts it with");
/* The check of phase 2b: the list grows only with what can be drawn whole, and nothing that
   can be is held back. */
assert.deepEqual(ledger.conditions.filter(drawable).map((c) => c.id).sort(), [...OFFERED].sort(), "every condition that can be drawn whole is offered, and no other");
for (const id of OFFERED) {
  assert.ok(byId[id], `"${id}" is offered and is not in the ledger`);
  assert.ok(drawable(byId[id]), `"${id}" is offered and cannot be drawn whole`);
}
/* A condition is drawn whole or not at all. */
assert.ok(!drawable(byId["retinal-detachment"]), "a condition with an effect nothing can draw yet is not drawable");
assert.ok(!drawable({ ...byId.cataract, effects: [...byId.cataract.effects, { kind: "sparkle", sources: [{ file: "x", quote: "sparkles everywhere in the eye" }] }] }),
  "one unknown kind makes the whole condition undrawable: it is never half drawn");
assert.ok(!drawable({ ...byId.presbyopia, effects: [{ kind: "nearBlur", sources: [{ file: "x", quote: "A sentence that has none of the words for it." }] }] }),
  "an effect whose sentence carries none of its words has no label, so the condition is not drawable");
assert.throws(() => plan(byId["retinal-detachment"], "board", new Set(), false), /cannot be drawn/, "planning a condition that cannot be drawn is an error, not a partial picture");

/* ── 2 · every label is the sentence's own words ── */
for (const id of OFFERED) {
  const c = byId[id];
  const effects = effectsOf(c);
  assert.deepEqual(effects.map((e) => e.kind), kindsOf(c), `${id}: one switch per effect the ledger gives it, in the ledger's order`);
  for (const e of effects) {
    const cited = c.effects.find((x) => x.kind === e.kind).sources.map((s) => s.quote);
    assert.ok(cited.includes(e.quote), `${id}/${e.kind}: the plate's sentence is one the ledger cites for this effect`);
    assert.ok(e.quote.toLowerCase().includes(e.words.toLowerCase()), `${id}/${e.kind}: "${e.words}" is in its sentence`);
    assert.ok(e.at >= 0 && e.quote.slice(e.at, e.at + e.words.length).toLowerCase() === e.words.toLowerCase(), `${id}/${e.kind}: the mark is where the words are`);
  }
}
const label = (id, kind) => effectsOf(byId[id]).find((e) => e.kind === kind).words.toLowerCase();
assert.equal(label("cataract", "blur"), "blur", "not the sentence's \"gradual blur\": gradual is about time, and the picture is still");
assert.equal(effectsOf(byId.cataract).find((e) => e.kind === "glare").quote, "Cataract causes gradual blur, poor night vision, faded colours, glare and haloes.",
  "glare is drawn by day too, so its sentence is the one that gives it no time of day, never \"night-time glare\"");
assert.equal(label("cataract", "halo"), "haloes");
assert.equal(label("cataract", "fade"), "faded colours");
assert.equal(label("cataract", "nightLoss"), "poor night vision");
assert.equal(label("presbyopia", "nearBlur"), "poor near vision");
assert.equal(label("dilated-pupil", "nearBlur"), "blurred near vision");
assert.equal(label("dilated-pupil", "glare"), "glare");
assert.equal(effectsOf(byId["dilated-pupil"]).find((e) => e.kind === "glare").quote, "Dilated pupils let in more light, causing glare/photophobia; sunglasses ease the discomfort outdoors.",
  "the drops' glare is cut from the card that says glare, never from \"photosensitivity\"");
assert.ok(byId["dilated-pupil"].effects.find((e) => e.kind === "glare").sources.every((s) => /glare/i.test(s.quote)), "and no sentence without the word is cited for it");
assert.equal(label("angle-closure", "halo"), "haloes around lights");
assert.equal(label("angle-closure", "blur"), "blurred vision");
assert.equal(label("myopia", "distanceBlur"), "blurs distance vision");
{
  const e = effectsOf(byId.myopia)[0];
  assert.equal(e.quote, "Uncorrected myopia blurs distance vision but the eye is otherwise healthy, so the pinhole produces a marked improvement.",
    "the plate's sentence is the one that says the picture is the eye without its glasses, quoted to its full stop");
  assert.equal(e.words, "blurs distance vision", "and its label is in the sentence's own case, never the other card's \"blurs DISTANCE vision\"");
}

/* ── 3 · every plan, in every state ── */
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
let plans = 0;
for (const id of OFFERED) {
  const c = byId[id];
  const mine = kindsOf(c);
  const words = Object.fromEntries(effectsOf(c).map((e) => [e.kind, e.words.toLowerCase()]));
  for (const view of VIEWS) for (const off of subsets(mine)) for (const healthy of [false, true]) {
    const p = plan(c, view.id, new Set(off), healthy);
    plans += 1;
    const where = `${id}, ${view.id}, off [${off}], healthy ${healthy}`;
    for (const op of p.ops) {
      assert.ok(mine.includes(op), `${where}: draws "${op}", which the ledger does not give ${id}`);
      assert.ok(DRAWN_IN[op].includes(view.id), `${where}: draws "${op}" in a view it is not drawn in`);
      assert.ok(!off.includes(op), `${where}: draws "${op}", which is switched off`);
      assert.ok(!healthy, `${where}: the healthy eye has an effect`);
    }
    assert.deepEqual(p.ops, ORDER.filter((k) => p.ops.includes(k)), `${where}: the operations are in the one order`);
    const expected = healthy ? [] : mine.filter((k) => DRAWN_IN[k].includes(view.id) && !off.includes(k));
    assert.deepEqual([...p.ops].sort(), [...expected].sort(), `${where}: every effect that is on and belongs to this view is drawn`);
    assert.equal(p.clear, p.ops.length === 0, `${where}: "clear" means nothing is drawn`);
    assert.deepEqual(p.switches.map((s) => s.kind), mine, `${where}: a switch per ledger effect`);
    for (const s of p.switches) {
      assert.equal(s.here, DRAWN_IN[s.kind].includes(view.id), `${where}: the "${s.kind}" switch knows whether this view draws it`);
      assert.equal(s.on, !off.includes(s.kind), `${where}: the "${s.kind}" switch shows its own state`);
    }
    /* The line: fixed frames, the view's own words, the condition's name, and labels. */
    const said = mine.filter((k) => p.ops.includes(k)).map((k) => words[k]);
    const Place = view.place.charAt(0).toUpperCase() + view.place.slice(1);
    if (healthy) {
      assert.equal(p.line, `A healthy eye. ${Place}.`, where);
    } else if (p.clear) {
      const none = mine.every((k) => !DRAWN_IN[k].includes(view.id));
      assert.equal(p.line, `${c.name}. ${Place}: clear. ${none ? "Your notes name no effect here." : "Every effect here is switched off."}`, where);
    } else {
      const list = said.length === 1 ? said[0] : `${said.slice(0, -1).join(", ")} and ${said.at(-1)}`;
      assert.equal(p.line, `${c.name}. ${Place}: ${list}.`, where);
    }
    /* Whatever the frame, the line never names an effect that is not drawn. */
    for (const k of mine) if (!p.ops.includes(k)) assert.ok(!new RegExp(`\\b${esc(words[k])}\\b`).test(p.line.replace(c.name, "")), `${where}: the line names "${words[k]}", which is not drawn`);
    /* What is named and cannot be drawn: the same in every state, in a sentence the plate
       shows, never a switch and never in the line about the picture. */
    const unseen = unseenOf(c);
    assert.deepEqual(unseen.map((u) => u.toLowerCase()), (c.unseen ?? []).map((u) => u.toLowerCase()), `${where}: the unseen are the ledger's, in its order`);
    for (const u of unseen) {
      assert.ok(p.switches.some((s) => s.quote.includes(u)), `${where}: "${u}" is in no sentence on the plate, letter for letter`);
      assert.ok(!p.switches.some((s) => s.words.toLowerCase().includes(u.toLowerCase()) || u.toLowerCase().includes(s.words.toLowerCase())), `${where}: "${u}" is a switch's words`);
      assert.ok(!p.line.toLowerCase().includes(u.toLowerCase()), `${where}: the line is about the picture and names "${u}"`);
    }
    assert.equal(p.left, unseen.length ? `Not in the picture: ${unseen.length === 1 ? unseen[0] : `${unseen.slice(0, -1).join(", ")} and ${unseen.at(-1)}`}.` : "", where);
  }
}
/* The lines as a student reads them, word for word (the loop above shares the code's frame). */
const lineOf = (id, view, off = [], healthy = false) => plan(byId[id], view, new Set(off), healthy).line;
assert.equal(lineOf("cataract", "board"), "Cataract. The queue board, far away: blur, glare and faded colours.");
assert.equal(lineOf("presbyopia", "label"), "Presbyopia. The drop label, up close: poor near vision.");
assert.equal(lineOf("presbyopia", "night"), "Presbyopia. The corridor at night: clear. Your notes name no effect here.");
assert.equal(lineOf("cataract", "label", ["blur", "fade"]), "Cataract. The drop label, up close: clear. Every effect here is switched off.");
assert.equal(lineOf("cataract", "night", [], true), "A healthy eye. The corridor at night.");
assert.equal(lineOf("dilated-pupil", "board"), "After dilating drops. The queue board, far away: glare.");
assert.equal(lineOf("dilated-pupil", "label"), "After dilating drops. The drop label, up close: blurred near vision.");
assert.equal(lineOf("dilated-pupil", "night"), "After dilating drops. The corridor at night: glare.");
assert.equal(lineOf("dilated-pupil", "label", ["nearBlur"]), "After dilating drops. The drop label, up close: clear. Every effect here is switched off.");
assert.equal(lineOf("angle-closure", "board"), "Acute angle-closure glaucoma. The queue board, far away: blurred vision.");
assert.equal(lineOf("angle-closure", "night"), "Acute angle-closure glaucoma. The corridor at night: haloes around lights and blurred vision.");
assert.equal(lineOf("angle-closure", "night", ["blur"]), "Acute angle-closure glaucoma. The corridor at night: haloes around lights.");
assert.equal(lineOf("myopia", "board"), "Short sight (myopia). The queue board, far away: blurs distance vision.");
assert.equal(lineOf("myopia", "night"), "Short sight (myopia). The corridor at night: blurs distance vision.");
assert.equal(lineOf("myopia", "label"), "Short sight (myopia). The drop label, up close: clear. Your notes name no effect here.");
assert.equal(lineOf("myopia", "board", ["distanceBlur"]), "Short sight (myopia). The queue board, far away: clear. Every effect here is switched off.");
assert.equal(plans, (2 ** 5 + 2 ** 1 + 2 ** 1 + 2 ** 2 + 2 ** 2) * 3 * 2, "every state of the five conditions was planned");

/* ── 3b · named in the notes, and not in the picture ── */
const left = (id) => plan(byId[id], "board", new Set(), false).left;
assert.equal(left("angle-closure"), "Not in the picture: painful red eye and nausea.", "the pain, the red eye and the nausea are carried by words (the lock)");
assert.equal(left("dilated-pupil"), "Not in the picture: photosensitivity and photophobia.", "how the light feels has no picture");
assert.equal(left("cataract"), "", "a condition whose sentences name nothing else says nothing");
assert.equal(left("presbyopia"), "");
assert.equal(left("myopia"), "Not in the picture: the pinhole produces a marked improvement.", "the plate's sentence ends on the pinhole, and the picture is the eye without one");
assert.equal(plan(byId["angle-closure"], "night", new Set(["halo", "blur"]), true).left, left("angle-closure"), "it is about the condition, so no view, switch or healthy eye changes it");
assert.deepEqual(unseenOf({ ...byId["angle-closure"], unseen: ["NAUSEA"] }), ["nausea"], "the words are shown as the sentence writes them");
/* An unseen word the plate cannot show beside its sentence makes the condition undrawable:
   here the sentences that say "older adult" are cited, and no label is cut from them. */
const hidden = { ...byId.cataract, unseen: ["older adult"] };
assert.ok(byId.cataract.effects.some((e) => e.sources.some((s) => s.quote.includes("older adult"))) && !effectsOf(byId.cataract).some((e) => e.quote.includes("older adult")), "the case: cited, and not on the plate");
assert.ok(!drawable(hidden), "named in a sentence the plate does not show: not drawable");
assert.throws(() => plan(hidden, "board", new Set(), false), /cannot be drawn/);
assert.ok(!drawable({ ...byId.cataract, unseen: ["nausea"] }), "words of no sentence of its own: not drawable");
assert.ok(!drawable({ ...byId["angle-closure"], unseen: ["blurred vision"] }), "a switch's own words are drawn, so they are never unseen");

/* What the lock says each view shows. */
const ops = (id, view, off = []) => plan(byId[id], view, new Set(off), false).ops;
assert.deepEqual(ops("presbyopia", "board"), [], "presbyopia leaves the far board clear");
assert.deepEqual(ops("presbyopia", "night"), [], "and the corridor at night");
assert.deepEqual(ops("presbyopia", "label"), ["nearBlur"], "and blurs the label up close");
assert.ok(plan(byId.presbyopia, "board", new Set(), false).clear);
assert.deepEqual(ops("cataract", "night"), ["blur", "nightLoss", "fade", "glare", "halo"]);
/* After the drops: far away only the lamps' glare, up close only the blur. */
assert.deepEqual(ops("dilated-pupil", "board"), ["glare"]);
assert.deepEqual(ops("dilated-pupil", "label"), ["nearBlur"]);
assert.deepEqual(ops("dilated-pupil", "night"), ["glare"]);
/* Angle closure: blurred everywhere, haloes where the lock draws them. */
assert.deepEqual(ops("angle-closure", "board"), ["blur"]);
assert.deepEqual(ops("angle-closure", "label"), ["blur"]);
assert.deepEqual(ops("angle-closure", "night"), ["blur", "halo"]);
/* Short sight is drawn where presbyopia is not: far away, by day and by night, and nothing
   on the label. */
assert.deepEqual(ops("myopia", "board"), ["distanceBlur"]);
assert.deepEqual(ops("myopia", "night"), ["distanceBlur"]);
assert.deepEqual(ops("myopia", "label"), [], "nothing is drawn on the label for short sight: its sentences name distance alone");
assert.equal(plan(byId.cataract, "night", new Set(), false).line, "Cataract. The corridor at night: blur, glare, haloes, faded colours and poor night vision.",
  "the line names the effects in the order the sentence and the switches do");
assert.ok(!ops("cataract", "board").includes("halo") && !ops("cataract", "board").includes("nightLoss"), "by day the cataract's haloes and night loss are not drawn");
assert.ok(!ops("cataract", "label").includes("glare"), "no lamp is in the close view, so no glare is drawn there");

/* ── 4 · the pixels ── */
const W = 96, H = 64;
/* A test picture: a dark wall, a saturated stripe, a bright lamp, and noise so blur has work. */
function picture() {
  const px = new Uint8ClampedArray(W * H * 4);
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const i = (y * W + x) * 4;
    const stripe = x >= 60 && x < 70;
    const lamp = Math.hypot(x - 30, y - 20) < 3;
    px[i] = lamp ? 255 : stripe ? 220 : 40 + Math.floor(rnd() * 30);
    px[i + 1] = lamp ? 250 : stripe ? 40 : 60 + Math.floor(rnd() * 30);
    px[i + 2] = lamp ? 235 : stripe ? 40 : 90 + Math.floor(rnd() * 30);
    px[i + 3] = 255;
  }
  return px;
}
const LAMP = [{ x: 30, y: 20, r: 3 }];
const base = picture();
const frozen = picture();
const at = (px, x, y) => [px[(y * W + x) * 4], px[(y * W + x) * 4 + 1], px[(y * W + x) * 4 + 2]];
const sum = (px) => { let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i] + px[i + 1] + px[i + 2]; return s; };
const sat = (rgb) => Math.max(...rgb) - Math.min(...rgb);
const lum = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
const differs = (a, b) => a.some((v, i) => v !== b[i]);
/* The largest step between neighbours that an effect adds: a hard edge is a large one. A
   pixel already at full white cannot take more, so a step onto one is the lamp's own edge. */
function steepest(before, after) {
  let worst = 0;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W - 1; x += 1) for (let ch = 0; ch < 3; ch += 1) {
    const i = (y * W + x) * 4 + ch;
    if (after[i] === 255 || after[i + 4] === 255) continue;
    const added = (after[i + 4] - before[i + 4]) - (after[i] - before[i]);
    worst = Math.max(worst, Math.abs(added));
  }
  return worst;
}

const clear = render(base, W, H, [], LAMP);
assert.ok(clear !== base, "render returns a picture of its own");
assert.deepEqual(clear, base, "no operation: the healthy picture, byte for byte");
for (const kind of ORDER) {
  const out = render(base, W, H, [kind], LAMP);
  assert.deepEqual(base, frozen, `${kind}: the healthy picture handed in is not written to`);
  assert.equal(out.length, base.length);
  assert.ok(differs(out, base), `${kind}: switching it on changes the picture`);
  for (let i = 3; i < out.length; i += 4) assert.equal(out[i], 255, `${kind}: the picture stays opaque`);
  assert.deepEqual(render(base, W, H, [kind], LAMP), out, `${kind}: the same picture every time (nothing random, nothing timed)`);
}
assert.throws(() => render(base, W, H, ["sparkle"], LAMP), /no way to draw/, "an operation with no renderer is an error, not a skipped step");

/* Blur spreads light and makes none: the total holds, and the stripe's edge softens. */
for (const kind of ["blur", "nearBlur", "distanceBlur"]) {
  const out = render(base, W, H, [kind], LAMP);
  assert.ok(Math.abs(sum(out) - sum(base)) / sum(base) < 0.01, `${kind}: the picture is as bright as before (${sum(out)} against ${sum(base)})`);
  assert.ok(at(out, 59, 40)[0] > at(base, 59, 40)[0] + 20 && at(out, 60, 40)[0] < at(base, 60, 40)[0] - 20, `${kind}: the stripe's edge is spread across its neighbours`);
}
/* The blur against the plainest way to write it: three passes of a 13-wide box, edges held,
   at sizes shorter than the box, as long as it, and longer. */
function naive(src, w, h) {
  let px = new Uint8ClampedArray(src);
  const pass = (from, horizontal) => {
    const to = new Uint8ClampedArray(from);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) for (let ch = 0; ch < 3; ch += 1) {
      let acc = 0;
      for (let k = -6; k <= 6; k += 1) {
        const xx = horizontal ? Math.min(w - 1, Math.max(0, x + k)) : x, yy = horizontal ? y : Math.min(h - 1, Math.max(0, y + k));
        acc += from[(yy * w + xx) * 4 + ch];
      }
      to[(y * w + x) * 4 + ch] = acc / 13;
    }
    return to;
  };
  for (let i = 0; i < 3; i += 1) px = pass(pass(px, true), false);
  return px;
}
for (const [w, h] of [[1, 1], [2, 1], [1, 5], [5, 3], [7, 7], [12, 13], [13, 13], [14, 14], [15, 9], [40, 23]]) {
  const src = new Uint8ClampedArray(w * h * 4).map((_, i) => (i % 4 === 3 ? 255 : (i * 7919 + 13) % 256));
  assert.deepEqual(soften(src, w, h), naive(src, w, h), `the blur of a ${w} by ${h} picture is the plain box blur, byte for byte`);
}
/* A lamp half out of the picture, or wholly out, or between pixels, draws what is in reach. */
for (const kind of ["glare", "halo"]) {
  for (const l of [{ x: -4, y: 10.5, r: 3 }, { x: W + 2, y: H + 2, r: 3 }, { x: 30.4, y: 20.7, r: 2.5 }, { x: -500, y: -500, r: 3 }]) {
    const out = render(base, W, H, [kind], [l]);
    for (let i = 0; i < out.length; i += 1) assert.ok(out[i] >= base[i] && (i % 4 !== 3 || out[i] === 255), `${kind}: a lamp at ${l.x},${l.y} only adds light and leaves the picture opaque`);
  }
  assert.deepEqual(render(base, W, H, [kind], [{ x: -500, y: -500, r: 3 }]), base, `${kind}: a lamp far outside the picture draws nothing`);
}
/* Faded colours: less colour, the same lightness. */
{
  const out = render(base, W, H, ["fade"], LAMP);
  const a = at(base, 65, 40), b = at(out, 65, 40);
  assert.ok(sat(b) < sat(a) * 0.6 && sat(b) > 0, `fade: the stripe keeps some colour and loses most of it (${sat(a)} to ${sat(b)})`);
  assert.ok(Math.abs(lum(a) - lum(b)) < 2, "fade: and stays as light as it was");
}
/* Poor night vision: the dim parts go, the lamp stays. */
{
  const out = render(base, W, H, ["nightLoss"], LAMP);
  assert.ok(lum(at(out, 5, 50)) < lum(at(base, 5, 50)) * 0.5, "nightLoss: the dim wall is much dimmer");
  assert.ok(lum(at(out, 30, 20)) > 240, "nightLoss: the lamp is still lit");
  for (let i = 0; i < out.length; i += 1) assert.ok(out[i] <= base[i], "nightLoss: nothing gets brighter");
  assert.ok(sat(at(out, 65, 40)) <= sat(at(base, 65, 40)), "nightLoss: no colour is added (the stripe is no more saturated than before)");
  const was = at(base, 65, 40), now = at(out, 65, 40);
  assert.ok(Math.abs(now[1] / now[0] - was[1] / was[0]) < 0.03, `nightLoss: the stripe keeps its hue (${was} to ${now})`);
}
/* Glare and haloes: light is added round a lamp, softly, and nowhere else. */
for (const kind of ["glare", "halo"]) {
  const out = render(base, W, H, [kind], LAMP);
  for (let i = 0; i < out.length; i += 1) assert.ok(out[i] >= base[i], `${kind}: only adds light`);
  assert.deepEqual(at(out, 90, 60), at(base, 90, 60), `${kind}: far from the lamp nothing changes`);
  assert.deepEqual(render(base, W, H, [kind], []), base, `${kind}: with no lamp in the view, nothing is drawn`);
  assert.ok(steepest(base, out) <= 40, `${kind}: no hard edge (the steepest step it adds is ${steepest(base, out)} of 255)`);
  /* The sources name no colour for either, so the light is white: the same on each channel. */
  for (const x of [36, 40, 44]) {
    const gain = at(out, x, 20).map((v, ch) => v - at(base, x, 20)[ch]);
    assert.ok(Math.max(...gain) - Math.min(...gain) <= 1 && at(out, x, 20).every((v) => v < 255), `${kind}: the light added is white, with no tint (gain ${gain} at ${x})`);
  }
}
{
  /* A halo is a ring: brighter at its radius than between the ring and the lamp. */
  const out = render(base, W, H, ["halo"], LAMP);
  const gain = (x) => lum(at(out, x, 20)) - lum(at(base, x, 20));
  const profile = Array.from({ length: 30 }, (_, d) => gain(30 + 4 + d));
  const peak = profile.indexOf(Math.max(...profile));
  assert.ok(peak > 2 && profile[peak] > 25 && profile[0] < profile[peak] * 0.5, `halo: a ring away from the lamp, not a disc on it (gain by distance: ${profile.slice(0, 12).map(Math.round)})`);
  /* Glare is the other shape: strongest at the lamp, falling away. */
  const g = render(base, W, H, ["glare"], LAMP);
  const gg = (x) => lum(at(g, x, 20)) - lum(at(base, x, 20));
  assert.ok(gg(35) > gg(40) && gg(40) > gg(46) && gg(35) > 25, "glare: strongest beside the lamp and falling away");
}
/* The blurred picture is the slow step and the screen keeps it: handing it back changes
   nothing, and it is not used when no blur is on. */
{
  const soft = soften(base, W, H);
  assert.deepEqual(base, frozen, "soften does not write to the healthy picture");
  for (const set of [["blur"], ["nearBlur"], ["distanceBlur"], ["blur", "fade", "glare"]]) assert.deepEqual(render(base, W, H, set, LAMP, soft), render(base, W, H, set, LAMP), `[${set}]: a kept blur gives the same picture`);
  assert.deepEqual(render(base, W, H, ["blur"], LAMP, soft), render(base, W, H, ["nearBlur"], LAMP), "blur and near blur are the same blur: the views tell them apart, not the strength");
  assert.deepEqual(render(base, W, H, ["distanceBlur"], LAMP), soft, "distance blur is that blur too, and nothing else: no lamp's light, no colour lost");
  assert.deepEqual(render(base, W, H, ["distanceBlur"], LAMP, soft), soft, "and from the kept blur it is the kept blur");
  assert.deepEqual(render(base, W, H, ["fade"], LAMP, soft), render(base, W, H, ["fade"], LAMP), "a kept blur is not used when no blur is on");
  assert.deepEqual(render(base, W, H, [], LAMP, soft), base, "and never for the healthy picture");
  const again = render(base, W, H, ["blur", "fade"], LAMP, soft);
  assert.deepEqual(soften(base, W, H), soft, "render does not write to the kept blur");
  assert.ok(differs(again, soft));
}
/* The order is fixed, so two switches give one picture whichever was pressed first. */
assert.deepEqual(render(base, W, H, ["glare", "nightLoss"], LAMP), render(base, W, H, ["nightLoss", "glare"], LAMP), "the caller's order does not change the picture");
{
  /* And the order matters: dimming after the lamps' light is another picture, so the check above can fail. */
  const lit = render(base, W, H, ["glare"], LAMP);
  assert.ok(differs(render(lit, W, H, ["nightLoss"], LAMP), render(base, W, H, ["nightLoss", "glare"], LAMP)));
}

console.log(`PASS: vision logic (${plans} plans, ${ORDER.length} effects)`);
