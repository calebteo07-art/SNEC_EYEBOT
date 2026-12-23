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
 * 5. A field loss is a soft-edged grey where the eye sees nothing, and a stage is only what
 *    its own sentence says: glaucoma's "lost first" is the edge of the picture, the tunnel is
 *    advanced glaucoma's and retinitis pigmentosa's, the centre is dry AMD's.
 *
 * 6. Distortion moves the middle of the picture and takes nothing from it: lines there are
 *    wavy, nothing is greyed, and outside the middle the picture is the healthy one. It is wet
 *    AMD's, and never drawn with dry AMD's loss.
 *
 * 7. Retinal detachment is its three signs, on in every view together. The curtain comes
 *    across from one side (the card's stem) as the same soft grey. Floaters are a
 *    shower of small soft specks that only dim what is behind them and drift slowly; a flash
 *    is a brief, soft, white light at an edge of the picture the curtain has left, never
 *    more than one in any second, and most of the time there is none. What moves is drawn last and only as far
 *    as the field is left, and with no time given the picture is one still moment.
 *
 * 8. The centre of a picture is where its eye is looking (scene.ts gives each view the point),
 *    not the middle of the frame: the tunnel, the centre's loss and the distortion are the
 *    same shapes moved there whole. Glaucoma's "lost first" stays the frame's edge.
 *
 * It cannot see the corridor: tests/vision_assert.mjs reads the canvas in a browser.
 *
 * Run: node --experimental-strip-types frontend/tests/vision_logic.mjs */
import assert from "node:assert";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  DRAWN_IN, MOVING, OFFERED, ORDER, PHRASES, VIEWS, drawable, effectsOf, plan, unseenOf,
} from "../src/components/vision/plan.ts";
import { STILL_AT, move, render, soften, still } from "../src/components/vision/effects.ts";
import { gazeOf } from "../src/components/vision/scene.ts";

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
/* A field loss's sentences name no distance and no time of day: every view. */
for (const kind of ["sideLoss", "tunnel", "centreLoss", "curtain"]) assert.deepEqual(DRAWN_IN[kind], views, `${kind} is drawn in every view`);
/* And it is the last thing done to the still picture: its grey covers what was drawn there.
   The curtain is a field loss too. */
const LOSSES = ["sideLoss", "tunnel", "centreLoss", "curtain"];
assert.deepEqual(ORDER.slice(-6, -2), LOSSES, "the field losses come after everything else that is still");
/* What moves is drawn over the still picture, and only as far as the field is left (section
   4e): so a loss still covers it. The lock: retinal detachment's three are on in every view. */
assert.deepEqual(MOVING, ["floaters", "flashes"], "two kinds move");
assert.deepEqual(ORDER.slice(-2), MOVING, "and they are drawn last, over a picture that is kept");
for (const kind of MOVING) assert.deepEqual(DRAWN_IN[kind], views, `${kind} is drawn in every view`);
/* Distortion's sentences name no distance and no time of day either. The order is my choice
   (no offered condition has it with another effect): it bends the picture with the lamps'
   light on it, and a loss is drawn over it. */
assert.deepEqual(DRAWN_IN.distortion, views, "distortion is drawn in every view");
assert.equal(ORDER[ORDER.indexOf("halo") + 1], "distortion", "distortion is drawn after the lamps' light");
assert.equal(ORDER[ORDER.indexOf("distortion") + 1], LOSSES[0], "and before any loss");

/* ── 1 · what is offered ── */
assert.deepEqual(OFFERED, ["cataract", "presbyopia", "myopia", "dilated-pupil", "angle-closure", "glaucoma", "advanced-glaucoma", "retinitis-pigmentosa", "dry-amd", "wet-amd", "retinal-detachment"],
  "all eleven conditions of the ledger: short sight beside the presbyopia its card contrasts it with, glaucoma before its advanced stage, the two tunnels together, wet AMD after the dry AMD its card contrasts it with, and last the one whose picture moves");
assert.equal(OFFERED.length, ledger.conditions.length, "nothing in the ledger is left undrawn");
/* The check of phase 2b: the list grows only with what can be drawn whole, and nothing that
   can be is held back. */
assert.deepEqual(ledger.conditions.filter(drawable).map((c) => c.id).sort(), [...OFFERED].sort(), "every condition that can be drawn whole is offered, and no other");
for (const id of OFFERED) {
  assert.ok(byId[id], `"${id}" is offered and is not in the ledger`);
  assert.ok(drawable(byId[id]), `"${id}" is offered and cannot be drawn whole`);
}
/* A condition is drawn whole or not at all. */
const undrawn = { ...byId.cataract, id: "undrawn", effects: [{ kind: "sparkle", sources: [{ file: "x", quote: "sparkles everywhere in the eye" }] }] };
assert.ok(!drawable(undrawn), "a condition with an effect nothing can draw is not drawable");
assert.ok(!drawable({ ...byId.cataract, effects: [...byId.cataract.effects, { kind: "sparkle", sources: [{ file: "x", quote: "sparkles everywhere in the eye" }] }] }),
  "one unknown kind makes the whole condition undrawable: it is never half drawn");
assert.ok(!drawable({ ...byId.presbyopia, effects: [{ kind: "nearBlur", sources: [{ file: "x", quote: "A sentence that has none of the words for it." }] }] }),
  "an effect whose sentence carries none of its words has no label, so the condition is not drawable");
assert.deepEqual(kindsOf(byId["wet-amd"]), ["distortion"], "wet AMD is its distortion and nothing of dry AMD's picture");
assert.throws(() => plan(undrawn, "board", new Set(), false), /cannot be drawn/, "planning a condition that cannot be drawn is an error, not a partial picture");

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
/* The field losses. A stage is its own sentence's: glaucoma's says "lost first" and never
   "tunnel", and the two whose sentence says "tunnel vision" have the tunnel. */
assert.deepEqual(kindsOf(byId.glaucoma), ["sideLoss"]);
assert.deepEqual(kindsOf(byId["advanced-glaucoma"]), ["tunnel"]);
assert.deepEqual(kindsOf(byId["retinitis-pigmentosa"]), ["nightLoss", "tunnel"]);
assert.deepEqual(kindsOf(byId["dry-amd"]), ["centreLoss"]);
assert.equal(label("glaucoma", "sideLoss"), "peripheral vision is lost first", "with \"first\": it is the stage, and the picture is drawn as that stage");
assert.ok(!effectsOf(byId.glaucoma).some((e) => /tunnel/i.test(e.quote)), "no sentence on glaucoma's plate says tunnel");
assert.equal(label("advanced-glaucoma", "tunnel"), "tunnel vision");
assert.equal(label("retinitis-pigmentosa", "tunnel"), "tunnel vision");
assert.equal(label("retinitis-pigmentosa", "nightLoss"), "night blindness", "not the sentence's \"early night blindness\": early is about time");
assert.equal(label("dry-amd", "centreLoss"), "central vision loss", "not \"gradual central vision loss\": gradual is about time");
assert.equal(label("cataract", "nightLoss"), "poor night vision", "and the cataract keeps its own words for the night");
assert.equal(effectsOf(byId["dry-amd"])[0].quote, "Dry AMD progresses slowly with gradual central vision loss",
  "dry AMD's plate is the half of the card's sentence that is about dry AMD: the other half is wet AMD's distortion, which this picture does not show");

