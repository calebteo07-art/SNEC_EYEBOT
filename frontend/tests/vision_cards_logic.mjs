/* From a missed condition to its deck (docs/design-locks.md, "Through their eyes", phase 5).
 *
 * Every sentence the vision screen shows about a condition is quoted from a card, and the
 * ledger says which deck that card is in (tests/content/test_vision_sources.py holds each
 * `deck` to the card bank). cards.ts turns a round's misses into doors to those decks, and
 * this holds it:
 *
 * 1. A condition's decks are the decks of its cited cards, once each, in the ledger's order.
 *    A knowledge-base line is in no deck. Every condition on the screen has one at least.
 * 2. A door is a deck of mine: one a deck, however many of my misses it holds cards on, in
 *    the order missed, with the deck's own label and the names of the misses it is for. A
 *    deck that is not among mine (another role's) is no door, and with no decks read there
 *    are none.
 * 3. `without` is the misses no door is for, so the screen can say so and never leave a miss
 *    looking as if it had no cards.
 * 4. The door's address is the one the flashcards stage reads: `?topic=` makes that deck
 *    tonight's, "By request", and starts nothing.
 *
 * Run: node --experimental-strip-types frontend/tests/vision_cards_logic.mjs */
import assert from "node:assert";
import { readFileSync } from "node:fs";
import path from "node:path";
import { OFFERED } from "../src/components/vision/plan.ts";
import { decksOf, doors, hrefOf, without } from "../src/components/vision/cards.ts";
import { tonightsDeck } from "../src/components/flashcards/rules.ts";

const SRC = path.resolve(import.meta.dirname, "../src/components");
const ledger = JSON.parse(readFileSync(path.join(SRC, "vision/sources.json"), "utf8"));
const byId = Object.fromEntries(ledger.conditions.map((c) => [c.id, c]));
const offered = OFFERED.map((id) => byId[id]);
const CARDS = "tools/flashcards/static_cards.py";

/* ── 1 · a condition's decks ── */
/* Spelled out: a ledger that moves a condition to another deck changes this table on purpose. */
const DECKS = {
  cataract: ["disorders_lens_cataract"],
  presbyopia: ["near_vision"],
  myopia: ["pinhole", "near_vision"],
  "dilated-pupil": ["pupil_dilation"],
  "angle-closure": ["ocular_emergencies"],
  glaucoma: ["glaucoma"],
  "advanced-glaucoma": ["gvf"],
  "retinitis-pigmentosa": ["disorders_uvea_retina"],
  "dry-amd": ["disorders_uvea_retina"],
  "wet-amd": ["disorders_uvea_retina"],
  "retinal-detachment": ["ocular_emergencies", "disorders_uvea_retina"],
};
assert.deepEqual(Object.keys(DECKS).sort(), [...OFFERED].sort(), "the table is the screen's conditions");
for (const c of offered) {
  const decks = decksOf(c);
  assert.ok(decks.length > 0, `${c.id} has a deck`);
  assert.equal(new Set(decks).size, decks.length, `${c.id}: a deck once`);
  assert.deepEqual([...decks].sort(), [...DECKS[c.id]].sort(), `${c.id}: its decks`);
  const cited = c.effects.flatMap((e) => e.sources).filter((s) => s.file === CARDS).map((s) => s.deck);
  assert.deepEqual(decks, cited.filter((d, i) => cited.indexOf(d) === i), `${c.id}: in the ledger's order`);
}
{
  const line = { id: "x", name: "X", aliases: ["x"], effects: [{ kind: "blur", sources: [{ file: "workflows/ophthalmology_kb.md", quote: "q" }] }] };
  assert.deepEqual(decksOf(line), [], "a knowledge-base line is in no deck");
  const two = { ...line, effects: [{ kind: "blur", sources: [{ file: CARDS, quote: "a", deck: "b_deck" }, { file: CARDS, quote: "b", deck: "a_deck" }, { file: CARDS, quote: "c", deck: "b_deck" }] }] };
  assert.deepEqual(decksOf(two), ["b_deck", "a_deck"], "first cited first, and once");
}

/* ── 2 · the doors ── */
const set = (topic_key, label) => ({ topic_key, label });
/* An assistant's decks that matter here (the shared pool and the clinical one), in an order
   that is not the misses': the doors' order is the misses'. */
const MINE = [set("near_vision", "Near Vision"), set("pinhole", "Pinhole Testing"), set("pupil_dilation", "Pupil Dilation"), set("triage", "Triage Categories"),
  set("ocular_emergencies", "Ocular Emergencies"), set("disorders_uvea_retina", "Uvea & Retina Disorders"), set("glaucoma", "Glaucoma"), set("disorders_lens_cataract", "Lens & Cataract Disorders")];
const name = (id) => byId[id].name;

