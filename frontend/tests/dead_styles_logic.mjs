/* No stylesheet holds a rule that nothing can match.
 *
 * styles/index.css imports the stylesheets from before the redesign (aurora/aurora.css,
 * styles/eyebot.css and five smaller ones), so every route loads them. Until 2026-12-22
 * most of their rules styled screens that no longer exist (the old dashboard, the old
 * chat, the old flashcards, the dark console, the screen wipe): every student downloaded
 * and parsed them on every visit. What is left styles the sign-in, the change-password
 * card, the command palette, the API failure notice and the staff drill-down helpers.
 * (The studio's rules and its shell's, aurora/studio.css and aurora/rail.css, load on
 * /studio alone now: tests/route_styles_logic.mjs.)
 *
 * This holds every stylesheet under src/ to that, the redesign's own files too (they
 * already passed). A rule is kept only if an element can carry every class its selector
 * names, and an element can carry a class only if the source writes it: the name appears
 * as a whole word on a line of a .ts or .tsx file, between that line's first and last
 * quote mark and outside comments, or it starts with a prefix the source builds a name
 * from (`ct-btn--${tone}`). Nothing else puts a class on an element
 * here: no markup arrives from the server, and no screen sets innerHTML.
 *
 * That reading errs towards keeping, and it is a floor, not a proof. A word in any string
 * counts as written, whether or not the string is a className. Each class is checked on
 * its own, never the combination a selector asks for. `[class*=…]` is not read. A
 * @keyframes name counts as used if any source file has the word. Seven names passed it that way in the old files,
 * plain words the source uses but never as a class. They are listed below, and a rule for
 * one of them fails like any other.
 *
 * A @keyframes block is kept only if some stylesheet or source file names it.
 *
 * Run: node frontend/tests/dead_styles_logic.mjs */
import assert from "node:assert";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const SRC = path.resolve(import.meta.dirname, "../src");
/* Words the source uses that are never a class: `<main id="main">`, a mode named "card",
   a `data-testid="stat-card"`, `class="msg"` inside the exported session document (its own
   page with its own styles), and "app", "sidebar" and "content" in strings and names. */
const NOT_CLASSES = new Set(["app", "sidebar", "main", "content", "msg", "stat-card", "card"]);

/* One class no component writes is kept on purpose: the moving Gemini accent, a primitive
   tests/aurora_assert.mjs builds an element for and holds to a gradient, its animation and
   its reduced-motion freeze. I cut it with the rest, and that harness went red. Whether to
   use it or delete it with its checks is a decision of its own (solo/BACKLOG.md). */
const HELD_BY_A_HARNESS = new Set(["aurora-gemini-accent"]);

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = path.join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const files = walk(SRC);
const stripJs = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
const stripCss = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");
const code = files.filter((f) => /\.tsx?$/.test(f)).map((f) => stripJs(readFileSync(f, "utf8"))).join("\n");
const sheets = new Map(files.filter((f) => f.endsWith(".css")).map((f) => [path.relative(SRC, f).replace(/\\/g, "/"), stripCss(readFileSync(f, "utf8"))]));

/* Only what stands inside a string can become a class. Pairing quotes across JSX text is
   fragile (an apostrophe opens a string that is not one), so this reads each line from its
   first quote mark to its last: everything a string on that line can hold, and a little
   more. A name on a line with no quote at all (an identifier, a JSX tag) is not read. */
