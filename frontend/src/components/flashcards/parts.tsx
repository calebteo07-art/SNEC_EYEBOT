/* The stage's small props: bulbs, stars, the coin, the two verdict glyphs, the host and the
 * confetti. All decoration is aria-hidden; the words beside each one carry the meaning. */
import type { CSSProperties } from "react";

export const Tick = () => (
  <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2.5 6.4l2.4 2.4 4.6-5.3" />
  </svg>
);
export const Cross = () => (
  <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
    <path d="M3 3l6 6M9 3l-6 6" />
  </svg>
);

/** The shell's one coin (lumen-coin.webp), the only Lumens glyph in the app. */
export const Coin = () => <img src="/brand/home/lumen-coin.webp" alt="" width={44} height={44} />;

const STAR = "M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z";

/** Five stars, one a deck cleared. The count beside it says the same in numerals. */
export function Stars({ won, of = 5 }: { won: number; of?: number }) {
  return (
    <span className="fc-stars" aria-hidden="true">
      {Array.from({ length: of }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" data-won={i < won}><path d={STAR} /></svg>
      ))}
    </span>
  );
}

/** A row of lamp bulbs, the first `lit` of them on. */
export function Bulbs({ n, lit = n, className }: { n: number; lit?: number; className: string }) {
  return (
    <span className={className} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => <i key={i} className="fc-bulb" data-lit={i < lit} />)}
    </span>
  );
}

export type Pose = "wave" | "groove" | "cheer" | "rest";
const POSE: Record<Pose, string> = {
  wave: "/brand/poses/wave.webp",
  groove: "/brand/poses/groove.webp",
  cheer: "/brand/poses/groove.webp",
  rest: "/brand/iris.png",
};

/** Iris on her mark, with the one live line that says what just happened. On an upright
 *  phone there is room for her face only; the line is still announced. */
export function Host({ pose, say }: { pose: Pose; say: string }) {
  return (
    <div className="fc-iris" data-pose={pose}>
      <p className="fc-say" role="status" data-testid="flash-say">{say}</p>
      <img className="fc-iris__pose" src={POSE[pose]} alt="" width={230} height={230} />
      <i className="fc-iris__mark" aria-hidden="true" />
    </div>
  );
}

/* Where each piece lands is drawn once from a fixed seed, so two throws and two screenshots
   are the same throw: nothing on this screen is random at render time. */
const PIECES = (() => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 34 }, () => ({
    "--x": `${(4 + rnd() * 92).toFixed(1)}%`,
    "--y": `${(2 + rnd() * 70).toFixed(1)}%`,
    "--r": `${Math.round(rnd() * 360)}deg`,
    "--d": `${Math.round(rnd() * 180)}ms`,
  } as CSSProperties));
})();

/** Thrown from the wings on a right answer and at the curtain call; gone in about a second,
 *  and not thrown at all under reduced motion (flashcards.css). */
export function Confetti() {
  return (
    <div className="fc-confetti" aria-hidden="true">
      {PIECES.map((style, i) => <i key={i} style={style} />)}
    </div>
  );
}