/* Wet AMD: the other half of the card dry AMD's plate is cut from. */
assert.equal(label("wet-amd", "distortion"), "distortion", "not \"sudden distortion\": sudden is about time, and the picture is still");
assert.equal(effectsOf(byId["wet-amd"])[0].quote, "wet AMD tends to cause sudden distortion.", "wet AMD's plate is its own half of the card's sentence, and dry AMD's loss is never beside this picture");


/* Retinal detachment: the card's three signs, in its order. The curtain's plate is the
   sentence that also says there is no pain and what to do about it. */
assert.deepEqual(kindsOf(byId["retinal-detachment"]), ["flashes", "floaters", "curtain"]);
assert.equal(label("retinal-detachment", "flashes"), "flashes");
assert.equal(label("retinal-detachment", "floaters"), "floaters");
assert.equal(label("retinal-detachment", "curtain"), "curtain", "not \"progressing curtain\": progressing is about time, and the curtain here is still");
{
  const [flashes, floaters, curtain] = effectsOf(byId["retinal-detachment"]);
  assert.equal(flashes.quote, "Flashes, floaters and a progressing shadow/curtain are classic warning signs of retinal detachment.");
  assert.equal(floaters.quote, flashes.quote, "one sentence names the flashes and the floaters");
  assert.equal(curtain.quote, "A painless progressing curtain with peripheral loss suggests retinal detachment needing urgent referral.", "the curtain's sentence is the one that says painless and progressing");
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
for (const v of VIEWS) {
  const Place = v.place.charAt(0).toUpperCase() + v.place.slice(1);
  assert.equal(lineOf("glaucoma", v.id), `Glaucoma. ${Place}: peripheral vision is lost first.`);
  assert.equal(lineOf("advanced-glaucoma", v.id), `Advanced glaucoma. ${Place}: tunnel vision.`);
  assert.equal(lineOf("dry-amd", v.id), `Dry age-related macular degeneration. ${Place}: central vision loss.`);
  assert.equal(lineOf("wet-amd", v.id), `Wet age-related macular degeneration. ${Place}: distortion.`);
}
assert.equal(lineOf("retinitis-pigmentosa", "board"), "Retinitis pigmentosa. The queue board, far away: tunnel vision.");
assert.equal(lineOf("retinitis-pigmentosa", "night"), "Retinitis pigmentosa. The corridor at night: night blindness and tunnel vision.");
assert.equal(lineOf("retinitis-pigmentosa", "night", ["tunnel"]), "Retinitis pigmentosa. The corridor at night: night blindness.");
assert.equal(lineOf("glaucoma", "label", ["sideLoss"]), "Glaucoma. The drop label, up close: clear. Every effect here is switched off.");
for (const v of VIEWS) {
  const Place = v.place.charAt(0).toUpperCase() + v.place.slice(1);
  assert.equal(lineOf("retinal-detachment", v.id), `Retinal detachment. ${Place}: flashes, floaters and curtain.`, "the three are on in every view together (the lock)");
}
assert.equal(lineOf("retinal-detachment", "night", ["flashes", "floaters"]), "Retinal detachment. The corridor at night: curtain.");
assert.equal(lineOf("retinal-detachment", "label", ["curtain"]), "Retinal detachment. The drop label, up close: flashes and floaters.");
assert.equal(plans, (2 ** 5 + 2 ** 1 + 2 ** 1 + 2 ** 2 + 2 ** 2 + 2 ** 1 + 2 ** 1 + 2 ** 2 + 2 ** 1 + 2 ** 1 + 2 ** 3) * 3 * 2, "every state of the eleven conditions was planned");

/* ── 3b · named in the notes, and not in the picture ── */
const left = (id) => plan(byId[id], "board", new Set(), false).left;
assert.equal(left("angle-closure"), "Not in the picture: painful red eye and nausea.", "the pain, the red eye and the nausea are carried by words (the lock)");
assert.equal(left("dilated-pupil"), "Not in the picture: photosensitivity and photophobia.", "how the light feels has no picture");
assert.equal(left("cataract"), "", "a condition whose sentences name nothing else says nothing");
assert.equal(left("presbyopia"), "");
assert.equal(left("myopia"), "Not in the picture: the pinhole produces a marked improvement.", "the plate's sentence ends on the pinhole, and the picture is the eye without one");
assert.equal(left("glaucoma"), "Not in the picture: it often goes unnoticed.", "the picture shows a loss, and the sentence says the patient often does not notice one");
assert.equal(left("retinal-detachment"), "Not in the picture: painless and progressing.", "no picture shows that nothing hurts, and this one's curtain does not advance: its sentence says both");
/* A word about time alone ("sudden", "slowly") is on the plate in its sentence and makes no
   line of its own: "Not in the picture: sudden." is no sentence. */
for (const id of ["advanced-glaucoma", "retinitis-pigmentosa", "dry-amd", "wet-amd"]) assert.equal(left(id), "", id);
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
/* A field loss is in every view. The tunnel's two conditions differ only at night. */
for (const v of views) {
  assert.deepEqual(ops("glaucoma", v), ["sideLoss"]);
  assert.deepEqual(ops("advanced-glaucoma", v), ["tunnel"]);
  assert.deepEqual(ops("dry-amd", v), ["centreLoss"]);
  assert.deepEqual(ops("wet-amd", v), ["distortion"], "dry and wet AMD are never one picture");
  assert.deepEqual(ops("retinal-detachment", v), ["curtain", "floaters", "flashes"], "the curtain first: it is part of the still picture, and what moves is drawn over it");
}
assert.deepEqual(ops("retinal-detachment", "board", ["curtain"]), ["floaters", "flashes"]);
for (const v of views) {
  for (const id of OFFERED) if (id !== "retinal-detachment") assert.ok(!ops(id, v).some((k) => MOVING.includes(k)), `${id}: nothing in its picture moves`);
}
assert.deepEqual(ops("retinitis-pigmentosa", "board"), ["tunnel"]);
assert.deepEqual(ops("retinitis-pigmentosa", "label"), ["tunnel"]);
assert.deepEqual(ops("retinitis-pigmentosa", "night"), ["nightLoss", "tunnel"], "the night is dimmed first, and the tunnel closes on the dimmed night");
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
/* ── 4b · the field losses ──
   Where the eye sees nothing the picture gives way to one even grey, as light as the picture
   is on the whole: no black, no shape, no colour. On a picture of two flat tones the share
   of a pixel that has gone to grey can be read back from its bytes. */
{
  const FIELD = ["sideLoss", "tunnel", "centreLoss"];
  const two = new Uint8ClampedArray(W * H * 4).map((_, i) => (i % 4 === 3 || i >= W * (H / 2) * 4 ? 255 : 0));
  const lost = Object.fromEntries(FIELD.map((kind) => {
    const out = render(two, W, H, [kind], LAMP);
    for (let i = 0; i < out.length; i += 4) assert.ok(out[i] === out[i + 1] && out[i] === out[i + 2], `${kind}: a grey picture stays grey`);
    return [kind, (x, y) => Math.abs(out[(y * W + x) * 4] - two[(y * W + x) * 4]) / 127.5];
  }));
  const far = (x, y) => Math.hypot(x + 0.5 - W / 2, y + 0.5 - H / 2) / (Math.hypot(W, H) / 2); // 0 at the centre, 1 at a corner
  const framed = (x, y) => Math.hypot((x + 0.5 - W / 2) / W, (y + 0.5 - H / 2) / H) / Math.SQRT1_2; // the same, in the frame's proportions
  const every = (fn) => { for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) fn(x, y); };
  const share = (kind, test) => { let n = 0; every((x, y) => { if (test(lost[kind](x, y))) n += 1; }); return n / (W * H); };
  const CORNERS = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]];
  const CENTRE = [[W / 2 - 1, H / 2 - 1], [W / 2, H / 2 - 1], [W / 2 - 1, H / 2], [W / 2, H / 2]];

  /* Criterion 3: no hard edge. The loss never changes by more than an eighth from one pixel
     to the next, across or down, on a picture a tenth of the real one's size. */
  for (const kind of FIELD) {
    let steep = 0;
    every((x, y) => {
      if (x + 1 < W) steep = Math.max(steep, Math.abs(lost[kind](x + 1, y) - lost[kind](x, y)));
      if (y + 1 < H) steep = Math.max(steep, Math.abs(lost[kind](x, y + 1) - lost[kind](x, y)));
    });
    assert.ok(steep <= 0.13, `${kind}: no hard edge (the loss steps by ${steep.toFixed(3)} between neighbours at most)`);
    assert.ok(share(kind, (k) => k > 0.2 && k < 0.8) > 0.05, `${kind}: and the edge is a band, not a line`);
    /* The same on all four sides: the sources name no side. */
    every((x, y) => {
      assert.ok(Math.abs(lost[kind](x, y) - lost[kind](W - 1 - x, y)) < 0.02 && Math.abs(lost[kind](x, y) - lost[kind](x, H - 1 - y)) < 0.02, `${kind}: the loss at ${x},${y} is the loss at its mirror`);
    });
  }
  /* The tunnel: the middle untouched, the corners gone, and never less lost further out. */
  for (const [x, y] of CENTRE) assert.equal(lost.tunnel(x, y), 0, "tunnel: the middle of the picture is the healthy picture");
  for (const [x, y] of CORNERS) assert.ok(lost.tunnel(x, y) > 0.99, "tunnel: the corners are gone");
  every((x, y) => { if (far(x, y) < 0.15) assert.equal(lost.tunnel(x, y), 0, `tunnel: clear at ${x},${y}`); if (far(x, y) > 0.45) assert.ok(lost.tunnel(x, y) > 0.99, `tunnel: gone at ${x},${y}`); });
  for (let x = W / 2; x + 1 < W; x += 1) assert.ok(lost.tunnel(x + 1, H / 2) >= lost.tunnel(x, H / 2) - 0.01, "tunnel: no ring of sight comes back further out");
  assert.ok(share("tunnel", (k) => k === 0) < 0.1 && share("tunnel", (k) => k > 0.99) > 0.6, `tunnel: most of the picture is gone (${share("tunnel", (k) => k > 0.99).toFixed(2)}) and a small middle is left (${share("tunnel", (k) => k === 0).toFixed(2)})`);
  /* Glaucoma's "lost first": the edge of the picture and no more. Close to the healthy one. */
  every((x, y) => { if (framed(x, y) < 0.57) assert.equal(lost.sideLoss(x, y), 0, `sideLoss: clear at ${x},${y}`); });
  for (const [x, y] of CORNERS) assert.ok(lost.sideLoss(x, y) > 0.99, "sideLoss: the corners, the furthest from the middle, are gone");
  assert.ok(lost.sideLoss(0, H / 2) > 0.05 && lost.sideLoss(0, H / 2) < 0.5, `sideLoss: the left edge is beginning to go (${lost.sideLoss(0, H / 2).toFixed(2)})`);
  /* It follows the frame: the top edge goes as the left edge does. A circle would lose the
     sides of a wide picture and nothing above or below, and the sources name no side. */
  assert.ok(Math.abs(lost.sideLoss(W / 2, 0) - lost.sideLoss(0, H / 2)) < 0.08, `sideLoss: the top edge goes as the left edge does (${lost.sideLoss(W / 2, 0).toFixed(2)} and ${lost.sideLoss(0, H / 2).toFixed(2)})`);
  assert.ok(share("sideLoss", (k) => k === 0) > 0.5 && share("sideLoss", (k) => k > 0.5) < 0.15, `sideLoss: close to the healthy picture (untouched ${share("sideLoss", (k) => k === 0).toFixed(2)}, more than half lost ${share("sideLoss", (k) => k > 0.5).toFixed(2)})`);
  assert.ok(share("tunnel", (k) => k > 0.5) > 4 * share("sideLoss", (k) => k > 0.5), "and the tunnel is another picture altogether");
  /* Dry AMD: the middle gone, the rest untouched. */
  for (const [x, y] of CENTRE) assert.ok(lost.centreLoss(x, y) > 0.99, "centreLoss: the middle of the picture is gone");
  every((x, y) => { if (far(x, y) > 0.35) assert.equal(lost.centreLoss(x, y), 0, `centreLoss: clear at ${x},${y}`); });
  for (let x = W / 2; x + 1 < W; x += 1) assert.ok(lost.centreLoss(x + 1, H / 2) <= lost.centreLoss(x, H / 2) + 0.01, "centreLoss: it only clears further out");
  assert.ok(share("centreLoss", (k) => k === 0) > 0.75, `centreLoss: most of the picture is the healthy picture (${share("centreLoss", (k) => k === 0).toFixed(2)})`);

  /* On the test picture, which has colour: what is lost is grey, as light as the picture on
     the whole, and what is kept is the picture's own bytes. */
  const meanLum = (px) => { let s = 0; for (let i = 0; i < px.length; i += 4) s += lum([px[i], px[i + 1], px[i + 2]]); return s / (px.length / 4); };
  const grey = (rgb, of, what) => assert.ok(rgb[0] === rgb[1] && rgb[0] === rgb[2] && Math.abs(rgb[0] - meanLum(of)) <= 1, `${what}: ${rgb} against a mean lightness of ${meanLum(of).toFixed(1)}`);
  const tunnel = render(base, W, H, ["tunnel"], LAMP);
  grey(at(tunnel, 0, 0), base, "tunnel: a lost corner is an even grey, as light as the picture");
  grey(at(tunnel, 65, 2), base, "tunnel: the red stripe's colour is gone with it");
  assert.deepEqual(at(tunnel, W / 2, H / 2), at(base, W / 2, H / 2), "tunnel: the middle keeps its own bytes");
  const centre = render(base, W, H, ["centreLoss"], LAMP);
  grey(at(centre, W / 2, H / 2), base, "centreLoss: the lost middle is the same grey");
  for (const [x, y] of [...CORNERS, [30, 20], [65, 2]]) assert.deepEqual(at(centre, x, y), at(base, x, y), `centreLoss: ${x},${y} keeps its own bytes`);
  /* Retinitis pigmentosa at night: the night is dimmed first, so the grey is the dimmed
     night's and never lighter than what is left to see. */
  const dim = render(base, W, H, ["nightLoss"], LAMP);
  const rp = render(base, W, H, ["tunnel", "nightLoss"], LAMP);
  assert.deepEqual(rp, render(dim, W, H, ["tunnel"], LAMP), "night blindness and the tunnel: the tunnel is drawn on the dimmed picture");
  grey(at(rp, 0, 0), dim, "and its grey is the dimmed picture's");
  assert.ok(at(rp, 0, 0)[0] < at(tunnel, 0, 0)[0], "which is darker than the day's");
  /* The loss is drawn last, so its grey covers a lamp's light too. */
  const corner = [{ x: 3, y: 3, r: 3 }], middle = [{ x: W / 2, y: H / 2, r: 3 }];
  for (const kind of ["glare", "halo"]) for (const [loss, lamps] of [["tunnel", corner], ["sideLoss", corner], ["centreLoss", middle]]) {
    const lit = render(base, W, H, [kind], lamps);
    assert.ok(differs(lit, base));
    assert.deepEqual(render(base, W, H, [loss, kind], lamps), render(lit, W, H, [loss], lamps), `${kind} and ${loss}: the loss is drawn last`);
    assert.ok(differs(render(base, W, H, [loss, kind], lamps), render(render(base, W, H, [loss], lamps), W, H, [kind], lamps)), `${kind} and ${loss}: and the other order is another picture`);
  }
  grey(at(render(base, W, H, ["glare", "tunnel"], corner), 0, 0), render(base, W, H, ["glare"], corner), "a lamp in the lost corner is under the grey");
  /* A picture of one flat colour has nothing to lose: whatever the grey, each loss leaves it
     opaque, and a flat grey one is left as it is. */
  const flat = new Uint8ClampedArray(W * H * 4).fill(140).map((v, i) => (i % 4 === 3 ? 255 : v));
  for (const kind of FIELD) assert.deepEqual(render(flat, W, H, [kind], LAMP), flat, `${kind}: an even grey picture is unchanged`);
  /* The real picture's shape: the same share of it is lost at 960 by 640. */
  {
    const w = 960, h = 640;
    const big = new Uint8ClampedArray(w * h * 4).map((_, i) => (i % 4 === 3 || i >= w * (h / 2) * 4 ? 255 : 0));
    const out = render(big, w, h, ["tunnel"], []);
    const k = (x, y) => Math.abs(out[(y * w + x) * 4] - big[(y * w + x) * 4]) / 127.5;
    assert.equal(k(480, 320), 0, "at full size the middle of the tunnel is clear");
    assert.ok(k(0, 0) > 0.99 && k(480, 0) > 0.99, "and the corners and the top edge are gone");
    let steep = 0;
    for (let x = 480; x + 1 < w; x += 1) steep = Math.max(steep, Math.abs(k(x + 1, 320) - k(x, 320)));
    assert.ok(steep <= 0.03, `and its edge is a wide one (${steep.toFixed(3)} a pixel at most)`);
  }
}
/* ── 4c · distortion ──
   The middle of the picture is moved a little, this way and that, so a line there is wavy.
   Nothing is taken away and nothing is added: no grey, no blur, no light. A picture whose
   red is its own x and whose green is its own y says where each pixel was taken from. */
{
  const w = 240, h = 160;
  const map = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) map.set([x, y, 90, 255], (y * w + x) * 4);
  const out = render(map, w, h, ["distortion"], []);
  const moved = (x, y) => [out[(y * w + x) * 4] - x, out[(y * w + x) * 4 + 1] - y]; // how far away it was taken from, across and down
  const far = (x, y, ww = w, hh = h) => Math.hypot(x + 0.5 - ww / 2, y + 0.5 - hh / 2) / (Math.hypot(ww, hh) / 2);
  const every = (fn) => { for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) fn(x, y); };
  const turns = (list) => { const signs = list.filter((v) => v !== 0).map(Math.sign); return signs.filter((v, i) => i > 0 && v !== signs[i - 1]).length; };

  /* Central: outside the middle the picture is the healthy one, byte for byte. */
  every((x, y) => { if (far(x, y) > 0.4) assert.deepEqual(moved(x, y), [0, 0], `distortion: nothing moves at ${x},${y}, outside the middle`); });
  const noisy = render(base, W, H, ["distortion"], LAMP);
  let touched = 0;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const same = !differs(at(noisy, x, y), at(base, x, y));
    if (far(x, y, W, H) > 0.4) assert.ok(same, `distortion: ${x},${y} keeps its own bytes`);
    if (!same) touched += 1;
  }
  assert.ok(touched / (W * H) > 0.05 && touched / (W * H) < 0.3, `distortion: the middle of the picture and no more (${(touched / (W * H)).toFixed(2)} of it)`);
  /* A distortion, not a scramble: nothing is taken from more than a few pixels away. */
  let reach = 0;
  every((x, y) => { reach = Math.max(reach, ...moved(x, y).map(Math.abs)); });
  assert.ok(reach >= 1 && reach <= 4, `distortion: the furthest a pixel moves is small (${reach} of ${w} pixels across)`);
  /* Wavy: down a line through the middle the picture goes left, then right, then left; and
     along one, up and down. One bend would be a bulge, and the sentence says wavy. */
  const down = Array.from({ length: h }, (_, y) => moved(w / 2, y)[0]);
  const along = Array.from({ length: w }, (_, x) => moved(x, h / 2)[1]);
  assert.ok(turns(down) >= 2, `distortion: an upright line through the middle is wavy (it moves ${down.filter((v) => v !== 0)})`);
  assert.ok(turns(along) >= 2, `distortion: and so is a level one (${along.filter((v) => v !== 0)})`);
  /* No side: what is done on one side of the middle is done, turned round, on the other. So
     a picture turned upside down and then distorted is the distorted picture turned upside
     down, to a rounding. */
  {
    let seed = 11;
    const rough = new Uint8ClampedArray(w * h * 4).map((_, i) => (i % 4 === 3 ? 255 : ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) & 255));
    const turned = (px) => { const o = new Uint8ClampedArray(px.length); for (let i = 0; i < px.length; i += 4) o.set(px.subarray(i, i + 4), px.length - 4 - i); return o; };
    const a = turned(render(rough, w, h, ["distortion"], [])), b2 = render(turned(rough), w, h, ["distortion"], []);
    let apart = 0;
    for (let i = 0; i < a.length; i += 1) apart = Math.max(apart, Math.abs(a[i] - b2[i]));
    assert.ok(differs(turned(a), rough) && apart <= 1, `distortion: no side is picked (turned round, the two pictures are ${apart} of 255 apart at most)`);
  }
  /* No fold and no tear: along a row the picture is still in its order, and neighbours are
     taken from neighbours. A hard edge would be a jump. */
  every((x, y) => {
    if (x + 1 < w) { const step = out[(y * w + x + 1) * 4] - out[(y * w + x) * 4]; assert.ok(step >= 0 && step <= 2, `distortion: row ${y} is in order and whole at ${x} (a step of ${step})`); }
    if (y + 1 < h) { const step = out[((y + 1) * w + x) * 4 + 1] - out[(y * w + x) * 4 + 1]; assert.ok(step >= 0 && step <= 2, `distortion: column ${x} is in order and whole at ${y} (a step of ${step})`); }
    assert.equal(out[(y * w + x) * 4 + 2], 90, "distortion: a colour that is the same everywhere is left as it is");
  });
  /* Nothing is greyed and no light is made or lost. On two flat tones the only pixels that
     change are beside the line between them, where dry AMD's loss would leave a patch. */
  const two = new Uint8ClampedArray(W * H * 4).map((_, i) => (i % 4 === 3 || i >= W * (H / 2) * 4 ? 255 : 0));
  const bent = render(two, W, H, ["distortion"], LAMP);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (Math.abs(y + 0.5 - H / 2) > 3) assert.deepEqual(at(bent, x, y), at(two, x, y), `distortion: ${x},${y}, away from any line, is untouched`);
  assert.ok(differs(bent, two), "distortion: and the line between the two tones is bent");
  const flat = new Uint8ClampedArray(W * H * 4).fill(140).map((v, i) => (i % 4 === 3 ? 255 : v));
  assert.deepEqual(render(flat, W, H, ["distortion"], LAMP), flat, "distortion: an even picture is unchanged");
  /* A lamp's light in the middle is bent with the picture, and a loss is drawn over it. */
  const middle = [{ x: W / 2 + 4, y: H / 2, r: 3 }];
  const lit = render(base, W, H, ["glare"], middle);
  assert.deepEqual(render(base, W, H, ["distortion", "glare"], middle), render(lit, W, H, ["distortion"], middle), "glare and distortion: the light is bent with the picture");
  assert.ok(differs(render(base, W, H, ["distortion", "glare"], middle), render(noisy, W, H, ["glare"], middle)), "and the other order is another picture");
  assert.deepEqual(render(base, W, H, ["centreLoss", "distortion"], LAMP), render(noisy, W, H, ["centreLoss"], LAMP), "distortion and a loss: the loss is drawn last");
  /* The real picture's size: the same share of it moves, by the same share of its width. */
  {
    const bw = 960, bh = 640;
    const big = new Uint8ClampedArray(bw * bh * 4);
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) big.set([Math.round((x - bw / 2) / 2 + 128), 0, 0, 255], (y * bw + x) * 4);
    const o = render(big, bw, bh, ["distortion"], []);
    let most = 0;
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) {
      const d = Math.abs(o[(y * bw + x) * 4] - big[(y * bw + x) * 4]) * 2;
      /* No hard edge: the wave has died away before its rim, where a wave cut off would
         still be moving a pixel as far as anywhere. */
      if (far(x, y, bw, bh) > 0.34) assert.equal(d, 0, `at full size nothing moves at ${x},${y}: the wave has faded out by its rim`);
      most = Math.max(most, d);
    }
    assert.ok(most >= 4 && most <= 8, `at full size the furthest a pixel moves is about half a hundredth of the picture's width (${most} pixels)`);
  }
}
/* ── 4d · the curtain ──
   Retinal detachment's "shadow/curtain". The card's stem says "loss of side vision and a
   'curtain' coming across", so it comes from a side, upright, as the same soft grey every
   lost field is. Which side, and how far across it has come, are an illustration: the left
   of the picture, and most of it left. */
{
  const two = new Uint8ClampedArray(W * H * 4).map((_, i) => (i % 4 === 3 || i >= W * (H / 2) * 4 ? 255 : 0));
  const out = render(two, W, H, ["curtain"], LAMP);
  for (let i = 0; i < out.length; i += 4) assert.ok(out[i] === out[i + 1] && out[i] === out[i + 2], "curtain: a grey picture stays grey");
  const lost = (x, y) => Math.abs(out[(y * W + x) * 4] - two[(y * W + x) * 4]) / 127.5;
  const cols = Array.from({ length: W }, (_, x) => lost(x, 2));
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) assert.ok(Math.abs(lost(x, y) - cols[x]) < 0.02, `curtain: column ${x} is lost alike from top to foot (it comes across upright)`);
  for (let x = 0; x < W; x += 1) {
    if ((x + 0.5) / W < 0.08) assert.ok(cols[x] > 0.99, `curtain: the side of the picture is gone (column ${x})`);
    if ((x + 0.5) / W > 0.33) assert.equal(cols[x], 0, `curtain: column ${x}, past it, is the healthy picture`);
    if (x > 0) assert.ok(cols[x] <= cols[x - 1] + 0.01, `curtain: it only clears further across (column ${x})`);
    if (x > 0) assert.ok(Math.abs(cols[x] - cols[x - 1]) <= 0.13, `curtain: no hard edge (a step of ${Math.abs(cols[x] - cols[x - 1]).toFixed(3)} at column ${x})`);
  }
  const share = (test) => cols.filter(test).length / W;
  assert.ok(share((k) => k > 0.2 && k < 0.8) > 0.05, "curtain: its edge is a band, not a line");
  assert.ok(share((k) => k === 0) > 0.65, `curtain: two thirds of the picture and more are untouched (${share((k) => k === 0).toFixed(2)})`);
  assert.ok(share((k) => k > 0.5) > 0.12 && share((k) => k > 0.5) < 0.25, `curtain: and a fifth or so is under it (${share((k) => k > 0.5).toFixed(2)})`);
  assert.equal(cols[W / 2], 0, "curtain: the middle of the picture is untouched: no sentence says the centre is lost");
  /* The grey is the lost field's: as light as the picture, never black and never a colour. */
  const meanLum = (px) => { let s = 0; for (let i = 0; i < px.length; i += 4) s += lum([px[i], px[i + 1], px[i + 2]]); return s / (px.length / 4); };
  const drawn = render(base, W, H, ["curtain"], LAMP);
  for (const [x, y] of [[0, 0], [0, H - 1], [3, 30]]) {
    const rgb = at(drawn, x, y);
    assert.ok(rgb[0] === rgb[1] && rgb[0] === rgb[2] && Math.abs(rgb[0] - meanLum(base)) <= 1, `curtain: ${x},${y} is an even grey, as light as the picture (${rgb} against ${meanLum(base).toFixed(1)})`);
  }
  for (const [x, y] of [[W - 1, 0], [W - 1, H - 1], [65, 40], [W / 2, H / 2]]) assert.deepEqual(at(drawn, x, y), at(base, x, y), `curtain: ${x},${y} keeps its own bytes`);
  /* It is a loss, so it is drawn over a lamp's light. */
  const side = [{ x: 3, y: H / 2, r: 3 }];
  for (const kind of ["glare", "halo"]) {
    const lit = render(base, W, H, [kind], side);
    assert.deepEqual(render(base, W, H, ["curtain", kind], side), render(lit, W, H, ["curtain"], side), `${kind} and the curtain: the curtain is drawn last`);
    assert.ok(differs(render(base, W, H, ["curtain", kind], side), render(drawn, W, H, [kind], side)), `${kind} and the curtain: and the other order is another picture`);
  }
  const flat = new Uint8ClampedArray(W * H * 4).fill(140).map((v, i) => (i % 4 === 3 ? 255 : v));
  assert.deepEqual(render(flat, W, H, ["curtain"], LAMP), flat, "curtain: an even grey picture is unchanged");
  /* The real picture's size: the same columns go, and the edge is a wide one. */
  {
    const w = 960, h = 640;
    const big = new Uint8ClampedArray(w * h * 4).map((_, i) => (i % 4 === 3 || i >= w * (h / 2) * 4 ? 255 : 0));
    const o = render(big, w, h, ["curtain"], []);
    const k = (x) => Math.abs(o[(5 * w + x) * 4] - big[(5 * w + x) * 4]) / 127.5;
    assert.ok(k(0) > 0.99 && k(60) > 0.99 && k(300) === 0 && k(959) === 0, "at full size the left is gone and the rest is clear");
    let steep = 0;
    for (let x = 0; x + 1 < w; x += 1) steep = Math.max(steep, Math.abs(k(x + 1) - k(x)));
    assert.ok(steep <= 0.03, `and the curtain's edge is a wide one (${steep.toFixed(3)} a column at most)`);
  }
}
/* ── 4e · what moves: floaters and flashes ──
   With no time given the picture is one still moment (reduced motion shows that one). Given
   a time, the floaters have drifted and a flash is there or is not. */
{
  const w = 240, h = 160;
  const flatOf = (v) => new Uint8ClampedArray(w * h * 4).fill(v).map((b, i) => (i % 4 === 3 ? 255 : b));
  const pale = flatOf(200), dim = flatOf(60);
  const every = (fn) => { for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) fn(x, y, (y * w + x) * 4); };
  const steepestOf = (px) => { let worst = 0; every((x, y, i) => { if (x + 1 < w) worst = Math.max(worst, Math.abs(px[i + 4] - px[i])); if (y + 1 < h) worst = Math.max(worst, Math.abs(px[i + w * 4] - px[i])); }); return worst; };
  /* Patches of the picture that are changed by more than `min`, counted whole. */
  const patches = (px, was, min) => {
    const hit = new Uint8Array(w * h);
    every((x, y, i) => { if (Math.abs(px[i] - was) > min) hit[y * w + x] = 1; });
    let n = 0;
    for (let j = 0; j < hit.length; j += 1) {
      if (hit[j] !== 1) continue;
      n += 1;
      const stack = [j];
      hit[j] = 2;
      while (stack.length) {
        const k = stack.pop(), x = k % w;
        for (const nb of [k - w, k + w, x > 0 ? k - 1 : -1, x + 1 < w ? k + 1 : -1]) if (nb >= 0 && nb < hit.length && hit[nb] === 1) { hit[nb] = 2; stack.push(nb); }
      }
    }
    return n;
  };
  const share = (px, was, min) => { let n = 0; every((x, y, i) => { if (Math.abs(px[i] - was) > min) n += 1; }); return n / (w * h); };

  /* Floaters. */
  const floatAt = (t) => render(pale, w, h, ["floaters"], [], undefined, t);
  const f0 = floatAt(STILL_AT);
  assert.deepEqual(render(pale, w, h, ["floaters"], []), f0, "floaters: with no time given, the still moment");
  every((x, y, i) => {
    assert.ok(f0[i] <= 200 && f0[i] === f0[i + 1] && f0[i] === f0[i + 2] && f0[i + 3] === 255, `floaters: ${x},${y} is only dimmed, with no colour added`);
    assert.ok(f0[i] >= 100, `floaters: a floater dims what is behind it, by under half (${f0[i]} of 200 at ${x},${y})`);
  });
  {
    /* No hard edge, measured at the picture's real size (at a quarter of it a speck is two
       pixels across and any edge is steep). A disc with an edge would step by its whole
       darkness, 80 or more. */
    const bw = 960, bh = 640;
    const big = render(new Uint8ClampedArray(bw * bh * 4).fill(200).map((b, i) => (i % 4 === 3 ? 255 : b)), bw, bh, ["floaters"], []);
    let worst = 0, darkest = 200;
    for (let i = 0; i + 4 < big.length; i += 4) { worst = Math.max(worst, Math.abs(big[i + 4] - big[i])); darkest = Math.min(darkest, big[i]); }
    for (let i = 0; i + bw * 4 < big.length; i += 4) worst = Math.max(worst, Math.abs(big[i + bw * 4] - big[i]));
    assert.ok(darkest < 150 && darkest > 100 && worst <= 20, `floaters: soft specks, no hard edge (the darkest is ${darkest} of 200, and the steepest step is ${worst})`);
  }
  assert.ok(patches(f0, 200, 12) >= 7 && patches(f0, 200, 12) <= 24, `floaters: a shower of them, as the stem says (${patches(f0, 200, 12)})`);
  assert.ok(share(f0, 200, 12) > 0.004 && share(f0, 200, 12) < 0.05, `floaters: small, and most of the picture is untouched (${share(f0, 200, 12).toFixed(3)} of it)`);
  assert.deepEqual(render(dim, w, h, ["floaters"], []).map((v, i) => (i % 4 === 3 ? 255 : Math.round(v * 200 / 60))).filter((v, i) => Math.abs(v - f0[i]) > 6).length, 0, "floaters: they take a share of the light behind them, so a dark wall is dimmed by as much of itself");
  /* They drift, slowly, and stay in the picture. */
  let jump = 0, fewest = Infinity;
  for (let t = 0; t < 30; t += 1) {
    const a = floatAt(t), b2 = floatAt(t + 1 / 30);
    for (let i = 0; i < a.length; i += 4) jump = Math.max(jump, Math.abs(a[i] - b2[i]));
    fewest = Math.min(fewest, patches(a, 200, 12));
  }
  assert.ok(differs(floatAt(STILL_AT + 2), f0), "floaters: two seconds on they have moved");
  assert.ok(jump > 0 && jump <= 30, `floaters: they drift and never jump (the most a pixel changes in a thirtieth of a second is ${jump} of 255)`);
  assert.ok(fewest >= 6, `floaters: and they stay in the picture (never fewer than ${fewest} in half a minute)`);

  /* Flashes. */
  const flashAt = (t) => render(dim, w, h, ["flashes"], [], undefined, t);
  const gainOf = (px) => { let most = 0, mx = 0, my = 0; every((x, y, i) => { if (px[i] - 60 > most) { most = px[i] - 60; mx = x; my = y; } }); return { most, x: mx, y: my }; };
  /* Which edge of the picture a point is at, if it is within a tenth of one (a faint flash is a
     flat patch of equal bytes, and the first of them is found). */
  const edgeOf = (g) => [["left", g.x / w], ["right", 1 - g.x / w], ["top", g.y / h], ["foot", 1 - g.y / h]].filter(([, d]) => d < 0.1).map(([name]) => name)[0] ?? "none";
  const s0 = flashAt(STILL_AT);
  assert.deepEqual(render(dim, w, h, ["flashes"], []), s0, "flashes: with no time given, the still moment");
  assert.ok(gainOf(s0).most > 60, `flashes: and a flash is in it, so its switch shows in a still picture (${gainOf(s0).most} of 255 added)`);
  every((x, y, i) => assert.ok(s0[i] >= 60 && s0[i] === s0[i + 1] && s0[i] === s0[i + 2] && s0[i + 3] === 255, `flashes: ${x},${y} only gains light, and the light is white`));
  assert.ok(steepestOf(s0) <= 30, `flashes: a soft light, no hard edge (a step of ${steepestOf(s0)} at most)`);
  assert.ok(share(s0, 60, 3) > 0.003 && share(s0, 60, 3) < 0.04, `flashes: a small part of the picture, never the whole of it (${share(s0, 60, 3).toFixed(3)})`);
  /* Forty seconds, sixty looks a second: when a flash starts, how long it lasts, where it is. */
  const starts = [], sides = new Set();
  let litFor = 0, longest = 0, run = 0, peak = { most: 0, x: 0 };
  for (let n = 0; n < 40 * 60; n += 1) {
    const px = flashAt(n / 60), g = gainOf(px);
    if (g.most > 0) {
      if (run === 0) { starts.push(n / 60); peak = g; }
      if (g.most > peak.most) peak = g;
      run += 1;
      litFor += 1;
      longest = Math.max(longest, run);
      assert.notEqual(edgeOf(g), "none", `flashes: a flash is at an edge of the picture (its brightest point is at ${g.x},${g.y})`);
      assert.ok(g.x / w > 0.4, `flashes: and in the part of the field the curtain has left (x ${g.x} of ${w})`);
    } else {
      if (run > 0) sides.add(edgeOf(peak));
      run = 0;
      assert.deepEqual(px, dim, `flashes: between flashes the picture is untouched (${(n / 60).toFixed(2)} s)`);
    }
  }
  assert.ok(starts.length >= 10 && starts.length <= 30, `flashes: they keep coming (${starts.length} in forty seconds)`);
  const gaps = starts.slice(1).map((t, i) => t - starts[i]);
  assert.ok(Math.min(...gaps) >= 1.2, `flashes: never more than one in any second, where the lock's floor is three (the shortest wait is ${Math.min(...gaps).toFixed(2)} s)`);
  assert.ok(new Set(gaps.map((g) => g.toFixed(1))).size >= 3, "flashes: and not to a beat");
  assert.ok(longest / 60 <= 0.4, `flashes: a flash is brief (${(longest / 60).toFixed(2)} s at most)`);
  assert.ok(litFor / (40 * 60) < 0.15, `flashes: most of the time there is none (${(litFor / 2400).toFixed(2)} of it lit)`);
  assert.deepEqual([...sides].sort(), ["foot", "right"], "flashes: now at one edge, now at another: the notes name none");

  /* The two halves of render: what is still is kept, what moves is drawn over it each frame. */
  const all = ["curtain", "glare", "floaters", "flashes"];
  const kept = still(base, W, H, all, LAMP);
  assert.deepEqual(base, frozen, "still does not write to the healthy picture");
  assert.deepEqual(kept.px, render(base, W, H, ["curtain", "glare"], LAMP), "the kept picture is everything that does not move");
  const keptWas = new Uint8ClampedArray(kept.px);
  const frame = new Uint8ClampedArray(base.length);
  for (const t of [0, STILL_AT, 3.3, 7, 3.3]) {
    move(frame, kept, W, H, all, t);
    assert.deepEqual(frame, render(base, W, H, all, LAMP, undefined, t), `a frame at ${t} s is the whole picture at that time: nothing is left over from the frame before`);
    assert.deepEqual(kept.px, keptWas, "and drawing a frame does not write to the kept picture");
  }
  assert.ok(differs(render(base, W, H, all, LAMP, undefined, 7), render(base, W, H, all, LAMP, undefined, 3.3)), "and two times are two pictures");
  move(frame, still(base, W, H, ["curtain", "glare"], LAMP), W, H, ["curtain", "glare"], 5);
  assert.deepEqual(frame, kept.px, "with nothing that moves, a frame is the kept picture");
  for (const t of [0, 4.2]) assert.deepEqual(render(base, W, H, ["fade"], LAMP, undefined, t), render(base, W, H, ["fade"], LAMP), "a picture with nothing that moves is the same at every time");
  /* A lost field is lost to what moves too: under the curtain there is no floater and no
     flash, and where the field is whole they are as they are without it. Half lost, half
     drawn. A map of my own says which part is seen, so the check does not lean on where a
     floater happens to be. */
  {
    const right = new Float32Array(w * h).map((_, j) => (j % w >= w / 2 ? 0 : 1)); // the right half is lost: the flashes are there
    const half = new Float32Array(w * h).fill(0.5);
    let hiddenFloater = false, hiddenFlash = false;
    for (let n = 0; n < 80; n += 1) {
      const t = n / 8;
      for (const [kind, flat, v] of [["floaters", pale, 200], ["flashes", dim, 60]]) {
        const open = new Uint8ClampedArray(flat.length), shut = new Uint8ClampedArray(flat.length), mid = new Uint8ClampedArray(flat.length);
        move(open, { px: flat, seen: null }, w, h, [kind], t);
        move(shut, { px: flat, seen: right }, w, h, [kind], t);
        move(mid, { px: flat, seen: half }, w, h, [kind], t);
        every((x, y, i) => {
          if (x >= w / 2) {
            assert.equal(shut[i], v, `${kind}: nothing is drawn where the field is lost (${x},${y} at ${t} s)`);
            if (open[i] !== v) { if (kind === "floaters") hiddenFloater = true; else hiddenFlash = true; }
          } else assert.equal(shut[i], open[i], `${kind}: and where it is whole the picture is as it is without a loss`);
          assert.ok(Math.abs((mid[i] - v) - (open[i] - v) / 2) <= 1, `${kind}: half lost is half drawn (${x},${y})`);
        });
      }
    }
    assert.ok(hiddenFloater && hiddenFlash, "the case: a floater and a flash were in the lost half, and were not drawn");
  }
  /* And the curtain gives that map: under it nothing moves. */
  const under = still(pale, w, h, ["curtain", "floaters", "flashes"], []);
  assert.ok(under.seen && under.seen.length === w * h, "a loss with something that moves keeps how much of each pixel is seen");
  assert.ok(under.seen[0] < 0.01 && under.seen[w * h - 1] === 1, "nothing at the left, under the curtain, and everything at the right");
  assert.equal(still(pale, w, h, ["curtain"], []).seen, null, "it is not kept when nothing moves");
  assert.equal(still(pale, w, h, ["floaters"], []).seen, null, "nor when nothing is lost");
  let showed = false;
  for (let n = 0; n < 240; n += 1) {
    const withCurtain = render(pale, w, h, ["curtain", "floaters"], [], undefined, n / 8), alone = render(pale, w, h, ["floaters"], [], undefined, n / 8);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w * 0.09 - 1; x += 1) {
      assert.equal(withCurtain[(y * w + x) * 4], 200, `under the curtain no floater is drawn (${x},${y} at ${n / 8} s)`);
      if (alone[(y * w + x) * 4] !== 200) showed = true;
    }
  }
  assert.ok(showed, "the case: without the curtain a floater does drift through the left of the picture");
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

