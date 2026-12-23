/* The recognition drill's rules (docs/design-locks.md, "Through their eyes", the drill).
 *
 * The drill shows a picture with its name, its sentences and its switches hidden, and asks
 * which condition it is. drill.ts decides what may be asked, and this holds it to the ledger
 * and to the pictures themselves:
 *
 * 1. What two conditions look like is the picture's, not the ledger's names for it: the three
 *    blurs are one blur (effects.ts draws the same bytes), and two conditions "look alike" in
 *    a view exactly when their pictures there are the same bytes.
 * 2. A question never offers, beside its answer, a condition that looks like it in any view
 *    the answer is drawn in. So the lock's two pairs (retinitis pigmentosa and advanced
 *    glaucoma; presbyopia and the drops' near blur) are never one question, and whatever
 *    view a student is looking at, the picture there is not also a wrong option's.
 * 3. Acute angle closure is never asked and never offered: its picture leaves out the pain,
 *    the red eye and the nausea.
 * 4. A round is every other condition once, in an order the seed gives, each with four
 *    different options, the answer among them once and in no fixed place, opening on a view
 *    the condition changes. The same seed is the same round. Two of the three wrong options
 *    are the answer's kin where it has two (trouble in a part of the picture, or over the
 *    whole of it): dry AMD is asked beside wet AMD far more often than beside short sight.
 * 5. What the drill says of a picture for a student who cannot see it is the screen's own
 *    line with the name taken off: the sentence's words and no other.
 * 6. The score counts what was answered, and a miss keeps what was chosen.
 * 7. After a wrong answer each of the two names carries what it draws in the view on screen
 *    (`here`): the line's own words with the name and the place taken off. Wherever the
 *    answer is drawn, the two say different things, so the words alone tell them apart.
 * 8. A miss comes back before the round ends (`queue`): after the ten, in the order missed,
 *    once each. It comes back on another view where the condition changes more than one,
 *    beside the condition it was mistaken for, under the same rules as any question. What
 *    was asked never changes with a later answer. "Not sure" (`NOT_SURE`) is an answer to
 *    any question and never an option: it is a miss with nothing said, and it comes back
 *    too. The score is the first asking's; a miss keeps whether its second asking was right.
 *
 * Run: node --experimental-strip-types frontend/tests/vision_drill_logic.mjs */
import assert from "node:assert";
import { readFileSync } from "node:fs";
import path from "node:path";
import { OFFERED, VIEWS, effectsOf, plan } from "../src/components/vision/plan.ts";
import { render } from "../src/components/vision/effects.ts";
import { gazeOf, lightsOf } from "../src/components/vision/scene.ts";
import { CHOICES, NEVER_ALONE, NOT_SURE, alike, asked, kin, look, here, queue, round, said, tally } from "../src/components/vision/drill.ts";

const SRC = path.resolve(import.meta.dirname, "../src/components/vision");
const ledger = JSON.parse(readFileSync(path.join(SRC, "sources.json"), "utf8"));
const byId = Object.fromEntries(ledger.conditions.map((c) => [c.id, c]));
const offered = OFFERED.map((id) => byId[id]);
const views = VIEWS.map((v) => v.id);
const pool = asked(offered);
const ids = pool.map((c) => c.id);

/* ── 1 · what a picture looks like ── */
/* A rough picture at the real size (the lamps are where the real views hang them), so every
   effect has something to change. */
const W = 960, H = 640;
let seed = 11;
const rough = new Uint8ClampedArray(W * H * 4).map((_, i) => (i % 4 === 3 ? 255 : ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) & 255));
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const drawn = {};
const healthyOf = (view) => (drawn[`:${view}`] ??= render(rough, W, H, [], lightsOf(view)));
const picture = (c, view) => (drawn[`${c.id}:${view}`] ??= render(rough, W, H, plan(c, view, new Set(), false).ops, lightsOf(view), undefined, undefined, gazeOf(view)));

assert.equal(look(byId.presbyopia, "label"), look(byId["dilated-pupil"], "label"), "presbyopia's near blur and the drops' are one look");
assert.equal(look(byId.myopia, "board"), "blur", "a blur is a blur whatever the ledger calls it");
assert.equal(look(byId.presbyopia, "board"), "", "a view the condition does not touch has no look");
assert.equal(look(byId.cataract, "night"), "blur nightLoss fade glare halo", "a look is the operations, in the order they are drawn");
let pairs = 0;
for (const view of views) {
  for (const a of offered) {
    for (const b of offered) {
      if (a.id >= b.id) continue;
      pairs += 1;
      assert.equal(look(a, view) === look(b, view), same(picture(a, view), picture(b, view)), `${a.id} and ${b.id} in the ${view} view: the same look exactly when the same bytes`);
    }
  }
}

