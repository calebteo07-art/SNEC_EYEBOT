/* The staff room harness: /admin, the staff console, in a real browser (docs/design-locks.md,
 * "The staff room", locked 2026-12-16). Every /api call is mocked (_mocks.mjs, plus the
 * per-test routes below, registered after seededContext so they win).
 *
 * Auto-gated: gated_harnesses() discovers any frontend/tests/*.mjs that is not `_`-prefixed
 * and imports playwright, so this needs no registration.
 *
 *   bash scripts/start-harness.sh serve
 *   node frontend/tests/console_assert.mjs http://127.0.0.1:3000
 *
 * It replaces the 2026-08 console's harness and keeps every guard that one earned: the
 * landmarks, the paired role gates, the at-risk count agreeing with its list, a null trend
 * bucket drawn as a gap, the discipline switch re-querying, the note draft surviving the 30 s
 * poll, peers counted by peers_n, a null mastery block vanishing, and the reads that must
 * fail loud. The lock's acceptance criteria are what each block below defends. */
import { chromium } from "playwright";
import { ADMIN_CASES, admin, trainer, student, seededContext, MASTERY, J } from "./_mocks.mjs";

/* argv[2] FIRST: that is how start-harness.sh's run() passes the base, and it is the only
   channel that carries HARNESS_PORT. The env fallback stays for direct invocations. */
const BASE = process.argv[2] ?? process.env.HARNESS_BASE ?? "http://127.0.0.1:3000";
const ROUTES = ["/admin", "/admin/students", "/admin/students/S001", "/admin/topics", "/admin/accounts", "/admin/audit"];
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };
const threw = (label, e) => fails.push(`${label}: threw — ${String(e.message).split("\n")[0]}`);

const browser = await chromium.launch();

/* A missing room after 15 s is a failed BOOT, not a slow animation: report it as one line
   rather than a stack trace that buries which harness broke inside the `all` sweep. */
async function boot(page, path, label) {
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  try {
    await page.waitForSelector('[data-testid="sr-room"] main h1', { timeout: 15000 });
    return true;
  } catch {
    fails.push(`${label}: ${path} never booted (no staff room h1 after 15s)`);
    return false;
  }
}
/** Wait until no region is still loading. */
const settled = (page) => page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15000 }).catch(() => null);
const dead = (status = 503) => (r) => r.fulfill({
  status, contentType: "application/json", body: JSON.stringify({ detail: "Unavailable. Please try again." }),
});

/* ═══════════ 1. The room itself, as an admin, on every route ═══════════ */
{
  const ctx = await seededContext(browser, BASE, admin, { width: 1440, height: 900 });
  const page = await ctx.newPage();
  for (const path of ROUTES) {
    if (!(await boot(page, path, "admin"))) continue;
    try {
      await settled(page);
      const c = await page.evaluate(() => ({
        main: document.querySelectorAll("main").length,
        h1: document.querySelectorAll("h1").length,
        nav: document.querySelectorAll("nav").length,
        game: document.querySelectorAll(".gm, .aurora-shell, .aurora-rail, [data-testid=game-hud], .cs-shell").length,
      }));
      check(c.main === 1 && c.h1 === 1 && c.nav === 1,
        `${path}: landmarks main=${c.main} h1=${c.h1} nav=${c.nav}, expected exactly one of each`);
      check(c.game === 0, `${path}: ${c.game} game shell, rail, HUD or old console node(s) in the staff room`);
      for (const href of ["/admin/accounts", "/admin/audit"]) {
        const n = await page.locator(`.sr-bar nav a[href="${href}"]`).count();
        check(n === 1, `${path}: an ADMIN is missing the ${href} tab (found ${n})`);
      }
      const current = await page.locator('.sr-bar nav a[aria-current="page"]').getAttribute("href").catch(() => null);
      const want = path.startsWith("/admin/students") ? "/admin/students" : path;
      check(current === want, `${path}: the open tab is ${current}, expected ${want}`);
      // The switch shows only where it moves figures: Today, Students, Topics.
      const seg = await page.locator('[data-testid="sr-discipline"]').count();
      const wants = ["/admin", "/admin/students", "/admin/topics"].includes(path);
      check(seg === (wants ? 1 : 0), `${path}: discipline switch ${seg ? "shown" : "absent"}, expected ${wants ? "shown" : "absent"}`);
      check((await page.locator('[data-testid="sr-student-app"]').count()) === 1, `${path}: no "Student app" link`);
    } catch (e) { threw(`admin ${path}`, e); }
  }
  // The console's own Sign out ends the session: the user record goes and the room bounces.
  try {
    await boot(page, "/admin", "sign-out");
    await page.locator('[data-testid="sr-signout"]').click();
    await page.waitForFunction(() => !location.pathname.startsWith("/admin"), null, { timeout: 10000 }).catch(() => null);
    const gone = await page.evaluate(() => localStorage.getItem("eyebot_user_v1") === null);
    check(gone && !new URL(page.url()).pathname.startsWith("/admin"), `Sign out left the user signed in (url=${page.url()})`);
  } catch (e) { threw("sign-out", e); }
  await ctx.close();
}

