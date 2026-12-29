/* Small laptops, for the harness that owns a screen.
 *
 * 1366x768 is the commonest small laptop, and a browser's own bars leave about 650 px of its 768
 * and 600 px of a 720 px one. I once walked every screen at these four and found words cut,
 * covered and below the fold on six of them; each fix is held here, by the harness of its screen.
 *
 * CI's Linux draws these letters about 2% wider than Windows, so a line that just fits here can
 * wrap there. Anywhere else each check runs a second time with 2% added to every letter. */
export const LAPTOPS = [[1366, 768], [1280, 720], [1366, 650], [1280, 600]];

/** Run `see(tag)` with `page` at each size, and again there with wider letters. */
export async function onLaptops(page, see, sizes = LAPTOPS) {
  for (const [width, height] of sizes) for (const wide of process.platform === "linux" ? [false] : [false, true]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    if (wide) await page.evaluate(() => {
      const all = [...document.body.querySelectorAll("*")].filter((e) => e.style).map((e) => {
        const c = getComputedStyle(e);
        return [e, e.style.letterSpacing, (parseFloat(c.letterSpacing) || 0) + parseFloat(c.fontSize) * 0.02];
      });
      for (const [e, , px] of all) e.style.letterSpacing = `${px}px`;
      window.__narrow = () => { for (const [e, was] of all) e.style.letterSpacing = was; };
    });
    await page.waitForTimeout(300);
    await see(`${width}x${height}${wide ? " [wider letters]" : ""}`);
    if (wide) await page.evaluate(() => window.__narrow());
  }
}

/* Each line of words inside `sel`, by its ink and not its line box, held against the window and
   every box that clips it (`by` null) or against the boxes `by`. Nothing found is a fault too:
   an empty sweep reads green. */
const held = (page, sel, by, give = 1.5) => page.evaluate(([sel, by, give]) => {
  const seen = (e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest(".gm-sr");
  const roots = [...document.querySelectorAll(sel)].filter(seen);
  const over = by ? [...document.querySelectorAll(by)].filter(seen).map((e) => e.getBoundingClientRect()) : [];
  if (!roots.length || (by && !over.length)) return [`nothing to look at: ${roots.length ? by : sel}`];
  const out = [];
  for (const root of roots) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const e = n.parentElement;
      if (!n.data.trim() || !seen(e)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        const pad = Math.max(0, (r.height - parseFloat(getComputedStyle(e).fontSize)) / 2);
        const ink = { left: r.left, right: r.right, top: r.top + pad, bottom: r.bottom - pad };
        let px = 0;
        for (const o of over) px = Math.max(px, Math.min(ink.right - o.left, o.right - ink.left, ink.bottom - o.top, o.bottom - ink.top));
        if (!by) {
          px = Math.max(-ink.left, ink.right - innerWidth, -ink.top, ink.bottom - innerHeight);
          for (let c = e; c && c !== document.documentElement; c = c.parentElement) {
            const cs = getComputedStyle(c), b = c.getBoundingClientRect();
            const left = b.left + c.clientLeft, top = b.top + c.clientTop;
            if (cs.overflowX !== "visible") px = Math.max(px, left - ink.left, ink.right - left - c.clientWidth);
            if (cs.overflowY !== "visible") px = Math.max(px, top - ink.top, ink.bottom - top - c.clientHeight);
          }
        }
        if (px > give) out.push(`"${n.data.trim().slice(0, 40)}" ${Math.round(px)}px`);
      }
    }
  }
  return out;
}, [sel, by, give]);

/** Words inside `sel` that a box, or the edge of the window, cuts off. */
export const cut = (page, sel) => held(page, sel, null);
/** Words inside `sel` that lie under a box matching `by`; `give` is how far they may reach into a
 *  picture's clear edge. */
export const covered = (page, sel, by, give) => held(page, sel, by, give);
