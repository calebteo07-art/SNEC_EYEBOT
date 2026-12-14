/* Sound + vibration switch (Full arcade amendment, docs/design-locks.md 2026-12-14).
   Run: node --experimental-strip-types frontend/tests/craft_sound_logic.mjs

   The invariant: a fresh profile has game sounds ON, turning them off survives a reload and
   really turns both halves off (the vibration too), and turning them back on sticks. */
import assert from "node:assert";

/* A minimal browser: localStorage, events, matchMedia, vibrate and a recording AudioContext. */
const store = new Map();
const listeners = new Map();
const vibrations = [];
let oscillators = 0;
let reduce = false;
class FakeParam { setValueAtTime() {} exponentialRampToValueAtTime() {} }
class FakeAudioContext {
  state = "running";
  currentTime = 0;
  destination = {};
  createOscillator() { oscillators++; return { frequency: { value: 0 }, connect: (g) => g, start() {}, stop() {} }; }
  createGain() { return { gain: new FakeParam(), connect: (d) => d }; }
  resume() { return Promise.resolve(); }
}
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.window = {
  AudioContext: FakeAudioContext,
  matchMedia: () => ({ matches: reduce }),
  addEventListener: (t, f) => listeners.set(t, [...(listeners.get(t) ?? []), f]),
  removeEventListener: (t, f) => listeners.set(t, (listeners.get(t) ?? []).filter((g) => g !== f)),
  dispatchEvent: (e) => { for (const f of listeners.get(e.type) ?? []) f(e); return true; },
};
globalThis.document = { documentElement: { dataset: {} } };
Object.defineProperty(globalThis, "navigator", {
  value: { vibrate: (p) => { vibrations.push(p); return true; } },
  configurable: true,
});

const { isSoundOn, setSoundOn, subscribeSound, SOUND_KEY } = await import("../src/lib/sound.ts");
const { haptic } = await import("../src/lib/haptics.ts");
const { cue } = await import("../src/lib/feedback.ts");

// On by default: a fresh profile hears the reward and feels it.
assert.strictEqual(isSoundOn(), true, "sound is on by default");
cue("reward");
assert.strictEqual(oscillators, 4, "the reward cue is four notes");
assert.deepStrictEqual(vibrations.at(-1), [20, 60, 20, 60, 40], "and one buzz pattern");

// Turning it off persists under the documented key and notifies subscribers.
let notified = 0;
const unsubscribe = subscribeSound(() => notified++);
setSoundOn(false);
assert.strictEqual(store.get(SOUND_KEY), "off", "the opt-out is persisted");
assert.strictEqual(isSoundOn(), false, "a reload reads it back");
assert.strictEqual(notified, 1, "toggles notify the page");
const before = [oscillators, vibrations.length];
cue("tap");
cue("coin");
assert.deepStrictEqual([oscillators, vibrations.length], before, "silent after opting out");

// Turning it back on sticks, and a profile that opted in under the old default stays on.
setSoundOn(true);
assert.strictEqual(store.get(SOUND_KEY), "on", "opting back in is persisted");
assert.strictEqual(isSoundOn(), true);
assert.strictEqual(notified, 2);
cue("correct");
assert.strictEqual(oscillators, before[0] + 2, "the correct cue is two notes");
assert.deepStrictEqual(vibrations.at(-1), [12, 40, 12], "and one short double buzz");

// Reduced motion keeps the sound but drops the vibration.
reduce = true;
assert.strictEqual(haptic("tap"), false, "no vibration under reduced motion");
reduce = false;
document.documentElement.dataset.motion = "reduce";
assert.strictEqual(haptic("tap"), false, "the in-app reduce-motion toggle counts too");
document.documentElement.dataset.motion = "";

// Another tab's write is picked up; an unrelated key is not.
window.dispatchEvent({ type: "storage", key: "something_else" });
assert.strictEqual(notified, 2, "unrelated storage writes are ignored");
window.dispatchEvent({ type: "storage", key: SOUND_KEY });
assert.strictEqual(notified, 3, "the sound key from another tab notifies");
unsubscribe();
setSoundOn(false);
assert.strictEqual(notified, 3, "unsubscribe stops notifications");
setSoundOn(true);

// No Vibration API (iOS Safari): a silent no-op, not a throw.
Object.defineProperty(globalThis, "navigator", { value: {}, configurable: true });
assert.strictEqual(haptic("reward"), false, "missing API is a no-op");

console.log("PASS: craft sound + haptics switch (on by default, opt-out persisted, gated)");
