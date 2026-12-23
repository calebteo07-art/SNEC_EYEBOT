/* What each effect does to the picture (docs/design-locks.md, "Through their eyes").
 *
 * Pure arithmetic over RGBA bytes, so it is tested without a browser (tests/vision_logic.mjs)
 * and gives the same picture every time. The sources name each effect and give no measure of
 * it, so every strength below is an illustration, and the plate on the screen says so. Each
 * is drawn the plainest way: a blur is an even blur, a faded colour is less colour at the
 * same lightness, light is added round a lamp with a soft fall and no rays or tint, a part
 * of the field that is lost is an even grey with a soft edge, the same on every side, and a
 * distortion is an even wave round the point the eye looks at that fades to nothing at its rim.
 *
 * Two effects move. A picture is therefore made in two halves: `still` is everything that
 * does not move, made once and kept, and `move` draws the floaters and the flash of one
 * moment over it. `render` is the two together, and with no time given it is one still
 * moment, the same every time: that is the picture reduced motion shows. */
import { MOVING, ORDER, type Kind } from "./plan.ts";

/** A lamp in the picture: its centre and its size for the effects (scene.ts gives about a
 *  third of a panel's half-width), in the picture's own pixels. */
export interface Light { x: number; y: number; r: number }
/** A point of the picture, in its own pixels. */
export interface Point { x: number; y: number }

const BLUR_RADIUS = 6;      // pixels of a 960-wide picture, three box passes
const FADE = 0.6;           // how far each colour moves to its own grey
const NIGHT_GAMMA = 1.7;    // dim parts fall away, a lit lamp stays lit
const GLARE = { reach: 8, gain: 150 };            // a veil: strongest on the lamp, gone 8 lamp sizes out
const HALO = { radius: 3.5, width: 0.9, gain: 90 }; // a ring: 3.5 lamp sizes out
/* A field loss, in shares of the way from the middle of the picture to a corner: whole up
   to `clear`, gone from `gone`, a smooth fall between. "Lost first" is the picture's edge and
   no more, and it follows the frame, so all four edges go alike and no side is picked. The
   other two are measured from the point the eye is looking at (scene.ts gives each view
   one; "central" is about the eye, not the frame): the tunnel leaves a round patch there,
   and the centre's loss is the tunnel turned inside out. */
interface Field { clear: number; gone: number; frame?: boolean }
const FIELD: Record<"sideLoss" | "tunnel" | "centreLoss", Field> = {
  sideLoss: { clear: 0.6, gone: 0.95, frame: true },
  tunnel: { clear: 0.17, gone: 0.42 },
  centreLoss: { clear: 0.33, gone: 0.08 },
};

/* Distortion, in shares of the distance from the middle of the picture to a corner: it
   reaches `reach` from the point the eye is looking at, moves a pixel by `swing` at most,
   and one wave is `wave` long. The sentences give "wavy" and "in the centre"; the three numbers are mine. */
const WARP = { reach: 0.36, swing: 0.0095, wave: 0.17 };

/* The curtain, in shares of the picture's width from its left edge: gone up to `gone`,
   whole from `clear`, a smooth fall between. The card says "loss of side vision and a
   'curtain' coming across"; which side, and how far it has come, are mine. */
const CURTAIN = { gone: 0.1, clear: 0.3 };

/* Floaters: a shower of small soft specks. Each has a home (x, y, shares of the picture),
   a size (r, a share of the way from the middle to a corner), how much of the light behind
   it it takes, and a slow sway about its home: `ax`, `ay` shares of the picture, once every
   `tx`, `ty` seconds, starting `at` into the turn. The notes say floaters and a shower of
   them; every number is mine. */
