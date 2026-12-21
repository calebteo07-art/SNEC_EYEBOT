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
 * Two things the import graph cannot see are written down here and checked:
 *   - AppShell imports the League's Monday ceremony for every route but draws it only on
 *     CEREMONY_ROUTES, so the League's stylesheet is needed on exactly those;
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
  staffroom: ["staffroom.css", "staffroom-today.css", "staffroom-students.css", "staffroom-folder.css",
    "staffroom-topics.css", "staffroom-accounts.css", "staffroom-audit.css"],
};
const ORDER = Object.values(SCREENS).flat();
/* The stylesheet that paints each scene. The lobby is the game shell's own (game.css). */
const SCENE_ART = { lobby: null, classroom: "tutor.css", theatre: "flashcards.css", consult: "patients.css", waiting: "waiting.css", night: "league.css" };
const CEREMONY = "components/league/Ceremony.tsx";

/* ── imports, as the bundler follows them ── */
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
function importsOf(file) {
  const src = stripComments(read(file));
  const out = [];
  for (const m of src.matchAll(/(?:import|export)\s+(type\s+)?[^"';]*?\bfrom\s+["']([^"']+)["']/g)) if (!m[1]) out.push(m[2]);
  for (const m of src.matchAll(/import\s+["']([^"']+)["']/g)) out.push(m[1]);
  for (const m of src.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)) out.push(m[1]);
  return out;
}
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
assert.ok(importsOf(path.join(SRC, "aurora/AppShell.tsx")).some((s) => s.endsWith("league/Ceremony.tsx")),
  "AppShell is where the ceremony is imported (if it moved, this file's cut has to move with it)");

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
  const onCeremonyRoute = ceremonyRoutes.includes(route);
  const files = closure([page, ...layouts, ...boundariesOf(page)], onCeremonyRoute ? null : CEREMONY);

  const need = new Set();
  for (const f of files) {
    const m = rel(f).match(/^components\/([^/]+)\/.*\.tsx$/);
    if (m && SCREENS[m[1]]) SCREENS[m[1]].forEach((s) => need.add(s));
  }
  if (SCENE_ART[sceneOf[route]]) need.add(SCENE_ART[sceneOf[route]]);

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
   imports one only when its layout also wraps a route that does not draw it.) */
for (const f of walk(SRC).filter((f) => /\.(ts|tsx)$/.test(f))) {
  const sheets = sheetsImportedBy(f).filter((s) => ORDER.includes(s));
  if (sheets.length) assert.match(rel(f), /^app\/.*\/(layout|page)\.tsx$/, `${rel(f)} imports ${sheets.join(", ")}: only a route's layout.tsx or page.tsx may`);
}

/* ── 4 · no stylesheet in src/styles is left unserved ── */
for (const f of readdirSync(path.join(SRC, "styles")).filter((f) => f.endsWith(".css") && f !== "index.css")) {
  assert.ok(global.includes(f) || ORDER.includes(f), `styles/${f} is neither imported by index.css nor mapped to a screen in this test`);
}

console.log(`route styles: ${pages.length} routes, ${ORDER.length} screen stylesheets, each on its own route — OK`);
