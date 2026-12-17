/* Eyecon Studio's state, pure (docs/design-locks.md, Eyecon Studio, "Player Select"). No React and
   no DOM: tests/studio_model_logic.mjs drives it directly, and the screen only renders what it says.
   One look at a time: the four groups only sort the 83 preset tiles, and a pick is one whole tile. */
import { PORTRAIT_TILES } from "../../aurora/avatar/axes.generated";
import { LINES, NAMES, ORDER, SAY } from "./studioLines";

export type GroupKey = "outfits" | "hats" | "extras" | "faces";
export type SubKey = "outfits" | "hats" | "extras" | "eyes" | "mouths";
export interface Sub { key: SubKey; label?: string; refs: readonly string[] }
export interface Group { key: GroupKey; label: string; one: string; subs: readonly Sub[]; refs: readonly string[] }

const group = (key: GroupKey, label: string, one: string, subs: Sub[]): Group =>
  ({ key, label, one, subs, refs: subs.flatMap((s) => s.refs) });

export const GROUPS: readonly Group[] = [
  group("outfits", "Outfits", "outfit", [{ key: "outfits", refs: ORDER.outfits }]),
  group("hats", "Hats", "hat", [{ key: "hats", refs: ORDER.hats }]),
  group("extras", "Extras", "extra", [{ key: "extras", refs: ORDER.extras }]),
  group("faces", "Faces", "face", [
    { key: "eyes", label: "Eyes & lashes", refs: ORDER.eyes },
    { key: "mouths", label: "Mouths", refs: ORDER.mouths },
  ]),
];
export const ALL_LOOKS: readonly string[] = GROUPS.flatMap((g) => g.refs);

/** What a new Eyecon wears on the stage until the first tap. Keeping it is not a pick. */
export const STARTER = "mouth/soft";

const TILES = new Set(
  Object.entries(PORTRAIT_TILES).flatMap(([cat, ids]) => (ids as readonly string[]).map((id) => `${cat}/${id}`)),
);
/** A saved portrait is worn as a tile only if it is one of the library's tiles (fail closed). */
export const isTile = (ref: string | null | undefined): ref is string => !!ref && TILES.has(ref);

export const groupOf = (ref: string): Group | undefined => GROUPS.find((g) => g.refs.includes(ref));
const subOf = (ref: string): Sub | undefined => GROUPS.flatMap((g) => g.subs).find((s) => s.refs.includes(ref));

/* Each slot's screen centres on what its look changes: [x%, y%, scale] of the tile. Outfits keep
   the whole body; hats the top of the head; eyes the eye; mouths the mouth; each extra its item. */
type Frame = readonly [number, number, number];
const FRAME: Record<SubKey, Frame> = {
  outfits: [50, 54.5, 1.1], hats: [50, 33, 1.45], extras: [50, 50, 1.2], eyes: [50, 42, 1.4], mouths: [50, 67, 1.8],
};
const FRAME_ONE: Record<string, Frame> = {
  "topper/flower": [70, 66, 1.5],
  "accessory/bobaTea": [70, 52, 1.3], "accessory/jetpack": [70, 52, 1.3], "accessory/petSnail": [64, 72, 1.6],
  "accessory/goldChain": [50, 64, 1.3], "accessory/mustache": [50, 62, 1.7], "accessory/snorkel": [56, 34, 1.4],
  "accessory/headphones": [50, 44, 1.15], "accessory/balloon": [66, 36, 1.35], "accessory/magicWand": [34, 44, 1.35],
  "accessory/umbrella": [70, 30, 1.4], "accessory/fairyDust": [50, 50, 1.0], "accessory/fannyPack": [50, 72, 1.45],
  "accessory/earmuffs": [50, 50, 1.1], "accessory/sticker": [60, 36, 1.7], "accessory/bandage": [62, 34, 1.6],
};
export const frameOf = (ref: string): Frame => FRAME_ONE[ref] ?? FRAME[subOf(ref)?.key ?? "outfits"];