const FLOATERS: Array<{ x: number; y: number; r: number; dark: number; ax: number; ay: number; tx: number; ty: number; at: number }> = [
  { x: 0.12, y: 0.08, r: 0.012, dark: 0.36, ax: 0.03, ay: 0.02, tx: 9, ty: 7, at: 0 },
  { x: 0.31, y: 0.22, r: 0.018, dark: 0.38, ax: 0.04, ay: 0.03, tx: 11, ty: 8, at: 1.3 },
  { x: 0.52, y: 0.12, r: 0.009, dark: 0.32, ax: 0.02, ay: 0.03, tx: 7, ty: 10, at: 2.1 },
  { x: 0.71, y: 0.27, r: 0.014, dark: 0.38, ax: 0.03, ay: 0.02, tx: 10, ty: 6.5, at: 0.7 },
  { x: 0.9, y: 0.15, r: 0.01, dark: 0.32, ax: 0.02, ay: 0.02, tx: 8, ty: 9, at: 3.9 },
  { x: 0.2, y: 0.5, r: 0.016, dark: 0.42, ax: 0.04, ay: 0.03, tx: 12, ty: 9, at: 4.4 },
  { x: 0.42, y: 0.44, r: 0.011, dark: 0.36, ax: 0.03, ay: 0.04, tx: 8.5, ty: 11, at: 5.2 },
  { x: 0.62, y: 0.56, r: 0.02, dark: 0.38, ax: 0.04, ay: 0.03, tx: 13, ty: 10, at: 2.8 },
  { x: 0.83, y: 0.47, r: 0.012, dark: 0.36, ax: 0.03, ay: 0.03, tx: 9.5, ty: 7.5, at: 1.9 },
  { x: 0.1, y: 0.8, r: 0.01, dark: 0.32, ax: 0.02, ay: 0.02, tx: 7.5, ty: 8, at: 0.4 },
  { x: 0.36, y: 0.76, r: 0.015, dark: 0.38, ax: 0.03, ay: 0.03, tx: 10.5, ty: 12, at: 3.3 },
  { x: 0.58, y: 0.86, r: 0.009, dark: 0.32, ax: 0.03, ay: 0.02, tx: 8, ty: 6, at: 5.8 },
  { x: 0.8, y: 0.74, r: 0.017, dark: 0.38, ax: 0.04, ay: 0.03, tx: 11.5, ty: 9, at: 4.9 },
];

/* Flashes: a soft white light at an edge of the picture, there for under a third of a
   second. Four in ten seconds, then round again, never to a beat and never two in a second
   (the lock allows three); now at one edge, now at another, since the notes name none, and
   always in the part of the field the curtain has left. None is at the top: light added to
   a white ceiling cannot be seen. `r` is the light's size, a share
   of the way from the middle to a corner. */
const FLASH = { every: 10, rise: 0.05, fall: 0.25, r: 0.07, gain: 140 };
const FLASHES = [{ at: 0.4, x: 0.985, y: 0.6 }, { at: 3.1, x: 0.62, y: 0.985 }, { at: 4.9, x: 0.98, y: 0.22 }, { at: 8.2, x: 0.42, y: 0.985 }];
/** The moment a still picture shows: the first flash at its brightest, so the switch for
 *  the flashes shows in a picture that does not move. */
export const STILL_AT = FLASHES[0].at + FLASH.rise;

/* One box pass along rows (step 4) or columns (step 4 * w): a running sum, edges held. The
   middle of a line, where no edge is in reach, is the loop a slow phone spends its time in,
   so it does nothing but add, subtract and store (a clamped array rounds what it is given). */
