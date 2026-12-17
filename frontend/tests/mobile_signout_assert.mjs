/* Sign-out must be reachable on every route on a phone.

   `.aurora-rail-foot { display: none }` at <=860px once hid the profile AND the sign-out, so a
   trainee on /cases, /leaderboard or /admin had NO way to end their session. On a shared
   institutional device that is a real problem, not a cosmetic one.

   Every student route is in the game shell now: the sign-out is the HUD profile's account
   sheet (section 1). The Studio, the Atlas Rail's last route, left the shell for (auth)/studio
   on 2026-12-17; its way out is the Back key to Home (section 4), except on the first-login
   gate, where Save is the only exit by design (studio_assert.mjs holds that).

   Run: node frontend/tests/mobile_signout_assert.mjs [base] */
import { chromium } from "playwright";
import { student, admin, seededContext } from "./_mocks.mjs";
import { VIEWPORTS } from "./_viewports.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:3100";
const ok = (m) => console.log("PASS:", m);
const die = (m) => { console.error("FAIL:", m); process.exit(1); };
const b = await chromium.launch();
const GAME_SHELL = [["/homepage", "Home"], ["/chat", "Tutor"], ["/flashcards", "Flashcards"], ["/cases", "Patients"], ["/leaderboard", "League"]];

const openSheet = async (p) => {
  await p.waitForSelector('[data-testid="hud-profile"]', { timeout: 15000 });
  await p.waitForTimeout(800);
  await p.click('[data-testid="hud-profile"]');
  await p.waitForSelector('[data-testid="menu-logout"]', { timeout: 6000 });
  await p.waitForTimeout(500); // the sheet's rise
};
const logoutRect = (p) => p.evaluate(() => {
  const so = document.querySelector('[data-testid="menu-logout"]');
  const ob = so.getBoundingClientRect();
  const mid = document.elementFromPoint(ob.left + ob.width / 2, ob.top + ob.height / 2);
  return { w: ob.width, h: ob.height, hittable: !!(mid && (mid === so || so.contains(mid))) };
});

/* 1. The game shell (Home, the Tutor, Flashcards, Patients, the League): the profile is in the HUD at every phone size, it
      opens the account sheet, Log out is a real 44px target that can be hit, and it signs out. */
