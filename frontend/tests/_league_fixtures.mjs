/* The League's states as the API sends them ("Starlane Duel", docs/design-locks.md Phase 6),
 * built from the approved mock's data (.tmp/league/mock/data.js) so a harness and the shot
 * script see exactly the boards the mock was drawn from. Names are invented.
 *
 *   GET /api/leaderboard         boardFor(view)         the unfiltered board
 *   GET /api/leaderboard?role=   filteredBoard(view, r) one role's view, ranked within it
 *   GET /api/league/result       resultFor(view)        { result: null } or the flat result
 *   localStorage eyebot_league_seen  seenFor(view, nowMs)  my last visit's lane order, or null
 *
 * routeLeague(ctx, view) registers all three routes on a Playwright context (after mockApis, so
 * they win), and seedLeague(ctx, view, opts) seeds the device memory.
 *
 * Views: race hold safe slip small prism early summit monday promoted ember ember-hold
 * ember-early solar solar-hold, the overlays' boards loading peek filter prize held replay, and
 * the states the mock does not draw: hidden (a hidden viewer), solo (a pool of 1), empty,
 * error, and early-lead (early Monday with me first, so my own lane is in the zone).
 * Result-only views: held-nofield, held-nopool (no pool_final), held-gap and held-gap3 (a field
 * with a hole where the 2nd or 3rd hid since the close).
 * Self-contained on purpose: plain node imports it without a TypeScript loader. */

export const LEAGUES = ["Ember", "Volt", "Solar", "Nova", "Prism"];
export const MULTS = [1, 1.1, 1.25, 1.5, 2];

// [name, role, division, xp, level, streak, tile, rank_delta]
const COHORT = [
  ["Arjun Pillai", "OT", 3, 6120, 14, 21, "topper/cap", 2],
  ["Kavya Menon", "OA", 3, 5400, 12, 9, "outfit/cape", 0],
  ["Aisha Rahman", "OA", 2, 4820, 11, 7, "topper/bow", 1],
  ["Daniel Ong", "OT", 2, 4310, 10, 5, "topper/beanie", -1],
  ["Priya Nair", "PSA", 2, 3980, 9, 4, "accessory/bobaTea", 0],
  ["Mei Xin Chua", "OA", 2, 3640, 9, 12, null, 1],
  ["Marcus Tay", "OT", 2, 3210, 8, 6, "topper/catEars", 2],
  ["Siti Hajar", "OA", 2, 3150, 7, 4, "accessory/balloon", 1],
  ["Bryan Lee", "PSA", 3, 2900, 8, 3, "outfit/bowtie", null],
  ["Farid Abdullah", "OT", 1, 2760, 6, 4, "accessory/earmuffs", 3],
  ["Jun Hao Lim", "OT", 2, 2110, 6, 3, "topper/antenna", -2],
  ["Hui Min Goh", "OA", 1, 1880, 5, 2, "outfit/chefApron", 1],
  ["Student", "", 2, 1420, 4, 0, null, null],
  ["Rachel Koh", "OA", 2, 980, 4, 1, "accessory/bandage", -1],
  ["Nadia Yusof", "PSA", 1, 640, 3, 1, "outfit/astronaut", null],
  ["Wei Ling Tan", "OA", 1, 0, 2, 0, "topper/chefToque", null],
];
const EMBER = ["Ong Shu Ting", "Muhammad Irfan", "Clara Wee", "Lim Wei Jie", "Divya Krishnan", "Ethan Goh",
  "Nurul Huda", "Tan Jia Hui", "Rahul Menon", "Chloe Ang", "Haziq Rahman", "Lee Xin Yi", "Sarah Fernandez",
  "Ng Jun Wei", "Aqilah Salleh", "Joshua Tan", "Kavitha Raj", "Teo Hui Wen", "Amir Hamzah", "Nur Aisyah Binte Rahim",
  "Gabriel Lim", "Shalini Devi", "Koh Zhi Hao", "Farah Nadhirah", "Ryan Chua", "Yap Pei Shan", "Arif Iskandar",
  "Megan Sim", "Siva Kumar", "Low Kai Xuan", "Hannah Yeo", "Zul Hakim", "Natalie Chan", "Pooja Nair",
  "Chen Yu Xuan", "Ilyas Ahmad", "Grace Toh", "Vikram Singh", "Jasmine Lau", "Danish Aziz", "Elaine Foo"];