/* ── State ── */
export interface Roll { target: string; scope: "all" | GroupKey; hop: string; trail: string[] }
export interface StudioState {
  edit: boolean;
  /** The saved look, if it is a tile. */
  worn: string | null;
  /** Editing, and the saved look is not a tile (the default or an axis composite). */
  composite: boolean;
  pick: string | null;
  tab: GroupKey;
  swapUsed: boolean;
  roll: Roll | null;
  /** The last three rolled, newest first: a roll never repeats them. */
  recent: string[];
  error: boolean;
  needpick: boolean;
  saving: boolean;
  saved: boolean;
  line: string;
}

export function initStudio({ edit, portrait }: { edit: boolean; portrait: string | null | undefined }): StudioState {
  const worn = edit && isTile(portrait) ? portrait : null;
  return {
    edit, worn, composite: edit && !worn, pick: null,
    tab: (worn && groupOf(worn)?.key) || "outfits",
    swapUsed: false, roll: null, recent: [],
    error: false, needpick: false, saving: false, saved: false,
    line: edit ? SAY.OPEN_EDIT : SAY.OPEN_WELCOME,
  };
}

export type StudioAction =
  | { type: "pick"; ref: string }
  | { type: "tab"; key: GroupKey }
  | { type: "rollStart"; target: string; scope: "all" | GroupKey }
  | { type: "rollHop"; hop: string }
  | { type: "rollEnd" }
  | { type: "needpick" }
  | { type: "needpickEnd" }
  | { type: "save" }
  | { type: "saved" }
  | { type: "saveFailed" };

export const canSave = (s: StudioState): boolean => !!s.pick && s.pick !== s.worn;
const busy = (s: StudioState): boolean => s.saving || s.saved;

/* A pick. The visit's first pick in a group other than the look on the stage before it (the worn
   look counts; the starter and a composite never do) says goodbye to that look, once. */
function choose(s: StudioState, ref: string): StudioState {
  const before = s.pick ?? s.worn;
  const swap = !s.swapUsed && !!before && groupOf(before) !== groupOf(ref);
  return {
    ...s, pick: ref, error: false, needpick: false, swapUsed: s.swapUsed || swap,
    line: swap && before ? SAY.SWAP.replace("{old}", (NAMES[before] ?? before).toLowerCase()) : (LINES[ref] ?? ""),
  };
}

export function studioReducer(s: StudioState, a: StudioAction): StudioState {
  switch (a.type) {
    case "pick":
      return s.roll || busy(s) ? s : choose(s, a.ref);
    case "tab":
      return s.roll || s.tab === a.key ? s : { ...s, tab: a.key };
    case "rollStart":
      if (s.roll || busy(s)) return s;
      return {
        ...s, error: false, needpick: false,
        roll: { target: a.target, scope: a.scope, hop: "?", trail: [] },
        tab: groupOf(a.target)?.key ?? s.tab,
        recent: [a.target, ...s.recent].slice(0, 3),
      };
    case "rollHop":
      return s.roll ? { ...s, roll: { ...s.roll, trail: [s.roll.hop, ...s.roll.trail].slice(0, 3), hop: a.hop } } : s;
    case "rollEnd":
      return s.roll ? choose({ ...s, roll: null }, s.roll.target) : s;
    case "needpick":
      return canSave(s) || s.roll || busy(s) ? s : { ...s, needpick: true, line: SAY.NEED_PICK };
    case "needpickEnd":
      return s.needpick ? { ...s, needpick: false } : s;
    case "save":
      return !canSave(s) || s.roll || busy(s) ? s : { ...s, saving: true, error: false, needpick: false };
    case "saved":
      return s.saving ? { ...s, saving: false, saved: true, worn: s.pick, line: SAY.SAVED } : s;
    case "saveFailed":
      return s.saving ? { ...s, saving: false, error: true, line: SAY.ERROR } : s;
  }
}

/* ── What the screen shows ── */
/** The tile on the stage, or null when it draws the saved composite. */
export const shownRef = (s: StudioState): string | null =>
  s.roll ? s.roll.target : s.pick ?? s.worn ?? (s.composite ? null : STARTER);
