/* A screen's stylesheet loads with its route, and with no other.
 *
 * Until 2026-12-21 styles/index.css imported every screen's file, so every route's HTML
 * named one 583 kB stylesheet: the check-in gate waited on the staff room's rules. Each
 * screen's file is now imported by a route file (its layout, or its page) of the route that draws it. That trades one
 * failure for another: a component drawn on a route whose layouts do not import its
 * stylesheet renders unstyled, and nothing at build time says so.
 *
 * So this reads the source, the way the bundler does. For every page under src/app:
 *   need   = the screens its page and layouts can draw (the .tsx files of a screen's folder
 *            reached through static and dynamic imports), plus the scene painted behind it;
 *   served = the screen stylesheets its layouts and the page itself import (index.css
 *            counts for every route).
 * and the two must be the same set. A stylesheet too few is an unstyled screen; one too
 * many is the weight this change removed.
 *
 * The Monday ceremony is the one screen that is not a route's. It plays over Home and the
 * League, once a week, and only when the server holds a result. Until 2026-12-22 Home
 * loaded the League's stylesheet on every visit for it. Now the shell holds a small gate
 * (components/game/CeremonyGate.tsx) that asks for the result, and the ceremony itself is a
 * chunk the gate imports only when there is one. That chunk carries the League's
 * stylesheet with it, so this test stops at it on every route, and holds that nothing
 * reaches it any other way.
 *
 * The studio is the one screen still standing in the old shell (the Atlas Rail, the mesh
 * behind it, the phone's bottom bar). Until 2026-12-22 every route loaded that shell's rules
 * and the studio's own, 27 kB of rules no other screen can draw. They are two files now,
 * aurora/rail.css and aurora/studio.css, and the studio's layout imports them. The shell is
 * not a folder of its own and AppShell imports the rail statically, so the import graph says
 * every screen could draw it. What decides is AppShell's branch: a path with a game screen
 * gets the game shell and returns before the rail. Part 5 reads that branch, and holds each
 * of the two files to rules that name a class only the rail or the studio writes. That is a
 * floor, like tests/dead_styles_logic.mjs: a class is read from a line's first quote mark to
 * its last, so one written on a line with no quote mark is not seen, and any `name-${…}` in
 * the source makes every class under that prefix count as shared (a false failure, never a
 * false pass).
 *
 * One thing the import graph cannot see is written down here and checked:
 *   - the scene behind a screen is chosen by the route's scene name (screens.ts). Scene.tsx
 *     paints the classroom with the tutor's classes and the theatre with the flashcards',
 *     and the consult, the waiting room and the night are painted by a
 *     `.gm-scene[data-scene=…]` rule in the patients', the waiting room's and the League's
 *     stylesheets.
 *
 * Run: node --experimental-strip-types frontend/tests/route_styles_logic.mjs */
import assert from "node:assert";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const SRC = path.resolve(import.meta.dirname, "../src");
const rel = (f) => path.relative(SRC, f).replace(/\\/g, "/");
const read = (f) => readFileSync(f, "utf8");
const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = path.join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

/* A screen's folder under src/components, and the stylesheets that draw it, in the order
   index.css used to import them (a later file may lean on an earlier one: the waiting room
   re-poses the patients' figure). */
const SCREENS = {
  home: ["home-lobby.css"],
  tutor: ["tutor.css"],
  patients: ["patients.css"],
  checkin: ["checkin.css"],
  flashcards: ["flashcards.css"],
  waiting: ["waiting.css"],
  league: ["league.css"],
  vision: ["vision.css"],
  clinic: ["day.css"],
  staffroom: ["staffroom.css", "staffroom-today.css", "staffroom-students.css", "staffroom-folder.css",
    "staffroom-topics.css", "staffroom-accounts.css", "staffroom-audit.css"],
};
/* The two stylesheets that belong to no folder under src/components, in the order
   index.css used to import them. */
const RAIL_SHEET = "rail.css", STUDIO_SHEET = "studio.css";
const STUDIO = "aurora/screens/EyeconStudio.tsx", RAIL = "aurora/components/AtlasRail.tsx", SHELL = "aurora/AppShell.tsx";
const ORDER = [...Object.values(SCREENS).flat(), RAIL_SHEET, STUDIO_SHEET];
/* The stylesheet that paints each scene. The lobby is the game shell's own (game.css). */
const SCENE_ART = { lobby: null, classroom: "tutor.css", theatre: "flashcards.css", consult: "patients.css", waiting: "waiting.css", night: "league.css", dim: "vision.css", sheet: "day.css" };
const CEREMONY = "components/league/Ceremony.tsx";
const GATE = "components/game/CeremonyGate.tsx";

