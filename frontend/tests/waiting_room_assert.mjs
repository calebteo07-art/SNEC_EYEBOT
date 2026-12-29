/* The waiting room gate (docs/design-locks.md, "Patients, the waiting room (/cases)",
   locked 2026-12-15). The craft gate measures how the room is BUILT; this one drives it and
   holds it to the lock's acceptance criteria against a mocked /api.

     1. ONE PRIMARY KEY: CALL IN, always for the picked patient; the first callable patient is
        picked on arrival; a locked patient can never be picked or called; the seen sit last.
     2. THE LENS IS THE RULE: for the whole clinic, every chart label, every clinic sign and a
        search, the tickets shown are searchCases(filterCases(cases, lens), q); every sign's and
        every chart label's count is that lens's count; a chart label lights its part and puts
        its READOUT line under the title, and pressing it again is the whole clinic.
     3. QUEUE NUMBERS are unique, and no lens or search changes one.
     4. TYPE OR TALK: Type opens /cases/<id>/talk?mode=type and Talk /cases/<id>/talk, both by a
        full page load; the choice survives a reload.
     5. THE FOLD: the counter with CALL IN and the picked patient's face on screen without
        scrolling at every size, no sideways overflow down to 320, every target 44px or more on
        a coarse pointer. No ticket cuts a name, and none puts a complaint in quotation marks:
        the bank writes them in the third person.
     6. ITS OWN PLACE, AND THE OLD EYE: none of Home's room art; the chart is the old atlas
        plate (eye-atlas-plate-00), loaded, with each pin on it where the old atlas put it; every
        leader line ends on its pin, at every size in 5.
     7. A SMALL LAPTOP, FULL CLINIC: with the bank's 155 patients and 21 clinics, the board reads
        whole and clear of the door, and the picked patient's face and number stand clear of the
        counter, down to 1280x600.

   The oracle is the screen's own pure rules (caseFilter.ts, queue.ts), imported, so a screen
   that drifts from them fails here. ⚠ An empty sweep reads green: counts are asserted exactly.

   Run:  node frontend/tests/waiting_room_assert.mjs [base]
*/
import { chromium } from "playwright";
import { student, seededContext, J } from "./_mocks.mjs";
import { covered, cut, onLaptops } from "./_laptops.mjs";
import { filterCases, READOUT, REGIONS, searchCases } from "../src/aurora/lib/caseFilter.ts";
import { queueNumbers } from "../src/components/waiting/queue.ts";

const base = process.argv[2] ?? `http://127.0.0.1:${process.env.HARNESS_PORT ?? 3000}`;
let failed = 0;
const ok = (m) => console.log("PASS:", m);
const bad = (m) => { console.error("FAIL:", m); failed++; };
const check = (cond, m, detail = "") => (cond ? ok(m) : bad(`${m}${detail ? ` (${detail})` : ""}`));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const T = (id) => `[data-testid="${id}"]`;

/* Five patients: one per tier, a locked one and a seen one. The seen patient is served second
   and is a beginner, so sitting last is the room's doing, not the server's order. */