function boxPass(src: Uint8ClampedArray, dst: Uint8ClampedArray, lines: number, length: number, lineStep: number, step: number, r: number) {
  const span = 2 * r + 1, scale = 1 / span, last = length - 1;
  for (let line = 0; line < lines; line += 1) {
    const start = line * lineStep;
    for (let ch = 0; ch < 3; ch += 1) {
      const o = start + ch;
      let acc = 0;
      for (let k = -r; k <= r; k += 1) acc += src[o + Math.min(last, Math.max(0, k)) * step];
      let i = 0;
      for (; i <= r && i < length; i += 1) {
        dst[o + i * step] = acc * scale;
        acc += src[o + Math.min(last, i + r + 1) * step] - src[o];
      }
      let lead = o + (i + r + 1) * step, trail = o + (i - r) * step, at = o + i * step;
      for (; i < last - r; i += 1, lead += step, trail += step, at += step) {
        dst[at] = acc * scale;
        acc += src[lead] - src[trail];
      }
      for (; i < length; i += 1) {
        dst[o + i * step] = acc * scale;
        acc += src[o + last * step] - src[o + Math.max(0, i - r) * step];
      }
    }
  }
}

/** The healthy picture, blurred: an even blur, the same for "blur", "near blur" and
 *  "distance blur" (the sources give none a measure; the views tell them apart). It is the one slow step, so the screen keeps it per view
 *  and hands it back to `render`. */
export function soften(healthy: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(healthy);
  const tmp = new Uint8ClampedArray(px);
  for (let pass = 0; pass < 3; pass += 1) {
    boxPass(px, tmp, h, w, w * 4, 4, BLUR_RADIUS);
    boxPass(tmp, px, w, h, 4, w * 4, BLUR_RADIUS);
  }
  return px;
}

function fade(px: Uint8ClampedArray) {
  for (let i = 0; i < px.length; i += 4) {
    const grey = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    px[i] += (grey - px[i]) * FADE;
    px[i + 1] += (grey - px[i + 1]) * FADE;
    px[i + 2] += (grey - px[i + 2]) * FADE;
  }
}

/* Each pixel keeps its colour and loses light: the curve is read at its lightness and all
   three channels are scaled alike, so nothing shifts in hue or gains colour. */
function nightLoss(px: Uint8ClampedArray) {
  const keep = new Float32Array(256);
  for (let v = 1; v < 256; v += 1) keep[v] = (v / 255) ** (NIGHT_GAMMA - 1);
  for (let i = 0; i < px.length; i += 4) {
    const k = keep[Math.round(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2])];
    px[i] = Math.floor(px[i] * k);
    px[i + 1] = Math.floor(px[i + 1] * k);
    px[i + 2] = Math.floor(px[i + 2] * k);
  }
}

/* Add white light round each lamp: `gain(d)` is how much, d pixels from its centre. */
function addLight(px: Uint8ClampedArray, w: number, h: number, lights: Light[], reach: (l: Light) => number, gain: (d: number, l: Light) => number) {
  for (const l of lights) {
    const R = Math.ceil(reach(l));
    for (let y = Math.max(0, Math.floor(l.y - R)); y <= Math.min(h - 1, Math.ceil(l.y + R)); y += 1) {
      for (let x = Math.max(0, Math.floor(l.x - R)); x <= Math.min(w - 1, Math.ceil(l.x + R)); x += 1) {
        const add = gain(Math.hypot(x - l.x, y - l.y), l);
        if (add < 0.5) continue;
        const i = (y * w + x) * 4;
        px[i] += add;
        px[i + 1] += add;
        px[i + 2] += add;
      }
    }
  }
}

function glare(px: Uint8ClampedArray, w: number, h: number, lights: Light[]) {
  addLight(px, w, h, lights, (l) => l.r * GLARE.reach, (d, l) => {
    const t = 1 - d / (l.r * GLARE.reach);
    return t > 0 ? GLARE.gain * t * t : 0;
  });
}

function halo(px: Uint8ClampedArray, w: number, h: number, lights: Light[]) {
  addLight(px, w, h, lights, (l) => l.r * (HALO.radius + 3 * HALO.width), (d, l) => {
    const t = (d - l.r * HALO.radius) / (l.r * HALO.width);
    return HALO.gain * Math.exp(-t * t);
  });
}

