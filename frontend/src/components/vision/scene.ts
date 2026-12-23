/* The corridor, drawn in code in the token colours (docs/design-locks.md, "Through their
 * eyes": no generated art). One clinic corridor in three views: its queue board far away, a
 * bottle of drops up close, and the corridor at night. This is the healthy picture; what a
 * condition does to it is effects.ts.
 *
 * The picture is always 960 by 640 whatever the screen, so an effect is the same arithmetic
 * on every device and a pixel check means something. A view is the whole scene: no word in it is cut
 * by the frame, since a cut word reads as field loss. The words in the picture are props (a
 * ticket number, a label with no drug on it), never a claim. */
import type { Light, Point } from "./effects.ts";
import type { View } from "./plan.ts";

export const W = 960;
export const H = 640;

/** Reads a colour token (`--ct-…`) as the browser holds it: hex, six digits or the three
 *  the build's minifier shortens white to. */
export type Token = (name: string) => string;
export interface Faces { display: string; text: string }

type RGB = [number, number, number];
const parse = (hex: string): RGB => {
  const h = hex.trim().slice(1);
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB, alpha = 1) => `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])} / ${alpha})`;

/* The corridor in one-point perspective. A point on the front frame (x, y) at depth d (0 at
   the frame, 1 at the end wall) lands here; the end wall is 300 by 200. */
const VX = 480, VY = 276.4, SHRINK = 0.6875;
const at = (x: number, y: number, d: number): [number, number] => {
  const k = 1 - d * SHRINK;
  return [VX + (x - VX) * k, VY + (y - VY) * k];
};

/* The ceiling's three light panels, by depth. At night the nearest is off. */
const PANELS: Array<[number, number]> = [[0.16, 0.36], [0.56, 0.7], [0.83, 0.9]];
/* A lamp's size for the effects is about a third of the panel's half-width where it hangs,
   so a halo's ring peaks outside the panel it is round. */
const panelLight = ([d1, d2]: [number, number]): Light => {
  const mid = (d1 + d2) / 2;
  return { x: VX, y: at(VX, 0, mid)[1], r: 35 * (1 - mid * SHRINK) };
};

/** The lamps in a view: where glare and haloes are drawn. The close view has none. */
export function lightsOf(view: View): Light[] {
  if (view === "label") return [];
  return (view === "night" ? PANELS.slice(1) : PANELS).map(panelLight);
}

/** Where the eye in the picture is looking, in the picture's own pixels: the board's number
 *  far away and at night, the middle line of the label's three up close. A condition of the
 *  centre of vision is drawn round this point, and the tunnel is what is left round it. Each
 *  is the middle of the words as `corridor` and `label` draw them below
 *  (tests/vision_assert.mjs reads the ink and holds this function to it). */
export function gazeOf(view: View): Point {
  return view === "label" ? { x: VX, y: 374 } : { x: VX, y: 255 };
}

