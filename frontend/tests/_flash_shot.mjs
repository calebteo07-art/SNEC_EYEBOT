/* Screenshots of the built Flashcards screen for a design pass (not a gate):
     cd frontend && node --experimental-strip-types tests/_flash_shot.mjs [views] [sizes] [long]
   Needs a served build (scripts/start-harness.sh serve) at FLASH_BASE. */
import { chromium } from "playwright";
import { seededContext, student } from "./_mocks.mjs";
import { installFlash, openRack, start, answer, next, play, deck } from "./_flash_fixtures.mjs";
const base = process.env.FLASH_BASE ?? "http://127.0.0.1:3147";
const OUT = process.env.FLASH_OUT ?? "../.tmp/flashcards/shots";
const SIZES = { laptop: [1440, 900, false], short: [1280, 720, false], narrow: [1024, 768, false], phone: [390, 844, true], small: [320, 568, true], side: [844, 390, true], side2: [667, 375, true], tablet: [820, 1180, true] };
const views = (process.argv[2] || "rack,round,verdict,results").split(",");
const sizes = (process.argv[3] || "laptop,phone").split(",");
const long = process.argv[4] === "long";
const b = await chromium.launch();
for (const size of sizes) {
  const [width, height, touch] = SIZES[size];
  const ctx = await seededContext(b, base, student, { width, height }, touch ? { hasTouch: true, isMobile: true } : {});
  await installFlash(ctx, { cards: deck(10, {}, { long }) });
  const page = await openRack(ctx, base);
  page.on("console", (m) => { if (m.type() === "error") console.log(`[${size}] console:`, m.text().slice(0, 200)); });
  page.on("pageerror", (e) => console.log(`[${size}] pageerror:`, e.message.slice(0, 200)));
  const shot = async (v) => {
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `${OUT}/real-${v}-${size}.png` });
    const o = await page.evaluate(() => ({ sx: document.documentElement.scrollWidth - innerWidth, sy: document.documentElement.scrollHeight - innerHeight }));
    if (o.sx > 0 || o.sy > 0) console.log(`[${size}] ${v} overflow`, o);
  };
  if (views.includes("rack")) await shot("rack");
  await start(page);
  await play(page, [true, true, false, true]);
  await answer(page, 0); await next(page);
  await page.waitForSelector('[data-testid="flash-round"][data-phase="ask"]');
  if (views.includes("round")) await shot("round");
  await answer(page, 0);
  if (views.includes("verdict")) await shot("verdict");
  if (views.includes("results")) {
    await next(page);
    await play(page, [true, true, false, true]);
    await page.waitForSelector('[data-testid="flash-results"]');
    // The achievement banner sits over the curtain call the first time: close it for the picture.
    for (let i = 0; i < 3; i++) {
      const go = page.getByRole("button", { name: /continue/i });
      if (!(await go.count())) break;
      await go.first().click({ force: true }); await page.waitForTimeout(500);
    }
    await shot("results");
  }
  await ctx.close();
}
await b.close();
console.log("real shots done");
