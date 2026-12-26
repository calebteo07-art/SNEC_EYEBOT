/* Eyecon Studio's state model (docs/design-locks.md, Eyecon Studio, "Player Select"): the groups,
   the pick, the swap line, the roll's exclusions, saving, and every accessible name.
   node --experimental-strip-types frontend/tests/studio_model_logic.mjs */
import assert from "node:assert/strict";
import { register } from "node:module";
register("data:text/javascript," + encodeURIComponent(`
  export async function resolve(spec, ctx, next) {
    if ((spec.startsWith("./")||spec.startsWith("../")) && !/\\.(ts|tsx|js|mjs|cjs|json)$/.test(spec)) {
      try { return await next(spec + ".ts", ctx); } catch { return next(spec, ctx); }
    }
    return next(spec, ctx);
  }`), import.meta.url);
const M = await import("../src/components/studio/studioModel.ts");
const { PORTRAIT_TILES } = await import("../src/aurora/avatar/axes.generated.ts");
const { NAMES, LINES, SAY } = await import("../src/components/studio/studioLines.ts");

const run = (s, ...actions) => actions.reduce(M.studioReducer, s);
const first = () => M.initStudio({ edit: false, portrait: null });
const editing = (portrait = "outfit/labcoat") => M.initStudio({ edit: true, portrait });

/* ── The groups hold exactly the tile library: 19 + 23 + 15 + 26 = 83 ── */
const library = Object.entries(PORTRAIT_TILES).flatMap(([c, ids]) => ids.map((id) => `${c}/${id}`)).sort();
assert.deepEqual([...M.ALL_LOOKS].sort(), library, "the four groups are the 83 tiles, each once");
assert.equal(new Set(M.ALL_LOOKS).size, M.ALL_LOOKS.length, "no look sits in two groups");
assert.deepEqual(M.GROUPS.map((g) => [g.key, g.refs.length]), [["outfits", 19], ["hats", 23], ["extras", 15], ["faces", 26]]);
assert.deepEqual(M.GROUPS.find((g) => g.key === "faces").subs.map((s) => [s.key, s.refs.length]), [["eyes", 14], ["mouths", 12]]);
for (const ref of M.ALL_LOOKS) {
  const f = M.frameOf(ref);
  assert.ok(f.length === 3 && f.every(Number.isFinite), `${ref} has a frame`);
}
assert.equal(M.groupOf("topper/crown").key, "hats");
assert.equal(M.groupOf("lashes/butterfly").key, "faces");
assert.equal(M.groupOf("nope/nothing"), undefined);
assert.ok(M.isTile("outfit/labcoat") && !M.isTile("outfit/nothing") && !M.isTile(null) && !M.isTile("../etc"));
assert.ok(M.isTile(M.STARTER), "the starter is a real tile");

/* ── First login: the starter on the stage, nothing to save ── */
let s = first();
assert.equal(s.tab, "outfits");
assert.equal(s.line, SAY.OPEN_WELCOME);
assert.equal(M.canSave(s), false);
assert.equal(M.shownRef(s), M.STARTER);
assert.equal(M.stageState(s), "none");
assert.equal(M.bannerName(s), "Your Eyecon");
assert.equal(M.checkedRef(s), null);
assert.equal(M.goLabel(s), "That's the one");

/* The gold key with nothing to save says why, and never saves. */
s = run(s, { type: "needpick" });
assert.ok(s.needpick && s.line === SAY.NEED_PICK && M.goLabel(s) === "Pick a look first");
assert.equal(run(s, { type: "save" }).saving, false, "no save without a pick");
s = run(s, { type: "needpickEnd" });
assert.equal(s.needpick, false);

/* A pick: the look's own line, never the swap line on a first login's first pick. */
s = run(first(), { type: "pick", ref: "outfit/dinoOnesie" });
assert.equal(s.pick, "outfit/dinoOnesie");
assert.equal(s.line, LINES["outfit/dinoOnesie"]);
assert.ok(M.canSave(s));
assert.equal(M.stageState(s), "try");
assert.equal(M.bannerName(s), "Dino onesie");
assert.equal(M.checkedRef(s), "outfit/dinoOnesie");