/* The grey a lost field gives way to: as light as the picture is on the whole. */
function greyOf(px: Uint8ClampedArray): number {
  let light = 0;
  for (let i = 0; i < px.length; i += 4) light += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
  return Math.round(light / (px.length / 4));
}

/* Where the eye sees nothing the picture gives way to one grey, as light as the picture is
   on the whole: by day a pale one, at night a dark one, never a colour. The grey is read
   from the picture as it is when the loss is drawn, so a dimmed night gives its own. How
   much of a pixel goes is a table by its distance: in pixels from `gaze`, a circle, or with
   `frame` from the middle of the picture in its own proportions, so the edges are equally
   far. The table is as long as the furthest corner is away. `seen`, when something moves,
   keeps how much of each pixel is left. */
function fieldLoss(px: Uint8ClampedArray, w: number, h: number, { clear, gone, frame }: Field, seen: Float32Array | null, gaze: Point) {
  const grey = greyOf(px);
  const tall = frame ? w / h : 1;
  const corner = Math.sqrt(w * w + h * h * tall * tall) / 2;
  const cx = frame ? w / 2 : gaze.x, cy = frame ? h / 2 : gaze.y;
  const lost = new Float32Array(Math.ceil(Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy) * tall)) + 2);
  for (let d = 0; d < lost.length; d += 1) {
    const t = Math.min(1, Math.max(0, (d / corner - clear) / (gone - clear)));
    lost[d] = t * t * (3 - 2 * t);
  }
  for (let y = 0; y < h; y += 1) {
    const dy = (y + 0.5 - cy) * tall;
    for (let x = 0; x < w; x += 1) {
      const dx = x + 0.5 - cx;
      const k = lost[Math.round(Math.sqrt(dx * dx + dy * dy))];
      if (k === 0) continue;
      const i = (y * w + x) * 4;
      px[i] += (grey - px[i]) * k;
      px[i + 1] += (grey - px[i + 1]) * k;
      px[i + 2] += (grey - px[i + 2]) * k;
      if (seen) seen[y * w + x] *= 1 - k;
    }
  }
}

/* The curtain is a lost field with a side: it comes across from the left of the picture,
   upright, the same grey with the same soft edge. */
function curtain(px: Uint8ClampedArray, w: number, h: number, _lights: Light[], seen: Float32Array | null) {
  const grey = greyOf(px);
  for (let x = 0; x < w; x += 1) {
    const t = Math.min(1, Math.max(0, (CURTAIN.clear - (x + 0.5) / w) / (CURTAIN.clear - CURTAIN.gone)));
    const k = t * t * (3 - 2 * t);
    if (k === 0) break; // every column further across is clear
    for (let y = 0; y < h; y += 1) {
      const i = (y * w + x) * 4;
      px[i] += (grey - px[i]) * k;
      px[i + 1] += (grey - px[i + 1]) * k;
      px[i + 2] += (grey - px[i + 2]) * k;
      if (seen) seen[y * w + x] *= 1 - k;
    }
  }
}

/* A floater takes a share of the light behind it, most at its middle and none a little way
   out: it dims, and never adds a colour or blacks anything out. `t` seconds in, each has
   swayed a little from its home. */
function floaters(px: Uint8ClampedArray, w: number, h: number, t: number, seen: Float32Array | null) {
  const corner = Math.sqrt(w * w + h * h) / 2;
  for (const f of FLOATERS) {
    const cx = (f.x + f.ax * Math.sin((2 * Math.PI * (t + f.at)) / f.tx)) * w, cy = (f.y + f.ay * Math.sin((2 * Math.PI * (t + 1.7 * f.at)) / f.ty)) * h;
    const r = f.r * corner, R = 2.6 * r;
    for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(h - 1, Math.ceil(cy + R)); y += 1) {
      for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(w - 1, Math.ceil(cx + R)); x += 1) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        const take = f.dark * Math.exp(-(dx * dx + dy * dy) / (r * r)) * (seen ? seen[y * w + x] : 1);
        if (take < 0.004) continue;
        const i = (y * w + x) * 4;
        px[i] -= px[i] * take;
        px[i + 1] -= px[i + 1] * take;
        px[i + 2] -= px[i + 2] * take;
      }
    }
  }
}

