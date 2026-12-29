/* A screen's stylesheet loads with its route, and with no other.
 *
 * Until 2026-12-30 styles/index.css imported every screen's file, so every route's HTML
 * named one stylesheet: the check-in gate waited on the staff room's rules. Each screen's file
 * is now imported by a route file (its layout, or its page) of the route that draws it. That
 * trades one failure for another: a component drawn on a route whose layouts do not import
 * its stylesheet renders unstyled, and nothing at build time says so.
 *
 * So this reads the source, the way the bundler does. For every page under src/app:
 *   need   = the stylesheets that own the classes written by every file its page and layouts
 *            reach, through static and dynamic imports (a sheet owns the classes it has
 *            rules for, by prefix), plus the scene painted behind it;
 *   served = the screen stylesheets its layouts and the page itself import (index.css
 *            counts for every route).
 * and the two must be the same set. A stylesheet too few is an unstyled screen; one too
 * many is the weight this change removed.
 *
 * Five things belong to any route rather than to one: the Monday ceremony, the first-login tour,
 * the password card, the crash page and the 404 (Next sends app/not-found.tsx with every route, so
 * a stylesheet imported there is fetched by all of them). Each is a chunk that a small gate imports only
 * when it is wanted, and each brings its own stylesheets with it (CHUNKS below). So this test
 * stops at each on every route, and holds that nothing reaches one any other way. A chunk's
 * stylesheet can arrive after the route's own, so no rule may lean on which came first.
 *
 * The old shell (the Atlas Rail, the mesh behind it, the phone's bottom bar) is gone. The
 * studio was the last screen in it and left on 2026-12-17; its code and its rules stayed,
 * reachable by no route, until 2026-12-30. AppShell now draws the game shell
 * and nothing else, so a route it wraps and gives no game screen would have no shell at
 * all: part 2 fails on one by name. Part 5 holds that nothing of the old shell comes back
 * (its files, and the classes only it wrote: tests/dead_styles_logic.mjs then fails on any
 * rule left for one of them).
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

/* Every screen's stylesheet, in the order they load on a route that draws two of them (the
   waiting room re-poses the patients' figure; a screen's own file comes after "After hours"). */
const ORDER = ["lost.css", "home-lobby.css", "tutor.css", "patients.css", "checkin.css", "flashcards.css",
  "waiting.css", "league.css", "staffroom.css", "staffroom-today.css", "staffroom-students.css",
  "staffroom-folder.css", "staffroom-topics.css", "staffroom-accounts.css", "staffroom-audit.css",
  "studio.css", "password.css", "tour.css"];
/* The staff room is one place and its parts lean on each other, so it is served whole; the
   note on an unknown /admin link needs only the room itself. */
const ROOM = ORDER.filter((s) => s.startsWith("staffroom"));
const STUDIO = "components/studio/EyeconStudio.tsx", STUDIO_PAGE = "app/(auth)/studio/page.tsx";
const SHELL = "aurora/AppShell.tsx";
/* The stylesheet that paints each scene. The lobby is the game shell's own (game.css). */
const SCENE_ART = { lobby: null, classroom: "tutor.css", theatre: "flashcards.css", consult: "patients.css", waiting: "waiting.css", night: "league.css" };
const SCENE = "components/game/Scene.tsx";
/* What is drawn over any route, as a chunk that brings its own rules, and the one file that may
   import it. */
const CHUNKS = {
  "components/league/Ceremony.tsx": { gate: "components/game/CeremonyGate.tsx", sheets: ["league.css"] },
  "components/tour/Tour.tsx": { gate: "components/tour/TourProvider.tsx", sheets: ["patients.css", "tour.css"] },
  "screens/ChangePasswordModal.tsx": { gate: "screens/PasswordCard.tsx", sheets: ["password.css"] },
  "components/lost/LostPage.tsx": { gate: "components/lost/Lost.tsx", sheets: ["lost.css"] },
  "components/lost/CrashPage.tsx": { gate: "components/lost/Crash.tsx", sheets: ["lost.css"] },
};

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
/** Every source file a set of entry files can pull in, stopping at the chunks. */
function closure(entries) {
  const seen = new Set();
  const todo = [...entries];
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f) || (CHUNKS[rel(f)] && !entries.includes(f))) continue;
    seen.add(f);
    if (!/\.(ts|tsx)$/.test(f)) continue;
    for (const spec of importsOf(f)) { const r = resolve(f, spec); if (r) todo.push(r); }
  }
  return seen;
}