const strings = code.split("\n").map((l) => {
  const at = [...l.matchAll(/["'`]/g)].map((m) => m.index);
  return at.length ? l.slice(at[0], at[at.length - 1] + 1) : "";
}).join("\n");
const words = new Set(strings.match(/[A-Za-z_][\w-]*/g));
/* `name-${…}` and "name-" + … : the start of a name the source finishes at run time. Not
   every such name is a class (an id, a test id), and I do not tell them apart: a line
   filter for "className" missed the arrays that build one (`cls.push`, a variant table).
   So a dead rule under a prefix some id also uses can pass here. `--name-${…}`, a custom
   property, is left out. */
const prefixes = [...new Set([...code.matchAll(/(?<![\w-])([A-Za-z_][\w-]*-)(?:\$\{|["'`]\s*\+)/g)].map((m) => m[1]))];
const written = (cls) => HELD_BY_A_HARNESS.has(cls) || !NOT_CLASSES.has(cls) && (words.has(cls) || prefixes.some((p) => cls.startsWith(p)));
assert.ok(words.size > 2000, `read ${words.size} words from the source's strings, expected thousands`);
assert.ok(written("aurora-rail") && written("login-card"), "the source writes the classes the shell and the sign-in are known to use");
assert.ok(!written("aurora-no-such-class"), "a class the source never writes is not counted as written");

/** Every selector of a stylesheet, with the @keyframes it defines. Keyframe steps are not
 *  selectors. A prelude is whatever stands between the last `{`, `}` or `;` and a `{`. */
function read(css) {
  const selectors = [], keyframes = [];
  let stack = [], start = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === ";") { start = i + 1; continue; }
    if (c === "}") { stack.pop(); start = i + 1; continue; }
    if (c !== "{") continue;
    const prelude = css.slice(start, i).trim();
    start = i + 1;
    const inKeyframes = stack.some((s) => /^@(-webkit-)?keyframes\b/.test(s));
    stack.push(prelude);
    if (prelude.startsWith("@")) {
      const k = prelude.match(/^@(?:-webkit-)?keyframes\s+([\w-]+)/);
      if (k) keyframes.push(k[1]);
    } else if (!inKeyframes) selectors.push(...prelude.split(",").map((s) => s.trim()).filter(Boolean));
  }
  assert.strictEqual(stack.length, 0, "the stylesheet's braces balance");
  return { selectors, keyframes };
}
const classesOf = (selector) => [...selector.replace(/\[[^\]]*\]/g, "").matchAll(/\.([A-Za-z_][\w-]*)/g)].map((m) => m[1]);

let named = 0;
assert.ok(sheets.size >= 20, `found ${sheets.size} stylesheets under src, expected at least 20`);
for (const file of ["aurora/aurora.css", "styles/eyebot.css", "styles/game.css"]) assert.ok(sheets.has(file), `${file} exists`);
let checked = 0;
for (const [file, css] of sheets) {
  const { selectors, keyframes } = read(css);

  const dead = new Map();
  for (const sel of selectors) for (const cls of classesOf(sel)) {
    named += 1;
    if (!written(cls)) dead.set(cls, sel);
  }
  assert.strictEqual(dead.size, 0,
    `${file} styles ${dead.size} class(es) no element can carry: ${[...dead.keys()].slice(0, 12).join(", ")}${dead.size > 12 ? ", …" : ""}. ` +
    "Delete the rule, or if the class is new, write it in the component first.");

  for (const name of keyframes) {
    const used = new RegExp(`(^|[^\\w-])${name}($|[^\\w-])`);
    const elsewhere = [...sheets].some(([f, text]) => (f === file
      ? used.test(text.replace(new RegExp(`@(-webkit-)?keyframes\\s+${name}\\b`, "g"), ""))
      : used.test(text)));
    assert.ok(elsewhere || used.test(code), `${file}: @keyframes ${name} is named by no stylesheet and no source file`);
  }
  checked += selectors.length;
}
assert.ok(named > 2000, `checked ${named} class names, expected more than 2,000`);
console.log(`PASS: ${sheets.size} stylesheets, ${checked} selectors: every class is written by the source and every @keyframes is used`);

/* The words in NOT_CLASSES must stay coincidences. If a component starts using one as a
   class, this says so, and the name comes off the list before a rule for it can land. */
for (const cls of NOT_CLASSES) {
  const asClass = new RegExp(`className=(?:"|\\{\`|\\{")(?:[^"\`]*\\s)?${cls}(?:\\s[^"\`]*)?["\`]`);
  assert.ok(!asClass.test(code), `"${cls}" is listed as never a class, but a className now writes it`);
}
console.log("PASS: the seven plain words are still not classes");

/* The held class must still be held, and must still be unwritten: otherwise it comes off
   the list. */
const harness = readFileSync(path.resolve(import.meta.dirname, "aurora_assert.mjs"), "utf8");
for (const cls of HELD_BY_A_HARNESS) {
  assert.ok(harness.includes(`"${cls}"`), `aurora_assert.mjs no longer builds a .${cls}: take it off the held list and delete its rule`);
  assert.ok(!words.has(cls), `the source writes .${cls} now: take it off the held list`);
}
console.log("PASS: the one held primitive is still held by its harness, and by nothing else");
