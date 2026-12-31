/* The patient in the exam chair: drawn in code.
 *
 * This component is ONE renderer of `AvatarState` (acting.ts): it is handed a pose, an
 * emotion and whether the mouth is talking, and draws them. It knows nothing about speech,
 * turns or the station. A prerendered clip or sprite sheet is a second renderer of the same
 * three values, and replaces this file without touching anything above it.
 *
 * Drawn in code, as a paper doll of HTML layers rather than one SVG: the body, the head, each
 * lid, each iris, each brow and the mouth are their own elements, because a transform on an
 * HTML element runs on the compositor and a transform inside an SVG repaints it every frame.
 * All motion is in clinic.css; nothing here ticks.
 *
 * The eyes are a plain front view: lids, iris, pupil and one catchlight on the same side of
 * both, and they move together. The patient never shows the case's condition: that would be
 * a spoiler, and a medical claim a cartoon cannot keep. */
import type { AvatarState, Look } from "./acting";

const BOX = "0 0 400 480";

function Hair({ look, layer }: { look: Look; layer: "back" | "front" }) {
  const s = look.style;
  if (layer === "back") {
    if (s === "long") return <rect className="pt-hair" x="100" y="96" width="200" height="270" rx="92" />;
    if (s === "bob") return <rect className="pt-hair" x="106" y="96" width="188" height="206" rx="88" />;
    if (s === "bun") return <circle className="pt-hair" cx="200" cy="104" r="30" />;
    if (s === "scarf") {
      return <path className="pt-scarf" d="M200 88c72 0 112 54 106 130-3 46 8 82 34 122H60c26-40 37-76 34-122-6-76 34-130 106-130z" />;
    }
    return null;
  }
  if (s === "scarf") {
    // The rim that frames the face, clear of both eyes, then the drape over the shoulders.
    return (
      <>
        <path
          className="pt-scarf"
          fillRule="evenodd"
          d="M200 98c64 0 102 48 98 116-3 56-42 100-98 100s-95-44-98-100c-4-68 34-116 98-116zm0 32c-44 0-74 32-72 80 2 48 32 80 72 80s70-32 72-80c2-48-28-80-72-80z"
        />
        <path className="pt-scarf" d="M118 290c20 34 52 52 82 52s62-18 82-52c18 22 40 40 62 52-30 30-84 48-144 48S86 372 56 342c22-12 44-30 62-52z" />
      </>
    );
  }
  if (s === "long" || s === "bob") {
    return <path className="pt-hair" d="M120 214c-8-70 26-112 80-112s88 42 80 112c-8-36-26-58-54-66-30 14-74 14-96 4-6 16-10 36-10 62z" />;
  }
  if (s === "kid") {
    return <path className="pt-hair" d="M120 206c-8-66 28-104 80-104s88 38 80 104c-6-26-16-42-30-50-34 10-70 10-100 0-14 8-24 24-30 50z" />;
  }
  if (s === "bun") {
    // Swept back to the bun: the hairline is one arch from temple to temple.
    return <path className="pt-hair" d="M120 208c-8-68 28-108 80-108s88 40 80 108c-10-36-36-58-80-62-44 4-70 26-80 62z" />;
  }
  return <path className="pt-hair" d="M120 204c-8-64 27-104 80-104s88 40 80 104c-6-28-16-44-30-52-34 8-66 8-100 0-14 8-24 24-30 52z" />;
}

/* `chair={false}` leaves the exam chair out (the waiting room seats them on its own benches);
   `decorative` drops the image role and name for a patient whose words are said beside it.
   `glasses` gives them a pair, on (true) or put away (false); left out, they own none. */
