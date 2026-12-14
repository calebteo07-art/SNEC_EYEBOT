/* Renders the share image and PNG app icons (rule 2) from the real sources, so there is
 * nothing to keep in sync by hand:
 *   - colours: parsed from src/styles/tokens.crafted.css (no hex in this file),
 *   - the eye mark: its path parsed from src/aurora/Logo.tsx (the one copy of the glyph),
 *   - fonts: the self-hosted woff2 files in src/fonts,
 *   - Iris: public/brand/iris.png, placed untouched.
 *
 * Run from frontend/:  node scripts/render-brand-assets.mjs
 * Writes public/og.png, public/icons/{icon-192,icon-512,icon-maskable-512,apple-touch-icon}.png.
 * Commit the PNGs; this runs by hand when the brand changes, never at build time. */
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import path from "node:path";

const FE = path.resolve(import.meta.dirname, "..");
/* Inlined as data: URLs: a setContent page is about:blank, which may not read file:// URLs. */
const MIME = { ".woff2": "font/woff2", ".png": "image/png" };
const url = (p) => `data:${MIME[path.extname(p)]};base64,${readFileSync(path.join(FE, p)).toString("base64")}`;

const tokens = readFileSync(path.join(FE, "src/styles/tokens.crafted.css"), "utf8");
const vars = [...tokens.matchAll(/(--ct-(?:brand|ink|paper|lumen|white)[\w-]*):\s*(#[0-9a-f]{6})/gi)]
  .map(([, k, v]) => `${k}:${v};`).join("");
if (!vars.includes("--ct-brand-600")) throw new Error("could not read colour tokens");

const logo = readFileSync(path.join(FE, "src/aurora/Logo.tsx"), "utf8");
const eyePath = logo.match(/<path d="([^"]+)"/)?.[1];
if (!eyePath) throw new Error("could not read the eye path from Logo.tsx");
/* The large-size mark: outline, iris ring, pupil — exactly as Logo.tsx draws it. */
const mark = (stroke = 3.2) => `<svg viewBox="0 0 48 48" aria-hidden="true">
  <path d="${eyePath}" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linejoin="round" stroke-linecap="round"/>
  <circle cx="24" cy="24" r="7.4" fill="none" stroke="currentColor" stroke-width="3"/>
  <circle cx="24" cy="24" r="2.6" fill="currentColor"/></svg>`;

const head = `<meta charset="utf-8"><style>
@font-face{font-family:D;src:url(${url("src/fonts/fredoka-wght.woff2")});font-weight:300 700}
@font-face{font-family:T;src:url(${url("src/fonts/atkinson-next-wght.woff2")});font-weight:200 800}
:root{${vars}}
*{box-sizing:border-box}html,body{margin:0}
</style>`;

const ICON = (size, { bleed }) => `<!doctype html>${head}<style>
body{width:${size}px;height:${size}px;background:${bleed ? "var(--ct-brand-600)" : "transparent"}}
.tile{position:absolute;inset:${bleed ? 0 : size * 0.04}px;border-radius:${bleed ? 0 : size * 0.22}px;
  background:var(--ct-brand-600);box-shadow:inset 0 ${-size * 0.045}px 0 var(--ct-brand-800);
  display:grid;place-items:center;color:var(--ct-white)}
.tile svg{width:${bleed ? 56 : 70}%;height:auto;margin-top:${-size * 0.02}px}
</style><body><div class="tile">${mark(3.4)}</div></body>`;

const OG = `<!doctype html>${head}<style>
body{width:1200px;height:630px;background:var(--ct-paper);font-family:T;color:var(--ct-ink-900);position:relative;overflow:hidden}
.copy{position:absolute;left:80px;top:84px;width:600px}
.mark{display:flex;align-items:center;gap:14px;font:700 40px/1 D;color:var(--ct-ink-900)}
.mark svg{width:58px;height:58px;color:var(--ct-ink-950)}
h1{margin:56px 0 0;font:700 68px/1.04 D;letter-spacing:-.01em;color:var(--ct-ink-950)}
h1 em{font-style:normal;color:var(--ct-brand-600)}
p{margin:28px 0 0;font:400 28px/1.4 T;color:var(--ct-ink-700)}
.stage{position:absolute;right:-40px;top:70px;width:520px;height:520px;border-radius:50%;
  background:var(--ct-brand-100);box-shadow:inset 0 -14px 0 var(--ct-brand-200)}
.iris{position:absolute;right:24px;top:96px;width:460px;height:460px}
.foot{position:absolute;left:80px;bottom:64px;font:600 22px/1 T;color:var(--ct-brand-700)}
</style><body>
<div class="stage"></div><img class="iris" src="${url("public/brand/iris.png")}" alt="">
<div class="copy"><div class="mark">${mark()}EyeBot</div>
<h1>Eye-care training that plays like a <em>game</em></h1>
<p>A Socratic tutor, virtual patients and flashcards for SNEC eye-care students.</p></div>
<div class="foot">Singapore National Eye Centre</div></body>`;

const b = await chromium.launch();
const shot = async (html, w, h, out, transparent = false) => {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.setContent(html, { waitUntil: "load" });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(FE, out), omitBackground: transparent });
  await p.close();
  console.log("wrote", out);
};
await shot(OG, 1200, 630, "public/og.png");
await shot(ICON(192, { bleed: false }), 192, 192, "public/icons/icon-192.png", true);
await shot(ICON(512, { bleed: false }), 512, 512, "public/icons/icon-512.png", true);
await shot(ICON(512, { bleed: true }), 512, 512, "public/icons/icon-maskable-512.png");
await shot(ICON(180, { bleed: true }), 180, 180, "public/icons/apple-touch-icon.png");
await b.close();