/* ═══════════ 2. A trainer: the teaching parts only, in pairs ═══════════ */
{
  const ctx = await seededContext(browser, BASE, trainer, { width: 1440, height: 1000 });
  const page = await ctx.newPage();
  if (await boot(page, "/admin", "trainer")) {
    try {
      check(new URL(page.url()).pathname === "/admin", `AdminGuard bounced a TRAINER off /admin (url=${page.url()})`);
      for (const href of ["/admin/accounts", "/admin/audit"]) {
        // Hiding the tab is presentation; typing the URL must bounce too.
        check((await page.locator(`.sr-bar a[href="${href}"]`).count()) === 0, `the admin-only ${href} tab is shown to a trainer`);
        await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
        await page.waitForFunction((h) => location.pathname !== h, href, { timeout: 10000 }).catch(() => null);
        check(new URL(page.url()).pathname !== href, `a TRAINER reached ${href} by typing the URL; the route does not re-guard`);
      }
      // The two pools are disjoint curricula: the switch must RE-QUERY both cohort reads.
      await boot(page, "/admin", "trainer switch");
      await settled(page);
      const want = (part) => page.waitForRequest(
        (r) => r.url().includes(part) && new URL(r.url()).searchParams.get("discipline") === "ot", { timeout: 8000 },
      ).catch(() => null);
      const [ca, pt] = [want("/api/admin/cohort-analytics"), want("/api/admin/performance-trend")];
      await page.locator('[data-testid="sr-discipline"] button[data-discipline="ot"]').click();
      check(!!(await ca), "the discipline switch issued no cohort-analytics request with discipline=ot");
      check(!!(await pt), "the discipline switch issued no performance-trend request with discipline=ot");
      check((await page.locator('[data-testid="sr-discipline"] button[data-discipline="ot"]').getAttribute("aria-pressed")) === "true",
        "the OT button does not say it is pressed");
    } catch (e) { threw("trainer", e); }
  }
  await ctx.close();
}

/* ═══════════ 3. A student never reaches the cohort ═══════════ */
{
  const ctx = await seededContext(browser, BASE, student, { width: 1440, height: 900 });
  const page = await ctx.newPage();
  for (const path of ROUTES) {
    try {
      await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => !location.pathname.startsWith("/admin"), null, { timeout: 10000 }).catch(() => null);
      check(!new URL(page.url()).pathname.startsWith("/admin"), `AdminGuard let a STUDENT onto ${path} (cohort data leak)`);
      check((await page.locator('[data-testid="sr-room"]').count()) === 0, `a student saw the staff room at ${path}`);
    } catch (e) { threw(`student ${path}`, e); }
  }
  await ctx.close();
}