function poly(ctx: CanvasRenderingContext2D, points: Array<[number, number]>, fill: string) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function corridor(ctx: CanvasRenderingContext2D, tok: Token, faces: Faces, night: boolean) {
  const dark = parse(tok("--ct-brand-1000"));
  /* By night every surface is the same surface with the lights down. */
  const c = (name: string, toWhite = 0): RGB => {
    const day = mix(parse(tok(name)), parse(tok("--ct-white")), toWhite);
    return night ? mix(day, dark, 0.74) : day;
  };
  const lit = (name: string) => css(parse(tok(name)));
  const wall = mix(c("--ct-success-100"), c("--ct-brand-100"), 0.5);
  const dado = mix(c("--ct-success-500"), c("--ct-brand-700"), 0.55);
  const floor = mix(c("--ct-paper-sunk"), c("--ct-ink-300"), 0.35);
  const ink = c("--ct-ink-950");

  /* One opaque coat first: where two shapes meet, their soft edges would let the page show
     through as a seam. Then ceiling, floor, the two side walls, the end wall. */
  ctx.fillStyle = css(wall);
  ctx.fillRect(0, 0, W, H);
  poly(ctx, [[0, 0], [W, 0], at(W, 0, 1), at(0, 0, 1)], css(c("--ct-ink-50")));
  poly(ctx, [[0, H], [W, H], at(W, H, 1), at(0, H, 1)], css(floor));
  for (const x of [0, W]) {
    poly(ctx, [[x, 0], at(x, 0, 1), at(x, H, 1), [x, H]], css(mix(wall, ink, x ? 0.06 : 0.12)));
    poly(ctx, [[x, H * 0.62], at(x, H * 0.62, 1), at(x, H, 1), [x, H]], css(mix(dado, ink, x ? 0.06 : 0.12)));
  }
  const [bx, by] = at(0, 0, 1), [ex, ey] = at(W, H, 1);
  ctx.fillStyle = css(mix(wall, c("--ct-white"), 0.3));
  ctx.fillRect(bx, by, ex - bx, ey - by);
  ctx.fillStyle = css(dado);
  ctx.fillRect(bx, at(0, H * 0.62, 1)[1], ex - bx, ey - at(0, H * 0.62, 1)[1]);

  /* Floor seams running to the end wall, and a runner down the middle. */
  poly(ctx, [[330, H], [630, H], at(630, H, 1), at(330, H, 1)], css(mix(floor, c("--ct-brand-300"), 0.35)));
  ctx.strokeStyle = css(mix(floor, ink, 0.25));
  ctx.lineWidth = 2;
  for (const x of [120, 330, 630, 840]) {
    ctx.beginPath();
    ctx.moveTo(x, H);
    ctx.lineTo(...at(x, H, 1));
    ctx.stroke();
  }

  /* Two doors on the left wall and one on the right, each with a room plate beside it. */
  for (const [x, d1, d2] of [[0, 0.22, 0.42], [W, 0.48, 0.62], [0, 0.72, 0.8]] as Array<[number, number, number]>) {
    poly(ctx, [at(x, H * 0.2, d1), at(x, H * 0.2, d2), at(x, H, d2), at(x, H, d1)], css(mix(c("--ct-brand-800"), ink, 0.2)));
    poly(ctx, [at(x, H * 0.26, d1 + 0.03), at(x, H * 0.26, d2 - 0.03), at(x, H * 0.5, d2 - 0.03), at(x, H * 0.5, d1 + 0.03)], css(c("--ct-brand-300")));
    poly(ctx, [at(x, H * 0.36, d2 + 0.03), at(x, H * 0.36, d2 + 0.08), at(x, H * 0.44, d2 + 0.08), at(x, H * 0.44, d2 + 0.03)], css(c("--ct-white")));
  }

  /* A bench of three seats along the right wall. */
  for (const d of [0.2, 0.28, 0.36]) {
    poly(ctx, [at(W - 60, H * 0.7, d), at(W - 60, H * 0.7, d + 0.06), at(W - 60, H * 0.86, d + 0.06), at(W - 60, H * 0.86, d)], css(mix(c("--ct-warning-500"), c("--ct-danger-500"), 0.4)));
    poly(ctx, [at(W - 60, H * 0.86, d), at(W - 60, H * 0.86, d + 0.06), at(W - 190, H * 0.86, d + 0.06), at(W - 190, H * 0.86, d)], css(mix(c("--ct-warning-500"), c("--ct-danger-700"), 0.55)));
  }

  /* The end wall: the queue board over a pair of doors. A board is lit, so by night it is
     as bright as by day. */
  const board: [number, number, number, number] = [376, 204, 208, 96];
  ctx.fillStyle = css(parse(tok("--ct-ink-950")));
  ctx.fillRect(...board);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = lit("--ct-warning-500");
  ctx.font = `700 15px ${faces.display}`;
  ctx.fillText("NOW SERVING", VX, 224);
  ctx.fillStyle = lit("--ct-danger-500");
  ctx.font = `700 50px ${faces.display}`;
  ctx.fillText("2041", VX, 272);
  ctx.fillStyle = lit("--ct-success-500");
  ctx.font = `700 17px ${faces.display}`;
  ctx.fillText("ROOM 3", VX, 293);
  ctx.fillStyle = css(mix(c("--ct-brand-800"), ink, 0.2));
  ctx.fillRect(436, 318, 88, ey - 318);
  ctx.fillStyle = css(c("--ct-brand-300"));
  ctx.fillRect(444, 326, 32, 36);
  ctx.fillRect(484, 326, 32, 36);

  /* The ceiling's light panels. A lit one throws a soft pool on the floor at night. */
  PANELS.forEach(([d1, d2], i) => {
    const on = !night || i > 0;
    poly(ctx, [at(380, 0, d1), at(580, 0, d1), at(580, 0, d2), at(380, 0, d2)], on ? lit("--ct-white") : css(c("--ct-ink-300")));
    if (night && on) {
      const [px, py] = at(VX, H, (d1 + d2) / 2);
      const reach = 260 * (1 - ((d1 + d2) / 2) * SHRINK);
      const pool = ctx.createRadialGradient(px, py, 0, px, py, reach);
      const glow = parse(tok("--ct-lumen-100"));
      pool.addColorStop(0, css(glow, 0.3));
      pool.addColorStop(1, css(glow, 0));
      ctx.save();
      ctx.transform(1, 0, 0, 0.32, 0, py * 0.68);
      ctx.fillStyle = pool;
      ctx.fillRect(px - reach, py - reach, 2 * reach, 2 * reach);
      ctx.restore();
    }
  });
}

