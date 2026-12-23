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
 * 9. The drill remembers (kept.ts): a first asking missed is kept on the device with its day,
 *    and from another day on it is asked early: among the first few patients (the owed and
 *    `MIXED` others), in a place the seed gives and not always first, under the same rules
 *    as any question, until a first asking on another day gets it right. A second try settles
 *    nothing, and nor does a right answer on the day of the miss. What is kept is one
 *    student's: anything unreadable, or another student's, is nothing kept.
 * 10. A kept miss comes back as a second try does: the view it was missed on and the answer
 *    given are kept with it, and a day on it opens on another view where the condition
 *    changes more than one, beside the condition it was mistaken for. A record without
 *    them (one written before 2026-12-23's phase 7) is asked as it always was, and a view or
 *    an answer that cannot be used is as none.
 * 11. A device holds a record a student (`put`): my answer is written beside the other
 *    students' misses and not over them, so on a shared phone each finds their own again.
 *    The student who answered last is first; `STUDENTS` with misses are held, and past that
 *    the one who answered longest ago goes. A student with nothing kept takes no place and
 *    pushes nobody out. A record with
 *    one student (every one written before 2026-12-23's phase 8) is read as it was.
 * 12. Where its miss is kept on the device (`queue`'s `waits`), a second try never follows
 *    its own first asking with no patient between: the last patient missed, and no other, is
 *    not asked again in the round. The next day asks it. With nothing kept it comes back
 *    at once, as it always did, and so does every other miss whatever is kept: after any
 *    answers at all, kept or not is the same round but for that one patient.
 *
 * Run: node --experimental-strip-types frontend/tests/vision_drill_logic.mjs */
import assert from "node:assert";
import { readFileSync } from "node:fs";
import path from "node:path";
import { OFFERED, VIEWS, effectsOf, plan } from "../src/components/vision/plan.ts";
import { render } from "../src/components/vision/effects.ts";
import { gazeOf, lightsOf } from "../src/components/vision/scene.ts";
import { CHOICES, MIXED, NEVER_ALONE, NOT_SURE, alike, asked, kin, look, here, queue, round, said, tally } from "../src/components/vision/drill.ts";
import { STUDENTS, dayOf, keep, owed, put, readKept, since, whoOf } from "../src/components/vision/kept.ts";

const SRC = path.resolve(import.meta.dirname, "../src/components/vision");
const ledger = JSON.parse(readFileSync(path.join(SRC, "sources.json"), "utf8"));
const byId = Object.fromEntries(ledger.conditions.map((c) => [c.id, c]));
const offered = OFFERED.map((id) => byId[id]);
const views = VIEWS.map((v) => v.id);
const pool = asked(offered);
const ids = pool.map((c) => c.id);
/* Rule 10's one round spelled out: taken from the round once it could be made, and read by
   eye (by day, not at night; glaucoma among the four; none alike to the answer). */
const SEVEN = { id: "advanced-glaucoma", view: "board", options: ["advanced-glaucoma", "glaucoma", "wet-amd", "retinal-detachment"] };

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

/* ── 9 · the drill remembers ── */
let openings = 0, elsewhere = 0, mistaken = 0;
{
  const pairPlaces = new Map(), lonePlaces = [0, 0, 0, 0];
  const D1 = "2026-12-23", D2 = "2026-12-24", D3 = "2026-12-25";
  const wrongAt = (q) => q.options.find((o) => o !== q.id);
  const fair = (q, tag) => {
    const c = byId[q.id];
    assert.equal(new Set(q.options).size, CHOICES, `${tag}: four different options`);
    assert.ok(q.options.includes(q.id) && q.options.every((o) => o === q.id || (ids.includes(o) && !alike(c, byId[o]))), `${tag}: the answer beside three that are not alike to it`);
    assert.ok(look(c, q.view) !== "", `${tag}: it opens on a view the condition changes`);
  };
  /* The day is Singapore's: a miss at 23:59 and a round at 00:01 are a day apart. */
  assert.equal(dayOf(Date.parse("2026-12-23T15:59:00Z")), D1, "15:59 UTC is still the 23rd in Singapore");
  assert.equal(dayOf(Date.parse("2026-12-23T16:00:00Z")), D2, "and 16:00 UTC is the 24th");

  for (let s = 0; s < SEEDS; s += 1) {
    const plain = round(offered, s);
    assert.deepEqual(round(offered, s, []), plain, `seed ${s}: with nothing owed the round is the round it always was`);
    /* Day one: two misses, one wrong and one not sure, and a right answer between them. */
    const a = s % 10, b = (a + 1 + (s % 9)) % 10;
    const said1 = plain.map((q, i) => (i === a ? wrongAt(q) : i === b ? NOT_SURE : q.id));
    const kept1 = keep([], plain, said1, D1);
    assert.deepEqual([...kept1].sort((x, y) => plain.findIndex((q) => q.id === x.id) - plain.findIndex((q) => q.id === y.id)), [a, b].sort((x, y) => x - y).map((i) => (i === a ? { id: plain[i].id, day: D1, view: plain[i].view, chosen: said1[i] } : { id: plain[i].id, day: D1, view: plain[i].view })), `seed ${s}: each with the view it was missed on, and the answer given where one was`);
    assert.deepEqual(kept1.map((m) => m.id).sort(), [plain[a].id, plain[b].id].sort(), `seed ${s}: both misses are kept, and nothing else`);
    assert.ok(kept1.every((m) => m.day === D1), `seed ${s}: with the day they were missed on`);
    assert.deepEqual(owed(kept1, D1), [], `seed ${s}: nothing is owed on the day of the miss`);
    /* A second try answered right settles nothing. */
    const q1 = queue(offered, s, said1);
    assert.deepEqual(keep([], q1, [...said1, q1[10].id, q1[11].id], D1), kept1, `seed ${s}: a second try got right is still a miss kept`);
    assert.deepEqual(keep([], q1, [...said1, NOT_SURE, q1[11].id], D1), kept1, `seed ${s}: and a second try missed is no new miss: the order missed stands`);
    /* Day two: yesterday's misses are among the opening five, in places the seed gives. */
    const dueM = owed(kept1, D2), due = dueM.map((m) => m.id);
    assert.deepEqual(dueM, [a, b].sort((x, y) => x - y).map((i) => kept1.find((m) => m.id === plain[i].id)), `seed ${s}: what is owed is what was kept, as it was kept`);
    assert.deepEqual(due, [a, b].sort((x, y) => x - y).map((i) => plain[i].id), `seed ${s}: the next day both are owed, in the order missed`);
    const seed2 = s + 1000;
    const today = round(offered, seed2, due);
    const at = due.map((id) => today.findIndex((q) => q.id === id));
    assert.ok(at.every((i) => i >= 0 && i < 5), `seed ${s}: yesterday's two misses are among today's first five (${at})`);
    pairPlaces.set(at.join(), (pairPlaces.get(at.join()) ?? 0) + 1);
    assert.deepEqual(today.map((q) => q.id).sort(), [...ids].sort(), `seed ${s}: and the round is still every condition once`);
    assert.deepEqual(today.map((q) => q.id).filter((id) => !due.includes(id)), round(offered, seed2).map((q) => q.id).filter((id) => !due.includes(id)), `seed ${s}: the others are in the seed's order, around them`);
    today.forEach((q, i) => fair(q, `seed ${s}, day two, question ${i + 1}`));
    assert.deepEqual(round(offered, seed2, due), today, `seed ${s}: the same seed and the same misses are the same round`);
    assert.deepEqual(queue(offered, seed2, [], due), today, `seed ${s}: and the round's queue opens the same way`);
    openings += 1;
    /* The older is got right and the newer missed again, wherever each is asked. */
    const said2 = today.slice(0, Math.max(...at) + 1).map((q) => (q.id === due[1] ? wrongAt(q) : q.id));
    const mid = keep(kept1, today, said2.slice(0, at[0] + 1), D2);
    assert.deepEqual(mid.map((m) => m.id), [due[1]], `seed ${s}: got right on another day, a miss is no longer kept`);
    const kept2 = keep(kept1, today, said2, D2);
    const q2 = today[at[1]];
    assert.deepEqual(kept2, [{ id: due[1], day: D2, view: q2.view, chosen: wrongAt(q2) }], `seed ${s}: missed again, it is kept with the new day, the view it was asked on then and the answer given then`);
    assert.deepEqual(keep(kept1, today, said2, D2), keep(kept1, today, said2, D2), `seed ${s}: keeping twice is keeping once`);
    assert.deepEqual(kept1.map((m) => m.day), [D1, D1], `seed ${s}: and what was kept before is not written over in place`);
    /* Rule 10: asked from the records, each is where the ids alone put it, on another view
       and beside what it was mistaken for. */
    const today7 = round(offered, seed2, dueM);
    assert.deepEqual(today7.map((q) => q.id), today.map((q) => q.id), `seed ${s}: what was kept with a miss moves no patient`);
    dueM.forEach((m) => {
      const q = today7.find((o) => o.id === m.id), n = views.filter((v) => look(byId[m.id], v) !== "").length;
      if (n > 1) { assert.notEqual(q.view, m.view, `seed ${s}: ${m.id}, missed on ${m.view}, opens on another view a day on`); elsewhere += 1; }
      else assert.equal(q.view, m.view, `seed ${s}: ${m.id} changes one view alone and opens there again`);
      if (m.chosen) { assert.ok(q.options.includes(m.chosen), `seed ${s}: ${m.id} stands beside ${m.chosen}, which it was mistaken for`); mistaken += 1; }
    });
    today7.forEach((q, i) => fair(q, `seed ${s}, day two from the records, question ${i + 1}`));
    assert.deepEqual(round(offered, seed2, dueM), today7, `seed ${s}: the same seed and the same records are the same round`);
    assert.deepEqual(queue(offered, seed2, [], dueM), today7, `seed ${s}: and the round's queue opens the same way`);
    assert.deepEqual(round(offered, seed2, dueM.map((m) => ({ id: m.id, day: m.day }))), today, `seed ${s}: a record with no view and no answer is asked as its id alone was`);
    /* Missed again from the records: the second try is on another view than today's, as ever. */
    const back7 = queue(offered, seed2, today7.slice(0, at[1] + 1).map((q) => (q.id === due[1] ? wrongAt(q) : q.id)), dueM);
    assert.ok(back7.length === 11 && back7[10].back && back7[10].id === due[1], `seed ${s}: a kept miss missed again still comes back as a second try`);
    assert.deepEqual(back7.slice(0, 10), today7, `seed ${s}: what was asked from the records does not change with an answer`);
    const now7 = today7.find((q) => q.id === due[1]);
    if (views.filter((v) => look(byId[due[1]], v) !== "").length > 1) assert.notEqual(back7[10].view, now7.view, `seed ${s}: and its second try is on another view than today's`);
    assert.ok(back7[10].options.includes(wrongAt(now7)), `seed ${s}: beside what it was taken for today`);
    const back2 = queue(offered, seed2, said2, due);
    assert.deepEqual(back2.slice(0, 10), today, `seed ${s}: what was asked does not change with an answer, opened or not`);
    assert.ok(back2.length === 11 && back2[10].back && back2[10].id === due[1], `seed ${s}: a miss on day two still comes back as a second try`);
    /* A second round the same day: nothing opens it, and getting it right there settles nothing. */
    assert.deepEqual(owed(kept2, D2), [], `seed ${s}: a second round the same day is opened by nothing`);
    const again = round(offered, s + 2000, owed(kept2, D2));
    assert.deepEqual(keep(kept2, again, again.map((q) => q.id), D2), kept2, `seed ${s}: right on the day of the miss is not yet remembered`);
    /* Day three: it is owed again, alone, among the first four. */
    assert.deepEqual(owed(kept2, D3), kept2, `seed ${s}: the day after, it is owed again, as it was kept`);
    const day3 = round(offered, s, [due[1]]);
    const at3 = day3.findIndex((q) => q.id === due[1]);
    assert.ok(at3 >= 0 && at3 < 4, `seed ${s}: one miss owed is among the first four (${at3})`);
    lonePlaces[at3] += 1;
    assert.deepEqual(keep(kept2, day3, day3.slice(0, at3 + 1).map((q) => q.id), D3), [], `seed ${s}: and got right then, nothing is kept`);
    assert.deepEqual(keep(kept2, day3, day3.slice(0, at3).map((q) => q.id), D3), kept2, `seed ${s}: and until it is asked, the patients before it let nothing go`);
  }
  /* Place is less of a cue. One miss owed is as often first as fourth; two are in every pair of the
     first five places, the older before the newer about half the time, and seldom the first
     two patients (they were always, before 2026-12-23's phase 6). */
  assert.equal(MIXED, 3, "three patients never missed are mixed with the owed");
  assert.ok(lonePlaces.every((n) => n >= SEEDS * 0.15 && n <= SEEDS * 0.35), `one miss owed takes each of the first four places about one round in four (${lonePlaces})`);
  assert.equal(pairPlaces.size, 20, `two misses owed take every pair of the first five places (${pairPlaces.size} of 20)`);
  const olderFirst = [...pairPlaces].filter(([k]) => { const [x, y] = k.split(",").map(Number); return x < y; }).reduce((n, [, v]) => n + v, 0);
  assert.ok(olderFirst >= SEEDS * 0.4 && olderFirst <= SEEDS * 0.6, `the older miss is before the newer about half the time (${olderFirst} of ${SEEDS})`);
  const firstTwo = (pairPlaces.get("0,1") ?? 0) + (pairPlaces.get("1,0") ?? 0);
  assert.ok(firstTwo <= SEEDS * 0.2, `the two owed are the first two patients about one round in ten (${firstTwo} of ${SEEDS})`);
  /* Oldest first, whatever order they were kept in. */
  const mixed = [{ id: ids[3], day: D2 }, { id: ids[5], day: D1 }, { id: ids[1], day: D2 }];
  assert.deepEqual(owed(mixed, D3).map((m) => m.id), [ids[5], ids[3], ids[1]], "the oldest miss comes first, and misses of one day stay in the order kept");
  assert.deepEqual(owed(mixed, D2), [mixed[1]], "a miss of today waits for another day");
  assert.deepEqual(owed([{ id: ids[0], day: D3 }], D1), [{ id: ids[0], day: D3 }], "a clock set back does not hide a miss: any other day is another day");
  /* With nothing owed the round is the seed's own: seed 7's, as it was before any round was
     opened by a miss, spelled out. */
  assert.deepEqual(round(offered, 7, []).map((q) => q.id), ["retinitis-pigmentosa", "advanced-glaucoma", "wet-amd", "presbyopia", "myopia", "dilated-pupil", "glaucoma", "dry-amd", "retinal-detachment", "cataract"], "seed 7 with nothing owed is the round it has always been");
  assert.deepEqual(round(offered, 7)[1], { id: "advanced-glaucoma", view: "night", options: ["advanced-glaucoma", "glaucoma", "dry-amd", "wet-amd"] }, "and its second question is the one it has always been");
  /* What cannot be asked cannot open a round. */
  const r5 = round(offered, 5, ["angle-closure", "no-such", ids[2], ids[2]]);
  assert.deepEqual(r5.map((q) => q.id).sort(), [...ids].sort(), "an id the drill does not ask, an unknown one and a repeat open nothing");
  assert.deepEqual(r5, round(offered, 5, [ids[2]]), "and the round is the one that id alone opens");
  /* Many owed: the round is still the ten once each, and the order owed is not the order asked. */
  const all = [...ids].reverse();
  const firsts = new Set();
  let asOwed = 0;
  for (let s = 0; s < SEEDS; s += 1) {
    for (const n of [3, 4, 5, 6, 7, 8, 9, 10]) {
      const r = round(offered, s, all.slice(0, n)).map((q) => q.id);
      assert.deepEqual([...r].sort(), [...ids].sort(), `seed ${s}: ${n} owed are still a round of every condition once`);
      assert.ok(all.slice(0, n).every((id) => r.indexOf(id) < Math.min(10, n + 3)), `seed ${s}: ${n} owed are among the first ${Math.min(10, n + 3)}`);
      if (n === 10) { firsts.add(r[0]); if (r.join() === all.join()) asOwed += 1; }
    }
  }
  assert.equal(firsts.size, 10, "with all ten owed any of them can be the first patient");
  assert.equal(asOwed, 0, "and the order owed is not the order asked");

  /* What is kept, read back. */
  const who = whoOf("S1234567");
  assert.equal(whoOf("S1234567"), who, "a student's mark is the same every time");
  assert.notEqual(whoOf("S1234568"), who, "another student's is another");
  assert.ok(!who.includes("1234567") && !/S1234567/i.test(who), "and it does not carry the student's id");
  const missed = [{ id: ids[4], day: D1 }, { id: ids[7], day: D2 }];
  assert.deepEqual(readKept(JSON.stringify({ who, missed }), who, ids), missed, "what was kept is read back as it was");
  for (const raw of [null, "", "{", "null", "7", "[]", JSON.stringify({ who }), JSON.stringify({ who, missed: "x" }), JSON.stringify({ missed })]) {
    assert.deepEqual(readKept(raw, who, ids), [], `unreadable (${raw}) is nothing kept`);
  }
  assert.deepEqual(readKept(JSON.stringify({ who: whoOf("S7654321"), missed }), who, ids), [], "another student's misses are not mine");
  const dirty = [{ id: "angle-closure", day: D1 }, { id: "no-such", day: D1 }, { id: ids[4], day: "yesterday" }, { id: ids[4], day: "2026-13-45" }, { id: ids[4], day: "2026-02-30" }, { id: 4, day: D1 }, null, "x", { id: ids[6] }, { id: ids[7], day: D1 }, { id: ids[7], day: D2 }, { id: ids[2], day: D2, view: "board", name: "x" }];
  assert.deepEqual(readKept(JSON.stringify({ who, missed: dirty }), who, ids), [{ id: ids[7], day: D1 }, { id: ids[2], day: D2, view: "board" }], "an id not asked, a day that is no day, and a second entry for one id are dropped; nothing but the id, the day, the view and the answer is read");
  /* The view and the answer, read back: each is kept only where it is one. */
  const full = [{ id: ids[4], day: D1, view: "night", chosen: ids[5] }, { id: ids[7], day: D2, view: "label" }];
  assert.deepEqual(readKept(JSON.stringify({ who, missed: full }), who, ids), full, "a miss is read back with its view and the answer given");
  const odd = [{ id: ids[1], day: D1, view: "window", chosen: "no-such" }, { id: ids[2], day: D1, view: 3, chosen: ids[2] }, { id: ids[3], day: D1, view: null, chosen: NOT_SURE }, { id: ids[4], day: D1, chosen: "angle-closure" }, { id: ids[5], day: D1, chosen: 7 }];
  assert.deepEqual(readKept(JSON.stringify({ who, missed: odd }), who, ids), odd.map((m) => ({ id: m.id, day: m.day })), "a view that is no view, and an answer that is no asked condition, is the condition itself or is 'not sure', are not read: the miss is");

  /* Rule 11: a record a student. Two students on one phone, each answering in turn. */
  {
    const A = whoOf("S1234567"), B = whoOf("S7654321");
    const mA = [{ id: ids[4], day: D1, view: "night", chosen: ids[5] }, { id: ids[7], day: D1, view: "label" }];
    const mB = [{ id: ids[2], day: D2, view: "board", chosen: ids[8] }];
    const alone = put(null, A, mA, ids);
    assert.equal(alone, JSON.stringify({ who: A, missed: mA }), "one student's record is the record it was: a mark and the misses, nothing else");
    assert.equal(alone, `{"who":"${A}","missed":[{"id":"${ids[4]}","day":"2026-12-23","view":"night","chosen":"${ids[5]}"},{"id":"${ids[7]}","day":"2026-12-23","view":"label"}]}`, "spelled out");
    for (const raw of ["", "{", "null", "7", "[]", JSON.stringify({ who: B }), JSON.stringify({ who: B, missed: "x" }), JSON.stringify({ missed: mB }), JSON.stringify({ who: 7, missed: mB }), JSON.stringify({ who: "Not A Mark!", missed: mB }), JSON.stringify({ who: B.toUpperCase() + "A", missed: mB }), JSON.stringify({ who: B, missed: [] })]) {
      assert.equal(put(raw, A, mA, ids), alone, `over what holds nobody's misses (${raw}) the record is mine alone`);
    }
    const two = put(alone, B, mB, ids);
    assert.deepEqual(readKept(two, B, ids), mB, "the second student's misses are theirs");
    assert.deepEqual(readKept(two, A, ids), mA, "and the first student's are still on the device, as they were kept");
    assert.equal(two, JSON.stringify({ who: B, missed: mB, others: [{ who: A, missed: mA }] }), "the one who answered is the record's own; the other is beside it");
    /* The first student comes back, gets one right a day on, and the other's are untouched. */
    const back = put(two, A, mA.slice(1), ids);
    assert.equal(back, JSON.stringify({ who: A, missed: mA.slice(1), others: [{ who: B, missed: mB }] }), "back again, the first student is the record's own once, and not also beside it");
    assert.deepEqual([readKept(back, A, ids), readKept(back, B, ids)], [mA.slice(1), mB], "each reads their own");
    /* A record from before this (one student, no others) is read as it was, and kept. */
    const old = JSON.stringify({ who: A, missed: [{ id: ids[4], day: D1 }] });
    assert.deepEqual(readKept(old, A, ids), [{ id: ids[4], day: D1 }], "an old record is read as it was");
    assert.deepEqual(readKept(put(old, B, mB, ids), A, ids), [{ id: ids[4], day: D1 }], "and the next student's answer does not erase it");
    /* Nothing kept takes no place: a student whose last miss is let go is not carried. */
    const none = put(two, A, [], ids);
    assert.equal(none, JSON.stringify({ who: A, missed: [], others: [{ who: B, missed: mB }] }), "my own record may be empty");
    assert.equal(put(none, B, mB, ids), JSON.stringify({ who: B, missed: mB }), "and an empty one is not kept beside another's");
    /* The cap: the student who answered longest ago goes, and one who answers again does not. */
    assert.equal(STUDENTS, 8, "eight students a device");
    const marks = Array.from({ length: STUDENTS + 2 }, (_, i) => whoOf(`S000000${i}`));
    assert.equal(new Set(marks).size, marks.length);
    const one = (i) => [{ id: ids[i], day: D1, view: "board" }];
    let raw = null;
    for (let i = 0; i < STUDENTS; i += 1) raw = put(raw, marks[i], one(i), ids);
    for (let i = 0; i < STUDENTS; i += 1) assert.deepEqual(readKept(raw, marks[i], ids), one(i), `${STUDENTS} students: the ${i + 1}th is held`);
    assert.deepEqual(JSON.parse(raw).others.map((o) => o.who), marks.slice(0, STUDENTS - 1).reverse(), "the others are in the order they last answered, the latest first");
    /* A ninth with nothing kept (a first answer got right) pushes nobody out. */
    const full = put(raw, marks[STUDENTS + 1], [], ids);
    for (let i = 0; i < STUDENTS; i += 1) assert.deepEqual(readKept(full, marks[i], ids), one(i), `a ninth student with nothing kept: the ${i + 1}th is still held`);
    assert.deepEqual(JSON.parse(full).others.map((o) => o.who), marks.slice(0, STUDENTS).reverse(), "all eight are beside the empty record, in their order");
    assert.equal(put(full, marks[STUDENTS - 1], one(7), ids), raw, "and when one of the eight answers next, the device is as if the ninth had never been");
    raw = put(raw, marks[0], one(0), ids); // the first answers again: no longer the longest ago
    raw = put(raw, marks[STUDENTS], one(8), ids); // a ninth student
    assert.equal(JSON.parse(raw).others.length, STUDENTS - 1, `never more than ${STUDENTS} students`);
    assert.deepEqual(readKept(raw, marks[1], ids), [], "past the cap the one who answered longest ago is gone");
    assert.deepEqual(readKept(raw, marks[0], ids), one(0), "and not the one who came back since");
    for (const i of [2, 3, 4, 5, 6, 7]) assert.deepEqual(readKept(raw, marks[i], ids), one(i), `the ${i + 1}th is still held`);
    assert.deepEqual(readKept(raw, marks[STUDENTS], ids), one(8), "with the ninth");
    assert.deepEqual(readKept(raw, marks[STUDENTS + 1], ids), [], "a student never here has nothing kept");
    /* What is carried is only what could be read: a mark and misses of the conditions asked. */
    const dirtyRec = JSON.stringify({ who: B, missed: mB, others: [
      null, "x", { who: 7, missed: mA }, { who: "Not A Mark!", missed: mA }, { who: "abcdefgh", missed: mA }, { who: "", missed: mA }, { who: marks[2] }, { who: marks[3], missed: "x" },
      { who: marks[4], missed: [{ id: "no-such", day: D1 }] },
      { who: A, missed: [{ id: ids[4], day: D1, view: "window", name: "x" }, { id: "angle-closure", day: D1 }], name: "x" },
      { who: A, missed: mB }, { who: B, missed: mA },
      { who: A.toUpperCase() + "A", missed: mA }, { who: marks[6], missed: [], others: [{ who: marks[7], missed: mA }] },
    ], name: "x" });
    assert.deepEqual(readKept(dirtyRec, marks[7], ids), [], "a record inside a record beside mine is not read");
    assert.deepEqual(readKept(dirtyRec, A, ids), [{ id: ids[4], day: D1 }], "beside another's record mine is read as any record is, and the first with my mark is mine");
    assert.deepEqual(readKept(dirtyRec, B, ids), mB, "the record's own comes before one beside it with the same mark");
    assert.equal(put(dirtyRec, marks[5], one(5), ids), JSON.stringify({ who: marks[5], missed: one(5), others: [{ who: B, missed: mB }, { who: A, missed: [{ id: ids[4], day: D1 }] }] }), "what is no record, holds no miss or repeats a mark is not carried; what is carried is the mark and the misses as read");
    assert.equal(put(JSON.stringify({ who: B, missed: mB, others: "x" }), A, mA, ids), JSON.stringify({ who: A, missed: mA, others: [{ who: B, missed: mB }] }), "others that are no list are none");
    /* A device filled by hand is cut to the cap too. */
    const many = JSON.stringify({ who: marks[0], missed: one(0), others: marks.slice(1).map((w, i) => ({ who: w, missed: one((i + 1) % 10) })) });
    assert.deepEqual(JSON.parse(put(many, B, mB, ids)).others.map((o) => o.who), marks.slice(0, STUDENTS - 1), "more than the cap on the device is cut to it: the first seven stay");
    /* And is read no further than a device can hold: a student past the ninth record is not read. */
    assert.deepEqual([readKept(many, marks[STUDENTS], ids), readKept(many, marks[STUDENTS + 1], ids)], [one(8), []], "the ninth record is read and the tenth is not");
    const flood = JSON.stringify({ who: A, missed: mA, others: Array.from({ length: 60_000 }, (_, i) => ({ who: i.toString(36), missed: one(i % 10) })) });
    const t0 = performance.now();
    assert.deepEqual(readKept(flood, A, ids), mA);
    assert.equal(JSON.parse(put(flood, B, mB, ids)).others.length, STUDENTS - 1);
    assert.ok(performance.now() - t0 < 2_000, `60,000 records planted on the device are read and cut in ${Math.round(performance.now() - t0)} ms, not in seconds`);
  }

  /* Rule 10, spelled out. Advanced glaucoma changes all three views; missed at night as
     glaucoma, it opens a day on on the board or the label, beside glaucoma. */
  {
    const m = { id: "advanced-glaucoma", day: D1, view: "night", chosen: "glaucoma" };
    const on = new Set();
    for (let s = 0; s < SEEDS; s += 1) {
      const q = round(offered, s, [m]).find((o) => o.id === m.id);
      assert.ok(q.view !== "night" && q.options.includes("glaucoma"), `seed ${s}: missed at night as glaucoma, it is asked by day beside glaucoma`);
      on.add(q.view);
      /* What cannot be used is as nothing kept: a view the drill does not have, the answer
         itself, a condition never asked, one that is alike to it, and "not sure". */
      const bare = round(offered, s, [m.id]);
      for (const bad of [{ view: "window" }, { chosen: m.id }, { chosen: "angle-closure" }, { chosen: "no-such" }, { chosen: "retinitis-pigmentosa" }, { chosen: NOT_SURE }]) {
        assert.deepEqual(round(offered, s, [{ id: m.id, day: D1, ...bad }]), bare, `seed ${s}: ${JSON.stringify(bad)} is as nothing kept with the miss`);
      }
      /* The view alone, and the answer alone, each do their own part. */
      const v = round(offered, s, [{ id: m.id, day: D1, view: "night" }]).find((o) => o.id === m.id);
      const c = round(offered, s, [{ id: m.id, day: D1, chosen: "glaucoma" }]).find((o) => o.id === m.id);
      assert.ok(v.view !== "night" && c.options.includes("glaucoma"), `seed ${s}: a view with no answer, and an answer with no view`);
    }
    assert.deepEqual([...on].sort(), ["board", "label"], "and it is asked on each of the two other views in some round");
    assert.ok(alike(byId["advanced-glaucoma"], byId["retinitis-pigmentosa"]), "(retinitis pigmentosa is alike to it: it was never an option, so it is never the answer kept)");
    /* Presbyopia changes the label alone: it opens there again, beside what it was mistaken for. */
    const p = round(offered, 3, [{ id: "presbyopia", day: D1, view: "label", chosen: "cataract" }]).find((o) => o.id === "presbyopia");
    assert.ok(p.view === "label" && p.options.includes("cataract"), "a condition one view changes opens on it again");
    /* A view the condition does not change was never the view missed: any of its own may open. */
    const stray = { id: "presbyopia", day: D1, view: "board" };
    assert.deepEqual(round(offered, 3, [stray]), round(offered, 3, ["presbyopia"]), "a view the condition leaves clear is as no view kept");
    /* Short sight leaves the label clear and changes the other two: kept with the label, it
       opens on either, as with no view kept. */
    const far = new Set();
    for (let s = 0; s < SEEDS; s += 1) {
      const r = round(offered, s, [{ id: "myopia", day: D1, view: "label" }]);
      assert.deepEqual(r, round(offered, s, ["myopia"]), `seed ${s}: short sight kept with the label, which it leaves clear, is asked as with no view kept`);
      far.add(r.find((o) => o.id === "myopia").view);
    }
    assert.deepEqual([...far].sort(), ["board", "night"], "on the board in some rounds and at night in others");
    /* An entry that is no miss at all opens nothing, as it never did. */
    assert.deepEqual(round(offered, 5, [null, undefined, ids[2]]), round(offered, 5, [ids[2]]), "an entry that is nothing opens nothing");
    /* An id alone is asked as it was before anything was kept with it: seed 7's round with
       advanced glaucoma owed, taken from the file as it stood before 2026-12-23's phase 7. */
    assert.deepEqual(round(offered, 7, ["advanced-glaucoma"]).map((q) => q.id), ["retinitis-pigmentosa", "advanced-glaucoma", "wet-amd", "presbyopia", "myopia", "dilated-pupil", "glaucoma", "dry-amd", "retinal-detachment", "cataract"], "seed 7 with one id owed is the round it was");
    assert.deepEqual(round(offered, 7, [{ id: "advanced-glaucoma", day: D1 }])[1], { id: "advanced-glaucoma", view: "board", options: ["advanced-glaucoma", "wet-amd", "glaucoma", "retinal-detachment"] }, "and a record with an id and a day asks the question an id asked");
    /* Two records of one condition (the device never holds two: `readKept` reads the first): the first is asked from. */
    const twice = [m, { id: m.id, day: D2, view: "board", chosen: "wet-amd" }];
    for (let s = 0; s < 40; s += 1) assert.deepEqual(round(offered, s, twice), round(offered, s, [m]), `seed ${s}: of two records of one condition the first is the one asked from`);
    /* One round, spelled out. */
    assert.deepEqual(round(offered, 7, [m]).find((o) => o.id === m.id), SEVEN, "seed 7's advanced glaucoma, kept from a night it was taken for glaucoma");
  }
  assert.ok(elsewhere >= SEEDS && mistaken >= SEEDS, `the rounds above opened ${elsewhere} kept misses on another view and ${mistaken} beside the answer once given`);

  /* How long ago, in the screen's words. */
  assert.equal(since(D1, D2), "yesterday");
  assert.equal(since(D1, D3), "2 days ago");
  assert.equal(since("2026-11-30", "2026-12-25"), "25 days ago");
  assert.equal(since("2026-02-28", "2026-03-01"), "yesterday", "across a month's end");
  assert.equal(since(D3, D1), "before", "a day that has not come is only before");
  assert.equal(since(D1, D1), "before", "and today is not a day ago");
}

/* ── 10 · the last patient missed alone waits for the next day ── */
let waited = 0, compared = 0;
{
  const wrongAt = (q) => q.options.find((o) => o !== q.id);
  const D1 = "2026-12-22", D2 = "2026-12-23";
  for (let s = 0; s < SEEDS; s += 1) {
    const first = round(offered, s), last = first.length - 1;
    for (const chosen of [wrongAt(first[last]), NOT_SURE]) {
      const lone = first.map((q, i) => (i === last ? chosen : q.id));
      /* Kept: nothing more is asked, and the score has a miss with no second try. */
      assert.deepEqual(queue(offered, s, lone, [], true), first, `seed ${s}: the last patient missed alone, and kept, is not asked again in this round`);
      const t = tally(queue(offered, s, lone, [], true), lone);
      assert.deepEqual(t, { right: 9, done: 10, of: 10, missed: [{ id: first[last].id, chosen }] }, `seed ${s}: nine of ten, and the miss has no second try to tell of`);
      /* The next day asks it, on what was kept of it. */
      const kept = keep([], first, lone, D1);
      assert.deepEqual(kept.map((m) => m.id), [first[last].id], `seed ${s}: it is kept`);
      assert.ok(round(offered, s + 1, owed(kept, D2)).slice(0, 1 + MIXED).some((q) => q.id === first[last].id), `seed ${s}: and the next day asks it early`);
      /* Not kept: it comes back at once, as it did. */
      const back = queue(offered, s, lone);
      assert.equal(back.length, 11, `seed ${s}: with nothing kept the last patient missed alone comes back at once`);
      assert.deepEqual([back[10].id, back[10].back], [first[last].id, true], `seed ${s}: and it is that patient`);
      assert.deepEqual(queue(offered, s, lone, [], false), back, `seed ${s}: nothing kept is the round as it was`);
      waited += 1;
    }
    /* The rule is the last patient's alone: the ninth missed alone has a patient after it. */
    const ninth = first.map((q, i) => (i === last - 1 ? wrongAt(q) : q.id));
    assert.deepEqual(queue(offered, s, ninth, [], true), queue(offered, s, ninth), `seed ${s}: the ninth missed alone comes back, kept or not`);
    assert.equal(queue(offered, s, ninth, [], true).length, 11, `seed ${s}: one more patient`);
    /* And it is a lone miss's: with any other miss the last comes back after it. */
    for (const also of [0, s % last, last - 1]) {
      const two = first.map((q, i) => (i === last || i === also ? wrongAt(q) : q.id));
      const whole = queue(offered, s, two, [], true);
      assert.deepEqual(whole, queue(offered, s, two), `seed ${s}: the last and patient ${also + 1} missed: both come back, kept or not`);
      assert.deepEqual(whole.slice(10).map((q) => q.id), [first[also].id, first[last].id], `seed ${s}: the last one last`);
    }
    /* Before the last answer nothing differs, and nor does a round with nothing missed. */
    for (let k = 0; k < first.length; k += 1) assert.deepEqual(queue(offered, s, first.slice(0, k).map((q) => q.id), [], true), first, `seed ${s}: ${k} right answers, kept or not, are the ten`);
    assert.deepEqual(queue(offered, s, first.map((q) => q.id), [], true), first, `seed ${s}: nothing missed, nothing comes back`);
    /* A round that opened on owed misses keeps the rule: the last patient is the last of that round. */
    const owedId = first[s % last].id, opened = round(offered, s, [owedId]);
    const loneO = opened.map((q, i) => (i === last ? NOT_SURE : q.id));
    assert.deepEqual(queue(offered, s, loneO, [owedId], true), opened, `seed ${s}: and in a round that opened on a kept miss`);
    assert.equal(queue(offered, s, loneO, [owedId]).length, 11, `seed ${s}: where, unkept, it comes back`);
    /* Any answers at all, as far as they go: kept or not is the same round, but for the last
       patient missed alone once all ten are answered. Second tries are answered too. */
    let r = s + 1;
    const dice = () => ((r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
    for (const rate of [0.15, 0.4, 0.8]) {
      for (const opening of [[], [owedId]]) {
        const ten = round(offered, s, opening);
        const say = (q) => (dice() < rate ? (dice() < 0.3 ? NOT_SURE : wrongAt(q)) : q.id);
        const answers = ten.map(say);
        const whole = queue(offered, s, answers, opening);
        for (let i = 10; i < whole.length; i += 1) answers.push(say(whole[i]));
        const missedAt = ten.map((q, i) => (answers[i] === q.id ? -1 : i)).filter((i) => i >= 0);
        for (let k = 0; k <= answers.length; k += 1) {
          const part = answers.slice(0, k);
          if (k >= 10 && missedAt.length === 1 && missedAt[0] === last) { assert.deepEqual(queue(offered, s, part.slice(0, 10), opening, true), ten, `seed ${s}: the last alone`); continue; }
          assert.deepEqual(queue(offered, s, part, opening, true), queue(offered, s, part, opening), `seed ${s}, misses at ${missedAt}, ${k} answered: kept or not, the same round`);
          compared += 1;
        }
      }
    }
  }
}

console.log(`PASS: vision drill logic (${pairs} pairs of pictures, ${SEEDS} rounds, ${ids.length} patients, ${told} contrasts, ${returns} returns, ${openings} openings, ${elsewhere} on another view, ${mistaken} beside the answer once given, ${waited} last misses that wait, ${compared} rounds the same kept or not)`);
