/* Every typeface is a file in this repo, and no route preloads one.
 *
 * Until 2026-12-22 app/layout.tsx took seven families from next/font/google. That call
 * fetches the files from Google while `next build` runs, so a build could fail for a
 * reason no commit caused: CI went red on it on 2026-12-21 and twice on 2026-12-22, every
 * error a font fetch. It also preloaded eight files on every route (268.8 kB, measured in
 * the browser that day), and a game screen at rest draws no glyph in any of them. Two of
 * the seven (the italic serif and the arcade face) had no reader left at all.
 *
 * What this holds:
 *   - nothing under src/ or scripts/, nor next.config.ts, imports next/font/google;
 *   - every face layout.tsx declares is a .woff2 that exists in src/fonts, with its
 *     licence beside it, and every file in src/fonts belongs to a declared face;
 *   - the five faces from before the redesign keep the weights Google declared for them,
 *     one rule per weight, so a weight outside the list resolves as it always did;
 *   - every face says `preload: false`. The five old ones are drawn by the sign-in, the
 *     change-password card (over any screen) and the studio; the offline banner, the
 *     tour and the command palette take the face of the screen they are over
 *     (tests/outside_faces_assert.mjs); the redesign's three are not on the sign-in. No
 *     face is on every page, so none is fetched ahead;
 *   - every variable a face defines is on <html> and is read by some stylesheet, and no
 *     stylesheet reads a `--…-src` variable no face defines. The second half is the trap
 *     tests/font_fallback_assert.mjs describes: a var() nothing defines voids the whole
 *     font-family, and the text falls to the browser's serif.
 *
 * It reads the source, so it is a floor: a face is "read" if any stylesheet names its
 * variable, whether or not an element ends up drawn in it.
 *
 * Run: node frontend/tests/fonts_local_logic.mjs */
import assert from "node:assert";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const FE = path.resolve(import.meta.dirname, "..");
const SRC = path.join(FE, "src");
const FONTS = path.join(SRC, "fonts");
const LAYOUT = path.join(SRC, "app/layout.tsx");

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = path.join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const rel = (p) => path.relative(FE, p).replaceAll("\\", "/");
/* A `//` after a colon or a quote is a URL or a string, not a comment. */
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

const files = walk(SRC);
const isCode = (f) => /\.(ts|tsx|mjs|js)$/.test(f);
const code = [...files.filter(isCode), ...walk(path.join(FE, "scripts")).filter(isCode), path.join(FE, "next.config.ts")];
const sheets = files.filter((f) => f.endsWith(".css"));