/* ── 2 · which conditions are never one question ── */
assert.ok(alike(byId["retinitis-pigmentosa"], byId["advanced-glaucoma"]), "the lock's first pair: one tunnel by day");
assert.ok(alike(byId.presbyopia, byId["dilated-pupil"]), "the lock's second pair: one near blur");
assert.ok(alike(byId.myopia, byId["angle-closure"]), "short sight's board is angle closure's board");
assert.ok(!alike(byId.presbyopia, byId.myopia), "presbyopia and short sight are each clear where the other blurs: the card bank's own contrast");
assert.ok(!alike(byId["dry-amd"], byId["wet-amd"]), "dry and wet AMD are two pictures");
assert.ok(!alike(byId.cataract, byId.myopia), "a cataract's blur comes with faded colours and glare");
assert.ok(!alike(byId.glaucoma, byId["advanced-glaucoma"]), "a stage is its own picture");
for (const a of offered) {
  assert.ok(alike(a, a), `${a.id} looks like itself`);
  for (const b of offered) {
    assert.equal(alike(a, b), alike(b, a), `${a.id} and ${b.id}: alike is the same both ways`);
    /* From the pictures, not from the looks: a view that changes a's picture and gives b the same bytes. */
    const shared = views.some((v) => !same(picture(a, v), healthyOf(v)) && same(picture(a, v), picture(b, v)));
    assert.equal(alike(a, b), shared, `${a.id} and ${b.id}: alike exactly when one view draws both the same picture, and it is not the healthy one`);
  }
}

/* Two that are clear in the same views and differ where they are drawn are not alike: a
   clear view is nobody's look. (No two of the ledger's are like this yet, so two cut from
   the cataract stand in: its haloes alone, and its poor night vision alone.) */
{
  const only = (kind) => ({ ...byId.cataract, id: `cataract-${kind}`, effects: byId.cataract.effects.filter((e) => e.kind === kind) });
  const haloes = only("halo"), dim = only("nightLoss");
  assert.ok(look(haloes, "board") === "" && look(dim, "board") === "" && look(haloes, "night") !== look(dim, "night"), "both clear by day, and two pictures at night");
  assert.ok(!alike(haloes, dim), "so they are not alike");
}
/* Kin: the trouble is in a part of the picture for both, or over the whole of it for both. */
assert.ok(kin(byId["dry-amd"], byId["wet-amd"]) && kin(byId.glaucoma, byId["advanced-glaucoma"]) && kin(byId["retinal-detachment"], byId["retinitis-pigmentosa"]), "the conditions that take or bend a part of the picture are kin");
assert.ok(kin(byId.cataract, byId.myopia) && kin(byId.presbyopia, byId["dilated-pupil"]), "so are the ones over the whole picture");
assert.ok(!kin(byId.cataract, byId["dry-amd"]) && !kin(byId.myopia, byId["retinal-detachment"]), "and one of each is not");
for (const a of offered) for (const b of offered) assert.equal(kin(a, b), kin(b, a), `${a.id} and ${b.id}: kin both ways`);

/* ── 3 · what is asked ── */
assert.deepEqual(NEVER_ALONE, ["angle-closure"], "angle closure is the one condition the lock keeps out of a picture alone");
assert.ok((byId["angle-closure"].unseen ?? []).length > 0, "and it is kept out for what its picture leaves unseen");
assert.deepEqual(ids, OFFERED.filter((id) => id !== "angle-closure"), "every other condition on the screen is asked, in the screen's order");
assert.equal(ids.length, 10, "ten patients");
assert.equal(CHOICES, 4);
for (const c of pool) {
  const others = pool.filter((o) => o.id !== c.id && !alike(c, o));
  assert.ok(others.length >= CHOICES - 1, `${c.id} has ${others.length} conditions it can stand beside; a question needs ${CHOICES - 1}`);
}