/* ═══════════ 4. Today: the board agrees with its count; the trend keeps its gap ═══════════
   Fixture: two at-risk rows (one high with five reasons, one medium with no name). */
{
  const ctx = await seededContext(browser, BASE, admin, { width: 1440, height: 1000 });
  const page = await ctx.newPage();
  if (await boot(page, "/admin", "today")) {
    try {
      await settled(page);
      const cards = page.locator('[data-testid="sr-today-card"]');
      check((await cards.count()) === 2, `Today shows ${await cards.count()} index cards for a 2-row at-risk list`);
      const tab = (await page.locator('[data-testid="sr-priority-count"]').innerText().catch(() => "")).replace(/\s*priority$/, "").trim();
      check(tab === "1", `the Today tab's Priority count reads "${tab}", expected 1 (one high-band row)`);
      const plaque = await page.locator('[data-testid="sr-today-count"]').innerText().catch(() => "");
      check(/\b2\b/.test(plaque) && /1 priority/.test(plaque), `the board plaque reads "${plaque}", expected 2 · 1 priority`);
      const first = cards.nth(0);
      check((await first.getAttribute("data-band")) === "high", "the high-band student is not the first card");
      check((await first.getAttribute("href")) === "/admin/students/S009ABCDEF", `the first card links to ${await first.getAttribute("href")}`);
      const ev = (await first.locator('[data-testid="sr-today-evidence"]').innerText()).trim();
      check(ev === "No activity for 20 days", `the card's evidence is "${ev}", not the heaviest reason verbatim`);
      check((await first.locator('[data-testid="sr-today-next"]').innerText()).includes("Message them to check in"),
        "the card's next step does not follow its heaviest reason (inactivity)");
      const second = await cards.nth(1).innerText();
      check(second.includes("S014BCDEFA") && second.includes("Flashcard accuracy 57% over 88 answers"),
        `a row with no name must fall back to its id and keep its evidence verbatim (got "${second.replace(/\s+/g, " ")}")`);
      // D13: the null middle bucket is a BREAK in the line, so two dots, never three.
      const dots = await page.locator('[data-testid="sr-today-chart"] circle.sr-c-dot').count();
      check(dots === 2, `the trend draws ${dots} points for a 3-bucket series with a null middle; expected 2`);
      // The printout's pass figure and the Topics total are the same sum over the same read.
      const pass = (await page.locator('[data-testid="sr-today-fig-pass-detail"]').innerText()).trim();
      const m = pass.match(/(\d+) of (\d+)/);
      check(!!m, `the printout's pass detail "${pass}" carries no "N of M"`);
      if (m && await boot(page, "/admin/topics", "topics total")) {
        await settled(page);
        const total = await page.locator('[data-testid="sr-topics-total"]').innerText();
        check(total.includes(`${m[1]} of ${m[2]} stations passed`), `Topics says "${total}" but Today says ${m[1]} of ${m[2]}`);
      }
    } catch (e) { threw("today", e); }
  }
  await ctx.close();
}

/* ═══════════ 5. A full board: eight cards at most, and the rest counted honestly ═══════════ */
{
  const ctx = await seededContext(browser, BASE, admin, { width: 1440, height: 1000 });
  const rows = Array.from({ length: 11 }, (_, i) => ({
    student_id: `S9${String(i).padStart(2, "0")}`, full_name: `Fixture Student ${i}`,
    risk_score: 90 - i, band: i < 10 ? "high" : "medium",
    reasons: [{ factor: "osce_failure", weight: 30 - i, detail: `Failed ${i + 3} of 12 graded OSCE attempts` }],
    last_active: new Date().toISOString(), days_inactive: 1, weak_topics: [], weak_count: 0,
  }));
  await ctx.route("**/api/supervisor/at-risk", (r) => r.fulfill(J({ students: rows })));
  const page = await ctx.newPage();
  if (await boot(page, "/admin", "full board")) {
    try {
      await settled(page);
      const n = await page.locator('[data-testid="sr-today-card"]').count();
      check(n === 8, `a board of 11 shows ${n} cards; the lock caps it at 8`);
      const more = (await page.locator('[data-testid="sr-today-more"]').innerText()).replace(/\s+/g, " ");
      check(more.includes("3 more to watch") && more.includes("2 priority"),
        `the foot line reads "${more}", expected "3 more to watch · 2 priority"`);
      const tab = (await page.locator('[data-testid="sr-priority-count"]').innerText()).replace(/\s*priority$/, "").trim();
      check(tab === "10", `the tab counts ${tab} priority for ten high-band rows`);
    } catch (e) { threw("full board", e); }
  }
  await ctx.close();
}

