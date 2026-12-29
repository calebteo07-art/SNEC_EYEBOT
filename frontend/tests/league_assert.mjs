/* The League gate ("Starlane Duel", docs/design-locks.md, The League Phase 6, locked
   2026-12-16). The pure decisions (the lane window and scale, the chase, the threat, the
   overtakes, every string) are league_logic.mjs's. This drives the built screen in a real
   browser against a mocked /api and holds it to what only a browser can show:

     AC1   one h1; exactly one gold key, to /flashcards; on a phone it clears the tab bar.
     AC2   at most 9, 7 and 5 lanes (laptop, phone, phone under 760 px tall); mine and my
           rival's always shown; every fold says how many ships it hides.
     AC3   the zone as drawn: every ship in the zone (mine and my rival's included) has its nose
           past the warp line, nobody else reaches it, no lane is drawn ahead of the one above.
     AC4   no ship past the warp line at Monday 00:00; early Monday's zone holds only scorers.
     AC5-6 the gap chip and the threat (chip, comms and lock agree) in every duel state.
     AC7   the overtake call, and exactly when the device's snapshot is written.
     AC8   the cohort: rows, # ranks, medals, a filtered list renumbered with no movement marks,
           44 px rows on a phone.
     AC9   a role tab changes nothing in the duel, comms or lanes.
     AC10  the clock counts to Monday 00:00 SGT, whatever the device's time zone.
     AC11  an error shows the error plate alone; loading claims no number, rival or league.
     AC12  staff read "Student", everywhere they appear.
     AC13  the fit: four phone sizes in the 14 measured states, every lane in view at
           1440 x 900, my lane at 1366 x 768, nothing scrolls sideways; and a tablet's coarse
           pointer (44 px controls, a run wider than 300 px).
     AC17  the full opening once a day, from its first frame and on the fresh board, never on a
           board cached from an earlier visit; the settle on a later visit; the settled frame at
           once under reduced motion; no place number, gap or call before the swaps land.
     AC18  Iris's line never truncates.
     AC19  the Monday result: only on /leaderboard and /homepage, sealed once, never "held",
           "6th of 9" from the server's pool_final (never the field's length); the replay with
           a hole in the field, Skip, and no replay without the server's field.
     AC21  one live region: empty at mount, given Iris's call once, as one change, by the time
           the screen settles, then left alone; a screen-reader line on every lane; the rival
           opens their card.

   The boards are _league_fixtures.mjs (the approved mock's states). The page's clock is pinned
   to Wednesday 16 Dec 2026, 18:30 SGT, so the week, the round clock and the snapshot are
   fixed. The HUD is the mock's (today's streak kept, so no "save your streak" ticker), the HUD
   the lock's fit was measured under; one sweep puts the ticker back. ⚠ An empty sweep reads
   green: counts are asserted exactly, never "at least one".

   Run:  node frontend/tests/league_assert.mjs [base]
*/
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { J, student, progress, mockApis, seededContext } from "./_mocks.mjs";
import { LEAGUES, boardFor, filteredBoard, resultFor, seenFor, sgtDay, weekKey } from "./_league_fixtures.mjs";
import { covered, cut, onLaptops } from "./_laptops.mjs";

const base = process.argv[2] ?? `http://127.0.0.1:${process.env.HARNESS_PORT ?? 3000}`;
let failed = 0;
let passed = 0;
const ok = (m) => { passed++; console.log("PASS:", m); };
const bad = (m) => { failed++; console.error("FAIL:", m); };
const check = (cond, m, detail = "") => (cond ? ok(m) : bad(`${m}${detail ? ` (${detail})` : ""}`));
const T = (id) => `[data-testid="${id}"]`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const squash = (s) => (s ?? "").replace(/\s+/g, " ").trim();

/* Wednesday 16 Dec 2026, 18:30 SGT: 4 days 5 hours 30 minutes before the week closes at Monday
   00:00, so the clock reads "4d 05h" for the whole run, however long it takes. */
const NOW = Date.UTC(2026, 11, 16, 10, 30);
/* Sunday 20 Dec 2026, 22:14:30 SGT: 1 hour 45 minutes 30 seconds left. */
const SUNDAY_LATE = Date.UTC(2026, 11, 20, 14, 14, 30);
/* Monday 21 Dec 2026, 09:00 SGT: a new week, everyone back on the grid. */
const MONDAY_9 = Date.UTC(2026, 11, 21, 1, 0);
const WEEK = weekKey(NOW);
const SEEN_KEY = "eyebot_league_seen";
const OPENING_KEY = "eyebot_league_opening";
/* The offline cache's buster, read from the app so a bump never quietly empties the seed. */
const BUSTER = /PERSIST_SCHEMA_VERSION = "([^"]+)"/.exec(readFileSync(new URL("../src/lib/queryClient.ts", import.meta.url), "utf8"))?.[1];
/* The mock's HUD: today's streak kept, 12 days. */
const KEPT = { ...progress, streak: 12, streak_detail: { ...progress.streak_detail, current: 12, done_today: true } };

const LAPTOP = { width: 1440, height: 900 };
const LAPTOP_SHORT = { width: 1366, height: 768 };
const PHONES = [{ width: 390, height: 844 }, { width: 390, height: 664 }, { width: 360, height: 640 }, { width: 320, height: 700 }];
const TABLETS = [{ width: 1180, height: 820 }, { width: 1024, height: 768 }];
const FIT_STATES = ["race", "hold", "safe", "slip", "small", "prism", "summit", "early", "monday", "ember", "ember-hold",
  "ember-early", "solar", "solar-hold"];
const at = (s) => `${s.width}x${s.height}`;

/* My league's lane order in a view, as the server sends it. */
const leagueOf = (view) => {
  const d = boardFor(view);
  return d.entries.filter((e) => e.division === d.division);
};
const VOLT = leagueOf("race").map((e) => e.name);
/* How many ships sit past the warp line: the top P, and only those who have scored. */
const zoneOf = (view) => Math.min(boardFor(view).promote_count, leagueOf(view).filter((e) => e.xp > 0).length);

/* The page's clock, pinned to `t0` and ticking from there, with the check-in gate's "today"
   moved with it (seededContext stamps the real today, which would send Home to /checkin). */
function pinClock(t0) {
  const Real = Date;
  const off = t0 - Real.now();
  function Pinned(...a) {
    if (!new.target) return new Real(Real.now() + off).toString();
    return a.length ? Reflect.construct(Real, a) : new Real(Real.now() + off);
  }
  Pinned.prototype = Real.prototype;
  Pinned.now = () => Real.now() + off;
  Pinned.UTC = Real.UTC;
  Pinned.parse = Real.parse;
  globalThis.Date = Pinned;
  try { localStorage.setItem("eyebot_checkin_date", new Pinned(Pinned.now() + 8 * 3600_000).toISOString().slice(0, 10)); } catch { /* storage off */ }
}

/* What the screen did, as it did it: every data-phase (with the time and the lanes it showed),
   every write of the lane snapshot (with the phase at that moment), every text the live region
   held, every lane and duel line it ever rendered, and one entry per frame (phase, real lanes on
   screen, and how far the opening's first sweep had run). */
function recorder() {
  window.__phases = [];
  window.__seenWrites = [];
  window.__replayed = false;
  window.__live = [];
  window.__frames = [];
  const lanesEver = new Set();
  const duelEver = new Set();
  const hudEver = new Set();
  window.__ever = () => ({ lanes: [...lanesEver], duel: [...duelEver], hud: [...hudEver] });
  const root = () => document.querySelector('[data-testid="league-root"]');
  const phase = () => root()?.getAttribute("data-phase") ?? null;
  const laneLines = () => [...document.querySelectorAll('[data-testid="league-lane"] > .gm-sr')].map((l) => l.textContent);
  // What a screen reader gets from an element: aria-hidden subtrees left out.
  const spoken = (el) => {
    let s = "";
    const walk = (n) => {
      for (const c of n.childNodes) {
        if (c.nodeType === 3) s += c.data;
        else if (c.nodeType === 1 && c.getAttribute("aria-hidden") !== "true") walk(c);
      }
    };
    walk(el);
    return s.replace(/\s+/g, " ").trim();
  };
  let last;
  let liveEl = null;
  let liveText = null;
  const note = () => {
    const ph = phase();
    if (ph !== last) {
      last = ph;
      const said = document.querySelector('.du-panel [role="status"]');
      window.__phases.push([ph, Math.round(performance.now()), laneLines(), Math.round(performance.timeOrigin + performance.now()), said ? spoken(said) : null]);
    }
    if (document.querySelector('[data-testid="league-replay"]')) window.__replayed = true;
    const live = document.querySelector('.du-panel [role="status"]');
    if (live !== liveEl) {
      liveEl = live;
      liveText = live ? spoken(live) : null;
      if (live) window.__live.push({ mount: true, text: liveText, phase: ph, busy: root()?.getAttribute("aria-busy") === "true" });
    } else if (live) {
      const t = spoken(live);
      if (t !== liveText) { liveText = t; window.__live.push({ mount: false, text: t, phase: ph }); }
    }
    for (const l of laneLines()) lanesEver.add(l);
    const d = document.querySelector('[data-testid="league-duel"] > .gm-sr');
    if (d) duelEver.add(d.textContent);
    const hud = document.querySelector('[data-testid="hud-lumens"] .gm-sr');
    if (hud) hudEver.add(hud.textContent);
  };
  new MutationObserver(note).observe(document, { subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: ["data-phase", "data-testid", "aria-busy"] });
  const t0 = performance.now();
  const frame = () => {
    const half = document.querySelector('.du-half[data-side="you"]');
    const a = half?.getAnimations().find((x) => x.animationName === "du-from-left");
    window.__frames.push([Math.round(performance.now()), phase(), document.querySelectorAll('[data-testid="league-lane"]').length,
      a ? Math.round(Number(a.currentTime)) : null]);
    if (performance.now() - t0 < 12_000) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (k === "eyebot_league_seen" && this === window.localStorage) window.__seenWrites.push({ phase: phase(), v });
    return set.call(this, k, v);
  };
}

