/* One call for layered feedback (research: visual + optional sound + haptic, scaled to the
 * moment): a tick for taps, a two-note "yes" for a correct answer, a fanfare for rewards,
 * three bright blips as Lumens land. Both halves follow the one "Game sounds" switch. */
import { haptic } from "./haptics.ts";
import { playSound, type Cue } from "./sound.ts";

export type { Cue };

export function cue(name: Cue, step = 0): void {
  playSound(name, step);
  haptic(name);
}