const CASES = [
  { case_id: "C001", title: "Sudden painful red eye", difficulty: "intermediate", topic: "Glaucoma", estimated_minutes: 12, set_key: "tonometry_iop", set_label: "Intraocular Pressure", patient: { name: "Mdm Tan", age: 64, presenting_complaint: "Acute pain with halos" } },
  { case_id: "C005", title: "Post-operative review", difficulty: "beginner", topic: "Cataract", estimated_minutes: 10, completed: true, set_key: "perioperative", set_label: "Pre & Post-Operative Care", patient: { name: "Mr Ong", age: 58, presenting_complaint: "Routine follow-up, no symptoms" } },
  { case_id: "C002", title: "Gradual vision loss", difficulty: "beginner", topic: "Cataract", estimated_minutes: 10, set_key: "perioperative", set_label: "Pre & Post-Operative Care", patient: { name: "Mr Lim", age: 71, presenting_complaint: "Blurred near vision" } },
  { case_id: "C003", title: "Flashes and floaters", difficulty: "advanced", topic: "Retina", estimated_minutes: 14, set_key: "triage_referral", set_label: "Triage & Referral", patient: { name: "Mr Subramaniam s/o Rajaratnam", age: 55, presenting_complaint: "Sudden increase in floaters and flashing lights in his left eye over the past day, and now describes a 'grey curtain' creeping in from the side" } },
  { case_id: "C004", title: "Advanced disc assessment", difficulty: "advanced", topic: "Glaucoma optic disc", estimated_minutes: 15, locked: true, unlock_hint: "Clear an intermediate glaucoma patient first.", set_key: "tonometry_iop", set_label: "Intraocular Pressure", patient: { name: "Mr Ng", age: 68, presenting_complaint: "Progressive field loss" } },
];
const TOPICS = [
  { set_key: "tonometry_iop", label: "Intraocular Pressure", total: 2, completed: 0 },
  { set_key: "perioperative", label: "Pre & Post-Operative Care", total: 2, completed: 1 },
  { set_key: "triage_referral", label: "Triage & Referral", total: 1, completed: 0 },
  { set_key: "eye_drops", label: "Eye Drop Instillation", total: 0, completed: 0 },
];
const NUMBERS = queueNumbers(CASES);