/* 1. Nothing fetches a font at build time. */
for (const f of code) {
  const text = stripComments(readFileSync(f, "utf8"));
  assert.ok(!/["'`]next\/font\/google["'`]/.test(text),
    `${rel(f)} imports next/font/google: the build would fetch from Google again`);
  assert.ok(!/fonts\.(googleapis|gstatic)\.com/.test(text),
    `${rel(f)} names a Google Fonts host`);
}
for (const f of sheets) {
  const text = stripComments(readFileSync(f, "utf8"));
  assert.ok(!/fonts\.(googleapis|gstatic)\.com/.test(text), `${rel(f)} names a Google Fonts host`);
  assert.ok(!/@import\s+(url\(\s*)?["']?https?:/.test(text), `${rel(f)} imports a stylesheet from another host`);
}

/* 2. The faces layout.tsx declares. */
const layout = stripComments(readFileSync(LAYOUT, "utf8"));
assert.ok(/import\s+localFont\s+from\s+["']next\/font\/local["']/.test(layout), "layout.tsx imports next/font/local");
const faces = [...layout.matchAll(/const\s+(\w+)\s*=\s*localFont\(\{([\s\S]*?)\n\}\);/g)].map((m) => {
  const body = m[2];
  const paths = [...body.matchAll(/["'](\.\.\/fonts\/[^"']+)["']/g)].map((p) => p[1]);
  const weights = [...body.matchAll(/weight:\s*["']([\d ]+)["']/g)].map((w) => w[1]);
  return { name: m[1], body, paths, weights, variable: body.match(/variable:\s*["'](--[\w-]+)["']/)?.[1] };
});
const calls = (layout.match(/localFont\(/g) ?? []).length;
assert.strictEqual(faces.length, calls, `read ${faces.length} of ${calls} localFont() calls: this test's pattern has gone stale`);
assert.ok(faces.length >= 3, "layout.tsx declares the three Crafted toy faces at least");

/* The weights next/font/google declared for the five old faces, read from the build of
   2026-12-22: Inter as one range, the others one rule per weight on the same file. A
   range where the list was discrete would change what a weight between or beyond them
   draws (700 on a face that stops at 600 is the 600 cut, emboldened). */
const GOOGLE_WEIGHTS = {
  "--font-sans-src": ["100 900"],
  "--font-mono-src": ["400", "500"],
  "--font-outfit": ["300", "400", "500", "600"],
  "--font-bricolage-src": ["500", "600", "700", "800"],
  "--font-manrope-src": ["400", "500", "600", "700"],
};
for (const [variable, weights] of Object.entries(GOOGLE_WEIGHTS)) {
  const face = faces.find((f) => f.variable === variable);
  assert.ok(face, `no face defines ${variable}`);
  assert.deepStrictEqual(face.weights, weights, `${face.name} declares weights ${face.weights.join(", ")}; Google declared ${weights.join(", ")}`);
  assert.strictEqual(new Set(face.paths).size, 1, `${face.name} draws its weights from more than one file`);
}

const used = new Set();
for (const face of faces) {
  assert.ok(face.paths.length > 0, `${face.name} names no file`);
  for (const p of face.paths) {
    const file = path.resolve(path.dirname(LAYOUT), p);
    assert.strictEqual(path.dirname(file), FONTS, `${face.name}: ${p} is outside src/fonts`);
    assert.ok(existsSync(file), `${face.name}: ${p} does not exist`);
    assert.strictEqual(readFileSync(file).subarray(0, 4).toString("latin1"), "wOF2", `${face.name}: ${p} is not a WOFF2 file`);
    used.add(path.basename(file));
  }
  assert.ok(face.variable, `${face.name} defines no CSS variable`);
  assert.ok(/preload:\s*false\b/.test(face.body),
    `${face.name} is preloaded: every route would fetch it before it draws anything`);
  assert.ok(/display:\s*["']swap["']/.test(face.body), `${face.name} must swap: text shows in the fallback while the file loads`);
}

/* 3. Every font file has a face and a licence, and nothing else is in the folder. */
/* A file's family is its name up to `latin` or `wght` (atkinson-mono-wght.woff2 is
   "atkinson mono"). Its licence is the one *.OFL.txt whose name holds every one of those
   words, and whose copyright line names them too. */
const onDisk = readdirSync(FONTS);
const licences = onDisk.filter((f) => f.endsWith(".OFL.txt"));
const familyWords = (woff2) => { const w = woff2.replace(/\.woff2$/, "").split("-"); return w.slice(0, w.findIndex((x) => x === "latin" || x === "wght")); };
const licenceOf = (woff2) => {
  const words = familyWords(woff2);
  const fits = licences.filter((l) => { const have = l.replace(/\.OFL\.txt$/, "").split("-"); return words.length > 0 && words.every((x) => have.includes(x)); });
  return fits.length === 1 ? fits[0] : undefined;
};
for (const f of onDisk) {
  if (f.endsWith(".OFL.txt")) {
    assert.ok(readFileSync(path.join(FONTS, f), "utf8").includes("SIL Open Font License"), `${f} is not the OFL text`);
    assert.ok([...used].some((w) => licenceOf(w) === f), `${f} is the licence of no font file a face uses`);
    continue;
  }
  assert.ok(f.endsWith(".woff2"), `src/fonts/${f} is neither a font nor a licence`);
  assert.ok(used.has(f), `src/fonts/${f} belongs to no face in layout.tsx: delete it or declare it`);
  const licence = licenceOf(f);
  assert.ok(licence, `src/fonts/${f} has no licence beside it (a *.OFL.txt whose name holds ${familyWords(f).join(" and ")})`);
  const owner = readFileSync(path.join(FONTS, licence), "utf8").split("\n")[0].toLowerCase();
  for (const word of familyWords(f)) assert.ok(owner.includes(word), `${licence} is not ${f}'s licence: its copyright line does not name "${word}"`);
}

/* 4. Each variable is on <html>, is read, and nothing reads one that is not defined. */
const html = layout.match(/<html\b[^>]*?className=\{`([^`]*)`\}/)?.[1] ?? "";
const css = sheets.map((f) => [f, stripComments(readFileSync(f, "utf8"))]);
const tsx = code.filter((f) => f !== LAYOUT).map((f) => [f, stripComments(readFileSync(f, "utf8"))]);
const variables = new Set();
for (const face of faces) {
  assert.ok(!variables.has(face.variable), `${face.variable} is defined by two faces`);
  variables.add(face.variable);
  assert.ok(html.includes("${" + face.name + ".variable}"), `${face.name}.variable is not on <html>: ${face.variable} would be undefined`);
  const read = new RegExp(`var\\(\\s*${face.variable}\\s*[,)]`);
  assert.ok([...css, ...tsx].some(([, text]) => read.test(text)),
    `${face.variable} (${face.name}) is read by no stylesheet: every visitor's page carries a face nothing draws`);
}
/* Three reads of variables nothing defines are known and left alone here: the Tailwind
   theme in styles/index.css still names the type stack from two redesigns ago, so
   Tailwind's base rule for <html> and for code, kbd and pre is void. No component uses the
   font-sans, font-mono or font-serif utilities and body sets its own face, so nothing is
   drawn in the default serif because of it (font_fallback_assert.mjs looks). Fixing it
   changes what code and kbd inherit, which is a change to look at, not one to slip in with
   the font files. Each stays listed only while index.css still reads it. */
const KNOWN_UNDEFINED = ["--font-dm-sans", "--font-jetbrains", "--font-instrument"];
const indexCss = css.find(([f]) => rel(f) === "src/styles/index.css")[1];
for (const name of KNOWN_UNDEFINED) {
  assert.ok(indexCss.includes(`var(${name})`), `${name} is no longer read by styles/index.css: take it off KNOWN_UNDEFINED`);
}
const defined = new Set(variables);
/* A component can define one too, in an inline style or in a document it writes (the
   exported session is its own page with its own styles). */
for (const [, text] of [...css, ...tsx]) for (const m of text.matchAll(/["'\s;{(](--[\w-]+)["']?\s*:/g)) defined.add(m[1]);
for (const [f, text] of [...css, ...tsx]) {
  for (const m of text.matchAll(/var\(\s*(--[\w-]*font[\w-]*)\s*\)/g)) {
    if (KNOWN_UNDEFINED.includes(m[1]) && rel(f) === "src/styles/index.css") continue;
    assert.ok(defined.has(m[1]), `${rel(f)} reads ${m[1]}, which nothing defines: the declaration is void and the text falls to the default serif`);
  }
  for (const m of text.matchAll(/var\(\s*(--[\w-]+-src|--font-outfit)\s*[,)]/g)) {
    assert.ok(variables.has(m[1]), `${rel(f)} reads ${m[1]}, which no face in layout.tsx defines`);
  }
}

console.log(`fonts_local_logic: all assertions passed (${faces.length} faces, ${used.size} files)`);