/* seededContext without its offline-cache wipe, for the runs that seed that cache themselves. */
async function cachedContext(b, size, extra) {
  const ctx = await b.newContext({ viewport: size, ...extra });
  await ctx.addInitScript((u) => {
    if (navigator.serviceWorker) navigator.serviceWorker.register = () => Promise.resolve({ scope: "/" });
    localStorage.setItem("eyebot_user_v1", JSON.stringify(u));
    localStorage.setItem("eyebot_tour_seen", "true");
  }, student);
  await ctx.addCookies([{ name: "eyebot_token", value: "pw-harness", domain: new URL(base).hostname, path: "/" }]);
  await mockApis(ctx, student);
  return ctx;
}

/** A student's browser at `size`, with the League's routes answering from `s.view` and
 *  `s.result`, so one context can walk through many states. `s.delay` holds the board read back
 *  (and stamps when it went out, `s.servedAt`), `s.progressDelay` the HUD's. */
async function boot(b, { size = LAPTOP, coarse = false, now = NOW, reduced = false, tz, ticker = false, cache = false } = {}) {
  const extra = {
    ...(coarse ? { hasTouch: true, isMobile: true } : {}),
    reducedMotion: reduced ? "reduce" : "no-preference",
    ...(tz ? { timezoneId: tz } : {}),
  };
  const ctx = cache ? await cachedContext(b, size, extra) : await seededContext(b, base, student, size, extra);
  const s = { view: "race", result: null, now, resultGets: 0, seenPosts: [], held: [], delay: 0, servedAt: [], progressDelay: 0 };
  await ctx.addInitScript(pinClock, now);
  await ctx.addInitScript(recorder);
  if (!ticker) {
    await ctx.route("**/api/progress", async (r) => {
      if (s.progressDelay) await new Promise((res) => setTimeout(res, s.progressDelay));
      try { await r.fulfill(J(KEPT)); } catch { /* the page has gone */ }
    });
  }
  await ctx.route("**/api/leaderboard**", async (r) => {
    if (r.request().method() !== "GET") return r.fulfill(J({ ok: true }));
    if (s.view === "error") return r.fulfill(J({ detail: "boom" }, 500));
    if (s.view === "malformed") return r.fulfill(J({}));
    if (s.view === "loading") {
      // Held until the harness lets go, so the skeleton stays up as long as it is read.
      await new Promise((res) => s.held.push(res));
      try { await r.fulfill(J(boardFor("race"))); } catch { /* the page has gone */ }
      return;
    }
    const role = new URL(r.request().url()).searchParams.get("role");
    if (s.delay) await new Promise((res) => setTimeout(res, s.delay));
    try {
      await r.fulfill(J(role ? filteredBoard(s.view, role) : boardFor(s.view)));
      if (!role) s.servedAt.push(Date.now());
    } catch { /* the page has gone */ }
  });
  await ctx.route("**/api/league/result", (r) => {
    s.resultGets++;
    return r.fulfill(J(s.result ? resultFor(s.result, s.now) : { result: null }));
  });
  await ctx.route("**/api/league/result/seen", (r) => {
    s.seenPosts.push(r.request().postData() ?? "");
    return r.fulfill(J({ ok: true }));
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  // Same origin, so the device memory can be set before the screen first loads.
  await page.goto(base + "/brand/iris.png", { timeout: 120_000 });
  return { ctx, page, s, errors };
}

/** Load /leaderboard in `view` with the device remembering `seen` (my last lane order, or
 *  null for a first visit) and, when `played`, today's opening as already played. */
async function open(env, view, { seen = seenFor(view, env.s.now), played = true, settle = true, path = "/leaderboard" } = {}) {
  env.s.view = view;
  await env.page.evaluate(([k1, k2, sn, day]) => {
    if (sn) localStorage.setItem(k1, JSON.stringify(sn)); else localStorage.removeItem(k1);
    if (day) localStorage.setItem(k2, day); else localStorage.removeItem(k2);
  }, [SEEN_KEY, OPENING_KEY, seen, played ? sgtDay(env.s.now) : null]);
  await env.page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 120_000 });
  if (settle) await env.page.waitForSelector(`${T("league-root")}[data-phase="settled"]`, { timeout: 60_000 });
}
const phases = (page) => page.evaluate(() => window.__phases.filter(([p]) => p !== null));
/* "hold" and "wait" hold the first frame still until the fresh board is in (before the opening
   and before the settle); the motion is what follows them. */
const moving = (ph) => ph.filter(([p]) => p !== "hold" && p !== "wait");
const stored = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);

/** Write the app's offline query cache, as the persister would have left it after an earlier
 *  visit at `atMs` (the page's pinned clock): `[queryKey, data]` pairs. */
