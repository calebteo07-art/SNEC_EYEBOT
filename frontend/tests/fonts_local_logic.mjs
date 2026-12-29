/* Every typeface is a file in this repo, so a build fetches none.
 *
 * next/font/google downloads its files while `next build` runs, so the build could fail for a
 * reason no commit caused. It did, on several days in December 2026: the last time, Google
 * answered CI for one family with something Turbopack could not read, twice in a row.
 *
 * What this holds:
 *   - nothing under src/ or scripts/, nor next.config.ts, imports next/font/google or names a
 *     Google Fonts host;
 *   - every face layout.tsx declares is a .woff2 in src/fonts with its licence beside it, and
 *     its variable is on <html>;
 *   - the three families that came from Google keep the weights declared there, one rule per
 *     weight, so a weight outside the list draws as it always did.
 *
 * Run: node frontend/tests/fonts_local_logic.mjs */
import assert from "node:assert";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const FE = path.resolve(import.meta.dirname, "..");
const LAYOUT = path.join(FE, "src/app/layout.tsx");
const FONTS = path.join(FE, "src/fonts");
const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = path.join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
/* A `//` after a colon or a quote is a URL or a string, not a comment. */
const read = (f) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

/* 1. Nothing fetches a font. */
for (const f of [...walk(path.join(FE, "src")), ...walk(path.join(FE, "scripts")), path.join(FE, "next.config.ts")]) {
  if (!/\.(tsx?|m?js|css)$/.test(f)) continue;
  const text = read(f);
  const name = path.relative(FE, f);
  assert.ok(!text.includes("next/font/google"), `${name} uses next/font/google: the build would fetch from Google again`);
  assert.ok(!/fonts\.(googleapis|gstatic)\.com/.test(text), `${name} names a Google Fonts host`);
}

/* 2. Every declared face is here, with its licence. */
const layout = read(LAYOUT);
const faces = [...layout.matchAll(/const\s+(\w+)\s*=\s*localFont\(\{([\s\S]*?)\n\}\);/g)].map(([, name, body]) => ({
  name,
  files: [...new Set([...body.matchAll(/["'](\.\.\/fonts\/[^"']+)["']/g)].map((m) => m[1]))],
  weights: [...body.matchAll(/weight:\s*["']([\d ]+)["']/g)].map((m) => m[1]),
  variable: body.match(/variable:\s*["'](--[\w-]+)["']/)?.[1],
}));
assert.strictEqual(faces.length, layout.match(/localFont\(/g)?.length, "this check no longer reads every localFont() call in layout.tsx");
const html = layout.match(/<html\b[^>]*?className=\{`([^`]*)`\}/)?.[1] ?? "";
const licences = readdirSync(FONTS).filter((f) => f.endsWith(".OFL.txt"));
for (const face of faces) {
  assert.ok(face.files.length > 0, `${face.name} names no file`);
  assert.ok(face.variable && html.includes("${" + face.name + ".variable}"), `${face.name}.variable is not on <html>`);
  for (const p of face.files) {
    const file = path.resolve(path.dirname(LAYOUT), p);
    assert.ok(path.dirname(file) === FONTS && existsSync(file), `${face.name}: ${p} is not a file in src/fonts`);
    assert.strictEqual(readFileSync(file).subarray(0, 4).toString("latin1"), "wOF2", `${face.name}: ${p} is not a WOFF2 file`);
    /* A file's family is its name up to `latin` or `wght`; its licence's copyright names it. */
    const words = path.basename(file).split(/-(?:latin|wght)/)[0].split("-");
    assert.ok(licences.some((l) => {
      const owner = readFileSync(path.join(FONTS, l), "utf8");
      return owner.includes("SIL Open Font License") && words.every((w) => owner.split("\n")[0].toLowerCase().includes(w));
    }), `${face.name}: ${p} has no licence beside it`);
  }
}

/* 3. The weights Google declared for the three older families. */
for (const [variable, weights] of Object.entries({
  "--font-sans-src": ["100 900"], "--font-mono-src": ["400", "500"], "--font-outfit": ["300", "400", "500", "600"],
})) {
  assert.deepStrictEqual(faces.find((f) => f.variable === variable)?.weights, weights, `${variable} must keep the weights ${weights.join(", ")}`);
}

console.log(`fonts_local_logic: all assertions passed (${faces.length} faces)`);