assert.deepEqual(doors([], offered, MINE), [], "no miss, no door");
assert.deepEqual(doors(["glaucoma"], offered, MINE), [{ key: "glaucoma", label: "Glaucoma", names: [name("glaucoma")] }]);
assert.deepEqual(doors(["dry-amd", "glaucoma", "wet-amd"], offered, MINE), [
  { key: "disorders_uvea_retina", label: "Uvea & Retina Disorders", names: [name("dry-amd"), name("wet-amd")] },
  { key: "glaucoma", label: "Glaucoma", names: [name("glaucoma")] },
], "one door a deck, in the order missed, each with the misses it is for");
assert.deepEqual(doors(["retinal-detachment", "dry-amd"], offered, MINE), [
  { key: "ocular_emergencies", label: "Ocular Emergencies", names: [name("retinal-detachment")] },
  { key: "disorders_uvea_retina", label: "Uvea & Retina Disorders", names: [name("retinal-detachment"), name("dry-amd")] },
], "a condition with cards in two decks is under both");
assert.deepEqual(doors(["glaucoma", "glaucoma", "no-such"], offered, MINE), doors(["glaucoma"], offered, MINE), "a repeat and an unknown id add nothing");
assert.deepEqual(doors(["advanced-glaucoma"], offered, MINE), [], "a deck that is not mine is no door");
assert.deepEqual(doors(["advanced-glaucoma", "glaucoma"], offered, MINE).map((d) => d.key), ["glaucoma"]);
assert.deepEqual(doors(["glaucoma", "dry-amd"], offered, []), [], "with no decks read there are no doors");
assert.deepEqual(doors(["myopia"], offered, [set("near_vision", "Near Vision")]), [{ key: "near_vision", label: "Near Vision", names: [name("myopia")] }], "one of a condition's two decks is enough");
/* Every miss a round can have, alone and all together, against every subset rule above. */
for (const c of offered) {
  const got = doors([c.id], offered, MINE);
  assert.deepEqual(got.map((d) => d.key), decksOf(c).filter((k) => MINE.some((s) => s.topic_key === k)), `${c.id}: its own decks that are mine`);
  for (const d of got) assert.equal(d.label, MINE.find((s) => s.topic_key === d.key).label, "the label is the deck's own");
}
{
  const all = doors(offered.map((c) => c.id), offered, MINE);
  assert.equal(new Set(all.map((d) => d.key)).size, all.length, "a deck is one door");
  for (const d of all) assert.ok(d.names.length > 0 && new Set(d.names).size === d.names.length, "and names each miss once");
}

/* ── 3 · the misses with no door ── */
assert.deepEqual(without(["glaucoma", "dry-amd"], offered, MINE), []);
assert.deepEqual(without(["glaucoma", "advanced-glaucoma"], offered, MINE), [name("advanced-glaucoma")]);
assert.deepEqual(without(["advanced-glaucoma", "advanced-glaucoma", "no-such"], offered, MINE), [name("advanced-glaucoma")], "once, and only a condition");
assert.deepEqual(without(["glaucoma", "dry-amd"], offered, []), [name("glaucoma"), name("dry-amd")], "with no decks read, every miss is without");
assert.deepEqual(without(["myopia"], offered, [set("near_vision", "Near Vision")]), [], "one of a condition's two decks is a door: it is not without");
for (const c of offered) {
  assert.equal(without([c.id], offered, MINE).length === 0, doors([c.id], offered, MINE).length > 0, `${c.id}: a door or without, never both and never neither`);
}

/* ── 4 · the address is the stage's ── */
assert.equal(hrefOf("glaucoma"), "/flashcards?topic=glaucoma");
assert.equal(new URL(hrefOf("a b&c"), "http://x").searchParams.get("topic"), "a b&c", "a key is carried whole");
/* The stage reads `topic` and nothing else for it, and a deck asked for is tonight's. */
const stage = readFileSync(path.join(SRC, "flashcards/FlashcardsScreen.tsx"), "utf8");
assert.ok(stage.includes('tonightsDeck(sets ?? [], weakTopics ?? [], query.get("topic"), forecast?.slipped)'), "the stage hands ?topic= to tonightsDeck");
for (const d of doors(offered.map((c) => c.id), offered, MINE)) {
  const asked = new URL(hrefOf(d.key), "http://x").searchParams.get("topic");
  const decks = MINE.map((s) => ({ ...s, decks_completed: 5, deck_count: 5 }));
  assert.deepEqual(tonightsDeck(decks, ["triage"], asked, 99), { key: d.key, why: "asked" }, `${d.key}: asked for is tonight's, over a weak spot, a slipping pile and a cleared ladder`);
}

console.log(`PASS: vision cards logic (${offered.length} conditions, ${new Set(Object.values(DECKS).flat()).size} decks)`);