const TILES = ["topper/cap", "outfit/cape", "topper/bow", "topper/beanie", "accessory/bobaTea", null, "topper/catEars",
  "accessory/balloon", "outfit/bowtie", "accessory/earmuffs", "topper/antenna", "outfit/chefApron", "accessory/bandage",
  "outfit/astronaut", "topper/chefToque"];
const emberRows = (xpAt) => EMBER.map((n, i) => [n, ["OA", "OT", "PSA"][i % 3], 1, xpAt(i), 2 + (i % 5), i % 6,
  TILES[i % TILES.length], i % 4 === 0 ? null : (i % 3) - 1]);

/** A tile pick is how the board carries a library Eyecon; null draws Iris. */
const avatar = (tile) => (tile ? { portrait: tile } : null);

/** The mock's views that borrow another view's board. */
const ALIAS = { loading: "race", peek: "race", filter: "race", prize: "promoted", held: "monday", replay: "monday",
  hidden: "race", solo: "solo" };
export const VIEWS = ["race", "hold", "safe", "slip", "small", "prism", "early", "summit", "monday", "promoted",
  "ember", "ember-hold", "ember-early", "solar", "solar-hold", "loading", "peek", "filter", "prize", "held", "replay",
  "hidden", "solo", "empty", "error", "early-lead"];

/** My lane order on the last visit, for the views that call overtakes (the mock's LAST_SEEN). */
export const LAST_SEEN = {
  race: ["Aisha Rahman", "Daniel Ong", "Priya Nair", "Mei Xin Chua", "Jun Hao Lim", "Siti Hajar", "Marcus Tay", "Student", "Rachel Koh"],
};
const SEEN_VIEWS = ["race", "slip", "peek", "filter"];

function rowsFor(view) {
  const v = ALIAS[view] ?? view;
  let rows = COHORT.map((r) => [...r]);
  let you = "Siti Hajar";
  let division = 2;
  if (v === "hold") {
    you = "Priya Nair";
    rows = rows.map((r) => (r[0] === "Mei Xin Chua" ? [r[0], r[1], r[2], 3940, r[4], r[5], r[6], 1] : r));
  }
  if (v === "safe") you = "Daniel Ong";
  if (v === "slip") you = "Jun Hao Lim";
  if (v === "small") {
    rows = rows.map((r) => (r[2] === 3 ? [r[0], r[1], 4, r[0] === "Bryan Lee" ? 5150 : r[3], r[4], r[5], r[6], r[7]] : r));
    you = "Bryan Lee";
    division = 4;
  }
  if (v === "solo") {
    // A pool of 1: Bryan alone in Nova.
    rows = rows.map((r) => (r[0] === "Bryan Lee" ? [r[0], r[1], 4, r[3], r[4], r[5], r[6], r[7]] : r));
    you = "Bryan Lee";
    division = 4;
  }
  if (v === "prism") {
    rows = rows.map((r) => (r[2] === 2 || r[2] === 3 ? [r[0], r[1], 5, r[3], r[4], r[5], r[6], r[7]] : r));
    division = 5;
  }
  if (v === "early" || v === "early-lead") {
    const early = { "Aisha Rahman": 40, "Daniel Ong": 25, "Arjun Pillai": 30 };
    rows = rows.map((r) => [r[0], r[1], r[2], early[r[0]] ?? 0, r[4], r[5], r[6], null]);
    if (v === "early-lead") you = "Aisha Rahman";
  }
  if (v === "summit") {
    rows = rows.map((r) => (r[2] === 3 ? [r[0], r[1], 5, r[3], r[4], r[5], r[6], r[7]] : r));
    you = "Kavya Menon";
    division = 5;
  }
  if (v === "monday") rows = rows.map((r) => [r[0], r[1], r[2], 0, r[4], r[5], r[6], null]);
  if (v === "promoted") {
    rows = rows.map((r) => [r[0], r[1], r[0] === "Mei Xin Chua" ? 3 : r[2], 0, r[4], r[5], r[6], null]);
    you = "Mei Xin Chua";
    division = 3;
  }
  if (v.startsWith("ember")) {
    const early = v === "ember-early";
    rows = rows.concat(emberRows((i) => (early ? [80, 60, 45, 30, 20, 10][i] ?? 0 : i < 32 ? 3300 - i * 100 - (i % 3) * 17 : 0)));
    if (early) rows = rows.map((r) => (EMBER.includes(r[0]) ? [...r.slice(0, 7), null] : [r[0], r[1], r[2], 0, r[4], r[5], r[6], null]));
    you = v === "ember-hold" ? EMBER[2] : EMBER[19];
    division = 1;
  }
  if (v === "solar" || v === "solar-hold") {
    const up = ["Aisha Rahman", "Daniel Ong", "Priya Nair", "Mei Xin Chua", "Marcus Tay"];
    rows = rows.map((r) => (up.includes(r[0]) ? [r[0], r[1], 3, v === "solar-hold" && r[0] === "Daniel Ong" ? 4700 : r[3], r[4], r[5], r[6], r[7]] : r));
    you = v === "solar" ? "Marcus Tay" : "Aisha Rahman";
    division = 3;
  }
  // The server's order: (-Lumens, name). A hidden student has no row at all, not even their own.
  rows.sort((a, b) => b[3] - a[3] || a[0].localeCompare(b[0]));
  if (view === "hidden") rows = rows.filter((r) => r[0] !== you);
  return { rows, you, division };
}

