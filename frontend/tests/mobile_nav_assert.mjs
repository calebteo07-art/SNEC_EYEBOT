/* The tab bar must fit every destination at every phone size, in both orientations, with
   real tap targets, and a phone must never get the desktop layout because of its width.

   Every student route is in the game shell now (the Studio, the Atlas Rail's last route, left
   for (auth)/studio on 2026-12-17), so the nav under test is the game's tab rail: a rail beside
   the screen on a fine pointer, a bar under the thumb on a phone held upright, a slim icon rail
   on a phone on its side (game.css). 861px was never a phone/desktop boundary: a 15 Pro Max on
   its side is 932px wide. `pointer: coarse` decides, so every phone context here is built with
   hasTouch; without it the phone silently gets desktop styling and this file proves nothing.
   home_mobile_assert.mjs holds Home's own fold around the bar; this holds the bar itself.

   Run: node frontend/tests/mobile_nav_assert.mjs [base] */
import { chromium } from "playwright";
import { student, admin, seededContext } from "./_mocks.mjs";
import { VIEWPORTS, DESKTOP } from "./_viewports.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:3100";
const ok = (m) => console.log("PASS:", m);
const die = (m) => { console.error("FAIL:", m); process.exit(1); };
const b = await chromium.launch();

/* Vision is the sixth: the simulators have a tab of their own on this branch. */
const STUDENT_TABS = ["Home", "Cards", "Patients", "Tutor", "League", "Vision"];
const NAV = '[data-testid="game-nav"]';

const probe = () => {
  const nav = document.querySelector('[data-testid="game-nav"]');
  if (!nav) return { missing: true };
  const nb = nav.getBoundingClientRect();
  const pb = nav.querySelector(".gm-nav__plate").getBoundingClientRect();
  const shell = document.querySelector(".gm");
  return {
    visible: getComputedStyle(nav).display !== "none" && nb.width > 0 && nb.height > 0,
    nav: { x: nb.x, y: nb.y, w: nb.width, h: nb.height, right: nb.right, bottom: nb.bottom },
    plateTop: pb.top,
    reserve: shell ? parseFloat(getComputedStyle(shell).paddingBottom) : -1,
    tabs: [...nav.querySelectorAll("a")].map((a) => {
      const r = a.getBoundingClientRect();
      return { href: a.getAttribute("href"), x: r.x, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height };
    }),
    vw: innerWidth,
    vh: innerHeight,
  };
};

/* What the nav is at this size: a bar pinned across the bottom, or a rail down the left. */
const shape = (r) =>
  Math.abs(r.nav.bottom - r.vh) <= 1 && r.nav.x <= 1 && Math.abs(r.nav.w - r.vw) <= 2 && r.nav.h < 120 ? "bar"
  : r.nav.x <= 1 && r.nav.y <= 1 && Math.abs(r.nav.h - r.vh) <= 2 && r.nav.w < r.vw / 2 ? "rail"
  : "other";