function label(ctx: CanvasRenderingContext2D, tok: Token, faces: Faces) {
  const c = (name: string) => parse(tok(name));
  const ink = c("--ct-ink-950");
  const wall = mix(c("--ct-success-100"), c("--ct-brand-100"), 0.5);
  ctx.fillStyle = css(wall);
  ctx.fillRect(0, 0, W, H);
  /* The counter the bottle stands on. */
  ctx.fillStyle = css(mix(c("--ct-paper-sunk"), c("--ct-ink-300"), 0.35));
  ctx.fillRect(0, 520, W, H - 520);
  ctx.fillStyle = css(mix(c("--ct-paper-sunk"), ink, 0.3));
  ctx.fillRect(0, 520, W, 6);

  /* The bottle: a cap, a neck, a body, and the pharmacy's paper label. */
  const round = (x: number, y: number, w: number, h: number, r: number, fill: string) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  round(404, 28, 152, 96, 14, css(c("--ct-brand-600")));
  for (let x = 424; x < 548; x += 22) round(x, 40, 8, 72, 4, css(c("--ct-brand-800")));
  round(430, 118, 100, 40, 6, css(c("--ct-ink-200")));
  round(290, 150, 380, 420, 44, css(c("--ct-ink-300")));
  round(296, 150, 368, 414, 40, css(c("--ct-white")));
  round(312, 214, 336, 320, 10, css(c("--ct-paper")));
  ctx.fillStyle = css(c("--ct-brand-700"));
  ctx.fillRect(312, 222, 336, 64);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = css(c("--ct-white"));
  ctx.font = `700 40px ${faces.display}`;
  ctx.fillText("EYE DROPS", VX, 268);
  ctx.fillStyle = css(ink);
  ctx.font = `700 34px ${faces.text}`;
  ctx.fillText("Right eye", VX, 338);
  ctx.fillText("1 drop", VX, 384);
  ctx.fillText("4 times a day", VX, 430);
  ctx.fillStyle = css(c("--ct-ink-700"));
  ctx.font = `400 17px ${faces.text}`;
  ctx.fillText("Keep out of the reach of children", VX, 484);
}

/** Draws the healthy picture of a view onto a 960 by 640 canvas. */
export function drawScene(ctx: CanvasRenderingContext2D, view: View, tok: Token, faces: Faces) {
  ctx.clearRect(0, 0, W, H);
  if (view === "label") label(ctx, tok, faces);
  else corridor(ctx, tok, faces, view === "night");
}