async function boot(b, viewport = { width: 1440, height: 900 }, extra = {}) {
  const ctx = await seededContext(b, base, student, viewport, extra);
  const urls = [];
  ctx.on("request", (r) => urls.push(r.url()));
  await ctx.route("**/api/cases", (r) => r.fulfill(J({ cases: CASES })));
  await ctx.route("**/api/cases/topics", (r) => r.fulfill(J({ topics: TOPICS })));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  return { ctx, page, urls, errors };
}
async function open(page) {
  await page.goto(base + "/cases", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(T("seat"), { timeout: 30000 });
}
const seats = (page) => page.locator(T("seat")).evaluateAll((els) => els.map((el) => ({
  id: el.getAttribute("data-case"), num: Number(el.getAttribute("data-num")), state: el.getAttribute("data-state"),
  picked: el.querySelector('[data-testid="seat-key"]')?.getAttribute("aria-pressed") === "true",
})));
const shown = async (page) => (await seats(page)).map((s) => s.id).sort();
const expect = (lens, q = "") => searchCases(filterCases(CASES, lens), q).map((c) => c.case_id).sort();
const settle = (page) => page.waitForTimeout(250);

const b = await chromium.launch();
try {
  // ── 1. One primary key, for the picked patient. ──
  {
    const { ctx, page, errors } = await boot(b);
    await open(page);
    check((await page.locator("main h1").count()) === 1, "the room has one h1");
    check((await page.locator(T("game-shell")).getAttribute("data-screen")) === "cases", "the room is in the game shell");
    let s = await seats(page);
    check(s.length === CASES.length, "every patient has a seat", String(s.length));
    const picked = s.filter((x) => x.picked);
    // The first callable patient, in hall order: the beginners' row opens the hall, and Mr Ong is seen.
    check(picked.length === 1 && picked[0].id === "C002", "the first callable patient is picked on arrival", JSON.stringify(picked));
    check((await page.locator(".gm-key--gold, .gm-key--pulse").count()) === 1 && (await page.locator(T("call-in")).count()) === 1, "CALL IN is the one gold key");
    check((await page.locator(T("board-num")).innerText()).includes(String(NUMBERS.get("C002"))), "the board names the picked number", await page.locator(T("board-num")).innerText());
    check((await page.locator(T("counter-ticket")).innerText()).includes("Mr Lim"), "the counter holds the picked patient");
    // A locked patient: focusable, says why, never picked.
    const locked = page.locator(`${T("seat")}[data-case="C004"]`);
    check((await locked.getAttribute("data-state")) === "locked" && (await locked.locator(T("seat-key")).getAttribute("aria-disabled")) === "true", "a locked patient's seat is aria-disabled");
    check(/Clear an intermediate glaucoma patient first/.test(await locked.innerText()), "and shows how to unlock it");
    await locked.locator(T("seat-key")).click({ force: true });
    await settle(page);
    s = await seats(page);
    check(s.find((x) => x.id === "C004").picked === false && s.find((x) => x.id === "C002").picked === true, "pressing a locked patient picks nothing");
    // Picking another moves CALL IN with it.
    await page.locator(`${T("seat")}[data-case="C001"] ${T("seat-key")}`).click({ force: true });
    await settle(page);
    check((await page.locator(T("counter-ticket")).innerText()).includes("Mdm Tan") && (await page.locator(T("board-num")).innerText()).includes(String(NUMBERS.get("C001"))),
      "picking a patient moves the counter and the board to them");
    // The seen sit last, in their own row, and say so in words.
    const rows = await page.locator(T("row")).evaluateAll((els) => els.map((el) => el.getAttribute("data-tier")));
    check(rows.at(-1) === "seen" && rows.filter((r) => r === "seen").length === 1, "the seen sit in one row, last", JSON.stringify(rows));
    check(/Seen/.test(await page.locator(`${T("seat")}[data-case="C005"]`).innerText()), "a seen ticket says Seen");
    check(errors.length === 0, "the room raises no page error", errors.join(" | "));
    await ctx.close();
  }

  // ── 2 and 3. The lens is the rule; queue numbers never change. ──
  {
    const { ctx, page, errors } = await boot(b);
    await open(page);
    const numbersHold = async (tag) => {
      const s = await seats(page);
      const moved = s.filter((x) => x.num !== NUMBERS.get(x.id));
      check(moved.length === 0, `${tag}: no queue number changed`, JSON.stringify(moved));
    };
    const all = await seats(page);
    check(new Set(all.map((x) => x.num)).size === all.length && all.every((x) => x.num === NUMBERS.get(x.id)), "queue numbers are unique and the rule's own", JSON.stringify(all.map((x) => [x.id, x.num])));
    check(same(await shown(page), expect({ region: "all", topic: null })), "the whole clinic shows every patient");

    // Every chart label: its count, its patients, its part lit, its line.
    for (const r of REGIONS) {
      const lens = { region: r.id, topic: null };
      const want = expect(lens);
      const label = page.locator(`.wr-part[data-part="${r.id}"]`);
      const name = (await label.textContent()).replace(/\s+/g, " ").trim(); // its name is its words
      check(name.includes(`${filterCases(CASES, lens).length} patient`), `chart label ${r.label}: its count is the lens's`, name);
      await label.click();
      await settle(page);
      const got = want.length ? await shown(page) : [];
      const none = want.length ? true : (await page.locator(T("nobody")).count()) === 1;
      check(same(got, want) && none, `chart label ${r.label}: the patients shown are the lens's`, `${got} vs ${want}`);
      check((await label.getAttribute("aria-pressed")) === "true" && (await page.locator(T("eye-chart")).getAttribute("data-lit")) === r.id, `chart label ${r.label}: lights its part`);
      check((await page.locator(T("chart-readout")).innerText()).includes(READOUT[r.id]), `chart label ${r.label}: its teaching line is under the title`);
      if (want.length) await numbersHold(`chart label ${r.label}`);
      await label.click();
      await settle(page);
      check((await page.locator(T("eye-chart")).getAttribute("data-lit")) === null && same(await shown(page), expect({ region: "all", topic: null })), `chart label ${r.label}: pressed again is the whole clinic`);
    }

    // Every clinic sign: the empty clinic is not hung, each count is the lens's.
    const signs = await page.locator(T("sign")).evaluateAll((els) => els.map((el) => el.getAttribute("data-key")));
    check(same(signs, ["tonometry_iop", "perioperative", "triage_referral"]), "one sign per clinic with patients, in the clinic's order", JSON.stringify(signs));
    for (const key of signs) {
      const lens = { region: "all", topic: key };
      const sign = page.locator(`${T("sign")}[data-key="${key}"]`);
      check((await sign.locator("b").innerText()).trim() === String(filterCases(CASES, lens).length), `sign ${key}: its count is the lens's`);
      await sign.click();
      await settle(page);
      check(same(await shown(page), expect(lens)) && (await sign.getAttribute("aria-pressed")) === "true", `sign ${key}: the patients shown are the lens's`);
      await numbersHold(`sign ${key}`);
    }
    // One lens at a time: a chart label clears the sign.
    await page.locator(`.wr-part[data-part="optic"]`).click();
    await settle(page);
    check((await page.locator(`${T("sign")}[aria-pressed="true"]`).count()) === 0 && same(await shown(page), expect({ region: "optic", topic: null })), "a chart label and a sign are one lens, never two");
    await page.locator(T("sign-all")).click();
    await settle(page);
    check(same(await shown(page), expect({ region: "all", topic: null })) && (await page.locator(T("sign-all")).getAttribute("aria-pressed")) === "true", "Whole clinic clears the lens");
    check((await page.locator(T("sign-all")).innerText()).includes(String(CASES.length)), "and counts the whole clinic");

    // A search, inside the lens.
    await page.locator(T("case-search")).fill("floaters");
    await settle(page);
    check(same(await shown(page), expect({ region: "all", topic: null }, "floaters")), "a search shows the patients it matches", String(await shown(page)));
    await numbersHold("a search");
    await page.locator(T("case-search")).fill("tan halos");
    await settle(page);
    check(same(await shown(page), expect({ region: "all", topic: null }, "tan halos")), "every word of a search must match");
    await page.locator(T("case-search")).fill("zzz-nobody");
    await settle(page);
    check((await page.locator(T("no-match")).count()) === 1 && (await page.locator(T("seat")).count()) === 0, "a search with no match says so");
    check(errors.length === 0, "lenses and searches raise no page error", errors.join(" | "));
    await ctx.close();
  }

  // ── 4. Type or Talk, by a full page load, remembered. ──
  {
    const { ctx, page } = await boot(b);
    await open(page);
    check((await page.locator(T("mode-type")).getAttribute("aria-pressed")) === "true", "the room opens on Type");
    check(/type/i.test(await page.locator(T("consult-mode")).innerText()), "and says what Type does");
    await page.locator(`${T("seat")}[data-case="C001"] ${T("seat-key")}`).click({ force: true });
    let doc = page.waitForResponse((r) => r.url().endsWith("/cases/C001/talk?mode=type") && r.request().resourceType() === "document", { timeout: 20000 }).catch(() => null);
    await page.locator(T("call-in")).click({ force: true }); // the gold key pulses, so it is never "stable"
    await page.waitForFunction(() => /now calling/i.test(document.querySelector('[data-testid="board"]')?.textContent ?? ""), null, { timeout: 3000 })
      .then(() => ok("CALL IN: the board reads NOW CALLING"), () => bad("CALL IN: the board never read NOW CALLING"));
    check((await page.locator(T("call-bubble")).innerText().catch(() => "")).includes("Mdm Tan"), "and Iris calls the patient by name");
    let res = await doc;
    await page.waitForSelector(T("consult-before"), { timeout: 30000 }).catch(() => {});
    check(!!res && page.url().endsWith("/cases/C001/talk?mode=type"), "with Type, CALL IN opens the typed consult by a full page load", page.url());

    await page.goto(base + "/cases", { waitUntil: "domcontentloaded" });
    await page.waitForSelector(T("seat"), { timeout: 30000 });
    await page.locator(T("mode-talk")).click();
    check((await page.locator(T("mode-talk")).getAttribute("aria-pressed")) === "true" && /out loud/i.test(await page.locator(T("consult-mode")).innerText()), "Talk says what it does");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(T("seat"), { timeout: 30000 });
    const kept = await page.waitForFunction(() => document.querySelector('[data-testid="mode-talk"]')?.getAttribute("aria-pressed") === "true", null, { timeout: 4000 }).then(() => true, () => false);
    check(kept, "the choice survives a reload");
    // Back from a consult, the patient called last is still the one picked.
    check((await page.locator(`${T("seat")}[data-case="C001"] ${T("seat-key")}`).getAttribute("aria-pressed")) === "true", "the patient called last is still picked");
    doc = page.waitForResponse((r) => r.url().endsWith("/cases/C001/talk") && r.request().resourceType() === "document", { timeout: 20000 }).catch(() => null);
    await page.locator(T("call-in")).click({ force: true }); // the gold key pulses, so it is never "stable"
    res = await doc;
    await page.waitForSelector(T("consult-before"), { timeout: 30000 }).catch(() => {});
    check(!!res && (res.headers()["permissions-policy"] ?? "").includes("microphone=(self)") && page.url().endsWith("/cases/C001/talk"),
      "with Talk, CALL IN opens the voice consult by a full page load, so the microphone is allowed", page.url());
    await ctx.close();
  }

  // ── 5 and 6. The fold, its own place, and the leader lines, at every size. ──
  const SIZES = [
    { tag: "laptop 1440x900", width: 1440, height: 900, coarse: false },
    { tag: "laptop 1366x768", width: 1366, height: 768, coarse: false },
    { tag: "phone 390x844", width: 390, height: 844, coarse: true },
    { tag: "phone 360x800", width: 360, height: 800, coarse: true },
    { tag: "phone 412x785", width: 412, height: 785, coarse: true },
    { tag: "phone 360x740", width: 360, height: 740, coarse: true },
    // What a browser's own bars leave of a phone.
    { tag: "phone in Safari 390x664", width: 390, height: 664, coarse: true },
    { tag: "phone in Chrome 360x612", width: 360, height: 612, coarse: true },
    { tag: "small phone in Safari 375x553", width: 375, height: 553, coarse: true },
    { tag: "sideways 844x390", width: 844, height: 390, coarse: true },
    { tag: "sideways 740x360", width: 740, height: 360, coarse: true },
    { tag: "sideways 667x375", width: 667, height: 375, coarse: true },
    { tag: "tablet 820x1180", width: 820, height: 1180, coarse: true },
    { tag: "narrow 320x640", width: 320, height: 640, coarse: true },
  ];
  for (const vp of SIZES) {
    const { ctx, page, urls, errors } = await boot(b, { width: vp.width, height: vp.height }, vp.coarse ? { hasTouch: true, isMobile: true } : {});
    await open(page);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    // As it stands on arrival, before anything is pressed.
    const at = await page.evaluate(() => {
      const top = document.querySelector('[data-testid="counter"]').getBoundingClientRect();
      const seat = document.querySelector('[data-testid="seat"][data-picked]');
      const eyes = [...(seat?.querySelectorAll(".pt-pt__eye") ?? [])].map((e) => {
        const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.bottom;
        return { y: Math.round(y), seen: seat.contains(document.elementFromPoint(x, y)) };
      });
      const cut = [...document.querySelectorAll(".wr-ticket__name, .wr-call__who b")].filter((n) => {
        const box = (n.closest(".wr-ticket__words") ?? n).getBoundingClientRect(), r = n.getBoundingClientRect();
        return r.bottom > box.bottom + 1 || n.scrollWidth > n.clientWidth + 1;
      }).map((n) => n.textContent);
      const quoted = [...document.querySelectorAll('[data-testid="seat"], [data-testid="counter-ticket"]')].filter((e) => /[“”]/.test(e.textContent)).length;
      const num = seat?.querySelector(".wr-ticket__num")?.getBoundingClientRect();
      const bench = document.querySelector(".wr-bench").getBoundingClientRect();
      const pick = seat?.querySelector(".wr-pick"), plate = seat?.closest(".wr-row").querySelector(".wr-post__plate");
      const arrow = pick && Math.round(pick.getBoundingClientRect().top + parseFloat(getComputedStyle(pick, "::after").top) - plate.getBoundingClientRect().bottom);
      return { arrow, num: num && Math.round(num.bottom), edges: [Math.round(bench.left), Math.round(innerWidth - bench.right)], eyes, counter: Math.round(top.top), cut, quoted, folded: !!document.querySelector('[data-testid="chart-fold"]')?.offsetWidth };
    });
    check(at.eyes.length === 2 && at.eyes.every((e) => e.seen), `${vp.tag}: the picked patient looks at you on arrival, clear of the counter`, JSON.stringify(at));
    check(at.cut.length === 0, `${vp.tag}: no patient's name is cut`, at.cut.join("; "));
    check(at.quoted === 0, `${vp.tag}: no ticket puts a complaint in quotation marks`, String(at.quoted));
    const phone = vp.coarse && Math.min(vp.width, vp.height) <= 600;
    check(at.folded === phone, `${vp.tag}: the eye chart is ${phone ? "folded to its key" : "open on the wall, with no key to fold it"}`);
    if (phone && vp.height > vp.width && vp.height >= 600) {
      check(at.num <= at.counter, `${vp.tag}: the picked ticket's number is on the first screen, clear of the counter`, JSON.stringify([at.num, at.counter]));
      check(at.arrow >= 5, `${vp.tag}: the arrow over the picked patient is clear of the row's plate`, String(at.arrow));
      check(at.edges.every((e) => e === 0), `${vp.tag}: the row runs off both edges of the screen`, at.edges.join());
    }
    if (phone) {
      const fold = page.locator(T("chart-fold"));
      const says = async () => (await fold.innerText()).replace(/\s+/g, " ").trim();
      check((await says()) === "Pick by eye part", `${vp.tag}: the key says what the chart is for, in words`, await says());
      // A hint cut short ends in "…", so taking the dots away would change the picture.
      const search = page.locator(T("case-search"));
      const f = await search.boundingBox();
      const inside = { clip: { x: Math.ceil(f.x) + 6, y: Math.ceil(f.y) + 6, width: Math.floor(f.width) - 13, height: Math.floor(f.height) - 13 } };
      const dots = await page.screenshot(inside);
      await search.evaluate((e) => { e.style.textOverflow = "clip"; });
      const bare = await page.screenshot(inside);
      await search.evaluate((e) => { e.style.textOverflow = ""; });
      check(dots.equals(bare), `${vp.tag}: the search hint is whole`);
      check((await fold.getAttribute("aria-expanded")) === "false" && !(await page.locator(".wr-part").first().isVisible()), `${vp.tag}: folded, it says so and its labels are out of the tab order`);
      await fold.click();
      await settle(page);
      check((await fold.getAttribute("aria-expanded")) === "true" && (await page.locator(".wr-part:visible").count()) === 6, `${vp.tag}: its key opens the whole chart`);
      await page.locator('.wr-part[data-part="optic"]').click();
      await fold.click();
      await settle(page);
      check((await says()) === "Optic disc only" && same(await shown(page), expect({ region: "optic", topic: null })), `${vp.tag}: folded again, the key says who is showing`, await says());
      await fold.click();
      await page.locator('.wr-part[data-part="optic"]').click();
      await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('[data-testid="hall"]').scrollTop = 0; });
      await settle(page);
    }
    // A count never covers a letter of its label, and the SEEN stamp never covers the ticket's words.
    const covered = await page.evaluate(() => {
      const ink = (e) => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()]; };
      const hit = (a, z) => a.left < z.right - 1 && a.right > z.left + 1 && a.top < z.bottom - 1 && a.bottom > z.top + 1;
      const labels = [...document.querySelectorAll(".wr-part")].filter((p) => {
        const n = p.querySelector("b").getBoundingClientRect(), box = p.getBoundingClientRect();
        return [...p.querySelectorAll(".wr-part__name > span")].flatMap(ink).some((r) => hit(r, n) || r.right > box.right);
      }).map((p) => p.dataset.part);
      const seen = [...document.querySelectorAll(".wr-stamp")];
      const stamps = seen.filter((s) => [...s.closest(".wr-ticket").querySelectorAll(".wr-ticket__num > span, .wr-ticket__words, .wr-ticket__clinic")]
        .some((e) => hit(e.getBoundingClientRect(), s.getBoundingClientRect()))).length;
      return { labels, stamps, seen: seen.length };
    });
    check(covered.labels.length === 0, `${vp.tag}: no count covers its label`, covered.labels.join(", "));
    check(covered.seen > 0 && covered.stamps === 0, `${vp.tag}: no SEEN stamp covers the ticket's words`, JSON.stringify(covered));
    const m = await page.evaluate((coarse) => {
      const vw = window.innerWidth, vh = window.innerHeight;
      const key = document.querySelector('[data-testid="call-in"]').getBoundingClientRect();
      const counter = document.querySelector('[data-testid="counter"]').getBoundingClientRect();
      const small = coarse ? [...document.querySelectorAll('[data-testid="waiting-room"] button, [data-testid="waiting-room"] input')].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && (r.width < 44 || r.height < 44);
      }).map((el) => `${el.getAttribute("data-testid") ?? el.getAttribute("data-part") ?? el.textContent.trim().slice(0, 14)} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`) : [];
      // Each leader line's end dot against the anchor on its part, in page pixels.
      const leads = [...document.querySelectorAll("[data-lead]")].map((g) => {
        const id = g.getAttribute("data-lead");
        const a = document.querySelector(`[data-anchor="${id}"]`)?.getBoundingClientRect();
        const e = g.querySelector("circle")?.getBoundingClientRect();
        if (!a || !e) return { id, off: 999 };
        return { id, off: Math.hypot(a.left + a.width / 2 - (e.left + e.width / 2), a.top + a.height / 2 - (e.top + e.height / 2)) };
      });
      // The old plate, loaded, and each pin on it at the old atlas's spot (percent of the plate).
      const img = document.querySelector('[data-testid="eye-chart"] .wr-chart__eye img');
      const p = img?.getBoundingClientRect();
      const SPOT = { cornea: [12, 48], iris: [22, 51], lens: [31, 51], optic: [63, 40], macula: [61, 50], retina: [48, 73] };
      const pins = Object.entries(SPOT).map(([id, [x, y]]) => {
        const a = document.querySelector(`[data-anchor="${id}"]`)?.getBoundingClientRect();
        if (!a || !p) return { id, off: 999 };
        return { id, off: Math.hypot(a.left + a.width / 2 - (p.left + (p.width * x) / 100), a.top + a.height / 2 - (p.top + (p.height * y) / 100)) };
      });
      const plate = { src: img?.currentSrc ?? "", loaded: !!img && img.complete && img.naturalWidth > 0, w: p?.width ?? 0 };
      return {
        plate, pins,
        scrollY: window.scrollY,
        key: { top: key.top, bottom: key.bottom, left: key.left, right: key.right },
        counterIn: counter.top >= -1 && counter.bottom <= vh + 1 && counter.left >= -1 && counter.right <= vw + 1,
        keyIn: key.top >= -1 && key.bottom <= vh + 1 && key.left >= -1 && key.right <= vw + 1 && key.width > 0,
        wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        small, leads,
      };
    }, vp.coarse);
    if (vp.width > 320) check(m.scrollY === 0 && m.keyIn && m.counterIn, `${vp.tag}: the counter with CALL IN is on screen without scrolling`, JSON.stringify(m.key));
    check(m.wide <= 0, `${vp.tag}: nothing overflows sideways`, String(m.wide));
    check(m.small.length === 0, `${vp.tag}: every target is 44px or more`, m.small.join("; "));
    const far = m.leads.filter((l) => l.off > 2);
    if (vp.coarse && vp.width > vp.height && vp.width <= 780) check(!(await page.locator(T("chart-leads")).isVisible()), `${vp.tag}: with the eye above its labels, no line is drawn across them`);
    else check(m.leads.length === 6 && far.length === 0, `${vp.tag}: every leader line ends on its part`, JSON.stringify(m.leads.map((l) => [l.id, Math.round(l.off)])));
    check(/eye-atlas-plate-00/.test(m.plate.src) && m.plate.loaded && m.plate.w >= (vp.width > 340 ? 100 : 80), `${vp.tag}: the chart is the old atlas plate, loaded and big enough to read`, JSON.stringify(m.plate));
    const off = m.pins.filter((q) => q.off > 2);
    check(off.length === 0, `${vp.tag}: each pin sits where the old atlas put it`, JSON.stringify(m.pins.map((q) => [q.id, Math.round(q.off)])));
    // Home's room is its lobby and chest; the rail's and the HUD's icons also live in brand/home.
    const art = urls.filter((u) => /\/brand\/home\/(lobby|chest)/.test(u));
    check(art.length === 0, `${vp.tag}: none of Home's room art`, art.join(" "));
    check(errors.length === 0, `${vp.tag}: no page error`, errors.join(" | "));
    await ctx.close();
  }

  // ── 7. A small laptop, with the whole bank waiting: 143 of 155, and every clinic's sign. ──
  {
    const CLINICS = ["Triage & Referral", "Intraocular Pressure", "Pupil Dilation", "Pre & Post-Operative Care", "Ocular Emergencies", "Red Eye Differential",
      "Fall Risk & Assessment", "Colour Vision & Amsler", "Visual Acuity & Refraction", "Eye Drop Instillation", "History Taking", "Biometry & IOL",
      "Visual Field Testing", "Corneal Topography", "Dayward & Theatre", "Anterior Segment & Inflammation", "OCT Imaging", "Refraction & Acuity",
      "Screening Tests", "Orthoptics", "Potential Acuity & Pre-Cataract"];
    const full = Array.from({ length: 155 }, (_, i) => ({ ...CASES[[0, 2, 3][i % 3]], case_id: `B${String(i).padStart(3, "0")}`, completed: i >= 143,
      set_key: `set_${i % CLINICS.length}`, set_label: CLINICS[i % CLINICS.length] }));
    const { ctx, page } = await boot(b, { width: 1366, height: 768 });
    await ctx.route("**/api/cases", (r) => r.fulfill(J({ cases: full })));
    await ctx.route("**/api/cases/topics", (r) => r.fulfill(J({ topics: CLINICS.map((label, i) => ({ set_key: `set_${i}`, label, total: 7, completed: 0 })) })));
    await open(page);
    await onLaptops(page, async (at) => {
      const board = (await page.locator(T("board")).innerText()).replace(/\s+/g, " ");
      const clipped = await cut(page, ".wr-board"), doored = await covered(page, ".wr-board", ".wr-door");
      check(/143 waiting/i.test(board) && !clipped.length && !doored.length, `full clinic ${at}: the board reads whole, clear of the door`, [board, ...clipped, ...doored].join(" | "));
      const p = await page.evaluate(() => {
        const seat = document.querySelector('[data-testid="seat"][data-picked]'), top = document.querySelector('[data-testid="counter"]').getBoundingClientRect().top;
        const low = (e) => Math.round(e.getBoundingClientRect().bottom - top);
        const mouth = seat.querySelector(".pt-pt__mouth").getBoundingClientRect().bottom, own = seat.querySelector(".wr-ticket").getBoundingClientRect().top;
        return { face: low(seat.querySelector(".pt-pt__mouth")), num: low(seat.querySelector(".wr-ticket__num")), mouth: Math.round(mouth - own) };
      });
      check(p.face <= 0 && p.num <= 0, `full clinic ${at}: the picked patient's face and number are clear of the counter`, JSON.stringify(p));
      check(p.mouth <= -6, `full clinic ${at}: and their own ticket stands clear of their mouth`, JSON.stringify(p));
    });
    await ctx.close();
  }
} finally {
  await b.close();
}

if (failed) { console.error(`\n${failed} WAITING ROOM ASSERTION(S) FAILED`); process.exit(1); }
console.log("\nALL WAITING ROOM ASSERTIONS PASSED");
