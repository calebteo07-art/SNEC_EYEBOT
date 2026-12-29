/* The Ctrl+K jump box is a real modal.
 *
 * It was a <div role="dialog">: Tab walked out of it into the page behind, closing it dropped
 * focus on the body, the highlight moved without a screen reader hearing it, and it opened
 * underneath an open sheet, where nobody could see it but Enter still left the page.
 *
 *   1. It opens with focus in its field, and Tab and Shift+Tab never reach the page behind.
 *   2. The arrows move the highlight, and the field names the highlighted option each time.
 *   3. Esc, Ctrl+K again and a press outside each close it, and focus goes back to the opener.
 *   4. It does not open while a sheet is open; once the sheet is closed it does.
 *   5. Enter goes to the highlighted place; a search with no match says so and Enter stays put.
 *
 * Run: node frontend/tests/palette_assert.mjs [base] */
import { chromium } from "playwright";
import { student, seededContext } from "./_mocks.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:3000";
let failed = 0;
const check = (cond, msg, got) => { if (cond) console.log("PASS:", msg); else { failed += 1; console.error(`FAIL: ${msg}${got === undefined ? "" : ` (${JSON.stringify(got)})`}`); } };

const BOX = "dialog.aurora-palette-backdrop";
const b = await chromium.launch();
const ctx = await seededContext(b, base, student, { width: 1280, height: 800 }, { reducedMotion: "reduce" });
const page = await ctx.newPage();
await page.goto(base + "/homepage", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForSelector(".hl", { timeout: 30_000 });
const opener = page.locator('[data-testid="hud-profile"]');
const shut = () => page.waitForSelector(BOX, { state: "detached", timeout: 5000 }).then(() => true, () => false);
const open = async () => { await opener.focus(); await page.keyboard.press("Control+k"); return page.waitForSelector(`${BOX}[open]`, { timeout: 5000 }).then(() => true, () => false); };
const onOpener = () => page.evaluate(() => document.activeElement?.getAttribute("data-testid"));
const focus = () => page.evaluate((s) => {
  const box = document.querySelector(s), at = document.activeElement;
  return { inside: !!box?.contains(at), page: !!at && at !== document.body && !box?.contains(at), field: at?.matches("input") ?? false };
}, BOX);
const said = () => page.evaluate((s) => {
  const field = document.querySelector(`${s} input`);
  const opt = document.getElementById(field.getAttribute("aria-activedescendant"));
  const lit = document.querySelector(`${s} [data-active="true"]`);
  return { role: opt?.getAttribute("role"), selected: opt?.getAttribute("aria-selected"), word: opt?.textContent, lit: lit?.textContent, others: document.querySelectorAll(`${s} [aria-selected="true"]`).length };
}, BOX);

/* 1 */
check(await open(), "Ctrl+K opens the box as a modal dialog");
check((await focus()).field, "focus starts in its field");
let out = 0;
for (const key of ["Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab"]) { await page.keyboard.press(key); if ((await focus()).page) out += 1; }
check(out === 0, "Tab and Shift+Tab never reach the page behind", out);

/* 2 */
await page.locator(`${BOX} input`).focus();
const words = [];
for (const key of [null, "ArrowDown", "ArrowDown", "ArrowUp"]) {
  if (key) await page.keyboard.press(key);
  const s = await said();
  words.push(s.word);
  check(s.role === "option" && s.selected === "true" && s.others === 1 && s.word === s.lit, `${key ?? "on opening"}: the field names the highlighted option`, s);
}
check(words[0] !== words[1] && words[1] !== words[2] && words[3] === words[1], "and it is a different option each time the highlight moves", words);

/* 3 */
await page.keyboard.press("Escape");
check(await shut() && await onOpener() === "hud-profile", "Esc closes it and focus goes back to the opener", await onOpener());
await open();
await page.keyboard.press("Control+k");
check(await shut() && await onOpener() === "hud-profile", "Ctrl+K closes it too, and focus goes back", await onOpener());
await open();
await page.mouse.click(20, 780);
check(await shut(), "a press outside the box closes it");

/* 4 */
await opener.click();
await page.waitForSelector("dialog.ct-sheet[open]", { timeout: 5000 });
await page.keyboard.press("Control+k");
await page.waitForTimeout(400);
check(await page.locator(BOX).count() === 0, "it does not open under an open sheet");
await page.keyboard.press("Escape");
await page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 5000 });
check(await open(), "once the sheet is closed it opens again");

/* 5 */
await page.keyboard.type("zzz");
check(await page.getByText("No matches").isVisible(), "a search with no match says so");
await page.keyboard.press("Enter");
await page.waitForTimeout(300);
check(new URL(page.url()).pathname === "/homepage" && await page.locator(`${BOX}[open]`).count() === 1, "and Enter goes nowhere");
await page.locator(`${BOX} input`).fill("tut");
await page.keyboard.press("Enter");
check(await page.waitForURL("**/chat", { timeout: 15_000 }).then(() => true, () => false) && await shut(), "Enter goes to the highlighted place and the box is gone");

await b.close();
if (failed) { console.error(`\n${failed} jump-box check(s) failed`); process.exit(1); }
console.log("\npalette_assert: all passed");