/* ── 4 · a round ── */
const SEEDS = 400;
const firsts = new Set(), opened = new Map(), beside = new Map(ids.map((id) => [id, new Set()]));
const place = [0, 0, 0, 0];
for (let s = 0; s < SEEDS; s += 1) {
  const r = round(offered, s);
  assert.deepEqual(r.map((q) => q.id).sort(), [...ids].sort(), `seed ${s}: every condition once`);
  firsts.add(r[0].id);
  for (const q of r) {
    const c = byId[q.id];
    assert.equal(q.options.length, CHOICES, `seed ${s}, ${q.id}: four options`);
    assert.equal(new Set(q.options).size, CHOICES, `seed ${s}, ${q.id}: four different options`);
    assert.equal(q.options.filter((o) => o === q.id).length, 1, `seed ${s}, ${q.id}: the answer is among them once`);
    place[q.options.indexOf(q.id)] += 1;
    const near = pool.filter((o) => o.id !== q.id && !alike(c, o) && kin(c, o)).length;
    const got = q.options.filter((o) => o !== q.id && kin(c, byId[o])).length;
    assert.ok(got >= Math.min(2, near), `seed ${s}, ${q.id}: ${got} of its wrong options are kin, and ${near} could be`);
    for (const o of q.options) {
      assert.ok(ids.includes(o), `seed ${s}, ${q.id}: "${o}" is a condition the drill asks`);
      if (o === q.id) continue;
      assert.ok(!alike(c, byId[o]), `seed ${s}: ${q.id} is never asked beside ${o}`);
      for (const v of views) if (look(c, v) !== "") assert.ok(!same(picture(c, v), picture(byId[o], v)), `seed ${s}: ${q.id} in the ${v} view is not also ${o}'s picture`);
      beside.get(q.id).add(o);
    }
    assert.ok(views.includes(q.view) && look(c, q.view) !== "", `seed ${s}, ${q.id}: it opens on a view the condition changes (${q.view})`);
    opened.set(q.id, (opened.get(q.id) ?? new Set()).add(q.view));
  }
  assert.deepEqual(round(offered, s), r, `seed ${s}: the same seed is the same round`);
}
assert.equal(firsts.size, ids.length, "any condition can come first");
for (const n of place) assert.ok(n > SEEDS * ids.length * 0.2 && n < SEEDS * ids.length * 0.3, `the answer is in no fixed place (${place})`);
for (const c of pool) {
  const can = pool.filter((o) => o.id !== c.id && !alike(c, o)).map((o) => o.id).sort();
  assert.deepEqual([...beside.get(c.id)].sort(), can, `${c.id}: every condition that may stand beside it sometimes does`);
  const changes = views.filter((v) => look(c, v) !== "");
  assert.deepEqual([...opened.get(c.id)].sort(), [...changes].sort(), `${c.id}: it can open on any view it changes`);
}
assert.notDeepEqual(round(offered, 1), round(offered, 2), "another seed is another round");
assert.deepEqual(round(offered, 7), round([...offered].reverse(), 7), "the round is the seed's, whatever order the conditions come in");
/* A ledger the drill cannot ask from fairly is refused, not asked unfairly. */
assert.throws(() => round([byId.presbyopia, byId["dilated-pupil"], byId.myopia, byId.cataract], 1), /cannot stand beside/, "too few conditions to stand beside one is an error");

/* ── 5 · the picture in words ── */
for (const c of pool) {
  const labels = effectsOf(c).map((e) => e.words.toLowerCase());
  for (const v of VIEWS) {
    const words = said(c, v.id);
    assert.ok(!words.toLowerCase().includes(c.name.toLowerCase()), `${c.id}: the words do not give the name`);
    for (const alias of c.aliases ?? []) assert.ok(!new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(words), `${c.id}: nor "${alias}"`);
    assert.equal(`${c.name}. ${words}`, plan(c, v.id, new Set(), false).line, `${c.id}, ${v.id}: they are the screen's own line with the name taken off`);
    assert.ok(words.startsWith(`${v.place.charAt(0).toUpperCase()}${v.place.slice(1)}:`), `${c.id}, ${v.id}: they begin with the view`);
    if (look(c, v.id) === "") assert.ok(words.endsWith("clear. Your notes name no effect here."), `${c.id}, ${v.id}: a view it does not change is said to be clear`);
    else assert.ok(labels.some((l) => words.includes(l)), `${c.id}, ${v.id}: a view it changes names an effect in the sentence's words`);
  }
}

