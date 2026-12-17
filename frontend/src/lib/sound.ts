/* Game sounds (docs/design-locks.md, "Full arcade" amendment 2026-12-14).
 *
 * ON by default: my call, reversing the Phase 0 opt-in. One switch ("Game sounds", in the
 * account menu) persisted in localStorage and read through useSyncExternalStore so every
 * toggle on the page agrees. The same switch gates vibration (haptics.ts). Sounds are
 * synthesised with Web Audio (no files, no loops) and only ever follow a tap, which is also
 * what the browser's autoplay rule requires. They are never the only carrier of meaning:
 * every cue rides on a visible state change.
 *
 * Kept free of React and the DOM at import time so the logic harness can drive it in Node. */

export type Cue = "tap" | "correct" | "miss" | "reward" | "coin";
/** The League's two stings (Starlane Duel lock). They ride on an animation, not a tap, so they
 *  carry no buzz and stay out of Cue and the vibration table: play them with playSound. */
export type Sting = "clash" | "warp";

export const SOUND_KEY = "eyebot_sound";
const EVENT = "eyebot:sound";

/* Each note: [frequency Hz, start s, length s]. Short, soft, rising: a tick, a two-note
   "yes", a small fanfare. Peak gain stays low so a classroom is not startled. */
const NOTES: Record<Cue | Sting, ReadonlyArray<readonly [number, number, number]>> = {
  tap: [[880, 0, 0.05]],
  correct: [[784, 0, 0.09], [1175, 0.08, 0.14]],
  miss: [[392, 0, 0.1], [330, 0.09, 0.16]], // two soft notes falling: a miss, never a buzzer
  reward: [[784, 0, 0.1], [988, 0.09, 0.1], [1175, 0.18, 0.1], [1568, 0.27, 0.22]],
  coin: [[1319, 0, 0.05], [1760, 0.06, 0.05], [2093, 0.12, 0.09]], // Lumens landing in the HUD
  // The VS lands: three low notes falling fast, one short hit rather than a tune.
  clash: [[196, 0, 0.07], [131, 0.04, 0.1], [98, 0.08, 0.2]],
  // A ship crosses the warp line: a quick rising run that ends on a held top note.
  warp: [[392, 0, 0.07], [523, 0.05, 0.07], [659, 0.1, 0.07], [784, 0.15, 0.07], [1047, 0.2, 0.18]],
};
// Neither sting is louder than the reward fanfare, the loudest cue there was.
const PEAK: Record<Cue | Sting, number> = {
  tap: 0.035, correct: 0.06, miss: 0.05, reward: 0.07, coin: 0.045, clash: 0.06, warp: 0.05,
};

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // Safari private mode and sandboxed frames throw on access
  }
}

/** On unless the student switched it off ("off" is the only value that silences). */
export function isSoundOn(): boolean {
  return storage()?.getItem(SOUND_KEY) !== "off";
}

export function setSoundOn(on: boolean): void {
  const s = storage();
  try {
    s?.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {
    /* quota or privacy mode: the toggle still works for this page */
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

/** For useSyncExternalStore: fires on this tab's toggles and on other tabs' storage writes. */
export function subscribeSound(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === SOUND_KEY || e.key === null) onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Play a cue's sound unless the student switched sounds off. Call it from a tap handler.
 *  `step` raises it by that many semitones: the flashcards combo climbs a scale. */
export function playSound(name: Cue | Sting, step = 0): void {
  if (isSoundOn()) playTone(name, step);
}

function playTone(name: Cue | Sting, step: number): void {
  const pitch = Math.pow(2, Math.max(0, Math.min(12, step)) / 12);
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + 0.005;
  for (const [freq, start, len] of NOTES[name]) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.value = freq * pitch;
    // 8 ms attack then an exponential tail: soft, with no click at either end.
    gain.gain.setValueAtTime(0.0001, t0 + start);
    gain.gain.exponentialRampToValueAtTime(PEAK[name], t0 + start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + start + len);
    osc.connect(gain).connect(ac.destination);
    osc.start(t0 + start);
    osc.stop(t0 + start + len + 0.02);
  }
}
