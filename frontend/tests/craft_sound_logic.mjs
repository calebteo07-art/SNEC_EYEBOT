/* Sound + vibration opt-in (Crafted toy foundation, docs/design-locks.md 2026-12-14).
   Run: node --experimental-strip-types frontend/tests/craft_sound_logic.mjs

   The invariant: nothing makes a noise or buzzes until the student opts in, the opt-in
   survives a reload, and turning it off really turns it off (including the vibration). */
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

// Off by default: a fresh profile plays nothing and buzzes nothing.
assert.strictEqual(isSoundOn(), false, "sound is off by default");
cue("reward");
assert.strictEqual(oscillators, 0, "no tone before opting in");
assert.strictEqual(vibrations.length, 0, "no vibration before opting in");

// Opting in persists under the documented key and notifies subscribers.
let notified = 0;
const unsubscribe = subscribeSound(() => notified++);
setSoundOn(true);
assert.strictEqual(store.get(SOUND_KEY), "on", "opt-in is persisted");
assert.strictEqual(isSoundOn(), true, "a reload reads it back");
assert.strictEqual(notified, 1, "toggles notify the page");

cue("correct");
assert.strictEqual(oscillators, 2, "the correct cue is two notes");
assert.deepStrictEqual(vibrations.at(-1), [12, 40, 12], "and one short double buzz");

// Reduced motion keeps the sound but drops the vibration.
reduce = true;
assert.strictEqual(haptic("tap"), false, "no vibration under reduced motion");
reduce = false;
document.documentElement.dataset.motion = "reduce";
assert.strictEqual(haptic("tap"), false, "the in-app reduce-motion toggle counts too");
document.documentElement.dataset.motion = "";

// Turning it off removes the key (not "off") and silences both halves.
setSoundOn(false);
assert.strictEqual(store.has(SOUND_KEY), false, "opt-out clears the key");
const before = [oscillators, vibrations.length];
cue("tap");
assert.deepStrictEqual([oscillators, vibrations.length], before, "silent after opting out");
assert.strictEqual(notified, 2);

// Another tab's write is picked up; an unrelated key is not.
window.dispatchEvent({ type: "storage", key: "something_else" });
assert.strictEqual(notified, 2, "unrelated storage writes are ignored");
window.dispatchEvent({ type: "storage", key: SOUND_KEY });
assert.strictEqual(notified, 3, "the sound key from another tab notifies");
unsubscribe();
setSoundOn(true);
assert.strictEqual(notified, 3, "unsubscribe stops notifications");

// No Vibration API (iOS Safari): a silent no-op, not a throw.
Object.defineProperty(globalThis, "navigator", { value: {}, configurable: true });
assert.strictEqual(haptic("reward"), false, "missing API is a no-op");

console.log("PASS: craft sound + haptics opt-in (off by default, persisted, gated)");
