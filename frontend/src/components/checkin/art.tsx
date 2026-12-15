/* The check-in's small drawings: the line's train and bridging bus, the lane glyphs, and the
 * station scene (docs/design-locks.md, "Tap in at the Iris Line": every picture here is drawn
 * in code). All decorative: aria-hidden, the words live beside them. */
import { memo } from "react";

export function Train() {
  return (
    <svg className="ci-train" viewBox="0 0 64 30" aria-hidden="true">
      <path className="ci-train__body" d="M6 4h40c8 0 15 6 16 15v3a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z" />
      <path className="ci-train__stripe" d="M3 17h59v3H3z" />
      <rect className="ci-train__win" x="8" y="8" width="9" height="6" rx="2" />
      <rect className="ci-train__win" x="20" y="8" width="9" height="6" rx="2" />
      <rect className="ci-train__win" x="32" y="8" width="9" height="6" rx="2" />
      <path className="ci-train__win" d="M45 8h4c4 0 7 3 8 6h-12z" />
      <circle className="ci-train__wheel" cx="15" cy="26" r="3" />
      <circle className="ci-train__wheel" cx="45" cy="26" r="3" />
    </svg>
  );
}

export function Bus() {
  return (
    <svg className="ci-bus" viewBox="0 0 40 26" aria-hidden="true">
      <rect className="ci-bus__body" x="2" y="2" width="36" height="18" rx="5" />
      <rect className="ci-bus__win" x="6" y="6" width="7" height="6" rx="1.5" />
      <rect className="ci-bus__win" x="16" y="6" width="7" height="6" rx="1.5" />
      <rect className="ci-bus__win" x="26" y="6" width="8" height="6" rx="1.5" />
      <circle className="ci-bus__wheel" cx="11" cy="21" r="3.2" />
      <circle className="ci-bus__wheel" cx="30" cy="21" r="3.2" />
    </svg>
  );
}

