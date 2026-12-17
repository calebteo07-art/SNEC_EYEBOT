import { chromium } from "playwright";
import { monthCells } from "./_mocks.mjs";
const base = process.argv[2] ?? "http://127.0.0.1:3000";
const b = await chromium.launch();

// authenticated shell: the Atlas Rail renders role-gated nav and routes on click.
const studentUser = {
  full_name: "Test Student", email: "student@snec.com.sg", student_id: "S001",
  role: "student", student_role: "OA", must_change: false,
};
const navCtx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await navCtx.addInitScript((u) => {
  if (navigator.serviceWorker) navigator.serviceWorker.register = () => Promise.resolve({ scope: "/" });
  try { indexedDB.deleteDatabase("eyebot"); } catch {}
  localStorage.setItem("eyebot_user_v1", JSON.stringify(u));
  localStorage.setItem("eyebot_checkin_date", new Date().toLocaleDateString("en-CA"));
  localStorage.setItem("eyebot_tour_seen", "true");
  localStorage.setItem("eyebot_rail_pinned", "1"); // pin the auto-collapsing rail open so nav items are clickable
}, studentUser);
await navCtx.addCookies([{ name: "eyebot_token", value: "pw-harness", domain: new URL(base).hostname, path: "/" }]);
const JSON_OK = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
await navCtx.route("**/api/**", (r) => r.fulfill(JSON_OK({})));
await navCtx.route("**/api/auth/me", (r) => r.fulfill(JSON_OK(studentUser)));
// Home's own payload: without it the catch-all above answers {} and the lobby (correctly)
// shows its "could not load" states instead of a board to measure.
await navCtx.route("**/api/home", (r) => r.fulfill(JSON_OK({
  quests: [
    { kind: "adaptive", title: "Clear 2 decks in Glaucoma", metric: "topic:glaucoma", target: 2, reward_xp: 40, progress: 1, complete: false, claimed: false },
    { kind: "breadth", title: "Run 1 OSCE station", metric: "osce", target: 1, reward_xp: 30, progress: 0, complete: false, claimed: false },
    { kind: "stretch", title: "Earn 150 XP today", metric: "xp", target: 150, reward_xp: 50, progress: 60, complete: false, claimed: false },
  ],
  chest: { claimed: false, key: "xp2x", label: "Double Lumens for an hour" },
  boost: { multiplier: 1, until: null },
  league: { rank: 5, pool_size: 10, promote_count: 3, division_name: "Volt", xp_to_promotion: 430 },
})));
await navCtx.route("**/api/progress", (r) => r.fulfill(JSON_OK({
  xp: 1240, xp_today: 60, daily_goal: 100, hearts: 3, level: 7, streak: 4, session_count: 18,
  learning_velocity: "improving",
  coins_earned: 1800,   // 5 of the 20 Lumens tiers collected; "Keen Eye" (2200) is next
  streak_detail: {
    current: 4, best: 9, freezes: 1, done_today: false,
    tier: "First Light", next_tier: "Clear View", to_next: 1,
    week: [
      { day: "Mon", date: "2026-07-20", state: "done" },
      { day: "Tue", date: "2026-07-21", state: "done" },
      { day: "Wed", date: "2026-07-22", state: "today" },
      { day: "Thu", date: "2026-07-23", state: "upcoming" },
      { day: "Fri", date: "2026-07-24", state: "upcoming" },
      { day: "Sat", date: "2026-07-25", state: "rest" },
      { day: "Sun", date: "2026-07-26", state: "rest" },
    ],
    month: monthCells(2026, 7, "2026-07-22", ["2026-07-20", "2026-07-21"]),
  },
  weak_topics: ["Glaucoma staging", "Cataract grading"],
  topic_performance: [
    { topic: "anterior_segment", score: 0.82 },
    { topic: "glaucoma", score: 0.55 },
    { topic: "retina", score: 0.7 },
  ],
  sessions: [
    { session_id: "s1", timestamp: new Date(Date.now() - 3600e3).toISOString(), topic: "glaucoma", summary: "Acute angle closure.", mode: "case" },
    { session_id: "s2", timestamp: new Date(Date.now() - 90000e3).toISOString(), topic: "retina", summary: "OCT layers.", mode: "chat" },
  ],
})));
// set_key/set_label ride along on every case (the backend buckets each topic into a role-aware
// set) — they drive both the card chip and the topic chip-row. tonometry_iop has 2 cases (C001,
// C004); the others 1 each.
await navCtx.route("**/api/cases", (r) => r.fulfill(JSON_OK({ cases: [
  { case_id: "C001", title: "Sudden painful red eye", difficulty: "intermediate", topic: "Glaucoma", estimated_minutes: 12, set_key: "tonometry_iop", set_label: "Intraocular Pressure", patient: { name: "Mdm Tan", age: 64, presenting_complaint: "Acute pain with halos" } },
  { case_id: "C002", title: "Gradual vision loss", difficulty: "beginner", topic: "Cataract", estimated_minutes: 10, set_key: "perioperative", set_label: "Pre & Post-Operative Care", patient: { name: "Mr Lim", age: 71, presenting_complaint: "Blurred near vision" } },
  { case_id: "C003", title: "Flashes and floaters", difficulty: "advanced", topic: "Retina", estimated_minutes: 14, set_key: "triage_referral", set_label: "Triage & Referral", patient: { name: "Ms Wong", age: 55, presenting_complaint: "New floaters since yesterday" } },
  // ricoe C2: a LOCKED case is still returned so it shows (as a locked card) attached to its eye part.
  { case_id: "C004", title: "Advanced disc assessment", difficulty: "advanced", topic: "Glaucoma optic disc", estimated_minutes: 15, locked: true, set_key: "tonometry_iop", set_label: "Intraocular Pressure", patient: { name: "Mr Ng", age: 68, presenting_complaint: "Progressive field loss" } },
  // COMPLETED (2026-08-06): a case this student has already PASSED. Deliberately listed
  // SECOND, and in the FIRST difficulty tier, so sinking it to the bottom is a real
  // reordering rather than the API order happening to look right.
  { case_id: "C005", title: "Post-operative review", difficulty: "beginner", topic: "Cataract", estimated_minutes: 10, completed: true, set_key: "perioperative", set_label: "Pre & Post-Operative Care", patient: { name: "Mr Ong", age: 58, presenting_complaint: "Routine follow-up, no symptoms" } },
] })));
// Topic-sets for the chip-row picker: canonical order + counts. eye_drops (total 0) must be
// hidden; triage_referral (completed==total) must show the done tick.
await navCtx.route("**/api/cases/topics", (r) => r.fulfill(JSON_OK({ topics: [
  { set_key: "tonometry_iop", label: "Intraocular Pressure", total: 2, completed: 0 },
  { set_key: "perioperative", label: "Pre & Post-Operative Care", total: 2, completed: 1 },
  { set_key: "triage_referral", label: "Triage & Referral", total: 1, completed: 1 },
  { set_key: "eye_drops", label: "Eye Drop Instillation", total: 0, completed: 0 },
] })));
await navCtx.route("**/api/checkin/status", (r) => r.fulfill(JSON_OK({ streak: 4, weak_topic: "Glaucoma staging" })));
await navCtx.route("**/api/checkin/question", (r) => r.fulfill(JSON_OK({ question_id: "OA-0", question: "What is a normal cup-to-disc ratio?", topic: "Glaucoma", options: ["About 0.3", "About 0.7", "Exactly 1.0", "About 0.9"] })));
await navCtx.route("**/api/checkin/answer", (r) => r.fulfill(JSON_OK({ correct: true, feedback: "Yes — about 0.3 in most eyes." })));
await navCtx.route("**/api/flashcards/generate**", (r) => r.fulfill(JSON_OK([
  { card_id: "f1", stem: "Normal IOP range?",
    options: ["10-21 mmHg", "0-9 mmHg", "22-30 mmHg", "31-40 mmHg"], correct: [0],
    qtype: "single", kind: "theory", explanation: "Normal IOP is 10-21 mmHg.",
    requires_explanation: false, topic_tag: "iop_nct", difficulty: "easy",
    repetitions: 0, easiness: 2.5, interval_days: 1 },
  { card_id: "f2", stem: "Why irrigate a chemical burn immediately?",
    options: ["To wash out the chemical", "To dilate the pupil", "To measure IOP", "To numb the eye"],
    correct: [0], qtype: "single", kind: "practical",
    explanation: "Immediate irrigation limits ongoing tissue damage (Category 1).",
    requires_explanation: true, topic_tag: "triage", difficulty: "medium",
    repetitions: 0, easiness: 2.5, interval_days: 1 },
])));
await navCtx.route("**/api/flashcards/complete", (r) => r.fulfill(JSON_OK({ xp: 140, level: 1 })));
const np = await navCtx.newPage();
// The branded Eyecon splash shows while the app-shell chunk loads on first paint. It is the
// `loading:` fallback of a dynamic({ssr:false}) import, i.e. a WINDOW, not a state — racing it
// flaked both ways: "never appeared" when a warm server delivered the chunk before first
// paint, and "has no EyeBot mark" when the shell mounted and tore the splash down between the
// waitFor and the assert. Hold the window open by delaying the chunk fetches for this one
// navigation, so the boundary is deterministic; unroute immediately after.
const chunkDelay = async (r) => {
  await new Promise((s) => setTimeout(s, 600));
  // a chunk still sleeping when we unroute below is already handled by then — continuing it
  // again throws "Route is already handled!" as an unhandled rejection and kills the run.
  try { await r.continue(); } catch { /* unrouted mid-flight */ }
};
await np.route("**/_next/static/chunks/**", chunkDelay);
// Home has moved to the game shell and loads on the game's own dark screen (asserted just
// below); every route that has not migrated keeps the light brand splash. The Studio is the
// last student route on the Atlas Rail (the League moved to the game shell on 2026-12-16).
await np.goto(base + "/studio", { waitUntil: "commit" });
const splash = np.locator('[data-testid="brand-splash"]');
try {
  await splash.waitFor({ state: "attached", timeout: 8000 });
  const role = await splash.getAttribute("role");
  if (role !== "status") { console.error(`FAIL: BrandSplash missing role=status (got ${role})`); process.exit(1); }
  if ((await splash.locator('[data-testid="aurora-logo"]').count()) < 1) { console.error("FAIL: BrandSplash has no EyeBot mark"); process.exit(1); }
  console.log("PASS: BrandSplash — branded loading boundary with the mono EyeBot mark");
} catch {
  console.error("FAIL: BrandSplash loading boundary never appeared on first paint");
  process.exit(1);
}
await np.goto(base + "/homepage", { waitUntil: "commit" });
try {
  const gsplash = np.locator('[data-testid="game-splash"]');
  await gsplash.waitFor({ state: "attached", timeout: 8000 });
  if ((await gsplash.getAttribute("role")) !== "status") { console.error("FAIL: the game splash is missing role=status"); process.exit(1); }
  console.log("PASS: Home loads on the game's own splash (the mark on the dark plate)");
} catch {
  console.error("FAIL: the game splash never appeared on Home's first paint");
  process.exit(1);
}
await np.unroute("**/_next/static/chunks/**", chunkDelay);
await np.goto(base + "/studio", { waitUntil: "domcontentloaded" });
// wait for the rail to actually populate (first dev compile can be slow)
await np.waitForSelector('.aurora-navitem:has-text("Homepage")', { timeout: 15000 });
if ((await np.locator('[data-testid="aurora-logo"]').count()) < 1) { console.error("FAIL: EyeBot logo not rendered in the rail"); process.exit(1); }
console.log("PASS: EyeBot mono logo renders in the Atlas Rail");
for (const label of ["Homepage", "Tutor", "Virtual Patients", "Flashcards"]) {
  const count = await np.locator(`.aurora-navitem:has-text("${label}")`).count();
  if (count < 1) { console.error(`FAIL: Atlas Rail missing "${label}"`); process.exit(1); }
}
// Progress + Summary were retired — assert they are gone from the rail.
for (const gone of ["Progress", "Summary"]) {
  if ((await np.locator(`.aurora-navitem:has-text("${gone}")`).count()) > 0) {
    console.error(`FAIL: Atlas Rail still shows retired "${gone}"`); process.exit(1);
  }
}
await np.locator('.aurora-navitem:has-text("Virtual Patients")').first().click();
await np.waitForURL("**/cases", { timeout: 6000 });
console.log("PASS: Atlas Rail renders nav and routes to /cases");

