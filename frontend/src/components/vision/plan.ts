/* What the vision simulator draws and says (docs/design-locks.md, "Through their eyes").
 *
 * The ledger (sources.json) gives each condition its effects and the sentence of the card
 * bank or the knowledge base that names each one. This module turns a condition, a view and
 * the switches into a plan: the operations to draw, in order, and every word on the screen
 * about them. It holds no words of its own for an effect: a label is cut out of the
 * condition's own sentence, so an effect with no sentence has no label and cannot be drawn.
 * The line names the effects in the ledger's order, which is the switches' order.
 * tests/vision_logic.mjs walks every state. */

export type View = "board" | "label" | "night";
export type Kind = "blur" | "nearBlur" | "glare" | "halo" | "fade" | "nightLoss";

export interface LedgerSource { file: string; quote: string }
export interface LedgerEffect { kind: string; sources: LedgerSource[] }
export interface LedgerCondition { id: string; name: string; aliases: string[]; effects: LedgerEffect[] }

/** The three views of the one corridor. `place` is how the outcome line names the view; the
 *  label is one short word, so the three fit one row on a 320 px phone. */
export const VIEWS: Array<{ id: View; label: string; place: string }> = [
  { id: "board", label: "Board", place: "the queue board, far away" },
  { id: "label", label: "Label", place: "the drop label, up close" },
  { id: "night", label: "Night", place: "the corridor at night" },
];

/** The views each kind is drawn in. Blur and faded colours are over everything; near blur is
 *  the close view's alone; haloes and the night's loss are the night's (the lock); glare
 *  needs a lamp in the picture, and the close view has none. A kind that is not here has no
 *  renderer yet, and a condition that has it is not offered. */
export const DRAWN_IN: Record<Kind, View[]> = {
  blur: ["board", "label", "night"],
  nearBlur: ["label"],
  glare: ["board", "night"],
  halo: ["night"],
  fade: ["board", "label", "night"],
  nightLoss: ["night"],
};

/** The order the operations are applied in, whatever order the switches were pressed in:
 *  the blur first (it is the slow step, so the screen keeps it per view), then what the eye
 *  loses, then what the lamps add on top. */
export const ORDER: Kind[] = ["blur", "nearBlur", "nightLoss", "fade", "glare", "halo"];

/** Ways a source sentence names each kind, in order of preference. An effect's label is the
 *  first of these that one of its own cited sentences carries. Cataract's blur is "blur", not
 *  the sentence's "gradual blur": gradual is about time, and the picture is still. */
export const PHRASES: Record<Kind, string[]> = {
  blur: ["blurred vision", "blur"],
  nearBlur: ["poor near vision", "blurred near vision", "near reading suffers"],
  glare: ["glare"],
  halo: ["haloes around lights", "haloes", "halos"],
  fade: ["faded colours", "colours appearing faded"],
  nightLoss: ["poor night vision"],
};

/** The conditions on the screen. Each is drawable whole (tests/vision_logic.mjs). */
export const OFFERED = ["cataract", "presbyopia"];

export interface Effect { kind: Kind; words: string; quote: string; file: string; at: number }
export interface Switch extends Effect { here: boolean; on: boolean }
export interface Plan { ops: Kind[]; clear: boolean; line: string; switches: Switch[] }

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

/** Whether every effect the ledger gives a condition can be drawn and named. */
export function drawable(c: LedgerCondition): boolean {
  return c.effects.length > 0 && c.effects.every((e) => effectOf(e) !== null);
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
  return { ops, clear: ops.length === 0, line, switches };
}