async function seedCache(page, atMs, queries) {
  const q = ([queryKey, data]) => ({
    queryKey, queryHash: JSON.stringify(queryKey),
    state: { data, dataUpdateCount: 1, dataUpdatedAt: atMs, error: null, errorUpdateCount: 0, errorUpdatedAt: 0,
      fetchFailureCount: 0, fetchFailureReason: null, fetchMeta: null, isInvalidated: false, status: "success", fetchStatus: "idle" },
  });
  const value = JSON.stringify({ buster: BUSTER, timestamp: atMs, clientState: { mutations: [], queries: queries.map(q) } });
  await page.evaluate(async (v) => {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open("eyebot", 1);
      r.onupgradeneeded = () => {
        if (!r.result.objectStoreNames.contains("qcache")) r.result.createObjectStore("qcache");
        if (!r.result.objectStoreNames.contains("syncQueue")) r.result.createObjectStore("syncQueue", { autoIncrement: true });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    await new Promise((res, rej) => {
      const tx = db.transaction("qcache", "readwrite");
      tx.objectStore("qcache").put(v, "EYEBOT_QUERY_CACHE");
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  }, value);
}

/* ── In-page readers ── */
const READ = () => {
  const q = (sel) => document.querySelector(sel);
  const box = (el) => el.getBoundingClientRect();
  // The warp line is the run's ::before: a 6 px dashed stripe from its left edge, 3 px back.
  const lineOf = (run) => {
    const cs = getComputedStyle(run, "::before");
    if (cs.display === "none" || cs.content === "none") return null;
    return box(run).left + parseFloat(cs.left) + parseFloat(cs.marginLeft) + 3;
  };
  const lanes = [...document.querySelectorAll('[data-testid="league-lane"]')].map((l) => {
    const ship = l.querySelector(".du-ship");
    const run = l.querySelector(".du-run");
    return {
      lane: Number(l.dataset.lane), kind: l.dataset.kind, mine: l.getAttribute("aria-current") === "true",
      threat: l.hasAttribute("data-threat"), top: box(l).top, bottom: box(l).bottom,
      sr: l.querySelector(":scope > .gm-sr")?.textContent ?? "", pos: l.querySelector(".du-tag__pos")?.textContent ?? "",
      name: l.querySelector(".du-tag__nm")?.textContent ?? "",
      nose: ship ? box(ship).right : null, lineX: run ? lineOf(run) : null, run: run ? box(run).width : 0,
    };
  });
  const gold = [...document.querySelectorAll(".gm-key--gold")]
    .filter((k) => k.getClientRects().length && !k.closest("dialog:not([open]), [hidden], [inert]"));
  const key = q('[data-testid="league-key"]');
  const nav = q(".gm-nav");
  const comms = q('[data-testid="league-comms"]');
  const p = comms?.querySelector("p");
  let iris = null;
  if (p) {
    const cs = getComputedStyle(p);
    const lh = parseFloat(cs.lineHeight);
    iris = {
      text: p.textContent.replace(/^Iris: /, ""), sh: p.scrollHeight, ch: p.clientHeight, lines: Math.round(p.clientHeight / lh),
      clamp: cs.webkitLineClamp, ellipsis: cs.textOverflow === "ellipsis",
      inside: box(p).top >= box(comms).top - 1 && box(p).bottom <= box(comms).bottom + 1,
    };
  }
  const chip = q('[data-testid="league-chip"]');
  return {
    h1: [...document.querySelectorAll("h1")].map((h) => h.textContent),
    lanes, folds: [...document.querySelectorAll('[data-testid="league-fold"]')].map((f) => f.textContent.trim()),
    gold: gold.map((k) => k.dataset.testid ?? k.textContent.trim()),
    key: key ? { top: box(key).top, bottom: box(key).bottom, href: key.getAttribute("href") } : null,
    navTop: nav ? box(nav).top : innerHeight, vh: innerHeight,
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    iris, comms: comms ? { threat: comms.hasAttribute("data-threat"), tag: comms.querySelector(".du-comms__tag")?.textContent ?? "",
      alert: !!comms.querySelector(".du-comms__alert") } : null,
    duel: !!q('[data-testid="league-duel"]'), rival: !!q('[data-testid="league-rival"]'),
    rivalLabel: q('[data-testid="league-rival"]')?.getAttribute("aria-label") ?? null,
    duelSr: q('[data-testid="league-duel"] > .gm-sr')?.textContent ?? null,
    them: { name: q('.du-bar[data-side="them"] .du-bar__who b')?.textContent ?? null, tag: q('.du-bar[data-side="them"] .du-bar__who span')?.textContent ?? null },
    chip: chip ? { num: chip.querySelector("b")?.textContent ?? null, word: chip.querySelector("span")?.textContent ?? null,
      threat: chip.hasAttribute("data-threat"), hold: chip.dataset.kind === "hold" } : null,
    warp: q('[data-testid="league-warpline"]')?.textContent.replace(/\s+/g, " ").trim() ?? null,
    warpNear: q('[data-testid="league-warpline"]')?.hasAttribute("data-near") ?? false,
  };
};
const COHORT = () => {
  const list = document.querySelector('[data-testid="league-cohort"] .du-res');
  const lr = list?.getBoundingClientRect();
  return {
    head: document.querySelector('[data-testid="league-cohort"] .du-cohort__head span')?.textContent ?? "",
    rows: [...document.querySelectorAll('[data-testid="cohort-row"]')].map((b) => {
      const r = b.getBoundingClientRect();
      return {
        name: b.querySelector(".du-row__nm > span")?.textContent ?? "",
        medal: b.querySelector(".du-medal")?.getAttribute("data-place") ?? null,
        rank: b.querySelector(".du-res__rk")?.textContent.replace("No place yet", "").trim() ?? null,
        league: b.querySelector(".du-row__lg")?.textContent ?? "",
        you: b.hasAttribute("data-you"), youTag: !!b.querySelector(".du-row__you"), h: r.height,
        moves: b.querySelectorAll(".du-mv").length,
        inList: lr ? r.top >= lr.top - 1 && r.bottom <= lr.bottom + 1 : null,
      };
    }),
    folds: document.querySelectorAll('[data-testid="league-cohort"] .du-res__fold').length,
    tabs: [...document.querySelectorAll('[data-testid="cohort-tab"]')].map((t) => ({
      text: t.textContent.replace(/\s+/g, " ").trim(), on: t.getAttribute("aria-selected") === "true", h: t.getBoundingClientRect().height })),
    all: document.querySelector('[data-testid="cohort-all"]')?.textContent.trim() ?? null,
    scrollTop: list?.scrollTop ?? 0,
  };
};
/* The duel, comms and lanes as a student and a screen reader get them: a role tab must leave
   every one of these exactly as it was. */
const RACE = () => {
  const text = (sel) => document.querySelector(sel)?.textContent ?? null;
  return {
    duel: text('[data-testid="league-duel"]'),
    rival: document.querySelector('[data-testid="league-rival"]')?.getAttribute("aria-label") ?? null,
    chip: document.querySelector('[data-testid="league-chip"]')?.outerHTML ?? null,
    comms: text('[data-testid="league-comms"]'),
    threat: document.querySelector('[data-testid="league-comms"]')?.hasAttribute("data-threat") ?? null,
    lanes: [...document.querySelectorAll('[data-testid="league-lane"]')].map((l) =>
      [l.dataset.lane, l.dataset.kind, l.getAttribute("aria-current"), l.hasAttribute("data-threat"), l.textContent]),
    folds: text('[data-testid="league-lanes"]'),
  };
};
/* Every word a student or a screen reader can meet: text, minus scripts, plus labels. */
const WORDS = () => {
  const body = document.body.cloneNode(true);
  body.querySelectorAll("script, style, template, noscript").forEach((n) => n.remove());
  const labels = [...document.querySelectorAll("[aria-label], [title], [alt], [aria-description], [placeholder]")]
    .flatMap((el) => ["aria-label", "title", "alt", "aria-description", "placeholder"].map((a) => el.getAttribute(a) ?? ""));
  return `${document.body.innerText}\n${body.textContent}\n${labels.join("\n")}`;
};

/** AC3 as drawn: the nose of every ship in the zone is past the warp line, every other nose is
 *  short of it, and no lane is drawn ahead of the lane above it. `lanes` carry lane, kind, nose
 *  and the line's x (null where there is no line). */
function drawnProblems(lanes, zone) {
  const p = [];
  for (const l of lanes) {
    if (l.lineX === null || l.nose === null) continue;
    if (l.lane <= zone && l.nose <= l.lineX + 0.5) {
      p.push(`lane ${l.lane} (${l.kind}) is in the zone but its ship stops at ${Math.round(l.nose)}, short of the warp line at ${Math.round(l.lineX)}`);
    }
    if (l.lane > zone && l.nose > l.lineX + 0.5) {
      p.push(`lane ${l.lane} (${l.kind}) is out of the zone but its ship reaches ${Math.round(l.nose)}, past the warp line at ${Math.round(l.lineX)}`);
    }
  }
  const byLane = [...lanes].filter((l) => l.nose !== null).sort((a, b) => a.lane - b.lane);
  for (let i = 1; i < byLane.length; i++) {
    if (byLane[i].nose > byLane[i - 1].nose + 1) p.push(`lane ${byLane[i].lane} is drawn ahead of lane ${byLane[i - 1].lane}`);
  }
  return p;
}

/** What breaks the fit in one state at one size (AC1, AC2, AC3, AC13, AC18). */
function fitProblems(view, f, { phone, max, every, mineInView }) {
  const p = [];
  const pool = leagueOf(view).length;
  if (f.h1.length !== 1) p.push(`${f.h1.length} h1`);
  if (f.lanes.length > max) p.push(`${f.lanes.length} lanes, more than ${max}`);
  const folded = f.folds.map((t) => Number(/^(\d+) more\b/.exec(t)?.[1] ?? NaN));
  if (folded.some(Number.isNaN)) p.push(`a fold without its count: ${JSON.stringify(f.folds)}`);
  const shown = f.lanes.length + folded.reduce((a, n) => a + n, 0);
  if (shown !== pool) p.push(`lanes + folds = ${shown}, not the ${pool} in the league`);
  const mine = f.lanes.find((l) => l.mine);
  const rival = f.lanes.find((l) => l.kind === "rival");
  const top3 = f.lanes.filter((l) => l.lane <= 3);
  if (!mine) p.push("my lane is not shown");
  if (f.rival && !rival) p.push("my rival's lane is not shown");
  if (top3.length !== Math.min(3, pool)) p.push(`lanes 1-3 shown: ${top3.map((l) => l.lane)}`);
  if (f.gold.length !== 1 || f.gold[0] !== "league-key") p.push(`gold keys ${JSON.stringify(f.gold)}`);
  if (f.key?.href !== "/flashcards") p.push(`the key goes to ${f.key?.href}`);
  if (f.sideways > 0) p.push(`scrolls sideways by ${f.sideways}px`);
  if (!f.iris) p.push("no Iris line");
  else {
    if (f.iris.sh > f.iris.ch + 1 || f.iris.clamp !== "none" || f.iris.ellipsis || !f.iris.inside) {
      p.push(`Iris's line is cut (scroll ${f.iris.sh} > ${f.iris.ch}, clamp ${f.iris.clamp}, inside ${f.iris.inside})`);
    }
    if (phone && f.iris.lines > 3) p.push(`Iris's line takes ${f.iris.lines} lines`);
  }
  if (phone) {
    // "Above the tab bar" as the lock measured it: clear of the sticky key, which sits on top.
    if (!f.key || f.key.top < 0 || f.key.bottom > f.navTop + 0.5) p.push(`the key (${f.key?.top}-${f.key?.bottom}) is not above the tab bar at ${f.navTop}`);
    const floor = Math.min(f.navTop, f.key?.top ?? f.navTop);
    for (const [who, l] of [["my lane", mine], ["my rival's lane", rival], ...top3.map((l) => [`lane ${l.lane}`, l])]) {
      if (l && l.bottom > floor + 0.5) p.push(`${who} ends at ${Math.round(l.bottom)}, under the key or the tab bar at ${Math.round(floor)}`);
    }
  }
  if (every) for (const l of f.lanes) if (l.bottom > f.vh + 0.5) p.push(`lane ${l.lane} ends at ${Math.round(l.bottom)}, below ${f.vh}`);
  if (mineInView && mine && mine.bottom > f.vh + 0.5) p.push(`my lane ends at ${Math.round(mine.bottom)}, below ${f.vh}`);
  return [...p, ...drawnProblems(f.lanes, zoneOf(view))];
}

/** AC21: the live region mounts empty; Iris's call arrives in it exactly once, as one change
 *  (timed to the call appearing on screen), is there by the time the screen reads "settled",
 *  and never changes again on that visit. `rec` is the recorder's { live, phases }. */
function liveProblems(rec, call) {
  const p = [];
  // The "Iris: " label alone says nothing, so it counts as empty.
  const line = (t) => (t ?? "").replace(/^Iris:\s*/, "");
  const log = rec.live;
  if (!log.length) return ["no live region in the panel"];
  for (const x of log.filter((e) => e.mount && line(e.text) !== "")) p.push(`the region mounted already holding "${x.text}"`);
  const said = log.filter((e) => line(e.text) !== "");
  if (said.length !== 1) p.push(`it took ${said.length} texts, not 1: ${JSON.stringify(said.map((e) => `${e.phase}: ${e.text}`))}`);
  const first = said[0];
  if (first) {
    if (!first.text.includes(call)) p.push(`its text is "${first.text}", not Iris's call`);
    if (first.mount) p.push("the call came with the region, so it is never announced");
    const after = log.slice(log.indexOf(first) + 1);
    if (after.length) p.push(`it changed again after the call: ${JSON.stringify(after.map((e) => e.text))}`);
  }
  const settled = rec.phases.find(([ph]) => ph === "settled");
  if (!settled) p.push("the screen never read settled");
  else if (!(settled[4] ?? "").includes(call)) p.push(`when the screen read settled, the region held "${settled[4]}"`);
  return p;
}
const liveOf = (page) => page.evaluate(() => ({ live: window.__live, phases: window.__phases }));

/* AC5 and AC6: the chip and the threat in every duel state, from the lock's own figures. */
const DUEL = {
  race: { num: "61", word: "to pass", threat: false, name: "Marcus Tay", tag: "P5 · Target" },
  hold: { num: "+40", word: "clear", threat: true, name: "Mei Xin Chua", tag: "P4 · Behind" },
  safe: { num: "+670", word: "clear", threat: false, name: "Mei Xin Chua", tag: "P4 · Behind" },
  summit: { num: "721", word: "to lead", threat: false, name: "Arjun Pillai", tag: "P1 · Leader" },
  early: { num: "1", word: "to warp", threat: false, name: "Daniel Ong", tag: "P2 · Target" },
  monday: { num: "1", word: "to lead", threat: false, name: "Anyone", tag: "P1 · Open" },
  "ember-hold": { num: "+66", word: "clear", threat: true, name: "Lim Wei Jie", tag: "P4 · Behind" },
  "solar-hold": { num: "+120", word: "clear", threat: true, name: "Daniel Ong", tag: "P4 · Behind" },
};
/* AC4: ships past the warp line, and what the warp tag says. */
const ZONE = {
  race: { past: 3, warp: "Warp line · Top 3 to Solar" },
  early: { past: 2, warp: "Warp line · Top 3 to Solar", near: true },
  monday: { past: 0, warp: "Warp line · Top 3 to Solar", near: true },
  prism: { past: 0, warp: "Top league · No warp line" },
  summit: { past: 0, warp: "Top league · No warp line" },
};
const RACE_CALL = "You passed Jun Hao Lim, and Marcus Tay passed you! One good round of Cards takes it back.";

const b = await chromium.launch();
const close = async (env) => { env.s.held.forEach((r) => r()); await env.ctx.close(); };
try {
  // ── 1. The race on a laptop: AC1, AC2, AC8, AC9, AC10, AC12, AC21 ──
  {
    const env = await boot(b);
    const { page } = env;
    await open(env, "race");
    const f = await page.evaluate(READ);
    check(same(f.h1, ["The League: Volt"]) && (await page.locator("main h1").count()) === 1, "AC1: one h1, \"The League: Volt\"", JSON.stringify(f.h1));
    check(same(f.gold, ["league-key"]) && f.key?.href === "/flashcards", "AC1: exactly one gold key, and it goes to /flashcards", JSON.stringify(f.gold));
    check((await page.locator(`${T("league-card")} ${T("league-key")}`).count()) === 1, "AC1: on a laptop the key is in my league card");
    check(f.lanes.length === 9 && f.folds.length === 0, "AC2: all 9 Volt ships have a lane at 1440 x 900", `${f.lanes.length} lanes, folds ${f.folds}`);
    check(same(f.lanes.map((l) => l.lane), [1, 2, 3, 4, 5, 6, 7, 8, 9]) && same(f.lanes.map((l) => l.name), VOLT),
      "AC2: lane n is the nth of my league, in the server's order", JSON.stringify(f.lanes.map((l) => l.name)));

    // AC21: the strings the lock's table pins, as the screen speaks them.
    const sr = Object.fromEntries(f.lanes.map((l) => [l.lane, l.sr]));
    check(sr[1] === "1st, Aisha Rahman, 4,820 Lumens, past the warp line, 1,671 to pass." && sr[5] === "5th, Marcus Tay, 3,210 Lumens, 61 to pass."
      && sr[6] === "6th, Siti Hajar (you), 3,150 Lumens." && sr[7] === "7th, Jun Hao Lim, 2,110 Lumens, 1,040 behind you.",
    "AC21: the lanes speak the lock's lines (past the line, ahead, mine, behind)", JSON.stringify(sr));
    check(f.lanes.every((l) => /^\S.*\.$/.test(l.sr)), "AC21: every lane has its screen-reader line", JSON.stringify(f.lanes.filter((l) => !/^\S.*\.$/.test(l.sr))));
    check(f.duelSr === "You, 3,150 Lumens, against Marcus Tay, 3,210: 61 to pass." && f.rivalLabel === "Marcus Tay's card",
      "AC21: the duel's line and the rival button's name", `${f.duelSr} | ${f.rivalLabel}`);
    const live = await page.evaluate(() => ({
      panel: document.querySelectorAll(".du-panel [role=status]").length,
      comms: document.querySelector('.du-panel [role="status"]')?.getAttribute("data-testid"),
      iris: document.querySelector('[data-testid="league-comms"] p > .gm-sr')?.textContent,
    }));
    check(live.panel === 1 && live.comms === "league-comms" && live.iris === "Iris: ", "AC21: comms is the panel's one live region, and Iris is named in it", JSON.stringify(live));
    const loud = await page.evaluate(() => [...document.querySelectorAll(
      ".du-half, .du-lines, .du-seam, .du-corner, .du-vs, .du-bar, .du-pilot, .du-gap, .du-tag, .du-run, .du-ship__svg, .du-vsmark, .du-lock")]
      .filter((el) => !el.closest('[aria-hidden="true"]')).map((el) => el.className.baseVal ?? el.className));
    check(loud.length === 0, "AC21: the drawing (halves, VS, bars, chip, rings, ships, tags) is hidden from screen readers", loud.slice(0, 5).join(", "));

    // AC12: staff read as the board shows them.
    check(f.lanes.find((l) => l.lane === 8)?.name === "Student" && /^8th, Student, 1,420 Lumens/.test(sr[8]), "AC12: the staff lane reads \"Student\"", sr[8]);
    const words = await page.evaluate(WORDS);
    check(!/@/.test(words), "AC12: no e-mail address anywhere on the screen");

    // AC10: the round clock, pinned to Wednesday 18:30 SGT.
    const clock = await page.evaluate(() => {
      const c = document.querySelector('[data-testid="league-clock"]');
      return { face: c.querySelector("b").textContent, label: c.getAttribute("aria-label"), seen: c.innerText.replace(/\s+/g, " ") };
    });
    check(clock.face === "4d 05h" && clock.label === "The week ends in 4 days 5 hours, Monday midnight Singapore time" && /00:00 SGT/.test(clock.seen),
      "AC10: on a laptop the clock reads 4d 05h to Mon 00:00 SGT", JSON.stringify(clock));

    // AC8: the whole cohort.
    const all = boardFor("race").entries;
    let c = await page.evaluate(COHORT);
    check(c.rows.length === all.length && same(c.rows.map((r) => r.name), all.map((e) => e.name)), "AC8: unfiltered, the cohort lists every entry in the server's order", `${c.rows.length} rows`);
    const wantRank = (e, i) => (e.xp > 0 && i < 3 ? null : e.xp > 0 ? `#${i + 1}` : "–");
    check(c.rows.every((r, i) => r.rank === wantRank(all[i], i) && r.medal === (i < 3 && all[i].xp > 0 ? String(i + 1) : null)),
      "AC8: medals 1-3 on the top three, \"#n\" below them, \"–\" on 0", JSON.stringify(c.rows.map((r) => r.medal ?? r.rank)));
    check(c.rows.every((r, i) => r.league === LEAGUES[all[i].division - 1]), "AC8: every row carries its league's chip");
    const mineRow = c.rows.filter((r) => r.you);
    check(mineRow.length === 1 && mineRow[0].name === "Siti Hajar" && mineRow[0].youTag, "AC8: my row, and only mine, is marked You");
    check(c.scrollTop > 0 && mineRow[0]?.inList, "AC8: on a laptop the list opens on my row", `scrollTop ${c.scrollTop}`);
    check(c.rows.some((r) => r.name === "Student" && r.league === "Volt"), "AC12: the staff row reads \"Student\"");
    check(same(c.tabs.map((t) => t.text), ["All 16 students", "OA 7 students", "OT 5 students", "PSA 3 students"]) && c.tabs[0].on,
      "AC8: the role tabs count each role, staff only under All", JSON.stringify(c.tabs.map((t) => t.text)));
    check(c.head === "This week", "AC8: the unfiltered header reads \"This week\"", c.head);
    check(c.rows.filter((r) => r.moves > 0).length >= 3, "AC8: unfiltered, the rows carry their movement marks (so the filtered check means something)",
      JSON.stringify(c.rows.map((r) => r.moves)));

    // AC9: a role tab narrows the cohort and nothing else. The device's snapshot must not be
    // written from it either (AC7).
    const before = await page.evaluate(RACE);
    const writes = await page.evaluate(() => window.__seenWrites.length);
    for (const role of ["OA", "OT", "PSA"]) {
      const want = filteredBoard("race", role).entries;
      await page.locator(T("cohort-tab")).filter({ hasText: new RegExp(`^${role}\\b`) }).click();
      await page.waitForFunction((n) => document.querySelectorAll('[data-testid="cohort-row"]').length === n, want.length, { timeout: 15_000 });
      c = await page.evaluate(COHORT);
      check(same(c.rows.map((r) => r.name), want.map((e) => e.name)) && c.head === `${role} · this week`,
        `AC8: the ${role} tab lists the ${want.length} ${role} students and names the role`, `${c.rows.map((r) => r.name)} | ${c.head}`);
      check(c.rows.every((r, i) => r.medal === null && r.rank === (want[i].xp > 0 ? `#${i + 1}` : "–")),
        `AC8: filtered on ${role}, the ranks renumber from #1 and the medals go`, JSON.stringify(c.rows.map((r) => r.medal ?? r.rank)));
      // The server's rank_delta is cohort-wide; against a role's renumbered ranks it would claim
      // moves nobody made, so a filtered list shows none.
      check(c.rows.every((r) => r.moves === 0), `AC8: filtered on ${role}, no row shows a movement mark`, JSON.stringify(c.rows.map((r) => r.moves)));
      const after = await page.evaluate(RACE);
      check(same(after, before), `AC9: the ${role} tab leaves the duel, comms and lanes exactly as they were`,
        Object.keys(before).filter((k) => !same(before[k], after[k])).join(", "));
    }
    await page.waitForTimeout(1200);
    const later = await page.evaluate(() => window.__seenWrites.length);
    check(later === writes, "AC7: picking a role tab never writes the lane snapshot", `${later - writes} writes`);
    await page.locator(T("cohort-tab")).filter({ hasText: /^All\b/ }).click();
    await page.waitForFunction((n) => document.querySelectorAll('[data-testid="cohort-row"]').length === n, all.length, { timeout: 15_000 });

    // AC21: the rival's half and a cohort row reach their card.
    await page.locator(T("league-rival")).click();
    await page.waitForSelector(T("student-card"), { timeout: 10_000 });
    const card = await page.evaluate(() => {
      const c = document.querySelector('[data-testid="student-card"]');
      return { slot: c.querySelector(".du-sheet__slot")?.textContent, gap: c.querySelector(".du-sheet__gap")?.textContent ?? null,
        gold: [...document.querySelectorAll("dialog[open] .gm-key--gold")].length };
    });
    check(card.slot === "P5 · Volt" && squash(card.gap) === "61 to pass Marcus Tay" && card.gold <= 1,
      "AC21: the rival's half opens Marcus Tay's card, with what passing him takes", JSON.stringify(card));
    await page.keyboard.press("Escape");
    await page.waitForSelector(T("student-card"), { state: "detached", timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(400);
    await page.locator(T("cohort-row")).filter({ hasText: "Kavya Menon" }).click();
    await page.waitForFunction(() => document.querySelector('[data-testid="student-card"] .du-sheet__slot')?.textContent === "P2 · Solar", null, { timeout: 10_000 })
      .then(() => ok("AC21: a cohort row opens that student's card, in their own league (P2 · Solar)"),
        async () => bad(`AC21: a cohort row did not open Kavya's card (${await page.locator(".du-sheet__slot").allTextContents()})`));
    check((await page.locator(`${T("student-card")} .du-sheet__gap`).count()) === 0, "AC21: a student in another league has no \"to pass\" line");
    await page.keyboard.press("Escape");

    // AC21: the threat, on a visit that settles: the region is given Iris's warning once.
    await open(env, "hold");
    await page.waitForTimeout(600);
    const hold = liveProblems(await liveOf(page), "Hold your line! Mei Xin Chua is 40 behind you.");
    check(hold.length === 0, "AC21: a threat reaches the empty live region once, as one change, by the time the screen settles", hold.join("; "));
    check(env.errors.length === 0, "the race raises no page error", env.errors.join(" | "));
    await close(env);
  }

  // ── 1b. Long names: both are cut short on their own bar, and neither goes under the clock ──
  for (const [tag, size, coarse] of [["laptop", LAPTOP, false], ["small laptop", { width: 1024, height: 768 }, false], ["phone", { width: 390, height: 844 }, true], ["small phone", { width: 360, height: 640 }, true], ["sideways", { width: 844, height: 390 }, true]]) {
    const env = await boot(b, { size, coarse, reduced: true });
    await env.ctx.route("**/api/leaderboard**", (r) => r.fulfill(J(JSON.parse(JSON.stringify(boardFor("race"))
      .replaceAll("Marcus Tay", "Siti Nurhaliza Binte Mohamed Hajar").replaceAll("Siti Hajar", "Muhammad Hafiz Bin Abdul Rahman")))));
    await open(env, "race");
    const out = await env.page.evaluate(() => {
      const clock = document.querySelector('[data-testid="league-clock"]').getBoundingClientRect();
      return [...document.querySelectorAll(".du-bar")].flatMap((bar) => {
        const own = bar.getBoundingClientRect();
        return [...bar.querySelectorAll(".du-bar__who > *")].filter((e) => {
          const r = e.getBoundingClientRect();
          const under = r.left < clock.right && r.right > clock.left && r.top < clock.bottom && r.bottom > clock.top;
          return under || r.left < own.left - 1 || r.right > own.right + 1;
        }).map((e) => `${bar.dataset.side}: ${e.textContent}`);
      });
    });
    check(out.length === 0, `${tag}: a long name and its tag stay on their own bar, clear of the clock`, out.join("; "));
    await env.ctx.close();
  }

  // ── 2. AC7, AC17, AC21: the overtake call, and when the device remembers what it saw ──
  {
    const env = await boot(b);
    const { page } = env;
    // A first visit: no call, and the order is remembered once the screen has come to rest.
    await open(env, "race", { seen: null });
    let f = await page.evaluate(READ);
    check(f.iris?.text === "You're closing in! One good round of Cards could do it." && (await page.locator(".du-calls").count()) === 0,
      "AC7: a first visit makes no call", f.iris?.text);
    let w = await page.evaluate(() => window.__seenWrites);
    let saved = JSON.parse((await stored(page, SEEN_KEY)) ?? "null");
    check(w.length >= 1 && w.every((x) => x.phase === "settled") && saved?.week === WEEK && saved?.division === 2 && same(saved?.order, VOLT),
      "AC7: after a first visit the snapshot holds this week, Volt and the lane order", JSON.stringify({ writes: w.map((x) => x.phase), saved }));

    // My last visit's order, and the full opening: the call waits for the swaps, and the
    // snapshot is written only once the call has shown.
    await open(env, "race", { played: false, settle: false });
    await page.waitForFunction(() => window.__phases.some(([p]) => p === "opening"), null, { timeout: 60_000 });
    const early = await page.evaluate((k) => {
      // How visible an element is: its opacity and scale, and every ancestor's.
      const vis = (sel) => {
        let el = document.querySelector(sel);
        if (!el) return null;
        let v = 1;
        for (; el && el !== document.body; el = el.parentElement) {
          const cs = getComputedStyle(el);
          v *= Number(cs.opacity) * (cs.scale === "none" ? 1 : parseFloat(cs.scale));
        }
        return Math.round(v * 100) / 100;
      };
      return {
        swaps: document.querySelector('[data-testid="league-root"]').hasAttribute("data-swaps"),
        gap: vis('[data-testid="league-chip"]'), call: vis('[data-testid="league-comms"] p'), pos: vis(".du-tag__pos"),
        chips: vis(".du-calls li"), place: vis('.du-bar[data-side="you"] .du-bar__who span'),
        saved: localStorage.getItem(k), phase: document.querySelector('[data-testid="league-root"]').dataset.phase,
      };
    }, SEEN_KEY);
    const seeded = seenFor("race", NOW);
    check(early.phase === "opening" && early.swaps, "AC17: with no opening today, the full opening runs, holding the swaps", JSON.stringify(early));
    check(early.gap < 0.05 && early.call < 0.05 && early.pos < 0.05, "AC17: no place number, gap or call shows before the swaps land",
      `gap ${early.gap}, call ${early.call}, place ${early.pos}`);
    check((early.chips ?? 0) < 0.05 && (early.place ?? 0) < 0.05, "AC17: neither the call chips nor the duel's place tags show before the swaps land",
      `chips ${early.chips}, "P6 · You" ${early.place}`);
    check(same(JSON.parse(early.saved ?? "null"), seeded), "AC7: while the opening runs, the snapshot is still my last visit's");
    await page.waitForSelector(`${T("league-root")}[data-phase="settled"]`, { timeout: 15_000 });
    const ph = await phases(page);
    const t0 = ph.find(([p]) => p === "opening")?.[1];
    const t1 = ph.find(([p]) => p === "settled")?.[1];
    check(t0 !== undefined && t1 !== undefined && t1 - t0 <= 3600, "AC17: the opening is settled within 3.6 s", `${t1 - t0} ms, ${JSON.stringify(ph.map(([p, t]) => [p, t]))}`);
    check((await stored(page, OPENING_KEY)) === sgtDay(NOW), "AC17: the opening remembers today's SGT day", await stored(page, OPENING_KEY));
    f = await page.evaluate(READ);
    check(f.iris?.text === RACE_CALL, "AC7: the snapshot's swaps are called, the gain before the loss, with the way back", f.iris?.text);
    const tones = await page.evaluate(() => [...document.querySelectorAll('[data-testid="league-comms"] p b')].map((x) => x.dataset.tone));
    check(same(tones, ["up", "down"]), "AC7: the gain is called first", JSON.stringify(tones));
    await page.waitForTimeout(600);
    const opening = liveProblems(await liveOf(page), RACE_CALL);
    check(opening.length === 0, "AC21: in the opening, the call reaches the empty live region once, as one change, by the time the screen settles", opening.join("; "));
    w = await page.evaluate(() => window.__seenWrites);
    saved = JSON.parse((await stored(page, SEEN_KEY)) ?? "null");
    check(w.length >= 1 && w.every((x) => x.phase === "settled"), "AC7: the snapshot is written only once the screen is settled", JSON.stringify(w.map((x) => x.phase)));
    check(saved?.week === WEEK && saved?.division === 2 && same(saved?.order, VOLT) && saved.at >= NOW && saved.at < NOW + 15 * 60_000,
      "AC7: the new snapshot is this week's, in Volt, in today's lane order", JSON.stringify(saved));

    // A role tab picked during the opening ends it; what is remembered is still the whole
    // league's order, never the tab's.
    await open(env, "race", { played: false, settle: false });
    await page.waitForFunction(() => window.__phases.some(([p]) => p === "opening"), null, { timeout: 60_000 });
    await page.locator(T("cohort-tab")).filter({ hasText: /^OA\b/ }).click();
    await page.waitForSelector(`${T("league-root")}[data-phase="settled"]`, { timeout: 15_000 });
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="cohort-row"]').length === 7, null, { timeout: 15_000 });
    await page.waitForTimeout(600);
    w = await page.evaluate(() => window.__seenWrites);
    saved = JSON.parse((await stored(page, SEEN_KEY)) ?? "null");
    check(w.every((x) => same(JSON.parse(x.v).order, VOLT)) && same(saved?.order, VOLT),
      "AC7: with the OA tab picked, the snapshot is the whole league's order, never the filtered list", JSON.stringify(w.map((x) => JSON.parse(x.v).order.length)));
    const n = w.length;
    await page.locator(T("cohort-tab")).filter({ hasText: /^OT\b/ }).click();
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="cohort-row"]').length === 5, null, { timeout: 15_000 });
    await page.waitForTimeout(800);
    check((await page.evaluate(() => window.__seenWrites.length)) === n, "AC7: switching role tabs writes nothing");
    check(env.errors.length === 0, "the overtake call raises no page error", env.errors.join(" | "));
    await close(env);
  }

  // ── 3. AC17: a later visit settles; reduced motion is settled at once ──
  {
    const env = await boot(b);
    const { page } = env;
    await open(env, "race", { seen: null });
    let ph = moving(await phases(page)).map(([p]) => p);
    check(same(ph, ["settle", "settled"]), "AC17: with today's opening played, a later visit settles (no slam)", JSON.stringify(ph));
    await open(env, "race", { settle: false });
    await page.waitForFunction(() => window.__phases.some(([p]) => p === "settle"), null, { timeout: 60_000 });
    const swaps = await page.evaluate(() => document.querySelector('[data-testid="league-root"]').hasAttribute("data-swaps"));
    await page.waitForSelector(`${T("league-root")}[data-phase="settled"]`, { timeout: 15_000 });
    const timed = moving(await phases(page));
    ph = timed.map(([p]) => p);
    const dt = timed.at(-1)[1] - timed[0][1];
    check(same(ph, ["settle", "settled"]) && swaps && dt <= 1800, "AC17: a later visit with a call plays only the settle and the swap", `${JSON.stringify(timed.map(([p, t]) => [p, t]))} swaps=${swaps}`);
    await page.waitForTimeout(600);
    const settle = liveProblems(await liveOf(page), RACE_CALL);
    check(settle.length === 0, "AC21: on a later visit, the call reaches the empty live region once, as one change, by the time the screen settles", settle.join("; "));
    // Every loop on the screen, the shell's HUD included (its streak flame is live here: a
    // 12-day streak), has stopped within about 11 s of the screen settling.
    await page.waitForTimeout(11_000 - 600);
    const still = await page.evaluate(() => document.getAnimations()
      .filter((a) => a.playState === "running")
      .map((a) => { const el = a.effect?.target; return `${a.animationName} on ${el?.getAttribute?.("class") ?? el?.tagName}`; }));
    check(still.length === 0, "AC17: 11 s after the screen settles, no animation is still running, the HUD's included", still.join(", "));
    await close(env);

    const rm = await boot(b, { reduced: true });
    await open(rm, "race", { played: false });
    ph = moving(await phases(rm.page)).map(([p]) => p);
    const loops = await rm.page.evaluate(() => document.getAnimations()
      .filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity).map((a) => a.animationName));
    check(same(ph, ["settled"]), "AC17: under reduced motion the screen is settled at once", JSON.stringify(ph));
    check(loops.length === 0, "AC17: under reduced motion no idle loop runs", loops.join(", "));
    await close(rm);
  }

  // ── 4. AC13 with AC1, AC2, AC3, AC4, AC5, AC6, AC18: every measured state, at every size ──
  {
    const sweeps = [
      ...PHONES.map((size) => ({ size, coarse: true, phone: true, max: size.height < 760 ? 5 : 7 })),
      { size: LAPTOP, max: 9, every: true, duel: true },
      { size: LAPTOP_SHORT, max: 9, mineInView: true },
      // The lock measured the fit under the mock's HUD. A student who has not earned yet today
      // also carries the "save your streak" ticker in the HUD, and the fit must hold for them.
      ...PHONES.map((size) => ({ size, coarse: true, phone: true, max: size.height < 760 ? 5 : 7, ticker: true, views: ["race", "early"] })),
    ];
    for (const sw of sweeps) {
      const env = await boot(b, { size: sw.size, coarse: !!sw.coarse, ticker: !!sw.ticker });
      const { page } = env;
      const label = `${at(sw.size)}${sw.ticker ? " with the streak ticker" : ""}`;
      // early-lead: early Monday with me in lane 1, so my own ship is in the zone (AC3).
      for (const view of sw.views ?? [...FIT_STATES, "early-lead"]) {
        await open(env, view);
        await page.waitForTimeout(150);
        const f = await page.evaluate(READ);
        const p = fitProblems(view, f, sw);
        check(p.length === 0, `AC13 ${label} ${view}: ${f.lanes.length} lanes, mine, my rival's, the top three${sw.phone ? " and the key above the tab bar" : ""}, the zone as drawn, Iris whole, no sideways scroll`,
          p.join("; "));
        if (!sw.duel) continue;
        const want = DUEL[view];
        if (want) {
          const threat = f.chip?.threat && f.comms?.threat && f.comms?.tag === "Alert" && f.comms?.alert && f.lanes.some((l) => l.kind === "rival" && l.threat);
          const calm = f.chip && !f.chip.threat && !f.comms?.threat && f.comms?.tag === "Comms" && !f.comms?.alert && !f.lanes.some((l) => l.threat);
          check(f.chip?.num === want.num && f.chip?.word === want.word && f.them.name === want.name && f.them.tag === want.tag
            && f.chip.hold === want.num.startsWith("+") && (want.threat ? threat : calm),
          `AC5-6 ${view}: chip "${want.num} ${want.word}" against ${want.name} (${want.tag}), threat ${want.threat ? "on in chip, comms and lock" : "off everywhere"}`,
          JSON.stringify({ chip: f.chip, them: f.them, comms: f.comms }));
        }
        const zone = ZONE[view];
        if (zone) {
          const past = f.lanes.filter((l) => l.sr.includes("past the warp line"));
          check(past.length === zone.past && past.every((l) => l.lane <= zone.past) && f.warp === zone.warp && (!zone.near || f.warpNear),
            `AC4 ${view}: ${zone.past} ships past the line, the tag reads "${zone.warp}"`, JSON.stringify({ past: past.map((l) => l.lane), warp: f.warp, near: f.warpNear }));
        }
        if (view === "monday") {
          check(f.lanes.every((l) => l.pos === "–" && l.kind !== "zone" && / on the grid\.$/.test(l.sr)) && !f.rival,
            "AC4 monday: every ship waits on the grid, with no place number and no rival", JSON.stringify(f.lanes.map((l) => [l.pos, l.kind])));
          check(f.duelSr === "You, 0 Lumens. Nobody has scored yet: 1 to lead.", "AC21 monday: the duel says nobody has scored", f.duelSr);
        }
        if (view === "early") {
          check(f.lanes.filter((l) => l.lane > 2).every((l) => l.pos === "–") && f.duelSr === "You, 0 Lumens, against Daniel Ong, 25: 1 to warp.",
            "AC4 early: only the two scorers have places; I am one Lumen from the warp", f.duelSr);
        }
        if (view === "hold") {
          check(f.duelSr === "You, 3,980 Lumens, ahead of Mei Xin Chua, 3,940: 40 clear." && f.iris?.text === "Hold your line! Mei Xin Chua is 40 behind you.",
            "AC6 hold: the duel and Iris both say what is at stake", `${f.duelSr} | ${f.iris?.text}`);
        }
      }
      check(env.errors.length === 0, `AC13 ${label}: the sweep raises no page error`, env.errors.join(" | "));
      await close(env);
    }
  }

  // ── 4b. AC13: a small laptop. The warp line's sign once ran off the panel, and "this week"
  //    across my pilot's face. ──
  {
    const env = await boot(b, { size: LAPTOP_SHORT, reduced: true });
    for (const view of ["race", "hold", "ember"]) {
      await open(env, view);
      await onLaptops(env.page, async (tag) => {
        const off = await cut(env.page, ".du-warptag, .du-bar__xp, .du-bar__who span");
        const face = await covered(env.page, ".du-bar__xp", ".du-pilot > .du-face", 12); // her picture is clear for 13 px a side
        check(off.length === 0 && face.length === 0, `AC13 ${tag} ${view}: the warp line's sign and both totals are whole, clear of the pilots`, [...off, ...face].join(" | "));
      });
    }
    await close(env);
  }

  // ── 5. AC13: a tablet's coarse pointer, upright or on its side ──
  {
    for (const size of TABLETS) {
      const env = await boot(b, { size, coarse: true });
      const { page } = env;
      for (const view of ["race", "ember"]) {
        await open(env, view);
        await page.waitForTimeout(150);
        const t = await page.evaluate(() => {
          const root = document.querySelector('[data-testid="league-root"]');
          const small = [...root.querySelectorAll('a[href], button, [role="tab"], input, select, [tabindex="0"]')]
            .filter((el) => el.getClientRects().length && !el.closest(".gm-sr") && getComputedStyle(el).visibility !== "hidden")
            .map((el) => ({ el, r: el.getBoundingClientRect() }))
            .filter(({ r }) => r.width < 43.5 || r.height < 43.5)
            .map(({ el, r }) => `${el.dataset.testid ?? el.className.toString().split(" ")[0] ?? el.tagName} ${Math.round(r.width)}x${Math.round(r.height)}`);
          return {
            coarse: matchMedia("(pointer: coarse)").matches, small,
            runs: [...document.querySelectorAll('[data-testid="league-lane"] .du-run')].map((r) => Math.round(r.getBoundingClientRect().width)),
            sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        });
        check(t.coarse, `AC13 ${at(size)} ${view}: the browser reports a coarse pointer`);
        check(t.small.length === 0, `AC13 ${at(size)} ${view}: every control is at least 44 px on a coarse pointer`, t.small.join(", "));
        check(t.runs.length > 0 && t.runs.every((w) => w > 300), `AC13 ${at(size)} ${view}: every lane's run is wider than 300 px`, JSON.stringify(t.runs));
        check(t.sideways <= 0, `AC13 ${at(size)} ${view}: nothing scrolls sideways`, `${t.sideways}px`);
      }
      check(env.errors.length === 0, `AC13 ${at(size)}: the tablet raises no page error`, env.errors.join(" | "));
      await close(env);
    }
  }

  // ── 6. A phone: AC8's short list and 44 px rows, AC10 without "SGT" ──
  {
    const env = await boot(b, { size: PHONES[0], coarse: true });
    const { page } = env;
    await open(env, "race");
    const clock = await page.evaluate(() => {
      const c = document.querySelector('[data-testid="league-clock"]');
      return { face: c.querySelector("b").textContent, seen: c.innerText.replace(/\s+/g, " ").trim() };
    });
    check(clock.face === "4d 05h" && !/SGT/.test(clock.seen), "AC10: on a phone the clock reads 4d 05h, with SGT dropped", JSON.stringify(clock));
    let c = await page.evaluate(COHORT);
    const all = boardFor("race").entries;
    check(c.rows.length === 8 && c.folds === 1 && c.all === "Show all 16"
      && same(c.rows.map((r) => r.name), [0, 1, 2, 5, 6, 7, 8, 9].map((i) => all[i].name)),
    "AC8: on a phone the cohort shows the top three, a fold, my row and two either side, then Show all 16", `${c.rows.map((r) => r.name)} | ${c.all}`);
    check(c.rows.every((r) => r.h >= 43.5) && c.tabs.every((t) => t.h >= 43.5), "AC8: every cohort row and tab is at least 44 px on a coarse pointer",
      JSON.stringify([...c.rows.map((r) => r.h), ...c.tabs.map((t) => t.h)].filter((h) => h < 43.5)));
    await page.locator(T("cohort-all")).click();
    await page.waitForFunction((n) => document.querySelectorAll('[data-testid="cohort-row"]').length === n, all.length, { timeout: 10_000 })
      .then(() => ok("AC8: Show all opens the whole cohort"), () => bad("AC8: Show all did not open the whole cohort"));
    await open(env, "monday");
    c = await page.evaluate(COHORT);
    check(c.rows.length > 0 && c.rows.every((r) => r.medal === null && r.rank === "–"), "AC8: at Monday 00:00 nobody wears a medal or a rank",
      JSON.stringify(c.rows.map((r) => r.medal ?? r.rank)));
    check(env.errors.length === 0, "the phone raises no page error", env.errors.join(" | "));
    await close(env);
  }

  // ── 7. AC10: the clock is SGT's, wherever the device is ──
  {
    const la = await boot(b, { tz: "America/Los_Angeles" });
    await open(la, "race");
    const face = await la.page.locator(`${T("league-clock")} b`).textContent();
    check(face === "4d 05h", "AC10: a device in Los Angeles counts to the same Monday 00:00 SGT", face);
    await close(la);
    const sun = await boot(b, { now: SUNDAY_LATE });
    await open(sun, "race", { seen: null });
    const late = await sun.page.evaluate(() => {
      const c = document.querySelector('[data-testid="league-clock"]');
      return { face: c.querySelector("b").textContent, label: c.getAttribute("aria-label") };
    });
    check(late.face === "1h 45m" && late.label === "The week ends in 1 hour 45 minutes, Monday midnight Singapore time",
      "AC10: on Sunday 22:14 SGT the clock reads 1h 45m", JSON.stringify(late));
    await close(sun);
  }

  // ── 8. AC11, AC5: an error, loading, and the boards with no duel ──
  {
    const env = await boot(b);
    const { page } = env;
    await open(env, "error", { settle: false });
    await page.waitForSelector(T("league-failed"), { timeout: 60_000 });
    const plate = await page.evaluate(() => ({
      plates: document.querySelectorAll('[data-testid="league-failed"]').length,
      board: ["league-duel", "league-lanes", "league-comms", "league-card", "league-cohort", "league-key", "league-chip"]
        .filter((id) => document.querySelector(`[data-testid="${id}"]`)),
      text: document.querySelector('[data-testid="league-root"]').innerText,
    }));
    check(plate.plates === 1 && plate.board.length === 0 && /Couldn.t load the board/.test(plate.text) && (await page.locator(T("lost-reload")).count()) === 1,
      "AC11: an error shows the dark door and its reload, and no board", JSON.stringify(plate.board));
    env.s.view = "race";
    await page.locator(T("lost-reload")).click({ force: true });
    await page.waitForSelector(T("league-duel"), { timeout: 30_000 }).then(() => ok("AC11: RELOAD reads the board again"), () => bad("AC11: RELOAD did not bring the board back"));

    // A body with no entries list (a call answered with a bare {}) is an error,
    // not a board: it once took the whole shell down to "Something went wrong".
    await open(env, "malformed", { settle: false });
    await page.waitForSelector(T("league-failed"), { timeout: 60_000 }).catch(() => {});
    const odd = await page.evaluate(() => ({
      root: !!document.querySelector('[data-testid="league-root"]'),
      text: document.querySelector('[data-testid="league-root"]')?.innerText ?? document.body.innerText.slice(0, 120),
    }));
    check(odd.root && /Couldn.t load the board/.test(odd.text), "AC11: a board with no entries list shows the dark door, never a crash", odd.text.slice(0, 120));

    await open(env, "loading", { settle: false });
    await page.waitForSelector(T("league-root"), { timeout: 60_000 });
    await page.waitForTimeout(1500);
    const ld = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="league-root"]');
      // The clock's fixed "Ends Mon 00:00 SGT" is the deadline, not a claim about the board.
      const copy = root.cloneNode(true);
      copy.querySelectorAll('[data-testid="league-clock"] > span, dialog:not([open])').forEach((n) => n.remove());
      const text = copy.textContent;
      return {
        busy: root.getAttribute("aria-busy"), digits: (text.match(/\d+/g) ?? []), you: /\bYou\b/.test(root.innerText),
        league: /Ember|Volt|Solar|Nova|Prism/.test(document.querySelector(".du-panel").innerText),
        skel: document.querySelectorAll(".du-lane[data-skel]").length,
        claims: ["league-lane", "league-chip", "league-rival", "league-warpline", "league-fold"].filter((id) => document.querySelector(`[data-testid="${id}"]`)),
        hue: [...root.querySelectorAll("[data-tier]")].filter((el) => !(el.closest(".du-road") && el.dataset.state === "locked")).map((el) => el.className || el.tagName),
        comms: document.querySelector('[data-testid="league-comms"] p')?.textContent.replace(/^Iris: /, ""),
        calls: document.querySelectorAll(".du-calls").length,
        h1: document.querySelector("h1")?.textContent,
      };
    });
    check(ld.busy === "true" && ld.skel === 5 && ld.claims.length === 0 && ld.comms === "Reading the grid…" && ld.calls === 0,
      "AC11: loading is the stage, five empty lanes and \"Reading the grid…\"", JSON.stringify(ld));
    check(ld.digits.length === 0 && !ld.you && !ld.league && ld.hue.length === 0 && ld.h1 === "The League",
      "AC11: loading shows no number, no \"You\", no league and no league hue", JSON.stringify({ digits: ld.digits, you: ld.you, league: ld.league, hue: ld.hue, h1: ld.h1 }));
    env.s.held.forEach((r) => r());
    env.s.held = [];

    // A hidden viewer races nobody; a league of one has no duel.
    await open(env, "hidden");
    let f = await page.evaluate(READ);
    check(!f.duel && !f.rival && !f.chip && !f.comms && f.lanes.length > 0 && !f.lanes.some((l) => l.mine),
      "AC5: a hidden viewer gets the lanes only: no duel, rival, call or invented lane", JSON.stringify({ duel: f.duel, comms: f.comms, lanes: f.lanes.length }));
    await open(env, "solo");
    f = await page.evaluate(READ);
    check(!f.duel && f.lanes.length === 1 && f.lanes[0].mine && f.iris?.text === "You're the only ship in Nova this week, so nobody moves up."
      && f.warp === "Only ship in Nova · nobody moves up", "AC4-5: a league of one has no duel and says why nobody moves up", JSON.stringify({ iris: f.iris?.text, warp: f.warp }));
    await open(env, "empty");
    f = await page.evaluate(READ);
    check(!f.duel && f.lanes.length === 0 && same(f.gold, ["league-key"]) && (await page.locator(T("league-empty")).getByText("Nobody is on the board yet").count()) === 1,
      "AC11: an empty board says so, with the one gold key", JSON.stringify(f.gold));
    check(env.errors.length === 0, "error, loading and the odd pools raise no page error", env.errors.join(" | "));
    await close(env);
  }

  // ── 9. AC17: the opening waits for the fresh board, and never runs on a cached one ──
  {
    /* The board an earlier visit left in the offline cache: every Lumen 20% lower, as yesterday.
       The fresh read is a second late; the HUD's read later still, so its cached Lumens (7,777)
       prove the seed reached the app at all. */
    const yesterday = boardFor("race");
    yesterday.entries = yesterday.entries.map((e) => ({ ...e, xp: Math.round(e.xp * 0.8) }));
    const runs = [
      { name: "a board cached yesterday", now: NOW, cached: yesterday, at: NOW - 20 * 3600_000, fresh: "race", seen: null },
      // Monday 09:00: the cache is last Sunday night's race, and the fresh board a new week's.
      { name: "last week's board in the cache", now: MONDAY_9, cached: boardFor("race"), at: MONDAY_9 - 12 * 3600_000, fresh: "monday",
        seen: { ...seenFor("race", NOW), at: MONDAY_9 - 12 * 3600_000 } },
    ];
    for (const run of runs) {
      const env = await boot(b, { now: run.now, cache: true });
      const { page, s } = env;
      await seedCache(page, run.at, [[["leaderboard", "all"], run.cached], [["progress"], { ...KEPT, coins_earned: 7777 }]]);
      s.delay = 1000;
      s.progressDelay = 6000;
      await open(env, run.fresh, { seen: run.seen, played: false, settle: false });
      await page.waitForSelector(`${T("league-root")}[data-phase="settled"]`, { timeout: 60_000 });
      await page.waitForTimeout(400);
      const rec = await page.evaluate(() => ({ phases: window.__phases.filter(([p]) => p !== null), frames: window.__frames, ever: window.__ever() }));
      check(rec.ever.hud.includes("7,777 Lumens"), `AC17 ${run.name}: the seeded offline cache reached the app (the HUD read 7,777 from it)`,
        `${JSON.stringify(rec.ever.hud)}; without this the checks below prove nothing`);
      const names = moving(rec.phases).map(([p]) => p);
      check(names[0] === "opening" && names.at(-1) === "settled" && !names.slice(0, -1).some((p) => p === "settle" || p === "settled"),
        `AC17 ${run.name}: the full opening runs, and nothing settles before it`, JSON.stringify(rec.phases.map(([p]) => p)));
      const op = rec.phases.find(([p]) => p === "opening");
      const end = rec.phases.at(-1);
      check(op && s.servedAt.length > 0 && op[3] >= s.servedAt[0] - 50, `AC17 ${run.name}: the opening starts only once the fresh board has arrived`,
        `opening at ${op?.[3]}, board served at ${s.servedAt[0]}`);
      check(op && same(op[2], end[2]) && end[2].length > 0, `AC17 ${run.name}: the opening flies the fresh board`,
        `opening lanes ${JSON.stringify(op?.[2]?.slice(0, 3))} vs settled ${JSON.stringify(end?.[2]?.slice(0, 3))}`);
      const first = rec.frames.findIndex((fr) => fr[1] === "opening");
      check(first >= 0 && rec.frames[first][3] !== null && rec.frames[first][3] <= 120, `AC17 ${run.name}: the opening starts from its first frame`,
        `first opening frame ${JSON.stringify(rec.frames[first])}`);
      const flash = rec.frames.slice(0, Math.max(first, 0)).filter((fr) => fr[2] > 0 && (fr[1] === null || fr[1] === "settle" || fr[1] === "settled"));
      check(first >= 0 && flash.length === 0, `AC17 ${run.name}: no frame shows the board at rest before the opening`,
        `${flash.length} frames, first ${JSON.stringify(flash[0])}`);
      if (run.fresh === "monday") {
        const stale = rec.ever.lanes.filter((l) => !end[2].includes(l));
        check(stale.length === 0 && rec.ever.lanes.every((l) => !/[1-9][\d,]* Lumens/.test(l)), "AC17 a new week: last week's race never shows, not for a frame",
          JSON.stringify(stale.slice(0, 3)));
        check(rec.ever.duel.every((d) => d === "You, 0 Lumens. Nobody has scored yet: 1 to lead."), "AC17 a new week: the duel never names last week's rival",
          JSON.stringify(rec.ever.duel));
        const saved = JSON.parse((await stored(page, SEEN_KEY)) ?? "null");
        check(saved?.week === weekKey(MONDAY_9) && same(saved?.order, leagueOf("monday").map((e) => e.name)),
          "AC7 a new week: the snapshot written is the new week's order", JSON.stringify(saved));
        const said = await page.evaluate(() => window.__live.map((x) => x.text).join(" | "));
        check(!/passed/.test(said), "AC7 a new week: no overtake is called across the week's turn", said);
      }
      check(env.errors.length === 0, `AC17 ${run.name}: raises no page error`, env.errors.join(" | "));
      await close(env);
    }
  }

  // ── 10. AC19: the Monday result ──
  {
    const env = await boot(b);
    const { page, s } = env;
    const HELD = /\bheld\b/i;
    const lastWeek = weekKey(NOW - 7 * 86_400_000);
    const cardOf = () => page.evaluate(() => {
      const d = document.querySelector('[data-testid="league-result"]');
      return { stamp: d?.querySelector(".du-result__stamp")?.textContent, line: d?.querySelector(".du-result__line")?.textContent,
        gold: [...(d?.querySelectorAll(".gm-key--gold") ?? [])].map((k) => k.textContent.trim()), replayed: window.__replayed };
    });
    // The replay as drawn once its ships have landed: every promoted ship past the line, each
    // place tab its rank_final (a student who hid leaves a hole in the numbers).
    const replayDrawn = () => page.evaluate(() => {
      for (const a of document.getAnimations()) { try { a.finish(); } catch { /* an endless loop */ } }
      return [...document.querySelectorAll('[data-testid="league-replay"] .du-lane:not([data-skel])')].map((l) => {
        const run = l.querySelector(".du-run");
        const cs = getComputedStyle(run, "::before");
        const line = cs.display === "none" || cs.content === "none" ? null : run.getBoundingClientRect().left + parseFloat(cs.left) + parseFloat(cs.marginLeft) + 3;
        return { name: l.querySelector(".du-tag__nm")?.textContent ?? "", pos: l.querySelector(".du-tag__pos")?.textContent ?? "",
          nose: l.querySelector(".du-ship")?.getBoundingClientRect().right ?? null, lineX: line, kind: l.dataset.kind };
      });
    });

    // Placed 6th, with the field: the card first, leading with the finish.
    s.result = "held";
    await open(env, "race", { settle: false });
    await page.waitForSelector(T("league-result"), { timeout: 60_000 });
    let card = await cardOf();
    check(card.stamp === "6th" && squash(card.line) === "Siti Hajar · 6th of 9 in Volt · 2,840 Lumens" && !card.replayed,
      "AC19: outside the top three the card comes first and leads with the finish, 6th of 9", JSON.stringify(card));
    check(same(card.gold, ["To the grid"]), "AC1: the result card is its own view with one gold key", JSON.stringify(card.gold));
    check(!HELD.test(await page.evaluate(WORDS)), "AC19: the word \"held\" appears nowhere on the page");
    const watch = page.getByRole("button", { name: "Watch the replay" });
    check((await watch.count()) === 1, "AC19: with the field, \"Watch the replay\" is offered");
    await watch.click();
    await page.waitForSelector(T("league-replay"), { timeout: 10_000 });
    const replay = await page.evaluate(() => ({
      names: [...document.querySelectorAll('[data-testid="league-replay"] .du-lane .du-tag__nm')].map((n) => n.textContent),
      call: document.querySelector('[data-testid="league-replay-comms"] p')?.textContent.replace(/^Iris: /, ""),
      skip: !!document.querySelector('[data-testid="replay-skip"]'),
    }));
    const field = resultFor("held", NOW).field.map((r) => r.name);
    check(same(replay.names, field), "AC19: the replay flies last week's field from the server, staff as \"Student\"", JSON.stringify(replay.names));
    check(/^Siti Hajar finishes 6th in Volt!/.test(replay.call ?? "") && replay.skip, "AC19: Iris calls my finish over the replay, and Skip is there", replay.call);
    check(!HELD.test(await page.evaluate(WORDS)), "AC19: the replay never says \"held\" either");
    await page.locator(T("replay-skip")).click();
    await page.waitForSelector(T("league-result"), { timeout: 10_000 }).then(() => ok("AC19: Skip goes to the card"), () => bad("AC19: Skip did not go to the card"));
    await page.getByRole("button", { name: "To the grid" }).click();
    await page.waitForSelector(`${T("league-result")}, ${T("league-replay")}`, { state: "detached", timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(1500);
    check(s.seenPosts.length === 1 && JSON.parse(s.seenPosts[0] || "{}").week_start === lastWeek
      && (await page.locator(`${T("league-result")}, ${T("league-replay")}`).count()) === 0,
    "AC19: To the grid seals the result with one POST /api/league/result/seen", JSON.stringify(s.seenPosts));
    await page.waitForSelector(`${T("league-root")}[data-phase="settled"]`, { timeout: 15_000 })
      .then(() => ok("AC19: the League comes to rest once the result has gone"), () => bad("AC19: the League never settled behind the result"));

    // "6th of 9" is the server's pool_final, never the field counted: with a hole in the field
    // the card still reads "of 9", and with no pool_final it claims no size at all. (The name
    // before it comes from the field, or from my account when there is no field.)
    for (const [view, why] of [
      ["held-gap", "a field of 8 (the 2nd hid since)"],
      ["held-gap3", "a field of 8 (the 3rd hid since)"],
      ["held-nofield", "no field at all"],
    ]) {
      s.result = view;
      await open(env, "race", { settle: false });
      await page.waitForSelector(T("league-result"), { timeout: 60_000 });
      card = await cardOf();
      check(squash(card.line).endsWith(" · 6th of 9 in Volt · 2,840 Lumens"), `AC19: with ${why}, the card reads "6th of 9 in Volt · 2,840 Lumens" from pool_final`, card.line);
    }
    s.result = "held-nopool";
    await open(env, "race", { settle: false });
    await page.waitForSelector(T("league-result"), { timeout: 60_000 });
    card = await cardOf();
    check(card.stamp === "6th" && /6th/.test(card.line ?? "") && !/ of /.test(card.line ?? ""),
      "AC19: with no pool_final the card claims no league size (no \" of \")", card.line);

    // The replay with a hole in the field: the promoted ships still cross, and the tabs keep
    // the closing places.
    for (const view of ["held-gap", "held-gap3"]) {
      s.result = view;
      await open(env, "race", { settle: false });
      await page.waitForSelector(T("league-result"), { timeout: 60_000 });
      await page.getByRole("button", { name: "Watch the replay" }).click();
      await page.waitForSelector(T("league-replay"), { timeout: 10_000 });
      const drawn = await replayDrawn();
      const rows = resultFor(view, NOW).field;
      const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
      const tabs = drawn.map((l) => [l.name, l.pos]);
      check(same(tabs, rows.map((r) => [r.name, String(r.rank_final)])), `AC19 ${view}: the replay's place tabs are each ship's rank_final, hole and all`,
        JSON.stringify(tabs));
      const wrong = drawn.filter((l) => l.lineX !== null && l.nose !== null
        && (byName[l.name]?.outcome === "promoted" ? l.nose <= l.lineX + 0.5 : l.nose > l.lineX + 0.5))
        .map((l) => `${l.name} (${byName[l.name]?.outcome}) at ${Math.round(l.nose)} vs line ${Math.round(l.lineX)}`);
      check(drawn.length === rows.length && drawn.every((l) => l.lineX !== null) && wrong.length === 0,
        `AC19 ${view}: every promoted ship is drawn past the warp line, and nobody else`, wrong.join("; ") || `${drawn.length} lanes`);
      // Finishing the ships' flight may have ended the replay already.
      if (await page.locator(T("replay-skip")).count()) await page.locator(T("replay-skip")).click().catch(() => {});
      await page.waitForSelector(T("league-result"), { timeout: 10_000 });
    }

    // No field from the server: the card alone, and no replay to offer.
    s.result = "held-nofield";
    await open(env, "race", { settle: false });
    await page.waitForSelector(T("league-result"), { timeout: 60_000 });
    card = await cardOf();
    check(card.stamp === "6th" && !card.replayed && (await page.getByRole("button", { name: "Watch the replay" }).count()) === 0,
      "AC19: with no field there is no replay and no replay button", JSON.stringify(card));

    // Promoted: the replay first, Skip to the card.
    s.result = "prize";
    await open(env, "race", { settle: false });
    await page.waitForSelector(T("league-replay"), { timeout: 60_000 });
    check(await page.locator(T("replay-skip")).isVisible(), "AC19: a promotion opens on the replay, with Skip");
    await page.locator(T("replay-skip")).click();
    await page.waitForSelector(T("league-result"), { timeout: 10_000 });
    card = await page.evaluate(() => ({
      stamp: document.querySelector(".du-result__stamp")?.textContent, line: document.querySelector(".du-result__line")?.textContent,
      move: [...document.querySelectorAll(".du-result__move > span[data-tier]")].map((x) => x.textContent),
    }));
    check(card.stamp === "Promoted" && squash(card.line) === "Mei Xin Chua · 3rd of 9 · 3,980 Lumens" && same(card.move, ["Volt", "Solar"]),
      "AC19: Skip goes to the PROMOTED card, Volt to Solar", JSON.stringify(card));
    check(!HELD.test(await page.evaluate(WORDS)), "AC19: the promoted card never says \"held\"");

    // Only on /leaderboard and /homepage.
    s.result = "held";
    await open(env, "race", { settle: false, path: "/homepage" });
    await page.waitForSelector(T("league-result"), { timeout: 120_000 })
      .then(() => ok("AC19: the result shows on /homepage"), () => bad("AC19: the result did not show on /homepage"));
    for (const path of ["/flashcards", "/chat", "/cases", "/studio"]) {
      const gets = s.resultGets;
      await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 120_000 });
      await page.waitForSelector("main", { timeout: 120_000 });
      await page.waitForTimeout(3000);
      const shown = await page.locator(`${T("league-result")}, ${T("league-replay")}`).count();
      check(shown === 0 && s.resultGets === gets, `AC19: the result never shows on ${path}`, `${shown} shown, ${s.resultGets - gets} reads`);
    }
    check(env.errors.length === 0, "the result raises no page error", env.errors.join(" | "));
    await close(env);

    // Reduced motion goes straight to the card, even on a promotion.
    const rm = await boot(b, { reduced: true });
    rm.s.result = "prize";
    await open(rm, "race", { settle: false });
    await rm.page.waitForSelector(T("league-result"), { timeout: 60_000 });
    await rm.page.waitForTimeout(800);
    check(!(await rm.page.evaluate(() => window.__replayed)), "AC19: under reduced motion a promotion goes straight to the card");
    await close(rm);
  }
} catch (e) {
  bad(`the harness crashed: ${String(e?.stack ?? e).split("\n").slice(0, 4).join(" | ")}`);
} finally {
  await b.close();
}

if (failed) {
  console.error(`\nleague_assert: ${failed} FAILED, ${passed} passed`);
  process.exit(1);
}
console.log(`\nleague_assert: all ${passed} checks passed`);
