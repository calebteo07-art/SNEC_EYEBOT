/* Baseline numbers for the solo journal, taken the same way every time.

   1. First-load JS and CSS per prerendered route. Next 16 no longer prints "First Load JS",
      so I read each route's prerendered HTML in .next/server/app and add up the /_next/static
      scripts and stylesheets it names: raw bytes and gzipped bytes. Dynamic routes have no
      prerendered HTML and are listed as such, not guessed.
   2. The League opening's frame rate at 4x CPU slowdown, phone and laptop: frames counted
      while the screen's data-phase is "opening", against the harness mocks. Needs the
      standalone build served (scripts/start-harness.sh serve).

   This measures and prints. It asserts nothing, so it lives outside tests/ and gates nothing.

   Run:  node frontend/scripts/solo_baseline.mjs [base] [--no-fps]
*/
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const FE = fileURLToPath(new URL("..", import.meta.url));
const NEXT = join(FE, ".next");
const args = process.argv.slice(2);
const base = args.find((a) => a.startsWith("http")) ?? `http://127.0.0.1:${process.env.HARNESS_PORT ?? 3000}`;
const kb = (n) => (n / 1024).toFixed(1);

/* ── 1. First-load assets per route ── */
function htmlFiles(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? htmlFiles(p) : f.endsWith(".html") ? [p] : [];
  });
}
const sizes = new Map();
function sizeOf(url) {
  if (!sizes.has(url)) {
    // "/_next/static/x.js?dpl=..." is the file .next/static/x.js
    const file = join(NEXT, decodeURIComponent(url.split("?")[0]).replace(/^\/_next\//, ""));
    const buf = readFileSync(file);
    sizes.set(url, { raw: buf.length, gz: gzipSync(buf).length });
  }
  return sizes.get(url);
}
const sum = (urls) => urls.reduce((t, u) => ({ raw: t.raw + sizeOf(u).raw, gz: t.gz + sizeOf(u).gz }), { raw: 0, gz: 0 });
const uniq = (html, re) => [...new Set([...html.matchAll(re)].map((m) => m[1]))];

const appDir = join(NEXT, "server", "app");
if (!existsSync(appDir)) { console.error("No build at frontend/.next: run `npm run build` first."); process.exit(1); }
const routes = htmlFiles(appDir).map((file) => {
  const html = readFileSync(file, "utf8");
  const route = "/" + relative(appDir, file).replace(/\.html$/, "").replace(/\\/g, "/").replace(/(^|\/)\([^)]+\)/g, "").replace(/^\/+/, "").replace(/(^|\/)index$/, "");
  const js = uniq(html, /<script[^>]+src="(\/_next\/static\/[^"]+\.js[^"]*)"/g);
  const css = uniq(html, /<link[^>]+href="(\/_next\/static\/[^"]+\.css[^"]*)"/g);
  return { route, scripts: js.length, js: sum(js), css: sum(css) };
}).sort((a, b) => a.route.localeCompare(b.route));

console.log("First-load assets per prerendered route (kB raw / kB gzip)");
console.log("route".padEnd(22), "scripts".padStart(7), "JS raw".padStart(9), "JS gzip".padStart(9), "CSS raw".padStart(9), "CSS gzip".padStart(9));
for (const r of routes) {
  console.log(r.route.padEnd(22), String(r.scripts).padStart(7), kb(r.js.raw).padStart(9), kb(r.js.gz).padStart(9), kb(r.css.raw).padStart(9), kb(r.css.gz).padStart(9));
}
const manifest = JSON.parse(readFileSync(join(NEXT, "app-path-routes-manifest.json"), "utf8"));
const dynamic = [...new Set(Object.values(manifest))].filter((r) => r.includes("["));
console.log("Dynamic, not prerendered, not measured:", dynamic.join(", ") || "none");

/* ── 2. The League opening at 4x slowdown ── */
if (!args.includes("--no-fps")) {
  const { chromium } = await import("playwright");
  const { student, seededContext } = await import("../tests/_mocks.mjs");
  const { routeLeague, seedLeague } = await import("../tests/_league_fixtures.mjs");
  const THROTTLE = 4;
  const RUNS = 3;
  const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

  const browser = await chromium.launch();

  /* What a signed-in student's phone really fetches to show each screen: the HTML's scripts
     plus every chunk the screen pulls in after, until the network goes quiet. */
  console.log("\nJS fetched to show each screen, signed in, phone 390x844 (kB raw / kB gzip)");
  for (const path of ["/homepage", "/checkin", "/chat", "/flashcards", "/cases", "/leaderboard", "/studio"]) {
    const ctx = await seededContext(browser, base, student, { width: 390, height: 844 });
    await routeLeague(ctx, "race");
    await seedLeague(ctx, "race");
    const page = await ctx.newPage();
    const urls = new Set();
    page.on("response", (r) => { const u = new URL(r.url()); if (u.pathname.startsWith("/_next/static/") && u.pathname.endsWith(".js")) urls.add(u.pathname); });
    await page.goto(base + path, { waitUntil: "networkidle", timeout: 120_000 });
    const t = sum([...urls]);
    console.log(path.padEnd(22), String(urls.size).padStart(3), "files", kb(t.raw).padStart(9), kb(t.gz).padStart(9), new URL(page.url()).pathname === path ? "" : `(landed on ${new URL(page.url()).pathname})`);
    await ctx.close();
  }

  console.log(`\nLeague opening at ${THROTTLE}x CPU slowdown (${RUNS} runs each, median run shown)`);
  for (const size of [{ name: "phone 390x844", width: 390, height: 844 }, { name: "laptop 1440x900", width: 1440, height: 900 }]) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) {
      const ctx = await seededContext(browser, base, student, { width: size.width, height: size.height });
      await routeLeague(ctx, "race");
      await seedLeague(ctx, "race", { opening: true });
      await ctx.addInitScript(() => {
        window.__f = [];
        const tick = () => {
          window.__f.push([performance.now(), document.querySelector('[data-testid="league-root"]')?.getAttribute("data-phase") ?? null]);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: THROTTLE });
      await page.goto(base + "/leaderboard", { waitUntil: "domcontentloaded", timeout: 120_000 });
      await page.waitForSelector('[data-testid="league-root"][data-phase="settled"]', { timeout: 120_000 });
      const t = (await page.evaluate(() => window.__f)).filter(([, p]) => p === "opening").map(([at]) => at);
      await ctx.close();
      if (t.length < 2) { console.error(`${size.name}: the opening never ran (${t.length} frames), so there is nothing to measure`); process.exitCode = 1; continue; }
      const gaps = t.slice(1).map((x, j) => x - t[j]);
      runs.push({ fps: ((t.length - 1) * 1000) / (t.at(-1) - t[0]), ms: t.at(-1) - t[0], frames: t.length, mid: median(gaps), worst: Math.max(...gaps) });
    }
    if (!runs.length) continue;
    const r = [...runs].sort((a, b) => a.fps - b.fps)[Math.floor(runs.length / 2)];
    console.log(`${size.name}: ${r.fps.toFixed(1)} fps over ${Math.round(r.ms)}ms (${r.frames} frames, median frame ${r.mid.toFixed(1)}ms, worst ${r.worst.toFixed(1)}ms); all runs ${runs.map((x) => x.fps.toFixed(1)).join(", ")} fps`);
  }
  await browser.close();
}