// Home is the game lobby (docs/design-locks.md, "Home, Game lobby", locked 2026-12-14). Its
// behaviour (one primary key, claims, the chest, unknowns) is home_hud_assert.mjs and its
// phone layout is home_mobile_assert.mjs; this is the structure every other section of this
// file leans on: the game shell instead of the Atlas Rail, one h1, the board, the plates.
await np.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
await np.waitForSelector('[data-testid="home-root"]', { timeout: 15000 });
await np.waitForSelector('[data-testid="quest-row-0"]', { timeout: 15000 });
const h1count = await np.locator("main h1").count();
if (h1count !== 1) { console.error(`FAIL: Home main h1 count = ${h1count}`); process.exit(1); }
if ((await np.locator('[data-testid="game-shell"]').count()) !== 1) { console.error("FAIL: Home is not in the game shell"); process.exit(1); }
if ((await np.locator(".aurora-rail, .aurora-shell").count()) !== 0) { console.error("FAIL: the Atlas Rail shell still renders on Home"); process.exit(1); }
const tabHrefs = await np.evaluate(() => [...document.querySelectorAll('[data-testid="game-nav"] a')].map((a) => a.getAttribute("href")));
for (const href of ["/homepage", "/flashcards", "/cases", "/chat", "/leaderboard"]) {
  if (!tabHrefs.includes(href)) { console.error(`FAIL: the game tab rail is missing ${href} (${tabHrefs.join(" ")})`); process.exit(1); }
}
for (const id of ["hud", "quest-board", "free-play", "chest-tile", "streak-tile", "lumen-ladder"]) {
  if ((await np.locator(`[data-testid="${id}"]`).count()) !== 1) { console.error(`FAIL: Home is missing ${id}`); process.exit(1); }
}
const greetText = (await np.locator('[data-testid="greeting"]').innerText()).trim();
if (!greetText) { console.error("FAIL: Iris's greeting is empty"); process.exit(1); }
if ((await np.locator('[data-testid="streak-week"] li').count()) !== 7) { console.error("FAIL: the week row does not show seven days"); process.exit(1); }
console.log("PASS: Home is the game lobby (game shell + tab rail, one h1, HUD, quest board, free play, chest, week, badges)");

// The Lumens badges are the app's only collection: 20 generated medallions on a shelf the
// Badges plate opens. With coins_earned=1800, five are collected, "Keen Eye" (2200) is next
// and fourteen are locked.
await np.locator('[data-testid="badges-open"]').click();
await np.waitForSelector('[data-testid="badge-shelf"]', { timeout: 6000 });
const shelf = '[data-testid="badge-shelf"] [data-testid="badge"]';
if ((await np.locator(shelf).count()) !== 20) { console.error("FAIL: expected 20 Lumens badges on the shelf"); process.exit(1); }
if ((await np.locator(`${shelf} img`).count()) !== 20) { console.error("FAIL: Lumens badges missing medallion art"); process.exit(1); }
const bCollected = await np.locator(`${shelf}[data-state="collected"]`).count();
const bNext = await np.locator(`${shelf}[data-state="next"]`).count();
const bLocked = await np.locator(`${shelf}[data-state="locked"]`).count();
if (bCollected !== 5 || bNext !== 1 || bLocked !== 14) { console.error(`FAIL: badge states (collected=${bCollected} next=${bNext} locked=${bLocked})`); process.exit(1); }
const badgeServed = await np.evaluate(async () => (await fetch("/brand/lumen-badges/first-blink.jpg")).ok);
if (!badgeServed) { console.error("FAIL: badge art /brand/lumen-badges/first-blink.jpg not served"); process.exit(1); }
const plateNote = (await np.locator('[data-testid="lumen-ladder"]').innerText()).replace(/\s+/g, " ");
if (!/5\/20/.test(plateNote) || !/Keen Eye/.test(plateNote)) { console.error(`FAIL: the Badges plate should read 5/20 and name Keen Eye next (${plateNote})`); process.exit(1); }
await np.keyboard.press("Escape");
await np.waitForFunction(() => !document.querySelector('[data-testid="badge-shelf"]'), null, { timeout: 4000 }).catch(() => {});
console.log("PASS: Lumens badges — 20 on the shelf (5 collected, 1 next, 14 locked), the plate names the next one");

