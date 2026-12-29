/* The drawings of the first-login tour: Iris's lens machine, and what its big window shows.
 * All code, no picture but the deck's own photo and iris.png. Every one is a constant, because
 * nothing in it changes: the motion is CSS on the box around it (styles/tour.css).
 *
 * The machine is decorative and hidden from screen readers; the words beside it carry the
 * meaning. The chalk drawing explains something, so Tour gives that one a sentence. */
import { LINES } from "./lines.ts";

const blue = (n: number) => `var(--ct-brand-${n})`;
const INK = "var(--gm-ink)";
const BLACK = "var(--ct-ink-950)";
const WHITE = "var(--ct-white)";
const polar = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return [Math.cos(a) * r, -Math.sin(a) * r].map((v) => v.toFixed(1)) as [string, string];
};
const steps = (from: number, to: number, by: number) => Array.from({ length: Math.ceil((to - from) / by) }, (_, i) => from + i * by);

/* ── The machine ── */

/** A window's housing: hard bands, a lens-axis scale, a knurled grip. The hole's radius is 400. */
function ring(big: boolean) {
  return (
    <svg className={`tr-ring ${big ? "tr-big" : "tr-small"}`} viewBox="-500 -500 1000 1000" aria-hidden="true">
      {steps(0, 360, 4).map((a) => (
        <rect key={a} x="-7" y="-500" width="14" height="16" rx="3" fill={blue(700)} stroke={INK} strokeWidth="3" transform={`rotate(${a})`} />
      ))}
      <path
        fillRule="evenodd" fill={blue(900)} stroke={INK} strokeWidth="7"
        d="M-490 0a490 490 0 1 0 980 0a490 490 0 1 0-980 0M-398 0a398 398 0 1 0 796 0a398 398 0 1 0-796 0"
      />
      {([[478, 700, 12], [436, 0, 10], [424, 400, 13], [424, 100, 4], [408, 0, 20]] as const).map(([r, tone, w], i) => (
        <circle key={i} r={r} fill="none" stroke={tone ? blue(tone) : INK} strokeWidth={w} />
      ))}
      {steps(0, 360, 5).map((a) => {
        const long = a % 30 === 0;
        if (long && big) return null;
        const [x1, y1] = polar(a, long ? 446 : 454);
        const [x2, y2] = polar(a, 468);
        return <path key={a} d={`M${x1} ${y1}L${x2} ${y2}`} stroke={blue(long ? 100 : 400)} strokeWidth={long ? 5 : 3} />;
      })}
      {big ? steps(0, 360, 30).map((a) => {
        const [x, y] = polar(a, 457);
        return <text key={a} className={Number(y) > 380 ? "tr-num tr-low" : "tr-num"} x={x} y={Number(y) + 7} fontSize="21" fill={blue(100)}>{a % 180}</text>;
      }) : null}
      <path d="M-365-183A408 408 0 0 1-183-365" fill="none" stroke={WHITE} strokeWidth="7" strokeLinecap="round" opacity=".85" />
    </svg>
  );
}
export const BIG_RING = ring(true);
export const SMALL_RING = ring(false);

/** The rest of the machine, laptop only: the arm, the bridge and its scale, the wheel of lenses. */
export const BODY = (
  <svg className="tr-body" viewBox="0 0 1440 900" aria-hidden="true">
    <g stroke={INK} strokeWidth="5" strokeLinejoin="round">
      <circle cx="900" cy="366" r="500" fill={blue(950)} />
      <circle cx="900" cy="366" r="484" fill={blue(900)} />
      <circle cx="900" cy="366" r="386" fill={blue(950)} />
      <circle cx="900" cy="366" r="472" fill="none" stroke={blue(500)} strokeWidth="4" strokeDasharray="3 15" strokeLinecap="round" />
      <path d="M438-900h138v1086h-138z" fill={blue(800)} />
      <path d="M462-900h26v1086h-26z" fill={blue(600)} stroke="none" />
      <path d="M420 40h174v26H420zM420 118h174v26H420z" fill={blue(700)} />
      <path d="M330 176q180-34 330 0v216q-160 44-330 0z" fill={blue(800)} />
      <path d="M400 196q100-18 200 0v60H400z" fill={blue(950)} />
      <path d="M34 246h-900v96h900z" fill={blue(700)} />
      {[[446, 53], [568, 53], [446, 131], [568, 131], [540, 366], [476, 366]].map(([x, y]) => (
        <circle key={`${x} ${y}`} cx={x} cy={y} r="7" fill={blue(300)} strokeWidth="3" />
      ))}
    </g>
    <path d="M452 72h110v40H452z" fill={BLACK} stroke={INK} strokeWidth="4" />
    <text className="tr-num" x="507" y="101" fontSize="25" fill={blue(200)}>PD 64</text>
  </svg>
);

/** Where the four lenses sit on that wheel, on the 1440 by 900 sheet. */
export const LENS_AT = [[1204, 86], [1312, 224], [1336, 398], [1272, 562]] as const;

/* ── 1. Patients ── */

const TURN = { r: 0, d: 90, l: 180, u: 270 } as const;
/** The rows of a tumbling-E chart, 6/60 down to 6/6, each E at its true relative size. */
const ROWS: [number, string][] = [[150, "r"], [90, "ul"], [60, "drl"], [45, "lurd"], [30, "rdlur"], [22.5, "dlrul"], [15, "urldr"]];

