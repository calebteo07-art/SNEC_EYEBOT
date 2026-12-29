/* The "After hours" gate (docs/design-locks.md, "404, error and empty states"). The craft gate
   measures how the states are BUILT; this one breaks the app on purpose and holds what a student
   then sees to the lock's acceptance criteria, against a mocked /api.

     1. THE 404 never redirects in silence: status 404, one sentence, one gold key, signed in and
        out. Staff get the staff room's note, anyone else signed in the corridor, and nobody
        signed out gets past the door of /admin.
     2. NO RAW ERROR on screen, ever: a short code, and the console holds the same code.
     3. FAILED IS NOT EMPTY: a failed read says what failed and reloads; an empty one never says
        it failed; an unknown count is dashes, never 0.
     4. ONE GOLD KEY a view at most, ONE IRIS a screen, and hers carries the torch in a failure.
     5. THE DOORS: the three at the end of the corridor whole, with their signs, at every size;
        each one on screen answers to its own middle.
     6. THE KEY is in view without scrolling at every size (an upright phone's deck wall excepted).
     7. CHECK-IN ON A PHONE: her bubble stays off the board and no stop's sign is cut off.
     8. OFFLINE: a pill in the HUD, or at the top of a page with none; gone when the signal is back.
     9. REDUCED MOTION: nothing loops, drops or swings.

   Run:  node frontend/tests/lost_assert.mjs [base]
*/
import { chromium } from "playwright";
import { admin, J, seededContext, signal, student, trainer } from "./_mocks.mjs";

const base = process.argv[2] ?? `http://127.0.0.1:${process.env.HARNESS_PORT ?? 3000}`;
const T = (id) => `[data-testid="${id}"]`;
let failed = 0;
/* CI's Linux draws these letters about 2% wider than Windows, so a line that just fits here can
   wrap there. Anywhere else every check runs a second time with 2% added to every letter. */
let wide = false;
const ok = (m) => console.log("PASS:", m + (wide ? " [wider letters]" : ""));
const bad = (m) => { console.error("FAIL:", m + (wide ? " [wider letters]" : "")); failed++; };
const check = (cond, m, detail = "") => (cond ? ok(m) : bad(`${m}${detail ? ` (${detail})` : ""}`));

const TOUCH = { hasTouch: true, isMobile: true };
const SIZES = {
  laptop: [1440, 900], phone: [390, 844, TOUCH], "small phone": [360, 640, TOUCH], "narrow phone": [320, 700, TOUCH],
  "sideways 740": [740, 360, TOUCH], "sideways 667": [667, 375, TOUCH], tablet: [820, 1180, TOUCH],
  "short laptop": [1366, 768], "laptop in a browser": [1280, 600],
};
const LOCKED = ["laptop", "phone", "sideways 740", "sideways 667"]; // the lock's four

const b = await chromium.launch();
async function boot(size, { user = student, setup, extra } = {}) {
  const [width, height, touch] = SIZES[size];
  const ctx = await seededContext(b, base, user, { width, height }, { reducedMotion: "reduce", ...touch, ...extra });
  // mockApis answers /auth/me with the student whoever asks; signed out, the server says 401.
  if (!user) await ctx.route("**/api/auth/me", (r) => r.fulfill(J({ detail: "Not signed in" }, 401)));
  if (setup) await setup(ctx);
  const page = await ctx.newPage();
  page.logs = [];
  page.on("console", (m) => { if (m.type() === "error") page.logs.push(m.text()); });
  return { ctx, page };
}
const go = (page, path) => page.goto(base + path, { waitUntil: "domcontentloaded" });
const down = (status = 500) => (r) => r.fulfill(J({ detail: "boom_internal_detail" }, status));

/* What a student can see and press. `key` is the first key inside `scope`: in the window, and the
   thing a finger on its middle would really hit. */