/* ── imports, as the bundler follows them ── */
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
function staticImportsOf(file) {
  const src = stripComments(read(file));
  const out = [];
  for (const m of src.matchAll(/(?:import|export)\s+(type\s+)?[^"';]*?\bfrom\s+["']([^"']+)["']/g)) if (!m[1]) out.push(m[2]);
  for (const m of src.matchAll(/import\s+["']([^"']+)["']/g)) out.push(m[1]);
  return out;
}
const dynamicImportsOf = (file) => [...stripComments(read(file)).matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1]);
const importsOf = (file) => [...staticImportsOf(file), ...dynamicImportsOf(file)];
function resolve(from, spec) {
  const base = spec.startsWith("@/") ? path.join(SRC, spec.slice(2)) : spec.startsWith(".") ? path.resolve(path.dirname(from), spec) : null;
  if (!base) return null; // a package
  for (const c of [base, base + ".tsx", base + ".ts", path.join(base, "index.tsx"), path.join(base, "index.ts")]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  throw new Error(`${rel(from)} imports ${spec}, which resolves to no file`);
}
/** Every source file a set of entry files can pull in, never walking through `cut`. */
function closure(entries, cut) {
  const seen = new Set();
  const todo = [...entries];
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f) || rel(f) === cut) continue;
    seen.add(f);
    if (!/\.(ts|tsx)$/.test(f)) continue;
    for (const spec of importsOf(f)) { const r = resolve(f, spec); if (r) todo.push(r); }
  }
  return seen;
}
const sheetsImportedBy = (file) => importsOf(file).filter((s) => s.endsWith(".css")).map((s) => path.basename(resolve(file, s)));

/* ── the routes ── */
const APP = path.join(SRC, "app");
const pages = walk(APP).filter((f) => path.basename(f) === "page.tsx");
assert.ok(pages.length >= 15, `found ${pages.length} pages under src/app, expected at least 15`);
const routeOf = (page) => "/" + rel(path.dirname(page)).split("/").slice(1).filter((s) => !/^\(.*\)$/.test(s)).join("/");
function layoutsOf(page) {
  const out = [];
  for (let dir = path.dirname(page); dir.startsWith(APP); dir = path.dirname(dir)) {
    const l = path.join(dir, "layout.tsx");
    if (existsSync(l)) out.unshift(l);
  }
  return out;
}
/** The other files Next draws inside a route's layouts: they can import a screen too. */
function boundariesOf(page) {
  const out = [];
  for (let dir = path.dirname(page); dir.startsWith(APP); dir = path.dirname(dir)) {
    for (const n of ["not-found.tsx", "error.tsx", "loading.tsx", "template.tsx"]) if (existsSync(path.join(dir, n))) out.push(path.join(dir, n));
  }
  return out;
}

const indexCss = stripComments(read(path.join(SRC, "styles/index.css")));
const global = [...indexCss.matchAll(/@import\s+["']([^"']+)["']/g)].map((m) => path.basename(m[1]));

const shell = read(path.join(SRC, "aurora/AppShell.tsx"));
const ceremonyRoutes = JSON.parse(shell.match(/const CEREMONY_ROUTES = (\[[^\]]*\])/)[1]);
assert.ok(ceremonyRoutes.length > 0, "AppShell names the routes the ceremony plays on");

/* ── 0 · the ceremony arrives only through its gate, with its own stylesheet ── */
const sources = walk(SRC).filter((f) => /\.(ts|tsx)$/.test(f));
const reaches = (file, specs) => specs.some((s) => { const r = resolve(file, s); return r && rel(r) === CEREMONY; });
assert.ok(existsSync(path.join(SRC, GATE)), `${GATE} holds the ceremony's gate`);
assert.ok(staticImportsOf(path.join(SRC, "aurora/AppShell.tsx")).some((s) => { const r = resolve(path.join(SRC, "aurora/AppShell.tsx"), s); return r && rel(r) === GATE; }),
  "AppShell imports the ceremony's gate (if it moved, this file's cut has to move with it)");
for (const f of sources) {
  assert.ok(!reaches(f, staticImportsOf(f)), `${rel(f)} imports the ceremony statically: every route that loads it would carry the ceremony's code, and the League's rules would be missing when it draws`);
  if (rel(f) !== GATE) assert.ok(!reaches(f, dynamicImportsOf(f)), `${rel(f)} imports the ceremony: only ${GATE} may`);
}
assert.ok(reaches(path.join(SRC, GATE), dynamicImportsOf(path.join(SRC, GATE))), `${GATE} imports the ceremony with import(), when there is a result`);
assert.deepEqual(sheetsImportedBy(path.join(SRC, CEREMONY)), SCREENS.league,
  "the ceremony's chunk imports the League's stylesheet itself: it is drawn over Home, whose route does not load it");