export function Patient({ look, state, name, chair = true, decorative = false, glasses, up = false }: {
  look: Look; state: AvatarState; name: string; chair?: boolean; decorative?: boolean; glasses?: boolean; up?: boolean;
}) {
  const old = look.band === "senior" || look.band === "elderly";
  // Hair that hangs falls behind the shoulders, so it is drawn before the body: over it, long
  // hair fills the space under the chin and reads as a beard. It also covers the ears.
  const hangs = look.style === "long" || look.style === "bob";
  const a11y = decorative
    ? { "aria-hidden": true as const }
    : { "data-testid": "patient", role: "img", "aria-label": `${name}, the patient` };
  return (
    <div
      className="pt-pt"
      data-pose={state.pose}
      data-emotion={state.emotion}
      data-mouth={state.mouth}
      data-nod={state.nod || undefined}
      data-up={up || undefined}
      data-skin={look.skin}
      data-hair={look.hair}
      data-top={look.top}
      data-band={look.band}
      {...a11y}
    >
      {chair ? (
        <svg className="pt-pt__layer" viewBox={BOX} aria-hidden="true">
          <rect className="pt-chair" x="140" y="92" width="120" height="96" rx="34" />
          <rect className="pt-chair" x="60" y="156" width="280" height="360" rx="74" />
          <rect className="pt-chair-pad" x="92" y="190" width="216" height="330" rx="52" />
        </svg>
      ) : null}

      {hangs ? (
        <div className="pt-pt__head" aria-hidden="true">
          <div className="pt-pt__bob">
            <svg className="pt-pt__layer" viewBox={BOX} aria-hidden="true"><Hair look={look} layer="back" /></svg>
          </div>
        </div>
      ) : null}

      <div className="pt-pt__body" aria-hidden="true">
        <svg className="pt-pt__layer" viewBox={BOX} aria-hidden="true">
          <path className="pt-top" d="M50 500c2-86 26-136 90-152l34-12c16 12 36 12 52 0l34 12c64 16 88 66 90 152z" />
          <path className="pt-top-lo" d="M300 362c36 22 48 66 50 138h-44c0-52-2-96-6-138z" />
          <path className="pt-skin" d="M172 286v46c18 16 38 16 56 0v-46z" />
          <path className="pt-shade" d="M172 300c18 14 38 14 56 0v-14h-56z" />
          {look.style === "scarf" ? null : <path className="pt-line" d="M174 334l26 30 26-30" />}
        </svg>
      </div>

      <div className="pt-pt__head" aria-hidden="true">
        <div className="pt-pt__bob">
          <svg className="pt-pt__layer" viewBox={BOX} aria-hidden="true">
            {hangs ? null : <Hair look={look} layer="back" />}
            {look.style === "scarf" || hangs ? null : (
              <>
                <ellipse className="pt-skin" cx="120" cy="218" rx="13" ry="20" />
                <ellipse className="pt-skin" cx="280" cy="218" rx="13" ry="20" />
              </>
            )}
            <path className="pt-skin" d="M200 108c52 0 82 42 80 100-2 56-36 94-80 94s-78-38-80-94c-2-58 28-100 80-100z" />
            <path className="pt-shade pt-shade--face" d="M262 150c14 18 20 38 18 60-2 54-34 90-76 92 34-14 56-46 60-88 2-24-1-45-2-64z" />
            <ellipse className="pt-blush" cx="148" cy="252" rx="14" ry="8" />
            <ellipse className="pt-blush" cx="252" cy="252" rx="14" ry="8" />
            <Hair look={look} layer="front" />
            {look.style === "scarf" ? null : <path className="pt-shine" d="M146 128c14-11 30-17 50-18" />}
            <path className="pt-line" d="M197 232c-8 14-6 22 4 24 8 1 13-2 15-7" />
            {old ? (
              <>
                <path className="pt-crease" d="M168 252c-6 10-6 20-1 28M232 252c6 10 6 20 1 28" />
              </>
            ) : null}
            {look.moustache ? <path className="pt-hair" d="M177 256c8-7 38-7 46 0-6 6-15 5-23 2-8 3-17 4-23-2z" /> : null}
          </svg>

          <span className="pt-pt__brow pt-pt__brow--l" aria-hidden="true" />
          <span className="pt-pt__brow pt-pt__brow--r" aria-hidden="true" />
          {(["l", "r"] as const).map((side) => (
            <span key={side} className={`pt-pt__eye pt-pt__eye--${side}`} aria-hidden="true">
              <i className="pt-pt__iris" />
              <i className="pt-pt__lid pt-pt__lid--up" />
              <i className="pt-pt__lid pt-pt__lid--low" />
            </span>
          ))}
          {glasses === undefined ? null : (
            <svg className="pt-pt__layer pt-glasses" data-on={glasses} viewBox={BOX} aria-hidden="true">
              <path className="pt-glasses__arm" d="M129 214l-15-5M271 214l15-5M189 218c6-7 16-7 22 0" />
              <rect className="pt-glasses__lens" x="129" y="198" width="60" height="50" rx="21" />
              <rect className="pt-glasses__lens" x="211" y="198" width="60" height="50" rx="21" />
            </svg>
          )}

          <span className="pt-pt__mouth" aria-hidden="true">
            <svg viewBox="0 0 60 36">
              <path className="pt-line pt-m pt-m--calm" d="M14 16c10 8 22 8 32 0" />
              <path className="pt-line pt-m pt-m--relieved" d="M10 12c12 14 28 14 40 0" />
              <path className="pt-line pt-m pt-m--worried" d="M15 22c10-7 20-7 30 0" />
              <path className="pt-line pt-m pt-m--pained" d="M14 20c5-6 11-6 16 0s11 6 16 0" />
              <path className="pt-line pt-m pt-m--unsure" d="M15 21c10-1 20-3 30-7" />
            </svg>
            <i className="pt-pt__open" />
          </span>
        </div>
      </div>
    </div>
  );
}