/* Keeping the starter is not a pick: tapping the starter itself is. */
assert.ok(M.canSave(run(first(), { type: "pick", ref: M.STARTER })), "tapping the starter counts as a pick");

/* ── The swap line: once per visit, on the first pick in a group other than the look before it ── */
s = run(first(), { type: "pick", ref: "outfit/astronaut" }, { type: "pick", ref: "topper/crown" });
assert.equal(s.line, SAY.SWAP.replace("{old}", "astronaut"), "first cross-group pick says goodbye");
s = run(s, { type: "pick", ref: "accessory/bobaTea" });
assert.equal(s.line, LINES["accessory/bobaTea"], "only once per visit");
s = run(first(), { type: "pick", ref: "outfit/astronaut" }, { type: "pick", ref: "outfit/cape" });
assert.equal(s.line, LINES["outfit/cape"], "same group: no goodbye");
s = run(editing(), { type: "pick", ref: "topper/crown" });
assert.equal(s.line, SAY.SWAP.replace("{old}", "lab coat"), "editing: the worn look counts");
s = run(editing(null), { type: "pick", ref: "topper/crown" });
assert.equal(s.line, LINES["topper/crown"], "a composite never counts");

/* ── Editing ── */
s = editing();
assert.equal(s.worn, "outfit/labcoat");
assert.equal(s.tab, "outfits", "opens on the worn look's group");
assert.equal(s.line, SAY.OPEN_EDIT);
assert.equal(M.stageState(s), "wear");
assert.equal(M.bannerName(s), "Lab coat");
assert.equal(M.checkedRef(s), "outfit/labcoat");
assert.equal(M.canSave(s), false);
assert.equal(M.canSave(run(s, { type: "pick", ref: "outfit/labcoat" })), false, "pick = worn: nothing to save");
assert.equal(editing("topper/halo").tab, "hats");
const comp = editing(null);
assert.ok(comp.composite && comp.worn === null, "a worn look that isn't a tile is a composite");
assert.equal(M.shownRef(comp), null, "the stage draws the composite, not a tile");
assert.equal(M.bannerName(comp), "Your current look");
assert.equal(M.stageState(comp), "wear");
assert.ok(editing("outfit/../../x").composite, "an unknown portrait fails closed to the composite");

/* ── Accessible names ── */
const hats = M.GROUPS.find((g) => g.key === "hats");
const outfits = M.GROUPS.find((g) => g.key === "outfits");
s = run(editing(), { type: "pick", ref: "topper/crown" });
assert.equal(M.tabLabel(hats, s), "Hats 23 looks, trying on Crown");
assert.equal(M.tabLabel(outfits, s), "Outfits 19 looks, wearing Lab coat");
assert.equal(M.slotLabel("topper/crown", s), "Crown, trying on");
assert.equal(M.slotLabel("outfit/labcoat", s), "Lab coat, wearing now");
assert.equal(M.slotLabel("outfit/cape", s), "Cape");
assert.equal(M.randomLabel(hats), "Random hat");
assert.equal(M.heroAlt(s), "Your Eyecon: Crown");
assert.equal(M.heroAlt(first()), "Your Eyecon: Soft smile");
assert.equal(M.heroAlt(comp), "Your Eyecon: your current look");
assert.equal(M.goHint(first()), "Wear this look and continue");
assert.equal(M.goHint(editing()), "Wear this look");

/* ── The roll ── */
const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
s = run(editing(), { type: "pick", ref: "topper/crown" });
const pool = M.ALL_LOOKS;
for (let k = 0; k < 400; k++) {
  const t = M.pickRoll(pool, { ...s, recent: ["accessory/bobaTea", "mouth/grin", "eyeShape/heart"] });
  assert.ok(!["topper/crown", "outfit/labcoat", "accessory/bobaTea", "mouth/grin", "eyeShape/heart"].includes(t),
    "never the pick, the worn look or the last three rolled");
}
assert.equal(M.pickRoll(["a/x", "b/y"], { ...first(), pick: "a/x" }, seq(0)), "b/y");
const g = M.GROUPS.find((x) => x.key === "extras");
for (let k = 0; k < 100; k++) assert.equal(M.groupOf(M.pickRoll(g.refs, first())).key, "extras", "a Random slot rolls in its group");
/* A tiny pool where everything is excluded still lands somewhere other than what's on stage. */
assert.equal(M.pickRoll(["a/x", "b/y"], { ...first(), pick: "a/x", worn: "b/y" }, seq(0)), "b/y");