/* ── which stylesheet a file's classes come from ──
   A class belongs to the screen file that names it; a class of index.css's own files belongs to
   none. A source file needs a sheet when one of its strings holds a class of that sheet. */
const stripCss = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");
const PREFIX = /^(hl|tu|pt|ci|fc|wr|du|lc|sr|ps|pw|tr)-/;
/** A stylesheet and everything it imports, however deep. */
function everySheet(entry) {
  const out = [];
  for (const todo = [entry]; todo.length;) {
    const f = todo.pop();
    if (out.includes(f)) continue;
    out.push(f);
    todo.push(...[...stripCss(read(f)).matchAll(/@import\s+(?:url\()?["']([^"']+)["']/g)].map((m) => m[1]).filter((s) => s.startsWith(".")).map((s) => path.resolve(path.dirname(f), s)));
  }
  return out;
}
const globals = everySheet(path.join(SRC, "styles/index.css"));
const shared = new Set(globals.flatMap((f) => [...stripCss(read(f)).matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1])));
const ownerOf = new Map();
for (const sheet of ORDER) {
  for (const [, cls] of stripCss(read(path.join(SRC, "styles", sheet))).matchAll(/\.([a-z][\w-]*)/g)) {
    if (PREFIX.test(cls) && !shared.has(cls)) ownerOf.set(cls, (ownerOf.get(cls) ?? new Set()).add(sheet));
  }
}
const stringsOf = (src) => stripComments(src).split("\n").map((l) => {
  const at = [...l.matchAll(/["'`]/g)].map((m) => m.index);
  return at.length ? l.slice(at[0], at[at.length - 1] + 1) : "";
}).join("\n");
const drawn = new Map();
/** The sheets a .tsx file's own classes come from. One that is named in several (the waiting
 *  room's rules for the patients' figure) belongs to the first: the file that draws it. */
function sheetsDrawnBy(file) {
  if (!drawn.has(file)) {
    const need = new Set();
    if (file.endsWith(".tsx") && rel(file) !== SCENE) {
      for (const w of stringsOf(read(file)).match(/[a-z][\w-]*/g) ?? []) {
        const own = ownerOf.get(w.replace(/-+$/, ""));
        if (own) need.add(ORDER.find((s) => own.has(s)));
      }
    }
    drawn.set(file, need);
  }
  return drawn.get(file);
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
/** The other files Next draws inside a route's layouts: they can import a screen too. A
 *  not-found.tsx brings its own <link>s, so it counts only for the page beside it (below). */
function boundariesOf(page) {
  const out = [];
  for (let dir = path.dirname(page); dir.startsWith(APP); dir = path.dirname(dir)) {
    for (const n of ["error.tsx", "loading.tsx", "template.tsx"]) if (existsSync(path.join(dir, n))) out.push(path.join(dir, n));
  }
  return out;
}

const indexCss = stripComments(read(path.join(SRC, "styles/index.css")));
const global = [...indexCss.matchAll(/@import\s+["']([^"']+)["']/g)].map((m) => path.basename(m[1]));

const shell = read(path.join(SRC, "aurora/AppShell.tsx"));
const ceremonyRoutes = JSON.parse(shell.match(/const CEREMONY_ROUTES = (\[[^\]]*\])/)[1]);
assert.ok(ceremonyRoutes.length > 0, "AppShell names the routes the ceremony plays on");

/* ── 0 · what is drawn over any route arrives only through its gate, with its own rules ── */
const sources = walk(SRC).filter((f) => /\.(ts|tsx)$/.test(f));
const needOf = (files) => { const n = new Set(); for (const f of files) for (const s of sheetsDrawnBy(f)) n.add(s); return n; };
const sorted = (set) => [...set].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
for (const [chunk, { gate, sheets }] of Object.entries(CHUNKS)) {
  const file = path.join(SRC, chunk);
  assert.ok(existsSync(file) && existsSync(path.join(SRC, gate)), `${chunk} and its gate ${gate} are where this test reads them`);
  const reaches = (f, specs) => specs.some((s) => { const r = resolve(f, s); return r && rel(r) === chunk; });
  for (const f of sources) {
    assert.ok(!reaches(f, staticImportsOf(f)), `${rel(f)} imports ${chunk} statically: every route that loads it would carry it, and its rules would load with the wrong thing`);
    if (rel(f) !== gate) assert.ok(!reaches(f, dynamicImportsOf(f)), `${rel(f)} imports ${chunk}: only ${gate} may`);
  }
  assert.ok(reaches(path.join(SRC, gate), dynamicImportsOf(path.join(SRC, gate))), `${gate} imports ${chunk} with import(), when there is something to draw`);
  assert.deepEqual(sheetsImportedBy(file), sheets, `${chunk} imports the stylesheets it draws with itself: no route promises them`);
  assert.deepEqual(sorted(needOf(closure([file]))), sheets, `${chunk} draws with exactly the stylesheets it brings`);
}
assert.ok(staticImportsOf(path.join(SRC, SHELL)).some((s) => { const r = resolve(path.join(SRC, SHELL), s); return r && rel(r) === "components/game/CeremonyGate.tsx"; }), "AppShell holds the ceremony's gate");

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
const servedAnywhere = new Set(), neededAnywhere = new Set();
for (const page of pages) {
  const route = routeOf(page);
  const layouts = layoutsOf(page);
  const missing = [path.join(path.dirname(page), "not-found.tsx")].filter(existsSync);
  const need = needOf(closure([page, ...missing, ...layouts, ...boundariesOf(page)]));
  if (route.startsWith("/admin") && layouts.includes(path.join(APP, "(console)/layout.tsx"))) ROOM.forEach((s) => need.add(s));
  if (SCENE_ART[sceneOf[route]]) need.add(SCENE_ART[sceneOf[route]]);
  /* AppShell draws the game shell, and only for a path screens.ts knows (part 5). */
  if (layouts.includes(path.join(APP, "(shell)/layout.tsx"))) assert.ok(sceneOf[route], `${route} is under app/(shell) and screens.ts gives it no game screen: AppShell has no other shell to draw it in`);
  need.forEach((s) => neededAnywhere.add(s));

  /* A not-found.tsx draws in the page's place and brings its own <link>s, as a page does. */
  const served = [...layouts, ...missing, page].flatMap(sheetsImportedBy).filter((s) => ORDER.includes(s));
  served.forEach((s) => servedAnywhere.add(s));

  for (const s of need) assert.ok(served.includes(s), `${route} can draw a screen styled by ${s}, and neither its layouts nor its page import it: it would render unstyled`);
  for (const s of served) assert.ok(need.has(s), `${route} loads ${s} and draws nothing it styles`);
  assert.equal(new Set(served).size, served.length, `${route} imports a stylesheet twice: ${served.join(", ")}`);
  const ranks = served.map((s) => ORDER.indexOf(s));
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), `${route} imports its stylesheets out of order (${served.join(", ")}): keep the order index.css had`);
}
const inChunks = new Set(Object.values(CHUNKS).flatMap((c) => c.sheets));
for (const sheet of ORDER) assert.ok(servedAnywhere.has(sheet) || inChunks.has(sheet), `${sheet} is imported by no route and no chunk`);

/* The two pages outside every route's layouts: the 404, and the last-resort crash,
   which stands in for the root layout and so brings index.css. Next sends both with every route
   and preloads what they import, so the screen stylesheets they draw with come with a chunk. */
for (const f of ["not-found.tsx", "global-error.tsx"]) {
  const file = path.join(APP, f);
  assert.deepEqual(sheetsImportedBy(file).filter((s) => ORDER.includes(s)), [], `app/${f} imports no screen stylesheet: every route would fetch it`);
  assert.deepEqual(sorted(needOf(closure([file]))), [], `app/${f} draws with a screen stylesheet only through a chunk that brings it (CHUNKS)`);
}
assert.ok(sheetsImportedBy(path.join(APP, "global-error.tsx")).includes("index.css"), "app/global-error.tsx brings index.css: the layout that loads it has failed");
assert.ok(neededAnywhere.has("studio.css"), "the studio's route is seen to draw the studio (if its folder moved, SCREENS has to move with it)");

/* Scene.tsx itself draws with two screens' classes; a third needs its row checked above. */
const sceneSrc = stripComments(read(path.join(SRC, "components/game/Scene.tsx")));
const artPrefixes = new Set([...sceneSrc.matchAll(/className=(?:"|\{`)([a-z]{2})-/g)].map((m) => m[1]).filter((p) => p !== "gm"));
assert.deepEqual([...artPrefixes].sort(), ["fc", "tu"], "Scene.tsx paints with the tutor's and the flashcards' classes only; a new scene's art needs a row in SCENE_ART");

/* ── 3 · a screen stylesheet is imported by a route file, never by a component ──
   A layout's or a page's import is a <link> in the route's HTML and is awaited on a client
   navigation. A component's import arrives with its chunk, after the first paint. (A page
   imports one only when its layout also wraps a route that does not draw it.)
   The chunks of part 0 are the exceptions, and the reason is the same: the import() that
   fetches one waits for the stylesheets it names. */
for (const f of sources) {
  if (CHUNKS[rel(f)]) continue; // held to exactly its own in part 0
  const sheets = sheetsImportedBy(f).filter((s) => ORDER.includes(s));
  if (sheets.length) assert.match(rel(f), /^app\/(.*\/)?(layout|page|not-found|global-error)\.tsx$/, `${rel(f)} imports ${sheets.join(", ")}: only a route file may`);
}

/* ── 3b · a sheet leans on nothing another route brings ──
   Loaded together, one screen could use another's keyframes or custom property and nobody would
   know. Each may use only its own, index.css's, and those of the files served before it. */
const defs = (css) => new Set([...css.matchAll(/@keyframes\s+([\w-]+)/g), ...css.matchAll(/(?:^|[\s;{(])(--[\w-]+)\s*:/g), ...css.matchAll(/@property\s+(--[\w-]+)/g)].map((m) => m[1]));
const cssOf = (s) => stripCss(read(path.join(SRC, "styles", s)));
const LEANS = { "staffroom-": "staffroom.css" };
const inCode = sources.map((f) => stripComments(read(f))).join("\n");
const everywhere = new Set(globals.flatMap((f) => [...defs(stripCss(read(f)))]));
for (const sheet of ORDER) {
  const css = cssOf(sheet);
  const mine = new Set([...defs(css), ...everywhere, ...Object.entries(LEANS).filter(([p]) => sheet.startsWith(p)).flatMap(([, s]) => [...defs(cssOf(s))])]);
  for (const other of ORDER) {
    if (other === sheet) continue;
    for (const name of defs(cssOf(other))) {
      if (mine.has(name) || (name.startsWith("--") && inCode.includes(`"${name}"`))) continue; // or set by the component
      const used = name.startsWith("--") ? css.includes(`var(${name})`) : new RegExp(`animation[^;]*[\\s:,]${name}(?![\\w-])`).test(css);
      assert.ok(!used, `${sheet} uses ${name}, which only ${other} defines`);
    }
  }
}

/* ── 4 · no stylesheet in src/styles is left unserved ── */
for (const f of readdirSync(path.join(SRC, "styles")).filter((f) => f.endsWith(".css") && f !== "index.css")) {
  assert.ok(global.includes(f) || ORDER.includes(f), `styles/${f} is neither imported by index.css nor mapped to a screen in this test`);
}

/* ── 5 · the game shell is the only shell, and nothing of the old one is left ── */
assert.match(shell, /const game = gameScreen\(pathname\);/, "AppShell asks screens.ts for the path's game screen");
assert.equal((stripComments(shell).match(/<GameShell\b/g) ?? []).length, 1, "AppShell draws the game shell, once");
assert.match(scenes, /export function gameScreen\(pathname: string\): GameScreen \| undefined \{\s*return GAME_SCREENS\[pathname\] \?\? \(TALK\.test\(pathname\) \? CONSULT : undefined\);\s*\}/,
  "gameScreen answers from the map and the consult room's shape, and from nothing else (part 2 reads the same two)");
for (const key of Object.keys(sceneOf)) if (key !== "/cases/[caseId]/talk") assert.ok(!key.includes("["), `screens.ts lists "${key}": the map is looked up by the real path, so a folder's [segment] never matches and no shell would be drawn there`);
for (const f of sources) if (importsOf(f).some((s) => { const r = resolve(f, s); return r && rel(r) === SHELL; })) assert.equal(rel(f), "app/(shell)/layout.tsx", `${rel(f)} imports AppShell: part 2 holds only the routes under app/(shell) to a game screen`);
assert.ok(existsSync(path.join(SRC, STUDIO)) && existsSync(path.join(SRC, STUDIO_PAGE)), "the studio and its page are where this test reads them");
assert.ok(sources.every((f) => rel(f) === STUDIO_PAGE || !importsOf(f).some((s) => { const r = resolve(f, s); return r && rel(r) === STUDIO; })), "only the studio's page imports the studio");

/* The old shell's files, the light splash that was its loading screen, and the page-enter
   wrapper only it drew. */
const GONE = ["aurora/rail.css", "aurora/components/AtlasRail.tsx", "aurora/components/BrandSplash.tsx", "aurora/brand-mascot.css", "fx/Reveal.tsx", "aurora/motion.css"];
for (const f of GONE) assert.ok(!existsSync(path.join(SRC, f)), `${f} is back: the old shell went on 2026-12-30, and no route can draw it`);
/* The classes only the old shell wrote, by their stems. No source string holds one, so
   tests/dead_styles_logic.mjs fails on any rule that names one. */
const OLD_SHELL = /^(aurora-(shell|rail|main|mesh|navitem|profile|handle|signout|streak|avatar|snec-wrap|page-enter|reveal|wordmark)|brand-splash)(-|$)/;
for (const probe of ["aurora-shell", "aurora-rail-foot", "aurora-main-scroll", "brand-splash-sr"]) assert.match(probe, OLD_SHELL);
for (const probe of ["aurora-snec", "aurora-palette", "aurora-api-error", "aurora-railing"]) assert.doesNotMatch(probe, OLD_SHELL);
let read5 = 0;
for (const f of sources) {
  const words = stringsOf(read(f)).match(/[A-Za-z_][\w-]*/g) ?? [];
  read5 += words.length;
  for (const w of words) assert.doesNotMatch(w, OLD_SHELL, `${rel(f)} writes "${w}", a class of the old shell: nothing styles it`);
}
assert.ok(read5 > 20000, `read ${read5} words from the source's strings, expected tens of thousands`);

/* And no screen's stylesheet reaches every route through index.css. */
assert.ok(globals.length >= 13, `index.css reaches ${globals.length} stylesheets of this repo, expected at least 13`);
for (const f of globals) assert.ok(!ORDER.includes(path.basename(f)), `${rel(f)} is a screen's stylesheet and index.css reaches it through an @import: every route would load it`);

console.log(`route styles: the game shell is the only shell, and no source writes a class of the old one — OK`);
console.log(`route styles: ${pages.length} routes, ${ORDER.length} screen stylesheets, each on its own route — OK`);