// A Free play card must NAVIGATE on tap.
await np.locator('[data-testid="free-play"] a').first().click();
await np.waitForURL((u) => ["/chat", "/cases", "/flashcards"].includes(new URL(u).pathname),
  { timeout: 8000 }).catch(() => {});
const featPath = new URL(np.url()).pathname;
if (!["/chat", "/cases", "/flashcards"].includes(featPath)) {
  console.error(`FAIL: tapping a Free play card did not route (still ${featPath})`); process.exit(1);
}
console.log(`PASS: a Free play card routes to its screen (${featPath})`);
await np.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
await np.waitForSelector('[data-testid="home-root"]', { timeout: 15000 });

// mobile: no horizontal overflow at 390x844.
await np.setViewportSize({ width: 390, height: 844 });
await np.waitForTimeout(400);
const overflow = await np.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
if (overflow > 2) { console.error(`FAIL: horizontal overflow at 390px = ${overflow}px`); process.exit(1); }
console.log("PASS: Home has no horizontal overflow at 390px");

// The patient list is the clinic waiting room now (docs/design-locks.md, locked 2026-12-15):
// its eye chart, signs, rows, seen patients and the counter are waiting_room_assert.mjs.

// The Tutor is Iris's classroom (docs/design-locks.md, "Tutor (/chat), Iris's classroom",
// locked 2026-12-15): /chat opens on the greeting board, in the game shell, with the chalk
// tray under it. What the screen DOES (turns, Lumens, rewards, NEW CHAT) is tutor_assert.mjs
// and its phone layout is tutor_mobile_assert.mjs; this is the structure and the two paths
// only a real browser can prove: the SSE stream, and a picked file reaching /api/chat.
await np.goto(base + "/chat", { waitUntil: "domcontentloaded" });
await np.waitForSelector('[data-testid="tutor-landing"]', { timeout: 15000 });
if ((await np.locator('[data-testid="game-shell"]').count()) !== 1) { console.error("FAIL: the Tutor is not in the game shell"); process.exit(1); }
if ((await np.locator(".aurora-rail, .aurora-shell, .aurora-chat").count()) !== 0) { console.error("FAIL: the old Tutor shell still renders on /chat"); process.exit(1); }
if ((await np.locator('[data-testid="tutor-tray"] [data-testid="tutor-field"]').count()) !== 1) { console.error("FAIL: the chalk tray has no field"); process.exit(1); }
// Iris is the tutor: she is on the screen, and she is the homepage Iris.
const irisSrc = (await np.locator('[data-testid="tutor-iris"] img').first().getAttribute("src")) ?? "";
if (!/\/brand\/(iris\.png|poses\/)/.test(irisSrc)) { console.error(`FAIL: the Tutor's mascot is not Iris (src=${irisSrc})`); process.exit(1); }
// The greeting is written in the display face, like every other screen of the game.
const helloFont = await np.locator('[data-testid="tutor-hello"]').evaluate((el) => getComputedStyle(el).fontFamily).catch(() => "");
// The font loader serves Fredoka under the family name `ctDisplay` (see app/layout.tsx).
if (!/^"?ctDisplay\b/.test(helloFont)) { console.error(`FAIL: the Tutor's greeting is not in the display face, Fredoka (fontFamily=${helloFont})`); process.exit(1); }
// Five starters, always; saved conversations only when there are some (none are seeded here).
if ((await np.locator('[data-testid="tutor-starter"]').count()) !== 5) { console.error("FAIL: the greeting board should pin five starter cards"); process.exit(1); }
if ((await np.locator('[data-testid="tutor-note"]').count()) !== 0) { console.error("FAIL: the board shows saved conversations with none saved"); process.exit(1); }
const chatH1 = await np.locator("main h1").count();
if (chatH1 !== 1) { console.error(`FAIL: chat main h1 count = ${chatH1}`); process.exit(1); }
console.log("PASS: Tutor greeting board (game shell, Iris, chalk greeting, five starters, the tray, one h1)");

// SSE: mock /api/chat as an event-stream; asking must write the streamed reply on the board.
await navCtx.route("**/api/chat", (r) => r.fulfill({
  status: 200,
  contentType: "text/event-stream",
  body: 'data: {"text":"The optic "}\n\ndata: {"text":"disc is pale."}\n\ndata: [DONE]\n\n',
}));
await np.goto(base + "/chat", { waitUntil: "domcontentloaded" });
await np.waitForSelector('[data-testid="tutor-field"]', { timeout: 15000 });
await np.locator('[data-testid="tutor-field"]').fill("Tell me about the optic disc");
// The armed gold key bounces, so it is never "stable": press it where it is.
await np.locator('[data-testid="tutor-ask"]').click({ force: true });
await np.waitForFunction(() => document.querySelector('[data-testid="tutor-reply"]')?.textContent?.includes("The optic disc is pale."), null, { timeout: 8000 });
if ((await np.locator('[data-testid="tutor-question"]').count()) !== 1) { console.error("FAIL: the question is not on the board as a sticky note"); process.exit(1); }
// The reply's portrait is the default Eyecon mascot.
if ((await np.locator('[data-testid="tutor-reply"] .tu-ava img[src*="/brand/iris.png"]').count()) < 1) {
  console.error("FAIL: the tutor's reply portrait is not the default Iris"); process.exit(1);
}
console.log("PASS: Tutor greeting → lesson + SSE stream + Iris portrait on the reply");

// Image attachment (2026-08-12): drive the REAL path — a real file into the real input,
// the real canvas downscale, the real request body. The unit test pins the triage rules;
// only this proves the picked file actually reaches /api/chat as an inline image, that an
// image alone is sendable with no typed question, and that the thumbnail renders on the
// student's own note. A 1x1 PNG in must come out as JPEG: that is the re-encode running.
const PNG_1x1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64");
let chatBody = null;
await navCtx.unroute("**/api/chat");
await navCtx.route("**/api/chat", (r) => {
  try { chatBody = JSON.parse(r.request().postData() || "null"); } catch { chatBody = null; }
  r.fulfill({
    status: 200,
    contentType: "text/event-stream",
    body: 'data: {"text":"That is an optic disc."}\n\ndata: [DONE]\n\n',
  });
});
await np.goto(base + "/chat", { waitUntil: "domcontentloaded" });
// The file input is deliberately hidden (the paperclip is the affordance), so wait for it
// to be ATTACHED — the default `visible` would never resolve.
await np.waitForSelector('[data-testid="tutor-tray"] input[type="file"]', { state: "attached", timeout: 15000 });
await np.locator('[data-testid="tutor-tray"] input[type="file"]').first()
  .setInputFiles({ name: "disc.png", mimeType: "image/png", buffer: PNG_1x1 });
await np.waitForSelector('[data-testid="tutor-shots"] img', { timeout: 8000 });
// The student is told what happens to the picture, at the moment they attach it.
const hint = (await np.locator('[data-testid="tutor-shots-hint"]').first().innerText().catch(() => "")) || "";
if (!/not saved/i.test(hint) || !/patient/i.test(hint)) {
  console.error(`FAIL: attachment hint must say the image is not saved and warn off patient data (got: ${hint})`);
  process.exit(1);
}
// An image with no typed question must be sendable: the gold key arms (it bounces), and it sends.
await np.waitForSelector('[data-testid="tutor-ask"].gm-key--pulse', { timeout: 4000 }).catch(() => {
  console.error("FAIL: ASK must arm on an attached image with no typed text"); process.exit(1);
});
await np.locator('[data-testid="tutor-ask"]').click({ force: true });
await np.waitForFunction(() => document.querySelector('[data-testid="tutor-reply"]')?.textContent?.includes("That is an optic disc."), null, { timeout: 8000 });

const sent = chatBody?.messages?.[chatBody.messages.length - 1];
if (!sent?.images?.length) {
  console.error(`FAIL: the attached image never reached /api/chat (body=${JSON.stringify(chatBody).slice(0, 200)})`);
  process.exit(1);
}
if (sent.images[0].mime !== "image/jpeg") {
  console.error(`FAIL: attachment was not re-encoded to JPEG (mime=${sent.images[0].mime})`); process.exit(1);
}
if (typeof sent.images[0].data !== "string" || sent.images[0].data.length < 100
    || sent.images[0].data.startsWith("data:")) {
  console.error("FAIL: attachment payload must be bare base64, not a data URL"); process.exit(1);
}
if (!/what can you tell me about this image/i.test(sent.content || "")) {
  console.error(`FAIL: an image with no question must still ask one (content=${sent.content})`); process.exit(1);
}
if ((await np.locator('[data-testid="tutor-question"] .tu-sticky__shots img').count()) < 1) {
  console.error("FAIL: the sent note does not show its attachment"); process.exit(1);
}
if ((await np.locator('[data-testid="tutor-shots"] img').count()) !== 0) {
  console.error("FAIL: the tray's strip must clear once the message is sent"); process.exit(1);
}
console.log("PASS: Tutor image attachment — picked file downscaled, sent inline, rendered, strip cleared");

// Paste: a snip (Win+Shift+S) must attach, but a copy out of Word/Excel/Outlook puts a
// bitmap on the clipboard ALONGSIDE the text — claiming that paste would destroy what the
// student meant to paste. The discriminator is text/plain, and both directions are pinned
// here because getting it wrong is silent either way.
await np.goto(base + "/chat", { waitUntil: "domcontentloaded" });
await np.waitForSelector('[data-testid="tutor-field"]', { timeout: 15000 });
// The wait for the thumbnail happens IN the page, and reports what it found — a bare
// waitForSelector here just times out and names the selector, which says nothing about
// whether the clipboard carried the file, whether the handler claimed it, or whether the
// decode failed. Each of those needs a different fix.
const paste = await np.evaluate(async (b64) => {
  const ta = document.querySelector('[data-testid="tutor-field"]');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  const fire = (withText) => {
    const dt = new DataTransfer();
    // A fresh File per event: a DataTransfer is read-only once dispatched, and reusing
    // the object across two events is the kind of thing that differs between builds.
    dt.items.add(new File([bytes], "shot.png", { type: "image/png" }));
    if (withText) dt.setData("text/plain", "the anterior chamber angle");
    const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
    ta.dispatchEvent(ev);
    return { prevented: ev.defaultPrevented, files: ev.clipboardData.files.length };
  };
  const mixed = fire(true);
  const imageOnly = fire(false);
  const deadline = Date.now() + 15000;
  const thumbs = () => document.querySelectorAll('[data-testid="tutor-shots"] img');
  while (Date.now() < deadline && !thumbs().length) {
    await new Promise((r) => setTimeout(r, 100));
  }
  return {
    mixed, imageOnly,
    attached: thumbs().length,
    notice: (document.querySelector('[data-testid="tutor-notice"]')?.textContent ?? "").trim(),
  };
}, PNG_1x1.toString("base64"));
if (paste.mixed.prevented !== false) {
  console.error("FAIL: pasting text that also carries a bitmap must NOT be hijacked into an attachment");
  process.exit(1);
}
if (paste.imageOnly.prevented !== true) {
  console.error(`FAIL: pasting a screenshot must attach it (clipboard files=${paste.imageOnly.files})`);
  process.exit(1);
}
if (paste.attached < 1) {
  console.error(`FAIL: the pasted screenshot never became a thumbnail `
    + `(clipboard files=${paste.imageOnly.files}, notice=${JSON.stringify(paste.notice)})`);
  process.exit(1);
}
console.log("PASS: Tutor paste — a screenshot attaches, a mixed text+bitmap clipboard still pastes text");

// progress + summary were retired: /progress and /summary must 404 (no route).
await np.setViewportSize({ width: 1440, height: 900 });
for (const gone of ["/progress", "/summary"]) {
  const resp = await np.goto(base + gone, { waitUntil: "domcontentloaded" });
  const status = resp ? resp.status() : 0;
  const notFound = status === 404 || (await np.locator("text=/404|not found|page could/i").count()) > 0;
  if (!notFound) { console.error(`FAIL: retired route ${gone} still resolves (status ${status})`); process.exit(1); }
}
console.log("PASS: retired /progress and /summary no longer resolve");

// Flashcards, the game-show stage (Flashcards lock 2026-12-15): the deck pick with the
// curtains shut, START, a round with an answer key a tap and a card that asks for my
// reason, and the curtain call. What must happen once, and whether every state fits and
// reads, have their own harnesses (flashcards_stage_assert, flashcards_landscape_assert);
// this is the screen's place in the app.
await navCtx.route("**/api/flashcards/check", (r) => r.fulfill(JSON_OK({ score: 88, feedback: "Good reasoning — immediate irrigation limits damage.", mock_mode: true })));
// topics: the REAL OA/PSA syllabus at production scale — 12 Foundations + 14 Clinical = 26
// one-per-topic decks (difficulty collapsed; set_key == topic_key), + the review mix = 27
// posters. Mocking the true size (not a toy 8) is deliberate: the wall has to hold it.
await navCtx.route("**/api/flashcards/topics", (r) => r.fulfill(JSON_OK({ sets: [
  ["anatomy_physiology", "Ocular Anatomy & Physiology"], ["microbiology_infection", "Microbiology & Infection Control"],
  ["pharmacology", "Ocular Pharmacology"], ["ocular_emergencies", "Ocular Emergencies"],
  ["professional_ethics", "Professional Practice & Ethics"], ["disorders_eyelid_lacrimal_orbit", "Eyelid, Lacrimal & Orbit Disorders"],
  ["disorders_cornea_conjunctiva", "Cornea, Sclera & Conjunctiva Disorders"], ["disorders_lens_cataract", "Lens & Cataract Disorders"],
  ["disorders_uvea_retina", "Uvea & Retina Disorders"], ["glaucoma", "Glaucoma"],
  ["neuro_strabismus", "Neuro-ophthalmology & Strabismus"], ["systemic_disease", "Systemic Disease & the Eye"],
  ["red_eye", "Red Eye Differential"], ["triage", "Triage Categories"],
  ["history_taking", "History Taking"], ["distance_va", "Distance Visual Acuity"],
  ["near_vision", "Near Vision"], ["pinhole", "Pinhole Testing"],
  ["iop_nct", "IOP & Non-Contact Tonometry"], ["eye_drops", "Eye Drop Instillation"],
  ["pupil_dilation", "Pupil Dilation"], ["colour_vision", "Colour Vision (Ishihara)"],
  ["amsler_macula", "Amsler & Macula"], ["fall_risk", "Fall Risk"],
  ["perioperative", "Pre & Post-Operative Care"], ["abbreviations", "Ophthalmic Abbreviations"],
// decks_completed cycles 0..5 across the topics so the posters show all three
// ladder states (untouched / part-way / all 5 cleared), not just one.
].map(([topic_key, label], i) => ({ set_key: topic_key, topic_key, label, difficulty: "mixed",
  total: 50, decks_completed: i % 6, deck_count: 5 })) })));

await np.goto(base + "/flashcards", { waitUntil: "domcontentloaded" });
await np.waitForSelector('[data-testid="flash-start"]', { timeout: 15000 });
const fcH1 = await np.locator("main h1").count();
if (fcH1 !== 1) { console.error(`FAIL: flashcards main h1 count = ${fcH1}`); process.exit(1); }
// It lives in the game shell now: the tab rail is how you leave, Cards is the tab you are
// on, and the old rail (with the pin that used to cover this screen's exit) is not mounted.
const fcShell = await np.evaluate(() => ({
  screen: document.querySelector(".gm")?.getAttribute("data-screen"),
  scene: document.querySelector(".gm-scene")?.getAttribute("data-scene"),
  current: document.querySelector('.gm-nav a[aria-current="page"]')?.getAttribute("href"),
  oldShell: !!document.querySelector(".aurora-shell"),
  curtain: document.querySelector('[data-testid="flash-stage"]')?.getAttribute("data-curtain"),
}));
if (fcShell.screen !== "flashcards" || fcShell.scene !== "theatre" || fcShell.current !== "/flashcards" || fcShell.oldShell || fcShell.curtain !== "closed") {
  console.error("FAIL: flashcards is not in the game shell with its theatre and its curtains shut:", JSON.stringify(fcShell)); process.exit(1);
}
console.log("PASS: flashcards — in the game shell: the theatre scene, the Cards tab current, the curtains shut");

// one step: /flashcards lands straight on the deck pick, the whole syllabus on the wall.
await np.waitForFunction(() => document.querySelectorAll('[data-testid="flash-poster"]').length > 1, null, { timeout: 15000 });
const posterCount = await np.locator('[data-testid="flash-poster"]').count();
if (posterCount !== 27) { console.error(`FAIL: the poster wall should hold 26 topics + the review mix (27), got ${posterCount}`); process.exit(1); }
// each topic's poster says where I am on its five decks, in all three states.
const rungs = await np.evaluate(() => [...document.querySelectorAll('[data-testid="flash-poster"] .fc-poster__foot')]
  .map((el) => (el.textContent || "").trim()));
const rungSeen = { fresh: rungs.some((x) => /0\/5/.test(x)), climbing: rungs.some((x) => /[1-4]\/5/.test(x)), cleared: rungs.some((x) => /5\/5/.test(x)) };
if (!rungSeen.fresh || !rungSeen.climbing || !rungSeen.cleared) {
  console.error("FAIL: the posters do not show all three ladder states (0/5, n/5, 5/5):", JSON.stringify(rungs)); process.exit(1);
}
console.log(`PASS: flashcards — one-step deck pick: ${posterCount} posters, each with its n/5 (fresh, climbing, cleared)`);

// START pulls the curtains, in FULL motion, and the answers must actually paint. A
// referenced-but-undefined keyframe once left every answer at opacity 0 (a blank card);
// reduced motion hid it, so this runs without it.
await np.locator('[data-testid="flash-start"]').click({ force: true }); // it pulses for ever: "stable" never comes
await np.waitForSelector('[data-testid="flash-round"]', { timeout: 15000 });
if ((await np.getAttribute('[data-testid="flash-stage"]', "data-curtain")) !== "open") { console.error("FAIL: START did not pull the curtains"); process.exit(1); }
try {
  await np.waitForFunction(() => {
    const els = [...document.querySelectorAll('[data-testid="flash-option"]')];
    return els.length === 4 && els.every((el) => { const r = el.getBoundingClientRect(); return getComputedStyle(el).opacity === "1" && r.width > 100 && r.height >= 40; });
  }, null, { timeout: 8000 });
} catch {
  const ops = await np.evaluate(() => [...document.querySelectorAll('[data-testid="flash-option"]')].map((el) => getComputedStyle(el).opacity));
  console.error(`FAIL: flashcards answers never painted in FULL motion (opacities ${JSON.stringify(ops)}) — invisible answers = blank card`); process.exit(1);
}
console.log("PASS: flashcards — START pulls the curtains and four answer keys paint in FULL motion");

// One colour for the four keys (my call, 2026-12-15), and it is the shell's blue, not a
// warning colour: an answer that looks like an alarm reads as "wrong" before it is pressed.
const keyFills = await np.evaluate(() => [...document.querySelectorAll('[data-testid="flash-option"] .fc-opt__face')]
  .map((el) => getComputedStyle(el).backgroundImage));
if (new Set(keyFills).size !== 1) { console.error("FAIL: the four answer keys are not one colour:", JSON.stringify(keyFills)); process.exit(1); }
console.log("PASS: flashcards — the four answer keys are one colour");

// A single-answer card has no submit: a tap locks it, the drum rolls, and the board flips
// to the verdict, what it paid and why. A WRONG lock must stay painted (an option that
// swaps its animation once went blank where the red cross belongs).
if ((await np.locator('[data-testid="flash-lock"]').count()) > 0) { console.error("FAIL: a single-answer card must not have a Lock in key"); process.exit(1); }
await np.locator('[data-testid="flash-option"]').nth(1).click();
await np.waitForSelector('[data-testid="flash-reveal-back"]', { timeout: 8000 });
const wrongSeen = await np.evaluate(() => {
  const el = document.querySelector('[data-testid="flash-option"][data-verdict="wrong"]');
  const right = document.querySelector('[data-testid="flash-option"][data-verdict="right"]');
  return { wrong: el ? getComputedStyle(el).opacity : null, right: right ? getComputedStyle(right).opacity : null,
    verdict: document.querySelector('[data-testid="flash-verdict"]')?.getAttribute("data-verdict") };
});
if (wrongSeen.wrong !== "1" || wrongSeen.right !== "1" || wrongSeen.verdict !== "wrong") {
  console.error("FAIL: a wrong lock must show the wrong pick AND the right answer, both painted:", JSON.stringify(wrongSeen)); process.exit(1);
}
if ((await np.locator('[data-testid="flash-why"]').count()) < 1 || (await np.locator('[data-testid="flash-paid"]').count()) < 1) {
  console.error("FAIL: the verdict is missing what the card paid or why"); process.exit(1);
}
console.log("PASS: flashcards — a tap locks, the board flips to the verdict with its pay and its why; a wrong pick stays painted");
// NEXT is not live the instant the verdict lands: a double tap on an answer must not skip the why.
if (await np.locator('[data-testid="flash-advance"]').isEnabled()) {
  console.error("FAIL: NEXT is live the instant the verdict lands; it must wait out the settle"); process.exit(1);
}
await np.waitForSelector('[data-testid="flash-advance"]:not([disabled])', { timeout: 4000 });
console.log("PASS: flashcards — NEXT waits out the settle");
await np.locator('[data-testid="flash-advance"]').click({ force: true });

// Card 2 asks for my reason: the box comes BEFORE the verdict, and the model answer only
// after I reveal it.
await np.waitForSelector('[data-testid="flash-round"][data-phase="ask"]', { timeout: 8000 });
await np.locator('[data-testid="flash-option"]').first().click();
await np.waitForSelector('[data-testid="flash-reason"]', { timeout: 8000 });
if ((await np.locator('[data-testid="flash-why"]').count()) > 0 || (await np.locator('[data-testid="flash-verdict"]').count()) > 0) {
  console.error("FAIL: a reason card showed its verdict or model answer before the reason was in"); process.exit(1);
}
if ((await np.locator('[data-testid="flash-advance"]').count()) > 0) {
  console.error("FAIL: a reason card offered NEXT before the reveal"); process.exit(1);
}
await np.locator('[data-testid="flash-reason"]').fill("Immediate irrigation limits ongoing damage.");
await np.locator('[data-testid="flash-reveal-model"]').click({ force: true });
await np.waitForSelector('[data-testid="flash-why"]', { timeout: 8000 });
console.log("PASS: flashcards — a reason card takes my reason first, then flips to the verdict and the model answer");
await np.waitForSelector('[data-testid="flash-advance"]:not([disabled])', { timeout: 4000 });
await np.locator('[data-testid="flash-advance"]').click({ force: true });

// the curtain call: X of N.
await np.waitForSelector('[data-testid="flash-results-score"]', { timeout: 8000 });
const score = (await np.locator('[data-testid="flash-results-score"]').innerText()).replace(/\s+/g, "");
if (!/^1\/2/.test(score)) { console.error(`FAIL: the curtain call should read 1/2, got '${score}'`); process.exit(1); }
console.log("PASS: flashcards — the deck ends on a curtain call with its X/N");
// The achievement banner is a modal over the call the first time a deck is cleared.
for (let i = 0; i < 4; i++) {
  await np.waitForTimeout(250);
  const go = np.locator('[data-testid="reward-banner"] button');
  if (!(await go.count())) break;
  await go.first().click({ force: true });
}

// persistence hygiene: the ephemeral flashcards DECK (["flashcards", …]) must NOT be
// written to the offline cache — it stales SM-2/no-repeat and is the shape-drift that
// white-screened the page. Other queries (topics, progress, …) still persist, proving
// the read is non-vacuous. (The deck query resolved during the flow above.)
const persistedKeys = await np.evaluate(async () => {
  const read = () => new Promise((resolve) => {
    let req; try { req = indexedDB.open("eyebot", 1); } catch { return resolve(null); }
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      let tx; try { tx = db.transaction("qcache", "readonly"); } catch { return resolve(null); }
      const g = tx.objectStore("qcache").get("EYEBOT_QUERY_CACHE");
      g.onsuccess = () => resolve(g.result ?? null);
      g.onerror = () => resolve(null);
    };
  });
  for (let i = 0; i < 80; i++) { // wait out the persister's throttled write
    const raw = await read();
    if (raw) { try { const qs = JSON.parse(raw)?.clientState?.queries ?? []; if (qs.length) return qs.map((q) => q.queryKey); } catch {} }
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
});
if (!persistedKeys) { console.error("FAIL: query cache never persisted to IndexedDB (cannot verify deck exclusion)"); process.exit(1); }
if (persistedKeys.some((k) => Array.isArray(k) && k[0] === "flashcards")) {
  console.error("FAIL: the ephemeral flashcards deck was written to the offline cache:", JSON.stringify(persistedKeys)); process.exit(1);
}
console.log("PASS: flashcards — deck NOT persisted; offline cache holds", JSON.stringify(persistedKeys));

// ricoe B4: from the curtain call, "New deck" returns to the deck pick (it used to push to
// the dashboard). Runs last of the study-flow checks, as it leaves the curtain call.
await np.locator('[data-testid="flash-new-deck"]').click({ force: true });
await np.waitForSelector('[data-testid="flash-start"]', { timeout: 8000 });
if (new URL(np.url()).pathname !== "/flashcards") { console.error(`FAIL: 'New deck' left /flashcards (${new URL(np.url()).pathname})`); process.exit(1); }
if ((await np.getAttribute('[data-testid="flash-stage"]', "data-curtain")) !== "closed") { console.error("FAIL: 'New deck' did not shut the curtains"); process.exit(1); }
console.log("PASS: flashcards — 'New deck' returns to the deck pick with the curtains shut");

// SNEC co-brand: the rail carries the SNEC logo on authenticated screens. Flashcards, Patients
// and the League are in the game shell (no rail), so return to the Studio, the last rail route,
// before asserting the logo. (Home is in the game shell too; its SNEC lockup is in the profile
// sheet.)
await np.goto(base + "/studio", { waitUntil: "domcontentloaded" });
await np.waitForSelector('.aurora-navitem:has-text("Homepage")', { timeout: 15000 });
if ((await np.locator('.aurora-snec[alt="Singapore National Eye Centre"]').count()) < 1) {
  console.error("FAIL: SNEC logo missing from the Atlas Rail"); process.exit(1);
}
console.log("PASS: SNEC logo present in the Atlas Rail");

// (The Profile screen was removed with the Eyecon work; reduced-motion freezing of the
//  home mascot is covered by the emulateMedia test further below.)

// Avatar mock for the greeting + leaderboard sections below: an already-customized student
// (so the mandatory first-login gate stays quiet) whose portrait hasn't rendered. The Eyecon
// Studio + gate behaviour is covered end-to-end by eyecon_assert.mjs. PORTRAIT_PNG is a 1×1
// transparent PNG standing in for a RETIRED portrait_url — the board now renders the
// config-driven composite and IGNORES portrait_url, so rows that still carry one verify that.
const PORTRAIT_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const DEFAULT_CFG = { version: 2, bodyColor: "peach", irisColor: "blue", eyeShape: "round", lashes: "natural", mouth: "smile", blush: "peach", glasses: "none", topper: "none", accessory: "none", outfit: "none", background: "mist" };
await navCtx.route("**/api/avatar", (r) =>
  r.fulfill(JSON_OK({ config: DEFAULT_CFG, axes: {}, customized: true, portrait_status: "none", portrait_url: null })));
// Iris on Home's stage is ALWAYS the brand mascot, even for a customized student: the
// student's own Eyecon lives in the HUD portrait and on the leaderboard, never on the stage.
await np.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
await np.waitForSelector('[data-testid="iris"] img', { timeout: 15000 });
const irisSrcs = await np.evaluate(() => [...document.querySelectorAll('[data-testid="iris"] img')].map((i) => i.getAttribute("src")));
if (irisSrcs.length !== 1 || !/^\/brand\/(iris\.png|poses\/(wave|cheer|groove)\.webp)$/.test(irisSrcs[0])) {
  console.error(`FAIL: the stage mascot is not the brand Iris (${irisSrcs.join(", ")})`); process.exit(1);
}
if ((await np.locator('[data-testid="hud-profile"] .eyecon-wrap, [data-testid="hud-profile"] img, [data-testid="hud-profile"] svg').count()) < 1) {
  console.error("FAIL: the HUD portrait does not show the student's Eyecon"); process.exit(1);
}
console.log("PASS: Home — the stage is always the brand Iris; the student's Eyecon is the HUD portrait");

// Leaderboard — "Starlane Duel" (docs/design-locks.md, The League Phase 6, 2026-12-16): the duel
// against the student just ahead, every ship in its lane, and the whole cohort beside it. Its
// own gate is league_assert.mjs; this is the structure the rest of the app leans on: every
// student is on the board, mine is marked, each face is the composited Eyecon, the week's
// countdown is there and the role filter narrows the cohort.
// Everyone-by-default: the hide-self switch and
// nickname field were removed on request (2026-08-02), so there is no opt-out UI left to
// verify here. The GET mock honours ?role= so the filter stays a real behavioral verify.
// `xp` is now the WEEKLY score (ranking key); `xp_total` is lifetime XP.
// `avatar_config` must carry REAL customization to exercise the config-driven Eyecon: since
// b3f57e4 a config whose look axes are all default renders the iris.png mascot, and
// `background` is only the backdrop — not a look axis — so the old `{ background: … }`-only
// rows silently became never-customized accounts and stopped producing any /avatar/ layer.
// Aisha takes the LIBRARY path (config.portrait → one baked tile), Wei Jie the COMPOSITOR
// path (a non-default look axis → /avatar/base + overlays); the rest stay un-customized.
const LB_ROWS = [
  { name: "Aisha R.",   role: "OT", xp: 12480, xp_total: 12480, level: 24, streak_days: 31, avatar_config: { portrait: "outfit/astronaut", background: "galaxy" }, portrait_url: PORTRAIT_PNG, is_you: false },
  { name: "Wei Jie T.", role: "OA", xp: 10240, xp_total: 10240, level: 22, streak_days: 18, avatar_config: { bodyColor: "mint", topper: "crown", background: "mist" }, portrait_url: null, is_you: false },
  { name: "Priya N.",   role: "OT", xp: 7720,  xp_total: 7720,  level: 18, streak_days: 12, avatar_config: null, portrait_url: null, is_you: false },
  { name: "You",        role: "OA", xp: 7660,  xp_total: 7660,  level: 17, streak_days: 9,  avatar_config: { background: "peach" }, portrait_url: null, is_you: true },
  { name: "Marcus L.",  role: "OT", xp: 7635,  xp_total: 7635,  level: 17, streak_days: 6,  avatar_config: null, portrait_url: PORTRAIT_PNG, is_you: false },
  { name: "Siti N.",    role: "OA", xp: 6120,  xp_total: 6120,  level: 15, streak_days: 22, avatar_config: null, portrait_url: null, is_you: false },
  { name: "Daniel O.",  role: "OT", xp: 5540,  xp_total: 5540,  level: 14, streak_days: 0,  avatar_config: null, portrait_url: null, is_you: false },
];
await navCtx.route("**/api/leaderboard**", (r) => {
  const role = new URL(r.request().url()).searchParams.get("role");
  const rows = role ? LB_ROWS.filter((e) => e.role === role) : LB_ROWS;
  const entries = rows.map((e, i) => ({ ...e, rank: i + 1, division: 2, rank_delta: i % 3 === 0 ? null : 1 }));
  return r.fulfill(JSON_OK({
    entries, you_hidden: false, display_name: null, roles: ["OA", "OT"],
    division: 2, division_name: "Volt", pool_size: 7, promote_count: 3,
    division_multiplier: 1.1, division_multipliers: [1, 1.1, 1.25, 1.5, 2],
  }));
});
// No Monday ceremony here: it is a full-screen overlay mounted from AppShell, and it would
// swallow every click below. Its own gate is league_assert.mjs.
await navCtx.route("**/api/league/result", (r) => r.fulfill(JSON_OK({ result: null })));
await np.goto(base + "/leaderboard", { waitUntil: "domcontentloaded" });
// This context has no "opening played today" memory, so the once-a-day opening runs first;
// everything below is read off the screen at rest.
await np.waitForSelector('[data-testid="league-root"][data-phase="settled"]', { timeout: 30000 });
const lbH1 = await np.locator("main h1").count();
if (lbH1 !== 1) { console.error(`FAIL: leaderboard main h1 count = ${lbH1}`); process.exit(1); }
// Every student is on the board twice over: a lane each in my league's race (all 7 fit a
// laptop's nine) and a row each in the cohort. Both are asserted, so neither can go to zero
// unnoticed behind the other.
const lbLanes = await np.locator('[data-testid="league-lane"]').count();
const lbRows = await np.locator('[data-testid="cohort-row"]').count();
if (lbLanes !== LB_ROWS.length || lbRows !== LB_ROWS.length) {
  console.error(`FAIL: expected ${LB_ROWS.length} lanes and ${LB_ROWS.length} cohort rows, got ${lbLanes} and ${lbRows}`); process.exit(1);
}
if ((await np.locator('[data-testid="league-root"] .eyecon-layer[src^="/avatar/"]').count()) < 1) {
  console.error("FAIL: leaderboard did not render any student's composited Eyecon (config-driven /avatar layer)"); process.exit(1);
}
if ((await np.locator('[data-testid="league-root"] .eyecon-layer[src^="data:"]').count()) !== 0) {
  console.error("FAIL: leaderboard still renders a retired portrait_url instead of the composite"); process.exit(1);
}
const youRow = np.locator('[data-testid="cohort-row"][data-you]');
if ((await youRow.count()) !== 1 || !(await youRow.innerText()).includes("You")
  || (await np.locator('[data-testid="league-lane"][aria-current="true"][data-kind="you"]').count()) !== 1) {
  console.error("FAIL: current user's row and lane not marked on the leaderboard"); process.exit(1);
}
// The chase: I am 4th with the top 3 going up, so my rival is 3rd and my league card says that
// passing them takes me over the warp line.
const lbRival = await np.locator('[data-testid="league-rival"]').getAttribute("aria-label");
const lbThen = await np.locator('[data-testid="league-card"] .du-mission__then').innerText().catch(() => "");
if (lbRival !== "Priya N.'s card" || !/warp line/i.test(lbThen)) {
  console.error(`FAIL: leaderboard chase not aimed at the student just ahead (rival=${lbRival}, card="${lbThen}")`); process.exit(1);
}
// Weekly league: the countdown tells students when the race closes (Monday, SGT).
const lbClock = np.locator('[data-testid="league-clock"]');
if ((await lbClock.count()) !== 1 || !/^(\d+d \d{2}h|\d+h \d{2}m|\d+m)$/.test(await lbClock.locator("b").innerText())
  || !/Ends Mon/i.test(await lbClock.innerText())) {
  console.error(`FAIL: leaderboard week-close countdown ([data-testid=league-clock]) missing (${await lbClock.innerText().catch(() => "")})`); process.exit(1);
}
if ((await np.locator('[data-testid="edit-selena"]').count()) !== 0) { console.error("FAIL: a legacy Edit-Eyecon control still exists on the leaderboard"); process.exit(1); }
console.log("PASS: Leaderboard — every student in a lane and a cohort row, me marked, the chase, the countdown, composited Eyecons (portrait_url ignored)");

/* The role filter narrows the cohort and nothing else: the lanes are my league's race, which a
   tab never changes. Filtered on OA — 3 of the 7 — so the narrowed count cannot be mistaken
   for the full one, and the lanes are counted in the same breath. */
await np.locator('[data-testid="cohort-tab"]').filter({ hasText: /^OA\b/ }).click();
await np.waitForFunction((n) => document.querySelectorAll('[data-testid="cohort-row"]').length === 3
  && document.querySelectorAll('[data-testid="league-lane"]').length === n, LB_ROWS.length, { timeout: 8000 });
console.log("PASS: Leaderboard — the role filter narrows the cohort and leaves the race alone");
await np.locator('[data-testid="cohort-tab"]').filter({ hasText: /^All\b/ }).click();
await np.waitForFunction((n) => document.querySelectorAll('[data-testid="cohort-row"]').length === n, LB_ROWS.length, { timeout: 8000 });

await np.setViewportSize({ width: 390, height: 844 });
await np.waitForTimeout(250);
const lbOverflow = await np.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
if (lbOverflow > 2) { console.error(`FAIL: /leaderboard horizontal overflow at 390px = ${lbOverflow}px`); process.exit(1); }
console.log("PASS: Leaderboard — no horizontal overflow at 390px");
await np.setViewportSize({ width: 1440, height: 900 });

// daily check-in (auth group, no rail): the Iris Line gate renders four answer lanes + one
// h1 (tests/checkin_gate_assert.mjs holds the rest: once a day, marking, the line).
await np.goto(base + "/checkin", { waitUntil: "domcontentloaded" });
await np.waitForSelector("button.ci-lane", { timeout: 15000 });
const ciLanes = await np.locator(".ci-lanes button.ci-lane").count();
if (ciLanes !== 4) { console.error(`FAIL: checkin expected 4 answer lanes, got ${ciLanes}`); process.exit(1); }
const ciH1 = await np.locator("h1").count();
if (ciH1 !== 1) { console.error(`FAIL: checkin h1 count = ${ciH1}`); process.exit(1); }
console.log("PASS: Daily check-in renders the four gate lanes with one h1");

// a11y sweep: every shell route has one <main>, one <h1> in main, a <nav>, and
// no horizontal overflow at 390px.
// /profile was retired with the Eyecon rename and now 404s → the app bounces it to
// /dashboard, so this sweep was silently measuring /dashboard TWICE and calling it coverage.
// /leaderboard is a real shell route (the game shell's tab rail + one h1), which is what this
// slot meant to be.
const A11Y_ROUTES = ["/homepage", "/chat", "/cases", "/flashcards", "/leaderboard"];
await np.setViewportSize({ width: 1440, height: 900 });
for (const r of A11Y_ROUTES) {
  await np.goto(base + r, { waitUntil: "domcontentloaded" });
  // Poll the DOM for the condition this loop actually asserts, rather than holding an element
  // handle: waitForSelector resolves a HANDLE, and a screen that re-renders while settling
  // (the old Tutor landing did) can swap the h1 out from under it — the wait then never
  // satisfies even though the page is fine. That flaked ~50% of Linux CI runs with
  // "locator resolved to visible <h1 class=tl-hello> … Timeout". Polling is immune to the
  // swap and still fails honestly if the h1 never arrives or never settles at exactly one.
  await np.waitForFunction(() => document.querySelectorAll("main h1").length === 1, null, { timeout: 15000, polling: 100 });
  const mains = await np.locator("main").count();
  const h1s = await np.locator("main h1").count();
  const navs = await np.locator("nav").count();
  if (mains !== 1 || h1s !== 1 || navs < 1) { console.error(`FAIL: a11y landmarks on ${r} (main=${mains}, h1=${h1s}, nav=${navs})`); process.exit(1); }
}
console.log("PASS: a11y — every route has one main + one h1 + a nav");
await np.setViewportSize({ width: 390, height: 844 });
for (const r of A11Y_ROUTES) {
  await np.goto(base + r, { waitUntil: "domcontentloaded" });
  await np.waitForFunction(() => document.querySelectorAll("main h1").length === 1, null, { timeout: 15000, polling: 100 });
  await np.waitForTimeout(250);
  const o = await np.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (o > 2) { console.error(`FAIL: 390px overflow on ${r} = ${o}px`); process.exit(1); }
}
console.log("PASS: a11y — no horizontal overflow at 390px on any route");
await np.setViewportSize({ width: 1440, height: 900 });

// reduced motion: emulate prefers-reduced-motion; a .aurora-flow surface freezes.
const rmPage = await navCtx.newPage();
await rmPage.emulateMedia({ reducedMotion: "reduce" });
await rmPage.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
await rmPage.waitForSelector('[data-testid="streak-tile"]', { timeout: 15000 });
await rmPage.waitForSelector('[data-testid="quest-row-0"]', { timeout: 15000 });
// Home is "always a bit alive": Iris breathes, the chest rattles, motes drift. Under reduced
// motion every one of those loops is off (the craft gate counts running animations; this
// names the three a student would notice).
const rmLoops = await rmPage.evaluate(() => Object.fromEntries(
  [["iris", ".hl-iris__body"], ["chest", ".hl-chest .hl-obj__art img"], ["motes", ".gm-scene__motes i"]].map(([k, sel]) => {
    const el = document.querySelector(sel);
    return [k, el ? getComputedStyle(el).animationName : "missing"];
  })));
for (const [k, v] of Object.entries(rmLoops)) {
  if (v !== "none") { console.error(`FAIL: reduced motion did not stop Home's ${k} loop (animationName=${v})`); process.exit(1); }
}
console.log("PASS: reduced motion stops Home's idle loops (Iris, the chest, the motes)");

// (The mandatory first-login gate — uncustomized → forced/unskippable welcome Studio,
//  customized → never gated, re-customization locked — is covered end-to-end by
//  frontend/tests/eyecon_assert.mjs, which drives the served build with customized:false /
//  customized:true avatar mocks.)

// The /admin block that used to live here moved to frontend/tests/console_assert.mjs.
// It asserted against the .aurora-admin dark surface, which no longer exists — /admin is
// now a full-bleed console outside the student shell, with its own harness. Everything
// that mattered went with it: the AdminGuard checks (trainer admitted, student bounced),
// the a11y landmark contract, at-risk KPI-to-list agreement, the discipline re-query, the
// D13 null-bucket gap, failed-read-renders-as-error, the note-draft poll regression and
// the mastery scales. Assertions tied to panels the rebuild deliberately cut went with
// those panels. This file drives the STUDENT app; do not re-add /admin coverage here.

// regression (prod incident 2026-06-27): a pre-MCQ deck ({front,back}, NO `options`)
// rehydrated from the offline cache must NOT reach McqCard — its options.map() would
// white-screen the page. The orchestrator filters malformed cards, degrading to the
// graceful empty state instead of the error boundary.
const staleCtx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await staleCtx.addInitScript((u) => {
  if (navigator.serviceWorker) navigator.serviceWorker.register = () => Promise.resolve({ scope: "/" });
  try { indexedDB.deleteDatabase("eyebot"); } catch {}
  localStorage.setItem("eyebot_user_v1", JSON.stringify(u));
  localStorage.setItem("eyebot_checkin_date", new Date().toLocaleDateString("en-CA"));
  localStorage.setItem("eyebot_tour_seen", "true");
  localStorage.setItem("eyebot_rail_pinned", "1");
}, studentUser);
await staleCtx.addCookies([{ name: "eyebot_token", value: "pw-harness", domain: new URL(base).hostname, path: "/" }]);
await staleCtx.route("**/api/**", (r) => r.fulfill(JSON_OK({})));
await staleCtx.route("**/api/auth/me", (r) => r.fulfill(JSON_OK(studentUser)));
// old-shaped cards: front/back, no options/stem (what a pre-MCQ deploy returned).
await staleCtx.route("**/api/flashcards/generate**", (r) => r.fulfill(JSON_OK([
  { card_id: "stale1", front: "Normal IOP range?", back: "10-21 mmHg", topic_tag: "iop_nct" },
])));
const stp = await staleCtx.newPage();
await stp.emulateMedia({ reducedMotion: "reduce" });
const staleErrors = [];
stp.on("pageerror", (e) => staleErrors.push(String(e)));
await stp.goto(base + "/flashcards", { waitUntil: "domcontentloaded" });
await stp.waitForSelector('[data-testid="flash-start"]', { timeout: 15000 });
await stp.locator('[data-testid="flash-start"]').click({ force: true });
// The deck is filtered to nothing playable: the deck pick says so; the round and the
// error boundary never appear.
await stp.waitForSelector('[data-testid="flash-note"]', { timeout: 15000 });
await stp.waitForTimeout(600); // let any (mis)render settle
if ((await stp.locator('h2:has-text("Something went wrong")').count()) > 0) {
  console.error("FAIL: stale-shaped flashcard crashed the page (error boundary shown)"); process.exit(1);
}
if ((await stp.locator('[data-testid="flash-round"]').count()) > 0) {
  console.error("FAIL: malformed card reached the round instead of being filtered"); process.exit(1);
}
if (staleErrors.some((e) => /reading 'map'|reading "map"|\.map/.test(e))) {
  console.error("FAIL: stale-shaped flashcard threw a .map() error:", staleErrors.join(" | ")); process.exit(1);
}
console.log("PASS: flashcards — stale/old-shaped cards degrade gracefully (no white-screen)");

// ── RICOE v2 Foundation 1: semantic token contract ────────────────
await np.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
const rv2Tokens = await np.evaluate(() => {
  const cs = getComputedStyle(document.documentElement);
  return {
    "dur-base": cs.getPropertyValue("--dur-base").trim(),
    "ease-out": cs.getPropertyValue("--ease-out").trim(),
  };
});
for (const [name, val] of Object.entries(rv2Tokens)) {
  if (!val) { console.error(`FAIL: token --${name} is not defined`); process.exit(1); }
}
console.log("PASS: RICOE v2 semantic tokens resolve");

// ── RICOE v2 Foundation 1: animated Gemini-accent primitive ───────
const accent = await np.evaluate(() => {
  const el = document.createElement("div");
  el.className = "aurora-gemini-accent";
  document.body.appendChild(el);
  const cs = getComputedStyle(el);
  const out = { bg: cs.backgroundImage, size: cs.backgroundSize, anim: cs.animationName };
  el.remove();
  return out;
});
if (!/gradient/.test(accent.bg)) { console.error(`FAIL: gemini accent has no gradient (${accent.bg})`); process.exit(1); }
if (accent.anim !== "aurora-gemini-slide") { console.error(`FAIL: gemini accent not animated (${accent.anim})`); process.exit(1); }
console.log("PASS: animated Gemini accent primitive renders + animates");

// Emulate the media query rather than only poking the attribute. useReducedMotion (AURORA
// owns html[data-motion]) RE-DERIVES the attribute from `matchMedia` on mount and on every
// `change`, writing "" when the query does not match — so setting it by hand races the app's
// own controller, and a late apply() wipes it between the write and the read. That is a
// flake, not a rule: it failed once in CI on an unrelated commit while passing locally.
// Emulating makes the controller AGREE with the test, so whichever runs last says "reduce".
// The sibling mascot assertion above has always done it this way, which is why it never flaked.
await np.emulateMedia({ reducedMotion: "reduce" });
await np.evaluate(() => document.documentElement.setAttribute("data-motion", "reduce"));
// Read only once the attribute has SETTLED on "reduce" — this is the state under test, so
// asserting it separately keeps a controller race reporting as itself and not as a dead rule.
await np.waitForFunction(
  () => document.documentElement.getAttribute("data-motion") === "reduce",
  null, { timeout: 4000 },
).catch(async () => {
  const got = await np.evaluate(() => document.documentElement.getAttribute("data-motion"));
  console.error(`FAIL: html[data-motion] never settled on "reduce" (got "${got}")`); process.exit(1);
});
const frozen = await np.evaluate(() => {
  const el = document.createElement("div");
  el.className = "aurora-gemini-accent";
  document.body.appendChild(el);
  const name = getComputedStyle(el).animationName;
  el.remove();
  return name;
});
if (frozen !== "none") { console.error(`FAIL: gemini accent not frozen under reduced motion (${frozen})`); process.exit(1); }
console.log("PASS: Gemini accent freezes under reduced motion");
await np.evaluate(() => document.documentElement.removeAttribute("data-motion"));
await np.emulateMedia({ reducedMotion: "no-preference" });

await b.close();
