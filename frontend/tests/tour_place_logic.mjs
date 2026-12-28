/* Where the tour's card goes (placeCard): whatever it points at, and however tall its words make
 * it, the whole card stays on the screen, because its Next button is the only way on. */
import assert from "node:assert/strict";
import { placeCard } from "../src/aurora/tour/useTourAnchor.ts";

const GAP = 16;
const views = [[390, 844], [360, 740], [390, 664], [320, 568], [844, 390], [1440, 900]];
let n = 0;
for (const [w, h] of views) {
  for (const cardH of [160, 200, 260, 330]) {
    const size = { w: Math.min(360, w - 32), h: Math.min(cardH, h - 32) };
    for (const height of [40, 180, 420, h + 200]) {
      for (let top = -height; top <= h; top += 23) {
        for (const left of [-20, 0, w / 2, w - 40]) {
          const at = placeCard({ top, left, width: 90, height }, size, { w, h }, GAP);
          assert.ok(at.top >= GAP && at.top + size.h <= h - GAP, `${w}x${h}: card ${size.h} tall at ${at.top}, spot ${top}+${height}`);
          assert.ok(at.left >= GAP && at.left + size.w <= w - GAP, `${w}x${h}: card at ${at.left} across`);
          n += 1;
        }
      }
    }
    const mid = placeCard(null, size, { w, h }, GAP);
    assert.ok(Math.abs(mid.top + size.h / 2 - h / 2) <= 1 && Math.abs(mid.left + size.w / 2 - w / 2) <= 1, "nothing to point at: the middle");
  }
}

// It still points: under the spotlight where there is room, over it where there isn't.
const view = { w: 390, h: 844 };
const size = { w: 358, h: 250 };
assert.equal(placeCard({ top: 100, left: 20, width: 350, height: 120 }, size, view, GAP).top, 236);
assert.equal(placeCard({ top: 600, left: 20, width: 350, height: 120 }, size, view, GAP).top, 334);

console.log(`tour_place_logic: ${n} places checked, all on the screen`);