const scenes = stripComments(read(path.join(SRC, "components/game/screens.ts")));
const sceneOf = Object.fromEntries([...scenes.matchAll(/"(\/[^"]*)":\s*\{\s*scene:\s*"(\w+)"/g)].map((m) => [m[1], m[2]]));
assert.ok(Object.keys(sceneOf).length >= 5, "screens.ts maps the game routes to their scenes");
/* The consult room is matched by shape in screens.ts, not listed. */
assert.match(scenes, /const TALK = \/\^\\\/cases\\\/\[\^\/\]\+\\\/talk\$\/;/, "screens.ts matches the consult room by its address");
assert.match(scenes, /const CONSULT: GameScreen = \{ scene: "consult"/, "screens.ts gives the consult room the consult scene");
sceneOf["/cases/[caseId]/talk"] = "consult";
/* Every scene has a row, and every painted one names a stylesheet that paints it. */
const sceneNames = read(path.join(SRC, "components/game/Scene.tsx")).match(/export type SceneName = ([^;]+);/)[1].match(/"(\w+)"/g).map((s) => s.slice(1, -1));
assert.deepEqual([...sceneNames].sort(), Object.keys(SCENE_ART).sort(), "every scene in Scene.tsx has a row in SCENE_ART");
const PAINT = { classroom: ".tu-bunting", theatre: ".fc-th" }; // drawn by Scene.tsx; the others are a data-scene rule
for (const [scene, sheet] of Object.entries(SCENE_ART)) {
  if (sheet) assert.ok(read(path.join(SRC, "styles", sheet)).includes(PAINT[scene] ?? `[data-scene="${scene}"]`), `${sheet} paints the ${scene} scene`);
}
/* The ceremony is drawn only where AppShell says: every place it is rendered carries the gate. */
const rendered = shell.match(/<LeagueCeremony\b[^>]*>/g) ?? [];
assert.ok(rendered.length > 0, "AppShell renders the ceremony");
for (const tag of rendered) assert.ok(tag.includes("CEREMONY_ROUTES.includes(pathname)"), `AppShell renders the ceremony without its route gate: ${tag}`);

/* ── 1 · no screen's stylesheet rides the global entry ── */
for (const sheet of ORDER) {
  assert.ok(!global.includes(sheet), `styles/index.css imports ${sheet}: every route would load it. Import it from the layout of the route that draws it.`);
}

/* ── 2 · every route is served exactly what it can draw ── */
const servedAnywhere = new Set();
for (const page of pages) {
  const route = routeOf(page);
  const layouts = layoutsOf(page);
  const files = closure([page, ...layouts, ...boundariesOf(page)], CEREMONY);

  const need = new Set();
  for (const f of files) {
    const m = rel(f).match(/^components\/([^/]+)\/.*\.tsx$/);
    if (m && SCREENS[m[1]]) SCREENS[m[1]].forEach((s) => need.add(s));
  }
  if (SCENE_ART[sceneOf[route]]) need.add(SCENE_ART[sceneOf[route]]);
  /* The old shell is drawn on a route AppShell wraps and gives no game screen (part 5). */
  if (layouts.includes(path.join(APP, "(shell)/layout.tsx")) && !sceneOf[route]) need.add(RAIL_SHEET);
  if (files.has(path.join(SRC, STUDIO))) need.add(STUDIO_SHEET);

  const served = [...layouts, page].flatMap(sheetsImportedBy).filter((s) => ORDER.includes(s));
  served.forEach((s) => servedAnywhere.add(s));

  for (const s of need) assert.ok(served.includes(s), `${route} can draw a screen styled by ${s}, and neither its layouts nor its page import it: it would render unstyled`);
  for (const s of served) assert.ok(need.has(s), `${route} loads ${s} and draws nothing it styles`);
  assert.equal(new Set(served).size, served.length, `${route} imports a stylesheet twice: ${served.join(", ")}`);
  const ranks = served.map((s) => ORDER.indexOf(s));
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), `${route} imports its stylesheets out of order (${served.join(", ")}): keep the order index.css had`);
}
for (const sheet of ORDER) assert.ok(servedAnywhere.has(sheet), `${sheet} is imported by no route`);