/* ═══════════ 6. The folder: the note draft survives the poll; peers by peers_n ═══════════ */
{
  const ctx = await seededContext(browser, BASE, admin, { width: 1440, height: 1000 });
  let detailFetches = 0;
  let masteryNull = false;
  await ctx.route("**/api/admin/student/*/detail", (r) => {
    detailFetches++;
    r.fulfill(J({
      student_id: "S001", full_name: "Test Student", email: "student@snec.com.sg", role: "OA",
      session_count: 18 + detailFetches, streak: 6,
      last_active: new Date(Date.now() + detailFetches).toISOString(),
      learning_velocity: "improving", weak_topics: [], missed_findings: [], retention_scores: {},
      supervisor_note: detailFetches === 1 ? "Original supervisor note" : "SERVER NOTE FROM POLL — must never clobber a draft",
      sessions: [], cases: ADMIN_CASES, total_tokens: 1000 + detailFetches,
      mastery: masteryNull ? null : MASTERY,
    }));
  });
  const page = await ctx.newPage();
  try {
    // The clock must be installed BEFORE the query mounts: a timer scheduled on the real
    // setTimeout is never advanced by a later fastForward.
    await page.clock.install();
    if (await boot(page, "/admin/students/S001", "folder")) {
      await page.waitForSelector('[data-testid="sr-folder-scale"]', { timeout: 15000 });
      check((await page.locator('[data-testid="sr-folder-scale"]').count()) === 3, "the folder does not show the three named scales");
      const say = async (k) => (await page.locator(`[data-testid="sr-folder-scale"][data-scale="${k}"]`).innerText()).replace(/\s+/g, " ");
      const osce = await say("osce_mastery");
      check(osce.includes("17 above the cohort"), `OSCE reads "${osce}", expected 17 above the cohort`);
      // peers_n (7), never cohort_n (8): the mean is over the OTHER students.
      check(osce.includes("7 peers") && !osce.includes("8 peers"), `the cohort is not counted by peers_n: "${osce}"`);
      const fc = (await page.locator('[data-testid="sr-folder-scale"][data-scale="flashcard_mastery"] [data-testid="sr-folder-scale-value"]').innerText()).trim();
      check(fc === "—", `a scale with no student data must read "—", not "${fc}" (0 is the worst score in the cohort)`);
      const ret = await say("retention_mastery");
      check(ret.includes("No cohort"), `a solo cohort must say so, not draw a zero delta: "${ret}"`);

      // A station is its title and its patient, in the table and in the chart's readout, which
      // stays inside the chart however long the title is.
      const chart = page.locator('.sr-chart svg[aria-label*="station score"]').first();
      await chart.focus();
      await page.keyboard.press("End");
      const tip = await page.evaluate(() => {
        const t = document.querySelector(".sr-chart-tip"), c = t?.closest(".sr-chart");
        if (!t) return null;
        const a = t.getBoundingClientRect(), b = c.getBoundingClientRect();
        return { text: t.textContent, inside: a.left >= b.left - 1 && a.right <= b.right + 1 };
      });
      check(!!tip && tip.text.includes("Stiff in the Mornings") && tip.inside, `the station chart's readout names the station inside the chart: ${JSON.stringify(tip)}`);
      await page.locator('[data-testid="sr-folder-tab-stations"]').click();
      const first = (await page.locator('[data-testid="sr-folder-attempt"]').first().innerText()).replace(/\s+/g, " ");
      check(first.includes("Stiff in the Mornings · Mr Subramaniam s/o Rajaratnam") && !first.includes("C_current"), `the Stations tab names an attempt by an id: "${first}"`);

      // The note seeds once per student, never on each 30 s poll.
      await page.locator('[data-testid="sr-folder-tab-notes"]').click();
      const box = page.locator('[data-testid="sr-folder-note-input"]');
      await box.waitFor({ state: "visible", timeout: 10000 });
      await page.waitForFunction(() => document.querySelector('[data-testid="sr-folder-note-input"]')?.value === "Original supervisor note", null, { timeout: 10000 });
      const draft = "DRAFT — do not lose me";
      await box.fill(draft);
      await page.clock.fastForward(31_000);
      await page.waitForTimeout(600);
      check(detailFetches >= 2, `no second /detail fetch happened (fetches=${detailFetches}): the poll check proves nothing`);
      check((await box.inputValue()) === draft, `a background poll clobbered the note draft (got "${await box.inputValue()}")`);

      // A null mastery block is routine (a promoted trainer is on the roster): no scales,
      // a line that says why, and the note still there.
      masteryNull = true;
      await page.clock.fastForward(31_000);
      await page.waitForTimeout(600);
      await page.locator('[data-testid="sr-folder-tab-summary"]').click();
      await page.waitForSelector('[data-testid="sr-folder-level-none"]', { timeout: 10000 }).catch(() => null);
      check((await page.locator('[data-testid="sr-folder-scale"]').count()) === 0, "a null mastery block still draws scales");
      check((await page.locator('[data-testid="sr-folder-level-none"]').count()) === 1, "a null mastery block left no line saying why");
      check((await page.locator('[data-testid="sr-folder-note"]').count()) === 1, "a null mastery block took the staff note with it");
    }
  } catch (e) { threw("folder", e); }
  await ctx.close();
}