/* ── 6 · the score ── */
{
  const r = round(offered, 3);
  assert.deepEqual(tally(r, []), { right: 0, done: 0, of: 10, missed: [] }, "nothing answered yet");
  const wrongAt = (q) => q.options.find((o) => o !== q.id);
  const answers = r.map((q, i) => (i === 2 || i === 5 ? wrongAt(q) : q.id));
  const t = tally(r, answers);
  assert.deepEqual({ right: t.right, done: t.done, of: t.of }, { right: 8, done: 10, of: 10 }, "eight of ten");
  assert.deepEqual(t.missed, [{ id: r[2].id, chosen: answers[2] }, { id: r[5].id, chosen: answers[5] }], "a miss keeps what was asked and what was chosen, in the round's order");
  assert.deepEqual(tally(r, answers.slice(0, 4)), { right: 3, done: 4, of: 10, missed: [{ id: r[2].id, chosen: answers[2] }] }, "part of the way through");
  assert.throws(() => tally(r, ["not-an-option"]), /not an option/, "an answer that was never offered is an error, not a miss");
}

/* ── 7 · what each of two confused conditions draws here ── */
let told = 0;
{
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  for (const c of offered) for (const v of VIEWS) {
    const words = here(c, v.id), line = plan(c, v.id, new Set(), false);
    assert.equal(`${c.name}. ${cap(v.place)}: ${words.charAt(0).toLowerCase()}${words.slice(1)}`, line.line, `${c.id}, ${v.id}: it is the line with the name and the place taken off`);
    assert.match(words, /^[A-Z].*\.$/, `${c.id}, ${v.id}: a sentence of its own, with a capital and a full stop`);
    for (const n of [c.name, ...(c.aliases ?? []), v.place]) assert.ok(!words.toLowerCase().includes(n.toLowerCase()), `${c.id}, ${v.id}: "${n}" is not in it`);
    if (look(c, v.id) === "") assert.equal(words, "Clear. Your notes name no effect here.", `${c.id}, ${v.id}: a view it leaves clear says so`);
    else for (const s of line.switches.filter((x) => x.here)) assert.ok(words.toLowerCase().includes(s.words.toLowerCase()), `${c.id}, ${v.id}: it names ${s.kind} in the sentence's words`);
  }
  for (const a of pool) for (const o of pool) {
    if (a === o || alike(a, o)) continue;
    for (const v of views) {
      if (look(a, v) === "") continue;
      assert.notEqual(here(a, v), here(o, v), `${a.id} beside ${o.id}, ${v}: where the answer is drawn the two say different things`);
      told += 1;
    }
  }
}