const entryOf = ([name, role, division, xp, level, streak, tile, delta], i, you) => ({
  rank: i + 1, name, role, xp, xp_total: xp * 3 + 900, level, streak_days: streak,
  avatar_config: avatar(tile), is_you: name === you, division, rank_delta: delta,
});

function shape(entries, division, { hidden = false } = {}) {
  const pool = entries.filter((e) => e.division === division).length + (hidden ? 1 : 0);
  const promote = division >= 5 ? 0 : pool <= 1 ? 0 : Math.min(pool - 1, 3);
  return {
    entries, you_hidden: hidden, display_name: null, you_would_be_rank: hidden ? 8 : null,
    roles: ["OA", "OT", "PSA"], division, division_name: LEAGUES[division - 1],
    division_multiplier: MULTS[division - 1], division_multipliers: MULTS, pool_size: pool, promote_count: promote,
  };
}

/** GET /api/leaderboard for a view (the unfiltered board). null for "error" (send a 500). */
export function boardFor(view) {
  if (view === "error") return null;
  if (view === "empty") return shape([], 1);
  const { rows, you, division } = rowsFor(view);
  return shape(rows.map((r, i) => entryOf(r, i, you)), division, { hidden: view === "hidden" });
}

/** GET /api/leaderboard?role=R: one role's students, ranked within the role; the league fields
 *  still describe the viewer's real league (the router note). */
export function filteredBoard(view, role) {
  const full = boardFor(view);
  if (!full) return null;
  const entries = full.entries.filter((e) => e.role === role).map((e, i) => ({ ...e, rank: i + 1 }));
  return { ...full, entries };
}

const SGT = 8 * 3600_000;
/** The SGT Monday that starts the week `nowMs` is in, "YYYY-MM-DD" (league.ts weekKey). */
export function weekKey(nowMs) {
  const d = new Date(nowMs + SGT);
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back)).toISOString().slice(0, 10);
}
/** The SGT calendar day, "YYYY-MM-DD" (league.ts sgtDay). */
export const sgtDay = (nowMs) => new Date(nowMs + SGT).toISOString().slice(0, 10);

/** eyebot_league_seen for a view: my league's order on the last visit, or null (a first visit
 *  makes no call). `ageMs` sets how old the snapshot is: over a day reads "Since <weekday>". */
export function seenFor(view, nowMs = Date.now(), ageMs = 2 * 3600_000) {
  if (!SEEN_VIEWS.includes(view)) return null;
  const { division } = rowsFor(view);
  return { week: weekKey(nowMs), division, order: LAST_SEEN.race, at: nowMs - ageMs };
}