export const Tick = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
export const Cross = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
  </svg>
);
export const TapGlyph = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="3.2" fill="currentColor" />
    <circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
    <circle cx="12" cy="12" r="10.4" fill="none" stroke="currentColor" strokeWidth="1.6" opacity=".55" />
  </svg>
);
export const Arrow = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3v15M5.5 12l6.5 7 6.5-7" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
export function SoundGlyph({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      {on
        ? <path d="M16 8.5a5 5 0 0 1 0 7M18.6 6a8.6 8.6 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        : <path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />}
    </svg>
  );
}

/* Every layer of the world shares one viewBox anchored to the floor, so a layer that moves
   (a cloud, the passing train) always lines up with the town drawn in another. */
const FRAME = { viewBox: "0 0 1440 900", preserveAspectRatio: "xMidYMax slice", "aria-hidden": true } as const;

const CLOUDS = [
  { y: 0, d: "0s", slow: false },
  { y: -70, d: "-62s", slow: true },
  { y: 40, d: "-118s", slow: false },
];

/** The station: sky, drifting clouds, slab blocks, the viaduct with its passing train, rain
 *  trees and the terrazzo plaza. Drawn once; nothing in it changes with the check-in. */
export const StationScene = memo(function StationScene() {
  return (
    <div className="ci-world" aria-hidden="true">
      <svg {...FRAME}>
        <defs>
          <linearGradient id="ci-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="ci-sky-0" />
            <stop offset=".45" className="ci-sky-1" />
            <stop offset=".64" className="ci-sky-2" />
          </linearGradient>
        </defs>
        <rect width="1440" height="900" fill="url(#ci-sky)" />
        <circle cx="1210" cy="300" r="78" className="ci-sun__halo" />
        <circle cx="1210" cy="300" r="50" className="ci-sun__disc" />
      </svg>
      {CLOUDS.map((c, i) => (
        <svg key={i} {...FRAME} className={c.slow ? "ci-world__cloud ci-world__cloud--slow" : "ci-world__cloud"}
          style={{ "--d": c.d } as React.CSSProperties}>
          <g transform={`translate(0 ${c.y})`}>
            <path className="ci-cloud__body" d="M638 300a34 34 0 0 1 60-22a44 44 0 0 1 82 14a28 28 0 0 1 22 40H644a24 24 0 0 1-6-32z" />
            <path className="ci-cloud__shade" d="M644 332h158a28 28 0 0 1-4 8H648z" />
          </g>
        </svg>
      ))}
      <svg {...FRAME}>
        <defs>
          <pattern id="ci-win" width="14" height="16" patternUnits="userSpaceOnUse">
            <rect x="3" y="4" width="8" height="7" rx="1.5" className="ci-win" />
          </pattern>
          <pattern id="ci-win-b" width="14" height="16" patternUnits="userSpaceOnUse">
            <rect x="3" y="4" width="8" height="7" rx="1.5" className="ci-win ci-win--b" />
          </pattern>
          <pattern id="ci-terrazzo" width="60" height="40" patternUnits="userSpaceOnUse">
            <rect width="60" height="40" className="ci-floor" />
            <circle cx="8" cy="9" r="1.6" className="ci-chip--a" />
            <circle cx="31" cy="22" r="1.2" className="ci-chip--b" />
            <circle cx="48" cy="6" r="1.4" className="ci-chip--c" />
            <circle cx="19" cy="33" r="1.1" className="ci-chip--a" />
            <circle cx="54" cy="31" r="1.5" className="ci-chip--b" />
          </pattern>
        </defs>
        <g>
          <rect x="-10" y="245" width="150" height="345" className="ci-blk ci-blk--a" />
          <rect x="4" y="272" width="122" height="294" fill="url(#ci-win)" />
          <rect x="40" y="227" width="34" height="18" className="ci-blk ci-blk--a" />
          <g className="ci-poles">
            <path d="M126 320h22M126 368h22M126 416h22" />
            <rect x="132" y="322" width="7" height="9" className="ci-cloth--a" />
            <rect x="141" y="370" width="6" height="8" className="ci-cloth--b" />
            <rect x="130" y="418" width="8" height="9" className="ci-cloth--c" />
          </g>
          <rect x="168" y="335" width="120" height="255" className="ci-blk ci-blk--b" />
          <rect x="180" y="359" width="96" height="210" fill="url(#ci-win-b)" />
          <rect x="318" y="293" width="170" height="297" className="ci-blk ci-blk--c" />
          <rect x="332" y="320" width="142" height="249" fill="url(#ci-win)" />
          <rect x="420" y="275" width="40" height="18" className="ci-blk ci-blk--c" />
          <rect x="600" y="365" width="120" height="225" className="ci-blk ci-blk--c" />
          <rect x="612" y="386" width="96" height="183" fill="url(#ci-win-b)" />
          <rect x="760" y="305" width="150" height="285" className="ci-blk ci-blk--a" />
          <rect x="774" y="329" width="122" height="240" fill="url(#ci-win)" />
          <rect x="980" y="275" width="146" height="315" className="ci-blk ci-blk--b" />
          <rect x="994" y="299" width="118" height="270" fill="url(#ci-win-b)" />
          <rect x="1150" y="320" width="160" height="270" className="ci-blk ci-blk--a" />
          <rect x="1164" y="344" width="132" height="225" fill="url(#ci-win)" />
          <g className="ci-poles">
            <path d="M1150 380h-22M1150 428h-22" />
            <rect x="1132" y="382" width="7" height="9" className="ci-cloth--b" />
            <rect x="1136" y="430" width="8" height="8" className="ci-cloth--a" />
          </g>
          <rect x="1330" y="230" width="130" height="360" className="ci-blk ci-blk--c" />
          <rect x="1342" y="257" width="110" height="312" fill="url(#ci-win)" />
        </g>
        <g transform="translate(0 -150)">
          <rect x="-20" y="470" width="1480" height="26" className="ci-beam" />
          <rect x="-20" y="496" width="1480" height="6" className="ci-beam__shade" />
          <rect x="-20" y="462" width="1480" height="8" className="ci-rail" />
          <path className="ci-pier" d="M110 502h44v238h-44zM430 502h44v238h-44zM750 502h44v238h-44zM1070 502h44v238h-44zM1390 502h44v238h-44z" />
        </g>
        <g>
          <path className="ci-tree__trunk" d="M236 600l6-46h8l6 46z" />
          <ellipse cx="246" cy="548" rx="92" ry="34" className="ci-tree__canopy" />
          <ellipse cx="226" cy="536" rx="58" ry="20" className="ci-tree__lit" />
          <path className="ci-tree__trunk" d="M560 600l6-40h8l6 40z" />
          <ellipse cx="570" cy="556" rx="78" ry="28" className="ci-tree__canopy" />
          <ellipse cx="552" cy="546" rx="48" ry="16" className="ci-tree__lit" />
          <path className="ci-tree__trunk" d="M900 600l6-44h8l6 44z" />
          <ellipse cx="910" cy="552" rx="88" ry="32" className="ci-tree__canopy" />
          <ellipse cx="892" cy="540" rx="54" ry="18" className="ci-tree__lit" />
          <path className="ci-tree__trunk" d="M1250 600l6-42h8l6 42z" />
          <ellipse cx="1260" cy="556" rx="84" ry="30" className="ci-tree__canopy" />
          <ellipse cx="1242" cy="545" rx="52" ry="17" className="ci-tree__lit" />
        </g>
        <rect x="-20" y="588" width="1480" height="16" className="ci-hedge" />
        <rect x="-20" y="600" width="1480" height="300" fill="url(#ci-terrazzo)" />
        <rect x="-20" y="600" width="1480" height="5" className="ci-floor__edge" />
      </svg>
      {/* The passing train: on the viaduct's rail (y 312), centred, so a slide of its own
          width carries it clean across any screen. */}
      <svg {...FRAME} className="ci-world__train">
        <path className="ci-bgtrain__body" d="M555 280h300c14 0 26 10 30 32H555z" />
        <rect x="555" y="300" width="330" height="5" className="ci-bgtrain__stripe" />
        <path className="ci-bgtrain__win" d="M569 288h30v10h-30zM609 288h30v10h-30zM649 288h30v10h-30zM705 288h30v10h-30zM745 288h30v10h-30zM785 288h30v10h-30zM831 288h22c8 0 14 4 16 10h-38z" />
      </svg>
    </div>
  );
});