/* ═══════════ 7. Students, Accounts and Audit, as an admin ═══════════ */
{
  const ctx = await seededContext(browser, BASE, admin, { width: 1440, height: 1000 });
  await ctx.route("**/api/admin/promote", (r) => r.fulfill({
    status: 409, contentType: "application/json", body: JSON.stringify({ detail: "There must be at least one admin, so this admin can't be made a trainer." }),
  }));
  const page = await ctx.newPage();
  try {
    if (await boot(page, "/admin/students", "students")) {
      await settled(page);
      const rows = page.locator('[data-testid="sr-students-row"]');
      check((await rows.count()) === 1 && (await rows.first().getAttribute("data-student-id")) === "S001",
        `the cabinet shows ${await rows.count()} student row(s) for a 1-student roster`);
      const href = await page.locator('[data-testid="sr-students-row"] [data-testid="sr-students-link"]').first().getAttribute("href");
      check(href === "/admin/students/S001", `a student's row opens ${href}, not their folder`);
      // The folder's two "Their level" figures, with the counts behind them.
      const station = (await page.locator('[data-testid="sr-students-station"]').first().innerText()).replace(/\s+/g, " ").trim();
      check(station === "78 over 2 stations", `the row's station figure reads "${station}"`);
      const recall = (await page.locator('[data-testid="sr-students-recall"]').first().innerText()).replace(/\s+/g, " ").trim();
      check(recall === "— no answers yet", `the row's recall reads "${recall}"`);
      check((await page.locator('[data-testid="sr-students-figures-failed"]').count()) === 0, "figures that read fine are reported as failed");
      // A count of null is a read that failed: the page says so instead of showing quiet dashes.
      await page.route("**/api/admin/students", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ students: [{
        student_id: "S001", full_name: "Test Student", email: "student@snec.com.sg", role: "OA", session_count: 18, streak: 6,
        last_active: new Date().toISOString(), station_score: null, stations_scored: null, recall: null, recall_answers: null }] }) }));
      await page.reload();
      await settled(page);
      // The persisted cache repaints the last roster first; the alert follows the refetch.
      const failed = page.locator('[data-testid="sr-students-figures-failed"]');
      await failed.waitFor({ timeout: 15000 }).catch(() => {});
      check((await failed.count()) === 1 && /station scores and recall/.test(await failed.innerText()),
        "an unreadable figure read shows no alert above the cabinet");
      await page.unroute("**/api/admin/students");
    }
    if (await boot(page, "/admin/accounts", "accounts")) {
      await settled(page);
      const coach = page.locator('[data-testid="sr-accounts-row"][data-email="trainer@snec.com.sg"]');
      check((await coach.count()) === 1, "the trainer is missing from the register");
      // A refused move shows the server's words, never a silent no-op.
      await coach.locator('[data-testid="sr-accounts-menu-button"]').click();
      await page.locator('[data-testid="sr-accounts-move-make_admin"]').click();
      await page.locator('[data-testid="sr-accounts-dialog-admin"] [data-testid="sr-accounts-confirm"]').click();
      await page.waitForSelector('[data-testid="sr-accounts-error"]', { timeout: 8000 }).catch(() => null);
      const err = await page.locator('[data-testid="sr-accounts-error"]').innerText().catch(() => "");
      check(err.includes("at least one admin"), `a 409 from promote was not shown in the server's words (got "${err}")`);
    }
    // A class import hands back a temporary password only where the welcome email failed, so
    // only those rows carry one, with Show and Copy (my call, 2026-12-17).
    if (await boot(page, "/admin/accounts", "accounts csv")) {
      await settled(page);
      const sentRow = (name, email) => ({ full_name: name, email, email_sent: true, email_error: "" });
      let reply = { imported: 2, skipped: 0, errors: [], credentials: [
        sentRow("Ann Lee", "ann@example.test"),
        { full_name: "Ben Tan", email: "ben@example.test", email_sent: false, email_error: "quota", password: "Tmp-Ben-222" },
      ] };
      await page.route("**/api/admin/upload-csv", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(reply) }));
      const pressImport = async () => {
        await page.locator('[data-testid="sr-accounts-tab-csv"]').click();
        await page.locator('[data-testid="sr-accounts-csv-file"]').setInputFiles({ name: "class.csv", mimeType: "text/csv",
          buffer: Buffer.from("full_name,email,role\nAnn Lee,ann@example.test,OA\nBen Tan,ben@example.test,OT\n") });
        await page.locator('[data-testid="sr-accounts-csv-import"]').click();
      };
      const importClass = async () => {
        await pressImport();
        await page.waitForSelector('[data-testid="sr-accounts-creds"]', { timeout: 8000 });
      };
      await importClass();
      const creds = page.locator('[data-testid="sr-accounts-creds"]');
      const sent = creds.locator('[data-testid="sr-accounts-cred-row"][data-sent="yes"]');
      const unsent = creds.locator('[data-testid="sr-accounts-cred-row"][data-sent="no"]');
      check((await sent.count()) === 1 && /Email sent/.test(await sent.innerText()), "a row whose email went doesn't say the email went");
      check((await sent.locator('[data-testid="sr-accounts-pw"], [data-testid="sr-accounts-cred-copy"]').count()) === 0,
        "a row whose email went shows a password field or a Copy");
      check((await unsent.count()) === 1 && (await unsent.locator('[data-testid="sr-accounts-pw"]').count()) === 1
        && (await unsent.locator('[data-testid="sr-accounts-cred-copy"]').count()) === 1, "the row whose email failed has no password with Copy");
      const head = await creds.locator("h3").innerText();
      check(/give those people theirs/.test(head) && /The others have theirs by email/.test(head), `the import's heading reads "${head}"`);
      await creds.locator('[data-testid="sr-accounts-creds-show"]').click();
      const shownPw = (await unsent.locator('[data-testid="sr-accounts-pw"]').innerText()).trim();
      check(shownPw === "Tmp-Ben-222", `Show reveals "${shownPw}" on the failed row, not its password`);
      await creds.locator('[data-testid="sr-accounts-creds-done"]').click();
      // Every email went: nothing to hand out, so no password and no Show anywhere.
      reply = { ...reply, credentials: [sentRow("Ann Lee", "ann@example.test"), sentRow("Ben Tan", "ben@example.test")] };
      await importClass();
      check((await page.locator('[data-testid="sr-accounts-creds-show"], [data-testid="sr-accounts-pw"]').count()) === 0,
        "an import where every email went still shows a password or a Show");
      check(/Every email went/.test(await creds.locator("h3").innerText()), "an import where every email went doesn't say so");
      await creds.locator('[data-testid="sr-accounts-creds-done"]').click();
      await page.unroute("**/api/admin/upload-csv");
      // The reply is spaces until the import is done, so a dropped connection leaves only those.
      await page.route("**/api/admin/upload-csv", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "   " }));
      await pressImport();
      const lost = await page.locator(".sr-acc-csv .sr-acc-err").first().innerText({ timeout: 8000 }).catch(() => "");
      check(/may still be running/.test(lost) && (await page.locator('[data-testid="sr-accounts-import-result"]').count()) === 0,
        `an import whose reply was cut off reads "${lost}", not that it may still be running`);
      await page.unroute("**/api/admin/upload-csv");
    }
    // A single add follows the import's contract (my call, 2026-12-21): the reply carries the
    // temporary password only when the email failed, and only then does the key tag show.
    if (await boot(page, "/admin/accounts", "accounts add one")) {
      await settled(page);
      let addReply = { ok: true, email_sent: true, email_error: "" };
      await page.route("**/api/admin/approved", (r) => (r.request().method() === "POST"
        ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(addReply) })
        : r.fallback()));
      const addOne = async (name, email) => {
        await page.locator('[data-testid="sr-accounts-tab-one"]').click();
        await page.locator('[data-testid="sr-accounts-name"]').fill(name);
        await page.locator('[data-testid="sr-accounts-email"]').fill(email);
        await page.locator('[data-testid="sr-accounts-role-OA"]').click();
        await page.locator('[data-testid="sr-accounts-submit"]').click();
      };
      await addOne("Dee Ong", "dee@example.test");
      const done = page.locator('[data-testid="sr-accounts-add-done"]');
      await done.waitFor({ timeout: 8000 }).catch(() => {});
      check(/sign-in details went to dee@example\.test/.test(await done.innerText().catch(() => "")),
        "an emailed single add doesn't say the details went by email");
      check((await page.locator('[data-testid="sr-accounts-keytag"], [data-testid="sr-accounts-pw"]').count()) === 0,
        "an emailed single add still shows a password");
      addReply = { ok: true, email_sent: false, email_error: "quota", password: "Tmp-Eve-555" };
      await addOne("Eve Goh", "eve@example.test");
      const tag = page.locator('[data-testid="sr-accounts-keytag"]');
      await tag.waitFor({ timeout: 8000 }).catch(() => {});
      check((await tag.count()) === 1, "a single add whose email failed shows no key tag");
      await page.locator('[data-testid="sr-accounts-pw-show"]').click().catch(() => {});
      const evePw = (await tag.locator('[data-testid="sr-accounts-pw"]').innerText().catch(() => "")).trim();
      check(evePw === "Tmp-Eve-555", `Show reveals "${evePw}" on the key tag, not the failed add's password`);
      await page.locator('[data-testid="sr-accounts-pw-done"]').click().catch(() => {});
      await page.unroute("**/api/admin/approved");
    }
    if (await boot(page, "/admin/audit", "audit")) {
      await settled(page);
      check((await page.locator('[data-testid="sr-audit-line"]').count()) === 2, "the logbook does not show the two recorded events");
      await page.locator('[data-testid="sr-audit-tab"][data-filter="roles"]').click();
      const lines = page.locator('[data-testid="sr-audit-line"]');
      check((await lines.count()) === 1 && (await lines.first().getAttribute("data-action")) === "promote",
        "the Roles tab does not narrow the logbook to the one role change");
    }
  } catch (e) { threw("students/accounts/audit", e); }
  await ctx.close();
}

