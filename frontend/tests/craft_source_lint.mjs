/* Source lint for the Crafted toy layer (mega prompt section 7; docs/design-locks.md).
   Run: node --experimental-strip-types frontend/tests/craft_source_lint.mjs

   Every file under CRAFT_SOURCES is held to the polish rules a browser can't see in one
   page load: no raw colour outside the token file (rule 4), no 100vh/h-screen (15), no
   100vw (12), no outline removal without a :focus-visible ring (11), no !important or raw
   z-index (10), keyframes that animate only transform/opacity (3), inline styles that set
   only custom properties (10), and the token budgets (1). A screen's files join
   CRAFT_SOURCES (tests/_craft_sources.mjs) the day it migrates. The checker functions are tested on bad samples first,
   so a regex that stops matching fails here instead of passing everything. */
import assert from "node:assert";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { CRAFT_SOURCES } from "./_craft_sources.mjs";

const FE = path.resolve(import.meta.dirname, "..");
const TOKENS = "src/styles/tokens.crafted.css";
const strip = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

export const RULES = [
  ["raw colour literal (use a --ct- token)", (s) => /#[0-9a-f]{3,8}\b(?![\w-])/i.test(s.replace(/["'`]#[\w-]+["'`]/g, "")) || /\b(rgba?|hsla?|oklch|oklab|lab|lch)\(\s*[\d.]/i.test(s)],
  ["100vh / h-screen (use svh or dvh)", (s) => /\b100vh\b|\bh-screen\b|\bmin-h-screen\b/.test(s)],
  ["100vw (sideways scroll)", (s) => /\b100vw\b/.test(s)],
  ["outline removed without a :focus-visible ring", (s) => /outline\s*:\s*(none|0)\b/.test(s) && !/:focus-visible/.test(s)],
  ["!important", (s) => /!important/.test(s)],
  ["raw z-index (use --ct-z-*)", (s) => /z-index\s*:\s*-?\d/.test(s) || /zIndex\s*:\s*-?\d/.test(s)],
  ["transition: all", (s) => /transition(-property)?\s*:\s*all\b/.test(s)],
  ["keyframes animate a non-compositor property", (s) => [...s.matchAll(/@keyframes[^{]+\{([\s\S]*?\})\s*\}/g)]
    .some(([, body]) => [...body.matchAll(/([a-z-]+)\s*:/g)].some(([, p]) => !["transform", "opacity", "translate", "scale", "rotate"].includes(p)))],
  ["inline style sets a visual value (only --custom properties allowed)", (s) => [...s.matchAll(/style=\{\{([^}]*)\}\}/g)]
    .some(([, body]) => body.split(",").some((pair) => pair.trim() && !/^\s*["']--[\w-]+["']\s*:/.test(pair)))],
  ["font-size or font-family literal (use --ct-size-* / --ct-font-*)", (s) => /font-size\s*:\s*\d/.test(s) || /font-family\s*:(?!\s*var\()/.test(s) || /\bfont\s*:[^;]*\d+px\s*\/[^;]*;/.test(s)],
];

/* Mutation guard: each rule must catch its own bad sample and pass a clean one. */
const BAD = [
  ".a { color: #0177c5; }", ".a { height: 100vh; }", ".a { width: 100vw; }", ".a { outline: none; }",
  ".a { color: red !important; }", ".a { z-index: 999; }", ".a { transition: all .2s; }",
  "@keyframes k { 0% { box-shadow: 0 0 0 red; } 100% { opacity: 1; } }",
  '<div style={{ color: "red" }} />', ".a { font-size: 13px; }",
];
RULES.forEach(([name, test], i) => {
  assert.ok(test(BAD[i]), `rule "${name}" no longer catches: ${BAD[i]}`);
  assert.ok(!test(".a { color: var(--ct-accent); transform: scaleX(var(--ct-fill)); }"), `rule "${name}" flags clean CSS`);
});
assert.ok(!RULES[0][1]('<a href="#sp-colour" />'), "an in-page anchor is not a colour");
assert.ok(!RULES[8][1]('<div style={{ "--ct-fill": f } as CSSProperties} />'), "a custom property is allowed inline");

const files = CRAFT_SOURCES.flatMap(function walk(rel) {
  const abs = path.join(FE, rel);
  if (statSync(abs).isFile()) return [rel];
  return readdirSync(abs).flatMap((f) => walk(path.join(rel, f)));
}).filter((f) => /\.(css|tsx?|mjs)$/.test(f));
assert.ok(files.length >= 15, `expected the craft layer, found ${files.length} files`);

const problems = [];
for (const rel of files) {
  const src = strip(readFileSync(path.join(FE, rel), "utf8"));
  for (const [name, test] of RULES) if (test(src)) problems.push(`${rel}: ${name}`);
}
assert.deepStrictEqual(problems, [], `craft source lint:\n  ${problems.join("\n  ")}`);

/* Token budgets (rule 1 and the lock): 8 spacing steps, 8 sizes, 3 widths, 8 layers. */
const tokens = readFileSync(path.join(FE, TOKENS), "utf8");
const count = (prefix) => new Set([...tokens.matchAll(new RegExp(`(${prefix}[\\w-]+)\\s*:`, "g"))].map((m) => m[1])).size;
assert.strictEqual(count("--ct-space-"), 8, "spacing scale has 8 steps");
assert.strictEqual(count("--ct-size-"), 8, "type scale has 8 sizes");
assert.strictEqual(count("--ct-max-"), 3, "3 content max-widths");
assert.strictEqual(count("--ct-z-"), 8, "8 named layers");
/* Every colour in the token file is a hex the comment-documented OKLCH produced, or a token. */
const colourDecls = [...strip(tokens).matchAll(/--ct-(?:brand|ink|paper|white|success|warning|danger|lumen)[\w-]*\s*:\s*([^;]+);/g)].map((m) => m[1].trim());
assert.ok(colourDecls.length >= 50 && colourDecls.every((v) => /^#[0-9a-f]{6}$/i.test(v) || /^var\(--ct-/.test(v)), "colour tokens are hex or token references");

console.log(`PASS: craft source lint (${files.length} files, ${RULES.length} rules) and token budgets`);
