/* The place a screen happens in. Decorative, so it is hidden from assistive tech and nothing
 * in it takes a pointer. Text never sits straight on a scene: it sits on a plate.
 *
 * lobby: an illustrated room (generated art, batch listed and approved first:
 * tools/brand/generate_home_art.py), a shaft of sun that breathes, and motes of light.
 * classroom: a painted wall and a string of pennants, all drawn in code (tutor.css), so the
 * Tutor loads none of the lobby's art.
 * consult: the consult room's panelled wall, one gradient (patients.css). Its lamp, chart and
 * patient belong to the screen, which knows who has the floor.
 * theatre: a toy theatre on show night, all drawn in code (flashcards.css): a painted backdrop,
 * four stage lights, hanging stars, the boards, an audience in the pit, two curtains and a
 * valance. The curtains open and the audience reacts by reading the Flashcards screen's state
 * off its root (:has), so the scene takes no props and holds no state.
 * waiting: the waiting hall's seafoam wall, drawn in code (waiting.css). Its signs, chart,
 * board, seats and counter belong to the screen.
 * night: the League's violet night sky and its stars, one painted layer (league.css). The
 * cockpit display, its lanes and their moving stars belong to the screen.
 * dim: the vision simulator's dark room, one flat colour (vision.css). The lit picture in it
 * belongs to the screen.
 * sheet: the clinic day's seafoam wall, one flat colour (day.css). The day's paper sheet
 * belongs to the screen. */
import type { CSSProperties } from "react";

export type SceneName = "lobby" | "classroom" | "consult" | "theatre" | "waiting" | "night" | "dim" | "sheet";

const FLAGS = 17;

/* One string, a pennant every so often. The string is a parabola and each flag hangs from the
 * same curve (tutor.css works out its height from --t), so nothing here measures the page. */
function Pennants() {
  return (
    <div className="tu-bunting">
      <svg className="tu-bunting__string" viewBox="0 0 100 2" preserveAspectRatio="none">
        <path d="M0 0Q50 2 100 0" vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: FLAGS }, (_, i) => (
        <i key={i} className="tu-flag" style={{ "--t": ((i + 0.5) / FLAGS).toFixed(3), "--i": i } as CSSProperties}>
          <svg viewBox="0 0 28 32"><path d="M2 2h24L14 30z" /></svg>
        </i>
      ))}
    </div>
  );
}

const STAR = "M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z";
const many = (n: number) => Array.from({ length: n }, (_, i) => <i key={i} />);

/* The theatre is painted scenery: a violet-to-magenta backdrop and coloured stage lights,
   which Impeccable's palette rule reads as an AI gradient, and drapes and boards whose
   one-sided ink edges its side-tab rule reads as a card stripe. Both are the approved set
   (docs/design-locks.md, Flashcards), so those two rules, and only those, are waived here. */
function Theatre() {
  return (
    <div className="fc-th" data-impeccable-ignore="ai-color-palette side-tab">
      <div className="fc-th__rays" />
      <div className="fc-th__twinkle">{many(10)}</div>
      {[1, 2, 3, 4].map((n) => <div key={n} className={`fc-th__spot fc-th__spot--${n}`} />)}
      <div className="fc-th__hang">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="fc-th__prop"><svg viewBox="0 0 24 24"><path d={STAR} /></svg></div>
        ))}
      </div>
      <i className="fc-th__rope fc-th__rope--l" />
      <i className="fc-th__rope fc-th__rope--r" />
      <div className="fc-th__floor" />
      <div className="fc-th__drape fc-th__drape--l" />
      <div className="fc-th__drape fc-th__drape--r" />
      <div className="fc-th__pit" />
      <div className="fc-th__crowd">{many(17)}</div>
      <div className="fc-th__valance" />
      <div className="fc-th__festoon" />
    </div>
  );
}

export function Scene({ name }: { name: SceneName }) {
  return (
    // The League's night sky is the locked violet (League lock, Palette); Impeccable's palette
    // rule is waived on that one scene.
    <div className="gm-scene" data-scene={name} aria-hidden="true"
      data-impeccable-ignore={name === "night" ? "ai-color-palette" : undefined}>
      <div className="gm-scene__art" />
      {name === "classroom" ? (
        <Pennants />
      ) : name === "theatre" ? (
        <Theatre />
      ) : name === "consult" || name === "waiting" || name === "night" || name === "dim" || name === "sheet" ? null : (
        <>
          <div className="gm-scene__ray" />
          <div className="gm-scene__motes"><i /><i /><i /><i /><i /><i /><i /></div>
          <div className="gm-scene__shade" />
        </>
      )}
    </div>
  );
}