/* Scene.tsx itself draws with two screens' classes; a third needs its row checked above. */
const sceneSrc = stripComments(read(path.join(SRC, "components/game/Scene.tsx")));
const artPrefixes = new Set([...sceneSrc.matchAll(/className=(?:"|\{`)([a-z]{2})-/g)].map((m) => m[1]).filter((p) => p !== "gm"));
assert.deepEqual([...artPrefixes].sort(), ["fc", "tu"], "Scene.tsx paints with the tutor's and the flashcards' classes only; a new scene's art needs a row in SCENE_ART");

/* ── 3 · a screen stylesheet is imported by a route file, never by a component ──
   A layout's or a page's import is a <link> in the route's HTML and is awaited on a client
   navigation. A component's import arrives with its chunk, after the first paint. (A page
   imports one only when its layout also wraps a route that does not draw it.)
   The ceremony is the one exception, and the reason is the same: its chunk is fetched when a
   result arrives, and the import() that fetches it waits for the stylesheet it names. */
for (const f of sources) {
  if (rel(f) === CEREMONY) continue; // held to exactly the League's stylesheet in part 0
  const sheets = sheetsImportedBy(f).filter((s) => ORDER.includes(s));
  if (sheets.length) assert.match(rel(f), /^app\/.*\/(layout|page)\.tsx$/, `${rel(f)} imports ${sheets.join(", ")}: only a route's layout.tsx or page.tsx may`);
}

/* ── 4 · no stylesheet in src/styles is left unserved ── */
for (const f of readdirSync(path.join(SRC, "styles")).filter((f) => f.endsWith(".css") && f !== "index.css")) {
  assert.ok(global.includes(f) || ORDER.includes(f), `styles/${f} is neither imported by index.css nor mapped to a screen in this test`);
}

/* ── 5 · the old shell's rules and the studio's are drawn by nothing else ──
   rail.css on a route is right only while the rail is drawn exactly where part 2 says: in
   AppShell, past the branch that hands a game screen to the game shell. */
const gameBranch = shell.indexOf("if (game) {");
const oldShell = shell.indexOf('<div className="aurora-shell"');
assert.ok(gameBranch > 0 && oldShell > gameBranch, "AppShell returns the game shell for a game screen before it draws the old shell");
assert.match(shell.slice(gameBranch, oldShell), /return \(\s*<>\s*<GameShell\b[\s\S]*\);\s*\}\s*return \(\s*$/, "nothing stands between the game branch's return and the old shell's");
assert.match(shell, /const game = gameScreen\(pathname\);\s*if \(game\) \{/, "the branch is taken on screens.ts's own answer for the path");
assert.match(scenes, /export function gameScreen\(pathname: string\): GameScreen \| undefined \{\s*return GAME_SCREENS\[pathname\] \?\? \(TALK\.test\(pathname\) \? CONSULT : undefined\);\s*\}/,
  "gameScreen answers from the map and the consult room's shape, and from nothing else (part 2 reads the same two)");
for (const key of Object.keys(sceneOf)) if (key !== "/cases/[caseId]/talk") assert.ok(!key.includes("["), `screens.ts lists "${key}": the map is looked up by the real path, so a folder's [segment] never matches and the old shell would be drawn there`);
for (const f of sources) if (importsOf(f).some((s) => { const r = resolve(f, s); return r && rel(r) === SHELL; })) assert.equal(rel(f), "app/(shell)/layout.tsx", `${rel(f)} imports AppShell: part 2 gives rail.css to the routes under app/(shell) only`);
assert.ok(!shell.slice(0, oldShell).includes("<AtlasRail") && shell.slice(oldShell).includes("<AtlasRail"), "AppShell draws the rail inside the old shell only");
for (const f of sources) if (rel(f) !== SHELL) assert.ok(!/<AtlasRail\b/.test(stripComments(read(f))), `${rel(f)} draws the rail: only the old shell in AppShell may, or rail.css is missing where it is drawn`);
assert.ok(sources.every((f) => rel(f) === "app/(shell)/studio/page.tsx" || !importsOf(f).some((s) => { const r = resolve(f, s); return r && rel(r) === STUDIO; })), "only the studio's page imports the studio");

/* Which file writes a class: the name stands as a whole word inside a string of that file
   (read from a line's first quote mark to its last, as tests/dead_styles_logic.mjs does). */
const stringsOf = (src) => stripComments(src).split("\n").map((l) => {
  const at = [...l.matchAll(/["'`]/g)].map((m) => m.index);
  return at.length ? l.slice(at[0], at[at.length - 1] + 1) : "";
}).join("\n");
const wordsOf = (src) => new Set(stringsOf(src).match(/[A-Za-z_][\w-]*/g) ?? []);
const wordsBy = new Map(sources.filter((f) => rel(f) !== SHELL).map((f) => [rel(f), wordsOf(read(f))]));
const shellGame = wordsOf(shell.slice(0, oldShell)), shellOld = wordsOf(shell.slice(oldShell));
const builtPrefixes = [...new Set(sources.flatMap((f) => [...stripComments(read(f)).matchAll(/(?<![\w-])([A-Za-z_][\w-]*-)(?:\$\{|["'`]\s*\+)/g)].map((m) => m[1])))];
/** True when only `owner` (and, for the rail, the old shell's part of AppShell) writes the class. */
function ownedBy(cls, owner) {
  if (builtPrefixes.some((p) => cls.startsWith(p)) || shellGame.has(cls)) return false;
  const writers = [...wordsBy].filter(([, w]) => w.has(cls)).map(([f]) => f);
  if (owner === RAIL && shellOld.has(cls)) return writers.every((f) => f === RAIL);
  return !shellOld.has(cls) && writers.length === 1 && writers[0] === owner;
}
/** The selector lists of a stylesheet's rules. Keyframe steps and at-rule preludes are not selectors. */
function rulesOf(css) {
  const rules = [];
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
    if (!prelude.startsWith("@") && !inKeyframes) rules.push(prelude.split(",").map((s) => s.trim()).filter(Boolean));
  }
  assert.strictEqual(stack.length, 0, "the stylesheet's braces balance");
  return rules;
}
const classesOf = (selector) => [...selector.replace(/\[[^\]]*\]/g, "").matchAll(/\.([A-Za-z_][\w-]*)/g)].map((m) => m[1]);
/* The classes an element has to carry: what stands inside :not() is one it must not. */
const requiredOf = (selector) => classesOf(selector.replace(/:not\([^()]*(?:\([^()]*\)[^()]*)*\)/g, ""));
const stripCss = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");
const OWN = [["aurora/rail.css", RAIL, "the rail and the old shell"], ["aurora/studio.css", STUDIO, "the studio"]];
/* A press-down the studio's buttons use and nothing else does today. It is a motion
   primitive (aurora/motion.css), named beside the reveal and the page entry in one rule,
   so it stays with them. */
const PRIMITIVES = new Set(["aurora-press"]);
const ownedByEither = (sel) => requiredOf(sel).some((c) => !PRIMITIVES.has(c) && OWN.some(([, owner]) => ownedBy(c, owner)));
let ownRules = 0;
for (const [file, owner, what] of OWN) {
  assert.ok(existsSync(path.join(SRC, file)), `${file} holds the rules only ${what} can match`);
  const rules = rulesOf(stripCss(read(path.join(SRC, file))));
  assert.ok(rules.length >= 40, `${file} has ${rules.length} rules, expected at least 40`);
  for (const sel of rules.flat()) {
    assert.ok(requiredOf(sel).some((c) => ownedBy(c, owner)), `${file}: "${sel}" names no class that only ${what} writes. Another screen could need this rule on a route that does not load it: keep it in a stylesheet index.css imports.`);
  }
  ownRules += rules.length;
}
/* And the other way: nothing every route loads is a rule only those two can match. */
const importedBy = (file) => [...stripCss(read(file)).matchAll(/@import\s+(?:url\()?["']([^"']+)["']/g)].map((m) => m[1]).filter((s) => s.startsWith(".")).map((s) => path.resolve(path.dirname(file), s));
/* index.css itself and everything it imports, however deep. */
const everyRoute = [];
for (const todo = [path.join(SRC, "styles/index.css")]; todo.length;) { const f = todo.pop(); if (!everyRoute.includes(f)) { everyRoute.push(f); todo.push(...importedBy(f)); } }
assert.ok(everyRoute.length >= 13, `index.css reaches ${everyRoute.length} stylesheets of this repo, expected at least 13`);
for (const f of everyRoute) assert.ok(!ORDER.includes(path.basename(f)), `${rel(f)} is a screen's stylesheet and index.css reaches it through an @import: every route would load it`);
for (const f of everyRoute) {
  for (const rule of rulesOf(stripCss(read(f)))) {
    assert.ok(!rule.every(ownedByEither), `${rel(f)}: "${rule.join(", ")}" can match only the old shell or the studio, and every route loads it. Move it to aurora/rail.css or aurora/studio.css.`);
  }
}

console.log(`route styles: ${ownRules} rules of the old shell and the studio load on /studio alone — OK`);
console.log(`route styles: ${pages.length} routes, ${ORDER.length} screen stylesheets, each on its own route — OK`);
