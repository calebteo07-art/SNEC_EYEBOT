/* Screenshots of Home (the game lobby) on the four gate viewports, on a mocked payload.
   Not a gate: this is the "does it READ as a world-class game" half that numbers cannot
   answer, and the pictures the self-critique rounds are scored against.

   Run:  node frontend/tests/_home_shot.mjs [base] [outDir] [state]
   state: default | done (every quest claimed, chest spent) | unknown (both reads fail) |
          first (a brand-new student) | boost (a live boost and a streak at risk) */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { student, seededContext, J, progress } from "./_mocks.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
const out = process.argv[3] ?? ".tmp/home-shots";
const state = process.argv[4] ?? "default";
mkdirSync(out, { recursive: true });

const quests = (over = {}) => [
  { kind: "adaptive", title: "Clear 2 decks in Distance Visual Acuity", metric: "topic:distance_va", target: 2, reward_xp: 40, progress: 1, complete: false, claimed: false },
  { kind: "breadth", title: "Run 1 OSCE station", metric: "osce", target: 1, reward_xp: 30, progress: 1, complete: true, claimed: false },
  { kind: "stretch", title: "Earn 150 XP today", metric: "xp", target: 150, reward_xp: 50, progress: 85, complete: false, claimed: false },
].map((q) => ({ ...q, ...over }));

const HOME = {
  default: { quests: quests(), chest: { claimed: false, key: "xp2x", label: "Double Lumens for an hour" },
    boost: { multiplier: 1, until: null }, league: { rank: 5, pool_size: 10, promote_count: 3, division_name: "Volt", xp_to_promotion: 430 } },
  done: { quests: quests({ complete: true, claimed: true }).map((q) => ({ ...q, progress: q.target })), chest: { claimed: true, key: "xp2x", label: "Double Lumens for an hour" },
    boost: { multiplier: 1, until: null }, league: { rank: 2, pool_size: 10, promote_count: 3, division_name: "Solar", xp_to_promotion: 0 } },
  first: { quests: quests({ progress: 0, complete: false }), chest: { claimed: false, key: "xp2x", label: "x" },
    boost: { multiplier: 1, until: null }, league: null },
  boost: { quests: quests(), chest: { claimed: false, key: "xp2x", label: "x" },
    boost: { multiplier: 2, until: new Date(Date.now() + 18 * 60_000).toISOString() },
    league: { rank: 9, pool_size: 10, promote_count: 3, division_name: "Ember", xp_to_promotion: 1280 } },
};
const PROGRESS = {
  default: { ...progress, coins_earned: 2480 },
  done: { ...progress, coins_earned: 12480, level: 12, xp: 5890, streak_detail: { ...progress.streak_detail, current: 14, done_today: true } },
  first: { ...progress, coins_earned: 0, level: 1, xp: 0, xp_today: 0, streak: 0,
    streak_detail: { ...progress.streak_detail, current: 0, best: 0, freezes: 0, tier: "", next_tier: "First Light", to_next: 3,
      week: progress.streak_detail.week.map((d) => (d.state === "done" ? { ...d, state: "upcoming" } : d)) } },
  boost: { ...progress, coins_earned: 2480 },
};

const VIEWPORTS = [
  { tag: "laptop", width: 1440, height: 900 },
  { tag: "phone", width: 390, height: 844, coarse: true },
  { tag: "phone-landscape", width: 844, height: 390, coarse: true },
  { tag: "tablet", width: 820, height: 1180, coarse: true },
];

const b = await chromium.launch();
for (const vp of VIEWPORTS) {
  const ctx = await seededContext(b, base, student, { width: vp.width, height: vp.height },
    vp.coarse ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {});
  if (state === "unknown") {
    await ctx.route("**/api/home", (r) => r.fulfill(J({ error: "down" }, 500)));
    await ctx.route("**/api/progress", (r) => r.fulfill(J({ error: "down" }, 500)));
  } else {
    await ctx.route("**/api/home", (r) => r.fulfill(J(HOME[state])));
    await ctx.route("**/api/progress", (r) => r.fulfill(J(PROGRESS[state])));
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base + "/homepage", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(state === "unknown" ? 4500 : 3200); // past the wave, into the idle pose
  const file = `${out}/home-${state}-${vp.tag}.png`;
  await page.screenshot({ path: file });
  if (vp.coarse && vp.height > vp.width) await page.screenshot({ path: file.replace(".png", "-full.png"), fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log(`${vp.tag}: ${file}  overflow=${overflow}px  errors=${errors.length}${errors.length ? " " + errors.slice(0, 3).join(" | ") : ""}`);
  await ctx.close();
}
await b.close();