/** The one look that is aria-checked: the pick, else the worn look, else none. */
export const checkedRef = (s: StudioState): string | null => s.pick ?? s.worn;

export type StageState = "load" | "roll" | "try" | "wear" | "none";
export function stageState(s: StudioState, loading = false): StageState {
  if (loading) return "load";
  if (s.roll) return "roll";
  if (s.pick && s.pick !== s.worn) return "try";
  if (s.pick || s.worn || s.composite) return "wear";
  return "none";
}
export const STATE_WORD: Record<StageState, string> = {
  load: "Loading", roll: "Rolling", try: "Trying on", wear: "Wearing", none: "Pick a look",
};
export const STATE_SR: Record<StageState, string> = {
  load: "Loading", roll: "Rolling the dice", try: "Trying on", wear: "Wearing now", none: "No look picked yet",
};

export function bannerName(s: StudioState): string {
  if (s.roll) return "???";
  if (s.pick || s.worn) return NAMES[(s.pick ?? s.worn) as string] ?? "";
  return s.composite ? "Your current look" : "Your Eyecon";
}
export function heroAlt(s: StudioState): string {
  const ref = s.pick ?? s.worn;
  return `Your Eyecon: ${ref ? NAMES[ref] : s.composite ? "your current look" : NAMES[STARTER]}`;
}

/** A tab's marks, spoken after its visible name and count. The screen builds the tab's name from
 *  its visible text plus these words (never an aria-label), so what is seen is what is said. */
export function tabMarks(g: Group, s: StudioState): string {
  let marks = "";
  if (s.pick && s.pick !== s.worn && groupOf(s.pick) === g) marks += `, trying on ${NAMES[s.pick]}`;
  if (s.worn && groupOf(s.worn) === g) marks += `, wearing ${NAMES[s.worn]}`;
  return marks;
}
export const tabLabel = (g: Group, s: StudioState): string => `${g.label} ${g.refs.length} looks${tabMarks(g, s)}`;
export const slotLabel = (ref: string, s: StudioState): string =>
  NAMES[ref] + (ref === s.worn ? ", wearing now" : ref === s.pick ? ", trying on" : "");
export const randomLabel = (g: Group): string => `Random ${g.one}`;

export function goLabel(s: StudioState): string {
  if (s.saving) return "Saving…";
  if (s.saved) return "Locked in";
  if (s.needpick && !canSave(s)) return "Pick a look first";
  if (s.error) return "Try again";
  return "That's the one";
}
export const goHint = (s: StudioState): string => (s.edit ? "Wear this look" : "Wear this look and continue");

/* ── The roll ── */
export const ROLL_HOPS = 10;
/** A random look from `pool`: never the pick, the worn look, the one on stage or the last three rolled. */
export function pickRoll(pool: readonly string[], s: StudioState, rand: () => number = Math.random): string {
  const shown = shownRef(s);
  const no = new Set([s.pick, s.worn, shown, ...s.recent].filter(Boolean));
  let from = pool.filter((r) => !no.has(r));
  if (!from.length) from = pool.filter((r) => r !== shown);
  if (!from.length) from = [...pool];
  return from[Math.min(from.length - 1, Math.floor(rand() * from.length))] as string;
}
/** Hop i (1-based) walks the target's group and lands on the target at hop ROLL_HOPS. */
export function hopAt(target: string, i: number): string {
  const refs = groupOf(target)?.refs ?? [target];
  const len = refs.length;
  return refs[(refs.indexOf(target) - ROLL_HOPS + i + len * 4) % len] as string;
}
/** The wait after hop i: it slows onto the pick, and never hops more than ten times a second. */
export const hopDelay = (i: number): number => 100 + 160 * (i / ROLL_HOPS) ** 3;

export function rollAnnouncement(s: StudioState): string {
  const ref = s.pick as string;
  return `Surprise! Trying on ${NAMES[ref]}, in ${groupOf(ref)?.label}. ${s.line}`;
}