/* ═══════════ 9. The reads that must FAIL LOUD, not fail open ═══════════
   Each once degraded to an empty SUCCESS, the worst way a clinical or compliance board can
   break: an outage rendered as reassuring news. */
{
  const ctx = await seededContext(browser, BASE, admin, { width: 1440, height: 1000 });
  await ctx.route("**/api/supervisor/at-risk", dead());
  await ctx.route("**/api/admin/audit*", dead());
  await ctx.route("**/api/admin/cohort-analytics*", dead(500));
  await ctx.route("**/api/admin/staff", dead());
  const page = await ctx.newPage();
  try {
    if (await boot(page, "/admin", "fail-loud today")) {
      await settled(page);
      const t = await page.locator("main").innerText();
      check((await page.locator('main [role="alert"]').count()) >= 2,
        "a failed at-risk or cohort-analytics read on Today shows no alert");
      check(!/Nobody needs you/i.test(t), 'a failed at-risk read said "Nobody needs you": an outage as good news');
      check((await page.locator('[data-testid="sr-priority-count"]').count()) === 0, "the Today tab shows a Priority count off a failed read");
    }
    if (await boot(page, "/admin/accounts", "fail-loud accounts")) {
      await settled(page);
      check((await page.locator('main [role="alert"]').count()) >= 1, "a failed staff read on Accounts shows no alert");
      check((await page.locator('[data-testid="sr-accounts-row"]').count()) === 0,
        "Accounts drew a register without the staff list: a promoted trainer would show a student's Remove");
    }
    if (await boot(page, "/admin/audit", "fail-loud audit")) {
      await settled(page);
      check((await page.locator('main [role="alert"]').count()) >= 1, "the audit page shows no alert on a 503");
      check(!/no (audit )?events/i.test(await page.locator("main").innerText()),
        "a 503 audit read rendered an empty logbook: an empty security log reads as a clean one");
    }
  } catch (e) { threw("fail-loud", e); }
  await ctx.close();
}

