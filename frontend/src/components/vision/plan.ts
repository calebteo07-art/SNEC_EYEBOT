/* What the vision simulator draws and says (docs/design-locks.md, "Through their eyes").
 *
 * The ledger (sources.json) gives each condition its effects and the sentence of the card
 * bank or the knowledge base that names each one. This module turns a condition, a view and
 * the switches into a plan: the operations to draw, in order, and every word on the screen
 * about them. It holds no words of its own for an effect: a label is cut out of the
 * condition's own sentence, so an effect with no sentence has no label and cannot be drawn.
 * The line names the effects in the ledger's order, which is the switches' order.
 * What a sentence names and no picture can show (pain, nausea, how light feels) is the
 * ledger's `unseen`: it is said under the sentences, in the sentence's own words.
 * Two kinds move (floaters drift, a flash comes and goes): the plan only names them, and
 * effects.ts draws them at a time.
 * tests/vision_logic.mjs walks every state. */

export type View = "board" | "label" | "night";
export type Kind = "blur" | "nearBlur" | "distanceBlur" | "glare" | "halo" | "fade" | "nightLoss" | "distortion" | "sideLoss" | "tunnel" | "centreLoss" | "curtain" | "floaters" | "flashes";

/** `deck` is the flashcards topic a quoted card is in; a knowledge-base line has none. */
export interface LedgerSource { file: string; quote: string; deck?: string }
export interface LedgerEffect { kind: string; sources: LedgerSource[] }
export interface LedgerCondition { id: string; name: string; aliases: string[]; effects: LedgerEffect[]; unseen?: string[] }

/** The three views of the one corridor. `place` is how the outcome line names the view; the
 *  label is one short word, so the three fit one row on a 320 px phone. */
export const VIEWS: Array<{ id: View; label: string; place: string }> = [
  { id: "board", label: "Board", place: "the queue board, far away" },
  { id: "label", label: "Label", place: "the drop label, up close" },
  { id: "night", label: "Night", place: "the corridor at night" },
];

/** The views each kind is drawn in. Blur and faded colours are over everything; near blur is
 *  the close view's alone and distance blur the two far views'; haloes and the night's loss
 *  are the night's (the lock); glare needs a lamp in the picture, and the close view has
 *  none. A field loss and distortion are drawn in every view: their sentences name no
 *  distance and no time of day. So are retinal detachment's three, on together everywhere
 *  (the lock). A kind that is not here has no renderer, and a condition that has it is not
 *  offered. */
export const DRAWN_IN: Record<Kind, View[]> = {
  blur: ["board", "label", "night"],
  nearBlur: ["label"],
  distanceBlur: ["board", "night"],
  glare: ["board", "night"],
  halo: ["night"],
  fade: ["board", "label", "night"],
  nightLoss: ["night"],
  distortion: ["board", "label", "night"],
  sideLoss: ["board", "label", "night"],
  tunnel: ["board", "label", "night"],
  centreLoss: ["board", "label", "night"],
  curtain: ["board", "label", "night"],
  floaters: ["board", "label", "night"],
  flashes: ["board", "label", "night"],
};

/** The kinds that move. They are drawn over a picture that is kept, a frame at a time; with
 *  reduced motion they are drawn once, still. */
export const MOVING: Kind[] = ["floaters", "flashes"];

/** The order the operations are applied in, whatever order the switches were pressed in:
 *  the blur first (it is the slow step, so the screen keeps it per view), then what the eye
 *  loses, then what the lamps add on top. Distortion bends the picture as it then is, the
 *  lamps' light with it (my choice: no offered condition has both). A field loss is the
 *  last thing done to the still picture: its grey covers whatever was drawn there, and is
 *  taken from the picture as it then is. The curtain is a field loss. What moves comes
 *  after, over the kept picture, and is drawn only as far as the field is left (my choice:
 *  the grey stays one even grey, and nothing is drawn on it). */
export const ORDER: Kind[] = ["blur", "nearBlur", "distanceBlur", "nightLoss", "fade", "glare", "halo", "distortion", "sideLoss", "tunnel", "centreLoss", "curtain", "floaters", "flashes"];

/** Ways a source sentence names each kind, in order of preference. An effect's label is the
 *  first of these that one of its own cited sentences carries. Cataract's blur is "blur", not
 *  the sentence's "gradual blur": gradual is about time, and the picture is still (so are
 *  "early" night blindness, "gradual" central vision loss, "sudden" distortion and a
 *  "progressing" curtain). Glaucoma keeps its "first": that word is the stage, and the
 *  picture is drawn as that stage. */
