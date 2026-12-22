/* What each effect does to the picture (docs/design-locks.md, "Through their eyes").
 *
 * Pure arithmetic over RGBA bytes, so it is tested without a browser (tests/vision_logic.mjs)
 * and gives the same picture every time. The sources name each effect and give no measure of
 * it, so every strength below is an illustration, and the plate on the screen says so. Each
 * is drawn the plainest way: a blur is an even blur, a faded colour is less colour at the
 * same lightness, light is added round a lamp with a soft fall and no rays or tint, a part
 * of the field that is lost is an even grey with a soft edge, the same on every side, and a
 * distortion is an even wave across the middle that fades to nothing at its rim. */
import { ORDER, type Kind } from "./plan.ts";

/** A lamp in the picture: its centre and its size for the effects (scene.ts gives about a
 *  third of a panel's half-width), in the picture's own pixels. */
export interface Light { x: number; y: number; r: number }

const BLUR_RADIUS = 6;      // pixels of a 960-wide picture, three box passes
const FADE = 0.6;           // how far each colour moves to its own grey
const NIGHT_GAMMA = 1.7;    // dim parts fall away, a lit lamp stays lit
const GLARE = { reach: 8, gain: 150 };            // a veil: strongest on the lamp, gone 8 lamp sizes out
const HALO = { radius: 3.5, width: 0.9, gain: 90 }; // a ring: 3.5 lamp sizes out
/* A field loss, measured from the middle of the picture (0) to a corner (1): whole up to
   `clear`, gone from `gone`, a smooth fall between. "Lost first" is the picture's edge and
   no more, and it follows the frame, so all four edges go alike and no side is picked; the
   tunnel leaves a round middle; the centre's loss is the tunnel turned inside out. */
interface Field { clear: number; gone: number; frame?: boolean }
const FIELD: Record<"sideLoss" | "tunnel" | "centreLoss", Field> = {
  sideLoss: { clear: 0.6, gone: 0.95, frame: true },
  tunnel: { clear: 0.17, gone: 0.42 },
  centreLoss: { clear: 0.33, gone: 0.08 },
};

/* Distortion, in shares of the distance from the middle of the picture to a corner: it
   reaches `reach` from the middle, moves a pixel by `swing` at most, and one wave is `wave`
   long. The sentences give "wavy" and "in the centre"; the three numbers are mine. */
const WARP = { reach: 0.36, swing: 0.0095, wave: 0.17 };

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

/* Where the eye sees nothing the picture gives way to one grey, as light as the picture is
   on the whole: by day a pale one, at night a dark one, never a colour. The grey is read
   from the picture as it is when the loss is drawn, so a dimmed night gives its own. How
   much of a pixel goes is a table by its distance from the middle: in pixels, a circle, or
   with `frame` in the picture's own proportions, so the edges are equally far. */
function fieldLoss(px: Uint8ClampedArray, w: number, h: number, { clear, gone, frame }: Field) {
  let light = 0;
  for (let i = 0; i < px.length; i += 4) light += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
  const grey = Math.round(light / (px.length / 4));
  const tall = frame ? w / h : 1;
  const corner = Math.sqrt(w * w + h * h * tall * tall) / 2;
  const lost = new Float32Array(Math.ceil(corner) + 2);
  for (let d = 0; d < lost.length; d += 1) {
    const t = Math.min(1, Math.max(0, (d / corner - clear) / (gone - clear)));
    lost[d] = t * t * (3 - 2 * t);
  }
  for (let y = 0; y < h; y += 1) {
    const dy = (y + 0.5 - h / 2) * tall;
    for (let x = 0; x < w; x += 1) {
      const dx = x + 0.5 - w / 2;
      const k = lost[Math.round(Math.sqrt(dx * dx + dy * dy))];
      if (k === 0) continue;
      const i = (y * w + x) * 4;
      px[i] += (grey - px[i]) * k;
      px[i + 1] += (grey - px[i + 1]) * k;
      px[i + 2] += (grey - px[i + 2]) * k;
    }
  }
}

/* Each pixel in the middle is taken from a little to one side: left or right by a wave that
   runs down the picture, up or down by the same wave running across it, so a line either way
   is wavy and none is broken. The swing is largest near the middle and falls smoothly to
   nothing at the rim, with no edge. Nothing is added and nothing is greyed: every pixel is
   a mix of the four it lands between. */
function distortion(px: Uint8ClampedArray, w: number, h: number) {
  const src = new Uint8ClampedArray(px);
  const corner = Math.sqrt(w * w + h * h) / 2;
  const reach = WARP.reach * corner, swing = WARP.swing * corner, turn = (2 * Math.PI) / (WARP.wave * corner);
  const waveX = new Float32Array(w), waveY = new Float32Array(h);
  for (let x = 0; x < w; x += 1) waveX[x] = Math.sin(turn * (x + 0.5 - w / 2));
  for (let y = 0; y < h; y += 1) waveY[y] = Math.sin(turn * (y + 0.5 - h / 2));
  for (let y = Math.max(0, Math.floor(h / 2 - reach)); y < Math.min(h, Math.ceil(h / 2 + reach)); y += 1) {
    const dy = y + 0.5 - h / 2;
    for (let x = Math.max(0, Math.floor(w / 2 - reach)); x < Math.min(w, Math.ceil(w / 2 + reach)); x += 1) {
      const dx = x + 0.5 - w / 2;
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
const DRAW: Record<Exclude<Kind, "blur" | "nearBlur" | "distanceBlur">, (px: Uint8ClampedArray, w: number, h: number, lights: Light[]) => void> = {
  nightLoss, fade, glare, halo, distortion,
  sideLoss: (px, w, h) => fieldLoss(px, w, h, FIELD.sideLoss),
  tunnel: (px, w, h) => fieldLoss(px, w, h, FIELD.tunnel),
  centreLoss: (px, w, h) => fieldLoss(px, w, h, FIELD.centreLoss),
};

/** The healthy picture with the operations applied, as a new picture. With no operation it
 *  is the healthy picture byte for byte. The order is plan.ts's, whatever order is passed.
 *  `soft` is `soften(healthy)` if the caller has kept it; it is used only when a blur is on. */
export function render(healthy: Uint8ClampedArray, w: number, h: number, ops: readonly string[], lights: Light[], soft?: Uint8ClampedArray): Uint8ClampedArray {
  for (const op of ops) if (!BLURS.includes(op) && !Object.hasOwn(DRAW, op)) throw new Error(`no way to draw "${op}"`);
  const px = ops.some((op) => BLURS.includes(op)) ? new Uint8ClampedArray(soft ?? soften(healthy, w, h)) : new Uint8ClampedArray(healthy);
  for (const kind of ORDER) if (kind !== "blur" && kind !== "nearBlur" && kind !== "distanceBlur" && ops.includes(kind)) DRAW[kind](px, w, h, lights);
  return px;
}
