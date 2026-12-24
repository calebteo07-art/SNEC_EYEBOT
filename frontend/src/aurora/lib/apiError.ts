// frontend/src/aurora/lib/apiError.ts
/* What a student is told when a call to our API fails, anywhere in the app. Pure — no
   React, no DOM.

   Caleb (2026-08-04): "if got api error for all app features, tell student to reload page."
   Before this, every feature invented its own dead end — "Please try again", "check your
   connection", "keep going" — and Home and the League had no error state at all, so a
   failed read painted zeros and an empty ladder. None of them named the move that actually
   clears the common causes (an expired cookie held in memory, a stale TanStack cache, a
   dropped SSE proxy): reload the page.

   HARD RULE: a message built here names the failed READ, then instructs the reload.
   Enforced by frontend/tests/api_error_logic.mjs.

   NOT for the OSCE handover submit — see submitError.ts. A reload there discards the
   handover the student just typed, so that surface keeps its own "nothing is lost, submit
   again" copy on purpose. */

/** The one sentence. Every API-failure message in the student app ends with it. */
export const RELOAD_INSTRUCTION = "Reload the page to try again.";

/** Used when a surface can't name what broke — an instruction with no subject reads as a
 *  fragment, and a bare instruction never says whose fault it was. */
const GENERIC_CAUSE = "Something went wrong on our end.";

/** Strip a trailing instruction so wrapping an already-wrapped message is a no-op. */
const TRAILING_INSTRUCTION = /\s*Reload the page to try again\.?\s*$/i;

/**
 * @param cause One sentence naming the read that failed ("Could not load patients").
 *              Blank/omitted falls back to a generic — never an empty string.
 */
export function apiErrorMessage(cause?: string | null): string {
  const body = (cause ?? "").replace(TRAILING_INSTRUCTION, "").trim().replace(/\.{2,}$/, ".")
    || GENERIC_CAUSE;
  const punctuated = /[.!?…]$/.test(body) ? body : `${body}.`;
  return `${punctuated} ${RELOAD_INSTRUCTION}`;
}

/**
 * Why the server refused this call (a 403's `detail`), or null for any other response.
 *
 * A refusal is not an outage: reloading cannot fix it, so a surface shows this INSTEAD of an
 * apiErrorMessage. It is what a student sees when they are taken off the approved list while
 * the app is open. Reads the body, so call it only on a response you will not use.
 */
export async function refusalReason(res: Response): Promise<string | null> {
  if (res.status !== 403) return null;
  const body = (await res.json().catch(() => null)) as { detail?: unknown } | null;
  return typeof body?.detail === "string" && body.detail.trim() ? body.detail : null;
}