export const PHRASES: Record<Kind, string[]> = {
  blur: ["blurred vision", "blur"],
  nearBlur: ["poor near vision", "blurred near vision", "near reading suffers"],
  distanceBlur: ["blurs distance vision"],
  glare: ["glare"],
  halo: ["haloes around lights", "haloes", "halos"],
  fade: ["faded colours", "colours appearing faded"],
  nightLoss: ["poor night vision", "night blindness"],
  distortion: ["distortion"],
  sideLoss: ["peripheral vision is lost first"],
  tunnel: ["tunnel vision"],
  centreLoss: ["central vision loss"],
  curtain: ["curtain"],
  floaters: ["floaters"],
  flashes: ["flashes"],
};

/** The conditions on the screen: every one in the ledger that is drawable whole, and no
 *  other (tests/vision_logic.mjs). */
export const OFFERED = ["cataract", "presbyopia", "myopia", "dilated-pupil", "angle-closure", "glaucoma", "advanced-glaucoma", "retinitis-pigmentosa", "dry-amd", "wet-amd", "retinal-detachment"];

export interface Effect { kind: Kind; words: string; quote: string; file: string; at: number }
export interface Switch extends Effect { here: boolean; on: boolean }
export interface Plan { ops: Kind[]; clear: boolean; line: string; switches: Switch[]; left: string }

const isKind = (kind: string): kind is Kind => Object.hasOwn(DRAWN_IN, kind);

function effectOf(e: LedgerEffect): Effect | null {
  if (!isKind(e.kind)) return null;
  for (const words of PHRASES[e.kind]) {
    for (const s of e.sources) {
      const at = s.quote.toLowerCase().indexOf(words);
      if (at >= 0) return { kind: e.kind, words: s.quote.slice(at, at + words.length), quote: s.quote, file: s.file, at };
    }
  }
  return null;
}

/* One of the ledger's unseen, as a sentence on the plate writes it. Null when no sentence
   shown has the words, or when they overlap a label: what is drawn is not unseen. */
function unseenIn(words: string, effects: Effect[]): string | null {
  const low = words.toLowerCase();
  if (effects.some((e) => e.words.toLowerCase().includes(low) || low.includes(e.words.toLowerCase()))) return null;
  for (const e of effects) {
    const at = e.quote.toLowerCase().indexOf(low);
    if (at >= 0) return e.quote.slice(at, at + words.length);
  }
  return null;
}

/** Whether every effect the ledger gives a condition can be drawn and named, and everything
 *  it lists as unseen can be shown in a sentence on the plate. */
export function drawable(c: LedgerCondition): boolean {
  const effects = c.effects.map(effectOf);
  if (effects.length === 0 || !effects.every((e): e is Effect => e !== null)) return false;
  return (c.unseen ?? []).every((u) => unseenIn(u, effects) !== null);
}

/** A condition's effects, each with its label, the sentence the label is cut from, and where
 *  in the sentence it stands. */
export function effectsOf(c: LedgerCondition): Effect[] {
  return c.effects.map((e) => {
    const effect = effectOf(e);
    if (!effect) throw new Error(`${c.id} cannot be drawn: "${e.kind}" has no renderer or no words in its sentence`);
    return effect;
  });
}

/** What the condition's sentences name and the picture leaves out, in the sentences' words. */
export function unseenOf(c: LedgerCondition): string[] {
  const effects = effectsOf(c);
  return (c.unseen ?? []).map((u) => {
    const words = unseenIn(u, effects);
    if (words === null) throw new Error(`${c.id} cannot be drawn: "${u}" is in no sentence on its plate, or is a label`);
    return words;
  });
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const listed = (words: string[]) => (words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);

/** The picture and the words for one state of the screen. */
export function plan(c: LedgerCondition, view: View, off: ReadonlySet<string>, healthy: boolean): Plan {
  const place = VIEWS.find((v) => v.id === view)!.place;
  const switches = effectsOf(c).map((e) => ({ ...e, here: DRAWN_IN[e.kind].includes(view), on: !off.has(e.kind) }));
  const drawn = healthy ? [] : switches.filter((s) => s.here && s.on);
  const ops = ORDER.filter((k) => drawn.some((s) => s.kind === k));
  /* One frame for every state: whose eye, where, what. A clear view says why in words about
     the notes and the switches, never about the disease. */
  const where = `${cap(place)}:`;
  const line = healthy ? `A healthy eye. ${cap(place)}.`
    : drawn.length > 0 ? `${c.name}. ${where} ${listed(drawn.map((s) => s.words.toLowerCase()))}.`
    : switches.some((s) => s.here) ? `${c.name}. ${where} clear. Every effect here is switched off.`
    : `${c.name}. ${where} clear. Your notes name no effect here.`;
  /* About the condition and its sentences, so no view, switch or healthy eye changes it. */
  const unseen = unseenOf(c);
  const left = unseen.length > 0 ? `Not in the picture: ${listed(unseen)}.` : "";
  return { ops, clear: ops.length === 0, line, switches, left };
}