const look = (page, scope) => page.evaluate((sel) => {
  const seen = (e) => e.checkVisibility({ visibilityProperty: true });
  const root = document.querySelector(sel);
  const keys = [...root.querySelectorAll("a.gm-key, button.gm-key, .sr-btn")].filter(seen);
  const box = keys[0]?.getBoundingClientRect();
  const hit = box && document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  return {
    text: root.innerText.replace(/\s+/g, " ").trim(),
    page: document.body.innerText,
    keys: keys.map((k) => k.innerText.replace(/\s+/g, " ").trim()),
    keyInView: !!box && box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth && keys[0].contains(hit),
    golds: [...document.querySelectorAll(".gm-key--gold")].filter(seen).length,
    // Every standing Iris: this file's, and the ones the screens already have.
    irises: [...document.querySelectorAll('.lc-iris, [data-testid="iris"], .ci-iris, .wr-iris')].filter(seen).length,
    torch: !!root.querySelector(".lc-iris .lc-torch"),
    wave: root.querySelector(".lc-iris > img")?.getAttribute("src") ?? "",
    h1: document.querySelectorAll("h1").length,
    mains: document.querySelectorAll("main").length,
    // Words that run out of what holds them: a key, a pill, a plate on Home's floor.
    spilt: [...document.querySelectorAll(`${sel} .gm-key, .gm-pill, .hl-obj__plate`)].filter(seen).filter((e) => {
      const k = e.getBoundingClientRect(), walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      let out = k.right > innerWidth || k.left < 0;
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        if (!n.data.trim() || n.parentElement.closest(".gm-sr") || !seen(n.parentElement)) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        const t = r.getBoundingClientRect();
        out ||= t.right > k.right - 2 || t.left < k.left + 2;
      }
      return out;
    }).map((e) => e.innerText.replace(/\s+/g, " ")),
    // A panel's door keeps its whole sign inside the picture.
    signCut: [...root.querySelectorAll(":is(.lc-card__art, .lc-slip__art) .lc-door__sign")].filter(seen).filter((e) => {
      const s = e.getBoundingClientRect(), a = e.closest(".lc-card__art, .lc-slip__art").getBoundingClientRect();
      return s.top < a.top || s.left < a.left || s.right > a.right;
    }).length,
    overflow: document.documentElement.scrollWidth - innerWidth,
    loops: document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity).length,
  };
}, scope);
const RAW = /boom_internal|TypeError|undefined|null|Cannot read|is not a function|Minified React|digest|stack/i;
const ready = async (page, sel) => {
  await page.waitForSelector(sel, { timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  // Iris and her torch come in together once her picture has decoded, however busy the machine is.
  await page.waitForFunction(() => !document.querySelector(".lc-iris:not([data-there])"), null, { timeout: 15000 }).catch(() => {});
  if (wide) await page.evaluate(() => {
    const all = [...document.body.querySelectorAll("*")].filter((e) => e.style).map((e) => { const c = getComputedStyle(e); return [e, (parseFloat(c.letterSpacing) || 0) + parseFloat(c.fontSize) * 0.02]; });
    for (const [e, px] of all) e.style.letterSpacing = `${px}px`;
  });
  await page.waitForTimeout(350);
};

/* Is her torch PAINTED over the raised thumb? It was once in the document and visible to the DOM
   while the screen showed the bare thumb, so this reads the pixels: the torch's body is a blue that
   her skin and the red dark never are. */
async function torchPainted(page) {
  const clip = await page.evaluate(() => {
    const r = document.querySelector(".lc-torch .t-body")?.getBoundingClientRect();
    return r ? { x: r.left, y: r.top, width: r.width, height: r.height } : null;
  });
  if (!clip) return 0;
  const png = (await page.screenshot({ clip })).toString("base64");
  return page.evaluate(async (src) => {
    const img = new Image(); img.src = `data:image/png;base64,${src}`; await img.decode();
    const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
    const cx = cv.getContext("2d"); cx.drawImage(img, 0, 0);
    const d = cx.getImageData(0, 0, cv.width, cv.height).data;
    let blue = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 90 && d[i + 2] > d[i] * 1.5) blue++;
    return blue / (d.length / 4);
  }, png);
}

/* The doors that are drawn, and whether each one shows whole and answers to its own middle. */
const doors = (page) => page.evaluate(() => [...document.querySelectorAll(".lc-hall .lc-door")]
  .filter((d) => d.checkVisibility()).map((d) => {
    const hall = d.closest(".lc-hall").getBoundingClientRect();
    const parts = [d.querySelector(".lc-door__sign"), d.querySelector(".lc-door__frame")].map((e) => e.getBoundingClientRect());
    const front = document.querySelector(".lc-sign").getBoundingClientRect();
    const plate = document.querySelector(".lc-front");
    const panel = getComputedStyle(plate).backgroundImage !== "none" ? plate.getBoundingClientRect() : front;
    const cut = (r) => r.left < Math.max(0, hall.left) - 1 || r.right > Math.min(innerWidth, hall.right) + 1 || r.top < -1 || r.bottom > innerHeight + 1;
    const under = (r) => Math.min(r.right, panel.right) - Math.max(r.left, panel.left) > 2 && Math.min(r.bottom, panel.bottom) - Math.max(r.top, panel.top) > 2;
    const f = parts[1];
    // A side door's link is the flat strip over it, not the door.
    const link = d.closest("a") ?? d.closest(".lc-hall").querySelector(`.lc-tap[data-place="${d.dataset.place}"]`);
    const href = link?.getAttribute("href") ?? null;
    const at = document.elementFromPoint(f.left + f.width / 2, f.top + f.height / 2);
    return {
      place: d.dataset.place, end: !!d.closest(".lc-end"), lit: d.hasAttribute("data-lit"), href,
      whole: !parts.some((r) => cut(r) || under(r)), hits: !!at && (href ? at.closest("a")?.getAttribute("href") === href : d.contains(at)), tab: link?.getAttribute("tabindex") ?? null,
    };
  }));

try {
for (wide of process.platform === "linux" ? [false] : [false, true]) {
  // ── 1, 5, 6. The 404. ──
  for (const size of Object.keys(SIZES)) {
    const { ctx, page } = await boot(size);
    const res = await go(page, "/no/such/room");
    await ready(page, `${T("lost")}[data-doors]`);
    const s = await look(page, T("lost"));
    if (size === "laptop") {
      check(res.status() === 404 && new URL(page.url()).pathname === "/no/such/room", "404: a wrong link answers 404 and stays where it is", `${res.status()} ${page.url()}`);
      check(/Room not found/i.test(await page.title()), "404: the tab says so", await page.title());
      check(/doesn’t exist, or the link is old/.test(s.text), "404: one sentence says what is wrong", s.text);
      check(s.h1 === 1 && s.mains === 1, "404: one h1, one main", `${s.h1}/${s.mains}`);
      check(s.irises === 1 && s.torch, "404: one Iris, with her torch", `${s.irises} ${s.torch}`);
      const hrefs = await page.locator(`${T("lost")} nav a`).evaluateAll((as) => as.map((a) => a.getAttribute("href")));
      check(JSON.stringify(hrefs) === JSON.stringify(["/homepage", "/flashcards", "/cases", "/chat", "/leaderboard"]), "404: the keys are the five rooms, Home first", hrefs.join(" "));
      // Pointing at a key opens its door, and so does tabbing to it.
      await page.locator(T("lost-cards")).focus();
      check((await page.locator(".lc-door[data-open]").evaluateAll((d) => d.map((x) => x.dataset.place))).join() === "cards", "404: a focused key swings its own door open");
    }
    check(s.golds === 1 && /continue home/i.test(s.keys[0]), `404 ${size}: CONTINUE HOME is the one gold key`, s.keys.join(" | "));
    check(s.keyInView, `404 ${size}: the gold key is in view without scrolling`);
    check(s.spilt.length === 0, `404 ${size}: every key holds its words`, s.spilt.join(" | "));
    check(s.overflow <= 0, `404 ${size}: no sideways overflow`, String(s.overflow));
    check(s.loops === 0, `404 ${size}: nothing loops with reduced motion`, String(s.loops));
    const d = await doors(page);
    const ends = d.filter((x) => x.end);
    check(ends.length === 3 && ends.every((x) => x.whole), `404 ${size}: the three end doors are whole, signs and all`, JSON.stringify(ends.filter((x) => !x.whole)));
    check(d.every((x) => x.hits), `404 ${size}: every door on screen answers to its own middle`, JSON.stringify(d.filter((x) => !x.hits)));
    if (LOCKED.includes(size)) check(d.length === 5, `404 ${size}: all five doors are there`, String(d.length));
    check(d.every((x) => x.lit && x.tab === "-1"), `404 ${size}: signed in, every door is lit, and none is a second tab stop`);
    await ctx.close();
  }
  {
    const { ctx, page } = await boot("phone");
    await go(page, "/no/such/room");
    await ready(page, `${T("lost")}[data-doors]`);
    await page.locator('.lc-door[data-place="tutor"]').click({ force: true });
    await page.waitForURL("**/chat", { timeout: 20000 }).then(() => ok("404: a tapped door goes to its room"), () => bad(`404: a tapped door went to ${page.url()}`));
    await ctx.close();
  }
  for (const size of ["laptop", "phone"]) {
    const { ctx, page } = await boot(size, { user: null });
    const res = await go(page, "/no/such/room");
    await ready(page, T("lost"));
    await page.waitForFunction((s) => /sign in/i.test(document.querySelector(s)?.innerText ?? ""), T("lost-home"), { timeout: 10000 }).catch(() => {});
    const s = await look(page, T("lost"));
    const d = await doors(page);
    check(res.status() === 404 && s.keys.length === 1 && /sign in/i.test(s.keys[0]) && s.golds === 1, `404 signed out ${size}: one key, SIGN IN`, s.keys.join(" | "));
    check((await page.locator(T("lost-home")).getAttribute("href")) === "/", `404 signed out ${size}: it goes to sign-in`);
    check(d.filter((x) => x.lit).map((x) => x.place).join() === "home", `404 signed out ${size}: only Home's door is lit`, d.filter((x) => x.lit).map((x) => x.place).join());
    await ctx.close();
  }
  for (const [who, user] of [["admin", admin], ["trainer", trainer], ["student", student]]) {
    const { ctx, page } = await boot("laptop", { user });
    const res = await go(page, "/admin/no-such-page");
    const staff = who === "admin" || who === "trainer";
    await ready(page, staff ? T("staff-note") : T("lost")).catch(() => {});
    const note = await page.locator(T("staff-note")).count(), corridor = await page.locator(T("lost")).count();
    check(res.status() === 404 && (staff ? note === 1 && corridor === 0 : note === 0 && corridor === 1),
      `a wrong /admin link gives ${who} ${staff ? "the staff room's note" : "the corridor"}`, `${res.status()} note ${note} corridor ${corridor} ${page.url()}`);
    if (staff) {
      const s = await look(page, T("staff-note"));
      check(s.h1 === 1 && s.mains === 1 && s.irises === 0 && (await page.locator(T("sr-room")).count()) === 1, `${who}: it is inside the staff room, one h1, no Iris`, JSON.stringify({ h1: s.h1, mains: s.mains, irises: s.irises }));
    }
    await ctx.close();
  }
  {
    // Signed out, every /admin address is guarded before a page is chosen (src/proxy.ts).
    const { ctx, page } = await boot("laptop", { user: null });
    await go(page, "/admin/no-such-page");
    const door = await page.locator("#email").waitFor({ timeout: 10_000 }).then(() => true, () => false);
    check(door && new URL(page.url()).pathname === "/" && (await page.locator(`${T("staff-note")}, ${T("lost")}`).count()) === 0,
      "a wrong /admin link asks a signed-out visitor to sign in first", page.url());
    await ctx.close();
  }

  // ── 2. The crash: a body no screen can draw. ──
  const CRASHES = [
    { name: "a student screen", path: "/homepage", hud: true, broken: ["**/api/home", { quests: [null], chest: null, boost: null, league: null }] },
    { name: "check-in", path: "/checkin", broken: ["**/api/checkin/question", { question_id: "X", question: "Q", topic: "T", options: 5 }] },
  ];
  for (const c of CRASHES) for (const size of ["laptop", "short laptop", "phone", "small phone", "narrow phone", "sideways 740", "sideways 667"]) {
    let mended = false;
    const { ctx, page } = await boot(size, { setup: (x) => x.route(c.broken[0], (r) => (mended ? r.fallback() : r.fulfill(J(c.broken[1])))) });
    await go(page, c.path);
    await ready(page, T("crash"));
    const s = await look(page, T("crash"));
    check(s.keyInView && s.golds === 1 && /reload/i.test(s.keys[0]), `crash, ${c.name}, ${size}: RELOAD is the one gold key, in view`, `${s.keyInView} ${s.golds} ${s.keys.join(" | ")}`);
    check(s.overflow <= 0 && s.loops === 0, `crash, ${c.name}, ${size}: no overflow, no loops`, `${s.overflow} ${s.loops}`);
    check(s.spilt.length === 0, `crash, ${c.name}, ${size}: every key holds its words`, s.spilt.join(" | "));
    const torch = await torchPainted(page);
    check(torch > 0.4, `crash, ${c.name}, ${size}: the torch is painted over her thumb`, `${Math.round(torch * 100)}% of it`);
    const red = await page.evaluate(() => {
      const b = document.querySelector(".lc-beacon").getBoundingClientRect();
      const over = [...document.querySelectorAll(".lc-front, .lc-sign, .gm-hud > *")].filter((e) => getComputedStyle(e).backgroundImage !== "none").map((e) => e.getBoundingClientRect());
      return { h: b.height, hid: over.some((r) => Math.min(r.right, b.right) > Math.max(r.left, b.left) && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1) };
    });
    check(red.h > 0 && !red.hid, `crash, ${c.name}, ${size}: the red light is in view`, JSON.stringify(red));
    if (c.name === "check-in") {
      const line = await page.locator(".lc-line").innerText();
      check(/check-in/i.test(line) && /skipping can cost your streak/i.test(line), `crash, check-in, ${size}: it names what SKIP TODAY skips and what that can cost`, line);
    }
    // Outside the shell there are no tabs, and check-in stands in front of every other screen: with
    // the question still broken, its own skip must get the student into the app.
    const out = page.locator(T("crash-out"));
    check((await out.count()) === (c.hud ? 0 : 1), `crash, ${c.name}, ${size}: ${c.hud ? "the tabs are the way out" : "it brings its own way out"}`);
    if (!c.hud) {
      const box = await out.boundingBox(), win = page.viewportSize();
      check(box && box.x >= 0 && box.x + box.width <= win.width && box.y + box.height <= win.height, `crash, ${c.name}, ${size}: and it is in view`, JSON.stringify(box));
      if (size === "phone") {
        const other = await ctx.newPage();
        await go(other, c.path); await ready(other, T("crash"));
        await other.locator(T("crash-out")).click({ force: true });
        await other.waitForSelector(T("quest-board"), { timeout: 30000 }).then(() => ok(`crash, ${c.name}: SKIP TODAY gets out to Home while check-in is still broken`), () => bad(`crash, ${c.name}: SKIP TODAY did not get out (${other.url()})`));
        await other.close();
        await page.evaluate(() => localStorage.removeItem("eyebot_checkin_date"));
      }
    }
    if (size === "laptop") {
      const code = await page.locator(T("crash-code")).innerText();
      check(/^[0-9A-F]{6}$/.test(code), `crash, ${c.name}: a six-character code to read out`, code);
      check(page.logs.some((l) => l.includes(`[EyeBot ${code}]`)), `crash, ${c.name}: the console holds the same code`, page.logs.join(" | ").slice(0, 200));
      check(!RAW.test(s.page), `crash, ${c.name}: the error's own words are nowhere on screen`, s.page.slice(0, 200));
      check(s.mains === 1 && s.irises === 1 && s.torch, `crash, ${c.name}: one main, one Iris, with her torch`, `${s.mains} ${s.irises} ${s.torch}`);
      check((await page.locator(T("game-shell")).count() === 1) === !!c.hud && (await page.locator(T("hud-lumens")).count() === 1) === !!c.hud,
        `crash, ${c.name}: ${c.hud ? "the HUD stays up" : "it has the whole page"}`);
      mended = true;
      await page.locator(T("lost-reload")).click({ force: true });
      await page.waitForSelector(c.hud ? T("quest-board") : "button.ci-lane", { timeout: 30000 })
        .then(() => ok(`crash, ${c.name}: RELOAD brings the screen back`), () => bad(`crash, ${c.name}: RELOAD did not bring the screen back`));
    }
    await ctx.close();
  }
  {
    const { ctx, page } = await boot("laptop", { user: admin, setup: (x) => x.route("**/api/admin/cohort-analytics*", (r) => r.fulfill(J({ topics: [null], topic_ranking: [null], disciplines: 5 }))) });
    await go(page, "/admin/topics");
    await ready(page, T("staff-note")).catch(() => {});
    if (await page.locator(T("staff-note")).count()) {
      const s = await look(page, T("staff-note"));
      const code = await page.locator(T("crash-code")).innerText();
      check(/^[0-9A-F]{6}$/.test(code) && !RAW.test(s.page), "a staff page that crashes shows the note and a code, never the error", s.page.slice(0, 200));
      check((await page.locator(T("sr-room")).count()) === 1 && s.irises === 0, "and the staff room's own bar stays");
    } else bad(`a broken staff page did not show the note (${(await page.locator("body").innerText()).slice(0, 160)})`);
    await ctx.close();
  }

  // ── 3, 4, 6. Each failed read, and each empty one. ──
  const EMPTY_LEAGUE = { entries: [], you_hidden: false, roles: ["OA"], division: 2, division_name: "Volt", division_multiplier: 1.1, division_multipliers: [1, 1.1, 1.25, 1.5, 2], pool_size: 0, promote_count: 3 };
  const STATES = [
    { id: "cases-failed", path: "/cases", api: ["**/api/cases", down()], says: /patients/, golds: 1 },
    { id: "cases-empty", path: "/cases", api: ["**/api/cases", (r) => r.fulfill(J({ cases: [] }))], empty: true, golds: 1 },
    { id: "league-failed", path: "/leaderboard", api: ["**/api/leaderboard**", down()], says: /board/, golds: 1 },
    // The server's own fallback when it cannot read the cohort: 200, nobody, and no ladder.
    { id: "league-failed", name: "league-outage", path: "/leaderboard", api: ["**/api/leaderboard**", (r) => r.fulfill(J({ entries: [], you_hidden: false, roles: [], division: 1, division_name: "Ember", division_multiplier: 1, division_multipliers: [], pool_size: 0, promote_count: 0 }))], says: /board/, golds: 1 },
    { id: "league-empty", path: "/leaderboard", api: ["**/api/leaderboard**", (r) => r.fulfill(J(EMPTY_LEAGUE))], empty: true, golds: 1 },
    { id: "consult-failed", path: "/cases/C001/talk", api: ["**/api/cases/C001/station", down()], says: /consult room/, golds: 1 },
    { id: "consult-missing", path: "/cases/C404/talk", api: ["**/api/cases/C404/station", down(404)], empty: true, golds: 1 },
    { id: "consult-locked", path: "/cases/C004/talk", api: ["**/api/cases/C004/station", down(403)], empty: true, golds: 1 },
    { id: "quests-failed", path: "/homepage", api: ["**/api/home", down()], says: /quests/, golds: 1, slip: true },
    { id: "checkin-failed", path: "/checkin", api: ["**/api/checkin/question", down()], says: /question/, golds: 1, slip: true },
    { id: "flash-topics-failed", path: "/flashcards", api: ["**/api/flashcards/topics", down()], says: /decks/, golds: 1, slip: true, below: ["phone", "small phone", "narrow phone"] },
  ];
  for (const st of STATES) for (const size of ["laptop", "laptop in a browser", "phone", "small phone", "narrow phone", "sideways 740", "sideways 667"]) {
    const { ctx, page } = await boot(size, { setup: (x) => x.route(...st.api) });
    await go(page, st.path);
    const at = `${st.name ?? st.id} ${size}`;
    try { await ready(page, T(st.id)); } catch { bad(`${at}: never appeared (${(await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 160)})`); await ctx.close(); continue; }
    const s = await look(page, T(st.id));
    check(s.spilt.length === 0, `${at}: every key, pill and plate holds its words`, s.spilt.join(" | "));
    check(s.signCut === 0, `${at}: the door's sign is whole`);
    check(s.golds === st.golds, `${at}: ${st.golds} gold key${st.golds === 1 ? "" : "s"} on screen`, String(s.golds));
    check(st.below?.includes(size) || s.keyInView, `${at}: its key is in view without scrolling`);
    check(s.overflow <= 0 && s.loops === 0, `${at}: no overflow, no loops with reduced motion`, `${s.overflow} ${s.loops}`);
    if (st.path === "/cases" && /phone/.test(size)) {
      const gap = await page.evaluate(() => document.querySelector(".gm-nav").getBoundingClientRect().top - document.querySelector(".wr-hall").getBoundingClientRect().bottom);
      check(gap <= 0.5, `${at}: the floor runs down to the tab bar`, `${gap}px short`);
    }
    if (size !== "laptop") { await ctx.close(); continue; }
    check(!RAW.test(s.page), `${at}: the server's own words are nowhere on screen`);
    check(s.irises <= 1 && (st.slip ? !s.wave : s.irises === 1), `${at}: one Iris on the screen`, String(s.irises));
    if (st.empty) check(!/failed|couldn’t|could not|error|reload/i.test(s.text), `${at}: an empty place never says it failed`, s.text);
    else {
      check(st.says.test(s.text) && s.keys.some((k) => /reload/i.test(k)), `${at}: says what did not load, and offers a reload`, s.text);
      check(/\b(safe|lost|still plays)\./.test(s.text), `${at}: says what is safe`, s.text);
      if (!st.slip) {
        const lamp = await page.evaluate((sel) => { const c = document.querySelector(sel); return { cone: !!c.querySelector(".lc-cone"), shade: !!c.querySelector(".lc-set__shade") }; }, T(st.id));
        check(!lamp.cone && lamp.shade, `${at}: the lamp is out too`, JSON.stringify(lamp));
        const torch = await torchPainted(page);
        check(torch > 0.4, `${at}: her torch is painted`, `${Math.round(torch * 100)}% of it`);
      }
      check(st.slip || s.torch, `${at}: Iris carries the torch, never the thumb`);
    }
    if (st.path === "/cases") {
      const board = await page.locator(".wr-board").innerText();
      check(st.empty ? /\b0\b/.test(board) : /--/.test(board) && !/\b0\b/.test(board), `${at}: the board reads ${st.empty ? "0, which is true" : "dashes, not 0"}`, board.replace(/\s+/g, " "));
      check((await page.locator(`${T("call-in")}, .wr-kiosk, .wr-signs, .wr-chart`).count()) === 0, `${at}: nobody to pick, so no search, signs, chart or CALL IN`);
    }
    await ctx.close();
  }
  {
    // The League's lock keeps every surface on its screen past 270 degrees. The card's lip is
    // outline ink, the border's own colour painted at its foot: a line, not a surface.
    const { ctx, page } = await boot("laptop", { setup: (x) => x.route("**/api/leaderboard**", down()) });
    await go(page, "/leaderboard");
    await ready(page, T("league-failed"));
    const hues = await page.evaluate((sel) => {
      const cv = document.createElement("canvas"); cv.width = cv.height = 1;
      const cx = cv.getContext("2d", { willReadFrequently: true });
      const hue = (css) => {
        cx.clearRect(0, 0, 1, 1); cx.fillStyle = css; cx.fillRect(0, 0, 1, 1);
        const [r, g, bl] = [...cx.getImageData(0, 0, 1, 1).data].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
        const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl);
        const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
        return Math.hypot(a, bb) < 0.02 ? null : Math.round(((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360);
      };
      const card = document.querySelector(sel);
      const ink = getComputedStyle(card).borderBottomColor;
      const stops = (getComputedStyle(card).backgroundImage.match(/(?:oklch|oklab|rgba?|color)\([^()]*\)/g) ?? []).filter((c) => c !== ink);
      return { plate: stops.map(hue), wall: hue(getComputedStyle(card.querySelector(".lc-card__art")).backgroundColor) };
    }, T("league-failed"));
    check(hues.plate.length >= 2 && [...hues.plate, hues.wall].every((h) => h === null || h >= 270), "the League's card is its own violet, past 270 degrees", JSON.stringify(hues));
    await ctx.close();
  }
  {
    // The streak sheet: its read fails, the HUD's own number is unknown, and the sheet says why.
    const { ctx, page } = await boot("phone", { setup: (x) => x.route("**/api/progress", down()) });
    await go(page, "/homepage");
    await page.waitForSelector(T("hud-streak"), { timeout: 30000 });
    await page.waitForTimeout(3500); // the read's own retries
    await page.locator(T("hud-streak")).click({ force: true });
    await ready(page, T("streak-failed")).then(async () => {
      const s = await look(page, T("streak-failed"));
      check(/streak/.test(s.text) && s.keyInView && s.keys.some((k) => /reload/i.test(k)), "the streak sheet says the streak did not load, with a reload in view", s.text);
    }, () => bad("the streak sheet never said its streak did not load"));
    await ctx.close();
  }

  {
    // Still loading is not failed.
    const { ctx, page } = await boot("phone", { setup: (x) => x.route("**/api/progress", () => {}) });
    await go(page, "/homepage");
    await page.waitForSelector(T("hud-streak"), { timeout: 30000 });
    await page.locator(T("hud-streak")).click({ force: true });
    await page.getByText("Loading your streak").waitFor({ timeout: 8000 }).catch(() => {});
    check((await page.getByText("Loading your streak").count()) === 1 && (await page.locator(T("streak-failed")).count()) === 0, "a streak still loading is not called a failure");
    await ctx.close();
  }
  {
    // A valid cookie with no saved user: nobody is told to sign in while the answer is coming.
    const { ctx, page } = await boot("laptop", { setup: async (x) => {
      await x.addInitScript(() => localStorage.removeItem("eyebot_user_v1"));
      await x.route("**/api/auth/me", async (r) => { await new Promise((t) => setTimeout(t, 2500)); await r.fulfill(J(student)).catch(() => {}); });
    } });
    await go(page, "/no/such/room");
    await ready(page, T("lost"));
    check(!/sign in/i.test(await page.locator(T("lost")).innerText()), "404: nobody is told to sign in before we know they are out");
    await page.waitForSelector(`${T("lost")}[data-doors]`, { timeout: 10000 }).then(() => ok("404: and the five doors light once we know"), () => bad("404: the doors never lit for a signed-in student with no saved user"));
    await ctx.close();
  }

  // ── 7. Check-in on a phone. ──
  for (const [width, height] of [[390, 844], [390, 664], [375, 667], [360, 640], [320, 700], [430, 932], [740, 360], [667, 375]]) {
    for (const state of ["failed", "question"]) {
      const ctx = await seededContext(b, base, student, { width, height }, { reducedMotion: "reduce", ...TOUCH });
      if (state === "failed") await ctx.route("**/api/checkin/question", down());
      const page = await ctx.newPage();
      await go(page, "/checkin");
      await ready(page, state === "failed" ? T("checkin-failed") : "button.ci-lane");
      const m = await page.evaluate(() => {
        const r = (e) => e.getBoundingClientRect();
        const say = document.querySelector(".ci-iris__say"), board = document.querySelector(".ci-board");
        const a = say?.checkVisibility() ? r(say) : null, c = r(board);
        const rail = document.querySelector(".ci-map__scroll"), floor = r(rail).bottom;
        // A ring is a shadow and does not measure, so today's plate must clear it by 2px.
        const cut = [...rail.querySelectorAll(".ci-st *")].filter((e) => e.checkVisibility() && r(e).height > 0 && r(e).bottom > floor + 0.5).map((e) => `${e.className}: ${Math.round((r(e).bottom - floor) * 10) / 10}`);
        return {
          over: a ? Math.max(0, Math.min(a.right, c.right) - Math.max(a.left, c.left)) * Math.max(0, Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top)) : 0,
          off: a ? a.left < 0 || a.right > innerWidth : false,
          cut, wide: document.documentElement.scrollWidth - innerWidth, say: say?.innerText ?? "",
          buried: [".ci-sound", ".ci-skip"].filter((s) => {
            const e = document.querySelector(s), q = r(e), x = q.left + q.width / 2;
            if (q.top < 0 || q.bottom > innerHeight) return false; // down the page, not under anything
            return [0.15, 0.5, 0.85].some((f) => !e.contains(document.elementFromPoint(x, q.top + q.height * f)));
          }),
        };
      });
      const at = `check-in ${state} ${width}x${height}`;
      check(m.over === 0 && !m.off, `${at}: Iris's bubble is on screen and off the board`, JSON.stringify(m));
      check(m.cut.length === 0, `${at}: every stop's sign shows whole`, m.cut.join(", "));
      check(m.buried.length === 0, `${at}: nothing lies over the sound key or SKIP TODAY`, m.buried.join(", "));
      if (state === "failed") check(/lights are out/i.test(m.say) && !/which gate/i.test(m.say), `${at}: she does not ask for a gate that is not there`, m.say);
      await ctx.close();
    }
  }

  // ── 8. Offline. ──
  for (const size of ["laptop", "phone", "narrow phone", "sideways 667"]) {
    const { ctx, page } = await boot(size);
    await go(page, "/homepage");
    await ready(page, T("quest-board"));
    check((await page.locator(T("signal-lost")).count()) === 0, `offline ${size}: no pill while the signal is good`);
    await signal(page, false);
    await page.waitForSelector(T("signal-lost"), { timeout: 5000 }).catch(() => {});
    const o = await page.evaluate((sel) => {
      const pills = [...document.querySelectorAll(sel)];
      const p = pills[0]?.getBoundingClientRect();
      const others = [...document.querySelectorAll('.gm-hud a, .gm-hud button, [data-testid="hud-lumens"]')].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect());
      return {
        n: pills.length, inHud: !!pills[0]?.closest(".gm-hud"), risk: document.querySelectorAll('[data-testid="streak-risk"]').length, text: pills[0]?.innerText.replace(/\s+/g, " ") ?? "",
        clash: p ? others.filter((r) => Math.min(r.right, p.right) - Math.max(r.left, p.left) > 1 && Math.min(r.bottom, p.bottom) - Math.max(r.top, p.top) > 1).length : -1,
        inView: !!p && p.left >= 0 && p.right <= innerWidth && p.top >= 0, overflow: document.documentElement.scrollWidth - innerWidth,
      };
    }, T("signal-lost"));
    check(o.n === 1 && o.inHud && o.inView && o.clash === 0 && o.overflow <= 0, `offline ${size}: one pill, in the HUD, covering nothing`, JSON.stringify(o));
    check(o.risk === 0 && /signal lost/i.test(o.text) && /can’t save/i.test(o.text), `offline ${size}: it says what stops working, in the streak clock's place`, o.text);
    const spilt = (await look(page, "body")).spilt;
    check(spilt.length === 0, `offline ${size}: every key, pill and plate holds its words`, spilt.join(" | "));
    const home = await page.evaluate(() => ({
      golds: document.querySelectorAll('[data-testid^="quest-claim"].gm-key--gold').length, claims: document.querySelectorAll('[data-testid^="quest-claim"]').length,
      chest: document.querySelector('[data-testid="chest-tile"]').innerText, say: document.querySelector('[data-testid="greeting"]').innerText,
      pose: document.querySelector('[data-testid="iris"]').dataset.mood,
    }));
    check(home.claims > 0 && home.golds === 0 && /needs signal/i.test(home.chest) && !/tap to open/i.test(home.chest), `offline ${size}: nothing that needs the signal glows`, JSON.stringify(home));
    check(/no signal\. saved work is safe/i.test(home.say) && home.pose !== "idle" && home.pose !== "groove", `offline ${size}: Iris says so, with no thumbs-up`, JSON.stringify(home));
    await signal(page, true);
    await page.waitForFunction((sel) => !document.querySelector(sel), T("signal-lost"), { timeout: 5000 })
      .then(() => ok(`offline ${size}: the pill goes when the signal is back`), () => bad(`offline ${size}: the pill stayed after the signal came back`));
    await ctx.close();
  }
  for (const size of ["laptop", "short laptop", "phone", "sideways 740", "sideways 667"]) {
    const { ctx, page } = await boot(size);
    let sent = 0, up = false;
    await ctx.route("**/api/checkin/answer", (r) => { if (!up) return r.abort("internetdisconnected"); sent++; return r.fulfill(J({ correct: true, correct_answer: "Epithelium", feedback: "" })); });
    await go(page, "/checkin");
    await ready(page, "button.ci-lane");
    await signal(page, false);
    await page.waitForSelector(T("signal-lost"), { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(200);
    const strip = await page.evaluate((sel) => {
      const box = (q) => document.querySelector(q)?.getBoundingClientRect();
      const r = box(sel), ci = box(".ci"), skip = box(".ci-skip"), snd = box(".ci-sound"), pill = document.querySelector(`${sel} .gm-pill`);
      const lanes = [...document.querySelectorAll("button.ci-lane")];
      return r ? {
        top: r.top, bottom: r.bottom, page: ci.top, wide: document.documentElement.scrollWidth - innerWidth, fits: pill.scrollWidth <= innerWidth,
        cut: [skip, snd].filter((q) => q.bottom > innerHeight || q.top < r.bottom).length, foot: Math.round(skip.bottom - innerHeight),
        off: lanes.length === 4 && lanes.every((l) => l.classList.contains("is-off")),
        say: document.querySelector(".ci-iris__say").innerText, text: pill.innerText.replace(/\s+/g, " "),
      } : null;
    }, `.lc-signal-top:has(${T("signal-lost")})`);
    check(strip && strip.top === 0 && strip.page >= strip.bottom && strip.wide <= 0 && strip.fits, `offline check-in ${size}: a strip in its own row at the top, over nothing`, JSON.stringify(strip));
    check(strip?.cut === 0, `offline check-in ${size}: SKIP TODAY and the sound key are still whole and in view`, JSON.stringify(strip));
    check(strip?.off && /wait for signal/i.test(strip.say) && !/which gate/i.test(strip.say) && /until you’re back/.test(strip.text), `offline check-in ${size}: the gates dim, and Iris says to wait`, JSON.stringify(strip));
    await page.locator("button.ci-lane").first().click({ force: true });
    await page.getByText("that tap didn’t count").first().waitFor({ timeout: 5000 }).catch(() => {});
    const told = (await page.getByText("that tap didn’t count").count()) > 0, reload = await page.getByText("Reload the page").count();
    check(told && !reload && (await page.locator("button.ci-lane:not([aria-disabled])").count()) === 4, `offline check-in ${size}: a tap that cannot be sent says so, and the gates stay usable`, `${told} ${reload}`);
    up = true;
    await signal(page, true);
    await page.waitForSelector(T("signal-lost"), { state: "detached", timeout: 5000 }).catch(() => {});
    await page.locator("button.ci-lane").first().click({ force: true });
    await page.getByText("All aboard").first().waitFor({ timeout: 8000 }).then(() => check(sent === 1, `offline check-in ${size}: and with the signal back the same tap counts, once`, String(sent)), () => bad(`offline check-in ${size}: the gates never opened again`));
    await ctx.close();
  }
}
} catch (e) {
  bad(`harness crashed: ${e?.stack ?? e}`);
} finally {
  await b.close();
}
if (failed) { console.error(`\n${failed} "AFTER HOURS" ASSERTION(S) FAILED`); process.exit(1); }
console.log("\nALL \"AFTER HOURS\" CHECKS PASSED");
