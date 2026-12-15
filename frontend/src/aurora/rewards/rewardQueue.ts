/* The reward queue's two rules, kept pure so the logic harness can hold them
 * (frontend/tests/reward_queue_logic.mjs):
 *
 *   1. a reward is queued once, however many times it is granted;
 *   2. one reward shows at a time, and none opens while a screen is holding the queue.
 *
 * A hold is how a screen keeps a ceremony from landing on top of something the student is in
 * the middle of. The Tutor holds while a reply is being written, so the "first question"
 * reward waits for the answer instead of covering it (Tutor lock, 2026-12-15). */

export function queueReward<T extends { id: string }>(queue: T[], reward: T): T[] {
  return queue.some((r) => r.id === reward.id) ? queue : [...queue, reward];
}

/** The reward to open now, or null: one is already showing, a screen is holding, or none waits. */
export function nextReward<T>(queue: T[], showing: T | null, holds: number): T | null {
  if (showing || holds > 0 || queue.length === 0) return null;
  return queue[0];
}
