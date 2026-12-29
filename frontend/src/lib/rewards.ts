/* What goes with every reward this page sends, so the server can pay the right student once
 * (tools/api/sent.py). Pinned by tests/reward_replay_logic.mjs. */

/** How long an unsent reward waits on this device. The server knows a repeat for the student's last
 *  few dozen saves, so an old one could be paid twice. public/sw.js holds the same number. */
export const REWARD_KEPT_MS = 24 * 60 * 60 * 1000;

export interface OwnReward { receipt: string; student_id: string }

/** `crypto.randomUUID` exists only on https and localhost. */
export const oneTimeId = (): string =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;

/** Name a reward's student and give it an id. One that has an id keeps it: a retry is the same reward. */
export function ownReward<T extends object>(reward: T, studentId: string): T & OwnReward {
  return { ...reward, receipt: (reward as Partial<OwnReward>).receipt ?? oneTimeId(), student_id: studentId };
}

/** Ask the service worker to send what is waiting. Background sync does it unasked, but Safari and
 *  Firefox have none, and a reward kept for one student goes out when they are signed in again. */
export function sendWaitingRewards(): void {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage("send-waiting-rewards")).catch(() => {});
}

/** A charge on the way out of a page. Names its student, so a tab left open never charges the next one. */
export function sendForfeit(path: string, studentId: string | undefined): void {
  navigator.sendBeacon?.(path, new Blob([JSON.stringify({ student_id: studentId })], { type: "application/json" }));
}
