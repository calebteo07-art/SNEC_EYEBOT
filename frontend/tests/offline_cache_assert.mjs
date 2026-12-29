/* The offline cache really fills.
 *
 * public/sw.js used to clone a file's answer after the cache had opened. By then the page had
 * often read it, clone() threw, nothing was kept and nothing was logged, so "works offline" was
 * down to a race. This runs the real service worker (the other harnesses switch it off), loads
 * sign-in under it, and compares what the page fetched with what the cache holds. Then it cuts
 * the network and loads the page again.
 *
 * Next's page data (?_rsc=) must never be kept: it belongs to one build.
 *
 * Run: node frontend/tests/offline_cache_assert.mjs [base] */
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
let failed = 0;
const check = (cond, msg, got) => { if (cond) console.log("PASS:", msg); else { failed += 1; console.error(`FAIL: ${msg}${got === undefined ? "" : ` (${JSON.stringify(got)})`}`); } };

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "allow", reducedMotion: "reduce" });
const page = await ctx.newPage();
await page.goto(base + "/", { waitUntil: "load", timeout: 120_000 });
await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 30_000 });

/* A visit under the worker. */
await page.goto(base + "/", { waitUntil: "load" });
await page.locator("#email").waitFor({ timeout: 30_000 });
const cached = () => page.evaluate(async () => {
  const names = await caches.keys();
  const urls = (await Promise.all(names.map(async (n) => (await (await caches.open(n)).keys()).map((r) => r.url)))).flat();
  return { names, urls };
});
const fetched = await page.evaluate(() => [...new Set(performance.getEntriesByType("resource").map((r) => r.name))]
  .filter((u) => u.startsWith(location.origin) && !new URL(u).pathname.startsWith("/api/") && !u.includes("_rsc=") && !u.endsWith("/sw.js")));
let missing = fetched;
for (let i = 0; i < 20 && missing.length; i += 1) {
  const { urls } = await cached();
  missing = fetched.filter((u) => !urls.includes(u));
  if (missing.length) await page.waitForTimeout(250);
}
const { names, urls } = await cached();
check(fetched.length >= 10, "sign-in fetched its files under the worker", fetched.length);
check(missing.length === 0, `every one of its ${fetched.length} files is in the cache`, missing.slice(0, 5));
check(names.length === 1, "there is one cache: the old one was purged", names);
check(!urls.some((u) => u.includes("_rsc=") || new URL(u).pathname.startsWith("/api/")), "it holds no page data and no API answer");

/* And with no network at all. */
await ctx.setOffline(true);
await page.goto(base + "/", { waitUntil: "load" }).catch(() => {});
check(await page.locator("#email").waitFor({ timeout: 15_000 }).then(() => true, () => false), "offline, sign-in still opens");
check(await page.evaluate(() => { const i = document.querySelector(".login-eye img"); return !!i && i.complete && i.naturalWidth > 0; }), "with its picture");
check(await page.evaluate(() => getComputedStyle(document.querySelector(".login-card")).position) === "relative", "and its styles");

await b.close();
if (failed) { console.error(`\n${failed} offline-cache check(s) failed`); process.exit(1); }
console.log("\noffline_cache_assert: all passed");