/* A flash adds white light round a point at the picture's edge, rising fast and falling a
   little slower; between flashes it adds nothing. */
function flashes(px: Uint8ClampedArray, w: number, h: number, t: number, seen: Float32Array | null) {
  const now = ((t % FLASH.every) + FLASH.every) % FLASH.every;
  const r = FLASH.r * Math.sqrt(w * w + h * h) / 2, R = 2.4 * r;
  for (const f of FLASHES) {
    const since = now - f.at;
    if (since <= 0 || since >= FLASH.rise + FLASH.fall) continue;
    const lit = since < FLASH.rise ? since / FLASH.rise : 1 - (since - FLASH.rise) / FLASH.fall;
    const cx = f.x * w, cy = f.y * h, gain = FLASH.gain * lit * lit;
    for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(h - 1, Math.ceil(cy + R)); y += 1) {
      for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(w - 1, Math.ceil(cx + R)); x += 1) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        const add = gain * Math.exp(-(dx * dx + dy * dy) / (r * r)) * (seen ? seen[y * w + x] : 1);
        if (add < 0.5) continue;
        const i = (y * w + x) * 4;
        px[i] += add;
        px[i + 1] += add;
        px[i + 2] += add;
      }
    }
  }
}

/* Each pixel round the point the eye looks at is taken from a little to one side: left or right by a wave that
   runs down the picture, up or down by the same wave running across it, so a line either way
   is wavy and none is broken. The swing is largest near the point and falls smoothly to
   nothing at the rim, with no edge. Nothing is added and nothing is greyed: every pixel is
   a mix of the four it lands between. */
function distortion(px: Uint8ClampedArray, w: number, h: number, _lights: Light[], _seen: Float32Array | null, gaze: Point) {
  const src = new Uint8ClampedArray(px);
  const corner = Math.sqrt(w * w + h * h) / 2;
  const reach = WARP.reach * corner, swing = WARP.swing * corner, turn = (2 * Math.PI) / (WARP.wave * corner);
  const waveX = new Float32Array(w), waveY = new Float32Array(h);
  for (let x = 0; x < w; x += 1) waveX[x] = Math.sin(turn * (x + 0.5 - gaze.x));
  for (let y = 0; y < h; y += 1) waveY[y] = Math.sin(turn * (y + 0.5 - gaze.y));
  for (let y = Math.max(0, Math.floor(gaze.y - reach)); y < Math.min(h, Math.ceil(gaze.y + reach)); y += 1) {
    const dy = y + 0.5 - gaze.y;
    for (let x = Math.max(0, Math.floor(gaze.x - reach)); x < Math.min(w, Math.ceil(gaze.x + reach)); x += 1) {
      const dx = x + 0.5 - gaze.x;
      const out = (dx * dx + dy * dy) / (reach * reach);
      if (out >= 1) continue;
      const by = swing * (1 - out) * (1 - out);
      const sx = Math.min(w - 1, Math.max(0, x + by * waveY[y])), sy = Math.min(h - 1, Math.max(0, y + by * waveX[x]));
      const x0 = Math.floor(sx), y0 = Math.floor(sy), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
      const fx = sx - x0, fy = sy - y0;
      const a = (y0 * w + x0) * 4, b = (y0 * w + x1) * 4, c = (y1 * w + x0) * 4, d = (y1 * w + x1) * 4, i = (y * w + x) * 4;
      for (let ch = 0; ch < 3; ch += 1) {
        const top = src[a + ch] + (src[b + ch] - src[a + ch]) * fx, foot = src[c + ch] + (src[d + ch] - src[c + ch]) * fx;
        px[i + ch] = top + (foot - top) * fy;
      }
    }
  }
}

