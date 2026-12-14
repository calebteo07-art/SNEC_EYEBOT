/* Sound for the Crafted toy system (docs/design-locks.md, 2026-12-14).
 *
 * OFF by default. One opt-in ("Sound and vibration") persisted in localStorage, read through
 * useSyncExternalStore so every toggle on the page agrees. The same opt-in gates vibration (haptics.ts). Sounds are synthesised with Web
 * Audio (no files, no loops, nothing that plays before the student opts in) and are never
 * the only carrier of meaning: every cue rides on a visible state change.
 *
 * Kept free of React and the DOM at import time so the logic harness can drive it in Node. */

export type Cue = "tap" | "correct" | "reward";

export const SOUND_KEY = "eyebot_sound";
const EVENT = "eyebot:sound";

/* Each note: [frequency Hz, start s, length s]. Short, soft, rising: a tick, a two-note
   "yes", a small fanfare. Peak gain stays low so a classroom is not startled. */
const NOTES: Record<Cue, ReadonlyArray<readonly [number, number, number]>> = {
  tap: [[880, 0, 0.05]],
  correct: [[784, 0, 0.09], [1175, 0.08, 0.14]],
  reward: [[784, 0, 0.1], [988, 0.09, 0.1], [1175, 0.18, 0.1], [1568, 0.27, 0.22]],
};
const PEAK: Record<Cue, number> = { tap: 0.035, correct: 0.06, reward: 0.07 };

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // Safari private mode and sandboxed frames throw on access
  }
}

export function isSoundOn(): boolean {
  return storage()?.getItem(SOUND_KEY) === "on";
}

export function setSoundOn(on: boolean): void {
  const s = storage();
  try {
    if (on) s?.setItem(SOUND_KEY, "on");
    else s?.removeItem(SOUND_KEY);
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

/** Play a cue's sound, if the student opted in. Safe to call from any handler. */
export function playSound(name: Cue): void {
  if (isSoundOn()) playTone(name);
}

function playTone(name: Cue): void {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + 0.005;
  for (const [freq, start, len] of NOTES[name]) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    // 8 ms attack then an exponential tail: soft, with no click at either end.
    gain.gain.setValueAtTime(0.0001, t0 + start);
    gain.gain.exponentialRampToValueAtTime(PEAK[name], t0 + start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + start + len);
    osc.connect(gain).connect(ac.destination);
    osc.start(t0 + start);
    osc.stop(t0 + start + len + 0.02);
  }
}
