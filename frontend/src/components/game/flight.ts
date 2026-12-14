/* Lumens in flight (Full arcade amendment, docs/design-locks.md 2026-12-14).
 *
 * A reward is a little show: coins leave the thing that paid them and land in the HUD
 * counter. This is the bus between the two, kept free of React and the DOM so the logic
 * harness can drive it in Node. The layer that draws the coins subscribes; anything that
 * pays calls flyLumens() from its SUCCESS callback, never from render, so a re-render or a
 * repeat claim cannot pay twice. */

export interface Flight {
  /** Viewport centre of the thing that paid. */
  x: number;
  y: number;
  /** What it paid, in Lumens. Decides how many coins fly (5 to 10). */
  amount: number;
}

type Listener = (f: Flight) => void;
const listeners = new Set<Listener>();

export function subscribeFlight(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Coins for a payout: enough to read as a burst, never so many the phone drops frames. */
export function coinCount(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.min(10, Math.max(5, Math.round(amount / 8)));
}

/** Returns how many listeners drew it (0 when no HUD is mounted, which is not an error). */
export function flyLumens(flight: Flight): number {
  if (coinCount(flight.amount) === 0) return 0;
  for (const fn of listeners) fn(flight);
  return listeners.size;
}
