/* Eyecon Studio harness ("Player Select", docs/design-locks.md, Eyecon Studio). The screen is a
   character-select: pick one of the 83 preset looks, see it big, press the gold key. This drives it
   as a student would, on the first login (/studio?welcome=1, nothing saved yet) and when editing
   (/studio, wearing the lab coat), and holds the lock's acceptance criteria 1, 2, 3, 6, 8, 9, 10:
     groups      each tab holds exactly its tiles (19 + 23 + 15 + 26 = 83) and one Random slot
     first login the banner reads "Your Eyecon"; the gold key is an empty slot until a tap
     a pick      banner, aria-checked, slot name, Iris's line, stage alt and the gold key all follow
     swap line   "Bye, <look>! One look at a time." once, and never on a first login's first pick
     dice        lands on a real tile that is neither the pick nor the worn look; focus stays put
     save        PUT { portrait }, then /checkin (first login) or /homepage (editing)
     failed save one alert, the same node across a tab switch; the key reads "Try again"
     focus       after every key action focus is on a control, never on <body>
     editing     opens on Outfits, Lab coat worn, the WEARING plate when something else is tried on
     viewports   nothing past the right edge, the gold key in view, no control label wraps, each
                 tab's count inside its tab, the heading clear of the 83 LOOKS readout
     the bubble  its white is exactly the burst's shape, and every line Iris has fits inside it
                 in two rows at most
     phones      a full row of slots above the bottom bar
     images      every <img> carries width and height (no layout shift)
     focus ring  a picked slot looks different when keyboard-focused
     less motion the tray holds still, and it and the name settle at the same size as with motion on
   Names and Iris's lines come from the model (studioModel.ts, studioLines.ts), so a reworded line
   changes the screen and the expectation together. /api is mocked (_mocks.mjs); nothing leaves
   the machine. Serve the standalone build first (scripts/start-harness.sh serve), then:
     node frontend/tests/studio_assert.mjs http://127.0.0.1:3000
   Reduced motion is on, so a roll lands at once and the run is deterministic; only the last
   check turns motion on, to compare the two. */
import { register } from "node:module";
import { chromium } from "playwright";
import { J, student, avatarConfig, seededContext } from "./_mocks.mjs";

// The model is TypeScript with extensionless imports; resolve them the way studio_model_logic does.
register("data:text/javascript," + encodeURIComponent(`
  export async function resolve(spec, ctx, next) {
    if ((spec.startsWith("./")||spec.startsWith("../")) && !/\\.(ts|tsx|js|mjs|cjs|json)$/.test(spec)) {
      try { return await next(spec + ".ts", ctx); } catch { return next(spec, ctx); }
    }
    return next(spec, ctx);
  }`), import.meta.url);
const M = await import("../src/components/studio/studioModel.ts");
const { NAMES, LINES, SAY } = await import("../src/components/studio/studioLines.ts");
const { PORTRAIT_TILES } = await import("../src/aurora/avatar/axes.generated.ts");

const BASE = process.argv[2] || "http://127.0.0.1:3000";
const log = (tag, m) => (tag === "PASS" ? console.log : console.error)(`${tag}: ${m}`);

/** One named check. `fn` returns true to pass, or a string saying what it saw. A throw (a missing
 *  node, a timeout) fails the check with its first line, so one broken check never hides the rest. */
async function check(name, fn) {
  try {
    const r = await fn();
    if (r === true) log("PASS", name);
    else { log("FAIL", r ? `${name} (${r})` : name); process.exitCode = 1; }
  } catch (e) {
    log("FAIL", `${name} (${String(e?.message ?? e).split("\n")[0]})`);
    process.exitCode = 1;
  }
}

const browser = await chromium.launch();

const LAB = "outfit/labcoat";
const pretty = (ref) => NAMES[ref];
const slot = (p, ref) => p.locator(`.ps-slot[data-ref="${ref}"]`);

/** A seeded student on the Studio. `edit` = a customized student wearing the lab coat; otherwise a
 *  first login. PUT /api/avatar succeeds unless `state.failPut` is set, and every body is recorded. */