for (const [route] of GAME_SHELL) {
  for (const v of VIEWPORTS) {
    const ctx = await seededContext(b, base, student, { width: v.width, height: v.height }, { hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    await p.goto(base + route, { waitUntil: "domcontentloaded" });
    await p.waitForSelector('[data-testid="hud-profile"]', { timeout: 15000 }).catch(() => {});
    const r = await p.evaluate(() => {
      const btn = document.querySelector('[data-testid="hud-profile"]');
      if (!btn) return null;
      const bb = btn.getBoundingClientRect();
      return { w: Math.round(bb.width), h: Math.round(bb.height), onScreen: bb.top >= 0 && bb.left >= 0 && bb.right <= innerWidth + 1 };
    });
    if (!r) die(`${v.tag} ${route}: no HUD profile — no sign-out reachable on a phone`);
    if (r.w < 44 || r.h < 44 || !r.onScreen) die(`${v.tag} ${route}: the HUD profile is ${r.w}x${r.h}, on screen: ${r.onScreen}`);
    ok(`${v.tag} ${route}: the HUD profile is a real target (${r.w}x${r.h})`);
    await ctx.close();
  }
}
for (const [route, name] of GAME_SHELL) {
  const ctx = await seededContext(b, base, student, { width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.goto(base + route, { waitUntil: "domcontentloaded" });
  await p.waitForSelector('[data-testid="hud-profile"]', { timeout: 15000 });
  await p.waitForTimeout(800);
  await p.click('[data-testid="hud-profile"]');
  await p.waitForSelector('[data-testid="menu-logout"]', { timeout: 6000 });
  await p.waitForTimeout(500); // the sheet's rise
  const out = await p.evaluate(() => {
    const so = document.querySelector('[data-testid="menu-logout"]');
    const ob = so.getBoundingClientRect();
    const mid = document.elementFromPoint(ob.left + ob.width / 2, ob.top + ob.height / 2);
    return { w: ob.width, h: ob.height, hittable: !!(mid && (mid === so || so.contains(mid))),
      snec: !!document.querySelector('[data-testid="account-menu"] img[alt*="Singapore National Eye Centre"]') };
  });
  if (!out.hittable) die(`${name}: Log out is not hit-testable in the account sheet`);
  if (out.h < 44) die(`${name}: Log out is ${out.w}x${out.h} — under the 44px touch minimum`);
  if (!out.snec) die(`${name}: the account sheet lost the SNEC lockup`);
  await p.click('[data-testid="menu-logout"]');
  await p.waitForTimeout(900);
  if (!(await p.evaluate(() => !localStorage.getItem("eyebot_user_v1")))) die(`${name}: Log out did not clear the session`);
  ok(`${name}: the profile opens the account sheet, Log out (${out.w.toFixed(0)}x${out.h.toFixed(0)}) is hittable and clears the session, the SNEC lockup is there`);
  await ctx.close();
}

/* 2. Trainers/admins reach sign-out on their extra destination too. */
{
  const ctx = await seededContext(b, base, admin, { width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.goto(base + "/admin", { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(1600);
  // /admin left the student shell, so there is no Atlas Rail here and no
  // .aurora-rail-account. The console carries its OWN sign-out — the point of this
  // assertion is that the control exists and is reachable, not which shell drew it.
  const r = await p.evaluate(() => {
    const btn = document.querySelector(".aurora-rail-account, [data-testid=sr-signout]");
    if (!btn) return { missing: true };
    const b = btn.getBoundingClientRect();
    return { w: b.width, h: b.height };
  });
  if (r.missing || r.w < 44 || r.h < 44) die(`admin /admin: sign-out control ${r.missing ? "absent" : `${r.w}x${r.h}`}`);
  ok(`admin /admin: sign-out control ${r.w}x${r.h}`);
  await ctx.close();
}

/* 3. Both roles, upright and on a desktop: Esc closes the sheet without signing out, and Log
      out is a real target that ends the session. */
for (const who of [{ u: student, n: "student" }, { u: admin, n: "admin" }]) {
  for (const v of [{ tag: "portrait", width: 390, height: 844, touch: true }, { tag: "desktop", width: 1440, height: 900, touch: false }]) {
    const tag = `${who.n} ${v.tag}`;
    const ctx = await seededContext(b, base, who.u, { width: v.width, height: v.height }, v.touch ? { hasTouch: true, isMobile: true } : {});
    const p = await ctx.newPage();
    await p.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
    await openSheet(p);
    await p.keyboard.press("Escape");
    await p.waitForTimeout(600);
    if (await p.locator('[data-testid="menu-logout"]').isVisible()) die(`${tag}: Esc did not close the account sheet`);
    if (!(await p.evaluate(() => !!localStorage.getItem("eyebot_user_v1")))) die(`${tag}: Esc signed out`);
    await p.click('[data-testid="hud-profile"]');
    await p.waitForSelector('[data-testid="menu-logout"]', { timeout: 6000 });
    await p.waitForTimeout(500);
    const out = await logoutRect(p);
    if (!out.hittable) die(`${tag}: Log out is not hit-testable in the account sheet`);
    if (out.h < 44) die(`${tag}: Log out is ${out.w}x${out.h} — under the 44px touch minimum`);
    await p.click('[data-testid="menu-logout"]');
    await p.waitForTimeout(900);
    if (!(await p.evaluate(() => !localStorage.getItem("eyebot_user_v1")))) die(`${tag}: Log out did not clear the session`);
    ok(`${tag}: Esc closes the sheet and keeps the session; Log out (${out.w.toFixed(0)}x${out.h.toFixed(0)}) is hittable and clears it`);
    await ctx.close();
  }
}

/* 4. The Studio is outside the shell, so its way out is the Back key to Home, where the HUD
      profile is: a real target, on screen and on top, at every phone size. */
for (const v of VIEWPORTS) {
  const ctx = await seededContext(b, base, student, { width: v.width, height: v.height }, { hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.goto(base + "/studio", { waitUntil: "domcontentloaded" });
  await p.waitForSelector(".ps-back", { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(800);
  const r = await p.evaluate(() => {
    const a = document.querySelector(".ps-back");
    if (!a) return null;
    const bb = a.getBoundingClientRect();
    const hit = document.elementFromPoint(bb.left + bb.width / 2, bb.top + bb.height / 2);
    return { w: bb.width, h: bb.height, x: bb.x, top: bb.top, right: bb.right, bottom: bb.bottom,
      vw: innerWidth, vh: innerHeight, href: new URL(a.href, location.href).pathname,
      covered: !(hit && (hit === a || a.contains(hit))) };
  });
  if (!r) die(`${v.tag} /studio: no Back key — no way out of the Studio on a phone`);
  if (r.href !== "/homepage") die(`${v.tag} /studio: the Back key goes to ${r.href}, not Home`);
  if (r.w < 44 || r.h < 44) die(`${v.tag} /studio: the Back key is ${r.w}x${r.h} — under the 44px touch minimum`);
  if (r.x < -1 || r.top < -1 || r.right > r.vw + 1 || r.bottom > r.vh + 1) die(`${v.tag} /studio: the Back key is clipped (${r.x},${r.top} → ${r.right},${r.bottom})`);
  if (r.covered) die(`${v.tag} /studio: the Back key is covered by another element`);
  if ((await p.getByRole("link", { name: "Back", exact: true }).count()) !== 1) die(`${v.tag} /studio: the Back key has no accessible name "Back"`);
  ok(`${v.tag} /studio: the Back key to Home is a real target (${r.w.toFixed(0)}x${r.h.toFixed(0)}), on screen and on top`);
  await ctx.close();
}

console.log("ALL MOBILE-SIGNOUT ASSERTIONS PASSED");
await b.close();
