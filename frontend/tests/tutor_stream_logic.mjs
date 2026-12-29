/* Reading a tutor reply off the wire, and knowing how it ended.
   Run: node --experimental-strip-types frontend/tests/tutor_stream_logic.mjs

   A reply cut off half way used to be saved and read as the answer: the screen never looked at
   whether the server had finished. A reply is whole only when the server says so. */
import assert from "node:assert";
import { readReply } from "../src/components/tutor/stream.ts";

const say = (o) => `data: ${JSON.stringify(o)}\n\n`;
const DONE = "data: [DONE]\n\n";
/** A response body that arrives in these pieces, and then ends or drops. */
const body = (pieces, drops = false) => new ReadableStream({
  async start(c) {
    for (const p of pieces) c.enqueue(typeof p === "string" ? new TextEncoder().encode(p) : p);
    await new Promise((r) => setTimeout(r));
    if (drops) c.error(new Error("connection reset"));
    else c.close();
  },
});
const read = async (...args) => {
  const seen = [];
  const got = await readReply(body(...args), (t) => seen.push(t));
  return { ...got, seen };
};

let r = await read([say({ text: "It bends " }), say({ text: "light." }), DONE]);
assert.deepStrictEqual(r, { text: "It bends light.", ending: "whole", seen: ["It bends ", "It bends light."] });

// The three ways half a reply arrives.
for (const [how, args] of [
  ["the server says so", [[say({ text: "Drain the " }), say({ cut_off: true }), DONE]]],
  ["the connection closes early", [[say({ text: "Drain the " })]]],
  ["the connection drops", [[say({ text: "Drain the " })], true]],
]) {
  r = await read(...args);
  assert.strictEqual(r.ending, "cut", `cut off, because ${how}`);
  assert.strictEqual(r.text, "Drain the ", "the words that did arrive are kept");
}

// Nothing useful arrived.
r = await read([say({ text: "I'm having trouble.", failed: true }), DONE]);
assert.deepStrictEqual([r.ending, r.text], ["failed", "I'm having trouble."]);
for (const args of [[[DONE]], [[]], [[], true]]) {
  assert.strictEqual((await read(...args)).ending, "failed", "an empty reply is a failed one, never a blank answer");
}

// The wire splits anywhere: inside a line, and inside one character.
const bytes = new TextEncoder().encode(say({ text: "💭 What next?" }) + DONE);
r = await read([...bytes].map((b) => new Uint8Array([b])));
assert.deepStrictEqual([r.text, r.ending], ["💭 What next?", "whole"]);
r = await read(["data: {broken\n\n", say({ text: "Fine." }), DONE]);
assert.deepStrictEqual([r.text, r.ending], ["Fine.", "whole"], "a line that is not JSON is skipped");

console.log("PASS: a tutor reply is whole only when the server finishes it");
