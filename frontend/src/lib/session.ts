/* The session's small rules, kept pure so tests/session_logic.mjs can pin them.
 *
 * The cookie is HttpOnly, so only the server can say who is signed in, and a server that is slow,
 * down, rate limiting or out of reach has not said anything. Reading silence as "signed out" once
 * wiped a student's saved consult over one bad minute of hospital wifi. */

export type SessionReply<T> = { kind: "in"; me: T } | { kind: "out" } | { kind: "unknown" };

/** Ask who is signed in. Only a 401 or 403 means nobody: a timeout, any other status, and a 200
 *  that isn't ours (a wifi login page answers with HTML) are all "unknown". */
export async function askSession<T extends { student_id: string }>(
  timeoutMs: number, fetcher: typeof fetch = fetch,
): Promise<SessionReply<T>> {
  try {
    const res = await fetcher("/api/auth/me", { credentials: "include", signal: AbortSignal.timeout(timeoutMs) });
    if (res.status === 401 || res.status === 403) return { kind: "out" };
    if (!res.ok) return { kind: "unknown" };
    const me = (await res.json()) as T | null;
    return me?.student_id ? { kind: "in", me } : { kind: "unknown" };
  } catch {
    return { kind: "unknown" };
  }
}

/** Two quick tries, as long as the first screen can reasonably wait; the later ones are patient. */
export const askTimeout = (failures: number): number => (failures < 2 ? 4000 : 15_000);

/** How long to wait after the nth failure in a row: 1.5 s, 4.5 s, 13.5 s, then every 40 s. */
export const askAgainIn = (failures: number): number => Math.min(40_000, 1500 * 3 ** (failures - 1));

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** End the session on the server, trying three times. True only when the server says it did:
 *  the cookie is cleared by that reply and nothing else. */
export async function endSession(
  fetcher: typeof fetch = fetch, sleep: (ms: number) => Promise<void> = wait,
): Promise<boolean> {
  for (const pause of [0, 1000, 2500]) {
    if (pause) await sleep(pause);
    try {
      const res = await fetcher("/api/auth/logout", {
        method: "POST", credentials: "include", signal: AbortSignal.timeout(6000),
      });
      if (res.ok && (await res.json())?.ok === true) return true;
    } catch { /* no answer: try again */ }
  }
  return false;
}

/** Has another tab signed this account out, or somebody else in? `saved` is the identity all tabs
 *  share, `mine` the one this tab was drawn for. The cookie is shared too, so whatever this tab sent
 *  from then on would be done in the next student's name. */
export function accountChanged(mine: string | undefined, saved: string | null): boolean {
  if (!mine) return false;
  try {
    return (JSON.parse(saved || "null")?.studentId ?? null) !== mine;
  } catch {
    return false;
  }
}

/** May a new day interrupt what is on screen? Coming back to the app and changing page are natural
 *  breaks. A clock tick is not, so it waits until nobody has touched the screen for five minutes. A live
 *  consult or flashcard round is never interrupted: leaving one costs Lumens. */
export function newDayMayShow(why: "back" | "page" | "tick", live: boolean, idleMs: number): boolean {
  if (live) return false;
  return why !== "tick" || idleMs >= 5 * 60_000;
}