// Last week's final field in Volt, for the Monday replay. Hidden students are already left out.
const LAST_WEEK = [
  ["Aisha Rahman", 5210, "topper/bow"], ["Daniel Ong", 4630, "topper/beanie"], ["Mei Xin Chua", 3980, null],
  ["Priya Nair", 3720, "accessory/bobaTea"], ["Marcus Tay", 3105, "topper/catEars"], ["Siti Hajar", 2840, "accessory/balloon"],
  ["Jun Hao Lim", 2260, "topper/antenna"], ["Student", 1500, null], ["Rachel Koh", 760, "accessory/bandage"],
];
/** Volt's size when it closed: the card's "of 9". The field can be shorter (a student who hid
 *  since is left out, and the server caps it), so the card must never count the field. */
const POOL_FINAL = LAST_WEEK.length;
/** The field keeps each rank_final as the league closed, so a student who hid leaves a hole. */
const fieldFor = (me, hid = []) => LAST_WEEK.map(([name, xp, tile], i) => ({
  name, rank_final: i + 1, xp_final: xp, outcome: i < 3 ? "promoted" : "held", is_you: name === me, avatar_config: avatar(tile),
})).filter((r) => !hid.includes(r.name));
/** A Monday a week ago, so the card's eyebrow reads "Week of …". */
const lastWeekStart = (nowMs) => weekKey(nowMs - 7 * 86_400_000);
/** Who hid since the close, per result view: the 2nd (a hole inside the promoted three) or the
 *  3rd (a hole right after them). */
const HID = { "held-gap": ["Daniel Ong"], "held-gap3": ["Mei Xin Chua"] };

/** GET /api/league/result for a view: prize (promoted, with the field), held and replay (6th,
 *  with the field), held-nofield (no field: no replay, card only), held-nopool (the field but no
 *  pool_final), held-gap and held-gap3 (a field with a hole); { result: null } otherwise. */
export function resultFor(view, nowMs = Date.now()) {
  const week_start = lastWeekStart(nowMs);
  if (view === "prize") {
    return { week_start, outcome: "promoted", rank_final: 3, xp_final: 3980, from_division_name: "Volt",
      to_division_name: "Solar", pool_final: POOL_FINAL, field: fieldFor("Mei Xin Chua") };
  }
  if (["held", "replay", "held-nofield", "held-nopool", "held-gap", "held-gap3"].includes(view)) {
    return { week_start, outcome: "held", rank_final: 6, xp_final: 2840, from_division_name: "Volt",
      to_division_name: "Volt", ...(view === "held-nopool" ? {} : { pool_final: POOL_FINAL }),
      ...(view === "held-nofield" ? {} : { field: fieldFor("Siti Hajar", HID[view] ?? []) }) };
  }
  return { result: null };
}

/** The views whose cohort list opens on a role tab. */
export const FILTER_ROLE = { filter: "OA" };

/** Register the League's routes for `view` on a Playwright context (after mockApis). Loading
 *  holds the board back for `holdMs`, so the skeleton can be shot. */
export async function routeLeague(ctx, view, { holdMs = 60_000, nowMs = Date.now() } = {}) {
  const json = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
  await ctx.route("**/api/leaderboard**", async (r) => {
    if (r.request().method() === "POST") return r.fulfill(json({ ok: true }));
    if (view === "error") return r.fulfill(json({ detail: "boom" }, 500));
    if (view === "loading") await new Promise((res) => setTimeout(res, holdMs));
    const role = new URL(r.request().url()).searchParams.get("role");
    return r.fulfill(json(role ? filteredBoard(view, role) : boardFor(view)));
  });
  await ctx.route("**/api/league/result", (r) => r.fulfill(json(resultFor(view, nowMs))));
  await ctx.route("**/api/league/result/seen", (r) => r.fulfill(json({ ok: true })));
}

/** Seed the device memory for `view`: the last-seen order, and (unless `opening`) today's
 *  opening as already played, so the screen comes straight to rest. */
export async function seedLeague(ctx, view, { opening = false, nowMs = Date.now(), ageMs } = {}) {
  const seen = seenFor(view, nowMs, ageMs);
  await ctx.addInitScript(([s, day, played]) => {
    try {
      if (s) localStorage.setItem("eyebot_league_seen", JSON.stringify(s));
      else localStorage.removeItem("eyebot_league_seen");
      if (played) localStorage.setItem("eyebot_league_opening", day);
    } catch { /* storage off */ }
  }, [seen, sgtDay(nowMs), !opening]);
}
