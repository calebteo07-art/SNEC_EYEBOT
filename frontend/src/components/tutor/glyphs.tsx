/* Everything drawn on the Tutor's board (docs/design-locks.md, Tutor lock, "Art"): the icons
 * on the keys and cards, and the chalk doodles. All of it is code, so the classroom needs no
 * generated image. Decorative, so every piece is hidden from assistive tech. */
import type { ReactNode } from "react";
import type { StarterGlyph } from "./board.ts";

function Ico({ children, width = 2.2 }: { children: ReactNode; width?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const ClipIcon = () => (
  <Ico width={2.4}><path d="M20.5 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" /></Ico>
);
export const BulbIcon = () => (
  <Ico width={2.4}>
    <path d="M9 18h6M10 21h4" />
    <path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" />
  </Ico>
);
export const EraserIcon = () => (
  <Ico width={2.3}>
    <path d="M4 15.5l8.5-8.5a2 2 0 0 1 2.8 0l3.7 3.7a2 2 0 0 1 0 2.8L13.5 19H8z" />
    <path d="M9.5 10l5.5 5.500M4 19h16" />
  </Ico>
);
export const CloseIcon = () => <Ico width={2.6}><path d="M6 6l12 12M18 6L6 18" /></Ico>;

/* One glyph a starter card: a slit beam across an eye, retinal layers, a pressure gauge, a
 * disc and its cup, a letter chart. Plain marks, no labels, nothing a clinician would read
 * as a diagram. */
const STARTER: Record<StarterGlyph, ReactNode> = {
  slit: <Ico><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" /><path d="M12 3v18" /></Ico>,
  oct: (
    <Ico>
      <path d="M2 7.500h6.500c1.5 0 2 3 3.5 3s2-3 3.5-3H22" />
      <path d="M2 12.500c4 0 6 .5 10 2.5 4-2 6-2.5 10-2.5" />
      <path d="M2 18.500h20" />
    </Ico>
  ),
  gauge: <Ico><path d="M4 17a8.5 8.5 0 1 1 16 0" /><path d="M12 14l4-5" /><circle cx="12" cy="14.5" r="1.2" fill="currentColor" /></Ico>,
  disc: <Ico><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.6" /></Ico>,
  chart: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
      <path d="M8 6h8" strokeWidth={3.4} />
      <path d="M6.5 11.500h11" strokeWidth={2.6} />
      <path d="M5 16h14" strokeWidth={1.9} />
      <path d="M4 19.800h16" strokeWidth={1.3} />
    </svg>
  ),
};
export const StarterIcon = ({ glyph }: { glyph: StarterGlyph }) => STARTER[glyph];

/* A clean stroke becomes chalk in two steps: a wobble, then a grain. The filter lives in the
 * doodle's own <svg> and is named by attribute, so the reference can only resolve to this
 * document (a url(#id) in a stylesheet resolves against the stylesheet in some engines). */
function Rough({ id }: { id: string }) {
  return (
    <defs>
      <filter id={id} x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency=".04" numOctaves="2" seed="4" result="w" />
        <feDisplacementMap in="SourceGraphic" in2="w" scale="3.4" xChannelSelector="R" yChannelSelector="G" result="d" />
        <feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="1" seed="11" result="g" />
        <feColorMatrix in="g" type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 -1.5 1.5" result="ga" />
        <feComposite in="d" in2="ga" operator="in" />
      </filter>
    </defs>
  );
}

/** The gutter's doodle before a conversation: an eye, front on. Lids, iris, pupil, a
 *  catchlight, lashes. No labels, so there is nothing on it to get wrong. */
export function EyeDoodle() {
  return (
    <svg className="tu-doodle" viewBox="0 0 200 150" aria-hidden="true">
      <Rough id="tu-rough-eye" />
      <g filter="url(#tu-rough-eye)">
        <path d="M14 82C50 30 150 30 186 82" />
        <path d="M14 82C54 126 146 126 186 82" />
        <circle className="is-blue" cx="100" cy="80" r="30" />
        <path className="is-blue" d="M100 55v8M100 97v8M75 80h8M117 80h8M82 62l6 6M112 92l6 6M118 62l-6 6M88 92l-6 6" />
        <circle cx="100" cy="80" r="13" />
        <circle className="is-dot" cx="107" cy="73" r="4.5" />
        <path d="M100 39V24M75 43l-5-14M125 43l5-14M51 53l-9-12M149 53l9-12" />
        <path className="is-yellow" d="M176 16v18M167 25h18M22 122v14M15 129h14" />
      </g>
    </svg>
  );
}

/** The board's top corner: a bulb, a star, a squiggle. Yesterday's lesson, half rubbed out. */
export function CornerDoodle() {
  return (
    <svg className="tu-doodle tu-doodle--corner" viewBox="0 -12 300 130" aria-hidden="true">
      <Rough id="tu-rough-corner" />
      <g filter="url(#tu-rough-corner)">
        <path className="is-yellow" d="M232 18a30 30 0 0 0-18 54c4 3 6 8 6 14h24c0-6 2-11 6-14a30 30 0 0 0-18-54z" />
        <path className="is-yellow" d="M221 96h22M224 106h16M232 6V-6M186 50h-14M278 50h14M198 16l-10-10M266 16l10-10" />
        <path className="is-pink" d="M14 78q10-13 20 0t20 0 20 0 20 0" />
        <path d="M40 22l7 14 15 2-11 11 3 15-14-7-14 7 3-15-11-11 15-2z" />
        <path className="is-blue" d="M138 20v30M123 35h30M128 25l20 20M148 25l-20 20" />
      </g>
    </svg>
  );
}

/** The chalk line under the student's name. */
export const Squiggle = () => (
  <svg viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
    <path d="M2 7Q14 1 26 7T50 7T74 7T98 7" vectorEffect="non-scaling-stroke" />
  </svg>
);

/** The arrow that points from a nudge down to the tray. */
export const TurnArrow = () => (
  <svg viewBox="0 0 44 40" aria-hidden="true">
    <path d="M6 4C4 22 14 32 36 31" />
    <path d="M27 22l10 9-11 6" />
  </svg>
);
