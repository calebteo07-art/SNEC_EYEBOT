/* One call for layered feedback (research: visual + optional sound + haptic, scaled to the
 * moment): a tick for taps, a two-note "yes" for a correct answer, a fanfare for rewards.
 * Both halves are off until the student opts in. */
import { haptic } from "./haptics.ts";
import { playSound, type Cue } from "./sound.ts";

export type { Cue };

export function cue(name: Cue): void {
  playSound(name);
  haptic(name);
}