/* ═══════════ 10. A phone, COARSE pointer: no sideways scroll, 44 px targets ═══════════
   hasTouch drives (pointer: coarse); without it the phone rules never render at all. */
{
  const ctx = await seededContext(browser, BASE, admin, { width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  for (const path of ROUTES) {
    if (!(await boot(page, path, "phone-390"))) continue;
    try {
      await settled(page);
      await page.waitForTimeout(700); // a 44 px control reads 43.7 mid-settle
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(overflow <= 0, `${path} @390: overflows sideways by ${overflow}px`);
      const small = await page.evaluate(() => [...document.querySelectorAll(".sr a[href], .sr button, .sr input, .sr select, .sr [role=tab]")]
        .filter((el) => el.getClientRects().length && !el.closest("[hidden],dialog:not([open])"))
        .map((el) => [el, el.getBoundingClientRect()])
        .filter(([, r]) => r.width > 0 && (r.width < 43.5 || r.height < 43.5))
        .map(([el, r]) => `${Math.round(r.width)}x${Math.round(r.height)} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 24)}"`));
      check(small.length === 0, `${path} @390: tap targets under 44px: ${small.join(", ")}`);
    } catch (e) { threw(`phone ${path}`, e); }
  }
  await ctx.close();
}

await browser.close();

if (fails.length) {
  console.log(`console_assert: FAIL (${fails.length})`);
  for (const f of fails) console.log(`  - ${f}`);
  process.exit(1);
}
console.log("console_assert: all assertions passed");
