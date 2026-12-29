/* The session's rules (src/lib/session.ts): who counts as signed out, when to ask again, when a
 * sign-out is real, and when a new day may take the screen. */
import assert from "node:assert/strict";
import { accountChanged, askAgainIn, askSession, askTimeout, endSession, newDayMayShow } from "../src/lib/session.ts";

const reply = (status, body) => async () => ({
  status, ok: status >= 200 && status < 300,
  json: async () => { if (body === undefined) throw new SyntaxError("not JSON"); return body; },
});
const ask = async (fetcher) => (await askSession(50, fetcher)).kind;

assert.equal(await ask(reply(200, { student_id: "S001" })), "in");
for (const s of [401, 403]) assert.equal(await ask(reply(s, {})), "out", `${s} is the server saying nobody is signed in`);
for (const s of [404, 408, 429, 500, 502, 503, 504]) assert.equal(await ask(reply(s, {})), "unknown", `${s} says nothing about the session`);
assert.equal(await ask(reply(200)), "unknown", "a wifi login page answers 200 with HTML");
assert.equal(await ask(reply(200, null)), "unknown");
assert.equal(await ask(reply(200, {})), "unknown");
assert.equal(await ask(async () => { throw new TypeError("Failed to fetch"); }), "unknown", "offline");
const awake = setTimeout(() => {}, 5000); // AbortSignal.timeout alone lets Node exit mid-await
assert.equal(await ask((_u, { signal }) => new Promise((_r, no) => signal.addEventListener("abort", () => no(signal.reason)))), "unknown", "a hung server");
clearTimeout(awake);

// Two quick tries, then patient ones; the wait grows and stops growing.
assert.deepEqual([0, 1, 2, 9].map(askTimeout), [4000, 4000, 15_000, 15_000]);
assert.deepEqual([1, 2, 3, 4, 20].map(askAgainIn), [1500, 4500, 13_500, 40_000, 40_000]);

// A tab left open while another one changes the account must not act for the next student.
const savedAs = (studentId) => JSON.stringify({ studentId, role: "student" });
assert.equal(accountChanged("ann", savedAs("ben")), true, "somebody else signed in");
assert.equal(accountChanged("ann", null), true, "signed out in another tab");
assert.equal(accountChanged("ann", savedAs("ann")), false, "the same student, saved again");
assert.equal(accountChanged(undefined, savedAs("ben")), false, "the sign-in screen has nothing to lose");
assert.equal(accountChanged("ann", "{oops"), false, "unreadable is not a sign-out");

// Sign-out: only the server's own { ok: true } counts.
const outWith = async (...replies) => {
  let calls = 0;
  const waits = [];
  const ok = await endSession((...a) => replies[Math.min(calls++, replies.length - 1)](...a), async (ms) => { waits.push(ms); });
  return { ok, calls, waits };
};
assert.deepEqual(await outWith(reply(200, { ok: true })), { ok: true, calls: 1, waits: [] });
assert.deepEqual(await outWith(reply(503, {}), reply(200, { ok: true })), { ok: true, calls: 2, waits: [1000] });
assert.deepEqual(await outWith(reply(500, {})), { ok: false, calls: 3, waits: [1000, 2500] });
assert.equal((await outWith(reply(200))).ok, false, "HTML from a wifi login page did not sign anyone out");
assert.equal((await outWith(async () => { throw new TypeError("offline"); })).ok, false);

// A new day: at a natural break, or after five quiet minutes, and never over a live round.
for (const why of ["back", "page", "tick"]) assert.equal(newDayMayShow(why, true, 9e9), false, `${why}: a live round is never interrupted`);
assert.equal(newDayMayShow("back", false, 0), true);
assert.equal(newDayMayShow("page", false, 0), true);
assert.equal(newDayMayShow("tick", false, 299_999), false, "someone may still be reading");
assert.equal(newDayMayShow("tick", false, 300_000), true);

console.log("session_logic: all passed");
