/* Eyecon Studio's words (docs/design-locks.md, Eyecon Studio, AC4): a name and a line for every
   tile, and the rules every line keeps.
   node --experimental-strip-types frontend/tests/studio_lines_logic.mjs */
import assert from "node:assert/strict";
import { register } from "node:module";
register("data:text/javascript," + encodeURIComponent(`
  export async function resolve(spec, ctx, next) {
    if ((spec.startsWith("./")||spec.startsWith("../")) && !/\\.(ts|tsx|js|mjs|cjs|json)$/.test(spec)) {
      try { return await next(spec + ".ts", ctx); } catch { return next(spec, ctx); }
    }
    return next(spec, ctx);
  }`), import.meta.url);
const { NAMES, LINES, ORDER, SAY } = await import("../src/components/studio/studioLines.ts");
const { PORTRAIT_TILES } = await import("../src/aurora/avatar/axes.generated.ts");

const tiles = Object.entries(PORTRAIT_TILES).flatMap(([c, ids]) => ids.map((id) => `${c}/${id}`)).sort();
assert.deepEqual(Object.keys(NAMES).sort(), tiles, "a name for every tile, and none for a tile that doesn't exist");
assert.deepEqual(Object.keys(LINES).sort(), tiles, "a line for every tile");
assert.deepEqual(Object.values(ORDER).flat().sort(), tiles, "the curated order holds every tile once");

const STOP = new Set("a an the and or of to in on at for is it its you your my me i this that with up all one".split(" "));
const words = (t) => t.toLowerCase().replace(/[^a-z' ]/g, " ").split(/\s+/).filter(Boolean).map((w) => w.replace(/'s$/, ""));
const same = (a, b) => a === b || a === b + "s" || a + "s" === b;
const BANNED = /\b(round eye|almond eye|slant|slanted|oriental|chinky|late for class|skip(ping)? (class|study|school))\b/i;

const firstThree = new Map();
const openers = new Map();
for (const ref of tiles) {
  const name = NAMES[ref], line = LINES[ref];
  assert.ok(line.length <= 42, `${ref}: "${line}" is over 42 characters`);
  assert.ok(!BANNED.test(name) && !BANNED.test(line), `${ref}: a banned term`);
  const nameWords = words(name).filter((w) => !STOP.has(w));
  const lineWords = words(line);
  for (const w of nameWords) assert.ok(!lineWords.some((x) => same(x, w)), `${ref}: "${line}" echoes "${w}" from its name`);
  const f3 = lineWords.slice(0, 3).join(" ");
  assert.ok(!firstThree.has(f3), `${ref} and ${firstThree.get(f3)} both open "${f3}"`);
  firstThree.set(f3, ref);
  openers.set(lineWords[0], (openers.get(lineWords[0]) ?? 0) + 1);
}
assert.equal(new Set(Object.values(LINES)).size, tiles.length, "no line repeats");
for (const [w, n] of openers) assert.ok(n <= 5, `"${w}" opens ${n} lines (at most five)`);

/* The shared lines exist, fit, and the swap line fits with the longest name. */
for (const [k, v] of Object.entries(SAY)) assert.ok(v && v.length <= 42, `SAY.${k}`);
const longest = Object.values(NAMES).reduce((a, b) => (b.length > a.length ? b : a));
assert.ok(SAY.SWAP.replace("{old}", longest.toLowerCase()).length <= 42, "the swap line fits with the longest name");
console.log("studio_lines_logic: all assertions passed");