/** The kinds that are the blur, and need `soften`. */
export const BLURS: readonly string[] = ["blur", "nearBlur", "distanceBlur"];
/* What is done to the still picture, by kind. The blur is `soften`, and what moves is `move`. */
const DRAW: Record<Exclude<Kind, "blur" | "nearBlur" | "distanceBlur" | "floaters" | "flashes">, (px: Uint8ClampedArray, w: number, h: number, lights: Light[], seen: Float32Array | null, gaze: Point) => void> = {
  nightLoss, fade, glare, halo, distortion, curtain,
  sideLoss: (px, w, h, _lights, seen, gaze) => fieldLoss(px, w, h, FIELD.sideLoss, seen, gaze),
  tunnel: (px, w, h, _lights, seen, gaze) => fieldLoss(px, w, h, FIELD.tunnel, seen, gaze),
  centreLoss: (px, w, h, _lights, seen, gaze) => fieldLoss(px, w, h, FIELD.centreLoss, seen, gaze),
};
const LOSSES: readonly string[] = ["sideLoss", "tunnel", "centreLoss", "curtain"];
const stills = (kind: string): kind is keyof typeof DRAW => Object.hasOwn(DRAW, kind);

/** A picture's still half: `px`, and `seen`, how much of each pixel the eye is left with
 *  (kept only when a field is lost and something moves over it). */
export interface Still { px: Uint8ClampedArray; seen: Float32Array | null }

/** Everything that does not move, as a new picture: the healthy one with the still
 *  operations applied in plan.ts's order, whatever order is passed. With no operation it is
 *  the healthy picture byte for byte. `soft` is `soften(healthy)` if the caller has kept it;
 *  it is used only when a blur is on. `gaze` is the point the eye is looking at, the middle
 *  of the picture if none is given. */
export function still(healthy: Uint8ClampedArray, w: number, h: number, ops: readonly string[], lights: Light[], soft?: Uint8ClampedArray, gaze: Point = { x: w / 2, y: h / 2 }): Still {
  for (const op of ops) if (!BLURS.includes(op) && !MOVING.includes(op as Kind) && !stills(op)) throw new Error(`no way to draw "${op}"`);
  const px = ops.some((op) => BLURS.includes(op)) ? new Uint8ClampedArray(soft ?? soften(healthy, w, h)) : new Uint8ClampedArray(healthy);
  const seen = ops.some((op) => MOVING.includes(op as Kind)) && ops.some((op) => LOSSES.includes(op)) ? new Float32Array(w * h).fill(1) : null;
  for (const kind of ORDER) if (stills(kind) && ops.includes(kind)) DRAW[kind](px, w, h, lights, seen, gaze);
  return { px, seen };
}

/** One moment of a picture, written into `out`: the kept half, and over it what moves,
 *  `t` seconds in. Nothing of the frame before is left, and the kept half is not written to. */
export function move(out: Uint8ClampedArray, kept: Still, w: number, h: number, ops: readonly string[], t: number) {
  out.set(kept.px);
  if (ops.includes("floaters")) floaters(out, w, h, t, kept.seen);
  if (ops.includes("flashes")) flashes(out, w, h, t, kept.seen);
}

/** The whole picture at one moment, as a new picture. With no time given it is the still
 *  moment, the same every time. */
export function render(healthy: Uint8ClampedArray, w: number, h: number, ops: readonly string[], lights: Light[], soft?: Uint8ClampedArray, t = STILL_AT, gaze?: Point): Uint8ClampedArray {
  const kept = still(healthy, w, h, ops, lights, soft, gaze);
  if (!ops.some((op) => MOVING.includes(op as Kind))) return kept.px;
  const out = new Uint8ClampedArray(kept.px.length);
  move(out, kept, w, h, ops, t);
  return out;
}
