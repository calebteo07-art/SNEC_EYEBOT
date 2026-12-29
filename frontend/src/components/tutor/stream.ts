/* Reading a tutor reply off the wire. Pure: a stream in, words and an ending out, so the logic
 * harness drives it in Node (frontend/tests/tutor_stream_logic.mjs). */

/** "cut": some words arrived and the rest never will. "failed": nothing useful arrived. */
export type ReplyEnding = "whole" | "cut" | "failed";

/** Reads to the end and never throws. `onText` gets the whole reply so far, each time it grows.
 *  A reply is whole only when the server finishes it: a connection that closes early looks like
 *  a normal end from here, and half an answer must not be read as the answer. */
export async function readReply(
  body: ReadableStream<Uint8Array>,
  onText: (text: string) => void,
): Promise<{ text: string; ending: ReplyEnding }> {
  let text = "";
  let finished = false;
  let cut = false;
  let failed = false;
  try {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (!finished) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const data = line.slice(6);
        if (data === "[DONE]") { finished = true; break; }
        try {
          const event = JSON.parse(data) as { text?: string; cut_off?: boolean; failed?: boolean };
          if (event.cut_off) cut = true;
          if (event.failed) failed = true;
          if (event.text) {
            text += event.text;
            onText(text);
          }
        } catch { /* skip malformed SSE */ }
      }
    }
  } catch { /* the connection dropped: `finished` says so */ }
  if (failed || !text.trim()) return { text, ending: "failed" };
  return { text, ending: finished && !cut ? "whole" : "cut" };
}