/* ── 4f · where the eye looks ──
   "Central" is about the eye, not the frame: the tunnel, the centre's loss and the
   distortion are centred on the point the view's eye is looking at. Each is the same shape
   as at the middle of the picture, moved there whole. */
{
  const CENTRED = ["tunnel", "centreLoss", "distortion"];
  const mid = { x: W / 2, y: H / 2 };
  const dx = -20, dy = -14;
  const gaze = { x: mid.x + dx, y: mid.y + dy };
  for (const kind of [...CENTRED, "sideLoss", "curtain", "fade"]) assert.deepEqual(render(base, W, H, [kind], LAMP, undefined, undefined, mid), render(base, W, H, [kind], LAMP), `${kind}: with no point given the eye looks at the middle of the picture`);
  for (const kind of CENTRED) assert.ok(differs(render(base, W, H, [kind], LAMP, undefined, undefined, gaze), render(base, W, H, [kind], LAMP)), `${kind}: looking elsewhere is another picture`);
  for (const kind of ["sideLoss", "curtain", "fade", "glare", "nightLoss"]) assert.deepEqual(render(base, W, H, [kind], LAMP, undefined, undefined, gaze), render(base, W, H, [kind], LAMP), `${kind}: is the same picture wherever the eye looks`);

  /* The losses, read back from two flat tones as in 4b. */
  const two = new Uint8ClampedArray(W * H * 4).map((_, i) => (i % 4 === 3 || i >= W * (H / 2) * 4 ? 255 : 0));
  const lostBy = (kind, point) => { const out = render(two, W, H, [kind], [], undefined, undefined, point); return (x, y) => Math.abs(out[(y * W + x) * 4] - two[(y * W + x) * 4]) / 127.5; };
  for (const kind of ["tunnel", "centreLoss"]) {
    const here = lostBy(kind, gaze), there = lostBy(kind, mid);
    let compared = 0;
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      const fx = x - dx, fy = y - dy;
      if (fx >= W || fy >= H) continue;
      compared += 1;
      assert.ok(Math.abs(here(x, y) - there(fx, fy)) < 0.02, `${kind}: the loss at ${x},${y} is the loss ${-dx} across and ${-dy} down from it when the eye looks at the middle (${here(x, y).toFixed(2)} and ${there(fx, fy).toFixed(2)})`);
    }
    assert.ok(compared > 0.5 * W * H);
  }
  const tunnel = lostBy("tunnel", gaze), centre = lostBy("centreLoss", gaze);
  assert.equal(tunnel(gaze.x, gaze.y), 0, "tunnel: what the eye looks at is the healthy picture");
  assert.ok(tunnel(mid.x, mid.y) > 0.99, "tunnel: and the middle of the frame, far from it, is gone");
  /* The corner furthest from the point is further than any corner is from the middle. */
  assert.ok(tunnel(W - 1, H - 1) > 0.99 && tunnel(W - 1, 0) > 0.99 && tunnel(0, H - 1) > 0.99, "tunnel: every far corner is gone, the one across the whole picture too");
  assert.ok(centre(gaze.x, gaze.y) > 0.99, "centreLoss: what the eye looks at is gone");
  assert.equal(centre(mid.x, mid.y), 0, "centreLoss: and the middle of the frame is the healthy picture");
  assert.equal(centre(W - 1, H - 1), 0, "centreLoss: the far corner is untouched");
  /* A point at the very corner of the picture: the far corner is a whole diagonal away. */
  const edge = lostBy("tunnel", { x: 0, y: 0 });
  assert.ok(edge(0, 0) === 0 && edge(W - 1, H - 1) > 0.99 && edge(W / 2, H / 2) > 0.99, "tunnel: looking at a corner, that corner is clear and the rest is gone");

  /* What moves is drawn only as far as the field is left, and the field left follows the eye. */
  const kept = still(base, W, H, ["tunnel", "floaters"], [], undefined, gaze);
  assert.ok(kept.seen[gaze.y * W + gaze.x] === 1 && kept.seen[mid.y * W + mid.x] < 0.01, "what is left of the field is round the point the eye looks at");

  /* The distortion, read back from the picture that says where each pixel was taken from. */
  {
    const w = 240, h = 160, sx = -50, sy = -30;
    const map = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) map.set([x, y, 90, 255], (y * w + x) * 4);
    const movedBy = (point) => { const out = render(map, w, h, ["distortion"], [], undefined, undefined, point); return (x, y) => [out[(y * w + x) * 4] - x, out[(y * w + x) * 4 + 1] - y]; };
    const here = movedBy({ x: w / 2 + sx, y: h / 2 + sy }), there = movedBy({ x: w / 2, y: h / 2 });
    let bent = 0;
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const fx = x - sx, fy = y - sy;
      const from = fx < w && fy < h ? there(fx, fy) : [0, 0];
      assert.deepEqual(here(x, y), from, `distortion: ${x},${y} is bent as the pixel ${-sx} across and ${-sy} down from it is when the eye looks at the middle`);
      if (here(x, y).some((v) => v !== 0)) bent += 1;
    }
    assert.ok(bent > 0.02 * w * h, "distortion: and something is bent");
    assert.ok(here(w / 2 + sx + 6, h / 2 + sy + 9).some((v) => v !== 0) && there(w / 2 + sx + 6, h / 2 + sy + 9).every((v) => v === 0), "distortion: the wave is round the point, and the middle's wave does not reach it");
  }

  /* The points themselves. Both corridor views look at the one board; every view's point is
     on the picture's upright middle line, where the scene centres its words, so a loss still
     has no side; and the tunnel's clear middle is whole inside the frame. */
  assert.deepEqual(gazeOf("board"), gazeOf("night"), "by day and at night the eye is on the same board");
  for (const v of views) {
    const g = gazeOf(v);
    assert.ok(g.x === 480 && Number.isInteger(g.y), `${v}: the eye looks at a whole pixel on the middle line (${g.x},${g.y})`);
    assert.ok(g.y - 0.17 * Math.hypot(960, 640) / 2 > 0 && g.y + 0.17 * Math.hypot(960, 640) / 2 < 640, `${v}: the tunnel's clear middle is inside the frame`);
  }
  assert.ok(gazeOf("board").y < 300 && gazeOf("label").y > 340, "the board hangs above the middle of its picture and the label's words are below the middle of theirs: neither point is the frame's middle");
}

console.log(`PASS: vision logic (${plans} plans, ${ORDER.length} effects)`);