/** The eye chart. Each E is five by five, as a real one is. */
export const CHART = (() => {
  let y = 46;
  const es = ROWS.flatMap(([h, dirs]) => {
    const gap = h * 0.62 + 8;
    const left = 288 - (dirs.length * h + (dirs.length - 1) * gap) / 2;
    const top = y;
    y += h + 13;
    return [...dirs].map((d, i) => (
      <path
        key={`${top}-${i}`} fill={BLACK} d="M-2.5-2.5h5v1h-4v1h4v1h-4v1h4v1h-5z"
        transform={`translate(${left + i * (h + gap) + h / 2} ${top + h / 2}) rotate(${TURN[d as keyof typeof TURN]}) scale(${h / 5})`}
      />
    ));
  });
  return (
    <svg viewBox="0 0 576 576" aria-hidden="true">
      <g transform="translate(288 288) scale(.86) translate(-288 -288)">
        <rect x="62" y="16" width="452" height="544" rx="22" fill={blue(700)} stroke={INK} strokeWidth="6" />
        <rect x="78" y="32" width="420" height="512" rx="8" fill={WHITE} />
        {es}
      </g>
    </svg>
  );
})();

const holes = steps(1, 5, 1).flatMap((k) => steps(0, k * 6, 1).map((i) => {
  const [x, y] = polar((i / (k * 6)) * 360, (k * 112) / 5.4);
  return <circle key={`${k}-${i}`} cx={x} cy={y} r="4.5" fill={WHITE} />;
}));

/** The pinhole paddle, waiting at the edge of the window. */
export const PADDLE = (
  <svg className="tr-paddle" viewBox="0 0 576 576" aria-hidden="true">
    <g transform="translate(470 418) rotate(-38)">
      <rect x="-17" y="96" width="34" height="230" rx="17" fill="var(--ct-ink-800)" stroke={INK} strokeWidth="6" />
      <circle r="112" fill={BLACK} stroke={blue(400)} strokeWidth="7" />
      <circle r="119" fill="none" stroke={INK} strokeWidth="6" />
      <circle r="5" fill={WHITE} />
      {holes}
    </g>
  </svg>
);

/** Looking through it: everything but the hole goes dark. */
export const OCCLUDER = (
  <svg viewBox="0 0 576 576" aria-hidden="true">
    <defs><path id="tr-arc" d="M45 288a243 243 0 0 1 486 0" /></defs>
    <path fillRule="evenodd" fill={BLACK} d="M-10-10h596v596H-10zM62 288a226 226 0 1 0 452 0a226 226 0 1 0-452 0" />
    <circle cx="288" cy="288" r="229" fill="none" stroke={blue(400)} strokeWidth="7" />
    <text className="tr-arc" fontSize="25" letterSpacing="9" fill={blue(200)}>
      <textPath href="#tr-arc" startOffset="50%" textAnchor="middle">{LINES.patients.ring.toUpperCase()}</textPath>
    </text>
  </svg>
);

/* ── 3. Tutor ── */

/** Why it works, in chalk: the outer rays stop at the card, the middle one reaches the back of the eye. */
export const RAYS = (
  <svg viewBox="0 0 576 576" role="img" aria-label={LINES.tutor.drawing}>
    <g className="tr-chalk" data-c="ray">
      <path d="M74 132H214M74 164H214M74 228H214M74 260H214" />
      <path d="M74 196H474" />
      <path d="M108 124l10 8-10 8M108 156l10 8-10 8M108 220l10 8-10 8M108 252l10 8-10 8M108 188l10 8-10 8" />
    </g>
    <path className="tr-chalk" data-c="card" d="M230 88v94M230 210v94M214 88h32M214 304h32" />
    <g className="tr-chalk" data-c="eye">
      <path d="M348 128A92 92 0 1 1 348 264" />
      <path d="M348 128q-40 68 0 136" />
      <ellipse cx="358" cy="196" rx="13" ry="34" />
    </g>
    <circle cx="484" cy="196" r="9" fill="var(--ct-lumen-100)" />
  </svg>
);

/* ── 4. Your turn, for staff ── */

const CARDS = [[186, 190, -3, "var(--ct-danger-600)"], [388, 186, 2, "var(--ct-danger-600)"], [192, 324, 2, "var(--ct-warning-500)"], [386, 322, -2, "var(--ct-warning-500)"]] as const;

/** The staff room's own cork board: tape, a card per student, and no names. */
export function CorkBoard({ sign }: { sign: string }) {
  return (
    <svg viewBox="0 0 576 576" aria-hidden="true">
      <rect x="64" y="86" width="448" height="318" rx="14" fill="var(--frame)" stroke={INK} strokeWidth="6" />
      <rect x="84" y="106" width="408" height="278" rx="6" fill="var(--cork)" stroke={INK} strokeWidth="4" />
      {CARDS.map(([x, y, a, band]) => (
        <g key={`${x}`} transform={`translate(${x} ${y}) rotate(${a})`}>
          <rect x="-74" y="-52" width="148" height="112" rx="6" fill={WHITE} stroke={INK} strokeWidth="5" />
          <path d="M-71-46h13v100h-13z" fill={band} />
          <path d="M-44-22h84" stroke="var(--ct-ink-800)" strokeWidth="11" strokeLinecap="round" />
          <path d="M-44 6h92M-44 30h62" stroke="var(--ct-ink-300)" strokeWidth="8" strokeLinecap="round" />
          <rect className="tr-tape" x="-24" y="-66" width="48" height="24" rx="3" stroke={INK} strokeWidth="3" />
        </g>
      ))}
      <rect x="196" y="40" width="184" height="58" rx="9" fill="var(--ct-ink-800)" stroke={INK} strokeWidth="6" />
      <text className="tr-sign" x="288" y="78" fontSize="27" fill={WHITE}>{sign}</text>
    </svg>
  );
}