async function open(who, w, h, touch) {
  const ctx = await seededContext(b, base, who, { width: w, height: h }, touch ? { hasTouch: true, isMobile: true } : {});
  const p = await ctx.newPage();
  await p.goto(base + "/homepage", { waitUntil: "domcontentloaded" });
  await p.waitForSelector(`${NAV} a`, { state: "attached", timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(800); // the shell's entrance
  return { ctx, p };
}

/* Every name a tab must answer to: the accessible name, not the text, since a phone on its
   side shows the icon first and the label is the only name the link has. */
async function names(p, expected, tag) {
  for (const n of expected) {
    const c = await p.locator(NAV).getByRole("link", { name: n, exact: true }).count();
    if (c !== 1) die(`${tag}: the tab "${n}" is not one link with that accessible name (found ${c})`);
  }
}

for (const who of [{ u: student, n: "student", tabs: STUDENT_TABS }, { u: admin, n: "admin", tabs: [...STUDENT_TABS, "Admin"] }]) {
  for (const v of VIEWPORTS) {
    const tag = `${who.n} ${v.tag}`;
    const { ctx, p } = await open(who.u, v.width, v.height, true);
    const r = await p.evaluate(probe);
    if (r.missing) die(`${tag}: no game tab rail at all — the phone has zero navigation`);
    if (!r.visible) die(`${tag}: the tab rail is not visible — the phone has zero navigation`);
    const upright = v.height > v.width;
    const got = shape(r);
    if (got !== (upright ? "bar" : "rail")) die(`${tag}: got the ${got}, expected the ${upright ? "bar across the bottom" : "slim rail down the left"} — nav ${JSON.stringify(r.nav)}`);
    // Upright, the shell reserves the bar's height so the last of every screen never hides behind it.
    if (upright && r.reserve + 0.5 < r.vh - r.plateTop) die(`${tag}: reserve ${r.reserve}px < the bar's ${(r.vh - r.plateTop).toFixed(0)}px — content hides behind the bar`);
    // On its side, the rail must not eat the screen.
    if (!upright && r.nav.w > 110) die(`${tag}: the side rail is ${r.nav.w}px wide on a ${r.vw}px screen`);
    if (r.tabs.length !== who.tabs.length) die(`${tag}: ${r.tabs.length} tabs, expected ${who.tabs.length}`);
    for (const t of r.tabs) {
      if (t.x < -1 || t.right > r.vw + 1 || t.top < -1 || t.bottom > r.vh + 1) die(`${tag}: the ${t.href} tab is clipped (${t.x},${t.top} → ${t.right},${t.bottom} in ${r.vw}x${r.vh})`);
      if (t.w < 44 || t.h < 44) die(`${tag}: the ${t.href} tab is ${t.w}x${t.h}, under the 44px touch minimum`);
    }
    await names(p, who.tabs, tag);
    ok(`${tag}: the ${got} (${r.nav.w.toFixed(0)}x${r.nav.h.toFixed(0)}${upright ? `, reserve ${r.reserve}px` : ""}), ${r.tabs.length} tabs on screen, min ${Math.min(...r.tabs.map((t) => t.w)).toFixed(0)}x${Math.min(...r.tabs.map((t) => t.h)).toFixed(0)}, every one named`);
    await ctx.close();
  }
}

/* A desktop gets the rail beside the screen, on screen with no hover needed, every label shown. */
{
  const { ctx, p } = await open(student, DESKTOP.width, DESKTOP.height, false);
  const r = await p.evaluate(probe);
  if (r.missing || !r.visible) die("desktop: no game tab rail");
  if (shape(r) !== "rail") die(`desktop: got the ${shape(r)}, expected the rail — nav ${JSON.stringify(r.nav)}`);
  for (const t of r.tabs) if (t.x < 0 || t.top < 0 || t.bottom > r.vh + 1) die(`desktop: the ${t.href} tab is off screen without a hover (${t.x},${t.top})`);
  const labels = await p.evaluate(() => [...document.querySelectorAll('[data-testid="game-nav"] .gm-tab__label')]
    .map((s) => (getComputedStyle(s).display === "none" ? "" : s.textContent.trim())));
  if (labels.join("/") !== STUDENT_TABS.join("/")) die(`desktop: the rail shows "${labels.join("/")}", expected "${STUDENT_TABS.join("/")}"`);
  await names(p, STUDENT_TABS, "desktop");
  ok(`desktop ${DESKTOP.width}x${DESKTOP.height}: the rail at x=${r.nav.x}, on screen with no hover, labels ${labels.join("/")}`);
  await ctx.close();
}

/* The tier truth table: the rows the matrix above cannot express, because it varies SIZE while
   the point is that POINTER and orientation decide.
   Row 1: a narrow DESKTOP window (fine pointer, <=700px) gets the bar, the width arm of the tier.
   Row 2: a touch tablet held upright gets the bar under the thumb, however wide it is.
   Row 3: a touch tablet on its side is tall enough for the full rail, not the slim one. */
for (const c of [
  { tag: "narrow desktop window", w: 560, h: 900, touch: false, want: "bar" },
  { tag: "touch tablet upright", w: 820, h: 1180, touch: true, want: "bar" },
  { tag: "touch tablet on its side", w: 1180, h: 820, touch: true, want: "rail" },
  { tag: "desktop", w: 1440, h: 900, touch: false, want: "rail" },
]) {
  const { ctx, p } = await open(student, c.w, c.h, c.touch);
  const r = await p.evaluate(probe);
  if (r.missing) die(`${c.tag}: no game tab rail`);
  const got = shape(r);
  if (got !== c.want) die(`${c.tag} ${c.w}x${c.h} (pointer:${c.touch ? "coarse" : "fine"}): got the ${got}, expected the ${c.want} — nav ${JSON.stringify(r.nav)}`);
  if (c.want === "rail" && c.h > 520 && r.nav.w <= 90) die(`${c.tag}: got the slim sideways-phone rail (${r.nav.w}px) on a ${c.h}px-tall screen`);
  ok(`${c.tag} ${c.w}x${c.h} pointer:${c.touch ? "coarse" : "fine"} -> the ${got} (${r.nav.w.toFixed(0)}x${r.nav.h.toFixed(0)})`);
  await ctx.close();
}

console.log("ALL MOBILE-NAV ASSERTIONS PASSED");
await b.close();
