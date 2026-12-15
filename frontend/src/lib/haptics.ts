/* Light vibration for the Crafted toy system: gated on the same switch as sound
 * (lib/sound.ts), skipped under reduced motion, and a silent no-op where the Vibration API
 * is missing (iOS Safari, desktop). Never the only carrier of meaning. */
import { isSoundOn, type Cue } from "./sound.ts";

/* navigator.vibrate patterns, ms. Android Chrome honours them; iOS Safari has no API. */
export const VIBRATION: Record<Cue, number | number[]> = {
  tap: 8,
  correct: [12, 40, 12],
  miss: [30],
  reward: [20, 60, 20, 60, 40],
  coin: [10, 30, 10],
};

function reducedMotion(): boolean {
  if (typeof window === "undefined") return true;
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true ||
    document.documentElement.dataset.motion === "reduce"
  );
}

/** Vibrate for a cue unless sounds are switched off. Returns whether a pattern was sent. */
export function haptic(name: Cue): boolean {
  if (!isSoundOn() || reducedMotion()) return false;
  const nav = typeof navigator === "undefined" ? null : navigator;
  if (!nav || typeof nav.vibrate !== "function") return false;
  try {
    return nav.vibrate(VIBRATION[name]);
  } catch {
    return false;
  }
}
