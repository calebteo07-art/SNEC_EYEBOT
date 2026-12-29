/* Eyecon Studio's drawn pieces (docs/design-locks.md, Eyecon Studio, "Player Select"): the glyphs,
   the stacked-ring turntable, the aperture shutter, Iris's comic burst and the roster's floor grid.
   All static and decorative, so each is built once as an element and React never redraws it.
   The painted bay is the backdrop's job (CSS), not this file's. */
import type { CSSProperties } from "react";

export const IRIS_IMG = "/brand/iris.png";
export const CHEER_IMG = "/brand/poses/groove.webp";
/** The stage's 512 px tile, and the slots' 256 px copy of the same art. */
export const tileSrc = (ref: string) => `/avatar/tiles/${ref}.webp`;
export const thumbSrc = (ref: string) => `/avatar/tiles-256/${ref}.webp`;

export const I = {
  hanger: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9.6 6.2a2.4 2.4 0 1 1 2.4 2.4V10M12 10 2.8 17.4c-.6.5-.3 1.6.6 1.6h17.2c.9 0 1.2-1.1.6-1.6L12 10" />
    </svg>
  ),
  hat: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 3.5h8l.8 11.5H7.2z" fill="currentColor" fillOpacity=".25" />
      <path d="M7.5 11.6h9" strokeWidth="2.8" />
      <path d="M2.5 16.6c0-1.1 3.4-1.8 9.5-1.8s9.5.7 9.5 1.8-3.4 2.6-9.5 2.6-9.5-1.5-9.5-2.6Z" />
    </svg>
  ),
  extra: (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M10 2.5c.5 4.2 2.3 6 6.5 6.5-4.2.5-6 2.3-6.5 6.5-.5-4.2-2.3-6-6.5-6.5 4.2-.5 6-2.3 6.5-6.5Z" />
      <path d="M18 13c.3 2.5 1.4 3.6 3.9 3.9-2.5.3-3.6 1.4-3.9 3.9-.3-2.5-1.4-3.6-3.9-3.9 2.5-.3 3.6-1.4 3.9-3.9Z" />
    </svg>
  ),
  face: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="10" r="2.8" fill="currentColor" stroke="none" />
      <path d="M8.5 15a4.5 4.5 0 0 0 7 0" />
    </svg>
  ),
  check: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12.5 4.6 4.6L19 7.5" />
    </svg>
  ),
  back: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  ),
  go: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 4.5 13 12l-8 7.5Z M12 4.5 20 12l-8 7.5Z" fill="currentColor" />
    </svg>
  ),
  dice: (
    <svg className="ps-die" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="currentColor" />
      <g className="ps-die__pips">
        <circle cx="8" cy="8" r="1.9" /><circle cx="16" cy="16" r="1.9" /><circle cx="12" cy="12" r="1.9" />
        <circle cx="16" cy="8" r="1.9" /><circle cx="8" cy="16" r="1.9" />
      </g>
    </svg>
  ),
  alert: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.6 22.6 21H1.4Z" fill="currentColor" />
      <path className="al-bang" d="M12 9v5.4" />
      <circle className="al-dot" cx="12" cy="17.6" r="1.6" />
    </svg>
  ),
  sound: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      <path className="snd-wave" d="M16 8.5a5 5 0 0 1 0 7M18.6 6a8.6 8.6 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path className="snd-off" d="M16.5 9.5l5 5m0-5-5 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  ),
  chev: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  ),
};

/** Iris's "thinking" bubble during a roll. */
export const DOTS = <><i /><i /><i /></>;

/* The comic burst: a spiky ellipse with a tail that points down-left at Iris. Three layers from
   one set of points: the lip behind, the paper (her line's own white box, clipped to the burst, so
   the white can never leave the shape whatever she says), and the ink outline on top. */
const BURST_AT = (() => {
  const n = 15;
  const jit = [0.0, 0.05, -0.03, 0.04, -0.02, 0.06, 0.0, -0.04, 0.03, 0.05, -0.02, 0.02, 0.04, -0.03, 0.01];
  const pts: [number, number][] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 1 + (jit[(i / 2) % n] ?? 0) : 0.86;
    let x = 100 + 100 * r * Math.cos(a);
    let y = 50 + 50 * r * Math.sin(a);
    if (i === 21) { x = -6; y = 112; } // the tail
    pts.push([x, y]);
  }
  return pts;
})();
const BURST_POINTS = BURST_AT.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
const BURST_BOX = "-8 -8 216 124";
const burstClip = (flip: boolean) => `polygon(${BURST_AT.map(([x, y]) => {
  const px = ((x + 8) / 216) * 100;
  return `${(flip ? 100 - px : px).toFixed(2)}% ${(((y + 8) / 124) * 100).toFixed(2)}%`;
}).join(", ")})`;
/** The paper's clip, and its mirror for the sizes where Iris stands on the right. */
export const PAPER = { "--burst": burstClip(false), "--burst-flip": burstClip(true) } as CSSProperties;
export const BURST = (
  <svg className="ps-bubble__burst" viewBox={BURST_BOX} preserveAspectRatio="none" aria-hidden="true">
    <polygon className="ps-bubble__lip" points={BURST_POINTS} transform="translate(4 7)" />
  </svg>
);
export const BURST_EDGE = (
  <svg className="ps-bubble__burst" viewBox={BURST_BOX} preserveAspectRatio="none" aria-hidden="true">
    <polygon className="ps-bubble__edge" points={BURST_POINTS} />
  </svg>
);