s = run(first(), { type: "rollStart", target: "outfit/bananaSuit", scope: "all" });
assert.ok(s.roll && s.roll.hop === "?" && s.tab === "outfits");
assert.equal(M.stageState(s), "roll");
assert.equal(M.bannerName(s), "???");
assert.deepEqual(s.recent, ["outfit/bananaSuit"]);
assert.equal(run(s, { type: "pick", ref: "outfit/cape" }).pick, null, "no picks mid-roll");
assert.equal(run(s, { type: "tab", key: "hats" }).tab, "outfits", "no tab switch mid-roll");
assert.equal(M.canSave(s), false, "the gold key keeps its prior state until the roll lands");
s = run(s, { type: "rollHop", hop: "outfit/dinoOnesie" }, { type: "rollHop", hop: "outfit/astronaut" });
assert.deepEqual(s.roll.trail, ["outfit/dinoOnesie", "?"]);
s = run(s, { type: "rollEnd" });
assert.equal(s.roll, null);
assert.equal(s.pick, "outfit/bananaSuit");
assert.equal(M.rollAnnouncement(s), `Surprise! Trying on Banana suit, in Outfits. ${LINES["outfit/bananaSuit"]}`);
s = run(first(), { type: "rollStart", target: "a/b", scope: "all" }, { type: "rollStart", target: "c/d", scope: "all" });
assert.equal(s.roll.target, "a/b", "one roll at a time");
s = run(first(), ...["outfit/cape", "topper/crown", "mouth/grin", "eyeShape/heart"].flatMap((t) => [{ type: "rollStart", target: t, scope: "all" }, { type: "rollEnd" }]));
assert.deepEqual(s.recent, ["eyeShape/heart", "mouth/grin", "topper/crown"], "remembers the last three");
/* The hops walk through the group and land on the target; they slow down, never faster than 10 a second. */
const path = Array.from({ length: M.ROLL_HOPS }, (_, i) => M.hopAt("outfit/bananaSuit", i + 1));
assert.equal(path.at(-1), "outfit/bananaSuit");
assert.ok(path.every((r) => outfits.refs.includes(r)));
for (let i = 1; i <= M.ROLL_HOPS; i++) {
  assert.ok(M.hopDelay(i) >= 100, "≤ 10 hops a second");
  if (i > 1) assert.ok(M.hopDelay(i) >= M.hopDelay(i - 1), "the cursor slows");
}

/* ── Saving ── */
s = run(first(), { type: "pick", ref: "outfit/dinoOnesie" }, { type: "save" });
assert.ok(s.saving && M.goLabel(s) === "Saving…");
assert.equal(run(s, { type: "pick", ref: "outfit/cape" }).pick, "outfit/dinoOnesie", "the roster is inert while saving");
assert.equal(run(s, { type: "rollStart", target: "outfit/cape", scope: "all" }).roll, null, "no roll while saving");
assert.equal(run(s, { type: "save" }), s, "a double tap doesn't save twice");
const failed = run(s, { type: "saveFailed" });
assert.ok(failed.error && !failed.saving && failed.line === SAY.ERROR && M.goLabel(failed) === "Try again");
assert.ok(M.canSave(failed), "the gold key retries");
assert.equal(run(failed, { type: "pick", ref: "outfit/cape" }).error, false, "a new pick clears the error");
const saved = run(s, { type: "saved" });
assert.ok(saved.saved && !saved.saving && saved.worn === "outfit/dinoOnesie" && saved.line === SAY.SAVED);
assert.equal(M.goLabel(saved), "Locked in");
assert.equal(M.stageState(saved), "wear");
assert.equal(run(saved, { type: "pick", ref: "outfit/cape" }).pick, "outfit/dinoOnesie", "nothing changes after the save");

/* Every look has words, and the names the model hands out are the lines file's. */
for (const ref of M.ALL_LOOKS) assert.ok(NAMES[ref] && LINES[ref], `${ref} has a name and a line`);
console.log("studio_model_logic: all assertions passed");
