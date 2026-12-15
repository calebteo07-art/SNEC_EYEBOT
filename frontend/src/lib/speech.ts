/* Speech in and out, behind one small interface (docs/design-locks.md, "Patients, the voice
 * consult", locked 2026-12-15).
 *
 * The screen asks for two things: `listen` (one utterance of the student's, as text) and
 * `speak` (one sentence, aloud). Today both are the browser's own: SpeechRecognition and
 * speechSynthesis, no key and no cost. A cloud recogniser or voice replaces either by
 * implementing the same two calls; nothing above this file would change.
 *
 * The contract, which the engine leans on:
 * - `listen` calls `onFinal` at most once and then `onEnd` exactly once, unless `stop()` is
 *   called first, after which it calls nothing.
 * - `speak` calls `onEnd` exactly once (`true` if the sentence was said to its end), unless
 *   `stop()` is called first, after which it calls nothing.
 * - Neither depends on an event a browser may not send: word boundaries are not used, and a
 *   watchdog ends a sentence whose `end` never arrives.
 *
 * `window.__eyebotSpeech` is the test seam: a harness plants a scripted implementation there
 * before the page loads, so no test ever opens a microphone or makes a sound. */
import type { VoiceChoice, VoiceInfo } from "@/components/patients/consult.ts";
import { watchdogMs } from "@/components/patients/consult.ts";

export type ListenEnd = "final" | "silence" | "denied" | "unsupported" | "error";

export interface ListenOptions {
  /** Locales to ask for, most wanted first; the next is tried if the browser refuses one. */
  langs: readonly string[];
  onInterim?: (text: string) => void;
  /** True while the recogniser believes it is hearing speech. */
  onHearing?: (hearing: boolean) => void;
  onFinal: (text: string) => void;
  onEnd: (why: ListenEnd) => void;
}

export interface SpeakOptions {
  voice: VoiceChoice;
  onStart?: () => void;
  onEnd: (finished: boolean) => void;
}

export interface SpeechHandle { stop(): void }

export interface SpeechIO {
  readonly canListen: boolean;
  readonly canSpeak: boolean;
  voices(): VoiceInfo[];
  /** Call inside the first tap: phones only let a page speak after a gesture. */
  prime(): void;
  listen(o: ListenOptions): SpeechHandle;
  speak(text: string, o: SpeakOptions): SpeechHandle;
}

/* The DOM lib has no types for recognition (it is still prefixed in Safari), so the few
   members used are declared here. */
interface RecResult { isFinal: boolean; 0: { transcript: string } }
interface RecEvent { resultIndex: number; results: ArrayLike<RecResult> }
interface Recogniser {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: RecEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  start(): void; abort(): void;
}
type RecCtor = new () => Recogniser;

declare global {
  interface Window {
    SpeechRecognition?: RecCtor;
    webkitSpeechRecognition?: RecCtor;
    __eyebotSpeech?: SpeechIO;
  }
}

/* The first locale the browser accepted is remembered for the rest of the visit. */
let langAt = 0;

/* Chrome can collect an utterance nothing holds before it has finished, and then its `end`
   never fires. Each one is held here for as long as it is being said. */
const aloud = new Set<SpeechSynthesisUtterance>();

function browserSpeech(): SpeechIO {
  const Rec = typeof window === "undefined" ? undefined : window.SpeechRecognition ?? window.webkitSpeechRecognition;
  const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;

  return {
    canListen: !!Rec,
    canSpeak: !!synth,

    voices() {
      return (synth?.getVoices() ?? []).map((v) => ({ name: v.name, lang: v.lang, local: v.localService }));
    },

    prime() {
      if (!synth) return;
      synth.getVoices(); // the list loads late in Chrome; asking starts it
      try {
        const u = new SpeechSynthesisUtterance(" ");
        u.volume = 0;
        synth.speak(u);
      } catch { /* a browser that refuses here simply stays silent until it is allowed */ }
    },

    listen(o) {
      let stopped = false;
      let ended = false;
      let finals = "";
      let interim = "";
      let why: ListenEnd | null = null;
      let rec: Recogniser | null = null;
      let retry = false;

      const finish = () => {
        if (stopped || ended) return;
        ended = true;
        o.onHearing?.(false);
        // Safari can end a result without ever marking it final: what it heard still counts.
        const text = (finals || interim).trim();
        if (text && !why) { o.onFinal(text); o.onEnd("final"); return; }
        o.onEnd(why ?? "silence");
      };

      const begin = () => {
        if (!Rec) { why = "unsupported"; finish(); return; }
        const r = new Rec();
        rec = r;
        r.lang = o.langs[Math.min(langAt, o.langs.length - 1)] ?? "en-US";
        // One utterance a call. Android Chrome repeats results in continuous mode.
        r.continuous = false;
        r.interimResults = true;
        r.maxAlternatives = 1;
        r.onresult = (e) => {
          if (stopped) return;
          interim = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const res = e.results[i];
            if (res.isFinal) finals += res[0].transcript;
            else interim += res[0].transcript;
          }
          o.onInterim?.((finals + interim).trim());
        };
        r.onspeechstart = () => { if (!stopped) o.onHearing?.(true); };
        r.onspeechend = () => { if (!stopped) o.onHearing?.(false); };
        r.onerror = (e) => {
          if (e.error === "language-not-supported" && langAt < o.langs.length - 1) { langAt += 1; why = null; retry = true; return; }
          if (e.error === "no-speech" || e.error === "aborted") why = why ?? "silence";
          else if (e.error === "not-allowed" || e.error === "service-not-allowed") why = "denied";
          else why = "error";
        };
        r.onend = () => {
          if (retry && !stopped) { retry = false; begin(); return; }
          finish();
        };
        try { r.start(); } catch { why = "error"; finish(); }
      };
      begin();

      return {
        stop() {
          stopped = true;
          try { rec?.abort(); } catch { /* already ended */ }
        },
      };
    },

    speak(text, o) {
      if (!synth) { o.onEnd(false); return { stop() {} }; }

      const u = new SpeechSynthesisUtterance(text);
      aloud.add(u);
      let done = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const end = (finished: boolean) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        aloud.delete(u);
        o.onEnd(finished);
      };
      const voice = o.voice.name ? synth.getVoices().find((v) => v.name === o.voice.name) : undefined;
      if (voice) u.voice = voice;
      u.lang = voice?.lang ?? o.voice.lang;
      u.rate = o.voice.rate;
      u.pitch = o.voice.pitch;
      u.onstart = () => { if (!done) o.onStart?.(); };
      u.onend = () => end(true);
      // A cancel reports as an error ("interrupted" or "canceled"); so does a real failure.
      u.onerror = () => end(false);
      try {
        synth.resume(); // a synth left paused by the browser never starts the next utterance
        synth.speak(u);
      } catch { end(false); }
      // `end` can go missing (Safari after a cancel, Chrome on long text): never wait for ever.
      // Not armed for a sentence that already failed: its cancel would cut off the next one.
      if (!done) timer = setTimeout(() => { if (!done) { synth.cancel(); end(true); } }, watchdogMs(text, o.voice.rate));

      return {
        stop() {
          if (done) return;
          done = true;
          clearTimeout(timer);
          aloud.delete(u);
          synth.cancel();
        },
      };
    },
  };
}

let cached: SpeechIO | null = null;

/** The speech layer for this page: the harness's scripted one if planted, else the browser's. */
export function getSpeech(): SpeechIO {
  if (typeof window !== "undefined" && window.__eyebotSpeech) return window.__eyebotSpeech;
  cached ??= browserSpeech();
  return cached;
}