/* A flat perspective grid: lines from a vanishing point above the horizon, rows widening toward
   the viewer. Static 2D lines; nothing is 3D-transformed. */
function gridPath(w: number, h: number, vy: number, step: number, rows: number): string {
  let d = "";
  for (let x = -w * 1.6; x <= w * 1.6; x += step) d += `M${((x * -vy) / (h - vy)).toFixed(1)} 0L${x.toFixed(1)} ${h}`;
  const a = 1.34;
  const top = a ** rows - 1;
  for (let k = 1; k <= rows; k++) {
    const y = (h * (a ** k - 1)) / top;
    d += `M${-w * 1.6} ${y.toFixed(1)}H${w * 1.6}`;
  }
  return d;
}
export const FLOOR = (
  <svg className="ps-grid-floor" viewBox="-1000 0 2000 128" preserveAspectRatio="none" aria-hidden="true">
    <path d={gridPath(1000, 128, -60, 110, 4)} />
  </svg>
);

/* The stacked-ring turntable: three discs, an emissive band, a dashed ring that turns, and the
   three rims that light in turn when a look is locked in. Feet land on (200, 606). */
export const RINGS = (
  <svg className="ps-podium__svg" viewBox="-80 572 560 166" aria-hidden="true">
    <ellipse cx="200" cy="682" rx="276" ry="52" className="tt-pool1" />
    <ellipse cx="200" cy="678" rx="232" ry="42" className="tt-pool2" />
    <path d="M4 664v20a196 34 0 0 0 392 0v-20" className="tt-s3 k" />
    <ellipse cx="200" cy="664" rx="196" ry="34" className="tt-t3 k" />
    <g transform="translate(200 664) scale(1 .1534)"><circle r="176" className="tt-dash" /></g>
    <path d="M28 634v18a172 30 0 0 0 344 0v-18" className="tt-s2 k" />
    <path d="M28 643a172 30 0 0 0 344 0" className="tt-band" />
    <ellipse cx="200" cy="634" rx="172" ry="30" className="tt-t2 k" />
    <path d="M50 606v16a150 26 0 0 0 300 0v-16" className="tt-s1 k" />
    <ellipse cx="200" cy="606" rx="150" ry="26" className="tt-t1 k" />
    <ellipse cx="200" cy="606" rx="134" ry="21" className="tt-ring" />
    <ellipse cx="200" cy="607" rx="86" ry="12" className="tt-core" />
    <ellipse cx="200" cy="664" rx="196" ry="34" className="tt-lit tt-lit--3" />
    <ellipse cx="200" cy="634" rx="172" ry="30" className="tt-lit tt-lit--2" />
    <ellipse cx="200" cy="606" rx="150" ry="26" className="tt-lit tt-lit--1" />
  </svg>
);

/* The hand-off: eight blades close over the stage, an iris aperture shutting. */
const BLADE = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ "--k": k }) as CSSProperties);
export const SHUTTER = (
  <div className="ps-shutter" aria-hidden="true">
    <div className="ps-shutter__spin">
      {BLADE.map((style, k) => <i key={k} style={style}><b /></i>)}
    </div>
  </div>
);

/* The lit diagonal that splits the stage from the roster. */
export const SPLIT = (
  <div className="ps-split" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /></div>
);
/* The hard-edged light cone onto the stage. */
export const CONE = <div className="ps-cone" aria-hidden="true"><i /><i /><i /></div>;
/* The console's recess and its four rivets. */
export const TRAY_BAY = (
  <>
    <i className="ps-tray__bay" aria-hidden="true" />
    <i className="ps-rivet ps-rivet--tl" aria-hidden="true" />
    <i className="ps-rivet ps-rivet--tr" aria-hidden="true" />
    <i className="ps-rivet ps-rivet--bl" aria-hidden="true" />
    <i className="ps-rivet ps-rivet--br" aria-hidden="true" />
  </>
);