async function open({ edit = false, viewport = { width: 1440, height: 900 }, touch = false, motion = "reduce" } = {}) {
  const ctx = await seededContext(browser, BASE, { ...student }, viewport,
    { reducedMotion: motion, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  const state = { failPut: false, puts: [] };
  await ctx.route("**/api/avatar", async (r) => {
    if (r.request().method() === "PUT") {
      state.puts.push(r.request().postDataJSON());
      return r.fulfill(state.failPut
        ? J({ detail: "Couldn't save" }, 500)
        : J({ config: { ...avatarConfig, ...state.puts.at(-1) } }));
    }
    return r.fulfill(J({
      config: edit ? { ...avatarConfig, portrait: LAB } : avatarConfig,
      axes: {}, portrait_status: "none", portrait_url: null, customized: edit,
    }));
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(`${BASE}${edit ? "/studio" : "/studio?welcome=1"}`, { waitUntil: "networkidle" });
  await page.waitForSelector("main.ps .ps-slot[data-ref]", { state: "attached" });
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, state };
}

const say = (p) => p.locator("#say").textContent();
/** Iris's line reaches #say after a 400 ms debounce; wait it out, then read the settled line. */
async function sayIs(p, want) {
  await p.waitForTimeout(450);
  await p.waitForFunction((t) => document.getElementById("say")?.textContent === t, want, { timeout: 3000 }).catch(() => {});
  return (await say(p)) === want ? true : `#say is "${await say(p)}", wanted "${want}"`;
}
const banner = (p) => p.locator(".ps-banner__text").textContent();
const goText = (p) => p.locator(".ps-go__text").textContent();
const openTab = async (p, key) => { await p.locator(`.ps-tab[data-tab="${key}"]`).click(); await p.waitForTimeout(120); };
/** Where focus is, as a short string; "body" is the failure. */
const focusAt = (p) => p.evaluate(() => {
  const a = document.activeElement;
  if (!a || a === document.body) return "body";
  const cls = String(a.className || "").split(/\s+/).filter(Boolean).map((c) => "." + c).join("");
  return `${a.tagName.toLowerCase()}${cls}${a.dataset?.ref ? `[${a.dataset.ref}]` : ""}`;
});
const notBody = async (p) => { const f = await focusAt(p); return f !== "body" ? true : "focus fell to <body>"; };
/** The one checked look across every group, or null. */
const checkedRef = (p) => p.evaluate(() => document.querySelector('.ps-slot[data-ref][aria-checked="true"]')?.dataset.ref ?? null);

// ── 1. Groups: each tab holds exactly its tiles, and one Random slot ───────────────────────
{
  const { ctx, page } = await open();
  const want = [["outfits", 19, "Random outfit"], ["hats", 23, "Random hat"], ["extras", 15, "Random extra"], ["faces", 26, "Random face"]];
  const lib = Object.entries(PORTRAIT_TILES).flatMap(([c, ids]) => ids.map((id) => `${c}/${id}`)).sort();

  for (const [key, n, rand] of want) {
    await check(`groups — ${key} holds exactly ${n} tiles`, async () => {
      const got = await page.locator(`.ps-panel[data-group="${key}"] .ps-slot[data-ref]`).count();
      return got === n ? true : `${got} tiles`;
    });
    await check(`groups — ${key} has one Random slot named "${rand}"`, async () => {
      const r = page.locator(`.ps-panel[data-group="${key}"] .ps-slot--rand`);
      const count = await r.count();
      const name = count ? await r.getAttribute("aria-label") : null;
      return count === 1 && name === rand ? true : `${count} slot(s), named "${name}"`;
    });
  }
  await check("groups — the model's Random names match the screen", async () => {
    const names = M.GROUPS.map(M.randomLabel);
    return JSON.stringify(names) === JSON.stringify(want.map((w) => w[2])) ? true : JSON.stringify(names);
  });
  await check("groups — the four panels are the 83 tiles of PORTRAIT_TILES, each once", async () => {
    const refs = (await page.locator(".ps-slot[data-ref]").evaluateAll((els) => els.map((e) => e.dataset.ref))).sort();
    return refs.length === 83 && JSON.stringify(refs) === JSON.stringify(lib) ? true : `${refs.length} slots on screen`;
  });
  await check("groups — four tabs, one selected, one panel showing", async () => {
    const tabs = await page.locator(".ps-tab[role=tab]").count();
    const sel = await page.locator('.ps-tab[aria-selected="true"]').count();
    const shown = await page.locator(".ps-panel:not([hidden])").count();
    return tabs === 4 && sel === 1 && shown === 1 ? true : `tabs=${tabs} selected=${sel} panels=${shown}`;
  });
  await ctx.close();
}

// ── 2–4. First login: before a tap, a pick, and the swap line ──────────────────────────────
{
  const { ctx, page, state } = await open();
  const go = page.locator(".ps-go");

  await check("first login — the banner reads \"Your Eyecon\"", async () => {
    const b = await banner(page);
    return b === "Your Eyecon" ? true : `"${b}"`;
  });
  await check("first login — the gold key is aria-disabled and focusable", async () => {
    const dis = await go.getAttribute("aria-disabled");
    await go.focus();
    const f = await focusAt(page);
    return dis === "true" && f.startsWith("button.") && f.includes("ps-go") ? true : `aria-disabled=${dis} focus=${f}`;
  });
  // Playwright treats aria-disabled as disabled and won't click it; a student can, and should
  // get the hint, so this is a real click with the actionability wait skipped.
  await go.click({ force: true });
  await check("first login — pressing the empty key asks for a tap, in Iris's line and on the key", async () => {
    const said = await sayIs(page, SAY.NEED_PICK);
    const label = (await goText(page)).trim();
    return said === true && label === "Pick a look first" ? true : `${said === true ? "" : said + "; "}key reads "${label}"`;
  });
  await check("first login — no PUT is sent for an empty key", async () => (state.puts.length === 0 ? true : `${state.puts.length} PUT(s)`));
  await check("focus — after the empty key, focus is on a control", () => notBody(page));

  // A pick: Dino onesie.
  const dino = "outfit/dinoOnesie";
  await slot(page, dino).click();
  await check("a pick — the banner names the look", async () => {
    const b = await banner(page);
    return b === pretty(dino) ? true : `"${b}"`;
  });
  await check("a pick — the slot is aria-checked and named \"…, trying on\"", async () => {
    const checked = await slot(page, dino).getAttribute("aria-checked");
    const name = await slot(page, dino).getAttribute("aria-label");
    return checked === "true" && name === `${pretty(dino)}, trying on` ? true : `checked=${checked} name="${name}"`;
  });
  await check("a pick — only that slot is checked", async () => ((await checkedRef(page)) === dino ? true : String(await checkedRef(page))));
  await check("a pick — Iris says the look's own line", () => sayIs(page, LINES[dino]));
  await check("a pick — the gold key is armed", async () => {
    const dis = await go.getAttribute("aria-disabled");
    return dis === null ? true : `aria-disabled=${dis}`;
  });
  await check("a pick — the stage picture is described \"Your Eyecon: Dino onesie\"", async () => {
    const alt = await page.locator(".ps-hero__img").getAttribute("alt");
    return alt === "Your Eyecon: Dino onesie" ? true : `alt="${alt}"`;
  });
  await check("a pick — the gold key stops asking for a pick", async () => {
    const t = (await goText(page)).trim();
    return t === "That's the one" ? true : `key reads "${t}"`;
  });

  // The swap line: the first pick in another group says goodbye to the look on the stage, once.
  const crown = "topper/crown", cone = "topper/trafficCone";
  await openTab(page, "hats");
  await slot(page, crown).click();
  await check("swap line — outfit, then a hat: \"Bye, <outfit>! One look at a time.\"", () =>
    sayIs(page, SAY.SWAP.replace("{old}", pretty(dino).toLowerCase())));
  await slot(page, cone).click();
  await check("swap line — another hat gets that hat's own line, not the swap", () => sayIs(page, LINES[cone]));
  await check("swap line — the crown's slot lost its \"trying on\" and the cone's gained it", async () => {
    const a = await slot(page, crown).getAttribute("aria-label");
    const b = await slot(page, cone).getAttribute("aria-label");
    return a === pretty(crown) && b === `${pretty(cone)}, trying on` ? true : `crown="${a}" cone="${b}"`;
  });
  await ctx.close();
}
{
  // A first login's very first pick never says goodbye, even in a group other than the starter's.
  const { ctx, page } = await open();
  await openTab(page, "hats");
  await slot(page, "topper/crown").click();
  await check("swap line — a first login's very first pick never says it", () => sayIs(page, LINES["topper/crown"]));
  await ctx.close();
}

// ── 5. The dice and Random ─────────────────────────────────────────────────────────────────
{
  const { ctx, page } = await open({ edit: true });
  let prev = null;
  const lands = [];
  for (let i = 0; i < 6; i++) {
    await page.locator(".ps-dice").click();
    await page.waitForTimeout(150);
    lands.push({ ref: await checkedRef(page), prev, focus: await focusAt(page) });
    prev = lands.at(-1).ref;
  }
  await check("dice — every roll lands on a real tile", async () => {
    const bad = lands.filter((l) => !M.ALL_LOOKS.includes(l.ref));
    return bad.length === 0 ? true : `landed on ${JSON.stringify(bad.map((b) => b.ref))}`;
  });
  await check("dice — a roll is never the worn look and never the look it replaces", async () => {
    const bad = lands.filter((l) => l.ref === LAB || l.ref === l.prev);
    return bad.length === 0 ? true : `repeated ${JSON.stringify(bad.map((b) => b.ref))}`;
  });
  await check("dice — focus stays on the dice", async () => {
    const bad = lands.filter((l) => !l.focus.includes("ps-dice"));
    return bad.length === 0 ? true : `focus went to ${bad[0].focus}`;
  });
  await check("focus — after the dice, focus is on a control", () => notBody(page));
  await check("dice — Iris announces the surprise", async () => {
    await page.waitForTimeout(450);
    const s = await say(page);
    return /^Surprise! Trying on /.test(s) ? true : `#say is "${s}"`;
  });

  for (const g of M.GROUPS) {
    await openTab(page, g.key);
    const before = await checkedRef(page);
    await page.locator(`.ps-panel[data-group="${g.key}"] .ps-slot--rand`).click();
    await page.waitForTimeout(150);
    const ref = await checkedRef(page);
    const focus = await focusAt(page);
    await check(`random — "${M.randomLabel(g)}" lands within ${g.label}, on a new look, and focus follows`, async () => {
      if (!g.refs.includes(ref)) return `landed on ${ref}`;
      if (ref === before || ref === LAB) return `repeated ${ref}`;
      return focus.includes(`[${ref}]`) ? true : `focus is ${focus}`;
    });
  }
  await ctx.close();
}

// ── 6. Save routes: first login to /checkin, editing to /homepage ──────────────────────────
for (const [edit, dest] of [[false, "/checkin"], [true, "/homepage"]]) {
  const { ctx, page, state } = await open({ edit });
  const ref = "topper/crown";
  await openTab(page, "hats");
  await slot(page, ref).click();
  await page.locator(".ps-go").click();
  await page.waitForTimeout(150);
  await check(`focus — ${edit ? "editing" : "first login"}: after save, focus is on a control`, () => notBody(page));
  await check(`save — ${edit ? "editing" : "first login"}: the gold key posts { portrait: "${ref}" }`, async () => {
    const put = state.puts[0];
    return state.puts.length === 1 && put?.portrait === ref ? true : `${state.puts.length} PUT(s): ${JSON.stringify(put)}`;
  });
  await check(`save — ${edit ? "editing" : "first login"}: routes to ${dest}`, async () => {
    await page.waitForURL((u) => u.pathname === dest, { timeout: 5000 }).catch(() => {});
    return new URL(page.url()).pathname === dest ? true : `at ${new URL(page.url()).pathname}`;
  });
  await ctx.close();
}

// ── 7. A failed save: one alert, the same node across a tab switch; the key reads "Try again" ─
{
  const { ctx, page, state } = await open();
  state.failPut = true;
  await slot(page, "outfit/astronaut").click();
  await page.locator(".ps-go").click();
  await page.waitForSelector("main.ps [role=alert]", { timeout: 5000 });
  await page.waitForTimeout(200);
  await check("failed save — exactly one role=alert appears", async () => {
    const n = await page.locator("main.ps [role=alert]").count();
    return n === 1 ? true : `${n} alerts`;
  });
  await check("failed save — the gold key reads \"Try again\"", async () => {
    const t = (await goText(page)).trim();
    return t === "Try again" ? true : `key reads "${t}"`;
  });
  await check("failed save — Iris says it didn't save", () => sayIs(page, SAY.ERROR));
  await check("focus — after a failed save, focus is on a control", () => notBody(page));
  await check("failed save — the alert is the same node after a tab switch", async () => {
    const node = await page.evaluateHandle(() => document.querySelector("main.ps [role=alert]"));
    await openTab(page, "hats");
    const same = await page.evaluate((n) => n === document.querySelector("main.ps [role=alert]"), node);
    const count = await page.locator("main.ps [role=alert]").count();
    return same && count === 1 ? true : `same=${same} count=${count}`;
  });
  await check("failed save — nothing was lost: the pick is still checked", async () =>
    ((await checkedRef(page)) === "outfit/astronaut" ? true : String(await checkedRef(page))));
  state.failPut = false;
  await page.locator(".ps-go").click();
  await check("failed save — trying again saves and goes on to /checkin", async () => {
    await page.waitForURL((u) => u.pathname === "/checkin", { timeout: 5000 }).catch(() => {});
    return new URL(page.url()).pathname === "/checkin" && state.puts.length === 2 ? true : `at ${new URL(page.url()).pathname}, ${state.puts.length} PUT(s)`;
  });
  await ctx.close();
}

// ── 9. Editing: it opens on what you wear ──────────────────────────────────────────────────
{
  const { ctx, page } = await open({ edit: true });
  await check("editing — opens on Outfits", async () => {
    const t = await page.locator('.ps-tab[aria-selected="true"]').getAttribute("data-tab");
    return t === "outfits" ? true : `tab ${t}`;
  });
  await check("editing — Lab coat is checked and its slot reads \"Lab coat, wearing now\"", async () => {
    const checked = await slot(page, LAB).getAttribute("aria-checked");
    const name = await slot(page, LAB).getAttribute("aria-label");
    return checked === "true" && name === "Lab coat, wearing now" ? true : `checked=${checked} name="${name}"`;
  });
  await check("editing — the banner names the worn look", async () => {
    const b = await banner(page);
    return b === pretty(LAB) ? true : `"${b}"`;
  });
  await check("editing — nothing to save: the gold key is aria-disabled", async () => {
    const d = await page.locator(".ps-go").getAttribute("aria-disabled");
    return d === "true" ? true : `aria-disabled=${d}`;
  });
  await check("editing — no WEARING plate while nothing else is on", async () => (await page.locator(".ps-wearing").isVisible() ? "plate visible" : true));
  await check("editing — the Back link goes to /homepage", async () => {
    const href = await page.locator(".ps-back").evaluate((a) => new URL(a.href, location.href).pathname);
    return href === "/homepage" ? true : `href ${href}`;
  });
  await openTab(page, "hats");
  await slot(page, "topper/crown").click();
  await page.waitForTimeout(150);
  await check("editing — picking a crown shows the WEARING plate, visible and not hidden", async () => {
    const hidden = await page.locator(".ps-wearing").getAttribute("hidden");
    const vis = await page.locator(".ps-wearing").isVisible();
    return hidden === null && vis ? true : `hidden=${hidden} visible=${vis}`;
  });
  await check("editing — the swap line names the lab coat", () => sayIs(page, SAY.SWAP.replace("{old}", "lab coat")));
  await check("editing — the Outfits tab still carries the worn look in its name", async () => {
    // The name is built from the tab's own text (no aria-label), so what is seen is what is said.
    const n = await page.getByRole("tab", { name: "Outfits 19 looks, wearing Lab coat", exact: true }).count();
    const label = await page.locator('.ps-tab[data-tab="outfits"]').getAttribute("aria-label");
    return n === 1 && label === null ? true : `matches=${n} aria-label=${label}`;
  });
  await check("editing — the gold key is armed for the crown", async () => {
    const d = await page.locator(".ps-go").getAttribute("aria-disabled");
    return d === null ? true : `aria-disabled=${d}`;
  });
  await ctx.close();
}

// ── 10–12. Viewports: nothing off-screen, the key in view, labels on one line, images sized ─
const SIZES = [
  [960, 700], [960, 760], [1024, 768], [1194, 834], [1280, 580], [1280, 900], [1366, 625], [1440, 900], [1920, 960], [1920, 1080],
  [820, 1180], [430, 932], [390, 664], [390, 844], [360, 640], [360, 800], [344, 882], [320, 640],
  [844, 390], [740, 360], [667, 375], [667, 320],
];
const PHONE_TOUCH = (w, h) => w <= 667 || h <= 520 || h > w;
/* Everything Iris can say: each look's line, the screen's own, and the swap with its longest name. */
const LONGEST = Object.values(NAMES).reduce((a, b) => (b.length > a.length ? b : a)).toLowerCase();
const ALL_LINES = [...new Set([...Object.values(LINES), ...Object.values(SAY)]
  .filter((l) => typeof l === "string").map((l) => l.replace("{old}", LONGEST)))];
// CI's Linux draws these letters about 2% wider than Windows, which once gave two lines a third row
// there and nowhere else. So a run on any other system tries both widths.
const SPACINGS = process.platform === "linux" ? [""] : ["", "0.02em"];
for (const edit of [false, true]) {
  for (const [w, h] of SIZES) {
    const tag = `${edit ? "editing" : "first login"} ${w}x${h}`;
    const { ctx, page } = await open({ edit, viewport: { width: w, height: h }, touch: PHONE_TOUCH(w, h) });
    await page.waitForTimeout(300);

    await check(`viewport ${tag} — no button, link or tab passes the right edge`, async () => {
      const bad = await page.evaluate(() => {
        const iw = document.documentElement.clientWidth;
        return [...document.querySelectorAll("button, a, [role=tab]")].flatMap((el) => {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) return [];
          return r.right > iw + 0.5 ? [`${el.className || el.tagName} right=${Math.round(r.right)} > ${iw}`] : [];
        });
      });
      return bad.length === 0 ? true : bad.slice(0, 3).join("; ");
    });
    await check(`viewport ${tag} — the gold key is fully in view at scroll 0`, async () => {
      const r = await page.evaluate(() => {
        const b = document.querySelector(".ps-go").getBoundingClientRect();
        return { l: b.left, t: b.top, r: b.right, b: b.bottom, iw: document.documentElement.clientWidth, ih: innerHeight, sy: scrollY };
      });
      const inside = r.sy === 0 && r.l >= -0.5 && r.t >= -0.5 && r.r <= r.iw + 0.5 && r.b <= r.ih + 0.5;
      return inside ? true : `key ${Math.round(r.l)},${Math.round(r.t)}-${Math.round(r.r)},${Math.round(r.b)} in ${r.iw}x${r.ih}, scrollY=${r.sy}`;
    });
    await check(`viewport ${tag} — no control label wraps`, async () => {
      const bad = await page.evaluate(() => {
        // A label is one line when its text boxes span less than 1.6 line-heights. Measured on the
        // text itself, so an icon beside the words never counts as a second line.
        const out = [];
        for (const el of document.querySelectorAll(".gm-key__label, .ps-tab__name")) {
          const box = el.getBoundingClientRect();
          if (!box.width || !box.height) continue;
          const cs = getComputedStyle(el);
          const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
          let top = Infinity, bottom = -Infinity;
          const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          for (let n = walk.nextNode(); n; n = walk.nextNode()) {
            if (!n.textContent.trim() || n.parentElement.closest(".gm-sr")) continue;
            const rg = document.createRange();
            rg.selectNodeContents(n);
            for (const q of rg.getClientRects()) { if (q.width) { top = Math.min(top, q.top); bottom = Math.max(bottom, q.bottom); } }
          }
          if (bottom > top && bottom - top >= lh * 1.6) out.push(`${el.className.split(" ")[0]} "${el.textContent.trim().slice(0, 18)}" ${Math.round(bottom - top)}px vs ${Math.round(lh)}px`);
        }
        return out;
      });
      return bad.length === 0 ? true : bad.slice(0, 3).join("; ");
    });

    if (edit) {
      await check(`viewport ${tag} — each tab's glyph, name and count fit inside the tab`, async () => {
        const bad = await page.evaluate(() => [...document.querySelectorAll(".ps-tab")].flatMap((t) => {
          const i = t.querySelector(".ps-tab__in"), f = t.querySelector(".ps-tab__face");
          const over = Math.max(i.scrollWidth - i.clientWidth, f.scrollWidth - f.clientWidth, f.scrollHeight - f.clientHeight);
          return over > 0 ? [`${t.querySelector(".ps-tab__name").textContent} is cut by ${over}px`] : [];
        }));
        return bad.length === 0 ? true : bad.join("; ");
      });
      await check(`viewport ${tag} — the heading stops clear of the 83 LOOKS readout`, async () => {
        const gap = await page.evaluate(() => {
          const r = document.createRange(); r.selectNodeContents(document.querySelector(".ps-head__title"));
          const a = r.getBoundingClientRect(), b = document.querySelector(".ps-readout")?.getBoundingClientRect();
          return !b?.width || b.top >= a.bottom ? 99 : Math.round(b.left - a.right);
        });
        return gap >= 8 ? true : `${gap}px between them`;
      });
      // The burst is drawn by an SVG and her line's white is a clipped box: they must be one shape.
      await check(`viewport ${tag} — the bubble's white is exactly the burst, never a box past its outline`, async () => {
        const r = await page.evaluate(() => {
          const line = document.querySelector(".ps-bubble__line"), edge = document.querySelector(".ps-bubble__edge");
          const inv = edge.getScreenCTM().inverse(), b = edge.getBoundingClientRect();
          const inBurst = (x, y) => edge.isPointInFill(new DOMPoint(x, y).matrixTransform(inv));
          const out = { in: 0, out: 0, bad: [] };
          for (let y = b.top + 1; y < b.bottom; y += 3) for (let x = b.left + 1; x < b.right; x += 3) {
            if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
            const here = inBurst(x, y);
            // Within 2px of the outline either answer is right: the ink stroke covers it.
            if ([[-2, 0], [2, 0], [0, -2], [0, 2]].some(([dx, dy]) => inBurst(x + dx, y + dy) !== here)) continue;
            out[here ? "in" : "out"] += 1;
            if ((document.elementFromPoint(x, y) === line) !== here) out.bad.push(`${Math.round(x)},${Math.round(y)} ${here ? "no paper" : "paper outside"}`);
          }
          return out;
        });
        if (r.in < 100 || r.out < 20) return `sampled too little: ${r.in} in, ${r.out} out`;
        return r.bad.length === 0 ? true : `${r.bad.length} of ${r.in + r.out} points: ${r.bad.slice(0, 3).join("; ")}`;
      });
      await check(`viewport ${tag} — all ${ALL_LINES.length} of Iris's lines stay inside the burst, in two rows at most`, async () => {
        const bad = await page.evaluate(([lines, spacings]) => {
          const line = document.querySelector(".ps-bubble__line"), edge = document.querySelector(".ps-bubble__edge");
          const was = line.firstChild.data, out = [];
          for (const s of spacings) for (const l of lines) {
            line.style.letterSpacing = s;
            line.firstChild.data = l;
            const inv = edge.getScreenCTM().inverse(), rg = document.createRange();
            rg.selectNodeContents(line);
            // Each row's letters: the line box less the leading above the capitals and below the feet.
            const cut = [...rg.getClientRects()].some((q) => [q.left, q.right].some((x) => [q.top + q.height * 0.22, q.bottom - q.height * 0.22]
              .some((y) => !edge.isPointInFill(new DOMPoint(x, y).matrixTransform(inv)))));
            const rows = new Set([...rg.getClientRects()].map((q) => Math.round(q.top))).size;
            if (cut || rows > 2) out.push(rows > 2 ? `${l} (${rows} rows)` : l);
          }
          line.firstChild.data = was;
          line.style.letterSpacing = "";
          return [...new Set(out)];
        }, [ALL_LINES, SPACINGS]);
        return bad.length === 0 ? true : `${bad.length} do not fit: ${bad.slice(0, 3).map((l) => `"${l}"`).join(", ")}`;
      });
    }
    if (!edit) {
      await check(`images ${tag} — every <img> in main.ps has width and height`, async () => {
        const bad = await page.evaluate(() => [...document.querySelectorAll("main.ps img")]
          .filter((i) => !i.getAttribute("width") || !i.getAttribute("height")).map((i) => i.getAttribute("src") || i.className));
        return bad.length === 0 ? true : `${bad.length} without: ${bad.slice(0, 2).join(", ")}`;
      });
    }
    if (!edit && (w === 390 || w === 360)) {
      await check(`phone ${tag} — a full row of slots sits above the bottom bar`, async () => {
        const r = await page.evaluate(() => {
          const bar = document.querySelector(".ps-bar").getBoundingClientRect().top;
          const slots = [...document.querySelectorAll(".ps-panel:not([hidden]) .ps-slot")]
            .map((el) => ({ el, b: el.getBoundingClientRect() })).filter((s) => s.b.width);
          const rows = new Map();
          for (const s of slots) { const k = Math.round(s.b.top / 3); (rows.get(k) ?? rows.set(k, []).get(k)).push(s); }
          const full = [...rows.values()].filter((row) => row.every((s) => {
            if (s.b.top < -0.5 || s.b.bottom > bar + 0.5) return false;
            // Seen, not clipped by the console's scroll box: the point at its centre is the slot.
            const hit = document.elementFromPoint(s.b.left + s.b.width / 2, s.b.top + s.b.height / 2);
            return !!hit && s.el.contains(hit);
          }));
          return { n: full.length, bar: Math.round(bar), rows: rows.size };
        });
        return r.n >= 1 ? true : `no full row above the bar at y=${r.bar} (${r.rows} rows)`;
      });
    }
    await ctx.close();
  }
}

// ── 8 (rest) and 13. The keyboard: the focus ring is a second mark on a picked slot ───────
{
  const { ctx, page } = await open();
  const ref = "outfit/dinoOnesie";
  const el = slot(page, ref);
  await el.scrollIntoViewIfNeeded();
  await el.click();
  await page.mouse.move(2, 2);
  await page.evaluate(() => document.activeElement?.blur());
  await page.waitForTimeout(300);
  const box = await el.boundingBox();
  const vp = page.viewportSize();
  const x = Math.max(0, box.x - 14), y = Math.max(0, box.y - 14);
  const clip = { x, y, width: Math.min(vp.width - x, box.width + 28), height: Math.min(vp.height - y, box.height + 28) };
  const picked = await page.screenshot({ clip, animations: "disabled" });

  // Reach it as a keyboard user would: onto the open tab, then Tab along to the picked slot.
  await page.locator('.ps-tab[aria-selected="true"]').focus();
  let at = "";
  for (let i = 0; i < 5 && !at.includes(`[${ref}]`); i++) { await page.keyboard.press("Tab"); at = await focusAt(page); }
  await page.waitForTimeout(350);
  const focused = await page.screenshot({ clip, animations: "disabled" });

  await check("focus ring — Tab reaches the picked slot (it is the group's one stop)", async () => (at.includes(`[${ref}]`) ? true : `focus is ${at}`));
  await check("focus ring — a picked slot looks different when keyboard-focused", async () =>
    (!picked.equals(focused) ? true : "the screenshots are byte-identical"));

  await ctx.close();
}

// ── Less motion: the same screen, holding still ───────────────────────────────────────────
/* The script measures the tray and the name right after it changes them. Under reduced motion the
   app gives every element a 0.01 ms transition, and a style mid-transition still measures as the old
   one: the tray was refitted to a stale size, over and over, and long names came out at 14px. */
const FITTED = [[844, 390], [740, 360], [667, 375], [568, 320], [1280, 593], [1440, 900]];
const LONG = [["faces", "lashes/butterfly"], ["outfits", "outfit/hawaiian"]];
for (const [w, h] of FITTED) {
  const viewport = { width: w, height: h }, touch = PHONE_TOUCH(w, h);
  const settled = {};
  for (const motion of ["reduce", "no-preference"]) {
    const { ctx, page } = await open({ edit: true, viewport, touch, motion });
    await page.waitForTimeout(600);
    const at = (settled[motion] = {}), moved = [];
    for (const { key } of M.GROUPS) {
      await openTab(page, key);
      await page.waitForTimeout(300);
      const seen = await page.evaluate((ms) => new Promise((done) => {
        const tray = document.querySelector(".ps-tray"), heights = [], from = performance.now();
        (function look() {
          const now = Math.round(tray.getBoundingClientRect().height);
          if (now !== heights.at(-1)) heights.push(now);
          if (performance.now() - from < ms) requestAnimationFrame(look); else done(heights);
        })();
      }), motion === "reduce" ? 1000 : 100);
      if (seen.length > 1) moved.push(`${key} ${seen.length - 1} times: ${seen.slice(0, 5).join(", ")}…`);
      at[key] = await page.evaluate(() => {
        const slot = document.querySelector(".ps-panel:not([hidden]) .ps-slot[data-ref] .ps-slot__screen");
        return `tray ${Math.round(document.querySelector(".ps-tray").offsetHeight)}, slot ${slot.offsetHeight}`;
      });
    }
    for (const [key, ref] of LONG) {
      await openTab(page, key);
      await slot(page, ref).evaluate((e) => e.click()); // a tray that won't hold still can't be tapped
      await page.waitForTimeout(150);
      at[pretty(ref)] = await page.locator(".ps-banner__text").evaluate((e) => getComputedStyle(e).fontSize);
    }
    await ctx.close();
    if (motion === "reduce") await check(`less motion ${w}x${h} — the tray holds still for a second on every tab`, async () => (moved.length ? moved.join("; ") : true));
  }
  await check(`less motion ${w}x${h} — the tray and long names settle at the size they have with motion on`, async () => {
    const a = settled.reduce, b = settled["no-preference"];
    const off = Object.keys(b).filter((k) => a[k] !== b[k]).map((k) => `${k} is ${a[k]}, not ${b[k]}`);
    return off.length ? off.join("; ") : true;
  });
}

await browser.close();
if (process.exitCode) console.error("\nstudio_assert: FAILURES above");
else console.log("\nstudio_assert: the Studio's groups, picks, dice, save, failure, focus and viewport checks all passed");
