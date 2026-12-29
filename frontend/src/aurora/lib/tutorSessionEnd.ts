/* Pure decision rule for POST /api/end-session — "should this tutor conversation be logged,
   and with what payload." Extracted out of Tutor.tsx so the completed-exchange / fire-once
   rule is unit-testable without mounting the screen (see
   frontend/tests/tutor_end_session_logic.mjs). Dependency-free at runtime, like
   tutorSessions.ts: the only import is an `import type`, which Node's type-stripping erases
   before it ever tries to resolve the specifier. That matters here specifically — this module
   cannot import tutorSessions.deriveTopic as a VALUE and still run standalone under the test
   harness (Node's ESM loader requires a real file extension to resolve a relative import that
   pulls in a value, e.g. "./tutorSessions.ts", but tsconfig's `moduleResolution: "bundler"`
   rejects that same ".ts"-suffixed specifier in application source without
   `allowImportingTsExtensions`, which this project does not set). See firstUserMessageTopic.

   A conversation "ends" when the student leaves /chat or starts a different one mid-thread
   (design doc §6.2a). Both call this with the OUTGOING thread; a null return means don't fire
   the fetch at all. */
import type { StoredMessage } from "./tutorSessions";

export interface EndSessionMessage { role: "user" | "assistant"; content: string }
export interface EndSessionPayload {
  messages: EndSessionMessage[];
  topic: string;
  token_count: number;
}

/* Mirrors tutorSessions.deriveTopic exactly — first user message, whitespace-collapsed, a
   60-char cap with an ellipsis — so the consultation label staff see is byte-for-byte the
   label already shown on the student's own recent-conversations list (design doc §6.2b: the
   two are meant to read identically). Kept as a private duplicate rather than an import; see
   the module comment above. Change this alongside deriveTopic if that rule ever changes. */
function firstUserMessageTopic(messages: StoredMessage[]): string {
  const first = messages.find((m) => m.type === "user");
  const t = (first?.text ?? "").trim().replace(/\s+/g, " ");
  if (!t) return "New chat";
  return t.length > 60 ? t.slice(0, 59).trimEnd() + "…" : t;
}

/* A browser refuses a `keepalive` body over 64 KiB and sends nothing, so a long conversation was
   the one that never saved. The server keeps the label and the last reply, so what goes is the
   oldest messages. The budget leaves room for the topic and the JSON around the messages; the
   newest two always go, and at the server's own 8000-character limit they fit even in Chinese. */
const BODY_BUDGET = 56 * 1024;
const MAX_CONTENT = 8000;

function newestThatFit(messages: EndSessionMessage[]): EndSessionMessage[] {
  const bytes = new TextEncoder();
  let left = BODY_BUDGET;
  let from = messages.length;
  while (from > 0) {
    left -= bytes.encode(JSON.stringify(messages[from - 1])).length + 1;
    if (left < 0 && messages.length - from >= 2) break;
    from -= 1;
  }
  return messages.slice(from);
}

/**
 * `alreadySent` is the caller's own fire-once flag (a ref in Tutor.tsx) — this function stays
 * pure and never remembers state itself, so a strict-mode double-invoke or an extra render
 * can't make it forget.
 *
 * `baselineCount` guards a second, distinct way to double-log: resumeSession loads an
 * already-persisted conversation, whose messages already satisfy the completed-exchange check
 * below by construction — so leaving immediately without adding anything would otherwise write
 * a full duplicate row for content nothing new happened to, inflating the consultation-label
 * counts staff read as distinct genuine asks. The caller passes the resumed thread's starting
 * length; a thread that hasn't grown past it has nothing new to log. Defaults to 0, which never
 * blocks a conversation that was never resumed.
 *
 * A thread is loggable once it has a completed exchange: a non-empty user message AND a
 * non-empty assistant one. The empty-string check is load-bearing, not belt-and-braces —
 * Tutor.tsx's sendMessage pushes the assistant bubble with `content: ""` the instant streaming
 * starts, before any text has arrived, so an "ai" entry existing is not on its own proof of a
 * reply; navigating away mid-stream must not log a half-finished thread. Nor is a reply that
 * failed: that text is the app saying it could not reach the service.
 *
 * No token-usage figure is available client-side (the SSE stream carries text only), so
 * token_count is always 0 — the same literal the pre-Aurora caller sent, and the server's own
 * default.
 */
export function endSessionPayload(
  messages: StoredMessage[],
  alreadySent: boolean,
  baselineCount = 0,
): EndSessionPayload | null {
  if (alreadySent) return null;
  if (messages.length <= baselineCount) return null;

  const hasUserReply = messages.some((m) => m.type === "user" && m.text.trim().length > 0);
  const hasAssistantReply = messages.some((m) => m.type === "ai" && m.ending !== "failed" && m.text.trim().length > 0);
  if (!hasUserReply || !hasAssistantReply) return null;

  return {
    messages: newestThatFit(messages.map((m): EndSessionMessage => ({
      role: m.type === "ai" ? "assistant" : "user",
      content: m.text.slice(0, MAX_CONTENT),
    }))),
    topic: firstUserMessageTopic(messages),
    token_count: 0,
  };
}