/* ── 8 · a miss comes back, and "not sure" ── */
let returns = 0;
{
  assert.ok(!offered.some((c) => c.id === NOT_SURE), "not sure is no condition");
  const wrongAt = (q) => q.options.find((o) => o !== q.id);
  const moved = new Map(), placeBack = [0, 0, 0, 0];
  for (let s = 0; s < SEEDS; s += 1) {
    const first = round(offered, s);
    assert.deepEqual(queue(offered, s, []), first, `seed ${s}: with nothing answered the round is the ten`);
    assert.deepEqual(queue(offered, s, first.map((q) => q.id)), first, `seed ${s}: with nothing missed nothing comes back`);
    assert.ok(first.every((q) => !q.options.includes(NOT_SURE) && q.back === undefined), `seed ${s}: not sure is never among the options, and no first asking is a return`);
    /* Three misses, their places the seed's: one a wrong option, one the last wrong option, one "not sure". */
    const at = [s % 10, (s + 3) % 10, (s + 7) % 10].sort((a, b) => a - b);
    const chosenAt = new Map([[at[0], wrongAt(first[at[0]])], [at[1], NOT_SURE], [at[2], first[at[2]].options.filter((o) => o !== first[at[2]].id).at(-1)]]);
    const answers = first.map((q, i) => chosenAt.get(i) ?? q.id);
    const whole = queue(offered, s, answers);
    assert.equal(whole.length, 13, `seed ${s}: three misses, three more patients`);
    assert.deepEqual(whole.slice(0, 10), first, `seed ${s}: the ten are the ten, whatever was answered`);
    assert.deepEqual(whole.slice(10).map((q) => q.id), at.map((i) => first[i].id), `seed ${s}: the misses come back after the ten, in the order they were missed`);
    for (let k = 0; k <= answers.length; k += 1) {
      const part = queue(offered, s, answers.slice(0, k));
      assert.deepEqual(part, whole.slice(0, part.length), `seed ${s}: after ${k} answers, what is asked so far is what the whole round asks`);
      assert.equal(part.length, 10 + at.filter((i) => i < k).length, `seed ${s}: a miss adds its return as soon as it is made (${k} answered)`);
    }
    whole.slice(10).forEach((q, n) => {
      const c = byId[q.id], was = first[at[n]], chosen = chosenAt.get(at[n]);
      returns += 1;
      assert.equal(q.back, true, `seed ${s}, ${q.id}: a return says it is one`);
      assert.equal(q.options.length, CHOICES, `seed ${s}, ${q.id} again: four options`);
      assert.equal(new Set(q.options).size, CHOICES, `seed ${s}, ${q.id} again: four different options`);
      assert.equal(q.options.filter((o) => o === q.id).length, 1, `seed ${s}, ${q.id} again: the answer is among them once`);
      assert.ok(!q.options.includes(NOT_SURE), `seed ${s}, ${q.id} again: not sure is not an option`);
      placeBack[q.options.indexOf(q.id)] += 1;
      if (chosen !== NOT_SURE) assert.ok(q.options.includes(chosen), `seed ${s}, ${q.id} again: it stands beside ${chosen}, which it was mistaken for`);
      const near = pool.filter((o) => o.id !== q.id && !alike(c, o) && kin(c, o)).length;
      const got = q.options.filter((o) => o !== q.id && kin(c, byId[o])).length;
      assert.ok(got >= Math.min(2, near), `seed ${s}, ${q.id} again: ${got} of its wrong options are kin, and ${near} could be`);
      for (const o of q.options) {
        if (o === q.id) continue;
        assert.ok(ids.includes(o) && !alike(c, byId[o]), `seed ${s}: ${q.id} comes back beside ${o}, which the drill asks and which is not alike to it`);
      }
      const changes = views.filter((v) => look(c, v) !== "");
      assert.ok(changes.includes(q.view), `seed ${s}, ${q.id} again: it opens on a view the condition changes (${q.view})`);
      if (changes.length > 1) assert.notEqual(q.view, was.view, `seed ${s}, ${q.id} again: on another view than the first asking's`);
      else assert.equal(q.view, was.view, `seed ${s}, ${q.id} again: the one view it changes`);
      moved.set(q.id, (moved.get(q.id) ?? new Set()).add(`${was.view}>${q.view}`));
    });
    /* A return missed again does not come back a third time, and changes nothing asked. */
    const twice = [...answers, wrongAt(whole[10]), NOT_SURE, whole[12].id];
    assert.deepEqual(queue(offered, s, twice), whole, `seed ${s}: a return missed again is not asked a third time`);
    assert.deepEqual(queue(offered, s, answers), whole, `seed ${s}: the same seed and the same answers are the same round`);
    /* The score is the first asking's. */
    const t = tally(whole, twice);
    assert.deepEqual({ right: t.right, done: t.done, of: t.of }, { right: 7, done: 13, of: 10 }, `seed ${s}: seven of ten, whatever the returns were`);
    assert.deepEqual(t.missed, at.map((i, n) => ({ id: first[i].id, chosen: chosenAt.get(i), again: n === 2 })), `seed ${s}: each miss keeps what was said and whether its second asking was right`);
    const mid = tally(queue(offered, s, answers.slice(0, at[1] + 1)), answers.slice(0, at[1] + 1));
    assert.deepEqual(mid.missed.at(-1), { id: first[at[1]].id, chosen: NOT_SURE }, `seed ${s}: not sure is a miss with nothing said, and a return not yet asked has no result`);
    assert.equal(mid.right, at[1] + 1 - 2, `seed ${s}: and it scores nothing`);
  }
  for (const n of placeBack) assert.ok(n > returns * 0.2 && n < returns * 0.3, `a return's answer is in no fixed place (${placeBack})`);
  for (const c of pool) {
    const changes = views.filter((v) => look(c, v) !== "");
    const can = changes.length === 1 ? [`${changes[0]}>${changes[0]}`] : changes.flatMap((a) => changes.filter((b) => b !== a).map((b) => `${a}>${b}`));
    assert.deepEqual([...(moved.get(c.id) ?? [])].sort(), can.sort(), `${c.id}: it can come back on any other view it changes`);
  }
  const r = round(offered, 3);
  assert.throws(() => tally(r, ["not-an-option"]), /not an option/, "an answer that is neither an option nor not sure is still an error");
  assert.throws(() => queue(offered, 3, ["not-an-option"]), /not an option/, "and the round refuses it too");
}

console.log(`PASS: vision drill logic (${pairs} pairs of pictures, ${SEEDS} rounds, ${ids.length} patients, ${told} contrasts, ${returns} returns)`);
